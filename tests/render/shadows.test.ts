// Soft shadows under what moves (src/render/shadows.ts).

import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createShadows } from '../../src/render/shadows';
import tuning from '../../src/data/tuning/render.json';

const S = tuning.shadows;

/** Where patch i lies. */
function middle(mesh: THREE.Mesh, i: number): THREE.Vector3 {
  const m = new THREE.Matrix4();
  (mesh as THREE.InstancedMesh).getMatrixAt(i, m);
  return new THREE.Vector3().setFromMatrixPosition(m);
}

describe('shadows under what moves', () => {
  it('gives a hand a patch at their feet, and in sun one away from the bake sun', () => {
    const s = createShadows(5);
    s.begin(1);
    s.stand(1, 0, 2, S.handRadius, S.handHighM);
    s.end();
    expect(s.count).toBe(2);
    expect(middle(s.mesh, 0).distanceTo(new THREE.Vector3(1, S.overM, 2))).toBeCloseTo(0);
    const long = middle(s.mesh, 1).sub(new THREE.Vector3(1, S.overM, 2));
    expect(long.x * S.sunFrom[0]! + long.z * S.sunFrom[2]!).toBeLessThan(0);
    s.dispose();
  });

  it('drops the long one at night, and starts each frame afresh', () => {
    const s = createShadows(5);
    for (let frame = 0; frame < 3; frame++) {
      s.begin(0);
      s.stand(0, 0, 0, S.handRadius, S.handHighM);
      s.end();
      expect(s.count).toBe(1);
    }
    s.dispose();
  });

  it('never runs past its room', () => {
    const s = createShadows(5);
    s.begin(1);
    for (let i = 0; i < S.most * 2; i++) s.add(i, 0, 0, 0.1, 0.1, 0.1, 0, 1);
    s.end();
    expect(s.count).toBe(S.most);
    s.dispose();
  });
});
