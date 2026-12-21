// The blowout's sound (audit fix L1, 21 Dec 2026): the gas roaring out of the
// hole, then the fire, under the horn. All from the game's own noise, no
// recordings. The sim stops when a well is lost, so everything else on the
// rig goes quiet; this is what is left, and it should be the loudest thing in
// the game.
//
// The levels follow what the 3D window shows (blowout.ts blowoutLook, posted
// with the scene's weather). With no window (Flat, or the report card up) the
// roar carries on by the tour's own clock for a few seconds, then dies away
// under the report. Numbers: src/data/tuning/audio.json `blowout`.

import t from '../data/tuning/audio.json';
import { blowoutLook } from '../render/blowout';
import { burnsGas, type TourState } from '../sim/tour';
import type { SceneAmbient } from './floorsounds';

const B = t.blowout;

export interface BlowoutMix {
  /** 0 to 1: gas and mud tearing up through the floor. */
  roar: number;
  /** 0 to 1: the fire. */
  fire: number;
  /** 0 to 1: the ground rumbling when the well has broken down below (nothing at the surface). */
  ground: number;
}

const SILENT: BlowoutMix = { roar: 0, fire: 0, ground: 0 };

/**
 * How loud each part is. `sinceLost` and `sinceSeen` are real seconds since
 * the well was lost and since the 3D window last drew it.
 */
export function blowoutMix(state: TourState, scene: SceneAmbient | null, sinceLost: number, sinceSeen: number): BlowoutMix {
  if (!state.lost) return SILENT;
  const look = scene?.blowout ?? blowoutLook(state.lost.reason, sinceLost, undefined, burnsGas(state));
  const away = scene?.blowout ? 1 : B.unseenShare * Math.min(1, Math.max(0, 1 - (Math.min(sinceLost, sinceSeen) - B.unseenHoldS) / B.unseenFadeS));
  return {
    roar: look.spray * away,
    fire: look.fire * away,
    ground: state.lost.reason === 'underground' ? Math.min(1, sinceLost / B.groundRiseS) * away : 0,
  };
}

export interface BlowoutSound {
  /** Ten times a second while the rig sounds. */
  set(mix: BlowoutMix): void;
}

export function createBlowoutSound(ctx: AudioContext, out: AudioNode, noise: AudioBuffer): BlowoutSound {
  /** The running sources and their levels; null while there is no blowout, so ordinary drilling pays nothing. */
  let on: { roar: GainNode; fire: GainNode; ground: GainNode; stop: () => void } | null = null;

  function start(): NonNullable<typeof on> {
    const sources: AudioScheduledSourceNode[] = [];
    const nodes: AudioNode[] = [];
    const bus = (): GainNode => {
      const g = ctx.createGain();
      g.gain.value = 0;
      g.connect(out);
      nodes.push(g);
      return g;
    };
    /** Looped noise through a filter, at a level. */
    const layer = (to: AudioNode, type: BiquadFilterType, hz: number, q: number, level: number, rate: number): GainNode => {
      const src = ctx.createBufferSource();
      src.buffer = noise;
      src.loop = true;
      src.playbackRate.value = rate;
      const f = ctx.createBiquadFilter();
      f.type = type;
      f.frequency.value = hz;
      f.Q.value = q;
      const g = ctx.createGain();
      g.gain.value = level;
      src.connect(f).connect(g).connect(to);
      src.start(0, Math.random() * noise.duration);
      sources.push(src);
      nodes.push(src, f, g);
      return g;
    };
    /** Makes a layer surge: a slow sine on its level. */
    const surge = (g: GainNode, hz: number, depth: number): void => {
      const osc = ctx.createOscillator();
      osc.frequency.value = hz;
      const d = ctx.createGain();
      d.gain.value = depth;
      osc.connect(d).connect(g.gain);
      osc.start();
      sources.push(osc);
      nodes.push(osc, d);
    };
    const roar = bus();
    const r = B.roar;
    // The weight of it, the jet itself (what a phone speaker can play), and the gas screaming at the lip.
    surge(layer(roar, 'lowpass', r.lowHz, 0.7, r.lowLevel, 0.9), 0.43, r.lowLevel * r.surge);
    surge(layer(roar, 'bandpass', r.jetHz, r.jetQ, r.jetLevel, 1), 0.71, r.jetLevel * r.surge);
    surge(layer(roar, 'bandpass', r.screamHz, r.screamQ, r.screamLevel, 1.07), 5.3, r.screamLevel * r.surge);
    const fire = bus();
    const f = B.fire;
    // The fire breathes slower and deeper than the jet, with crackle on top.
    surge(layer(fire, 'lowpass', f.lowHz, 0.8, f.lowLevel, 0.6), 1.9, f.lowLevel * f.surge);
    surge(layer(fire, 'bandpass', f.bodyHz, 0.6, f.bodyLevel, 0.8), 3.1, f.bodyLevel * f.surge);
    const crackle = ctx.createBufferSource();
    crackle.buffer = crackles();
    crackle.loop = true;
    const cg = ctx.createGain();
    cg.gain.value = f.crackleLevel;
    crackle.connect(cg).connect(fire);
    crackle.start();
    sources.push(crackle);
    nodes.push(crackle, cg);
    const ground = bus();
    surge(layer(ground, 'lowpass', B.ground.lowHz, 0.8, B.ground.lowLevel, 0.5), 0.6, B.ground.lowLevel * 0.4);
    // The second band is the ground heard through a phone speaker.
    layer(ground, 'bandpass', B.ground.midHz, 0.8, B.ground.midLevel, 0.6);
    return {
      roar,
      fire,
      ground,
      stop: () => {
        for (const s of sources) s.stop();
        for (const n of nodes) n.disconnect();
      },
    };
  }

  /** A few seconds of pops: short decaying bursts at random moments (sound is not the sim, so Math.random is fine). */
  function crackles(): AudioBuffer {
    const f = B.fire;
    const buffer = ctx.createBuffer(1, Math.round(ctx.sampleRate * f.crackleLoopS), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    const decay = ctx.sampleRate * f.crackleDecayS;
    for (let n = 0; n < f.crackleLoopS * f.cracklesPerS; n++) {
      const at = Math.floor(Math.random() * (data.length - decay * 6));
      const loud = 0.25 + 0.75 * Math.random() ** 3;
      for (let i = 0; i < decay * 6; i++) data[at + i]! += (Math.random() * 2 - 1) * loud * Math.exp(-i / decay);
    }
    return buffer;
  }

  return {
    set(mix) {
      const loud = mix.roar + mix.fire + mix.ground > 0.001;
      if (!on) {
        if (!loud) return;
        on = start();
      }
      const now = ctx.currentTime;
      on.roar.gain.setTargetAtTime(mix.roar * B.roar.level, now, B.smoothS);
      on.fire.gain.setTargetAtTime(mix.fire * B.fire.level, now, B.smoothS);
      on.ground.gain.setTargetAtTime(mix.ground * B.ground.level, now, B.smoothS);
      if (!loud) {
        // Over: let the last of it fade, then free the sources.
        const old = on;
        on = null;
        window.setTimeout(old.stop, B.smoothS * 6000);
      }
    },
  };
}
