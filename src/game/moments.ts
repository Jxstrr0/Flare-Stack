// The good moments of a well, for a short stamp over the cab window: a kick
// caught early, a kick killed, a casing string set, TD. The radio already says
// each one; the stamp is the pat on the back (play test, 1 Jan 2027: killing
// the first kick, the biggest thing a player does, looked like any other line).
//
// Pure: compares the tour with how it stood last frame. Nothing is stamped for
// a tour just loaded, a well that's over (the report has its own stamps) or a
// kick that went wrong.

import tuning from '../data/tuning/well.json';
import { kickGrade } from '../sim/kill';
import type { TourState } from '../sim/tour';

export type Moment =
  | { kind: 'caught'; bbl: number }
  | { kind: 'killed'; bbl: number; hours: number; clean: boolean }
  | { kind: 'casing'; shoeFt: number }
  | { kind: 'td'; depthFt: number };

/** What a moment is worked out from, as it stood last frame. */
export interface MomentMark {
  kicks: number;
  dead: number;
  casing: number;
  td: boolean;
}

export function markMoments(tour: TourState): MomentMark {
  const met = tour.kicks.filter((k) => !k.ignored);
  return {
    kicks: met.length,
    dead: met.filter((k) => k.deadAt !== null).length,
    casing: tour.casing.next,
    td: tour.mode === 'td',
  };
}

/** The moment between two frames of the same tour, or null. */
export function momentBetween(before: MomentMark, tour: TourState): Moment | null {
  if (tour.mode === 'done' || tour.mode === 'lost') return null;
  const now = markMoments(tour);
  const kick = tour.kicks.at(-1);
  if (kick && !kick.ignored) {
    if (now.dead > before.dead && kick.deadAt !== null) {
      const grade = kickGrade(kick);
      // A write-up is no win: the report has it.
      return grade === 'writeUp' ? null : { kind: 'killed', bbl: kick.sizeBbl, hours: (kick.deadAt - kick.shutInAt) / 3600, clean: grade === 'good' };
    }
    if (now.kicks > before.kicks && kick.sizeBbl < tuning.kill.goodGainBbl) return { kind: 'caught', bbl: kick.sizeBbl };
  }
  if (now.casing > before.casing) return { kind: 'casing', shoeFt: tour.shoe.ft };
  if (now.td && !before.td && before.casing === now.casing) return { kind: 'td', depthFt: tour.holeDepthFt };
  return null;
}
