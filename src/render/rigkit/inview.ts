// Draws only the part of the baked rig that is in the window.
//
// The rig pack holds one big mesh for each paint, reaching from the BOP to
// the crown and out to the tanks, so three can never leave one out for being
// off screen: about half the triangles a phone drew were outside the window.
// Cutting the meshes into areas would cost draw calls. Instead each mesh's
// triangles are put in order along one direction (round the cab, up the
// mast, across the lease: whichever suits it best) and cut into slices, and
// just before it draws, only the run of slices in the camera's view is asked
// for (three's drawRange). Nothing looks different and no draw call is added.
//
// It works for any camera (the shaker camera's and photo mode's too): the
// test is each slice's own box against the camera's view.

import * as THREE from 'three';

/** Slices to a mesh, and the fewest triangles worth a slice. */
const SLICES = 64;
const FEWEST = 24;

interface Slices {
  /** The index these were cut from: a new one (parts hidden) means cutting again. */
  index: THREE.BufferAttribute;
  boxes: THREE.Box3[];
  /** Where each slice starts in the index, and the end. */
  starts: number[];
}

/** The run of slices in view, as [start, count] in the index ([0, 0]: none). */
function inView(s: Slices, view: THREE.Frustum): [number, number] {
  let first = 0;
  let last = s.boxes.length - 1;
  while (first <= last && !view.intersectsBox(s.boxes[first]!)) first++;
  while (last > first && !view.intersectsBox(s.boxes[last]!)) last--;
  return first > last ? [0, 0] : [s.starts[first]!, s.starts[last + 1]! - s.starts[first]!];
}

/** Puts a mesh's triangles in order and cuts them, along the direction that leaves out the most seen by `usual`. */
function slice(mesh: THREE.Mesh, eye: THREE.Vector3, usual: THREE.Frustum): Slices {
  const g = mesh.geometry;
  const index = g.index!;
  const at = g.getAttribute('position');
  const n = index.count / 3;
  const corners = new Float32Array(n * 9);
  /** Each triangle's place along the directions tried: round the cab, up and down from it, up, and across. */
  const ways = [0, 1, 2, 3].map(() => new Float32Array(n));
  const v = new THREE.Vector3();
  const mid = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    mid.set(0, 0, 0);
    for (let k = 0; k < 3; k++) {
      v.fromBufferAttribute(at, index.getX(i * 3 + k)).applyMatrix4(mesh.matrixWorld);
      v.toArray(corners, i * 9 + k * 3);
      mid.add(v);
    }
    mid.divideScalar(3).sub(eye);
    ways[0]![i] = Math.atan2(mid.x, -mid.z);
    ways[1]![i] = Math.atan2(mid.y, Math.hypot(mid.x, mid.z));
    ways[2]![i] = mid.y;
    ways[3]![i] = mid.x;
  }
  const per = Math.max(FEWEST, Math.ceil(n / SLICES));
  let best: { order: Uint32Array; cut: Slices } | null = null;
  let fewest = Infinity;
  for (const way of ways) {
    const order = Uint32Array.from({ length: n }, (_, i) => i).sort((a, b) => way[a]! - way[b]!);
    const cut: Slices = { index, boxes: [], starts: [] };
    for (let from = 0; from < n; from += per) {
      const box = new THREE.Box3();
      for (let i = from; i < Math.min(n, from + per); i++) for (let k = 0; k < 9; k += 3) box.expandByPoint(v.fromArray(corners, order[i]! * 9 + k));
      cut.boxes.push(box);
      cut.starts.push(from * 3);
    }
    cut.starts.push(n * 3);
    const [, seen] = inView(cut, usual);
    if (seen < fewest) {
      fewest = seen;
      best = { order, cut };
    }
  }
  const { order, cut } = best!;
  const sorted = new (index.array.constructor as Uint32ArrayConstructor)(index.count);
  order.forEach((from, to) => {
    for (let k = 0; k < 3; k++) sorted[to * 3 + k] = index.getX(from * 3 + k);
  });
  cut.index = new THREE.BufferAttribute(sorted, 1);
  g.setIndex(cut.index);
  return cut;
}

const viewOf = (camera: THREE.Camera, out: THREE.Frustum): THREE.Frustum => out.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));

/**
 * Makes every mesh under `root` draw only what the camera can see. `usual` is
 * the camera most looks are from (the driller's), which picks the best way to
 * cut each one. The meshes must not move, but while `root.userData.drawAll`
 * is set (the rig is in pieces: kitRig.ts takeApart) all of them is drawn.
 */
export function drawInView(root: THREE.Object3D, usual: THREE.Camera): void {
  root.updateMatrixWorld(true);
  usual.updateMatrixWorld(true);
  const usualView = viewOf(usual, new THREE.Frustum());
  const eye = usual.getWorldPosition(new THREE.Vector3());
  const view = new THREE.Frustum();
  // One mesh is cut each frame, after it draws, so the rig coming in never holds a phone up.
  let busy = false;
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry.index || mesh.geometry.index.count === 0) return;
    let cut: Slices | null = null;
    mesh.onBeforeRender = (_renderer, _scene, camera) => {
      const g = mesh.geometry;
      if (root.userData.drawAll) return g.setDrawRange(0, Infinity);
      if (!cut || g.index !== cut.index) {
        // Not cut yet, or parts were hidden or brought back since: draw it all for now.
        g.setDrawRange(0, Infinity);
        if (busy) return;
        busy = true;
        queueMicrotask(() => {
          busy = false;
          if (g.index!.count > 0) cut = slice(mesh, eye, usualView);
        });
        return;
      }
      g.setDrawRange(...inView(cut, viewOf(camera, view)));
    };
  });
}
