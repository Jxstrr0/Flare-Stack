// The game's sound, made live with Web Audio (plan v2: free synth sound in
// milestone 2, the way Late Checkout does it), plus the crew's recorded
// voices on the radio and recorded machinery (milestone 7). The synth hum
// plays until the recordings have loaded, and for good if they can't.
//
//   alarms     the danger horn, amber lamp chimes, the all-clear note
//   radio      the click and static of someone keying the radio, and the crew's voices
//   machinery  the diesel, the mud pump, the rotary whine, the choke, the slips
//   music      the region music, streamed (milestone 11, src/audio/musicplayer.ts)
//
// Each group has its own volume slider on the pause card. The cues come from
// src/audio/cues.ts, which reads the sim; this file only makes the noise.
//
// Browsers only allow sound after the player has touched the page, so
// nothing starts until the first tap or key press. Every number that shapes a
// sound is in src/data/tuning/audio.json.

import t from '../data/tuning/audio.json';
import musicTuning from '../data/tuning/music.json';
import type { TourState } from '../sim/tour';
import type { Urgency } from '../sim/radio';
import { cuesBetween, dangerLit, machinery, MACHINERY_FILES, sirenOnly, snapshot, type Cue, type SoundSnapshot } from './cues';
import { ackFor, quietCall, unackedLevels } from '../game/alarmack';
import { latest } from '../sim/radio';
import { crewLine, voiceFile, voiceGain, voiceLineForEvent, voicePool, type CrewVoices, type VoiceEvent } from './voice';
import { createMusicPlayer, type MusicInput, type MusicPlayer } from './musicplayer';
import { handlerFile, handlerLevel, takeHandlerSounds, type HandlerSound } from './handlersounds';
import handlerTuning from '../data/tuning/handler.json';
import floorTuning from '../data/tuning/floorsound.json';
import { sceneAmbient, takeFloorSounds, takeThunder, type Thunder } from './floorsounds';
import { createAmbience, loadSound, playShot, type Ambience } from './ambience';
import { createMoveSound, type MoveClock, type MoveSound } from './movesounds';
import { blowoutMix, createBlowoutSound, type BlowoutSound } from './blowoutsound';
import { FlareMeter } from '../render/flareburn';
import { gasUnits } from '../sim/tour';

export type Bus = 'alarms' | 'radio' | 'machinery' | 'music';

/** Slider positions, 0 (off) to 1 (full). */
export type Volumes = Record<Bus, number>;

export const DEFAULT_VOLUMES: Volumes = {
  alarms: t.volumes.alarms,
  radio: t.volumes.radio,
  machinery: t.volumes.machinery,
  // Music starts low (Kelbo, 18 Dec 2026: recorded audio stays modest).
  music: musicTuning.defaultVolume,
};

/** Every slider at zero: the pause card's Mute. */
export const SILENT: Volumes = { alarms: 0, radio: 0, machinery: 0, music: 0 };

export interface Sound {
  /** Call once a frame with the tour as it now stands. */
  update(state: TourState, volumes: Volumes, paused: boolean): void;
  /** A new tour started: forget the old one, so it doesn't sound an all-clear. */
  reset(): void;
  /** A short sample of one group, so the player hears a slider's new level. */
  preview(bus: Bus, volumes: Volumes): void;
  /**
   * A crew or office call that isn't a sim radio call (the dispatcher on the
   * job board, the company man at spud): a click and the recorded line.
   * `n` picks from the line's pool.
   */
  event(event: VoiceEvent, n?: number): void;
  /** Call once a frame: the region music's scene and whether the well is calm (src/audio/music.ts). */
  music(input: MusicInput): void;
  /** A good moment's stamp lands (src/game/moments.ts): three soft rising notes. */
  win(): void;
  /** A fader's soft click as it steps (src/ui/fader.ts detents). */
  detent(): void;
  /** Call once a frame: rig move day as it plays (src/audio/movesounds.ts), or null when it isn't, or stands still. */
  move(now: MoveClock | null): void;
  /** The doghouse rattling on a stall or a torque spike (cab shake). */
  rattle(jolt: 'stall' | 'torque'): void;
  /** Which cast speaks for each crew role on this rig (src/game/session.ts crewVoicesFor); call when the career or tour changes. */
  crew(voices: CrewVoices): void;
}

/** Sliders feel even when the level goes with the square of their position. */
const loudness = (v: number): number => Math.min(1, Math.max(0, v)) ** 2;

/** Everything that exists once the browser has allowed sound. */
interface Engine {
  ctx: AudioContext;
  buses: Record<Bus, GainNode>;
  noise: AudioBuffer;
  hum: Hum;
  music: MusicPlayer;
  /** The rig floor's recorded sounds and the weather, mud and flare loops (src/audio/ambience.ts). */
  ambience: Ambience;
  /** A lost well's roar and fire (src/audio/blowoutsound.ts). */
  blowout: BlowoutSound;
  /** Rig move day's trucks, tugs and jacks (src/audio/movesounds.ts). */
  move: MoveSound;
}

/** The machinery layers: long-running sources whose pitch and level follow the rig. */
interface Hum {
  /** Everything on the machinery bus goes through this, so an incident can quiet it all. */
  duck: GainNode;
  /** A low-pass after the duck: heavy snow muffles everything outside (floorsound.json muffle). */
  muffle: BiquadFilterNode;
  /** The synth's running sources, stopped once the recordings take over. */
  synthSources: AudioScheduledSourceNode[];
  /** The recorded machinery, once it has loaded. */
  recorded: Recorded | null;
  engineOsc: OscillatorNode[];
  engineFilter: BiquadFilterNode;
  engineGain: GainNode;
  pumpPulse: OscillatorNode;
  pumpDepth: GainNode;
  rotaryOsc: OscillatorNode;
  rotaryGain: GainNode;
  chatterDepth: GainNode;
  chokeGain: GainNode;
}

/**
 * Starts the sound again after the phone stopped it. A hidden tab leaves it
 * 'suspended'. On an iPhone a phone call, Siri or an alarm leaves it
 * 'interrupted' instead, and that only clears if it is suspended first
 * (WebKit bugs 261554 and 283419): before this the game stayed silent until
 * it was reloaded.
 */
