// Rig move day's running order: which shot is playing, how far the mast
// leans and where the camera stands, worked out from the clock alone, so it
// plays the same every time and the tests can check it. Numbers in
// src/data/tuning/move.json.

import tuning from '../../data/tuning/move.json';
import type { Shot } from '../shot';
import type { SiteKind } from '../site';

const T = tuning;
/** The longest a move waits for its rig to load, seconds. */
export const MOVE_WAIT_S = T.waitS;
export type ShotName = keyof typeof T.shots;
export type MoveKind = 'full' | 'short';
/** How the rig gets to its next well. */
export type MoveWay = keyof typeof T.runs;

interface View {
  at: number[][];
  look: number[][];
  fovDeg: number[];
}

/** The way a rig goes, by what it stands on: offshore ones float, land rigs go by road or walk their pad. */
export function moveWay(site: SiteKind, pad: boolean): MoveWay {
  return site === 'jackup' || site === 'semi' ? site : pad ? 'pad' : 'road';
}

/** How dark the picture is, 0 to 1: it opens from black, dips between shots and goes out at the end. */
export function fadeAt(way: MoveWay, kind: MoveKind, t: number): number {
  const { s, left } = shotAt(way, kind, t);
  return Math.max(0, 1 - Math.min(s, left) / T.fadeS);
}

/** How long a move plays, s. */
export function moveSeconds(way: MoveWay, kind: MoveKind): number {
  return (T.runs[way][kind] as ShotName[]).reduce((sum, name) => sum + T.shots[name].seconds, 0);
}

/** The shot playing `t` seconds in, how far into it (0 to 1, and in seconds), and the seconds left of it. The last one holds at its end. */
export function shotAt(way: MoveWay, kind: MoveKind, t: number): { name: ShotName; f: number; s: number; left: number } {
  const names = T.runs[way][kind] as ShotName[];
  let from = 0;
  for (const name of names) {
    const long = T.shots[name].seconds;
    if (t < from + long || name === names[names.length - 1]) {
      const s = Math.min(long, Math.max(0, t - from));
      return { name, f: s / long, s, left: long - s };
    }
    from += long;
  }
  throw new Error('no shots');
}

const lerp = (a: number, b: number, f: number): number => a + (b - a) * f;
const smooth = (f: number): number => f * f * (3 - 2 * f);
const clamp = (f: number): number => Math.min(1, Math.max(0, f));

/** Something heavy setting off: it hangs, breaks over, then keeps its pace. */
const breakOver = (f: number): number => (f < 0.45 ? (f * f) / 0.45 / 1.55 : (2 * f - 0.45) / 1.55);
/** The same coming to rest: it keeps its pace, then is let down by hand. */
const settle = (f: number): number => 1 - breakOver(1 - f);

/** How far the mast leans from upright, degrees, in a shot (90 lying on its stand). On the road it lies on the truck. */
export function mastDeg(name: ShotName, s: number): number {
  const M = T.mast;
  const long = T.shots[name].seconds;
  const span = (d: number[], ease: (f: number) => number, from: number, to: number): number => lerp(d[0]!, d[1]!, ease(clamp((s - from) / (to - from))));
  /** Rocks as it takes its weight, `ago` seconds since. */
  const shudder = (ago: number): number => (ago <= 0 ? 0 : M.shudderDeg * Math.exp(-ago / M.shudderS) * Math.sin(ago * 2 * Math.PI * M.shudderHz));
  switch (name) {
    case 'lower':
      return span(M.lowerDeg, breakOver, 0.8, long);
    case 'land': {
      const down = long - 1.3;
      return span(M.landDeg, settle, 0, down) - Math.abs(shudder(s - down)) * 0.6;
    }
    case 'lift':
      return span(M.liftDeg, breakOver, 0.6, long);
    case 'stand': {
      const up = long - 2.6;
      return span(M.standDeg, settle, 0, up) + shudder(s - up) * 0.5;
    }
    default:
      return 90;
  }
}

/** How far the rig has walked `s` seconds into a stride of the pad walk, in strides, how high it is off its mats and its feet off the ground (0 to 1), and how far ahead its feet are of where they stand under it (strides). */
export function walkAt(s: number): { gone: number; rigUp: number; feetUp: number; reach: number } {
  const n = Math.floor(s);
  const f = s - n;
  const part = (from: number, to: number): number => smooth(clamp((f - from) / (to - from)));
  // Weight on the feet, push, weight off, feet swing ahead for the next.
  const push = part(0.16, 0.56);
  const swing = part(0.74, 0.96);
  return { gone: n + push, rigUp: part(0, 0.16) - part(0.56, 0.68), feetUp: part(0.68, 0.74) - part(0.95, 1), reach: 0.5 - push + swing };
}

/** How many strides a pad shot's walk takes, and how many are done `s` seconds in (`arrived` once they all are). The last shot's ends doneS before it does; the close look is from the middle of the walk. */
export function stridesAt(name: ShotName, s: number): { strides: number; at: number; arrived: boolean } {
  const W = T.walk;
  const long = T.shots[name].seconds;
  if (name !== 'walk') return { strides: long / W.strideS + 1, at: s / W.strideS, arrived: false };
  const strides = Math.floor((long - W.doneS) / W.strideS);
  const at = Math.max(0, strides - Math.max(0, (long - W.doneS - s) / W.strideS));
  return { strides, at, arrived: at >= strides };
}

/** How far along its road the first truck is `s` seconds into a shot, m. */
export function leadAt(name: 'gate' | 'road', s: number): number {
  return name === 'gate' ? 27 + s * T.convoy.gateMps : T.convoy.roadFromM + s * T.convoy.roadMps;
}

/** A number that runs from one end to the other over a sea shot, setting off or settling slowly. */
export function seaRun(name: ShotName, table: Record<string, number[]>, s: number): number {
  const [from, to] = table[name] ?? [0, 0];
  const long = T.shots[name].seconds;
  const ends = T.shots[name] as { golden?: string };
  // The last shot comes to rest with time to look at it; the others are cut into and out of on the move.
  const f = ends.golden ? settle(clamp(s / (long - 2.4))) : name === 'jackDown' || name === 'deballast' ? settle(clamp(s / (long - 0.8))) : s / long;
  return lerp(from!, to!, f);
}

/** The camera for a shot, in a window `aspect` wide for its height, `grow` times the single's size, over a pad at `ground`, moved `out` along with a bigger floor's corner. */
export function moveCamera(name: ShotName, f: number, aspect: number, grow: number, ground: number, out = 0): Shot {
  const S = T.shots[name] as { wide: View; tall: View; hour?: number; golden?: 'sunset' };
  const wide = clamp((aspect - 0.6) / (1.5 - 0.6));
  const ease = smooth(f);
  const spot = (k: 'at' | 'look', i: number): number => lerp(lerp(S.tall[k][0]![i]!, S.tall[k][1]![i]!, ease), lerp(S.wide[k][0]![i]!, S.wide[k][1]![i]!, ease), wide);
  const point = (k: 'at' | 'look'): { x: number; y: number; z: number } => ({ x: spot(k, 0) * grow + out, y: ground + spot(k, 1) * (k === 'at' ? 1 : grow), z: spot(k, 2) * grow + out });
  return {
    position: point('at'),
    target: point('look'),
    fovDeg: lerp(lerp(S.tall.fovDeg[0]!, S.tall.fovDeg[1]!, ease), lerp(S.wide.fovDeg[0]!, S.wide.fovDeg[1]!, ease), wide),
    ...(S.golden ? { golden: S.golden } : { hour: S.hour ?? 12 }),
    gasUnits: 0,
  };
}
