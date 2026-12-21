// The annunciator: which lamps are lit, and how brightly (plan v2's table,
// thresholds in src/data/tuning/alarms.json).
//
// Kick's fifteen alarms became eleven lamps (FLOW folds into KICK, FRAC
// into LOSS, CSG into SHOE, and AIR is gone), plus CREW for crew safety
// (Kelbo, 17 Dec 2026). Nine sit on the main panel; TEMP, COST and BOP are
// on the second lamp page. Lamps stay dark until something is wrong. Amber
// is a warning, red is danger (the screen also gives each a shape and
// flashes red, so colour is never the only signal). BOP lights white while
// the BOP is closed: a status, not an alarm.
// Pure: reads the tour state, changes nothing.

import t from '../data/tuning/alarms.json';
import { crewLamp, freezeWarning } from './crew';
import { hasKit, kickWarnBbl } from './kit';
import { budgetLeft, dragPct, holePct, type TourState } from './tour';

/** The nine lamps on the main panel, in their fixed places. */
export const MAIN_LAMPS = ['kick', 'gas', 'h2s', 'loss', 'shoe', 'drag', 'hole', 'bit', 'crew'] as const;
/** The lamps on the second page. */
export const MORE_LAMPS = ['temp', 'cost', 'bop'] as const;
export const LAMPS = [...MAIN_LAMPS, ...MORE_LAMPS] as const;
export type LampId = (typeof LAMPS)[number];
/** off: dark. on: a white status light. warn: amber. danger: red. */
export type LampLevel = 'off' | 'on' | 'warn' | 'danger';

/** Level for a reading that is bad when high. */
function high(value: number, warn: number, danger: number): LampLevel {
  if (value >= danger) return 'danger';
  if (value >= warn) return 'warn';
  return 'off';
}

/** Level for a reading that is bad when low. */
function low(value: number, warn: number, danger: number): LampLevel {
  if (value <= danger) return 'danger';
  if (value <= warn) return 'warn';
  return 'off';
}

export function lamps(state: TourState): Record<LampId, LampLevel> {
  const live = state.live;
  const gain = state.pit.shownBbl;
  const stringOut = state.mode === 'casing';
  // A flow check that finds flow lights KICK amber at once, whatever the pit says.
  const flowing = state.mode === 'flowCheck' && state.flowCheck.sawFlow;
  // Managed pressure drilling's flow meter lights it sooner (src/sim/kit.ts).
  const kickByGain = high(gain, kickWarnBbl(state.kit, t.kick.warnGainBbl), t.kick.dangerGainBbl);
  const kick = flowing && kickByGain === 'off' ? 'warn' : kickByGain;
  const budget = state.plan.budget;
  const spentShare = budget > 0 ? (budget - budgetLeft(state)) / budget : 0;
  const shoeShare = live.maaspPsi > 0 ? live.casingPsi / live.maaspPsi : live.casingPsi > 0 ? Infinity : 0;
  return {
    kick,
    gas: high(gasOverBackground(state), t.gas.warnOverBackground, t.gas.dangerOverBackground),
    // H2S at the shakers (Coldspring's sour gas): amber at 10 ppm, red at 15.
    h2s: high(state.h2s.ppm, t.h2s.warnPpm, t.h2s.dangerPpm),
    loss: high(live.lossBblMin * 60, t.loss.warnBblPerHour, t.loss.dangerBblPerHour),
    shoe: high(shoeShare, t.shoe.warnShareOfMaasp, t.shoe.dangerShareOfMaasp),
    // Running casing, the drillstring is out of the hole: DRAG and HOLE speak
    // for the string, so they rest until it goes back in (setShoe cleans the
    // hole). Otherwise a red DRAG would hold the crew's casing job on the
    // played clock for hours of game time the driller can't change.
    // Stuck pipe lights DRAG red until the string is free.
    drag: stringOut ? 'off' : state.stuck.pipe ? 'danger' : high(dragPct(state), t.drag.warnPct, t.drag.dangerPct),
    hole: stringOut ? 'off' : low(holePct(state), t.hole.warnPct, t.hole.dangerPct),
    bit: low(state.bit.lifePct, t.bit.warnPct, t.bit.dangerPct),
    // CREW (docs/rules/ESKER.md, section 5): red through a lost-time stop,
    // amber for a freeze-up or a crew member down after a recordable.
    crew: crewLamp(state),
    temp: high(live.temperatureF, t.temp.warnF, t.temp.dangerF),
    cost: high(spentShare, t.cost.warnShareOfBudget, t.cost.dangerShareOfBudget),
    bop: state.mode === 'shutIn' ? 'on' : 'off',
  };
}