function rouse(ctx: AudioContext): void {
  const state = ctx.state as AudioContextState | 'interrupted';
  if (state === 'running' || state === 'closed') return;
  const ready = state === 'interrupted' ? ctx.suspend().catch(() => undefined) : Promise.resolve();
  void ready.then(() => ctx.resume()).catch(() => undefined);
}

/** Safari's say over how the page's sound gets on with the phone (the Audio Session API). */
const audioSession = (): { type: string } | undefined => (typeof navigator === 'undefined' ? undefined : (navigator as { audioSession?: { type: string } }).audioSession);

/** True on an iPhone or iPad that lets a page play through its silent switch. */
export function canPlaySilenced(): boolean {
  return audioSession() !== undefined && navigator.maxTouchPoints > 0;
}

/**
 * Whether the game is heard with the iPhone's silent switch on. 'playback' is
 * how a video or a music app plays (it also stops other apps' music); 'auto'
 * is Safari's own way, which goes quiet with the switch.
 */
export function playSilenced(on: boolean): void {
  const session = audioSession();
  const type = on ? 'playback' : 'auto';
  if (session && session.type !== type) session.type = type;
}

export function createSound(): Sound {
  let engine: Engine | null = null;
  let prev: SoundSnapshot | null = null;
  let lastHornAt = -Infinity;
  let lastRadioAt = -Infinity;
  let lastHumAt = -Infinity;
  /** Paused last frame: the voice on air is cut once, as the pause starts. */
  let wasPaused = false;
  /** When a frame last tried to start stopped sound again, ms. */
  let rousedAt = -Infinity;
  /**
   * Thunder waiting for its delay after the flash, by performance.now
   * seconds. Held here rather than scheduled ahead in Web Audio, so a pause
   * drops it instead of letting it roll under the pause cover.
   */
  const rolling: { clap: Thunder; due: number }[] = [];
  /** After an incident the radio waits until this time (the quiet beat). */
  let quietUntil = -Infinity;
  /** Radio calls held back for the quiet beat; dropped on pause or a new tour. */
  const held = new Set<number>();
  const dropHeld = (): void => {
    held.forEach((id) => window.clearTimeout(id));
    held.clear();
  };
  // Keying the radio, shared by beeped calls and recorded lines. Clicks
  // closer together than minGapSeconds merge into one.
  const key = (e: Engine, at: number, urgency: Urgency, beep: boolean): void => {
    if (at - lastRadioAt < t.radio.minGapSeconds) return;
    lastRadioAt = at;
    radioClick(e, at, urgency, beep);
  };
  /** The rig's crew voices: crews B and C say the same lines in other voices (docs/VOICES.md). */
  let crew: CrewVoices = {};
  const voices = createVoices(key, () => crew);
  /** The warning calls that matter most, loaded ahead so the first one is heard the moment it's called (audio.json voice.warm). */
  const warm = (e: Engine): void => voices.warm(e, t.voice.warm.flatMap(voicePool));
  const handler = createHandlerSounds();
  /** How hard the flare burns, for its roar (src/render/flareburn.ts). */
  const flare = new FlareMeter();
  /** The 3D window is drawing: it posts the slips' sounds itself, in step with what you see. */
  let sceneDrawing = false;
  /** When the well was lost while someone was listening, and when the window last showed it (audio clock); null otherwise. */
  let lostAt: number | null = null;
  let blowoutSeenAt = -Infinity;
  /** When each recorded line was last said (audio clock), so routine ones don't repeat too soon. */
  const saidAt = new Map<string, number>();

  // The first touch or key press lets the browser start sound; later ones
  // wake it up again if the phone put it to sleep.
  const wake = (): void => {
    if (!engine) {
      engine = start();
      engine?.music.unlock();
      if (engine) warm(engine);
    } else rouse(engine.ctx);
  };
  for (const type of ['pointerdown', 'keydown', 'touchend'] as const) {
    window.addEventListener(type, wake, { capture: true, passive: true });
  }
  // A hidden game makes no sound (and the game pauses itself too).
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden' && engine?.ctx.state === 'running') {
      void engine.ctx.suspend().catch(() => undefined);
    }
  });

  function play(e: Engine, cue: Cue): void {
    const now = e.ctx.currentTime;
    switch (cue.kind) {
      case 'lampDanger':
        horn(e, now, t.horn.blasts, t.horn.blastSeconds, t.horn.level);
        lastHornAt = now;
        break;
      case 'h2sSiren':
        siren(e, now, t.siren.cycles, t.siren.level);
        lastHornAt = now;
        break;
      case 'lampWarn':
        chime(e, now, t.chime.warnHz, t.chime.level);
        break;
      case 'allClear':
        chime(e, now, t.chime.clearHz, t.chime.clearLevel);
        break;
      case 'radio': {
        // A call with a recorded voice keys the radio when the voice is ready
        // (voices.say), so the click and the words stay together; a call
        // with no voice is a click and beeps straight away.
        const send = (): void => {
          // A routine line heard a few minutes ago stays on the strip: just the click (audit fix L13).
          const at = e.ctx.currentTime;
          const rested = !cue.line || cue.urgency !== 'info' || at - (saidAt.get(cue.line) ?? -Infinity) >= t.voice.infoRestSeconds;
          if (cue.line && rested) {
            saidAt.set(cue.line, at);
            voices.say(e, cue.line, cue.urgency, true);
          } else key(e, at, cue.urgency, true);
        };
        // Inside an incident's quiet beat, the call waits for the beat to end.
        if (now >= quietUntil) send();
        else {
          const id = window.setTimeout(() => {
            held.delete(id);
            send();
          }, (quietUntil - now) * 1000);
          held.add(id);
        }
        break;
      }
      case 'incident': {
        // Someone got hurt: the machinery drops away and the radio waits a
        // beat. Nothing else: no cries, no injury sounds (plan v2.1).
        const q = t.incident;
        const g = e.hum.duck.gain;
        g.cancelScheduledValues(now);
        g.setTargetAtTime(q.duckLevel, now, 0.15);
        g.setTargetAtTime(1, now + q.holdSeconds, q.returnSeconds / 3);
        quietUntil = now + q.quietSeconds;
        break;
      }
      case 'slipsIn': {
        // With the window drawing, the slips you see post their own sound.
        if (sceneDrawing) break;
        const r = t.machinery.recorded;
        shot(e, e.hum.recorded?.slips, now, r.slipsLevel);
        shot(e, e.hum.recorded?.clank, now + r.clankDelaySeconds, r.clankLevel);
        break;
      }
      case 'slipsOut':
        if (sceneDrawing) break;
        shot(e, e.hum.recorded?.slips, now, t.machinery.recorded.slipsLevel);
        break;
      case 'voice':
        voices.say(e, cue.line, 'info', false);
        break;
      case 'bopClose':
        thump(e, now);
        break;
      case 'bopOpen':
        hiss(e, now, 'alarms', t.bop.hissSeconds, t.bop.hissLevel, 'highpass', 1200);
        break;
      case 'wellLost':
        horn(e, now, 1, t.horn.lostSeconds, t.horn.level);
        lastHornAt = now;
        lostAt = blowoutSeenAt = now;
        break;
    }
  }

  return {
    update(state, volumes, paused) {
      const snap = snapshot(state);
      // The pipe handler's sounds posted since last frame (src/audio/handlersounds.ts);
      // taken every frame so none pile up while paused or before sound starts.
      const handlerSounds = takeHandlerSounds();
      // The same for the rig floor (the slips and, later, the tongs).
      const floorSounds = takeFloorSounds();
      // Thunder after the scene's lightning (render weather.ts lightningAt).
      const nowS = performance.now() / 1000;
      for (const clap of takeThunder()) rolling.push({ clap, due: nowS + clap.delayS });
      // Paused too: the music plays on the menus and the plan screen, and the office calls on the career screen.
      if (engine) setVolumes(engine, volumes);
      if (paused) {
        // Nothing from the rig sounds under the pause cover, and the hum fades
        // out. The snapshot isn't kept, so whatever changed shows up on
        // resume. The voice on air is cut as the pause starts; a line asked
        // for while paused (the dispatcher on the career screen) still plays.
        if (engine && !wasPaused) {
          voices.hush(engine);
          engine.ambience.quiet();
          engine.blowout.set({ roar: 0, fire: 0, ground: 0 });
        }
        wasPaused = true;
        dropHeld();
        rolling.length = 0;
        if (engine && engine.ctx.currentTime - lastHumAt >= 0.1) {
          lastHumAt = engine.ctx.currentTime;
          setHum(engine, null, 0);
        }
        return;
      }
      wasPaused = false;
      const cues = cuesBetween(prev, snap);
      prev = snap;
      if (!engine) {
        rolling.length = 0;
        return;
      }
      const e = engine;
      // (Once a second: a call still going keeps hold of the sound, and a tap always tries at once.)
      const at = performance.now();
      if (at - rousedAt > 1000) {
        rousedAt = at;
        rouse(e.ctx);
      }
      const scene = sceneAmbient(performance.now() / 1000);
      sceneDrawing = scene !== null;
      // A repeat of a warning the driller acknowledged comes in quietly: no click, no voice.
      const acked = ackFor(state);
      const newest = latest(state.radio);
      for (const cue of cues) if (!(cue.kind === 'radio' && newest && quietCall(acked, newest))) play(e, cue);
      for (const sound of handlerSounds) handler.play(e, sound);
      for (let i = rolling.length - 1; i >= 0; i--) {
        if (rolling[i]!.due > nowS) continue;
        thunderClap(e, rolling[i]!.clap);
        rolling.splice(i, 1);
      }
      const burn = flare.read({ seconds: state.seconds, ventedBbl: state.pit.ventedBbl, gasUnits: gasUnits(state) });
      e.ambience.frame(state, scene, burn, floorSounds);
      // While any lamp stays red, the horn gives a quieter reminder now and then.
      // With only H2S red, the reminder is one rise and fall of the siren.
      // A lamp the driller has acknowledged (src/game/alarmack.ts) stays quiet.
      const loud = { ...snap, lamps: unackedLevels(acked, snap.lamps) };
      if (dangerLit(loud) && state.mode !== 'lost' && e.ctx.currentTime - lastHornAt >= t.horn.repeatSeconds) {
        if (sirenOnly(loud)) siren(e, e.ctx.currentTime, 1, t.siren.repeatLevel);
        else horn(e, e.ctx.currentTime, 1, t.horn.blastSeconds, t.horn.repeatLevel);
        lastHornAt = e.ctx.currentTime;
      }
      // The hum follows the rig ten times a second: plenty for the ear, and it
      // keeps Web Audio's list of scheduled changes short.
      if (e.ctx.currentTime - lastHumAt >= 0.1) {
        lastHumAt = e.ctx.currentTime;
        setHum(e, state, 1);
        if (!state.lost) lostAt = null;
        else if (scene?.blowout) blowoutSeenAt = lastHumAt;
        // A save that loads already lost stays quiet unless the window plays the scene.
        const heard = lostAt !== null || !!scene?.blowout;
        e.blowout.set(blowoutMix(state, scene, heard ? lastHumAt - (lostAt ?? lastHumAt) : Infinity, lastHumAt - blowoutSeenAt));
      }
    },
    reset() {
      prev = null;
      lostAt = null;
      saidAt.clear();
      lastHornAt = -Infinity;
      quietUntil = -Infinity;
      dropHeld();
      if (engine) voices.hush(engine);
    },
    preview(bus, volumes) {
      wake();
      if (!engine) return;
      setVolumes(engine, volumes);
      const now = engine.ctx.currentTime;
      if (bus === 'alarms') chime(engine, now, t.chime.warnHz, t.chime.level);
      else if (bus === 'radio') {
        // The click, then a short line, so the slider sets the voices' level too.
        voices.say(engine, t.voice.previewLine, 'info', true);
      }
      else if (bus === 'music') engine.music.preview();
      // The machinery is heard as soon as play resumes.
    },
    event(event, n = 0) {
      const line = voiceLineForEvent(event, n);
      if (!engine || !line) return;
      voices.say(engine, line, 'info', true);
    },
    win() {
      if (!engine || engine.ctx.state !== 'running') return;
      chime(engine, engine.ctx.currentTime, t.chime.winHz, t.chime.winLevel);
    },
    detent() {
      if (!engine || engine.ctx.state !== 'running') return;
      const d = t.detent;
      hiss(engine, engine.ctx.currentTime, 'alarms', d.seconds, d.level, 'bandpass', d.hz, d.q);
    },
    move(now) {
      engine?.move.set(now);
    },
    rattle(jolt) {
      if (!engine || engine.ctx.state !== 'running') return;
      const r = t.rattle;
      const strength = r.strength[jolt];
      const now = engine.ctx.currentTime;
      for (let i = 0; i < r.taps; i++) {
        hiss(engine, now + i * r.gapS, 'machinery', r.seconds, r.level * strength * r.fade ** i, 'bandpass', r.hz, r.q);
      }
    },
    music(input) {
      // Nothing plays before the first tap allows sound, and nothing is missed:
      // the first piece starts once it does.
      engine?.music.frame(input);
    },
    crew(next) {
      if (JSON.stringify(next) === JSON.stringify(crew)) return;
      crew = next;
      // A new crew's warning calls load ahead too.
      if (engine) warm(engine);
    },
  };
}

