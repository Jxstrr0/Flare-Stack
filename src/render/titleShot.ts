// The start screen's live view: a camera out on the lease at dusk, the
// derrick under its floods and the flare burning past it (Kelbo picked the
// "Night rig" start screen, 19 Dec 2026, and asked for it in live 3D).
// It is a shot (src/render/shot.ts), worked out fresh each frame from the
// screen's shape and the tour's date. Numbers in src/data/tuning/title.json.

import type { TourState } from '../sim/tour';
import { wallClock } from '../sim/clock';
import { dayOfYear, sunElevationDeg } from './look';
import type { Shot } from './shot';
import tuning from '../data/tuning/title.json';

type V3 = [number, number, number];

/**
 * The first evening hour the sun is `belowDeg` under the horizon on this day
 * of the year: blue hour, with the floods on and a glow left in the west.
 * Null if it never gets that low (a northern summer).
 */
export function duskHour(dayN: number, belowDeg: number): number | null {
  // From mid-afternoon to midnight in three-minute steps.
  for (let h = 14; h < 24; h += 0.05) {
    if (sunElevationDeg(dayN, h) <= belowDeg) return Math.round(h * 100) / 100;
  }
  return null;
}

const lerp = (a: number, b: number, f: number): number => a + (b - a) * f;
const mix = (a: V3, b: V3, f: number): V3 => [lerp(a[0], b[0], f), lerp(a[1], b[1], f), lerp(a[2], b[2], f)];

/**
 * The start screen's shot for a screen `aspect` wide (width over height),
 * `seconds` since it opened. `still` (reduced motion) holds the camera still.
 */
export function titleShot(state: TourState, aspect: number, seconds: number, still: boolean): Shot {
  const T = tuning;
  const f = Math.min(1, Math.max(0, (aspect - T.portraitBelow) / (T.wideAbove - T.portraitBelow)));
  const p = T.portrait;
  const w = T.wide;
  const target = mix(p.target as V3, w.target as V3, f);
  const at = mix(p.position as V3, w.position as V3, f);
  // The slow drift: swing the camera round the target, keeping its distance.
  const swing = still ? 0 : (T.driftDeg * Math.PI) / 180 * Math.sin((2 * Math.PI * seconds) / T.periodS);
  const dx = at[0] - target[0];
  const dz = at[2] - target[2];
  const c = Math.cos(swing);
  const s = Math.sin(swing);
  const clock = wallClock(state);
  const hour = duskHour(dayOfYear(clock.month, clock.day), T.duskSunDeg) ?? T.fallbackHour;
  return {
    position: { x: target[0] + dx * c - dz * s, y: at[1], z: target[2] + dx * s + dz * c },
    target: { x: target[0], y: target[1], z: target[2] },
    fovDeg: lerp(p.fovDeg, w.fovDeg, f),
    hour,
    gasUnits: T.gasUnits,
    flareBurn: T.flareBurn,
  };
}
