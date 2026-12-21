// The loader's round across the lease (src/render/loader.ts).

import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import lease from '../../src/data/tuning/lease.json';
import { ROUND_S, createLoader, loaderAt, rampAt, wayAt } from '../../src/render/loader';
import { createMachineKit } from '../../src/render/machine';

const L = lease.loader;

describe('the loader’s way', () => {
  it('is one unbroken curve along each branch', () => {
    for (const branch of ['drop', 'yard'] as const) {
      for (let s = -3; s < 15; s += 0.05) {
        const [a, b] = [wayAt(branch, s), wayAt(branch, s + 0.05)];
        expect(Math.hypot(b.x - a.x, b.z - a.z)).toBeCloseTo(0.05, 3);
      }
    }
  });
  it('climbs over the flare line and is level either side', () => {
    expect(rampAt(L.crossX)).toBe(L.rampUpM);
    expect(rampAt(L.crossX + 3)).toBe(0);
    expect(rampAt(L.laneX)).toBe(0);
  });
  it('never jumps, never speeds, and always has the pallet somewhere', () => {
    const step = 1 / 30;
    for (let t = 0; t < ROUND_S * 1.1; t += step) {
      const [a, b] = [loaderAt(t), loaderAt(t + step)];
      const [p, q] = [wayAt(a.branch, a.s), wayAt(b.branch, b.s)];
      expect(Math.hypot(p.x - q.x, p.z - q.z)).toBeLessThan(L.driveMps * step * 1.02);
      expect(Math.abs(a.lift - b.lift)).toBeLessThan(0.05);
      // It only changes hands with the forks on the ground.
      if (a.pallet !== b.pallet) expect(b.lift).toBeLessThan(0.01);
    }
  });
});

describe('the loader', () => {
  it('sets the pallet down where it was carrying it, in one draw call by day', () => {
    const kit = createMachineKit(true);
    const loader = createLoader(kit, 7, true);
    let mesh: THREE.SkinnedMesh | null = null;
    loader.group.traverse((o) => {
      if ((o as THREE.SkinnedMesh).isSkinnedMesh) mesh = o as THREE.SkinnedMesh;
    });
    const pallet = mesh!.skeleton.bones[6]!;
    const at = new THREE.Vector3();
    const was = new THREE.Vector3();
    const dt = 1 / 30;
    for (let t = 0; t < ROUND_S; t += dt) {
      was.copy(at);
      loader.update({ dt, time: t, dark: 0, pixels: 500 });
      loader.group.updateMatrixWorld(true);
      at.setFromMatrixPosition(pallet.matrixWorld);
      // The pallet swings wider than the hinge on the bend, but never leaps.
      if (t > 0) expect(at.distanceTo(was)).toBeLessThan(0.2);
    }
    let shown = 0;
    loader.group.traverseVisible((o) => {
      if ((o as THREE.Mesh).isMesh || (o as THREE.Points).isPoints) shown++;
    });
    expect(shown).toBe(1);
    expect(mesh!.geometry.getAttribute('position').count / 3).toBeLessThan(1500);
    loader.dispose();
    kit.dispose();
  });
});
