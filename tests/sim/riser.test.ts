// The semi-submersible's riser and subsea BOP (docs/rules/GREYBANKS.md,
// section 6; src/sim/riser.ts): shutting in at the seabed, gas past the stack,
// the Divert button, choke line friction on the kill sheet, and the
// emergency disconnect in a storm.

import { afterEach, describe, expect, it } from 'vitest';
import { forgetSavedWells, REGIONS, RIGS, useSavedWell } from '../../src/sim/data';
import { addAtTop, annulusCapacityBbl, influx, mud, takeTop, volumeBbl } from '../../src/sim/column';
import { killRateShare, mudlineFt, riserAnnulusBblPerFt } from '../../src/sim/offshore';
import { makeKillSheet } from '../../src/sim/kill';
import { generateWell, templateById } from '../../src/sim/templates';
import { act, createTour, geometryOf, step, type Inputs, type TourState } from '../../src/sim/tour';
import { settle } from '../../src/game/economy';
import offshore from '../../src/data/tuning/offshore.json';
import wellTuning from '../../src/data/tuning/well.json';

afterEach(() => forgetSavedWells());

const GREY = REGIONS.greyBanks!;
const SHUT: Inputs = { wobKlb: 0, rpm: 0, gpm: 0, mudTargetPpg: 9.0, chokeOpen: 0 };
const DRILL: Inputs = { wobKlb: 30, rpm: 140, gpm: 900, mudTargetPpg: 9.0, chokeOpen: 0 };

function semiTour(seed = 'riser'): TourState {
  const w = generateWell(templateById('greybanks-06')!, seed);
  useSavedWell(w);
  const tour = createTour(w.id, seed);
  calmSea(tour);
  return tour;
}

function mudlineOf(tour: TourState): number {
  const w = generateWell(templateById('greybanks-06')!, tour.seed);
  return mudlineFt(RIGS.semi.offshore!.airGapFt, w.waterDepthFt!);
}

/** Sets the sea's log-height for this block and the ones after it (x = 0 is the month's mean). */
function setSea(tour: TourState, x: number): void {
  const s = tour.sea!.sea;
  s.prevX = x;
  s.x = s.x.map(() => x);
}

function calmSea(tour: TourState): void {
  setSea(tour, -3);
}

/** A storm of `ft` significant wave height in the well's month. */
function storm(tour: TourState, ft: number): void {
  const w = generateWell(templateById('greybanks-06')!, tour.seed);
  setSea(tour, Math.log(ft / GREY.sea!.monthMeanHsFt[w.start.month - 1]!));
}

/** Puts `bbl` of gas in the riser, its middle `ft` below the rig floor (the rest stays mud). */
function gasInRiser(tour: TourState, bbl: number, ft: number): void {
  const col = tour.column;
  const perFt = riserAnnulusBblPerFt(RIGS.semi.pipeOdIn);
  const above = Math.max(0, ft * perFt - bbl / 2);
  const ppg = col.annulus[col.annulus.length - 1]!.ppg;
  takeTop(col, above + bbl);
  // Gas at the riser's own pressure at that depth.
  addAtTop(col, influx('gas', bbl, wellTuning.psiPerFtPerPpg * ppg * ft));
  addAtTop(col, mud(ppg, above));
}

describe('shutting in at the seabed', () => {
  it('cuts the riser off: the annulus above the seabed becomes the choke line', () => {
    const tour = semiTour();
    for (let i = 0; i < 30; i++) step(tour, DRILL, 1);
    const openRoom = annulusCapacityBbl(geometryOf(tour));
    act(tour, 'shutIn');
    expect(tour.riser!.isolated).toBe(true);
    const geo = geometryOf(tour);
    expect(geo.riser!.bottomFt).toBeCloseTo(mudlineOf(tour), 6);
    expect(geo.riser!.bblPerFt).toBeLessThan(0.01);
    // A riser's worth of mud left the column; the choke line's took its place.
    expect(annulusCapacityBbl(geo)).toBeLessThan(openRoom - 200);
    expect(volumeBbl(tour.column.annulus)).toBeCloseTo(annulusCapacityBbl(geo), 3);
    expect(tour.riser!.gas).toBeNull();
  });

  it('puts the riser back full of the pits\u2019 mud when the well opens up', () => {
    const tour = semiTour();
    for (let i = 0; i < 30; i++) step(tour, DRILL, 1);
    act(tour, 'shutIn');
    for (let i = 0; i < 60; i++) step(tour, SHUT, 1);
    expect(act(tour, 'openUp')).toBe(true);
    expect(tour.riser!.isolated).toBe(false);
    const geo = geometryOf(tour);
    expect(geo.riser!.bblPerFt).toBeGreaterThan(0.3);
    expect(volumeBbl(tour.column.annulus)).toBeCloseTo(annulusCapacityBbl(geo), 3);
  });
});