/** Builds the sound graph. Returns null where the browser has no Web Audio. */
function start(): Engine | null {
  const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  const ctx = new Ctx();

  // Master: a gentle compressor keeps a horn over the hum from clipping.
  const master = ctx.createGain();
  master.gain.value = t.volumes.master;
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -10;
  limiter.ratio.value = 6;
  master.connect(limiter).connect(ctx.destination);
  const bus = (): GainNode => {
    const g = ctx.createGain();
    g.gain.value = 0;
    g.connect(master);
    return g;
  };
  const buses: Record<Bus, GainNode> = { alarms: bus(), radio: bus(), machinery: bus(), music: bus() };

  // Two seconds of white noise, looped wherever static or hiss is needed.
  // (Math.random is fine here: sound is not the sim.)
  const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

  const hum = startHum(ctx, buses.machinery, noise);
  const e: Engine = {
    ctx,
    buses,
    noise,
    hum,
    music: createMusicPlayer(ctx, buses.music),
    ambience: createAmbience(ctx, hum.duck, hum.muffle),
    blowout: createBlowoutSound(ctx, hum.duck, noise),
    move: createMoveSound(ctx, hum.duck),
  };
  loadMachinery(e);
  return e;
}

function startHum(ctx: AudioContext, bus: GainNode, noise: AudioBuffer): Hum {
  const m = t.machinery;
  const out = ctx.createGain();
  const muffle = ctx.createBiquadFilter();
  muffle.type = 'lowpass';
  muffle.frequency.value = floorTuning.muffle.openHz;
  out.connect(muffle).connect(bus);
  // Diesel: two saw waves an octave apart, slightly out of tune, darkened by
  // a low-pass filter, with a slow wobble in level like a big engine.
  const engineFilter = ctx.createBiquadFilter();
  engineFilter.type = 'lowpass';
  engineFilter.frequency.value = m.engineFilterIdleHz;
  const engineGain = ctx.createGain();
  engineGain.gain.value = 0;
  engineFilter.connect(engineGain).connect(out);
  const engineOsc = [1, 2.01].map((ratio) => {
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = m.engineIdleHz * ratio;
    osc.connect(engineFilter);
    osc.start();
    return osc;
  });
  const wobble = ctx.createOscillator();
  wobble.frequency.value = 5.5;
  const wobbleDepth = ctx.createGain();
  wobbleDepth.gain.value = 0.03;
  wobble.connect(wobbleDepth).connect(engineGain.gain);
  wobble.start();

  // Mud pump: band-passed noise, opened once per piston stroke. A saw wave
  // at the stroke rate, bent into a sharp attack and a slow decay, drives
  // the level: a chuff, chuff, chuff that speeds up with the pump rate.
  const pumpNoise = loop(ctx, noise, 0);
  const pumpFilter = ctx.createBiquadFilter();
  pumpFilter.type = 'bandpass';
  pumpFilter.frequency.value = m.pumpBandHz;
  pumpFilter.Q.value = 0.8;
  const pumpGain = ctx.createGain();
  pumpGain.gain.value = 0;
  pumpNoise.connect(pumpFilter).connect(pumpGain).connect(out);
  const pumpPulse = ctx.createOscillator();
  pumpPulse.type = 'sawtooth';
  pumpPulse.frequency.value = 0.01;
  const shape = ctx.createWaveShaper();
  const curve = new Float32Array(256);
  for (let i = 0; i < curve.length; i++) {
    const x = (i / (curve.length - 1)) * 2 - 1; // the saw's ramp, -1 to 1
    curve[i] = ((1 - x) / 2) ** 3; // loud just after it resets, fading to nothing
  }
  shape.curve = curve;
  const pumpDepth = ctx.createGain();
  pumpDepth.gain.value = 0;
  pumpPulse.connect(shape).connect(pumpDepth).connect(pumpGain.gain);
  pumpPulse.start();

  // Rotary: a soft triangle whine with a little waver.
  const rotaryOsc = ctx.createOscillator();
  rotaryOsc.type = 'triangle';
  rotaryOsc.frequency.value = 1;
  const rotaryGain = ctx.createGain();
  rotaryGain.gain.value = 0;
  rotaryOsc.connect(rotaryGain).connect(out);
  const waver = ctx.createOscillator();
  waver.frequency.value = 4;
  const waverDepth = ctx.createGain();
  waverDepth.gain.value = 3;
  waver.connect(waverDepth).connect(rotaryOsc.frequency);
  rotaryOsc.start();
  waver.start();

  // Bit chatter: a dry rattle, band-passed noise knocked open by the same bent
  // saw as the pump, much quicker. It plays over the recorded machinery too.
  const chatterNoise = loop(ctx, noise, 0.35);
  const chatterFilter = ctx.createBiquadFilter();
  chatterFilter.type = 'bandpass';
  chatterFilter.frequency.value = m.chatterBandHz;
  chatterFilter.Q.value = 1.5;
  const chatterGain = ctx.createGain();
  chatterGain.gain.value = 0;
  chatterNoise.connect(chatterFilter).connect(chatterGain).connect(out);
  const knock = ctx.createOscillator();
  knock.type = 'sawtooth';
  knock.frequency.value = m.chatterHz;
  const knockShape = ctx.createWaveShaper();
  knockShape.curve = curve;
  const chatterDepth = ctx.createGain();
  chatterDepth.gain.value = 0;
  knock.connect(knockShape).connect(chatterDepth).connect(chatterGain.gain);
  knock.start();

  // Choke: high hiss, only while shut in with fluid coming through it.
  const chokeNoise = loop(ctx, noise, 0.7);
  const chokeFilter = ctx.createBiquadFilter();
  chokeFilter.type = 'highpass';
  chokeFilter.frequency.value = 1500;
  const chokeGain = ctx.createGain();
  chokeGain.gain.value = 0;
  chokeNoise.connect(chokeFilter).connect(chokeGain).connect(out);

  return {
    duck: out,
    muffle,
    synthSources: [...engineOsc, wobble, pumpNoise, pumpPulse, rotaryOsc, waver],
    recorded: null,
    engineOsc,
    engineFilter,
    engineGain,
    pumpPulse,
    pumpDepth,
    rotaryOsc,
    rotaryGain,
    chatterDepth,
    chokeGain,
  };
}

