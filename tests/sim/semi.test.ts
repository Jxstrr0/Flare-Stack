// The semi-submersible (docs/rules/GREYBANKS.md, sections 2, 5 and 6): the
// riser in the well's column, the heave on the weight and the bit, surge on
// connections, and drilling that waits on weather past the compensator.

import { afterEach, describe, expect, it } from 'vitest';
import { forgetSavedWells, REGIONS, RIGS, useSavedWell } from '../../src/sim/data';
import { annulusBblBetween, topAboveFt, type Geometry } from '../../src/sim/column';
import { annulusBbl } from '../../src/sim/drilling';
import { riserAnnulusBblPerFt } from '../../src/sim/offshore';
import { generateWell, templateById } from '../../src/sim/templates';
import { createTour, holeNow, riserOf, step, type Inputs, type TourState } from '../../src/sim/tour';
import { seaNowFt } from '../../src/sim/seatour';
import { timeScale } from '../../src/sim/clock';

afterEach(() => forgetSavedWells());

const GREY = REGIONS.greyBanks!;
const DRILL: Inputs = { wobKlb: 30, rpm: 140, gpm: 900, mudTargetPpg: 9.0, chokeOpen: 0 };

function semiTour(seed = 'semi'): TourState {
  const w = generateWell(templateById('greybanks-08')!, seed);
  useSavedWell(w);
  return createTour(w.id, seed);
}

/** Sets the sea's log-height for this block and the ones after it (x = 0 is the month's mean). */
function setSea(tour: TourState, x: number): void {
  const s = tour.sea!.sea;
  s.prevX = x;
  s.x = s.x.map(() => x);
}

describe('the riser', () => {
  it('makes the annulus the riser\u2019s size above the seabed', () => {
    const geo: Geometry = { depthFt: 5000, stringBblPerFt: 0.0178, annulusBblPerFt: 0.0408, riser: { bottomFt: 2000, bblPerFt: 0.34 } };
    expect(annulusBblBetween(geo, 0, 5000)).toBeCloseTo(2000 * 0.34 + 3000 * 0.0408, 6);
    expect(annulusBblBetween(geo, 1500, 2500)).toBeCloseTo(500 * 0.34 + 500 * 0.0408, 6);
    // 100 bbl from the bottom: well up the hole; past the hole's volume, into the riser.
    expect(topAboveFt(geo, 5000, 100)).toBeCloseTo(5000 - 100 / 0.0408, 6);
    expect(topAboveFt(geo, 5000, 3000 * 0.0408 + 34)).toBeCloseTo(1900, 6);
    // No riser: the hole's size all the way up.
    expect(annulusBblBetween({ ...geo, riser: null }, 0, 5000)).toBeCloseTo(5000 * 0.0408, 6);
  });

  it('puts the semi\u2019s riser down to the seabed, and none on land or the jackup', () => {
    const tour = semiTour();
    const well = generateWell(templateById('greybanks-08')!, 'semi');
    const riser = riserOf(well)!;
    expect(riser.bottomFt).toBe(RIGS.semi.offshore!.airGapFt + well.waterDepthFt!);
    expect(riser.bblPerFt).toBeCloseTo(riserAnnulusBblPerFt(RIGS.semi.pipeOdIn), 9);
    expect(riserOf(generateWell(templateById('greybanks-01')!, 'x'))).toBeNull();
    // Bottoms-up takes the riser's volume too: far more than the hole alone.
    const hole = holeNow(tour);
    expect(annulusBbl(tour.holeDepthFt, hole)).toBeGreaterThan(annulusBbl(tour.holeDepthFt, { ...hole, riser: null }) * 2);
    // The column starts full: its annulus holds the riser's mud as well.
    const annulus = tour.column.annulus.reduce((v, s) => v + s.bbl, 0);
    expect(annulus).toBeCloseTo(annulusBbl(tour.holeDepthFt, hole), 3);
  });
});

describe('the heave', () => {
  it('swings the weight on bit in a big sea and wears the bit faster than a calm', () => {
    const calm = semiTour('heave');
    const rough = semiTour('heave');
    setSea(calm, -3);
    setSea(rough, 0.25); // under the drilling limit, but a good swell
    const wobs: number[] = [];
    for (let i = 0; i < 600; i++) {
      step(calm, DRILL, 1);
      step(rough, DRILL, 1);
      if (i > 120) wobs.push(rough.live.bitWobKlb);
    }
    expect(Math.max(...wobs) - Math.min(...wobs)).toBeGreaterThan(4);
    const wearCalm = (100 - calm.bit.lifePct) / calm.bit.ftDrilled;
    const wearRough = (100 - rough.bit.lifePct) / rough.bit.ftDrilled;
    expect(wearRough).toBeGreaterThan(wearCalm * 1.05);
  });
});

describe('weather on the semi', () => {
  it('takes the bit off bottom past the compensator\u2019s limit, then goes back to drilling as the sea drops', () => {
    const tour = semiTour('storm');
    const well = generateWell(templateById('greybanks-08')!, 'storm');
    // 24 ft whatever the month's mean.
    const mean = GREY.sea!.monthMeanHsFt[well.start.month - 1]!;
    setSea(tour, Math.log(24 / mean));
    expect(seaNowFt(tour, well, GREY)).toBeGreaterThan(20);
    step(tour, DRILL, 1);
    expect(tour.sea?.waitingFor).toBe('drill');
    expect(tour.radio.calls.some((c) => c.key === 'radio.weatherWaitDrill')).toBe(true);
    expect(timeScale(tour, 'normal')).toBe(1440);
    const depth = tour.holeDepthFt;
    for (let i = 0; i < 300; i++) step(tour, DRILL, 1);
    expect(tour.holeDepthFt).toBeCloseTo(depth, 6);
    expect(tour.sea!.waitSeconds).toBeGreaterThan(250);
    setSea(tour, Math.log(10 / mean));
    step(tour, DRILL, 1);
    expect(tour.sea?.waitingFor).toBeNull();
    expect(tour.radio.calls.some((c) => c.key === 'radio.weatherClearDrill')).toBe(true);
    for (let i = 0; i < 300; i++) step(tour, DRILL, 1);
    expect(tour.holeDepthFt).toBeGreaterThan(depth + 5);
  });

  it('never stops the jackup\u2019s drilling for the sea', () => {
    const w = generateWell(templateById('greybanks-01')!, 'jack');
    useSavedWell(w);
    const tour = createTour(w.id, 'jack');
    setSea(tour, Math.log(24 / GREY.sea!.monthMeanHsFt[w.start.month - 1]!));
    for (let i = 0; i < 60; i++) step(tour, DRILL, 1);
    expect(tour.sea?.waitingFor).toBeNull();
  });
});
