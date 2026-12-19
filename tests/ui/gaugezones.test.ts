// The gauges' amber and red zones (src/ui/view.ts gaugeZones): the same
// lines the lamps light at, so the bar shows how close trouble is.

import { describe, expect, it } from 'vitest';
import { createTour } from '../../src/sim/tour';
import { gaugeZones } from '../../src/ui/view';
import alarms from '../../src/data/tuning/alarms.json';

describe('gauge zones', () => {
  it('match the lamps: pit gain, drag up; hole and bit down', () => {
    const tour = createTour('practice', 'zones');
    const z = gaugeZones(tour, null, null, null);
    expect(z.pit?.warn).toEqual([[alarms.kick.warnGainBbl, alarms.kick.dangerGainBbl]]);
    expect(z.pit?.danger[0]?.[0]).toBe(alarms.kick.dangerGainBbl);
    expect(z.drag?.warn).toEqual([[alarms.drag.warnPct, alarms.drag.dangerPct]]);
    expect(z.hole?.warn).toEqual([[alarms.hole.dangerPct, alarms.hole.warnPct]]);
    expect(z.hole?.danger[0]?.[1]).toBe(alarms.hole.dangerPct);
    expect(z.bit?.danger[0]?.[1]).toBe(alarms.bit.dangerPct);
  });

  it('puts the gas zones over the background, which moves', () => {
    const tour = createTour('practice', 'zones');
    tour.gas.backgroundUnits = 40;
    expect(gaugeZones(tour, null, null, null).gas?.warn).toEqual([[40 + alarms.gas.warnOverBackground, 40 + alarms.gas.dangerOverBackground]]);
  });

  it('marks ECD red outside the forecast window and amber just inside its edges; none without a window', () => {
    const tour = createTour('practice', 'zones');
    const z = gaugeZones(tour, 10, 13, null);
    const thin = alarms.ecdGauge.thinMarginPpg;
    expect(z.ecd?.warn).toEqual([[10, 10 + thin], [13 - thin, 13]]);
    expect(z.ecd?.danger[0]?.[1]).toBe(10);
    expect(z.ecd?.danger[1]?.[0]).toBe(13);
    expect(gaugeZones(tour, null, null, null).ecd).toBeUndefined();
    // Only the top edge known: red above it, amber just under it.
    expect(gaugeZones(tour, null, 13, null).ecd).toEqual({ warn: [[13 - thin, 13]], danger: [[13, 1e9]] });
    // A window narrower than two margins: the amber halves meet in the middle.
    expect(gaugeZones(tour, 10, 10.2, null).ecd?.warn[0]).toEqual([10, 10.1]);
  });

  it('gives pressure and rate gauges no zones (their lamps are elsewhere)', () => {
    const z = gaugeZones(createTour('practice', 'zones'), null, null, null);
    expect(z.spp).toBeUndefined();
    expect(z.rate).toBeUndefined();
    expect(z.mud).toBeUndefined();
  });
});
