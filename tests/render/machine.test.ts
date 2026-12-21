import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import kitMaterials from '../../src/data/rig/kit-materials.json';
import render from '../../src/data/tuning/render.json';
import { SURFACES, box, createMachineKit, merge, place, plate, rod, tube, turned, wearPicture } from '../../src/render/machine';

/** The volume inside a closed shape whose faces all point outward (negative if they point in). */
function volume(g: THREE.BufferGeometry): number {
  const at = g.getAttribute('position');
  const v = [0, 1, 2].map(() => new THREE.Vector3());
  let sum = 0;
  for (let i = 0; i < at.count; i += 3) {
    v.forEach((p, k) => p.fromBufferAttribute(at, i + k));
    sum += v[0]!.dot(v[1]!.clone().cross(v[2]!)) / 6;
  }
  return sum;
}

describe('the machines’ shapes', () => {
  it('cuts a box’s edges off, closed and facing out, with only the cuts worn', () => {
    const g = box(1, 0.5, 0.4, 0.02);
    expect(g.getAttribute('position').count).toBe(44 * 3);
    expect(volume(g)).toBeGreaterThan(0.2 * 0.98);
    expect(volume(g)).toBeLessThan(0.2);
    const worn = Array.from(g.getAttribute('aWorn').array);
    expect(worn.filter((w) => w === 0)).toHaveLength(12 * 3);
    expect(worn.filter((w) => w === 1)).toHaveLength(32 * 3);
  });

  it('merges parts of every kind into one shape', () => {
    const parts = [
      place(box(1, 1, 1), 'yellow', { at: [0, 5, 0], worn: 0.2 }),
      place(box(1, 1, 1, 0), 'blue'),
      place(rod(0.1, 1), 'bright', { turn: [Math.PI / 2, 0, 0] }),
      place(turned([[0.2, 0], [0.2, 0.1], [0.1, 0.1]]), 'steel'),
      place(tube([[0, 0, 0], [0, 1, 0], [1, 1, 0]], 0.05), 'rubber'),
      place(plate([[0, 0], [1, 0], [0, 1]], 0.02, [{ x: 0.2, y: 0.2, r: 0.05 }]), 'orange', { shade: 0.5 }),
    ];
    const g = merge(parts);
    const n = g.getAttribute('position').count;
    for (const name of ['normal', 'uv', 'aLook']) expect(g.getAttribute(name).count).toBe(n);
    expect(new Set(Array.from({ length: n }, (_, i) => g.getAttribute('aLook').getX(i))).size).toBe(6);
    g.computeBoundingBox();
    expect(g.boundingBox!.max.y).toBeCloseTo(5.5);
  });
});

describe('the machines’ material', () => {
  it('takes its colours from the baked rig, so the rig looks like one rig', () => {
    const kit = createMachineKit(true);
    for (const s of SURFACES) {
      const spec = render.machine.surfaces[s] as { baked?: string; colour?: string };
      expect(!!spec.baked).not.toBe(!!spec.colour);
      if (!spec.baked) continue;
      const baked = (kitMaterials.materials as Record<string, { colour: string }>)[spec.baked];
      expect(baked, s).toBeDefined();
      expect(`#${kit.colours[s].getHexString()}`).toBe(baked!.colour);
    }
    kit.dispose();
  });

  it('draws the same wear picture every time, with something in every channel', () => {
    const a = wearPicture(64);
    expect(a).toEqual(wearPicture(64));
    for (let c = 0; c < 4; c++) {
      const channel = a.filter((_, i) => i % 4 === c);
      expect(Math.max(...channel) - Math.min(...channel)).toBeGreaterThan(90);
    }
  });
});
