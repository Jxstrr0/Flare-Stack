// Kill school: every kick can be killed for gold by a steady hand, a lost or
// ignored one gets nothing, and the record keeps the best run.

import { describe, expect, it } from 'vitest';
import { addRun, cleanSchoolRecord, SCHOOL, schoolResult, schoolTour, type SchoolId, type SchoolResult } from '../../src/game/school';
import { advance } from '../../src/sim/clock';
import { slowRateGpm } from '../../src/sim/kill';
import { act, type Inputs } from '../../src/sim/tour';
import { clockTime, resultWords } from '../../src/ui/school';

/** Kills a kick the driller's method, a small choke move a second at most; the played seconds it took. */
function killIt(id: SchoolId): SchoolResult | null {
  const { tour: s, inputs } = schoolTour(id);
  const still: Inputs = { ...inputs, wobKlb: 0, rpm: 0, gpm: 0 };
  let real = 0;
  const run = (now: () => Inputs, done: () => boolean, maxS: number): void => {
    for (const end = real + maxS; real < end && !done(); real += 0.1) advance(s, now(), 0.1, 'fast');
  };
  if (s.mode === 'drilling' && inputs.gpm > 0) run(() => inputs, () => s.pit.shownBbl >= 2, 120);
  if (s.mode !== 'shutIn') act(s, 'shutIn');
  run(() => still, () => s.killSheet !== null, 120);
  let choke = 0.45;
  let nextLook = 0;
  const pump = (): Inputs => {
    const target = s.live.killTargetPsi;
    if (target !== null && real >= nextLook) {
      nextLook = real + 1;
      choke = Math.min(1, Math.max(0.02, choke + Math.max(-0.018, Math.min(0.018, 0.0003 * (s.live.sppPsi - target)))));
    }
    return { ...still, gpm: slowRateGpm(), mudTargetPpg: s.killSheet?.mixPpg ?? 0, chokeOpen: choke };
  };
  run(pump, () => s.kill?.phase === 'check' || s.mode === 'lost', 400);
  run(() => ({ ...still, mudTargetPpg: s.mud.ppg, chokeOpen: s.live.sppPsi > 3 ? 0.1 : 0 }), () => s.kill?.phase === 'dead', 60);
  return schoolResult(id, s, real);
}

describe('kill school', () => {
  it.each(SCHOOL.map((k) => k.id))('%s: a steady kill earns gold with time to spare', (id) => {
    const result = killIt(id);
    expect(result).toMatchObject({ medal: 'gold', fault: null });
    const gold = SCHOOL.find((k) => k.id === id)!.goldSeconds;
    expect(result!.seconds).toBeLessThan(gold * 0.8);
    expect(schoolResult(id, { ...schoolTour(id).tour, mode: 'td' }, 10)).toMatchObject({ medal: null, fault: 'missed' });
  });

  it('opens each kick at its moment, the same every time', () => {
    for (const { id, opens } of SCHOOL) {
      const { tour } = schoolTour(id);
      expect(schoolTour(id).tour.pit.gainBbl).toBe(tour.pit.gainBbl);
      expect(tour.killSheet !== null).toBe(opens === 'sheet');
      expect(tour.flowCheck.sawFlow).toBe(opens !== 'drilling');
      expect(schoolResult(id, tour, 0)).toBeNull();
    }
  });

  it('keeps the best medal, then the best time', () => {
    const run = (medal: SchoolResult['medal'], seconds: number): SchoolResult => ({ id: 'gas', medal, seconds, fault: null, assisted: false });
    let record = addRun({}, run(null, 5));
    expect(record).toEqual({});
    record = addRun(record, run('silver', 200));
    record = addRun(record, run('bronze', 100));
    expect(record.gas).toMatchObject({ medal: 'silver', seconds: 200 });
    record = addRun(record, run('silver', 190));
    record = addRun(record, run('gold', 195));
    record = addRun(record, run('gold', 199));
    expect(record.gas).toMatchObject({ medal: 'gold', seconds: 195 });
  });

  it('drops junk from storage', () => {
    expect(cleanSchoolRecord('x')).toEqual({});
    expect(cleanSchoolRecord({ gas: { medal: 'tin', seconds: 4 }, easy: { medal: 'gold', seconds: 61 }, other: 1 })).toEqual({ easy: { medal: 'gold', seconds: 61, assisted: false } });
  });

  it('says how it went', () => {
    expect(clockTime(65)).toBe('1:05');
    expect(resultWords({ id: 'easy', medal: 'silver', seconds: 130, fault: null, assisted: false })).toEqual({
      title: 'Silver! Dead in 2:10',
      note: expect.stringContaining('2:00') as string,
    });
    expect(resultWords({ id: 'easy', medal: null, seconds: 30, fault: 'lost', assisted: false }).title).toBe('Well\u2019s gone');
  });
});
