// The ground through the year (Kelbo's pick, 20 Dec 2026): spring breakup's
// mud and puddles, the summer grass, the autumn gold, and snow drifting up
// against the rig in winter. The calendar is the tour's own date, so the
// same well always looks the same; the region decides whether there are
// seasons at all (Ossara is desert: sand all year, and never snow).
//
// Pure: no DOM and no three. Numbers live in src/data/tuning/render.json
// (season). rig.ts tints the prairie with it, and rig v2's surfaces show the
// mud, puddles and drifts (src/render/rigkit/kitRig.ts setSeason).

import tuning from '../data/tuning/render.json';
import { dayOfYear } from './look';

const S = tuning.season;

/** How much of each seasonal look shows, 0 to 1. */
export interface SeasonLook {
  /** Spring breakup: mud and puddles. */
  wet: number;
  /** Summer grass. */
  green: number;
  /** Cured autumn grass. */
  autumn: number;
  /** Desert: sand all year, no snow. */
  desert: boolean;
}

/** 0 before `a`, easing up to 1 at `b`, holding to `c`, easing back to 0 at `d` (days of the year). */
function window01(n: number, [a, b, c, d]: number[]): number {
  const s = (x: number): number => x * x * (3 - 2 * x);
  if (n <= a! || n >= d!) return 0;
  if (n < b!) return s((n - a!) / (b! - a!));
  if (n <= c!) return 1;
  return s(1 - (n - c!) / (d! - c!));
}

/** The ground's season on a date (month 1 to 12, day of the month) in a region (regions.json id). */
export function seasonAt(month: number, day: number, region: string | null): SeasonLook {
  if (region === 'ossara') return { wet: 0, green: 0, autumn: 0, desert: true };
  const n = dayOfYear(month, day);
  return { wet: window01(n, S.wet), green: window01(n, S.green), autumn: window01(n, S.autumn), desert: false };
}

type RGB = [number, number, number];
const hex = (h: string): RGB => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];
const PRAIRIE = hex(S.prairie);

/**
 * What the season does to the prairie's colour, as a factor on each channel
 * (sRGB) of the sky's ground colour: 1, 1, 1 for the dormant grass the sky
 * keys were painted with.
 */
export function groundTint(look: SeasonLook): RGB {
  let c: RGB = look.desert ? hex(S.sand) : [...PRAIRIE];
  if (!look.desert) {
    const mix = (to: RGB, t: number): void => {
      c = [c[0] + (to[0] - c[0]) * t, c[1] + (to[1] - c[1]) * t, c[2] + (to[2] - c[2]) * t];
    };
    mix(hex(S.greenColour), look.green);
    mix(hex(S.autumnColour), look.autumn);
    mix(hex(S.mudGround), look.wet);
  }
  return [c[0] / PRAIRIE[0], c[1] / PRAIRIE[1], c[2] / PRAIRIE[2]];
}