/** Moves the hum toward what the rig is doing, or toward silence (state null). */
function setHum(e: Engine, state: TourState | null, scale: number): void {
  const now = e.ctx.currentTime;
  const tc = t.machinery.smoothSeconds;
  const h = e.hum;
  const m = state ? machinery(state) : null;
  const glide = (param: AudioParam, value: number): void => {
    param.setTargetAtTime(value, now, tc);
  };
  // Once the recordings play, the synth's diesel, pump and rotary fade out.
  const rec = h.recorded;
  const synth = rec ? 0 : 1;
  glide(h.engineGain.gain, (m?.engineLevel ?? 0) * scale * synth);
  glide(h.pumpDepth.gain, (m?.pumpLevel ?? 0) * scale * synth);
  glide(h.rotaryGain.gain, (m?.rotaryLevel ?? 0) * scale * synth);
  glide(h.chatterDepth.gain, (m?.chatterLevel ?? 0) * scale);
  glide(h.chokeGain.gain, (m?.chokeLevel ?? 0) * scale);
  if (rec) {
    const r = t.machinery.recorded;
    glide(rec.engine.gain.gain, (m?.engineLevel ?? 0) * scale * r.engineGain);
    glide(rec.pump.gain.gain, (m?.pumpLevel ?? 0) * scale * r.pumpGain);
    glide(rec.rotary.gain.gain, (m?.rotaryLevel ?? 0) * scale * r.rotaryGain);
    if (m) {
      glide(rec.engine.src.playbackRate, m.engineRate);
      glide(rec.pump.src.playbackRate, m.pumpRate);
      glide(rec.rotary.src.playbackRate, m.rotaryRate);
    }
    return;
  }
  if (!m) return;
  if (m.engineHz > 0) {
    h.engineOsc.forEach((osc, i) => glide(osc.frequency, m.engineHz * (i === 0 ? 1 : 2.01)));
    glide(h.engineFilter.frequency, m.engineFilterHz);
  }
  glide(h.pumpPulse.frequency, Math.max(0.01, m.pumpPulseHz));
  if (m.rotaryHz > 0) glide(h.rotaryOsc.frequency, m.rotaryHz);
}

