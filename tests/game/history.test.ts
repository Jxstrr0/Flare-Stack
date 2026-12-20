// The well history (quality of life, Kelbo, 20 Dec 2026): your runs on the
// same well, kept for the player (not the save) and shown on the report.

import { describe, expect, it } from 'vitest';
import { HISTORY_KEY, recordRun, runsOn, type WellRun } from '../../src/game/report';
import { runLines } from '../../src/ui/report';
import { formatter } from '../../src/ui/format';

function storage(initial: Record<string, string> = {}): Pick<Storage, 'getItem' | 'setItem'> & { data: Record<string, string> } {
  const data = { ...initial };
  return { data, getItem: (k) => data[k] ?? null, setItem: (k, v) => void (data[k] = v) };
}

const run = (id: string, over: Partial<WellRun> = {}): WellRun => ({ id, day: '2026-12-20', verdict: 'handedOver', hours: 30, profit: 40000, depthFt: 4800, ...over });

describe('the well history', () => {
  it('keeps each run once, newest first, per well', () => {
    const s = storage();
    recordRun(s, 'practice', run('a'));
    recordRun(s, 'practice', run('b'));
    recordRun(s, 'practice', run('b')); // a reload of the same finished tour
    recordRun(s, 'losses', run('c'));
    expect(runsOn(s, 'practice').map((r) => r.id)).toEqual(['b', 'a']);
    expect(runsOn(s, 'losses').map((r) => r.id)).toEqual(['c']);
    expect(runsOn(s, 'first')).toEqual([]);
  });

  it('keeps ten runs a well and sixty wells, dropping the oldest', () => {
    const s = storage();
    for (let i = 0; i < 12; i++) recordRun(s, 'practice', run(`r${i}`));
    expect(runsOn(s, 'practice')).toHaveLength(10);
    expect(runsOn(s, 'practice')[0]!.id).toBe('r11');
    for (let i = 0; i < 61; i++) recordRun(s, `well-${i}`, run('x'));
    expect(runsOn(s, 'practice')).toEqual([]);
    expect(runsOn(s, 'well-60')).toHaveLength(1);
  });

  it('shrugs off junk and missing storage', () => {
    expect(runsOn(storage({ [HISTORY_KEY]: 'not json' }), 'practice')).toEqual([]);
    expect(runsOn(storage({ [HISTORY_KEY]: JSON.stringify({ practice: [{ id: 1 }, run('ok')] }) }), 'practice').map((r) => r.id)).toEqual(['ok']);
    expect(runsOn(null, 'practice')).toEqual([]);
    expect(() => recordRun(null, 'practice', run('a'))).not.toThrow();
  });

  it('shows nothing until there is an earlier run, then marks this run and the best', () => {
    const f = formatter('oilfield');
    expect(runLines([run('now')], 'now', f)).toEqual([]);
    const lines = runLines([run('now', { profit: 10000 }), run('old', { profit: 90000 }), run('lost', { verdict: 'lost', profit: 200000 })], 'now', f);
    expect(lines.map((l) => l.chip)).toEqual(['This run', 'Best', null]);
    expect(lines[1]!.text).toContain('30.0 h');
  });
});
