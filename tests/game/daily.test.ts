import { afterEach, describe, expect, it, vi } from 'vitest';
import tuning from '../../src/data/tuning/daily.json';
import {
  addResult,
  best,
  cleanRecord,
  dailyDate,
  dailyDateOf,
  dailyScore,
  dailyTemplate,
  isDailyWell,
  HOME_KEY,
  isWeekend,
  keep,
  lineOf,
  lineToBeat,
  loadKept,
  longestStreak,
  resultFor,
  streak,
  type DailyRecord,
  type DailyResult,
} from '../../src/game/daily';
import type { WellReport } from '../../src/game/report';
import { dailyTour, loadSettings, newTour, toSave } from '../../src/game/session';
import { forgetSavedWells } from '../../src/sim/data';
import { templateById } from '../../src/sim/templates';
import { nextStreakPaint, streakDays, SWATCHES } from '../../src/game/rigLook';
import { dailyLine, dailyPlan, streakLine } from '../../src/ui/daily';
import { dailyView } from '../../src/ui/report';

describe('the tour kept while a daily runs', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('is still there when the storage is too full to write it', () => {
    let full = false;
    const stored = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => stored.get(k) ?? null,
      setItem: (k: string, v: string) => {
        if (full) throw new Error('QuotaExceededError');
        stored.set(k, v);
      },
      removeItem: (k: string) => void stored.delete(k),
    });
    const older = toSave(newTour());
    const mine = toSave(newTour());
    mine.tour.seconds = 7_200;
    keep(HOME_KEY, older);
    full = true;
    keep(HOME_KEY, mine);
    expect(loadKept(HOME_KEY)).toEqual(mine);
    keep(HOME_KEY, null);
    expect(loadKept(HOME_KEY)).toBeNull();
    // With room again it is written as before.
    full = false;
    keep(HOME_KEY, mine);
    expect(JSON.parse(stored.get(HOME_KEY)!).tour.seconds).toBe(7_200);
    keep(HOME_KEY, null);
  });
});

/** A finished well's report with only what the score reads filled in. */
function report(over: Partial<WellReport> = {}): WellReport {
  return {
    wellId: 'esker-03~daily-2026-12-21',
    verdict: 'handedOver',
    parHours: 40,
    vsPar: 0,
    budget: 100_000,
    spent: 100_000,
    kicks: [],
    incidents: [],
    assisted: false,
    ...over,
  } as WellReport;
}

const result = (date: string, score = 1000): DailyResult => ({ date, template: 'esker-01', score, verdict: 'clean', assisted: false });

describe('the daily date and well', () => {
  it('turns over at midnight Saskatoon time (06:00 UTC), all year', () => {
    expect(dailyDate(new Date('2026-12-19T05:59:00Z'))).toBe('2026-12-18');
    expect(dailyDate(new Date('2026-12-19T06:00:00Z'))).toBe('2026-12-19');
    expect(dailyDate(new Date('2026-07-01T05:59:00Z'))).toBe('2026-06-30');
  });

  it('names only templates that exist', () => {
    for (const id of [...tuning.weekdayPool, ...tuning.weekendPool]) expect(templateById(id), id).toBeDefined();
  });

  it('picks an Esker well on weekdays and a Coldspring well at the weekend, the same every time', () => {
    expect(isWeekend('2026-12-19')).toBe(true); // a Saturday
    expect(isWeekend('2026-12-21')).toBe(false); // a Monday
    expect(dailyTemplate('2026-12-21').region).toBe('esker');
    expect(dailyTemplate('2026-12-19').region).toBe('coldspring');
    expect(dailyTemplate('2026-12-21').id).toBe(dailyTemplate('2026-12-21').id);
  });

  it('gets round every weekday well within a couple of months', () => {
    const seen = new Set<string>();
    const start = Date.parse('2027-01-01T12:00:00Z');
    for (let d = 0; d < 60; d++) {
      const date = new Date(start + d * 86_400_000).toISOString().slice(0, 10);
      if (!isWeekend(date)) seen.add(dailyTemplate(date).id);
    }
    expect(seen.size).toBe(tuning.weekdayPool.length);
  });

  it('plays the same rock for everyone: two tours on the same day match, the next day differs', () => {
    const a = dailyTour(loadSettings(), '2026-12-21');
    const b = dailyTour(loadSettings(), '2026-12-21');
    const c = dailyTour(loadSettings(), '2026-12-22');
    expect(a.tour.wellId).toBe('esker-' + a.tour.wellId.slice(6, 8) + '~daily-2026-12-21');
    expect(a.tour.wellId).toBe(b.tour.wellId);
    expect(a.tour.truth).toEqual(b.tour.truth);
    expect(c.tour.wellId).not.toBe(a.tour.wellId);
    expect(a.career).toBeNull();
    expect(a.planning).toBe(true);
    forgetSavedWells();
  });

  it('knows a daily well by its id', () => {
    expect(dailyDateOf('esker-03~daily-2026-12-21')).toBe('2026-12-21');
    expect(isDailyWell('esker-03~abc123')).toBe(false);
    expect(isDailyWell('practice')).toBe(false);
  });
});

