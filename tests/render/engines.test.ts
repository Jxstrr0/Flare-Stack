// The gen sets sharing the rig's load (src/render/engines.ts).

import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import lease from '../../src/data/tuning/lease.json';
import { createEngines, createPowerPlant, powerKw } from '../../src/render/engines';
import { createMachineKit } from '../../src/render/machine';

const G = lease.engines;
const quiet = { gpm: 0, sppPsi: 0, torqueKftLb: 0, rpm: 0, hookLoadKlb: 200 };
const run = (plant: ReturnType<typeof createPowerPlant>, kw: number, seconds: number, dt = 1 / 30): void => {
  for (let t = 0; t < seconds; t += dt) plant.step(kw, dt);
};

describe('the power the rig draws', () => {
  it('is only lights and heaters while nothing works', () => {
    expect(powerKw(quiet, 0)).toBe(G.houseKw);
    // Lowering takes no power: the brake holds the string.
    expect(powerKw(quiet, -1)).toBe(G.houseKw);
  });
  it('adds up the pumps, the top drive and the drawworks by the horsepower formulas', () => {
    // 1714 gpm x psi is one hydraulic horsepower; 5252 ft-lb x rpm one rotary horsepower.
    expect(powerKw({ ...quiet, gpm: 1000, sppPsi: 1714 }, 0)).toBeCloseTo(G.houseKw + (1000 / G.pumpEff) * 0.7457);
    expect(powerKw({ ...quiet, torqueKftLb: 5.252, rpm: 100 }, 0)).toBeCloseTo(G.houseKw + (100 / G.driveEff) * 0.7457);
    // 200,000 lb up at 165 ft a minute is 1,000 horsepower.
    expect(powerKw(quiet, 165 / 196.85)).toBeCloseTo(G.houseKw + (1000 / G.hoistEff) * 0.7457);
  });
});

describe('the gen sets', () => {
  it('smoke black when the load jumps, and clear once the turbo catches up', () => {
    const plant = createPowerPlant(2);
    run(plant, 300, 5);
    expect(plant.sets[0]!.soot).toBe(0);
    run(plant, 1800, 1);
    expect(plant.sets[0]!.soot).toBeGreaterThan(0.4);
    run(plant, 1800, 10);
    expect(plant.sets[0]!.soot).toBe(0);
    // Easing off makes no smoke.
    run(plant, 300, 1);
    expect(plant.sets[0]!.soot).toBe(0);
  });
  it('start another when the ones running are nearly full, and stop it only after a while', () => {
    const plant = createPowerPlant(4);
    run(plant, 600, 1);
    expect(plant.running).toBe(G.minRunning);
    run(plant, G.eachKw * 2, G.startAfterS + 0.2);
    expect(plant.running).toBe(3);
    // A connection's quiet minute doesn't shut it down.
    run(plant, 600, G.stopAfterS / 2);
    expect(plant.running).toBe(3);
    run(plant, 600, G.stopAfterS);
    expect(plant.running).toBe(2);
    run(plant, 600, G.spoolS * 5);
    expect(plant.sets[2]!.turning).toBe(0);
    expect(plant.sets[2]!.load).toBe(0);
  });
  it('move smoothly at any frame rate, and stand still in a pause', () => {
    const smooth = createPowerPlant(2);
    const slow = createPowerPlant(2);
    for (const p of [smooth, slow]) p.step(300, 0);
    run(smooth, 1800, 2, 1 / 60);
    run(slow, 1800, 2, 1 / 20);
    expect(slow.sets[0]!.load).toBeCloseTo(smooth.sets[0]!.load, 1);
    expect(slow.sets[0]!.boost).toBeCloseTo(smooth.sets[0]!.boost, 1);
    const load = slow.sets[0]!.load;
    slow.step(5000, 0);
    expect(slow.sets[0]!.load).toBe(load);
  });
});

describe('the engines’ parts', () => {
  it('stay four draw calls and light on Lite', () => {
    const kit = createMachineKit(true);
    const engines = createEngines(kit, 9, 4, true);
    engines.update({ kw: 1500, lit: new THREE.Color(1, 1, 1), floods: new THREE.Color(0, 0, 0), time: 1, dt: 1 / 30, still: false });
    const meshes = engines.group.children as THREE.InstancedMesh[];
    expect(meshes.length).toBe(4);
    const triangles = meshes.reduce((sum, m) => sum + ((m.geometry.index ?? m.geometry.getAttribute('position')).count / 3) * m.count, 0);
    expect(triangles).toBeLessThan(3200);
    engines.dispose();
    kit.dispose();
  });
});