/** True if any warning or danger lamp is lit (BOP's white status doesn't count). */
export function anyLampLit(state: TourState): boolean {
  const all = lamps(state);
  return LAMPS.some((id) => all[id] === 'warn' || all[id] === 'danger');
}

/**
 * What the driller has acknowledged (src/game/alarmack.ts keeps it; the screen
 * sends it in like a fader position). `lamps`: each acknowledged lamp at the
 * level it was acknowledged at. `calls`: crew calls by string key, for the
 * warnings the crew keeps repeating; `since` is the game second of the
 * acknowledgement, `last` the latest repeat it covers.
 */
export interface Acked {
  lamps: Partial<Record<LampId, LampLevel>>;
  calls: Partial<Record<string, { since: number; last: number }>>;
}

/**
 * Lamps that slow the clock even acknowledged: a kick and sour gas are never
 * waved through at speed (Kelbo, 21 Dec 2026: the warnings he rides on purpose,
 * like the shoe, shouldn't hold him back; these should).
 */
export const ALWAYS_SLOW: readonly LampId[] = ['kick', 'h2s'];

/** True if this lit lamp is acknowledged at its present level. */
export function lampAcked(acked: Acked | undefined, id: LampId, level: LampLevel): boolean {
  return !!acked && (level === 'warn' || level === 'danger') && acked.lamps[id] === level;
}

/**
 * True if a lamp that slows the clock is lit: KICK, GAS, H2S, LOSS or SHOE
 * at any level, CREW for a freeze-up (the lines need seeing to), or DRAG at
 * red, unless the driller has acknowledged it (KICK and H2S slow it
 * anyway). HOLE, BIT, TEMP and COST never slow it, nor does CREW for a crew
 * member down or a lost-time stop (the clock runs through those).
 */
export function slowsClock(state: TourState, withDrag = true, acked?: Acked): boolean {
  return slowingLamp(state, withDrag, acked) !== null;
}

/** The lamp that slows the clock (slowsClock's rules), the first in panel order, or null. */
export function slowingLamp(state: TourState, withDrag = true, acked?: Acked): LampId | null {
  const all = lamps(state);
  // An acknowledged lamp doesn't slow it, except KICK and H2S (ALWAYS_SLOW).
  const lit = (id: LampId): boolean =>
    (all[id] === 'warn' || all[id] === 'danger') && (ALWAYS_SLOW.includes(id) || !lampAcked(acked, id, all[id]));
  // DRAG red slows it too, except for stuck pipe: that's known, and the
  // driller is jarring or the crew fishing, not watching for it. A weather
  // wait leaves DRAG out too (withDrag false): the pipe can't be worked then.
  const slowing: [LampId, boolean][] = [
    ['kick', lit('kick')],
    ['gas', lit('gas')],
    ['h2s', lit('h2s')],
    ['loss', lit('loss')],
    ['shoe', lit('shoe')],
    ['drag', withDrag && all.drag === 'danger' && !state.stuck.pipe && lit('drag')],
    ['crew', freezeWarning(state) && lit('crew')],
  ];
  return slowing.find(([, on]) => on)?.[0] ?? null;
}

/**
 * Gas over the background, units: live with a gas detector; without one,
 * the mud hand's last reading less the background (plan v2.1, Rig upgrades).
 */
function gasOverBackground(state: TourState): number {
  if (hasKit(state.kit, 'gasDetector')) return state.gas.arrivedUnits;
  return Math.max(0, state.gas.shownUnits - state.gas.backgroundUnits - state.gas.creepUnits);
}
