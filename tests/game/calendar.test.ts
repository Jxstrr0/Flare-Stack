// The career calendar (docs/rules/SEASONS.md): dates from career days,
// spring breakup each year, the lull between jobs and the board's months.

import { describe, expect, it } from 'vitest';
import tuning from '../../src/data/tuning/seasons.json';
import {
  boardMonths,
  breakupOn,
  breakupSoon,
  breakupWindow,
  careerDate,
  careerDayOf,
  lullDays,
  regionClosed,
  seasonOf,
  waitOutCost,
} from '../../src/game/calendar';

describe('the career calendar', () => {
  it('starts on 1 September, year 1, and turns the year on 1 January', () => {
    expect(careerDate(0)).toEqual({ year: 1, month: 9, day: 1 });
    expect(careerDate(29)).toEqual({ year: 1, month: 9, day: 30 });
    expect(careerDate(30)).toEqual({ year: 1, month: 10, day: 1 });
    expect(careerDate(122)).toEqual({ year: 2, month: 1, day: 1 });
    expect(careerDate(122 + 365)).toEqual({ year: 3, month: 1, day: 1 });
    expect(careerDate(12.7)).toEqual({ year: 1, month: 9, day: 13 });
  });

  it('reads a date back to the same career day', () => {
    for (const d of [0, 45, 121, 200, 365, 800]) expect(careerDayOf(careerDate(d))).toBe(d);
  });

  it('closes the land regions in spring breakup, about mid-March to mid-May', () => {
    const w = breakupWindow('c', 2);
    const mid15 = careerDayOf({ year: 2, month: 3, day: 15 });
    expect(Math.abs(w.from - mid15)).toBeLessThanOrEqual(tuning.breakup.spreadDays);
    expect(w.to - w.from).toBeGreaterThan(45);
    expect(breakupOn('c', w.from)).toEqual(w);
    expect(breakupOn('c', w.from - 1)).toBeNull();
    expect(breakupOn('c', w.to)).toBeNull();
    expect(regionClosed('c', w.from + 10, 'esker')).toBe(true);
    expect(regionClosed('c', w.from + 10, 'ossara')).toBe(false);
    expect(regionClosed('c', w.from - 10, 'esker')).toBe(false);
    expect(seasonOf('c', w.from + 1)).toBe('breakup');
    expect(seasonOf('c', w.to + 1)).toBe('summer');
    expect(seasonOf('c', w.from - 30)).toBe('winter');
    expect(seasonOf('c', 10)).toBe('autumn');
  });

  it('never starts a new career in spring breakup (year 1 breakup is before 1 September)', () => {
    // Clamped to day 0, year 1's window opened a breakup in the first
    // September for about one career in four (Kelbo, 20 Dec 2026).
    for (let i = 0; i < 200; i++) {
      const seed = `start${i}`;
      for (let d = 0; d < 120; d++) expect(breakupOn(seed, d)).toBeNull();
      expect(breakupSoon(seed, 0)).toBeNull();
      expect(seasonOf(seed, 0)).toBe('autumn');
    }
  });

  it('moves breakup a little from year to year and career to career', () => {
    const starts = new Set<number>();
    for (const seed of ['a', 'b', 'c', 'd', 'e']) for (const y of [2, 3]) starts.add(breakupWindow(seed, y).from - (y - 2) * 365);
    expect(starts.size).toBeGreaterThan(1);
    expect(breakupWindow('a', 2)).toEqual(breakupWindow('a', 2));
  });

  it('gives the dispatcher a week of notice', () => {
    const w = breakupWindow('c', 2);
    expect(breakupSoon('c', w.from - 3)).toEqual(w);
    expect(breakupSoon('c', w.from - tuning.breakup.noticeDays - 1)).toBeNull();
    expect(breakupSoon('c', w.from)).toBeNull();
  });

  it('prices waiting it out at standby for every day left', () => {
    const w = breakupWindow('c', 2);
    expect(waitOutCost('c', w.from, 12_000)).toEqual({ days: w.to - w.from, dollars: Math.round((w.to - w.from) * 12_000 * tuning.breakup.standbyShare) });
    expect(waitOutCost('c', w.to + 1, 12_000)).toEqual({ days: 0, dollars: 0 });
  });

  it('draws a lull from the tuning range (about 24 wells a year), the same for the same well', () => {
    const [lo, hi] = tuning.lullDays as [number, number];
    for (let i = 0; i < 50; i++) {
      const d = lullDays('c', i);
      expect(d).toBeGreaterThanOrEqual(lo);
      expect(d).toBeLessThanOrEqual(hi);
    }
    expect(lullDays('c', 3)).toBe(lullDays('c', 3));
  });

  it("widens the board's months one either side at a time, across the year end", () => {
    const jan = careerDayOf({ year: 2, month: 1, day: 10 });
    expect(boardMonths(jan)).toEqual([[1], [12, 1, 2], [11, 12, 1, 2, 3], [10, 11, 12, 1, 2, 3, 4]]);
  });
});
