// The toolpush's tips on the radio strip (src/game/tips.ts decides which).
// This file puts a tip into words, with its numbers in the player's units.

import { tDynamic } from '../data/strings';
import drilling from '../data/tuning/drilling.json';
import { annularVelocityFtMin } from '../sim/drilling';
import { getWell, holeNow, type TourState } from '../sim/tour';
import { showingTip, type TipState, type TipTarget } from '../game/tips';
import type { Urgency } from '../sim/radio';
import { formatter, type Units } from './format';

export interface TipView {
  /** Changes when the words change, so the screen only redraws then. */
  key: string;
  text: string;
  /** The control to ring (full tips only). */
  target: TipTarget | null;
}

/** How long a crew warning keeps the radio strip before a tip or a routine call may have it, ms. */
const WARNING_HOLD_MS = 12_000;

/**
 * True while the crew's last warning keeps the radio strip (Kelbo, 22 Dec
 * 2026: tips hid gas and pressure warnings): every warning for its first
 * seconds, and danger for as long as it is the newest call. `sinceMs` is how
 * long ago it came in. A lesson well's opening line (`opening`) goes before
 * a warning, as it says what the warning is about, but never before danger.
 */
export function crewFirst(urgency: Urgency, sinceMs: number, newest: boolean, opening = false): boolean {
  if (urgency === 'info' || (opening && urgency === 'warn')) return false;
  return sinceMs < WARNING_HOLD_MS || (urgency === 'danger' && newest);
}

export function tipView(tips: TipState | null, tour: TourState, units: Units): TipView | null {
  const showing = showingTip(tips, tour);
  if (!showing) return null;
  const f = formatter(units);
  const well = getWell(tour.wellId);
  // The pump rate that lifts cuttings, rounded up to the pumps fader's 10 gpm steps.
  const cleaning = Math.ceil(drilling.hole.minAnnularVelocityFtMin / annularVelocityFtMin(1, holeNow(tour)) / 10) * 10;
  const text = tDynamic(showing.key, {
    rate: f.full(f.flow, cleaning),
    drill: f.full(f.flow, drilling.rop.minGpmToDrill),
    wob: f.full(f.weight, drilling.bit.bounceWobKlb),
    mud: f.full(f.density, well.startMudPpg),
    rock: tDynamic(`rock.${tour.live.rock}`),
  });
  return { key: `${showing.key}:${units}`, text, target: showing.target };
}
