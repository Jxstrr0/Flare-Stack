// The drillship over the well (docs/rules/GREYBANKS.md, section 12;
// src/sim/station.ts): what the thrusters can hold, what pulling the pumps
// and rotary back buys, the watch circle, and the clean and the cut disconnect.

import { afterEach, describe, expect, it } from 'vitest';
import { forgetSavedWells, REGIONS, RIGS, useSavedWell, type WellSpec } from '../../src/sim/data';
import { chokeLineFrictionPsi } from '../../src/sim/offshore';
import { timeScale } from '../../src/sim/clock';
import { drawEvent, drillingLoad, powerShare, shortfall, startEvent, watchCircle, watchOf, type StationEvent } from '../../src/sim/station';
import { Rng } from '../../src/sim/rng';
import { generateWell, templateById } from '../../src/sim/templates';
import { act, createTour, step, type Inputs, type TourState } from '../../src/sim/tour';
import { settle } from '../../src/game/economy';
import { seaLines } from '../../src/ui/planview';
import { cabView } from '../../src/ui/view';
import tuning from '../../src/data/tuning/station.json';
import time from '../../src/data/tuning/time.json';

afterEach(() => forgetSavedWells());

const DRILL: Inputs = { wobKlb: 30, rpm: 140, gpm: 1000, mudTargetPpg: 9.2, chokeOpen: 0 };
const PULLED: Inputs = { ...DRILL, wobKlb: 0, rpm: 0, gpm: 0 };

/** The drillship's first well drilling in a sea of `hs` ft, a minute in, with no event due. */
function ship(hs: number, id = 'greybanks-10'): { tour: TourState; well: WellSpec } {
  const well = generateWell(templateById(id)!, 'station');
  useSavedWell(well);
  const tour = createTour(well.id, 'station');
  const sea = tour.sea!.sea;
  sea.prevX = Math.log(hs / REGIONS.greyBanks!.sea!.monthMeanHsFt[well.start.month - 1]!);
  sea.x = sea.x.map(() => sea.prevX);
  tour.station!.nextIn = 1e9;
  run(tour, DRILL, 60);
  return { tour, well };
}

function run(tour: TourState, inputs: Inputs, seconds: number, until: () => boolean = () => false): number {
  let i = 0;
  for (; i < seconds && !until(); i++) step(tour, inputs, 1);
  return i;
}

const blackout = (size: number, minutes = 20): StationEvent => ({ kind: 'blackout', secondsLeft: minutes * 60, totalSeconds: minutes * 60, size });
const said = (tour: TourState, key: string): boolean => tour.radio.calls.some((c) => c.key === key);

describe('the thrusters', () => {
  it('only the drillship has them', () => {
    const w = generateWell(templateById('greybanks-09')!, 'station');
    useSavedWell(w);
    expect(createTour(w.id, 'station').station).toBeNull();
    expect(ship(8).tour.station).not.toBeNull();
  });

  it('hold the ship over the well through any sea it may stay latched in, drilling flat out', () => {
    const flatOut = drillingLoad(RIGS.drillship, RIGS.drillship.rpm[1], RIGS.drillship.gpm[1]);
    expect(shortfall(null, 18, flatOut)).toBeLessThan(0);
    expect(shortfall(null, 28, 0)).toBeLessThan(0);
  });

  it('share the engines with the drilling: pulling back leaves them more', () => {
    const load = drillingLoad(RIGS.drillship, 140, 1000);
    expect(load).toBeGreaterThan(0.1);
    expect(shortfall(blackout(0.2), 8, 0)).toBeCloseTo(shortfall(blackout(0.2), 8, load) - load, 9);
  });

  it('get the engines back in stages after a blackout', () => {
    const e = blackout(0.1, 10);
    expect(powerShare(e)).toBeCloseTo(0.1, 9);
    expect(powerShare({ ...e, secondsLeft: 5 * 60 })).toBeGreaterThan(0.1);
    expect(powerShare({ ...e, secondsLeft: 1 })).toBeLessThan(1);
    expect(powerShare(null)).toBe(1);
  });
});