describe('gas past the stack', () => {
  it('rises in the riser and unloads it onto the floor without the diverter', () => {
    const tour = semiTour();
    for (let i = 0; i < 30; i++) step(tour, DRILL, 1);
    gasInRiser(tour, 5, mudlineOf(tour) * 0.8);
    act(tour, 'shutIn');
    expect(tour.riser!.gas).not.toBeNull();
    expect(tour.column.annulus.some((s) => s.fluid === 'gas')).toBe(false);
    expect(tour.radio.calls.some((c) => c.key === 'radio.gasPastStack')).toBe(true);
    for (let i = 0; i < 3600 && tour.riser!.gas; i++) step(tour, SHUT, 1);
    expect(tour.riser!.gas).toBeNull();
    expect(tour.riser!.unloads).toBe(1);
    expect(tour.riser!.dollars).toBeGreaterThan(0);
    expect(tour.radio.calls.some((c) => c.key === 'radio.riserUnload')).toBe(true);
  });

  it('goes over the side with the diverter lined up', () => {
    const tour = semiTour();
    for (let i = 0; i < 30; i++) step(tour, DRILL, 1);
    gasInRiser(tour, 5, mudlineOf(tour) * 0.8);
    act(tour, 'shutIn');
    expect(act(tour, 'divert')).toBe(true);
    expect(act(tour, 'divert')).toBe(false);
    const incidents = tour.crew.incidents.length;
    for (let i = 0; i < 3600 && tour.riser!.gas; i++) step(tour, SHUT, 1);
    expect(tour.riser!.unloads).toBe(1);
    expect(tour.radio.calls.some((c) => c.key === 'radio.riserUnloadDiverted')).toBe(true);
    expect(tour.radio.calls.some((c) => c.key === 'radio.riserUnload')).toBe(false);
    expect(tour.crew.incidents.length).toBe(incidents);
  });

  it('offers Divert only with gas in the riser', () => {
    const tour = semiTour();
    act(tour, 'shutIn');
    expect(act(tour, 'divert')).toBe(false);
  });
});

describe('choke line friction', () => {
  it('slows the kill until the friction matches the casing pressure, never below the floor', () => {
    expect(killRateShare(500, 200)).toBe(1);
    const share = killRateShare(200, 400);
    expect(share).toBeLessThan(1);
    expect(400 * share ** wellTuning.annularFriction.flowExponent).toBeCloseTo(200, 6);
    expect(killRateShare(0, 400)).toBe(offshore.minKillRateShare);
  });

  it('goes on the kill sheet with the casing to hold as the pumps come up', () => {
    const base = {
      atSeconds: 0, depthFt: 12000, sidppPsi: 300, sicpPsi: 450, gainBbl: 10, mudPpg: 10,
      scr: { psi: 400, mudPpg: 10, depthFt: 12000 }, stringBbl: 210, annulusBbl: 600, shoeFt: 4000, shoePpg: 14,
    };
    const land = makeKillSheet(base);
    expect(land.clfPsi).toBeUndefined();
    const semi = makeKillSheet({ ...base, clfPsi: 150, rateShare: 1 });
    expect(semi.clfPsi).toBeCloseTo(150, 6);
    expect(semi.startCasingPsi).toBeCloseTo(300, 6);
    expect(semi.icpPsi).toBe(land.icpPsi);
    const slow = makeKillSheet({ ...base, clfPsi: 600, rateShare: killRateShare(450, 600) });
    expect(slow.scrSpm).toBeLessThan(wellTuning.kill.scrSpm);
    expect(slow.clfPsi!).toBeCloseTo(450, 0);
    expect(slow.icpPsi).toBeLessThan(land.icpPsi);
  });

  it('is measured on a semi shut-in with a kick', () => {
    const tour = semiTour();
    for (let i = 0; i < 30; i++) step(tour, DRILL, 1);
    // A gas kick at the bit, on bottom.
    const bhp = tour.live.bhpPsi;
    tour.column.annulus.unshift(influx('gas', 15, bhp));
    act(tour, 'shutIn');
    for (let i = 0; i < 4 * 3600 && !tour.killSheet; i++) step(tour, SHUT, 1);
    const sheet = tour.killSheet!;
    expect(sheet).not.toBeNull();
    expect(sheet.clfPsi!).toBeGreaterThan(0);
    expect(sheet.startCasingPsi).toBeCloseTo(Math.max(0, sheet.sicpPsi - sheet.clfPsi!), 6);
  });
});

