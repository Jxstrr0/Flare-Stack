// Rig move day's sounds (docs/MOVE.md): the power pack and its rams, trucks on
// gravel, tugs, jacks and the sea. They come from the scene's own clock, so
// each lands on what you see: a motor labours only while the mast turns, and
// the thud is the mast touching its stand. Most are recordings the rig already
// has; the sea and the gravel are the game's own noise.
//
// moveMix and moveHits are pure (the tests check them); createMoveSound plays
// them on the machinery bus. Numbers: src/data/tuning/move.json `sound`.

import tuning from '../data/tuning/move.json';
import { fadeAt, leadAt, mastDeg, moveCamera, seaRun, shotAt, stridesAt, walkAt, type MoveKind, type MoveWay, type ShotName } from '../render/move/plan';
import { loadSound, playShot } from './ambience';

const S = tuning.sound;

export type MoveLayer = keyof typeof S.layers;
export type MoveHit = keyof typeof S.hitFiles | 'thud';

/** A move as it plays: which one, and how far in, s. Still `loading`, it only fetches its sounds. */
export interface MoveClock {
  way: MoveWay;
  kind: MoveKind;
  t: number;
  loading: boolean;
}

/** A layer that is a recording, or one that is filtered noise. */
type LayerDef = { file: string; seconds: number; midsDb?: number } | { filter: BiquadFilterType; hz: number; q: number; swellHz: number; swell: number };
const LAYERS = S.layers as Record<MoveLayer, LayerDef>;
/** Level, rate, and the share of the level that is there with nothing moving. */
const SHOTS = S.shots as unknown as Record<ShotName, Partial<Record<MoveLayer, [number, number, number]>>>;
const HITS = S.hits as unknown as Partial<Record<ShotName, [number, MoveHit, number][]>>;
const STRIDE = S.stride as unknown as [number, MoveHit, number][];

const clamp01 = (x: number): number => Math.min(1, Math.max(0, x));

/** How hard the machines work `s` seconds into a shot, 0 to 1: how fast what they move is moving, or how near the trucks are. */
export function workAt(name: ShotName, s: number): number {
  /** How fast a number changes, a second, over the time it takes the mast to rock once (so its rocking doesn't count). */
  const speed = (of: (s: number) => number, w = 0.5 / tuning.mast.shudderHz): number => Math.abs(of(s + w) - of(s - w)) / (2 * w);
  switch (name) {
    case 'lower':
    case 'land':
    case 'lift':
    case 'stand':
      return clamp01(speed((x) => mastDeg(name, x)) / S.fullDegPerS);
    case 'step':
    case 'walk': {
      const { at, strides } = stridesAt(name, s);
      const [a, b] = [walkAt(Math.min(strides, Math.max(0, at - 0.02))), walkAt(Math.min(strides, at + 0.02))];
      const pushed = Math.abs(b.gone - a.gone);
      // The lift is short and heavy; the feet swing ahead with nothing on them.
      const moved = pushed + 0.4 * Math.abs(b.rigUp - a.rigUp) + 0.3 * Math.abs(b.reach + b.gone - a.reach - a.gone);
      return clamp01(moved / 0.04 / S.fullPush);
    }
    case 'gate':
    case 'road': {
      // The lead truck and the next one behind it, from where the camera stands.
      const cam = moveCamera(name, s / tuning.shots[name].seconds, 1, 1, 0).position;
      const across = (name === 'gate' ? 6 : 0) - cam.z;
      const near = (along: number): number => S.nearM / Math.max(S.nearM, Math.hypot(along - cam.x, across));
      const lead = leadAt(name, s);
      return clamp01(Math.hypot(near(lead), near(lead - tuning.convoy.gapM)));
    }
    case 'jackupTow':
    case 'semiTow':
      return 1;
    default: {
      const table: Record<string, number[]> = name in tuning.sea.legsM ? tuning.sea.legsM : tuning.sea.upM;
      return clamp01(speed((x) => seaRun(name, table, Math.min(tuning.shots[name].seconds, Math.max(0, x))), 0.1) / S.fullMps);
    }
  }
}

/** Each running sound's level and rate `t` seconds into a move; what isn't in the shot is left out. */
export function moveMix(way: MoveWay, kind: MoveKind, t: number): Partial<Record<MoveLayer, { level: number; rate: number }>> {
  const { name, s } = shotAt(way, kind, t);
  const work = workAt(name, s);
  const cut = 1 - S.cutDip * fadeAt(way, kind, t);
  const mix: Partial<Record<MoveLayer, { level: number; rate: number }>> = {};
  for (const [layer, [level, rate, still]] of Object.entries(SHOTS[name]) as [MoveLayer, [number, number, number]][]) {
    mix[layer] = { level: level * (still + (1 - still) * work) * cut, rate };
  }
  return mix;
}

/** The one-offs from `from` up to `to` seconds into a move, in order, each with its time. */
export function moveHits(way: MoveWay, kind: MoveKind, from: number, to: number): { at: number; sound: MoveHit; level: number }[] {
  const out: { at: number; sound: MoveHit; level: number }[] = [];
  let start = 0;
  for (const name of tuning.runs[way][kind] as ShotName[]) {
    const long = tuning.shots[name].seconds;
    const hits = [...(HITS[name] ?? [])];
    if (way === 'pad') {
      for (let n = 0; n < Math.floor(stridesAt(name, 0).strides); n++) {
        for (const [share, sound, level] of STRIDE) hits.push([(n + share) * tuning.walk.strideS, sound, level]);
      }
    }
    for (const [s, sound, level] of hits) if (s < long && start + s >= from && start + s < to) out.push({ at: start + s, sound, level });
    start += long;
  }
  return out.sort((a, b) => a.at - b.at);
}

