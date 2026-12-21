// Acknowledging alarms (Kelbo, 21 Dec 2026), the way a driller's HMI does it.
//
// Tapping the lamp panel (or Z on a keyboard, the right stick press on a
// gamepad) acknowledges every lamp lit at that moment, and every warning the
// crew has called in the last few game minutes:
//
//   - the horn's and the siren's reminders stop, and a red lamp stops
//     flashing; it stays lit, red with its triangle, until the trouble clears;
//   - the acknowledged warning keeps being called, but quietly: the radio
//     doesn't click or speak for it and the strip doesn't jump to it (the
//     log still lists it);
//   - neither slows the clock or drops Fast and Skip any more, except the
//     KICK and H2S lamps (src/sim/alarms.ts ALWAYS_SLOW), and the pit, gas
//     and flow signs of a kick always count (src/sim/clock.ts warningSign).
//
// A lamp that gets worse (amber to red), or clears and comes back, is a new
// alarm and sounds again; so does any other lamp lighting, any danger call,
// and a warning the crew stopped calling for a while and then calls again.
//
// Kept beside the tour, not in it: the sim only reads it (like a fader
// position), and it isn't saved, so after a reload the reminders come back
// until the player acknowledges again.

import time from '../data/tuning/time.json';
import drilling from '../data/tuning/drilling.json';
import { lampAcked, LAMPS, type Acked, type LampId, type LampLevel } from '../sim/alarms';
import type { TourState } from '../sim/tour';

/** One set of acknowledgements per tour: a new tour (or a reload) starts with none. */
const byTour = new WeakMap<TourState, Acked>();

/** The acknowledgements for this tour (the clock, the screen and the sound share them). */
export function ackFor(tour: TourState): Acked {
  let ack = byTour.get(tour);
  if (!ack) byTour.set(tour, (ack = { lamps: {}, calls: {} }));
  return ack;
}

const RANK: Record<LampLevel, number> = { off: 0, on: 0, warn: 1, danger: 2 };
const lit = (level: LampLevel): boolean => level === 'warn' || level === 'danger';

/**
 * A warning repeated within this long of the last one is the same warning
 * still going (radio.ts say holds one back until it has been gone for
 * cooldownSeconds).
 * Longer than that and it had cleared: the next call is a new one.
 */
const REPEAT_GAP_SECONDS = drilling.radio.cooldownSeconds * 1.5;

/**
 * Acknowledges every lamp lit now and every warning called in the last
 * fastCallSeconds of game time. Returns true if there was anything new to
 * acknowledge.
 */
export function acknowledge(ack: Acked, levels: Record<LampId, LampLevel>, tour: TourState): boolean {
  let any = false;
  for (const id of LAMPS) {
    if (!lit(levels[id])) continue;
    if (ack.lamps[id] !== levels[id]) any = true;
    ack.lamps[id] = levels[id];
  }
  const since = tour.seconds - time.fastCallSeconds;
  for (const c of tour.radio.calls) {
    if (c.urgency !== 'warn' || c.atSeconds < since) continue;
    const had = ack.calls[c.key];
    if (!had) any = true;
    ack.calls[c.key] = { since: had?.since ?? tour.seconds, last: Math.max(had?.last ?? 0, c.atSeconds) };
  }
  return any;
}

/**
 * Keeps the acknowledgements in step with the tour, once a frame after the
 * sim steps (before the sound hears it). A lamp that went dark forgets its
 * acknowledgement; one that eased (red to amber) keeps it at the lower
 * level, so going red again sounds again. A warning that's still being
 * repeated stays acknowledged; one that stopped for a while is forgotten.
 */
export function syncAck(ack: Acked, levels: Record<LampId, LampLevel>, tour: TourState): void {
  for (const id of LAMPS) {
    const was = ack.lamps[id];
    if (was === undefined) continue;
    const now = levels[id];
    if (!lit(now)) delete ack.lamps[id];
    else if (RANK[now] < RANK[was]) ack.lamps[id] = now;
  }
  for (const [key, held] of Object.entries(ack.calls)) {
    if (!held) continue;
    let latest = held.last;
    for (const c of tour.radio.calls) if (c.key === key && c.atSeconds > latest && c.atSeconds - latest <= REPEAT_GAP_SECONDS) latest = c.atSeconds;
    held.last = latest;
    // A new tour's clock starts again from 0: forget everything said before it.
    if (tour.seconds - held.last > REPEAT_GAP_SECONDS || tour.seconds < held.since) delete ack.calls[key];
  }
}

/** The lamps as the alarm sounds hear them: acknowledged ones count as quiet. */
export function unackedLevels(ack: Acked, levels: Record<LampId, LampLevel>): Record<LampId, LampLevel> {
  const out = { ...levels };
  for (const id of LAMPS) if (lampAcked(ack, id, levels[id])) out[id] = 'off';
  return out;
}

/** True for a crew call that came in quietly: a repeat of an acknowledged warning. */
export function quietCall(ack: Acked, call: { key: string; urgency: string; atSeconds: number }): boolean {
  const held = ack.calls[call.key];
  return call.urgency === 'warn' && !!held && call.atSeconds >= held.since;
}
