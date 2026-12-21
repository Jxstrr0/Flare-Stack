import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { drawInView } from '../../src/render/rigkit/inview';

/** 4,000 small triangles scattered all round the origin, as one mesh. */
function scatter(): THREE.Mesh {
  let seed = 7;
  const rand = (): number => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 60;
  const at: number[] = [];
  for (let i = 0; i < 4000; i++) {
    const [x, y, z] = [rand(), rand(), rand()];
    at.push(x, y, z, x + 0.2, y, z, x, y + 0.2, z);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  g.setIndex(Array.from({ length: at.length / 3 }, (_, i) => i));
  return new THREE.Mesh(g, new THREE.MeshBasicMaterial());
}

function look(x: number, y: number, z: number, atX: number, atY: number, atZ: number): THREE.PerspectiveCamera {
  const c = new THREE.PerspectiveCamera(50, 0.7, 0.1, 500);
  c.position.set(x, y, z);
  c.lookAt(atX, atY, atZ);
  c.updateMatrixWorld();
  return c;
}

/** Asks the mesh to get ready for `camera`, as three does just before drawing it. */
const ready = (mesh: THREE.Mesh, camera: THREE.Camera): void =>
  mesh.onBeforeRender(null as never, null as never, camera, mesh.geometry, mesh.material as THREE.Material, null as never);

/** Corners in view that the draw would leave out. */
function missed(mesh: THREE.Mesh, camera: THREE.Camera): number {
  const view = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  const { start, count } = mesh.geometry.drawRange;
  const at = mesh.geometry.getAttribute('position');
  const v = new THREE.Vector3();
  let n = 0;
  for (let i = 0; i < mesh.geometry.index!.count; i++) {
    if (i >= start && i < start + count) continue;
    if (view.containsPoint(v.fromBufferAttribute(at, mesh.geometry.index!.getX(i)))) n++;
  }
  return n;
}

/** Sets a mesh up and lets it be cut, which happens just after it first draws. */
async function cut(mesh: THREE.Mesh, seat: THREE.Camera): Promise<void> {
  drawInView(mesh, seat);
  ready(mesh, seat);
  expect(mesh.geometry.drawRange.count).toBe(Infinity);
  await Promise.resolve();
}

describe('drawing only what is in the window', () => {
  const seat = look(0, 2, 20, 0, 5, 0);

  it('draws far less from the seat, and never leaves out anything in view of any camera', async () => {
    const mesh = scatter();
    const whole = [...mesh.geometry.index!.array].sort((a, b) => a - b);
    await cut(mesh, seat);
    expect([...mesh.geometry.index!.array].sort((a, b) => a - b)).toEqual(whole); // every triangle is still there
    ready(mesh, seat);
    expect(mesh.geometry.drawRange.count).toBeLessThan(whole.length * 0.6);
    for (const camera of [seat, look(30, 30, 30, 0, 0, 0), look(0, 0, 0, 5, 1, 9), look(-20, 1, -20, -40, 0, -10)]) {
      ready(mesh, camera);
      expect(missed(mesh, camera)).toBe(0);
    }
  });

  it('draws nothing of a mesh wholly out of sight', async () => {
    const mesh = scatter();
    await cut(mesh, seat);
    ready(mesh, look(0, 0, 100, 0, 0, 200));
    expect(mesh.geometry.drawRange.count).toBe(0);
  });

  it('cuts again when parts of the mesh are hidden', async () => {
    const mesh = scatter();
    await cut(mesh, seat);
    mesh.geometry.setIndex([...mesh.geometry.index!.array].slice(0, 6000));
    ready(mesh, seat);
    expect(mesh.geometry.drawRange.count).toBe(Infinity);
    await Promise.resolve();
    ready(mesh, seat);
    expect(mesh.geometry.drawRange.count).toBeLessThan(6000);
    expect(missed(mesh, seat)).toBe(0);
  });
});
