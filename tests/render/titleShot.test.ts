// The start screen's live camera (src/render/titleShot.ts).
import { describe, expect, it } from 'vitest';
import { createTour } from '../../src/sim/tour';
import { duskHour, titleShot } from '../../src/render/titleShot';
import { sunElevationDeg } from '../../src/render/look';
import tuning from '../../src/data/tuning/title.json';

describe('start screen camera', () => {
  it('finds blue hour: the sun just under the horizon in the evening', () => {
    // Early November on the prairie: dark well before six.
    const nov = duskHour(305, -6)!;
    expect(nov).toBeGreaterThan(16);
    expect(nov).toBeLessThan(18.5);
    expect(sunElevationDeg(305, nov)).toBeLessThanOrEqual(-6);
    expect(sunElevationDeg(305, nov - 0.1)).toBeGreaterThan(-6);
    // Midsummer: much later.
    expect(duskHour(172, -6)!).toBeGreaterThan(21);
  });

  it('frames a tall phone and a wide screen differently, and blends between', () => {
    const tour = createTour('first', 'title');
    const tall = titleShot(tour, 0.5, 0, true);
    const wide = titleShot(tour, 1.8, 0, true);
    expect(tall.fovDeg).toBe(tuning.portrait.fovDeg);
    expect(wide.fovDeg).toBe(tuning.wide.fovDeg);
    const mid = titleShot(tour, (tuning.portraitBelow + tuning.wideAbove) / 2, 0, true);
    expect(mid.fovDeg).toBeCloseTo((tuning.portrait.fovDeg + tuning.wide.fovDeg) / 2);
    expect(tall.hour).toBeGreaterThan(14);
  });

  it('drifts slowly round the rig, keeping its distance, and holds still with reduced motion', () => {
    const tour = createTour('first', 'title');
    const still0 = titleShot(tour, 1.8, 0, true);
    const still1 = titleShot(tour, 1.8, 20, true);
    expect(still1.position).toEqual(still0.position);
    const moved = titleShot(tour, 1.8, tuning.periodS / 4, false);
    expect(moved.position.x).not.toBeCloseTo(still0.position.x, 1);
    const dist = (s: typeof still0): number => Math.hypot(s.position.x - s.target.x, s.position.z - s.target.z);
    expect(dist(moved)).toBeCloseTo(dist(still0), 6);
  });
});
