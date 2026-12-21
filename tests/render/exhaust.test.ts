// Exhaust, steam and heat shimmer round the lease (src/render/exhaust.ts).

import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import lease from '../../src/data/tuning/lease.json';
import { createExhaust, shimmerAmount, steamAmount, type ExhaustInput } from '../../src/render/exhaust';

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

describe('the exhaust', () => {
  const idle = [0, 1].map(() => ({ load: 0.1, soot: 0, turning: 1 }));
  const busy = [0, 1].map(() => ({ load: 1, soot: 0, turning: 1 }));
  const input = (over: Partial<ExhaustInput>): ExhaustInput => ({
    airTempF: 50,
    engines: idle,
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
    fx.update(input({ engines: busy, flowOutBblMin: E.fullBblMin }));
    const mild = fx.state;
    expect(mild.diesel).toBeCloseTo(1);
    expect(mild.steam).toBe(0);
    expect(mild.mudSteam).toBe(0);
    fx.update(input({ airTempF: -20, engines: busy, flowOutBblMin: E.fullBblMin }));
    const cold = fx.state;
    expect(cold.steam).toBe(1);
    expect(cold.mudSteam).toBe(1);
    expect(cold.diesel).toBeLessThan(mild.diesel);
    // Pumps off: no warm returns to steam.
    fx.update(input({ airTempF: -20 }));
    expect(fx.state.mudSteam).toBe(0);
    fx.dispose();
  });

  it('gives each stack its own engine’s smoke, black while the turbo lags, none from a stopped one', () => {
    const fx = createExhaust(4.2, 2, true);
    const engines = [
      { load: 0.8, soot: 0.9, turning: 1 },
      { load: 0, soot: 0, turning: 0 },
    ];
    fx.update(input({ engines }));
    const mesh = fx.group.children[0] as THREE.Mesh;
    const gives = mesh.geometry.getAttribute('aGives');
    const [first, last] = [0, gives.count - 1];
    expect(gives.getY(first)).toBeCloseTo(0.9);
    expect(gives.getX(last)).toBe(0);
    // A puff keeps what it left the stack with: a moment later the ones in the air are still black.
    fx.update(input({ engines: idle, time: 0.05 }));
    let black = 0;
    for (let i = 0; i < gives.count; i++) if (gives.getY(i) > 0.5) black++;
    expect(black).toBeGreaterThan(gives.count / 4);
    fx.dispose();
  });
});
