// Plays the rig floor's recorded sounds and the ambience on the machinery
// bus (src/audio/floorsounds.ts says what and how loud): the slips, tongs,
// spinner, iron roughneck, elevators and the top drive's groan as one-shots,
// and six loops under the machinery: wind on the mast, rain and sleet on the
// doghouse roof, the shale shaker, the flowline and the flare.
//
// Nothing loads until sound has started; the loops then load once and run
// silent until wanted. A one-shot asked for while its file loads still plays
// if it arrives within lateSeconds.

import t from '../data/tuning/floorsound.json';
import audioTuning from '../data/tuning/audio.json';
import type { TourState } from '../sim/tour';
import {
  AMBIENT_LOOPS,
  FLOOR_SOUNDS,
  ambientLevels,
  floorFile,
  floorLevel,
  groanNow,
  torqueShare,
  type AmbientLoop,
  type FloorSound,
  type SceneAmbient,
} from './floorsounds';

export interface Ambience {
  /** Each frame while the rig sounds: what the scene posted, its weather, and the flare (0 to 1). */
  frame(state: TourState, scene: SceneAmbient | null, flare: number, posted: readonly FloorSound[]): void;
  /** Fades the loops out (paused, or the tour over). */
  quiet(): void;
}

/**
 * Plays a one-off recording (slips, tongs, a clank, the pipe handler). Each
 * play is a touch higher or lower and louder or softer than the last, so a
 * sound heard at every connection doesn't turn into a sample on repeat
 * (audit fix L13). Math.random is fine here: sound is not the sim.
 */
export function playShot(ctx: AudioContext, buffer: AudioBuffer, level: number, out: AudioNode, at = ctx.currentTime): void {
  const v = audioTuning.variation;
  const either = (): number => Math.random() * 2 - 1;
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  src.playbackRate.value = 1 + v.pitch * either();
  const g = ctx.createGain();
  g.gain.value = level * 10 ** ((v.levelDb * either()) / 20);
  src.connect(g).connect(out);
  src.onended = (): void => g.disconnect();
  src.start(at);
}

/** Every recording fetched so far, by its path: the rig's own sounds and rig move day's share them. */
const files = new Map<string, Promise<AudioBuffer>>();

/** Fetches and decodes a recording once; one that fails is tried again the next time it's asked for. */
export function loadSound(ctx: AudioContext, path: string): Promise<AudioBuffer> {
  let file = files.get(path);
  if (!file) {
    file = fetch(path)
      .then((res) => (res.ok ? res.arrayBuffer() : Promise.reject(new Error(String(res.status)))))
      .then((bytes) => ctx.decodeAudioData(bytes));
    files.set(path, file);
    file.catch(() => files.delete(path));
  }
  return file;
}

/**
 * `out` is where everything plays (the machinery bus, under the incident
 * duck); `muffle` is the low-pass over the whole machinery bus that heavy
 * snow closes.
 */