// ------------------------------------------------------ recorded machinery

/** One running loop and its level. */
interface Loop {
  src: AudioBufferSourceNode;
  gain: GainNode;
}

/** The recorded machinery (Freesound CC0, credits in CREDITS.md). */
interface Recorded {
  engine: Loop;
  pump: Loop;
  rotary: Loop;
  slips: AudioBuffer | null;
  clank: AudioBuffer | null;
}

/**
 * Fetches the machinery pack once sound has started (it's in packs/, never
 * the first load). When the three loops are in, they take over from the
 * synth's layers and the synth stops; if any loop fails, the synth carries
 * on. The slips and the clank are extras: without them a connection is just
 * quieter.
 */
function loadMachinery(e: Engine): void {
  const r = t.machinery.recorded;
  const get = (name: string): Promise<AudioBuffer | null> =>
    loadSound(e.ctx, `${r.pack}${name}.mp3`).catch(() => null);
  void Promise.all(MACHINERY_FILES.map(get)).then(([engine, pump, rotary, slips, clank]) => {
    if (!engine || !pump || !rotary) return;
    const h = e.hum;
    h.recorded = {
      engine: startLoop(e, engine, r.loopSeconds.engine, r.engineMidsDb),
      pump: startLoop(e, pump, r.loopSeconds.pump),
      rotary: startLoop(e, rotary, r.loopSeconds.rotary),
      slips: slips ?? null,
      clank: clank ?? null,
    };
    // The next hum update crossfades; then the synth can stop for good.
    window.setTimeout(() => h.synthSources.forEach((src) => src.stop()), (t.machinery.smoothSeconds * 6 + 0.5) * 1000);
  });
}

/**
 * Starts a loop silent. Each file holds the loop with a little of its own
 * sound before and after, so looping the middle stays seamless even if the
 * decoder shifts the audio by a few milliseconds.
 */
