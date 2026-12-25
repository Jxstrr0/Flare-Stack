// Hard rock (docs/rules/COLDSPRING.md, section 4): a layer's `hard` factor
// slows the bit and wears it faster, a tricone less so than a PDC.

import { describe, expect, it } from 'vitest';
import tuning from '../../src/data/tuning/drilling.json';
import { BIT_TYPES, ROCKS } from '../../src/sim/data';
import { bitWearPct, ropFtPerHr } from '../../src/sim/drilling';

const drill = { rock: 'dolomite', wobKlb: 40, rpm: 140, bitLifePct: 100, overbalancePsi: 200, holePct: 100 } as const;
const wear = { rock: 'dolomite', wobKlb: 40, rpm: 140, feet: 100 } as const;

describe('hard rock', () => {
  it('drills hard times slower, with any bit', () => {
    for (const bit of BIT_TYPES) {
      const soft = ropFtPerHr({ ...drill, bit });
      expect(ropFtPerHr({ ...drill, bit, hard: 1.5 })).toBeCloseTo(soft / 1.5, 9);
      expect(ropFtPerHr({ ...drill, bit, hard: 1 })).toBeCloseTo(soft, 9);
    }
  });

  it('wears a PDC hard times as fast', () => {
    const soft = bitWearPct({ ...wear, bit: 'pdc' });
    expect(bitWearPct({ ...wear, bit: 'pdc', hard: 1.5 })).toBeCloseTo(soft * 1.5, 9);
  });

  it('wears a tricone by only its share of the extra', () => {
    const soft = bitWearPct({ ...wear, bit: 'tricone' });
    const share = tuning.bit.hardTriconeWearShare;
    expect(bitWearPct({ ...wear, bit: 'tricone', hard: 1.5 })).toBeCloseTo(soft * (1 + 0.5 * share), 9);
    // Never less wear than in ordinary rock.
    expect(bitWearPct({ ...wear, bit: 'tricone', hard: 1.5 })).toBeGreaterThan(soft);
  });
});

describe('the hybrid bit', () => {
  it('lasts about twice as long as a PDC, and longer still in hard rock', () => {
    const pdc = bitWearPct({ ...wear, bit: 'pdc' });
    const hybrid = bitWearPct({ ...wear, bit: 'hybrid' });
    expect(hybrid).toBeCloseTo(pdc * tuning.bit.hybridWearShare, 9);
    expect(bitWearPct({ ...wear, bit: 'hybrid', hard: 1.5 }) / bitWearPct({ ...wear, bit: 'pdc', hard: 1.5 })).toBeLessThan(hybrid / pdc);
  });

  it('never bounces run light and fast in dolomite, where a PDC chips', () => {
    const light = { ...wear, wobKlb: 10, rpm: 180 };
    expect(bitWearPct({ ...light, bit: 'pdc' })).toBeGreaterThan(bitWearPct({ ...wear, bit: 'pdc' }));
    expect(bitWearPct({ ...light, bit: 'hybrid' })).toBeCloseTo(bitWearPct({ ...wear, bit: 'hybrid' }), 9);
  });

  it('gives up a little speed in soft rock and gains it in hard, always ahead of a tricone', () => {
    const rop = (rock: keyof typeof ROCKS, bit: (typeof BIT_TYPES)[number]): number => ropFtPerHr({ ...drill, rock, bit });
    expect(rop('shale', 'hybrid')).toBeLessThan(rop('shale', 'pdc'));
    expect(rop('dolomite', 'hybrid')).toBeGreaterThan(rop('dolomite', 'pdc'));
    for (const rock of Object.keys(ROCKS) as (keyof typeof ROCKS)[]) expect(rop(rock, 'hybrid'), rock).toBeGreaterThan(rop(rock, 'tricone'));
  });
});
