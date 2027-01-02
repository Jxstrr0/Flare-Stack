// The cab's "0.4 h under par" line: the well so far against par's drilling curve.

import { describe, expect, it } from 'vitest';
import { hoursAtDepth, paceHours } from '../../src/game/report';
import { parFor } from '../../src/sim/plan';
import { createTour, getWell, step } from '../../src/sim/tour';

const CURVE = [
  { hours: 0, depthFt: 100 },
  { hours: 2, depthFt: 300 },
  { hours: 5, depthFt: 300 },
  { hours: 6, depthFt: 400 },
];

describe('pace against par', () => {
  it('reads par’s curve at a depth, waits included', () => {
    expect(hoursAtDepth(CURVE, 200)).toEqual({ first: 1, last: 1 });
    expect(hoursAtDepth(CURVE, 300)).toEqual({ first: 2, last: 5 });
    expect(hoursAtDepth(CURVE, 350)).toEqual({ first: 5.5, last: 5.5 });
    expect(hoursAtDepth(CURVE, 400)).toEqual({ first: 6, last: 6 });
  });

  it('starts level, falls behind with the bit off bottom, and ends where the report does', () => {
    const s = createTour('practice', 'pace');
    expect(paceHours(s)).toBe(0);
    for (let i = 0; i < 3600; i++) step(s, { wobKlb: 0, rpm: 0, gpm: 850, mudTargetPpg: s.mud.ppg, chokeOpen: 0 }, 1);
    expect(paceHours(s)).toBeCloseTo(1, 1);
    // At TD par still has the casing job to do; done, it's par's whole time.
    const par = parFor(getWell('practice'), s.plan);
    expect(hoursAtDepth(par.curve, getWell('practice').tdFt).last).toBeCloseTo(s.plan.parHours, 1);
  });
});
