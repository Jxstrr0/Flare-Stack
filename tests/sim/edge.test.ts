// The sweet spot for weight and rotary (Kelbo, 21 Dec 2026): each rock has its
// own best weight and rpm, riding it is the fastest way to drill, and past it
// the bit chatters: slower, and hard on the bit.

import { describe, expect, it } from 'vitest';
import guide from '../../src/data/tuning/guide.json';
import { ROCKS, RIGS, WELLS, type RockType } from '../../src/sim/data';
import { bitEdge, chattering, ropFtPerHr } from '../../src/sim/drilling';
import { createTour, edgeNow, step, type Inputs } from '../../src/sim/tour';

const rocks = Object.keys(ROCKS) as RockType[];
const rig = RIGS.double;
const [, topWob] = rig.wobKlb;
const [, topRpm] = rig.rpm;

function rate(rock: RockType, wobKlb: number, rpm: number): number {
  return bitEdge(rock, wobKlb, rpm, rig).rate * ropFtPerHr({ rock, bit: 'pdc', wobKlb, rpm, bitLifePct: 100, overbalancePsi: 100, holePct: 100 });
}

describe('the sweet spot', () => {
  it('leaves the first tour\u2019s cards clear of the chatter: their weight and rotary run smooth in every rock there', () => {
    const well = WELLS.first!;
    for (const l of well.layers) expect(chattering(bitEdge(l.rock, guide.brakeWobKlb, guide.rpm, RIGS[well.rig])), l.rock).toBe(false);
  });

  it('is the fastest place to drill in every rock, wherever else the faders sit', () => {
    for (const rock of rocks) {
      const best = rate(rock, ROCKS[rock].edgeWob * topWob, ROCKS[rock].edgeRpm * topRpm);
      for (let w = 0.1; w <= 1; w += 0.05) {
        for (let r = 0.1; r <= 1; r += 0.05) expect(rate(rock, w * topWob, r * topRpm), `${rock} ${w} ${r}`).toBeLessThanOrEqual(best + 1e-6);
      }
      expect(bitEdge(rock, ROCKS[rock].edgeWob * topWob, ROCKS[rock].edgeRpm * topRpm, rig)).toMatchObject({ over: 0, wear: 1 });
      expect(bitEdge(rock, ROCKS[rock].edgeWob * topWob, ROCKS[rock].edgeRpm * topRpm, rig).share).toBeCloseTo(1, 9);
    }
  });

  it('has to be found again: no one setting is near the best in every rock', () => {
    for (let w = 0.5; w <= 1; w += 0.05) {
      for (let r = 0.5; r <= 1; r += 0.05) {
        const worst = Math.min(...rocks.map((rock) => bitEdge(rock, w * topWob, r * topRpm, rig).share));
        expect(worst, `${w} ${r}`).toBeLessThan(0.85);
      }
    }
  });

  it('chatters with both faders at the top in every rock, slower and harder on the bit', () => {
    for (const rock of rocks) {
      const full = bitEdge(rock, topWob, topRpm, rig);
      expect(chattering(full), rock).toBe(true);
      expect(full.share, rock).toBeLessThan(0.8);
      expect(full.wear, rock).toBeGreaterThan(1.3);
    }
  });

  it('shows on the tour while the bit drills, and wears the bit past the edge', () => {
    const drill = (inputs: Inputs) => {
      const tour = createTour('practice', 'edge');
      for (let i = 0; i < 120; i++) step(tour, inputs, 1);
      return tour;
    };
    const base: Inputs = { wobKlb: 35, rpm: 170, gpm: 850, mudTargetPpg: 10.2, chokeOpen: 0 };
    const smooth = drill(base);
    const rough = drill({ ...base, wobKlb: RIGS.double.wobKlb[1], rpm: RIGS.double.rpm[1] });
    expect(chattering(edgeNow(smooth))).toBe(false);
    expect(chattering(edgeNow(rough))).toBe(true);
    const wear = (t: typeof smooth) => (100 - t.bit.lifePct) / t.bit.ftDrilled;
    expect(wear(rough)).toBeGreaterThan(1.3 * wear(smooth));
    // Off bottom there is no spot to find.
    expect(edgeNow(drill({ ...base, wobKlb: 0 }))).toBeNull();
  });
});
