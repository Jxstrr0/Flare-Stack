import { afterEach, describe, expect, it } from 'vitest';
import tuning from '../../src/data/tuning/eerie.json';
import { skipMark, skipStop } from '../../src/sim/clock';
import { forgetSavedWells, useSavedWell, type WellSpec } from '../../src/sim/data';
import { drawEerie, farLight, type EerieId } from '../../src/sim/eerie';
import { generateWell, templateById } from '../../src/sim/templates';
import { createTour, gasUnits, getWell, step, type Inputs, type TourState } from '../../src/sim/tour';

const well = generateWell(templateById('esker-04')!, 'eerie');
const DRILL: Inputs = { wobKlb: 20, rpm: 100, gpm: 550, mudTargetPpg: 10, chokeOpen: 0 };

/** A tour set to have this moment right away, at midnight. */
function tourWith(id: EerieId, on: WellSpec = well): TourState {
  useSavedWell({ ...on, start: { ...on.start, minute: 0 } });
  const tour = createTour(on.id, 'eerie');
  tour.eerie = { id, fromFt: 0, startedAt: null, doneMinutes: -1 };
  return tour;
}

function run(tour: TourState, minutes: number, each?: () => void): void {
  for (let s = 0; s < minutes * 60; s++) {
    step(tour, { ...DRILL, mudTargetPpg: tour.mud.ppg }, 1);
    each?.();
  }
}

const said = (tour: TourState): string[] => tour.radio.calls.map((c) => c.key).filter((k) => k.startsWith('radio.eerie.'));

afterEach(forgetSavedWells);

describe('eerie moments', () => {
  it('are rare, the same for a seed, and of every kind', () => {
    const drawn = Array.from({ length: 2000 }, (_, i) => drawEerie(well, `s${i}`));
    const some = drawn.filter((e) => e !== null);
    expect(some.length / drawn.length).toBeCloseTo(tuning.chance, 1);
    expect(new Set(some.map((e) => e.id))).toEqual(new Set(['strangeGas', 'oldMine', 'farLight']));
    expect(drawEerie(well, 's3')).toEqual(drawn[3]);
  });

  it('never come to lesson, legend or free-play wells, and offshore has no road to see a light past', () => {
    const kinds = (w: WellSpec): Set<string | undefined> => new Set(Array.from({ length: 300 }, (_, i) => drawEerie(w, `s${i}`)?.id));
    expect(kinds({ ...well, legend: true })).toEqual(new Set([undefined]));
    expect(kinds(getWell('first'))).toEqual(new Set([undefined]));
    expect(kinds(generateWell(templateById('greybanks-01')!, 'x'))).toEqual(new Set([undefined, 'strangeGas']));
  });

  it('strange gas: three peaks, no gain', () => {
    const tour = tourWith('strangeGas');
    let before = gasUnits(tour);
    let peaks = 0;
    run(tour, 50, () => {
      if (gasUnits(tour) > before + 40) peaks++;
      before = gasUnits(tour);
    });
    expect(peaks).toBe(3);
    expect(tour.pit.influxBbl).toBe(0);
    expect(said(tour)).toEqual(['radio.eerie.strangeGas.1', 'radio.eerie.strangeGas.2', 'radio.eerie.strangeGas.3']);
  });

  it('old mine: the pits drop, then read true again', () => {
    const plain = tourWith('oldMine');
    delete plain.eerie;
    const tour = tourWith('oldMine');
    run(plain, 5);
    run(tour, 5);
    expect(tour.pit.gainBbl - plain.pit.gainBbl).toBeCloseTo(-tuning.oldMine.lossBbl, 0);
    run(plain, 20);
    run(tour, 20);
    expect(tour.pit.gainBbl - plain.pit.gainBbl).toBeCloseTo(0, 0);
    expect(said(tour)).toHaveLength(3);
  });

  it('far light: only at night, grows, then goes out, and stops a skip', () => {
    const noon = tourWith('farLight');
    useSavedWell({ ...well, start: { ...well.start, minute: 720 } });
    run(noon, 2);
    expect(noon.eerie!.startedAt).toBeNull();

    const tour = tourWith('farLight');
    const mark = skipMark(tour);
    run(tour, 1);
    expect(skipStop(tour, mark)).toEqual({ kind: 'call' });
    const early = farLight(tour);
    run(tour, 30);
    expect(farLight(tour)).toBeGreaterThan(early);
    run(tour, 45);
    expect(farLight(tour)).toBe(0);
    expect(said(tour)).toHaveLength(4);
  });

  it('waits when the well already kicked', () => {
    const tour = tourWith('strangeGas');
    tour.kicks.push({} as TourState['kicks'][number]);
    run(tour, 2);
    expect(said(tour)).toEqual([]);
  });
});
