// The career calendar (milestone 12, docs/rules/SEASONS.md; Kelbo, 19 Dec
// 2026: "the career calendar runs through the seasons, spring breakup when
// land rigs go quiet"). The career already counts days (career.day); this
// file turns that count into a date, a season and the spring breakup
// window, and draws the lull between jobs. Pure: the same career seed and
// day always give the same answers, so nothing new needs saving.

import tuning from '../data/tuning/seasons.json';
import { Rng } from '../sim/rng';

/** Days in each month, January first. The calendar has no leap years. */
const MONTH_DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31] as const;
const YEAR_DAYS = 365;

export interface CareerDate {
  /** Year 1 is the career's first. */
  year: number;
  /** 1 to 12. */
  month: number;
  /** 1 to 31. */
  day: number;
}

export type Season = 'autumn' | 'winter' | 'breakup' | 'summer';

/** Day of the year (0 = 1 January) for a month and day. */
function dayOfYear(month: number, day: number): number {
  let n = 0;
  for (let m = 1; m < month; m++) n += MONTH_DAYS[m - 1] as number;
  return n + day - 1;
}

/** Career day 0's day of the year (1 September). */
const START = dayOfYear(tuning.startMonth, tuning.startDay);

/** The date a career day falls on. Part days count as the day they are in. */
export function careerDate(careerDay: number): CareerDate {
  const total = START + Math.floor(Math.max(0, careerDay));
  // Year 1 starts on 1 September, so it turns over on the next 1 January.
  const year = 1 + Math.floor(total / YEAR_DAYS);
  let rest = total % YEAR_DAYS;
  let month = 1;
  while (rest >= (MONTH_DAYS[month - 1] as number)) {
    rest -= MONTH_DAYS[month - 1] as number;
    month++;
  }
  return { year, month, day: rest + 1 };
}

/** The career day a date falls on (the first day of the career if it is earlier). */
export function careerDayOf(date: CareerDate): number {
  return Math.max(0, daysFromStart(date));
}

/** Days from career day 0 to a date: negative for a date before the career began. */
function daysFromStart(date: CareerDate): number {
  return (date.year - 1) * YEAR_DAYS + dayOfYear(date.month, date.day) - START;
}

/**
 * Spring breakup in a calendar year: the career days the road bans are on,
 * from (inclusive) to (exclusive). Each end moves by up to spreadDays, drawn
 * once a year from the career's seed.
 */
export function breakupWindow(seed: string, year: number): { from: number; to: number } {
  const b = tuning.breakup;
  const rng = Rng.fromSeed(`${seed}:breakup:${year}`);
  const shift = (): number => rng.int(-b.spreadDays, b.spreadDays);
  // Not clamped to day 0: year 1's breakup (March to May) is before a career
  // that starts on 1 September, so it must stay in the past. Clamped, both
  // ends landed on day 0 and the spread could open a "spring breakup" in the
  // career's first September with no land wells on the board (Kelbo, 20 Dec 2026).
  const from = daysFromStart({ year, month: b.from[0] as number, day: b.from[1] as number }) + shift();
  const to = daysFromStart({ year, month: b.to[0] as number, day: b.to[1] as number }) + shift();
  return { from, to };
}

/** The breakup window the career day is in, or null when the roads are open. */
export function breakupOn(seed: string, careerDay: number): { from: number; to: number } | null {
  const w = breakupWindow(seed, careerDate(careerDay).year);
  return careerDay >= w.from && careerDay < w.to ? w : null;
}

/** The next breakup if it starts within noticeDays (the dispatcher's call), else null. */
export function breakupSoon(seed: string, careerDay: number): { from: number; to: number } | null {
  if (breakupOn(seed, careerDay)) return null;
  const w = breakupWindow(seed, careerDate(careerDay).year);
  return w.from > careerDay && w.from - careerDay <= tuning.breakup.noticeDays ? w : null;
}

/** True when breakup closes this region on this career day. */
export function regionClosed(seed: string, careerDay: number, region: string): boolean {
  return tuning.breakup.regions.includes(region) && breakupOn(seed, careerDay) !== null;
}

/** What waiting out breakup costs on a rig with this day rate, from this day: standby for every day left. */
export function waitOutCost(seed: string, careerDay: number, dayRate: number): { days: number; dollars: number } {
  const w = breakupOn(seed, careerDay);
  if (!w) return { days: 0, dollars: 0 };
  const days = Math.ceil(w.to - careerDay);
  return { days, dollars: Math.round(days * dayRate * tuning.breakup.standbyShare) };
}

/** The season a career day is in (breakup from the career's own window). */
export function seasonOf(seed: string, careerDay: number): Season {
  if (breakupOn(seed, careerDay)) return 'breakup';
  const { month } = careerDate(careerDay);
  if (month >= 9 && month <= 11) return 'autumn';
  if (month === 12 || month <= 5) {
    // Before breakup is winter; after it (late May) is summer.
    const w = breakupWindow(seed, careerDate(careerDay).year);
    return careerDay >= w.to ? 'summer' : 'winter';
  }
  return 'summer';
}

/**
 * The lull after a well (days off, waiting on the next licence), drawn from
 * the career's seed and well count. Between a pad's wells the rig only walks
 * over and the licence is already in hand, so the break is the crew's short
 * days off (padLullDays; Kelbo, 19 Dec 2026).
 */
export function lullDays(seed: string, wellCount: number, pad = false): number {
  const [lo, hi] = (pad ? tuning.padLullDays : tuning.lullDays) as [number, number];
  return Rng.fromSeed(`${seed}:${wellCount}:lull`).range(lo, hi);
}

/**
 * The months a board may draw from: the career's month, then one month
 * either side, then two, as far as widenMonths. The career screen takes the
 * first set that fills the board.
 */
export function boardMonths(careerDay: number): number[][] {
  const m = careerDate(careerDay).month;
  const wrap = (x: number): number => ((((x - 1) % 12) + 12) % 12) + 1;
  const out: number[][] = [];
  for (let w = 0; w <= tuning.widenMonths; w++) {
    const set: number[] = [];
    for (let d = -w; d <= w; d++) set.push(wrap(m + d));
    out.push(set);
  }
  return out;
}
