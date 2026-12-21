// Helium wells (docs/rules/ESKER.md, section 7): the gas is helium and
// nitrogen, so the gas detector can't see a kick and nothing burns. The pits
// are the only warning; a blowout vents without a fire and the rig repairs
// cost less.

import { afterEach, describe, expect, it } from 'vitest';
import economy from '../../src/data/tuning/economy.json';
import { settle } from '../../src/game/economy';
import { blowoutLook, blowoutTimes } from '../../src/render/blowout';
import { RIGS, forgetSavedWells, useSavedWell, type WellSpec } from '../../src/sim/data';
import { TEMPLATES, generateWell, templateById } from '../../src/sim/templates';
import { burnsGas, createTour, step, type Inputs } from '../../src/sim/tour';
import { checkWell } from '../../src/sim/wellcheck';

afterEach(() => forgetSavedWells());

const HELIUM = ['esker-09', 'esker-10', 'esker-11'];

/** A helium well and its twin with ordinary gas, started just above the gas zone with light mud. */
function pair(seed: string): [WellSpec, WellSpec] {
  const base = generateWell(templateById('esker-09')!, seed);
  const zone = base.layers.find((l) => l.fluid === 'gas')!;
  const he = { ...base, id: `${base.id}-he`, startDepthFt: zone.topFt - 20, startMudPpg: zone.porePpg - 0.6 };
  return [he, { ...he, id: `${base.id}-gas`, helium: false }];
}

const DRILL: Inputs = { wobKlb: 25, rpm: 120, gpm: 500, mudTargetPpg: 9, chokeOpen: 0 };

describe('helium wells', () => {
  it('are the three Esker templates, each with a gas zone and nothing sour', () => {
    const helium = (TEMPLATES.esker ?? []).filter((t) => t.helium).map((t) => t.id);
    expect(helium).toEqual(HELIUM);
    for (const id of HELIUM) {
      const w = generateWell(templateById(id)!, 'he');
      expect(w.helium).toBe(true);
      expect(w.layers.some((l) => l.fluid === 'gas')).toBe(true);
      expect(w.layers.some((l) => l.sour !== undefined)).toBe(false);
    }
  });

  it('fail the well checker with no gas layer, or with a sour one', () => {
    const w = generateWell(templateById('esker-10')!, 'he');
    const dry = { ...w, layers: w.layers.map((l) => (l.fluid === 'gas' ? { ...l, fluid: 'water' as const } : l)) };
    expect(checkWell(dry).some((p) => p.includes('needs a permeable gas layer'))).toBe(true);
    const sour = { ...w, layers: w.layers.map((l) => (l.fluid === 'gas' ? { ...l, sour: 1 } : l)) };
    expect(checkWell(sour).some((p) => p.includes("can't have a sour layer"))).toBe(true);
  });

  it('brief the driller, and never burn', () => {
    for (const w of pair('brief')) {
      useSavedWell(w);
      const tour = createTour(w.id, 'brief');
      expect(tour.radio.calls.some((c) => c.key === 'radio.heliumBriefing'), w.id).toBe(w.helium === true);
      expect(burnsGas(tour), w.id).toBe(w.helium !== true);
    }
  });

  it('show no kick gas and no creep on the gas detector, where ordinary gas would', () => {
    const [he, gas] = pair('kick').map((w) => {
      useSavedWell(w);
      const tour = createTour(w.id, 'kick');
      let peak = 0;
      for (let s = 0; s < 3 * 3600 && tour.mode !== 'lost'; s++) {
        step(tour, DRILL, 1);
        peak = Math.max(peak, tour.gas.arrivedUnits + tour.gas.creepUnits);
      }
      return { peak, influx: tour.pit.influxBbl };
    }) as [{ peak: number; influx: number }, { peak: number; influx: number }];
    expect(he.influx).toBeGreaterThan(0); // it still kicks: the pits see it
    expect(he.peak).toBe(0);
    expect(gas.peak).toBeGreaterThan(0);
  });

  it('vent without a fire: the crew clears, the card follows as late as a burning well’s', () => {
    const burning = blowoutTimes('openFlow');
    const vent = blowoutTimes('openFlow', undefined, false);
    expect(vent.fireAt).toBeNull();
    expect(vent.sprayAt).toBe(burning.sprayAt);
    expect(vent.cardAt).toBe(burning.cardAt);
    expect(blowoutLook('openFlow', vent.cardAt, undefined, false).fire).toBe(0);
    expect(blowoutLook('openFlow', burning.cardAt).fire).toBe(1);
  });

  it('cost less in rig repairs after a blowout, since nothing burned', () => {
    const [he, gas] = pair('lost');
    const cost = (w: WellSpec): number => {
      useSavedWell(w);
      const tour = createTour(w.id, 'lost');
      tour.mode = 'lost';
      tour.lost = { reason: 'openFlow', atSeconds: 3600 };
      return settle(tour).costs.repairs;
    };
    const price = RIGS[he.rig]!.price;
    expect(cost(he)).toBeCloseTo(price * economy.blowout.ventRepairShare, 6);
    expect(cost(gas)).toBeCloseTo(price * economy.blowout.repairShare, 6);
  });
});
