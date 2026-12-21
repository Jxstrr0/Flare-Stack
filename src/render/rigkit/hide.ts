// Hides parts of the baked rig that the game now builds itself, moving
// (machine.ts), until the next bake leaves them out (tools/blender/rigkit/).

import * as THREE from 'three';

/**
 * Leaves out the baked triangles `gone` says yes to, by their paint (one of `paints`,
 * from kit-materials.json) and their middle in the rig's frame. It writes a new
 * index over the same corners, so it costs next to nothing and runs once.
 * Returns how many went.
 */
export function hideBaked(root: THREE.Object3D, paints: readonly string[], gone: (paint: string, x: number, y: number, z: number) => boolean): number {
  let hidden = 0;
  const v = new THREE.Vector3();
  const mid = new THREE.Vector3();
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry.index || Array.isArray(mesh.material)) return;
    const paint = mesh.material.name;
    if (!paints.includes(paint)) return;
    const index = mesh.geometry.index;
    const at = mesh.geometry.getAttribute('position');
    const kept: number[] = [];
    for (let i = 0; i < index.count; i += 3) {
      mid.set(0, 0, 0);
      for (let k = 0; k < 3; k++) mid.add(v.fromBufferAttribute(at, index.getX(i + k)));
      mid.multiplyScalar(1 / 3).applyMatrix4(mesh.matrixWorld);
      if (!gone(paint, mid.x, mid.y, mid.z)) kept.push(index.getX(i), index.getX(i + 1), index.getX(i + 2));
    }
    if (kept.length === index.count) return;
    hidden += (index.count - kept.length) / 3;
    mesh.geometry.setIndex(new THREE.BufferAttribute(new (index.array.constructor as Uint32ArrayConstructor)(kept), 1));
  });
  return hidden;
}
