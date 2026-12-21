// Swab and surge (sim audit finding 9, 21 Dec 2026). Pulling the string out
// of the hole drags mud up with it, so the pressure on bottom drops (swab);
// running it back in pushes mud ahead of it, so the pressure climbs (surge).
// With enough mud weight neither matters. Pull too fast, on mud that is too
// light or out of a dirty hole, and the well kicks with nobody drilling.
//
// Pure: no DOM, no clock, no Math.random. Numbers in src/data/tuning/trip.json.

import tuning from '../data/tuning/trip.json';
import wellTuning from '../data/tuning/well.json';
import type { Pace } from './crew';
import { hasKit, type KitItem } from './kit';

export interface PullConditions {
  mudPpg: number;
  /** The size of the hole and of the pipe in it, in. */
  holeIn: number;
  pipeOdIn: number;
  pace: Pace;
  /** How clean the hole is, 0 to 100 (100: nothing in the way). */
  holePct: number;
  kit: readonly KitItem[];
}

/**
 * What pulling the pipe takes off the pressure, psi per 1,000 ft of string:
 *
 *   swab = k x MW x pipe speed / (hole - pipe OD)
 *
 * with the pipe speed set by the crew's pace, and more in a dirty hole.
 */
export function swabPsiPer1000Ft(c: PullConditions): number {
  const gap = Math.max(0.5, c.holeIn - c.pipeOdIn);
  const dirty = 1 + tuning.dirtyFactor * (1 - Math.min(100, Math.max(0, c.holePct)) / 100);
  const held = hasKit(c.kit, 'mpd') ? 1 - tuning.mpdHoldShare : 1;
  return ((tuning.k * c.mudPpg * tuning.pipeFtPerMin * tuning.pace[c.pace]) / gap) * dirty * held;
}

/** The same as a mud weight, ppg: what a trip takes off the overbalance. */
export function swabPpg(c: PullConditions): number {
  return swabPsiPer1000Ft(c) / 1000 / wellTuning.psiPerFtPerPpg;
}

/**
 * The swing in pressure on bottom at a moment of a trip, psi: below zero on
 * the way out, above it on the way in. `done` is how far through the trip
 * the crew is, 0 to 1 (the bit is at surface at 0.5); it fades as the string
 * in the hole gets shorter. The depth is the bit's TVD: counted along the
 * hole, every long lateral would swab itself in on the plan's own mud.
 */
export function tripSwingPsi(done: number, tvdFt: number, c: PullConditions): number {
  const inHole = Math.abs(1 - 2 * Math.min(1, Math.max(0, done)));
  const psi = (swabPsiPer1000Ft(c) * tvdFt * inHole) / 1000;
  return done < 0.5 ? -psi : psi * tuning.surgeShare;
}