describe('the daily score', () => {
  const s = tuning.score;

  it('scores a lost well 0', () => {
    expect(dailyScore(report({ verdict: 'lost' })).total).toBe(0);
  });

  it('gives the handed-over points for a well on par and on budget', () => {
    expect(dailyScore(report()).total).toBe(s.handedOver);
  });

  it('adds for under par and money left, capped', () => {
    // 10% under par, 20% of the budget left.
    const r = dailyScore(report({ vsPar: -4, spent: 80_000 }));
    expect(r.total).toBe(s.handedOver + 10 * s.perPctPar + 0.2 * s.moneyPoints);
    // Far under par and far under budget stop at the caps.
    expect(dailyScore(report({ vsPar: -39, spent: 1_000 })).total).toBe(s.handedOver + s.parCap + s.moneyCap);
  });

  it('takes points off for a write-up kick and an injury, never below 0', () => {
    const kicks = [{ grade: 'writeUp' }] as WellReport['kicks'];
    const incidents = [{ kind: 'recordable' }] as WellReport['incidents'];
    expect(dailyScore(report({ kicks, incidents })).total).toBe(s.handedOver + s.kick.writeUp + s.incident.recordable);
    const awful = [{ kind: 'lostTime' }, { kind: 'lostTime' }, { kind: 'lostTime' }] as WellReport['incidents'];
    expect(dailyScore(report({ incidents: awful, vsPar: 40, spent: 300_000 })).total).toBe(0);
  });

  it('shows a score box on a daily well\u2019s report and none on any other', () => {
    const view = dailyView(report({ vsPar: -4 }));
    expect(view?.total[1]).toBe('1,050');
    expect(view?.rows.length).toBe(2);
    expect(dailyView(report({ wellId: 'esker-03~abc' }))).toBeNull();
  });
});

describe('the daily record', () => {
  it('keeps only the first finish of a day', () => {
    let r: DailyRecord = { results: [] };
    r = addResult(r, result('2026-12-21', 900));
    r = addResult(r, result('2026-12-21', 1400));
    expect(r.results).toHaveLength(1);
    expect(resultFor(r, '2026-12-21')?.score).toBe(900);
  });

  it('counts days in a row, from today or yesterday', () => {
    const r: DailyRecord = { results: [result('2026-12-18'), result('2026-12-19'), result('2026-12-20')] };
    expect(streak(r, '2026-12-20')).toBe(3);
    expect(streak(r, '2026-12-21')).toBe(3); // today not played yet
    expect(streak(r, '2026-12-22')).toBe(0);
    expect(best({ results: [result('2026-12-18', 700), result('2026-12-19', 1200)] })?.score).toBe(1200);
  });

  it('drops junk and keeps the last keepDays days', () => {
    expect(cleanRecord('nope')).toEqual({ results: [] });
    expect(cleanRecord({ results: [{ date: 'x' }, result('2026-12-21')] }).results).toHaveLength(1);
    const many = Array.from({ length: tuning.keepDays + 5 }, (_, i) => result(new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10)));
    expect(cleanRecord({ results: many }).results).toHaveLength(tuning.keepDays);
  });
});