describe('the emergency disconnect', () => {
  it('is called ahead of a storm, comes off, rides it out and latches back up', () => {
    const tour = semiTour();
    for (let i = 0; i < 30; i++) step(tour, DRILL, 1);
    storm(tour, 34);
    step(tour, DRILL, 1);
    expect(tour.riser!.calledAt).not.toBeNull();
    expect(tour.radio.calls.some((c) => c.key === 'radio.disconnectCall')).toBe(true);
    // The sea came up too fast to call in time: no bent riser, the crew gets it off.
    expect(tour.riser!.bent).toBe(false);
    expect(tour.mode).toBe('shutIn');
    expect(tour.riser!.eds?.phase).toBe('unlatching');
    expect(act(tour, 'openUp')).toBe(false);
    for (let i = 0; i < offshore.disconnectHours * 3600 + 5; i++) step(tour, SHUT, 1);
    expect(tour.riser!.eds?.phase).toBe('off');
    expect(tour.riser!.dollars).toBeGreaterThan(0);
    // No pumps with the string hung off.
    step(tour, { ...SHUT, gpm: 600 }, 1);
    expect(tour.live.gpm).toBe(0);
    calmSea(tour);
    step(tour, SHUT, 1);
    expect(tour.riser!.eds?.phase).toBe('relatching');
    for (let i = 0; i < offshore.relatchHours * 3600 + 5; i++) step(tour, SHUT, 1);
    expect(tour.riser!.eds).toBeNull();
    expect(tour.radio.calls.some((c) => c.key === 'radio.relatched')).toBe(true);
    expect(act(tour, 'openUp')).toBe(true);
  });

  it('can be started by the driller once it\u2019s called', () => {
    const tour = semiTour();
    for (let i = 0; i < 30; i++) step(tour, DRILL, 1);
    expect(act(tour, 'disconnect')).toBe(false);
    tour.riser!.calledAt = tour.seconds;
    expect(act(tour, 'disconnect')).toBe(true);
    expect(tour.mode).toBe('shutIn');
    expect(tour.riser!.eds?.phase).toBe('unlatching');
  });

  it('bends the riser when the call is ignored, and costs reputation', () => {
    const tour = semiTour();
    for (let i = 0; i < 30; i++) step(tour, DRILL, 1);
    tour.riser!.calledAt = tour.seconds - 2 * 3600;
    storm(tour, 34);
    step(tour, DRILL, 1);
    expect(tour.riser!.bent).toBe(true);
    expect(tour.riser!.dollars).toBeGreaterThanOrEqual(offshore.riserDamageShare * RIGS.semi.price);
    expect(tour.riser!.eds?.phase).toBe('off');
    expect(tour.mode).toBe('shutIn');
    const s = settle(tour);
    expect(s.reputation.reasons.some((r) => r.id === 'riserDamage')).toBe(true);
    expect(s.costs.other).toBeGreaterThanOrEqual(offshore.riserDamageShare * RIGS.semi.price);
  });
});

describe('other rigs', () => {
  it('have no riser', () => {
    const w = generateWell(templateById('greybanks-01')!, 'jackup');
    useSavedWell(w);
    expect(createTour(w.id, 'jackup').riser).toBeNull();
  });
});
