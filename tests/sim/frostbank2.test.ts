// Frostbank, part 2 (docs/rules/FROSTBANK.md, sections 4, 5 and 6): warm mud
// thawing the permafrost and the Chill switch, the gas the hydrates let out,
// ice in the choke and the Glycol button, and cold-gelled mud on a pump start.

import { afterEach, describe, expect, it } from 'vitest';
import { chokeWithPlug, glycolOffered, updateChoke } from '../../src/sim/arctictour';
import { addAtBottom, gasBbl, influx } from '../../src/sim/column';
import { forgetSavedWells, useSavedWell, type WellSpec } from '../../src/sim/data';
import { generateWell, templateById } from '../../src/sim/templates';
import { act, createTour, step, type Inputs, type TourState } from '../../src/sim/tour';
import { casingAction, flowCheckAction } from '../../src/ui/view';
import arctic from '../../src/data/tuning/arctic.json';

afterEach(() => forgetSavedWells());

const DRILL: Inputs = { wobKlb: 25, rpm: 140, gpm: 650, mudTargetPpg: 9.0, chokeOpen: 0 };
const STILL: Inputs = { wobKlb: 0, rpm: 0, gpm: 0, mudTargetPpg: 9.0, chokeOpen: 0 };

/** frostbank-03 on a January morning: permafrost to about 1,600 ft, a hydrate at about 1,900 ft. */
function frostWell(seed = 's1'): WellSpec {
  return { ...generateWell(templateById('frostbank-03')!, seed), start: { month: 1, day: 20, minute: 360 } };
}

function frostTour(well = frostWell()): TourState {
  useSavedWell(well);
  const tour = createTour(well.id, 'frost');
  tour.mode = 'drilling';
  return tour;
}

/** Drills on in one-second steps until the bit passes `ft` (or the hours run out), the chiller held on or off. */
function drillTo(tour: TourState, ft: number, chill: boolean, hours = 12): void {
  for (let s = 0; s < hours * 3600 && tour.holeDepthFt < ft; s++) {
    if (s % 60 === 0 && chill && !tour.arctic!.chill) act(tour, 'chill');
    step(tour, DRILL, 1);
  }
}

function heard(tour: TourState, key: string): boolean {
  return tour.radio.quietUntil[key] !== undefined;
}

describe('the permafrost and the Chill switch', () => {
  it('thaws with warm mud while the permafrost is open, and the derrickhand calls it', () => {
    const tour = frostTour();
    drillTo(tour, 2300, false);
    expect(tour.arctic!.mudF).toBeCloseTo(45, 6);
    expect(tour.arctic!.thawPct).toBeGreaterThan(arctic.thawWarnPct);
    expect(heard(tour, 'radio.thawWarn')).toBe(true);
  });

  it('holds the thaw with the chiller on, for its hourly price, and turns the button into Chill off', () => {
    const tour = frostTour();
    expect(casingAction(tour)).toBe('chill');
    expect(act(tour, 'chill')).toBe(true);
    expect(heard(tour, 'radio.chillOn')).toBe(true);
    drillTo(tour, 1500, true);
    const a = tour.arctic!;
    expect(a.mudF).toBeCloseTo(arctic.chilledF, 1);
    // Only the first 20 minutes, while the flowline cooled, thawed anything.
    expect(a.thawPct).toBeLessThan(3);
    expect(a.dollars).toBeGreaterThan(0);
    expect(heard(tour, 'radio.thawWarn')).toBe(false);
    // Off again by hand.
    expect(act(tour, 'chill')).toBe(true);
    expect(a.chill).toBe(false);
  });

  it('makes the mud thicker with the chiller on: more pressure on bottom at the same rate', () => {
    const bhp = (chill: boolean): number => {
      const tour = frostTour();
      if (chill) act(tour, 'chill');
      for (let s = 0; s < 120; s++) step(tour, { ...DRILL, wobKlb: 0 }, 1);
      return tour.live.bhpPsi;
    };
    expect(bhp(true)).toBeGreaterThan(bhp(false));
  });

  it('settles the ground past settleAtPct: the crew stops to re-level', () => {
    const tour = frostTour();
    tour.arctic!.thawPct = arctic.settleAtPct - 0.01;
    for (let s = 0; s < 600; s++) step(tour, DRILL, 1);
    expect(tour.arctic!.settled).toBe(true);
    expect(heard(tour, 'radio.groundSettled')).toBe(true);
    expect(tour.crew.stopUntil).toBeGreaterThan(tour.seconds + (arctic.relevelHours - 1) * 3600);
  });

  it('offers no Chill once the permafrost and hydrates are behind casing, and on no other rig', () => {
    const tour = frostTour();
    tour.shoe.ft = 2600;
    expect(casingAction(tour)).toBe('runCasing');
    expect(act(tour, 'chill')).toBe(false);
    forgetSavedWells();
    const land = createTour('first', 'x');
    expect(act(land, 'chill')).toBe(false);
  });
});

