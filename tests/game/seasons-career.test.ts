// The calendar in the career (docs/rules/SEASONS.md): the board follows the
// season, wells start on the career's date, spring breakup closes the land
// regions, and Wait out breakup moves the calendar on for standby.

import { describe, expect, it } from 'vitest';
import seasons from '../../src/data/tuning/seasons.json';
import { boardMonths, breakupWindow, careerDate, careerDayOf, lullDays } from '../../src/game/calendar';
import { breakupWait, finishWell, jobBoard, legendBoard, newCareer, waitOutBreakup, wellForOffer, type Career } from '../../src/game/career';
import { RIGS } from '../../src/sim/data';
import { templateById } from '../../src/sim/templates';

/** A Toolpush on the triple, with money, on a given career day. */
function onDay(day: number, over: Partial<Career> = {}): Career {
  return { ...newCareer('seasons'), rank: 'toolpush', rig: 'triple', money: 2_000_000, reputation: 90, day, ...over };
}

describe('the board through the year', () => {
  it('offers wells whose months take in the career\u2019s month, widening only as far as it must', () => {
    // None in breakup: a land rig's board is empty then.
    for (const day of [0, 60, 130, 290, 320]) {
      const career = onDay(day);
      const widest = boardMonths(day).at(-1)!;
      const board = jobBoard(career);
      expect(board.length, `day ${day}`).toBeGreaterThan(0);
      for (const o of board) expect(templateById(o.templateId)!.vary.months.some((m) => widest.includes(m)), `${o.templateId} on day ${day}`).toBe(true);
    }
  });

  it('starts each well on the career\u2019s date; a legend keeps its own month', () => {
    const career = onDay(careerDayOf({ year: 1, month: 11, day: 3 }));
    const well = wellForOffer(career, jobBoard(career)[0]!);
    expect(well.start).toMatchObject({ month: 11, day: 3 });
    const manager = { ...career, rank: 'manager' as const, rig: 'heavy' as const };
    const legend = legendBoard(manager).find((s) => s.templateId === 'legend-esker')!.offer!;
    expect(wellForOffer(manager, legend).start.month).toBe(templateById('legend-esker')!.vary.months[0]);
  });

  it('moves the calendar on by a free lull after each well, and a shorter one between pad wells', () => {
    const [lo, hi] = seasons.lullDays as [number, number];
    const [padLo, padHi] = seasons.padLullDays as [number, number];
    expect(padHi).toBeLessThan(lo);
    for (let n = 0; n < 30; n++) {
      const lull = lullDays('seasons', n);
      expect(lull).toBeGreaterThanOrEqual(lo);
      expect(lull).toBeLessThanOrEqual(hi);
      const pad = lullDays('seasons', n, true);
      expect(pad).toBeGreaterThanOrEqual(padLo);
      expect(pad).toBeLessThanOrEqual(padHi);
    }
  });
});

describe('spring breakup', () => {
  const w = breakupWindow('seasons', 2);
  const during = onDay(w.from + 3);

  it('takes the land wells off the board, and the land legends', () => {
    const board = jobBoard(during);
    for (const o of board) expect(seasons.breakup.regions, o.templateId).not.toContain(templateById(o.templateId)!.region);
    const manager = legendBoard({ ...during, rank: 'manager', rig: 'heavy' });
    expect(manager.find((s) => s.templateId === 'legend-coldspring')!.needs).toEqual({ breakup: true });
    expect(manager.find((s) => s.templateId === 'legend-ossara')!.needs).toBeNull();
  });

  it('can be waited out once a spring, for standby on the rig\u2019s day rate', () => {
    const wait = breakupWait(during)!;
    expect(wait.days).toBe(Math.ceil(w.to - during.day));
    expect(wait.dollars).toBe(Math.round(wait.days * RIGS.triple.dayRate * seasons.breakup.standbyShare));
    const change = waitOutBreakup(during)!;
    expect(change.breakup).toEqual({ days: wait.days, dollars: wait.dollars });
    expect(change.career.day).toBe(during.day + wait.days);
    expect(change.career.money).toBe(during.money - wait.dollars);
    expect(change.career.waitedBreakup).toBe(careerDate(during.day).year);
    expect(breakupWait(change.career)).toBeNull();
    // After the bans, the land wells are back.
    expect(jobBoard(change.career).some((o) => seasons.breakup.regions.includes(templateById(o.templateId)!.region))).toBe(true);
  });

  it('has nothing to wait out outside breakup, or on a pad', () => {
    expect(breakupWait(onDay(w.to + 5))).toBeNull();
    expect(breakupWait({ ...during, pad: { templateId: 'fireweed-01', seed: 'p', wells: 3, done: 1 } })).toBeNull();
  });

  it('never stops a well in progress: a well finished in breakup is paid as usual', () => {
    const out = finishWell(during, {
      wellId: 'coldspring-01~x',
      settlement: { contract: 'daywork', outcome: 'handedOver', parHours: 50, hours: 50, fee: 100_000, bonus: 0, early: 0, standby: 0, costs: { rig: 60_000, repairs: 0, bits: 0, mud: 0, casing: 0, other: 0, steering: 0 }, consumablesPaidBy: 'operator', profit: 40_000, reputation: { change: 4, reasons: [] } },
      kicksKilledCleanly: 0,
      nearMisses: 0,
      recordables: 0,
      lostTime: 0,
      assisted: false,
    });
    expect(out.career.money).toBe(during.money + 40_000);
  });
});

describe('between wells', () => {
  it('says how many days off the crew had, after a rig move or a pad\u2019s walk', async () => {
    const { careerView } = await import('../../src/ui/careerview');
    const { formatter } = await import('../../src/ui/format');
    const start = onDay(10);
    const settlement = {
      contract: 'daywork' as const,
      outcome: 'handedOver' as const,
      parHours: 10,
      hours: 12,
      fee: 60000,
      bonus: 6000, early: 0,
      standby: 0,
      costs: { rig: 45000, repairs: 0, bits: 0, mud: 0, casing: 0, other: 0, steering: 0 },
      consumablesPaidBy: 'operator' as const,
      profit: 21000,
      reputation: { change: 4, reasons: [] },
    };
    const change = finishWell(start, { wellId: 'esker-02~a', settlement, kicksKilledCleanly: 0, nearMisses: 0, recordables: 0, lostTime: 0, assisted: false });
    expect(change.lull).toBe(lullDays('seasons', 0));
    const v = careerView(change.career, formatter('oilfield'), change);
    expect(v.daysOff).toBe(`The crew had ${Math.round(change.lull!)} days off after the rig move.`);
    expect(careerView(change.career, formatter('oilfield')).daysOff).toBeNull();
  });
});
