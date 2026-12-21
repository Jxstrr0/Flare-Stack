import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import tuning from '../../src/data/tuning/render.json';
import { TWIN_PAINTS, bakedTwins, createHoist, type HoistFrame } from '../../src/render/hoist';
import { createMachineKit } from '../../src/render/machine';
import { hideBaked } from '../../src/render/rigkit/hide';

const R = tuning.rig;
const size = { mastHeight: R.mastHeight, halfAt: () => 2, topM: 10.3 };
const frame: HoistFrame = { quillM: 6, blockMps: 0, rpm: 0, strain: 0, stalled: false, load: 0, onSlips: true, elevator: 1, gripping: false, pipeTopM: R.stickUp };

describe('the hoist', () => {
  it('is one mesh, lighter on Lite', () => {
    const tris = (small: boolean): number => {
      const { group } = createHoist(createMachineKit(small), size, small);
      const meshes: THREE.Mesh[] = [];
      group.traverse((o) => (o as THREE.Mesh).isMesh && meshes.push(o as THREE.Mesh));
      expect(meshes).toHaveLength(1);
      return meshes[0]!.geometry.getAttribute('position').count / 3;
    };
    expect(tris(true)).toBeLessThan(tris(false) * 0.6);
    expect(tris(false)).toBeLessThan(13_000);
  });

  it('hangs the elevators under the quill, and tilts them to the V-door when asked', () => {
    const hoist = createHoist(createMachineKit(true), size, true);
    const at = new THREE.Vector3();
    hoist.update(frame, 0, true);
    hoist.group.updateMatrixWorld(true);
    hoist.elevatorAt(at);
    expect(at.x).toBeCloseTo(0, 3);
    expect(at.z).toBeCloseTo(0, 3);
    expect(at.y).toBeCloseTo(6 - 1, 3);
    hoist.setLinks(1, 0);
    hoist.update(frame, 0, true);
    hoist.group.updateMatrixWorld(true);
    expect(hoist.elevatorAt(at).z).toBeLessThan(-1);
    // Drilling, they lean back toward the doghouse, clear of the pipe.
    hoist.setLinks(null);
    hoist.update({ ...frame, elevator: 0 }, 0, true);
    hoist.group.updateMatrixWorld(true);
    expect(hoist.elevatorAt(at).z).toBeGreaterThan(0.3);
  });
});

describe('hiding baked parts', () => {
  it('takes out the baked drum and keeps its skid and everything else', () => {
    const paint = (name: string) => new THREE.MeshBasicMaterial({ name });
    const root = new THREE.Group();
    const part = (name: string, x: number, y: number, z: number): THREE.Mesh => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), paint(name));
      m.position.set(x, y, z);
      root.add(m);
      return m;
    };
    const drum = part('blue', 3.95, 1, 1);
    const skid = part('steelDark', 3.95, 0.09, 1);
    const rail = part('rail', 3.95, 1, 1);
    const gone = hideBaked(root, TWIN_PAINTS, bakedTwins(R.mastHeight));
    expect(gone).toBe(12);
    expect(drum.geometry.index!.count).toBe(0);
    expect(skid.geometry.index!.count).toBe(36);
    expect(rail.geometry.index!.count).toBe(36);
  });
});
