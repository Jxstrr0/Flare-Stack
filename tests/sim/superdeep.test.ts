// Super-deep wells (docs/rules/OSSARA.md, section 11): pumping harder cools
// the bottom more, water-based mud left standing in a very hot hole gels,
// and the four super-deep templates are what the rules page says.

import { afterEach, describe, expect, it } from 'vitest';
import heatTuning from '../../src/data/tuning/heat.json';
import wellsTuning from '../../src/data/tuning/wells.json';
import { gelBasePsi } from '../../src/sim/arctic';
import { updateGel } from '../../src/sim/arctictour';
import { REGIONS, deepestTvd, forgetSavedWells, isSuperDeep, useSavedWell, type RegionSpec } from '../../src/sim/data';
import { coolShareAt, hotGelScale, settleF } from '../../src/sim/heat';
import { wellTempF } from '../../src/sim/seatour';
import { TEMPLATES, generateWell, templateById } from '../../src/sim/templates';
import { createTour } from '../../src/sim/tour';

afterEach(() => forgetSavedWells());

const DEEP = ['ossara-09', 'ossara-10', 'ossara-11', 'ossara-12'];

describe('cooling the bottom of a hot hole', () => {
  it('takes the usual share up to the reference rate and more past it, to a cap', () => {
    expect(coolShareAt(heatTuning.minGpm - 1)).toBe(0);
    expect(coolShareAt(600)).toBe(heatTuning.coolShare);
    expect(coolShareAt(heatTuning.coolRefGpm)).toBe(heatTuning.coolShare);
    expect(coolShareAt(heatTuning.coolRefGpm * 1.25)).toBeCloseTo(heatTuning.coolShare * 1.25, 9);
    expect(coolShareAt(5000)).toBeCloseTo(heatTuning.coolShare * heatTuning.coolMaxScale, 9);
  });

  it('settles cooler the harder the pumps run', () => {
    expect(settleF(400, 1400)).toBeLessThan(settleF(400, 800));
    expect(settleF(400, 0)).toBe(400);
  });
});

describe('hot-gelled mud', () => {
  it('gels only past hotGelFromF, and oil-based mud a share of it', () => {
    expect(hotGelScale(heatTuning.hotGelFromF, false)).toBe(0);
    expect(hotGelScale(heatTuning.hotGelFromF + 2 * heatTuning.hotGelPerF, false)).toBeCloseTo(2, 9);
    expect(hotGelScale(heatTuning.hotGelFromF + 2 * heatTuning.hotGelPerF, true)).toBeCloseTo(2 * heatTuning.oilGelShare, 9);
  });

  it('never gels on a well that was in the game before the super-deep wells', () => {
    for (const [region, templates] of Object.entries(TEMPLATES)) {
      for (const tpl of templates) {
        if (DEEP.includes(tpl.id)) continue;
        const well = generateWell(tpl, 'hot');
        const bottom = wellTempF(well, REGIONS[region] as RegionSpec, deepestTvd(well) * 1.02);
        expect(hotGelScale(bottom, false), tpl.id).toBe(0);
      }
    }
  });

  it('pushes on the hole as the pumps start, halved by a slow start, and fades', () => {
    const well = generateWell(templateById('ossara-12')!, 'gel');
    useSavedWell(well);
    const tour = createTour(well.id, 'gel');
    const p = { maxGpm: 1600, stringBbl: 400, depthFt: 24000, airF: 80, hotScale: 2, dt: 60 };
    for (let m = 0; m < 120; m++) updateGel(tour, { ...p, gpm: 0, pumpedBbl: 0 });
    expect(tour.heat.offSeconds).toBe(7200);
    const slow = updateGel(tour, { ...p, gpm: 200, pumpedBbl: 0 });
    expect(slow).toBeCloseTo((gelBasePsi(24000, 120) * 2) / 2, 6);
    expect(tour.radio.calls.some((m) => m.key === 'radio.breakEasy')).toBe(true);
    // Brought up hard: the full push, gone after a string volume.
    for (let m = 0; m < 120; m++) updateGel(tour, { ...p, gpm: 0, pumpedBbl: 0 });
    const hard = updateGel(tour, { ...p, gpm: 1400, pumpedBbl: 0 });
    expect(hard).toBeCloseTo(gelBasePsi(24000, 120) * 2, 6);
    expect(updateGel(tour, { ...p, gpm: 1400, pumpedBbl: 400 })).toBe(0);
    expect(tour.heat.gel).toBeNull();
  });

  it('stays quiet on a hole too cool to gel', () => {
    const well = generateWell(templateById('ossara-01')!, 'cool');
    useSavedWell(well);
    const tour = createTour(well.id, 'cool');
    const p = { maxGpm: 1600, stringBbl: 400, depthFt: 15000, airF: 80, hotScale: 0, dt: 60 };
    for (let m = 0; m < 120; m++) updateGel(tour, { ...p, gpm: 0, pumpedBbl: 0 });
    expect(updateGel(tour, { ...p, gpm: 1400, pumpedBbl: 0 })).toBe(0);
    expect(tour.radio.calls.some((m) => m.key === 'radio.breakEasy')).toBe(false);
  });
});

describe('the super-deep templates', () => {
  it('are Ossara wells on the heavy rig, super-deep on every seed, with sour gas at the bottom', () => {
    for (const id of DEEP) {
      const tpl = templateById(id)!;
      expect(TEMPLATES.ossara).toContain(tpl);
      expect(tpl.rig).toBe('heavy');
      expect(tpl.needs.reputation).toBeGreaterThanOrEqual(85);
      expect(tpl.layers.some((l) => l.sour)).toBe(true);
      for (const seed of ['a', 'b', 'c', 'd']) expect(isSuperDeep(generateWell(tpl, seed)), `${id} ${seed}`).toBe(true);
    }
  });

  it('leaves every other well short of super-deep', () => {
    for (const templates of Object.values(TEMPLATES)) {
      for (const tpl of templates) if (!DEEP.includes(tpl.id)) expect(tpl.tdFt, tpl.id).toBeLessThan(wellsTuning.superDeepFt);
    }
  });
});