function startLoop(e: Engine, buffer: AudioBuffer, seconds: number, midsDb = 0): Loop {
  const r = t.machinery.recorded;
  const pad = r.loopPadSeconds;
  const src = e.ctx.createBufferSource();
  src.buffer = buffer;
  src.loop = true;
  src.loopStart = pad;
  src.loopEnd = pad + seconds;
  const gain = e.ctx.createGain();
  gain.gain.value = 0;
  // The mids lifted, so the sound carries on a phone's own speaker, which
  // can't play the deep part (audit fix L11).
  const mids = e.ctx.createBiquadFilter();
  mids.type = 'peaking';
  mids.frequency.value = r.midsHz;
  mids.Q.value = r.midsQ;
  mids.gain.value = midsDb;
  src.connect(mids).connect(gain).connect(e.hum.duck);
  src.start(0, pad);
  return { src, gain };
}

/** A one-off machinery sound (slips, a clank), if it has loaded. */
function shot(e: Engine, buffer: AudioBuffer | null | undefined, at: number, level: number): void {
  if (buffer) playShot(e.ctx, buffer, level, e.hum.duck, at);
}

function setVolumes(e: Engine, volumes: Volumes): void {
  const now = e.ctx.currentTime;
  for (const bus of ['alarms', 'radio', 'machinery', 'music'] as const) {
    e.buses[bus].gain.setTargetAtTime(loudness(volumes[bus]), now, 0.05);
  }
}

/** Looped noise, started at `offset` seconds so two loops don't sound alike. */
function loop(ctx: AudioContext, noise: AudioBuffer, offset: number): AudioBufferSourceNode {
  const src = ctx.createBufferSource();
  src.buffer = noise;
  src.loop = true;
  src.start(0, offset);
  return src;
}

/** A gain node shaped as a note: quick rise, hold, fall. Disconnects itself after. */
function envelope(e: Engine, bus: Bus, at: number, seconds: number, level: number, attack = 0.01, release = 0.05): GainNode {
  const g = e.ctx.createGain();
  g.gain.setValueAtTime(0, at);
  g.gain.linearRampToValueAtTime(level, at + attack);
  g.gain.setValueAtTime(level, at + Math.max(attack, seconds - release));
  g.gain.linearRampToValueAtTime(0, at + seconds);
  g.connect(e.buses[bus]);
  window.setTimeout(() => g.disconnect(), (at - e.ctx.currentTime + seconds + 0.2) * 1000);
  return g;
}

function tone(e: Engine, bus: Bus, type: OscillatorType, hz: number, at: number, seconds: number, level: number): OscillatorNode {
  const osc = e.ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(hz, at);
  osc.connect(envelope(e, bus, at, seconds, level));
  osc.start(at);
  osc.stop(at + seconds + 0.02);
  return osc;
}

/** The rig's alarm horn: two square waves a third apart, filtered so it honks rather than buzzes. */
function horn(e: Engine, at: number, blasts: number, seconds: number, level: number): void {
  const h = t.horn;
  for (let i = 0; i < blasts; i++) {
    const start = at + i * (seconds + h.gapSeconds);
    const filter = e.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = h.filterHz;
    filter.connect(envelope(e, 'alarms', start, seconds, level, 0.02, 0.06));
    for (const hz of [h.lowHz, h.highHz]) {
      const osc = e.ctx.createOscillator();
      osc.type = 'square';
      osc.frequency.value = hz;
      osc.connect(filter);
      osc.start(start);
      osc.stop(start + seconds + 0.02);
    }
  }
}

/**
 * The H2S siren: a wailing tone that sweeps up and back down, `cycles`
 * times, through a low-pass filter. Nothing else on the rig sounds like it,
 * so it can't be taken for the horn.
 */
function siren(e: Engine, at: number, cycles: number, level: number): void {
  const s = t.siren;
  const seconds = cycles * s.cycleSeconds;
  const filter = e.ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = s.filterHz;
  filter.connect(envelope(e, 'alarms', at, seconds, level, 0.05, 0.15));
  const osc = e.ctx.createOscillator();
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(s.lowHz, at);
  for (let i = 0; i < cycles; i++) {
    const start = at + i * s.cycleSeconds;
    osc.frequency.linearRampToValueAtTime(s.highHz, start + s.cycleSeconds / 2);
    osc.frequency.linearRampToValueAtTime(s.lowHz, start + s.cycleSeconds);
  }
  osc.connect(filter);
  osc.start(at);
  osc.stop(at + seconds + 0.02);
}

/** Soft sine notes one after another (amber chime, all clear). */
function chime(e: Engine, at: number, notes: number[], level: number): void {
  notes.forEach((hz, i) => tone(e, 'alarms', 'sine', hz, at + i * t.chime.noteSeconds, t.chime.noteSeconds * 1.6, level));
}

/** Keying the radio: a click, a burst of static, and beeps for warning or danger calls that have no voice. */
function radioClick(e: Engine, at: number, urgency: Urgency, beep: boolean): void {
  const r = t.radio;
  // The click: a few milliseconds of full noise.
  hiss(e, at, 'radio', 0.004, r.clickLevel, 'highpass', 400);
  // Static through the radio's narrow band.
  hiss(e, at + 0.005, 'radio', r.staticSeconds, r.staticLevel, 'bandpass', r.bandHz, r.bandQ);
  if (urgency === 'info' || !beep) return;
  const beeps = urgency === 'danger' ? 3 : 2;
  const hz = urgency === 'danger' ? r.dangerBeepHz : r.warnBeepHz;
  for (let i = 0; i < beeps; i++) {
    tone(e, 'radio', 'square', hz, at + r.staticSeconds + 0.03 + i * r.beepSeconds * 1.8, r.beepSeconds, r.beepLevel);
  }
}

/** A burst of filtered noise. */
function hiss(
  e: Engine,
  at: number,
  bus: Bus,
  seconds: number,
  level: number,
  type: BiquadFilterType,
  hz: number,
  q = 0.7,
): void {
  const src = e.ctx.createBufferSource();
  src.buffer = e.noise;
  const filter = e.ctx.createBiquadFilter();
  filter.type = type;
  filter.frequency.value = hz;
  filter.Q.value = q;
  src.connect(filter).connect(envelope(e, bus, at, seconds, level, 0.002, Math.min(0.05, seconds / 2)));
  src.start(at, Math.random());
  src.stop(at + seconds + 0.02);
}

