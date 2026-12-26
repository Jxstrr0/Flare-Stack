// Frostbank and the Arctic winter rig, part 1 (docs/rules/FROSTBANK.md,
// sections 1, 2, 3 and 6): the rig only on its own wells, the frozen
// ground's temperature, the enclosure against freeze-ups, the ice road's
// season clock and the suspended well, and the cold rule for the crew.

import { careerDayOf } from '../../src/game/calendar';
import { afterEach, describe, expect, it } from 'vitest';
import { dayOfYear, deadlineDay } from '../../src/sim/arctic';
import { dayNow } from '../../src/sim/arctictour';
import { rollTask } from '../../src/sim/crew';
import { forgetSavedWells, REGIONS, RIGS, useSavedWell, type WellSpec } from '../../src/sim/data';
import { Rng } from '../../src/sim/rng';
import { wellTempF } from '../../src/sim/seatour';
import { generateWell, templateById } from '../../src/sim/templates';
import { act, createTour, step, type Inputs, type TourState } from '../../src/sim/tour';
import { finishWell, jobBoard, newCareer } from '../../src/game/career';
import { settle } from '../../src/game/economy';
import arctic from '../../src/data/tuning/arctic.json';
import economy from '../../src/data/tuning/economy.json';

afterEach(() => forgetSavedWells());

const FROST = REGIONS.frostbank!;
const DRILL: Inputs = { wobKlb: 30, rpm: 140, gpm: 700, mudTargetPpg: 9.0, chokeOpen: 0 };

/** A Frostbank well, with its start date and season set by hand when given. */
function frostWell(seed = 'frost', start?: WellSpec['start'], season?: WellSpec['season']): WellSpec {
  const w = generateWell(templateById('frostbank-03')!, seed);
  return { ...w, ...(start ? { start } : {}), ...(season ? { season } : {}) };
}

function frostTour(well: WellSpec): TourState {
  useSavedWell(well);
  return createTour(well.id, 'frost');
}

/** A start an hour of game time before the deadline of a season that goes soft on day 103. */
const SEASON = { openDay: 6, softDay: 103 };
const LAST_HOUR = { month: 4, day: 9, minute: 1380 }; // 9 April, 23:00: day 99 + 23/24; the deadline is day 100

describe('the Arctic winter rig', () => {
  it('runs a tour with Arctic state on Frostbank, and none on any other rig', () => {
    const tour = frostTour(frostWell());
    expect(tour.arctic).not.toBeNull();
    expect(tour.arctic!.stranded).toBe(false);
    forgetSavedWells();
    expect(createTour('first', 'x').arctic).toBeNull();
  });

  it('runs the frozen ground from 14 °F up to 32 °F at the permafrost base, and the gradient from there', () => {
    const w = frostWell();
    const base = w.permafrostBaseFt!;
    expect(wellTempF(w, FROST, 0)).toBeCloseTo(14, 9);
    expect(wellTempF(w, FROST, base)).toBeCloseTo(32, 9);
    expect(wellTempF(w, FROST, base + 10_000)).toBeCloseTo(32 + 0.9 * 100, 9);
  });

  it('builds ice in the lines at a quarter of the open rate: heated floor and windwalls', () => {
    const cold = (tour: TourState): number => {
      tour.weather.offsetF = 0;
      tour.mode = 'drilling';
      const still = { ...DRILL, gpm: 0, wobKlb: 0, rpm: 0 };
      for (let i = 0; i < 600; i++) step(tour, still, 1);
      return tour.freeze.ice;
    };
    const arcticIce = cold(frostTour(frostWell('ice', { month: 1, day: 20, minute: 360 })));
    // The same well and day, drilled by an open rig with no kit.
    const open: WellSpec = { ...frostWell('ice', { month: 1, day: 20, minute: 360 }), id: 'open-ice', rig: 'double' };
    useSavedWell(open);
    const openTour = createTour(open.id, 'frost', undefined, []);
    const openIce = cold(openTour);
    expect(arcticIce).toBeGreaterThan(0);
    expect(arcticIce / openIce).toBeCloseTo(arctic.arcticFreeze, 1);
  });
});

