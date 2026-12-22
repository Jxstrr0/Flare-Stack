// What the rig floor hides (src/render/gear/hidden.ts).

import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { floorHides } from '../../src/render/gear/hidden';

const box = (x: number, y: number, z: number): THREE.Box3 => new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(x, y, z), new THREE.Vector3(2, 2, 2));

describe('what the rig floor hides', () => {
  it('covers the BOP from up on the floor, not from beside the rig', () => {
    expect(floorHides(new THREE.Vector3(-3.5, 3.4, 5), box(0, -5, 0), 7)).toBe(true);
    expect(floorHides(new THREE.Vector3(3, -2, 4), box(0, -5, 0), 7)).toBe(false);
    expect(floorHides(new THREE.Vector3(30, 3, 0), box(0, -5, 0), 7)).toBe(false);
  });

  it('leaves what shows past the floor edge, and what stands over the floor', () => {
    expect(floorHides(new THREE.Vector3(-6, 3.4, 0), box(-20, -5, 0), 7)).toBe(false);
    expect(floorHides(new THREE.Vector3(0, 3.4, 0), box(2, 1, 0), 7)).toBe(false);
  });
});
