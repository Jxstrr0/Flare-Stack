// The Fast button and the crew's routine work (Kelbo, 19 Dec 2026: "fast
// 4x might be broken when tripping / casing"). It used to change nothing on
// a trip or a casing run, while still making the crew's tasks riskier.

import { describe, expect, it } from 'vitest';
import { advance, timeScale } from '../../src/sim/clock';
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

describe('a job on a slowed clock', () => {
  /** Real seconds a job takes at this many frames a second. */
  const takes = (fps: number, mode: 'flowCheck' | 'connection'): number => {
    const s = createTour('practice', 'frames');
    s.mode = mode;
    s.modeSecondsLeft = 240;
    let frames = 0;
    while (s.mode === mode && frames < 100 * fps) {
      // A pit gain keeps a connection on the slow clock.
      if (mode === 'connection') s.pit.shownBbl = 50;
      expect(timeScale(s, 'normal')).toBe(15);
      advance(s, { wobKlb: 0, rpm: 0, gpm: 0, mudTargetPpg: s.mud.targetPpg, chokeOpen: 0 }, 1 / fps, 'normal');
      frames++;
    }
    return frames / fps;
  };

  it('takes the same real time on every phone\'s frame rate', () => {
    for (const mode of ['flowCheck', 'connection'] as const) {
      for (const fps of [30, 60, 120]) expect(takes(fps, mode), `${mode} at ${fps}`).toBeCloseTo(240 / time.jobSecondsPerRealSecond, 0);
    }
  });
});