describe('the ice road', () => {
  it('tells the time as a day of the year that runs on with the tour', () => {
    const w = frostWell('day', LAST_HOUR, SEASON);
    expect(dayNow(w, 0)).toBeCloseTo(dayOfYear(4, 9) + 23 / 24, 9);
    expect(dayNow(w, 3600)).toBeCloseTo(dayOfYear(4, 10), 9);
    expect(deadlineDay(SEASON)).toBe(100);
  });

  it('warns once that the road is softening, then suspends the well when it goes soft', () => {
    const tour = frostTour(frostWell('soft', LAST_HOUR, SEASON));
    for (let i = 0; i < 4000 && tour.mode !== 'done'; i++) step(tour, DRILL, 1);
    expect(tour.mode).toBe('done');
    expect(tour.arctic!.stranded).toBe(true);
    // Cemented back to the shoe, not the bottom of the hole.
    expect(tour.radio.calls.find((c) => c.key === 'radio.roadGone')?.params.ft).toBe(Math.round(tour.shoe.ft));
    expect(tour.shoe.ft).toBeLessThan(tour.holeDepthFt);
    // It went at the deadline: an hour in.
    expect(tour.seconds).toBeGreaterThanOrEqual(3600);
    expect(tour.seconds).toBeLessThan(3602);
    const keys = tour.radio.calls.map((c) => c.key);
    expect(keys.filter((k) => k === 'radio.roadSoftening')).toHaveLength(1);
    expect(keys.at(-1)).toBe('radio.roadGone');
  });

  it('pays a suspended well as unfinished, with the summer barge and the lost season on top', () => {
    const tour = frostTour(frostWell('soft', LAST_HOUR, SEASON));
    for (let i = 0; i < 4000 && tour.mode !== 'done'; i++) step(tour, DRILL, 1);
    const s = settle(tour);
    expect(s.outcome).toBe('suspended');
    expect(s.bonus).toBe(0);
    expect(s.costs.repairs).toBe(arctic.strandedDollars);
    expect(s.reputation.reasons).toContainEqual({ id: 'seasonMissed', change: economy.reputation.seasonMissed });
    expect(s.reputation.reasons.map((r) => r.id)).not.toContain('cleanWell');
    // The career logs it as suspended, not handed over and not lost.
    const career = { ...newCareer('frost'), rank: 'manager' as const, rig: 'arctic' as const };
    const change = finishWell(career, { wellId: tour.wellId, settlement: s, kicksKilledCleanly: 0, nearMisses: 0, recordables: 0, lostTime: 0, assisted: false });
    expect(change.career.log.at(-1)!.outcome).toBe('suspended');
    expect(change.career.wellsDrilled).toBe(career.wellsDrilled);
  });

  it('never suspends a well while it is shut in: the kick comes first', () => {
    const tour = frostTour(frostWell('shut', LAST_HOUR, SEASON));
    act(tour, 'shutIn');
    const still = { ...DRILL, gpm: 0, wobKlb: 0, rpm: 0 };
    for (let i = 0; i < 4000; i++) step(tour, still, 1);
    expect(tour.mode).toBe('shutIn');
    expect(tour.arctic!.stranded).toBe(false);
  });

  it('leaves a well alone with the road open', () => {
    const tour = frostTour(frostWell('early', { month: 1, day: 20, minute: 360 }, SEASON));
    for (let i = 0; i < 3600; i++) step(tour, DRILL, 1);
    expect(tour.arctic!.stranded).toBe(false);
    expect(tour.radio.calls.map((c) => c.key)).not.toContain('radio.roadSoftening');
  });
});

describe('the cold rule', () => {
  it('comes on under −22 °F with a radio call, and off again when it warms', () => {
    const tour = frostTour(frostWell('cold', { month: 2, day: 10, minute: 360 }, SEASON));
    tour.weather.offsetF = -20;
    step(tour, DRILL, 1);
    expect(tour.arctic!.coldOn).toBe(true);
    tour.weather.offsetF = 30;
    step(tour, DRILL, 1);
    expect(tour.arctic!.coldOn).toBe(false);
    const keys = tour.radio.calls.map((c) => c.key);
    expect(keys).toContain('radio.coldOn');
    expect(keys).toContain('radio.coldOff');
  });

  it('raises the chance only on work outside the enclosure, and calls the injury frostbite', () => {
    const well = frostWell('crew', { month: 2, day: 10, minute: 360 }, SEASON);
    const tour = frostTour(well);
    tour.weather.offsetF = -25;
    const causes = (task: 'casingJoint' | 'connection'): string[] => {
      const out: string[] = [];
      for (let i = 0; i < 4000; i++) {
        tour.crew.incidents = [];
        tour.crew.stopUntil = null;
        tour.crew.downUntil = null;
        const hit = rollTask(tour, well, task, Rng.fromSeed(`roll${i}`));
        if (hit) out.push(`${hit.cause}/${hit.what}`);
      }
      return out;
    };
    const outside = causes('casingJoint');
    const inside = causes('connection');
    expect(outside.some((c) => c === 'cold/coldExposure')).toBe(true);
    expect(inside.some((c) => c.startsWith('cold/'))).toBe(false);
  });
});

describe('the Arctic rig in the career', () => {
  it('sees only Frostbank on the board, and no other rig sees Frostbank', () => {
    // In January, with the ice road open (the board follows the calendar).
    const manager = { ...newCareer('board'), rank: 'manager' as const, reputation: 95, day: careerDayOf({ year: 2, month: 1, day: 20 }) };
    const onArctic = jobBoard({ ...manager, rig: 'arctic' });
    expect(onArctic.length).toBeGreaterThan(0);
    expect(onArctic.every((o) => o.templateId.startsWith('frostbank-'))).toBe(true);
    for (const rig of ['triple', 'heavy', 'jackup', 'semi'] as const) {
      expect(jobBoard({ ...manager, rig }).some((o) => o.templateId.startsWith('frostbank-'))).toBe(false);
    }
    expect(RIGS.arctic.comesWith).toContain('mudChiller');
  });
});
