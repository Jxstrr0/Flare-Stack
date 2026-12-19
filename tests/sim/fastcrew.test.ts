// The Fast button and the crew's routine work (Kelbo, 19 Dec 2026: "fast
// 4x might be broken when tripping / casing"). It used to change nothing on
// a trip or a casing run, while still making the crew's tasks riskier.

import { describe, expect, it } from 'vitest';
import { timeScale } from '../../src/sim/clock';
import { createTour } from '../../src/sim/tour';
import time from '../../src/data/tuning/time.json';

describe('the Fast button on crew work', () => {
  const at = (mode: 'trip' | 'casing' | 'connection' | 'leakOff') => {
    const s = createTour('practice', 'fast-crew');
    s.mode = mode;
    return s;
  };

  it('runs a trip, a connection and the leak-off test four times faster', () => {
    for (const mode of ['trip', 'connection', 'leakOff'] as const) {
      const s = at(mode);
      const normal = timeScale(s, 'normal');
      expect(normal, mode).toBe(240);
      expect(timeScale(s, 'fast'), mode).toBe(4 * normal);
    }
  });

  it('speeds a casing run too, but no further than a phone can step', () => {
    const s = at('casing');
    expect(timeScale(s, 'normal')).toBe(time.crew.casing);
    expect(timeScale(s, 'fast')).toBe(time.fastCrewMax);
    expect(timeScale(s, 'fast')).toBeGreaterThan(timeScale(s, 'normal'));
  });
});