/**
 * Thunder: a low rumble of filtered noise that swells and rolls away, with a
 * sharp crack first when the strike is close (a short delay). On the
 * machinery bus behind the muffle, so heavy weather softens it like the rest.
 */
function thunderClap(e: Engine, clap: Thunder): void {
  const T = t.thunder;
  // Called once the flash's delay has passed (the sound engine holds it till then).
  const at = e.ctx.currentTime;
  // Far strikes are quieter, longer and deeper.
  const near = Math.max(0, 1 - clap.delayS / T.farS);
  const level = T.level * (0.4 + 0.6 * near) * (0.5 + 0.5 * clap.strength);
  const seconds = T.rollS[0]! + (T.rollS[1]! - T.rollS[0]!) * (1 - near);
  const src = e.ctx.createBufferSource();
  src.buffer = e.noise;
  src.loop = true;
  const low = e.ctx.createBiquadFilter();
  low.type = 'lowpass';
  low.frequency.setValueAtTime(T.rumbleHz * (1 + near), at);
  low.frequency.exponentialRampToValueAtTime(T.rumbleHz * 0.5, at + seconds);
  const g = e.ctx.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(level, at + T.swellS);
  g.gain.exponentialRampToValueAtTime(0.0001, at + seconds);
  src.connect(low).connect(g).connect(e.hum.duck);
  src.start(at, Math.random());
  src.stop(at + seconds + 0.1);
  src.onended = () => {
    src.disconnect();
    low.disconnect();
    g.disconnect();
  };
  if (near > T.crackNear) hiss(e, at, 'machinery', 0.12, level * 0.8, 'bandpass', T.crackHz, 0.8);
}

/** The BOP rams closing: a low note dropping fast, with a dull knock of noise. */
function thump(e: Engine, at: number): void {
  const b = t.bop;
  const osc = e.ctx.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(b.thumpStartHz, at);
  osc.frequency.exponentialRampToValueAtTime(b.thumpEndHz, at + b.thumpSeconds);
  const g = e.ctx.createGain();
  g.gain.setValueAtTime(b.thumpLevel, at);
  g.gain.exponentialRampToValueAtTime(0.001, at + b.thumpSeconds);
  osc.connect(g).connect(e.buses.alarms);
  osc.start(at);
  osc.stop(at + b.thumpSeconds + 0.05);
  window.setTimeout(() => g.disconnect(), (b.thumpSeconds + 0.3) * 1000);
  hiss(e, at, 'alarms', 0.12, b.thumpLevel * 0.5, 'lowpass', 300);
}

// ------------------------------------------------------------- the voices

const RANK: Record<Urgency, number> = { info: 0, warn: 1, danger: 2 };

interface Voices {
  /**
   * Says a recorded line over the radio (loading it the first time). With
   * `keyed`, the radio click goes with it, played the moment the voice is
   * ready, so the two are never apart.
   */
  say(e: Engine, line: string, urgency: Urgency, keyed: boolean): void;
  /** Loads lines ahead of time, so the first time they're said there's no wait. */
  warm(e: Engine, lines: readonly string[]): void;
  /** Stops the voice on air and forgets the one waiting (pause, new tour). */
  hush(e: Engine): void;
}

/** Keys the radio: a click and static, with beeps when `beep` is set. */
type Key = (e: Engine, at: number, urgency: Urgency, beep: boolean) => void;

/**
 * The crew's recorded lines. Each file is fetched the first time its line is
 * said (or warmed ahead) and kept decoded after that; none of them load with
 * the page (they're in the voice pack, not the first load). One voice is on
 * air at a time: a more urgent call cuts in after a short gap, anything else
 * waits for the one before it, and a line that has waited too long is
 * dropped, since the strip already shows it. If a file can't load (offline,
 * say), a keyed call falls back to the click and beeps it would have had
 * with no voice.
 */
function createVoices(key: Key, crew: () => CrewVoices): Voices {
  const loaded = new Map<string, Promise<AudioBuffer | null>>();
  let onAir: { stop: (at: number) => void; urgency: Urgency; endsAt: number } | null = null;
  let waiting: { line: string; urgency: Urgency; since: number; keyed: boolean } | null = null;
  /** Counts lines asked for, so a slow load can tell it was overtaken. */
  let asked = 0;

  function load(e: Engine, line: string): Promise<AudioBuffer | null> {
    let p = loaded.get(line);
    if (!p) {
      const file = voiceFile(line);
      p = file
        ? fetch(file)
            .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
            .then((bytes) => e.ctx.decodeAudioData(bytes))
            .catch(() => {
              loaded.delete(line); // try again next time it's said
              return null;
            })
        : Promise.resolve(null);
      loaded.set(line, p);
    }
    return p;
  }

  function start(e: Engine, line: string, urgency: Urgency, keyed: boolean): void {
    const ticket = ++asked;
    const askedAt = e.ctx.currentTime;
    void load(e, line).then((buffer) => {
      // Overtaken by a newer line: that one speaks instead.
      if (ticket !== asked) return;
      const v = t.voice;
      const now = e.ctx.currentTime;
      if (!buffer || now - askedAt > v.staleSeconds) {
        // No voice after all (offline, or too slow to be worth saying): the
        // call still gets the click and beeps a voiceless call has.
        if (keyed) key(e, now, urgency, true);
        return;
      }
      // Cutting in: the voice on air fades out, then a short gap before the
      // new click, so it sounds like two people keying up, not a jump cut.
      const cutting = onAir !== null && onAir.endsAt > now;
      if (cutting) onAir!.stop(now);
      const keyAt = now + (cutting ? v.cutGapSeconds : 0);
      if (keyed) key(e, keyAt, urgency, false);
      onAir = { ...playThroughRadio(e, buffer, keyAt + v.delaySeconds, voiceGain(line)), urgency };
    });
  }

  return {
    say(e, said, urgency, keyed) {
      const line = crewLine(said, crew());
      const now = e.ctx.currentTime;
      const busy = onAir !== null && onAir.endsAt > now;
      if (!busy || RANK[urgency] > RANK[onAir!.urgency]) {
        waiting = null;
        start(e, line, urgency, keyed);
        return;
      }
      // Wait for the voice on air to finish; a newer waiting line replaces an older one.
      waiting = { line, urgency, since: now, keyed };
      const next = waiting;
      window.setTimeout(
        () => {
          if (waiting !== next) return;
          waiting = null;
          if (e.ctx.currentTime - next.since <= t.voice.staleSeconds) start(e, next.line, next.urgency, next.keyed);
          // Waited too long to be worth saying: a warning still gets its beeps.
          else if (next.keyed && next.urgency !== 'info') key(e, e.ctx.currentTime, next.urgency, true);
        },
        (onAir!.endsAt - now + 0.15) * 1000,
      );
    },
    warm(e, lines) {
      for (const line of lines) void load(e, crewLine(line, crew()));
    },
    hush(e) {
      waiting = null;
      asked++;
      onAir?.stop(e.ctx.currentTime);
      onAir = null;
    },
  };
}