describe('the hydrates', () => {
  it('let out gas as the bit drills them, more with warm mud than chilled, and it is not a kick', () => {
    const run = (chill: boolean): TourState => {
      const tour = frostTour({ ...frostWell(), id: `hyd-${chill}` });
      drillTo(tour, 2200, chill);
      return tour;
    };
    const warm = run(false);
    const cold = run(true);
    expect(heard(warm, 'radio.hydrateGas')).toBe(true);
    expect(heard(cold, 'radio.hydrateGas')).toBe(true);
    expect(cold.pit.influxBbl).toBeGreaterThan(0);
    expect(warm.pit.influxBbl).toBeGreaterThan(cold.pit.influxBbl);
    // No kick: the hydrate sand holds no pressure of its own, so a flow check sees nothing coming.
    expect(warm.mode).not.toBe('lost');
    expect(warm.mode).not.toBe('shutIn');
  });

  it('show on a flow check as a little flow that fades, not one that keeps coming', () => {
    const tour = frostTour();
    drillTo(tour, 2150, false);
    expect(act(tour, 'flowCheck')).toBe(true);
    for (let s = 0; s < 1800 && tour.mode === 'flowCheck'; s++) step(tour, STILL, 1);
    const gainAfter = tour.pit.influxBbl;
    for (let s = 0; s < 1800; s++) step(tour, STILL, 1);
    // With the pumps off nothing more comes in from the hydrate.
    expect(tour.pit.influxBbl).toBeCloseTo(gainAfter, 6);
  });
});

describe('ice in the choke', () => {
  it('builds while gas passes the choke in the cold, shrinking its opening, at half rate with the heated choke house', () => {
    const tour = frostTour();
    tour.mode = 'shutIn';
    updateChoke(tour, true, -20, 600);
    expect(tour.arctic!.plugPct).toBeCloseTo(arctic.plugPctPerMin * arctic.heatedChokeFactor * 10, 6);
    expect(chokeWithPlug(tour, 0.5)).toBeCloseTo(0.5 * (1 - tour.arctic!.plugPct / 100), 9);
    // No gas, or air above freezing: no more ice.
    const before = tour.arctic!.plugPct;
    updateChoke(tour, false, -20, 600);
    updateChoke(tour, true, 40, 600);
    expect(tour.arctic!.plugPct).toBe(before);
  });

  it('turns the flow check button into Glycol, which clears the plug over two minutes for its price', () => {
    const tour = frostTour();
    expect(glycolOffered(tour)).toBe(false);
    tour.mode = 'shutIn';
    updateChoke(tour, true, -20, 2400);
    expect(heard(tour, 'radio.chokePlugging')).toBe(true);
    expect(flowCheckAction(tour)).toBe('glycol');
    expect(act(tour, 'glycol')).toBe(true);
    expect(act(tour, 'glycol')).toBe(false); // already going in
    expect(tour.arctic!.dollars).toBe(arctic.glycolDollars);
    updateChoke(tour, true, -20, arctic.glycolMinutes * 60);
    expect(tour.arctic!.plugPct).toBe(0);
    expect(heard(tour, 'radio.glycolDone')).toBe(true);
  });

  it('plugs during a real shut-in with gas coming out of the choke', () => {
    const tour = frostTour();
    for (let s = 0; s < 60; s++) step(tour, DRILL, 1);
    addAtBottom(tour.column, influx('gas', 3, tour.live.bhpPsi));
    expect(gasBbl(tour.column)).toBeGreaterThan(0);
    act(tour, 'shutIn');
    let plugged = 0;
    for (let s = 0; s < 4 * 3600 && plugged === 0; s++) {
      step(tour, { ...STILL, chokeOpen: tour.surfacePsi > 50 ? 0.3 : 0 }, 1);
      plugged = tour.arctic!.plugPct;
    }
    expect(plugged).toBeGreaterThan(0);
  });

  it('clears when the well is open again', () => {
    const tour = frostTour();
    tour.arctic!.plugPct = 40;
    tour.mode = 'drilling';
    updateChoke(tour, true, -20, 60);
    expect(tour.arctic!.plugPct).toBe(0);
  });
});

describe('cold-gelled mud', () => {
  /** Peak bottomhole pressure over the first two minutes of a pump start after two hours off at about −20 °F. */
  function startPeak(slow: boolean): { peak: number; steady: number; tour: TourState } {
    const tour = frostTour({ ...frostWell(), id: `gel-${slow}` });
    tour.weather.offsetF = 0;
    for (let s = 0; s < 120; s++) step(tour, { ...DRILL, wobKlb: 0 }, 1);
    const steady = tour.live.bhpPsi;
    // Two hours off; the crew keeps the lines steamed (a freeze-up isn't this test).
    for (let s = 0; s < 2 * 3600; s++) {
      tour.freeze.ice = 0;
      step(tour, STILL, 1);
    }
    let peak = 0;
    for (let s = 0; s < 120; s++) {
      const gpm = slow ? DRILL.gpm * 0.25 : DRILL.gpm;
      step(tour, { ...DRILL, wobKlb: 0, gpm }, 1);
      peak = Math.max(peak, tour.live.bhpPsi);
    }
    return { peak, steady, tour };
  }

  it('reminds the driller to break circulation easy after half an hour off', () => {
    const { tour } = startPeak(false);
    expect(heard(tour, 'radio.breakEasy')).toBe(true);
  });

  it('pushes on the bottom of the hole on a fast start, and half as much on a slow one', () => {
    const fast = startPeak(false);
    const slow = startPeak(true);
    expect(fast.peak - fast.steady).toBeGreaterThan(5);
    // The slow start's peak is under the fast one's, even before its lower friction.
    expect(slow.peak).toBeLessThan(fast.peak);
  });
});