export interface MoveSound {
  /** Once a frame: the move as it plays, or null when none does (over, skipped or paused): it all fades out at once. */
  set(now: MoveClock | null): void;
}

/** `out` is the machinery bus; `thud` plays the game's own thump at a level. */
export function createMoveSound(ctx: AudioContext, out: AudioNode, noise: AudioBuffer, thud: (level: number) => void): MoveSound {
  /** The move being heard; null in between, so ordinary drilling pays nothing. */
  let on: { t: number; gain: GainNode; layers: Map<MoveLayer, { gain: GainNode; rate: AudioParam | null }>; hits: Map<MoveHit, AudioBuffer>; stop: () => void } | null = null;

  /** The loading move has asked for its recordings: once, not every frame it waits. */
  let asked = false;

  /** The recordings a move wants, fetched (or already had: the rig plays most of them too). */
  function fetchAll(way: MoveWay, kind: MoveKind, have: { layer(layer: MoveLayer, buffer: AudioBuffer | null): void; hit(sound: MoveHit, buffer: AudioBuffer): void }): void {
    const names = tuning.runs[way][kind] as ShotName[];
    for (const layer of new Set(names.flatMap((n) => Object.keys(SHOTS[n]) as MoveLayer[]))) {
      const def = LAYERS[layer];
      if ('file' in def) loadSound(ctx, def.file).then((b) => have.layer(layer, b)).catch(() => undefined);
      else have.layer(layer, null);
    }
    for (const sound of new Set(moveHits(way, kind, 0, Infinity).map((h) => h.sound))) {
      if (sound !== 'thud') loadSound(ctx, S.hitFiles[sound]).then((b) => have.hit(sound, b)).catch(() => undefined);
    }
  }

  function start({ way, kind, t }: MoveClock): NonNullable<typeof on> {
    const gain = ctx.createGain();
    gain.connect(out);
    const sources: AudioScheduledSourceNode[] = [];
    let over = false;
    const run: NonNullable<typeof on> = {
      t,
      gain,
      layers: new Map(),
      hits: new Map(),
      stop: () => {
        over = true;
        for (const s of sources) s.stop();
        gain.disconnect();
      },
    };
    fetchAll(way, kind, {
      hit: (sound, buffer) => run.hits.set(sound, buffer),
      layer(layer, buffer) {
        if (over) return;
        const def = LAYERS[layer];
        const src = ctx.createBufferSource();
        src.buffer = buffer ?? noise;
        src.loop = true;
        const shape = ctx.createBiquadFilter();
        const level = ctx.createGain();
        level.gain.value = 0;
        src.connect(shape).connect(level).connect(gain);
        sources.push(src);
        if ('file' in def) {
          src.loopStart = S.loopPadSeconds;
          src.loopEnd = S.loopPadSeconds + def.seconds;
          shape.type = 'peaking';
          shape.frequency.value = S.midsHz;
          shape.Q.value = 0.6;
          shape.gain.value = def.midsDb ?? 0;
          src.start(0, S.loopPadSeconds);
        } else {
          shape.type = def.filter;
          shape.frequency.value = def.hz;
          shape.Q.value = def.q;
          // Waves, or ruts, come and go.
          const breath = ctx.createGain();
          shape.disconnect();
          shape.connect(breath).connect(level);
          const swell = ctx.createOscillator();
          const depth = ctx.createGain();
          swell.frequency.value = def.swellHz;
          depth.gain.value = def.swell;
          swell.connect(depth).connect(breath.gain);
          swell.start();
          sources.push(swell);
          src.start(0, Math.random());
        }
        run.layers.set(layer, { gain: level, rate: 'file' in def ? src.playbackRate : null });
      },
    });
    return run;
  }

  return {
    set(now) {
      if (now?.loading) {
        if (!asked) fetchAll(now.way, now.kind, { layer: () => undefined, hit: () => undefined });
        asked = true;
        return;
      }
      asked = false;
      if (!now) {
        if (!on) return;
        const old = on;
        on = null;
        old.gain.gain.setTargetAtTime(0, ctx.currentTime, S.stopS);
        window.setTimeout(old.stop, S.stopS * 6000);
        return;
      }
      on ??= start(now);
      const mix = moveMix(now.way, now.kind, now.t);
      for (const [layer, l] of on.layers) {
        const m = mix[layer];
        l.gain.gain.setTargetAtTime(m?.level ?? 0, ctx.currentTime, S.smoothS);
        if (m && l.rate) l.rate.setTargetAtTime(m.rate, ctx.currentTime, S.smoothS);
      }
      for (const { sound, level } of moveHits(now.way, now.kind, on.t, now.t)) {
        if (sound === 'thud') thud(level);
        else {
          const buffer = on.hits.get(sound);
          if (buffer) playShot(ctx, buffer, level, on.gain);
        }
      }
      on.t = now.t;
    },
  };
}