describe('coming off the well', () => {
  it('drifts slower with the pumps and rotary pulled back', () => {
    const keep = ship(12).tour;
    const pull = ship(12).tour;
    startEvent(keep, blackout(0.1));
    startEvent(pull, blackout(0.1));
    run(keep, DRILL, 300);
    run(pull, PULLED, 300);
    expect(keep.station!.offsetFt).toBeGreaterThan(pull.station!.offsetFt * 1.5);
    expect(said(keep, 'radio.station.blackout')).toBe(true);
  });

  it('gives time: the clock drops to a shut-in\u2019s pace while she moves off, whatever the speed button says', () => {
    const { tour } = ship(12);
    expect(timeScale(tour, 'fast')).toBeGreaterThan(time.shutIn);
    startEvent(tour, blackout(0.1));
    run(tour, DRILL, 30);
    expect(timeScale(tour, 'skip')).toBe(time.shutIn);
  });

  it('takes the bit off bottom outside the green, and comes back over the well when the engines do', () => {
    const { tour, well } = ship(12);
    startEvent(tour, blackout(0.1, 6));
    run(tour, DRILL, 1200, () => watchOf(tour, well) === 'yellow');
    step(tour, DRILL, 1);
    expect(tour.live.wobKlb).toBe(0);
    expect(said(tour, 'radio.station.yellow')).toBe(true);
    run(tour, PULLED, 7200, () => tour.station!.offsetFt === 0);
    expect(tour.station!.event).toBeNull();
    expect(tour.riser!.eds).toBeNull();
    expect(said(tour, 'radio.station.over.blackout')).toBe(true);
    run(tour, DRILL, 60);
    expect(tour.live.wobKlb).toBeGreaterThan(0);
  });

  it('is measured against the water: the same drift is further round the circle in shallower water', () => {
    const circle = (waterDepthFt: number) => watchCircle({ ...ship(8).well, waterDepthFt });
    expect(circle(5000).redFt).toBeLessThan(circle(10000).redFt);
    expect(circle(5000).yellowFt).toBeLessThan(circle(5000).redFt);
    expect(circle(5000).redFt).toBeLessThan(circle(5000).limitFt);
  });

  it('refuses casing until the ship is back', () => {
    const { tour } = ship(8);
    startEvent(tour, blackout(0.1));
    tour.mode = 'casingPoint';
    expect(act(tour, 'runCasing')).toBe(false);
    expect(said(tour, 'radio.station.noCasing')).toBe(true);
  });
});

describe('the emergency disconnect', () => {
  it('called in the yellow hangs the pipe off, then latches back up once the ship is home', () => {
    const { tour, well } = ship(8, 'greybanks-13');
    expect(act(tour, 'disconnect')).toBe(false);
    startEvent(tour, { kind: 'driveOff', secondsLeft: 300, totalSeconds: 300, size: 0.6 });
    run(tour, DRILL, 1200, () => watchOf(tour, well) === 'yellow');
    expect(act(tour, 'disconnect')).toBe(true);
    expect(tour.mode).toBe('shutIn');
    run(tour, PULLED, 600, () => tour.riser!.eds?.phase === 'off');
    expect(tour.riser!.eds?.phase).toBe('off');
    expect(tour.riser!.eds?.cut).toBeUndefined();
    expect(tour.riser!.bent).toBe(false);
    const hours = run(tour, PULLED, 48 * 3600, () => tour.riser!.eds === null) / 3600;
    expect(hours).toBeLessThan(6);
    expect(act(tour, 'openUp')).toBe(true);
    expect(tour.mode).toBe('drilling');
  });

  it('called in the red cuts the pipe: quicker, dearer, and a day of fishing after', () => {
    const { tour, well } = ship(8, 'greybanks-13');
    startEvent(tour, { kind: 'driveOff', secondsLeft: 900, totalSeconds: 900, size: 0.6 });
    run(tour, DRILL, 3600, () => watchOf(tour, well) === 'red');
    expect(act(tour, 'disconnect')).toBe(true);
    expect(tour.riser!.eds?.cut).toBe(true);
    const left = run(tour, PULLED, 600, () => tour.riser!.eds?.phase === 'off');
    expect(left).toBeLessThanOrEqual(tuning.shearSeconds + 1);
    expect(tour.riser!.bent).toBe(false);
    expect(tour.riser!.dollars).toBeGreaterThan(tuning.shearDollars);
    const hours = run(tour, PULLED, 72 * 3600, () => tour.riser!.eds === null) / 3600;
    expect(hours).toBeGreaterThan(tuning.fishHours);
  });

  it('never called bends the riser, and the well stays shut in', () => {
    const { tour } = ship(12);
    startEvent(tour, { kind: 'squall', secondsLeft: 3600, totalSeconds: 3600, size: 0.95 });
    run(tour, DRILL, 3600, () => tour.riser!.eds !== null);
    step(tour, PULLED, 1);
    expect(tour.riser!.bent).toBe(true);
    expect(tour.riser!.eds?.phase).toBe('off');
    expect(tour.mode).toBe('shutIn');
    expect(tour.riser!.gas).toBeNull();
    expect(said(tour, 'radio.station.bent')).toBe(true);
    expect(settle(tour).reputation.reasons.some((r) => r.id === 'riserDamage')).toBe(true);
  });
});

