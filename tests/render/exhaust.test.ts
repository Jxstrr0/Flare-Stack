// Exhaust, steam and heat shimmer round the lease (src/render/exhaust.ts).

import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import lease from '../../src/data/tuning/lease.json';
import { createExhaust, engineLoad, shimmerAmount, steamAmount, type ExhaustInput } from '../../src/render/exhaust';

const E = lease.exhaust;

describe('steam in the cold', () => {
  it('shows only below steamF and is full by fullF', () => {
    expect(steamAmount(E.steamF + 5)).toBe(0);
    expect(steamAmount(E.steamF)).toBe(0);
    expect(steamAmount((E.steamF + E.fullF) / 2)).toBeCloseTo(0.5);
    expect(steamAmount(E.fullF - 30)).toBe(1);
  });
});

describe('heat shimmer', () => {
  it('shows only on a hot day, not at night', () => {
    expect(shimmerAmount(E.shimmerF - 1, 0)).toBe(0);
    expect(shimmerAmount(E.shimmerFullF, 0)).toBe(1);
    expect(shimmerAmount(E.shimmerFullF, 1)).toBe(0);
  });
});

describe('diesel load', () => {
  it('idles low and works hardest hoisting or at full pump rate', () => {
    expect(engineLoad(0, false)).toBeCloseTo(0.3);
    expect(engineLoad(E.fullGpm, false)).toBe(1);
    expect(engineLoad(0, true)).toBe(1);
  });
});

describe('the exhaust', () => {
  const input = (over: Partial<ExhaustInput>): ExhaustInput => ({
    airTempF: 50,
    gpm: 0,
    hoisting: false,
    flowOutBblMin: 0,
    dark: 0,
    wind: { x: 1, z: 0 },
    lit: new THREE.Color(1, 1, 1),
    sky: new THREE.Color(0.5, 0.6, 0.8),
    time: 0,
    ...over,
  });

  it('gives rig v2 its gen sets, boiler and shacks, and the first rig only the floor steam', () => {
    const kit = createExhaust(4.2, 3, true);
    const first = createExhaust(4.2, 3, false);
    // diesel, steam, mud steam and the mirage on rig v2; mud steam and the mirage on the first rig.
    expect(kit.group.children.length).toBe(4);
    expect(first.group.children.length).toBe(2);
    kit.dispose();
    first.dispose();
  });

  it('turns the diesel haze to steam in the cold, and steams the returns', () => {
    const fx = createExhaust(4.2, 2, true);
    fx.update(input({ gpm: E.fullGpm, flowOutBblMin: E.fullBblMin }));
    const mild = fx.state;
    expect(mild.diesel).toBeCloseTo(1);
    expect(mild.steam).toBe(0);
    expect(mild.mudSteam).toBe(0);
    fx.update(input({ airTempF: -20, gpm: E.fullGpm, flowOutBblMin: E.fullBblMin }));
    const cold = fx.state;
    expect(cold.steam).toBe(1);
    expect(cold.mudSteam).toBe(1);
    expect(cold.diesel).toBeLessThan(mild.diesel);
    // Pumps off: no warm returns to steam.
    fx.update(input({ airTempF: -20 }));
    expect(fx.state.mudSteam).toBe(0);
    fx.dispose();
  });
});