/**
 * Plays a recorded line as if over a handheld: band-limited, a little
 * driven, a faint static bed under it, and a burst of static when the mic is
 * let go. `trim` evens the line's loudness with the others (voiceGain), before
 * the drive so a quiet recording gets the same bite. Returns when it ends and how to cut it short.
 */
function playThroughRadio(e: Engine, buffer: AudioBuffer, at: number, trim: number): { stop: (at: number) => void; endsAt: number } {
  const v = t.voice;
  const ctx = e.ctx;
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const low = ctx.createBiquadFilter();
  low.type = 'highpass';
  low.frequency.value = v.lowHz;
  const high = ctx.createBiquadFilter();
  high.type = 'lowpass';
  high.frequency.value = v.highHz;
  // Soft clipping: a cheap radio's small speaker pushed a little hard.
  const drive = ctx.createWaveShaper();
  drive.curve = softClip(v.drive);
  const level = ctx.createGain();
  level.gain.value = v.level;
  const even = ctx.createGain();
  even.gain.value = trim;
  src.connect(even).connect(low).connect(high).connect(drive).connect(level).connect(e.buses.radio);

  const seconds = buffer.duration;
  // Static under the voice while the mic is keyed.
  const bed = ctx.createBufferSource();
  bed.buffer = e.noise;
  bed.loop = true;
  const bedFilter = ctx.createBiquadFilter();
  bedFilter.type = 'bandpass';
  bedFilter.frequency.value = t.radio.bandHz;
  bedFilter.Q.value = t.radio.bandQ;
  const bedGain = ctx.createGain();
  bedGain.gain.setValueAtTime(0, at);
  bedGain.gain.linearRampToValueAtTime(v.staticLevel, at + 0.02);
  bedGain.gain.setValueAtTime(v.staticLevel, at + seconds);
  bedGain.gain.linearRampToValueAtTime(0, at + seconds + 0.03);
  bed.connect(bedFilter).connect(bedGain).connect(e.buses.radio);

  src.start(at);
  bed.start(at, Math.random());
  bed.stop(at + seconds + 0.05);

  let cut = false;
  src.onended = (): void => {
    // Letting go of the mic: a short burst of static (not when cut off).
    if (!cut) hiss(e, ctx.currentTime, 'radio', v.tailSeconds, v.tailLevel, 'bandpass', t.radio.bandHz, t.radio.bandQ);
    window.setTimeout(() => {
      for (const node of [src, even, low, high, drive, level, bed, bedFilter, bedGain]) node.disconnect();
    }, 200);
  };
  return {
    endsAt: at + seconds + v.tailSeconds,
    stop(when) {
      cut = true;
      // A quick fade, so cutting in doesn't click.
      level.gain.setTargetAtTime(0, when, 0.01);
      bedGain.gain.setTargetAtTime(0, when, 0.01);
      try {
        src.stop(when + 0.06);
        bed.stop(when + 0.06);
      } catch {
        // already stopped
      }
    },
  };
}

/** A gentle tanh curve for the radio's drive (amount 1 is nearly clean). */
function softClip(amount: number): Float32Array<ArrayBuffer> {
  const n = 1024;
  const curve = new Float32Array(new ArrayBuffer(n * 4));
  const norm = Math.tanh(amount);
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    curve[i] = Math.tanh(amount * x) / norm;
  }
  return curve;
}

// ------------------------------------------------------ pipe handler sounds

/**
 * The pipe handler's recorded sounds (packs/handler/). Only rigs with the
 * upgrade ever ask for them, so nothing loads until the first one is wanted;
 * then all six load together. A sound that arrives a moment late (the very
 * first one, while the files load) still plays; one later than that is let go.
 */
function createHandlerSounds(): { play(e: Engine, sound: HandlerSound): void } {
  const buffers = new Map<HandlerSound, AudioBuffer>();
  let loading = false;
  const waiting: { sound: HandlerSound; at: number }[] = [];

  function load(e: Engine): void {
    loading = true;
    for (const sound of Object.keys(handlerTuning.sound.files) as HandlerSound[]) {
      fetch(handlerFile(sound))
        .then((res) => (res.ok ? res.arrayBuffer() : Promise.reject(new Error(String(res.status)))))
        .then((bytes) => e.ctx.decodeAudioData(bytes))
        .then((buffer) => {
          buffers.set(sound, buffer);
          // Play any that asked for this sound while it loaded, if not too late.
          for (let i = waiting.length - 1; i >= 0; i--) {
            const w = waiting[i]!;
            if (w.sound !== sound) continue;
            waiting.splice(i, 1);
            if (e.ctx.currentTime - w.at <= handlerTuning.sound.lateSeconds) shot(e, buffer, e.ctx.currentTime, handlerLevel(sound));
          }
        })
        .catch(() => undefined);
    }
  }

  return {
    play(e, sound) {
      const buffer = buffers.get(sound);
      if (buffer) {
        shot(e, buffer, e.ctx.currentTime, handlerLevel(sound));
        return;
      }
      if (!loading) load(e);
      waiting.push({ sound, at: e.ctx.currentTime });
      if (waiting.length > handlerTuning.sound.maxQueued) waiting.shift();
    },
  };
}
