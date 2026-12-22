// What the rig floor hides from a camera standing over it, so the machines
// down on the lease aren't drawn for nothing.

import * as THREE from 'three';

const corner = new THREE.Vector3();

/**
 * True when the rig floor (a solid square at y 0, `half` metres each way from
 * the well) covers the whole of `box` as seen from `eye`: the line to every
 * corner goes through the floor.
 */
export function floorHides(eye: THREE.Vector3, box: THREE.Box3, half: number): boolean {
  if (eye.y <= 0 || box.max.y >= 0) return false;
  for (let k = 0; k < 8; k++) {
    corner.set(k & 1 ? box.max.x : box.min.x, k & 2 ? box.max.y : box.min.y, k & 4 ? box.max.z : box.min.z);
    corner.lerp(eye, corner.y / (corner.y - eye.y));
    if (Math.abs(corner.x) > half || Math.abs(corner.z) > half) return false;
  }
  return true;
}