describe("the start screen's Daily tour line", () => {
  it("says today's score and streak, a run waiting, or what the daily is", () => {
    const none: DailyRecord = { results: [] };
    const today = '2026-12-22';
    expect(dailyLine(none, today, false)).toBe('One well, the same for everyone');
    expect(dailyLine(none, today, true)).toContain('Part-way');
    const one = addResult(none, result(today, 812));
    expect(dailyLine(one, today, true)).toBe('Today: 812');
    expect(dailyLine(addResult(one, result('2026-12-21')), today, false)).toBe('Today: 812, 2 days in a row');
    // Yesterday's score is gone at midnight.
    expect(dailyLine(one, '2026-12-23', false)).toBe('One well, the same for everyone');
  });
});

describe('the line to beat', () => {
  const run = (date: string, hours: number, over: Partial<DailyResult> = {}): DailyResult => ({
    ...result(date),
    line: { hours: [0, hours], depthFt: [600, 4000] },
    ...over,
  });

  it('is the fastest run to TD on the same well type, never a lost well or the run itself', () => {
    const record: DailyRecord = {
      results: [
        run('2026-12-01', 40),
        run('2026-12-02', 20, { template: 'esker-02' }),
        run('2026-12-03', 5, { verdict: 'lost' }),
        run('2026-12-10', 30),
      ],
    };
    expect(lineToBeat(record, 'esker-01')?.date).toBe('2026-12-10');
    expect(lineToBeat(record, 'esker-01', '2026-12-10')?.date).toBe('2026-12-01');
    expect(lineToBeat(record, 'esker-05')).toBeNull();
  });

  it('thins a long curve but keeps both ends', () => {
    const n = 500;
    const log = { hours: Array.from({ length: n }, (_, i) => i / 10), depthFt: Array.from({ length: n }, (_, i) => 600 + i * 7) };
    const line = lineOf(report({ log }))!;
    expect(line.hours).toHaveLength(tuning.linePoints);
    expect([line.hours[0], line.hours.at(-1)]).toEqual([0, 49.9]);
    expect(line.depthFt.at(-1)).toBe(600 + 499 * 7);
    expect(lineOf(report({ log: null }))).toBeNull();
  });

  it('drops a broken line but keeps its day', () => {
    const r = cleanRecord({ results: [run('2026-12-01', 40, { line: { hours: [1], depthFt: [] } })] });
    expect(r.results).toHaveLength(1);
    expect(r.results[0]?.line).toBeUndefined();
  });

  it('is named on a daily plan screen, with what counts, and nowhere else', () => {
    const record: DailyRecord = { results: [run('2026-12-10', 30)] };
    expect(dailyPlan('esker-01~daily-2026-12-21', 'esker-01', record)?.title).toBe('Daily tour, 21 Dec');
    expect(dailyPlan('esker-01~daily-2026-12-21', 'esker-01', record)?.note).toContain('30.0 h, from 10 Dec');
    expect(dailyPlan('esker-01~daily-2026-12-10', 'esker-01', record)?.note).toContain('Practice');
    expect(dailyPlan('esker-01~abc', 'esker-01', record)).toBeNull();
  });
});

describe('streak paint', () => {
  const days = (n: number): DailyRecord => {
    let r: DailyRecord = { results: [] };
    for (let i = 0; i < n; i++) r = addResult(r, result(new Date(Date.UTC(2026, 10, 1 + i)).toISOString().slice(0, 10)));
    return r;
  };

  it('keeps the longest streak after it breaks, and after the days are trimmed', () => {
    let r = days(7);
    r = addResult(r, result('2026-11-20'));
    expect(streak(r, '2026-11-20')).toBe(1);
    expect(longestStreak(r)).toBe(7);
    expect(longestStreak(cleanRecord({ results: [], longest: 9 }))).toBe(9);
    expect(longestStreak({ results: days(4).results })).toBe(4); // a record from before the count was kept
  });

  it('earns each colour in turn', () => {
    const earned = SWATCHES.filter((id) => streakDays(id) > 0);
    expect(earned.length).toBeGreaterThan(0);
    let last = 0;
    for (const id of earned) {
      expect(nextStreakPaint(last)).toBe(id);
      last = streakDays(id);
      expect(streakLine(days(last), days(last).results.at(-1)!.date)).toContain('is yours');
    }
    expect(nextStreakPaint(last)).toBeNull();
    expect(streakLine({ results: [] }, '2026-12-21')).toBeNull();
  });
});