describe('the events', () => {
  it('come from their own stream, the same for the same seed whatever the frame rate', () => {
    const steps = [1, 0.25].map((dt) => {
      const { tour } = ship(8);
      tour.station!.nextIn = 30;
      for (let s = 0; s < 40; s += dt) step(tour, DRILL, dt);
      return tour.station!.event;
    });
    expect(steps[0]).not.toBeNull();
    expect(steps[1]).toMatchObject({ kind: steps[0]!.kind, size: steps[0]!.size, totalSeconds: steps[0]!.totalSeconds });
  });

  it('stay inside their tuning', () => {
    const rng = Rng.fromSeed('events');
    for (let i = 0; i < 200; i++) {
      const e = drawEvent(rng);
      const [lo, hi] = tuning.events[e.kind].minutes as [number, number];
      expect(e.totalSeconds).toBeGreaterThanOrEqual(lo * 60);
      expect(e.totalSeconds).toBeLessThanOrEqual(hi * 60);
    }
  });
});

describe('the drillship\u2019s choke line', () => {
  it('is wide enough to kill through in water the semi\u2019s line could not', () => {
    const wide = chokeLineFrictionPsi(12, 300, 8000, RIGS.drillship.offshore!.chokeLineIdIn);
    const thin = chokeLineFrictionPsi(12, 300, 8000);
    expect(wide).toBeLessThan(thin / 6);
    expect(wide).toBeGreaterThan(50);
  });
});

describe('on the panel', () => {
  /** What the driller reads: the button, the mode, the helper line and the circle. */
  const read = (tour: TourState) => {
    const v = cabView(tour, 'oilfield', DRILL, 'ecd');
    expect(JSON.stringify(v)).not.toMatch(/\{\w+\}|NaN|undefined|Infinity/);
    return { button: v.actions.flowCheck.label, mode: v.mode, helper: v.helper, circle: v.station! };
  };

  it('shows the circle, says what to do first, and changes the button with the ring', () => {
    const { tour, well } = ship(12);
    expect(read(tour)).toMatchObject({ button: 'Flow check', circle: { watch: 'green', trouble: false } });
    startEvent(tour, blackout(0.1));
    run(tour, DRILL, 30);
    expect(read(tour)).toMatchObject({ button: 'Unlatch', mode: 'Drilling', circle: { trouble: true } });
    expect(read(tour).helper).toContain('Pumps and rotary back');
    run(tour, PULLED, 3600, () => watchOf(tour, well) === 'yellow');
    expect(read(tour)).toMatchObject({ button: 'Unlatch', mode: 'Off the well', circle: { watch: 'yellow' } });
    run(tour, DRILL, 3600, () => watchOf(tour, well) === 'red');
    expect(read(tour)).toMatchObject({ button: 'Cut and go', circle: { watch: 'red' } });
    act(tour, 'disconnect');
    run(tour, PULLED, 3600, () => tour.riser!.eds?.phase === 'off');
    expect(read(tour).button).toBe('Riser off');
  });

  it('has the circle for this well on the plan screen', () => {
    const { tour, well } = ship(8);
    const line = seaLines(tour, well, 'oilfield')!.find((l) => l.startsWith('Thrusters'))!;
    expect(line).toContain(`${Math.round(watchCircle(well).yellowFt)} ft`);
  });
});