export function createAmbience(ctx: AudioContext, out: AudioNode, muffle: BiquadFilterNode): Ambience {
  const shots = new Map<FloorSound, AudioBuffer>();
  const waiting: { sound: FloorSound; at: number }[] = [];
  const loops = new Map<AmbientLoop, GainNode>();
  let hiss: GainNode | null = null;
  let rumble: GainNode | null = null;
  let loaded = false;
  let prevShare = 0;
  let wasStalled = false;
  let lastGroan = -Infinity;
  let lastMixAt = -Infinity;

  // The kick's hiss: the flowline loop again, high-passed and pitched up.
  function startHiss(buffer: AudioBuffer): void {
    const pad = t.loopPadSeconds;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    src.loopStart = pad;
    src.loopEnd = pad + t.loopSeconds.flowline;
    src.playbackRate.value = 1.6;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 1800;
    const g = ctx.createGain();
    g.gain.value = 0;
    src.connect(hp).connect(g).connect(out);
    src.start(0, pad + 3);
    hiss = g;
    // The kick's rumble: the same loop an octave down under a low-pass.
    const low = ctx.createBufferSource();
    low.buffer = buffer;
    low.loop = true;
    low.loopStart = pad;
    low.loopEnd = pad + t.loopSeconds.flowline;
    low.playbackRate.value = 0.5;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 160;
    const lg = ctx.createGain();
    lg.gain.value = 0;
    low.connect(lp).connect(lg).connect(out);
    low.start(0, pad + 1);
    rumble = lg;
  }

  function load(): void {
    loaded = true;
    for (const sound of FLOOR_SOUNDS) {
      loadSound(ctx, floorFile(sound))
        .then((buffer) => {
          shots.set(sound, buffer);
          for (let i = waiting.length - 1; i >= 0; i--) {
            const w = waiting[i]!;
            if (w.sound !== sound) continue;
            waiting.splice(i, 1);
            if (ctx.currentTime - w.at <= t.lateSeconds) playShot(ctx, buffer, floorLevel(sound), out);
          }
        })
        .catch(() => undefined);
    }
    // Each loop file holds the loop with loopPadSeconds of its own sound
    // before and after, so looping the middle stays seamless.
    const pad = t.loopPadSeconds;
    AMBIENT_LOOPS.forEach((name, i) => {
      loadSound(ctx, floorFile(name))
        .then((buffer) => {
          const src = ctx.createBufferSource();
          src.buffer = buffer;
          src.loop = true;
          src.loopStart = pad;
          src.loopEnd = pad + t.loopSeconds[name];
          const g = ctx.createGain();
          g.gain.value = 0;
          src.connect(g).connect(out);
          // Started at different points so the loops don't line up.
          src.start(0, pad + ((i * 1.7) % t.loopSeconds[name]));
          loops.set(name, g);
          if (name === 'flowline') startHiss(buffer);
        })
        .catch(() => undefined);
    });
  }

  function play(sound: FloorSound): void {
    const buffer = shots.get(sound);
    if (buffer) playShot(ctx, buffer, floorLevel(sound), out);
    else {
      waiting.push({ sound, at: ctx.currentTime });
      if (waiting.length > t.maxQueued) waiting.shift();
    }
  }

  function setLevels(levels: Partial<Record<AmbientLoop, number>>, hissLevel: number, muffleHz: number, rumbleLevel = 0): void {
    const now = ctx.currentTime;
    const tc = t.smoothSeconds / 3;
    for (const name of AMBIENT_LOOPS) loops.get(name)?.gain.setTargetAtTime(levels[name] ?? 0, now, tc);
    hiss?.gain.setTargetAtTime(hissLevel, now, tc);
    rumble?.gain.setTargetAtTime(rumbleLevel, now, tc);
    muffle.frequency.setTargetAtTime(muffleHz, now, tc);
  }

  return {
    frame(state, scene, flare, posted) {
      if (!loaded) load();
      for (const sound of posted) play(sound);
      // The top drive groans as its torque climbs past the mark, or it stalls.
      const share = torqueShare(state);
      if (groanNow(prevShare, share, wasStalled, state.stalled, ctx.currentTime - lastGroan)) {
        play('groan');
        lastGroan = ctx.currentTime;
      }
      prevShare = share;
      wasStalled = state.stalled;
      // The loops follow the rig ten times a second, like the hum: plenty for
      // the ear, and it keeps Web Audio's list of scheduled changes short.
      if (ctx.currentTime - lastMixAt < 0.1) return;
      lastMixAt = ctx.currentTime;
      const mix = ambientLevels(state, scene, flare);
      setLevels(mix.loops, mix.kickHiss, mix.muffleHz, mix.kickRumble);
    },
    quiet() {
      lastMixAt = -Infinity;
      setLevels({}, 0, t.muffle.openHz);
    },
  };
}
