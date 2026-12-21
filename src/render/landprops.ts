// What people have built on the land round the lease (src/render/landscape.ts):
// other rigs, a farmyard, a grain elevator, pumpjacks. All far enough off that
// a few painted boxes will do. Each is one shape standing on y 0, its colours
// in its corners, so a region's whole lot joins into a single draw call.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import tuning from '../data/tuning/landscape.json';

const P = tuning.colours.props;
type Paint = Exclude<keyof typeof P, 'about'>;

/** Gives a shape one colour all over and drops what the joined mesh doesn't use. */
function painted(g: THREE.BufferGeometry, paint: Paint): THREE.BufferGeometry {
  const flat = g.index ? g.toNonIndexed() : g;
  flat.deleteAttribute('uv');
  const c = new THREE.Color(P[paint]);
  const n = flat.getAttribute('position').count;
  flat.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).map((_, i) => [c.r, c.g, c.b][i % 3]!), 3));
  return flat;
}

const box = (w: number, h: number, d: number, x: number, y: number, z: number, paint: Paint): THREE.BufferGeometry =>
  painted(new THREE.BoxGeometry(w, h, d).translate(x, y + h / 2, z), paint);

/** A bar from a to b. */
function bar(a: THREE.Vector3, b: THREE.Vector3, w: number, paint: Paint): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, a.distanceTo(b), w);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()));
  const mid = a.clone().add(b).multiplyScalar(0.5);
  return painted(g.translate(mid.x, mid.y, mid.z), paint);
}

/** A gable roof over a w by d building, its ridge along z. */
function roof(w: number, rise: number, d: number, x: number, y: number, z: number, paint: Paint): THREE.BufferGeometry {
  const s = new THREE.Shape([new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0), new THREE.Vector2(0, rise)]);
  return painted(new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }).translate(x, y, z - d / 2), paint);
}

/** Joins parts into one shape. */
export function join(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const merged = mergeGeometries(parts);
  for (const p of parts) p.dispose();
  return merged;
}

/** A drilling rig: a thin tapered mast on its substructure. */
export function farRig(tallM: number): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const base = 7;
  const corner = (y: number, k: number): THREE.Vector3 => {
    const half = 4.2 - (3.3 * (y - base)) / (tallM - base);
    return new THREE.Vector3(k & 1 ? half : -half, y, k & 2 ? half : -half);
  };
  for (const k of [0, 1, 2, 3]) parts.push(bar(corner(base, k), corner(tallM, k), 0.55, 'steel'));
  const bays = 6;
  for (let i = 0; i < bays; i++) {
    const y0 = base + ((tallM - base) * i) / bays;
    const y1 = base + ((tallM - base) * (i + 1)) / bays;
    for (const [a, b] of [[0, 1], [1, 3], [3, 2], [2, 0]] as const) parts.push(bar(corner(y0, i % 2 ? a : b), corner(y1, i % 2 ? b : a), 0.3, 'steel'));
  }
  parts.push(box(12, base, 12, 0, 0, 0, 'steel'), box(12, 3, 4, 16, 0, 3, 'steel'), box(4, 3, 12, -15, 0, -2, 'steel'));
  return join(parts);
}

/** A farmyard: the house, a red barn, a machine shed and a row of steel bins. */
export function farm(): THREE.BufferGeometry {
  const parts = [
    box(9, 5, 11, 0, 0, 0, 'house'), roof(10, 3.4, 12, 0, 5, 0, 'shingle'),
    box(12, 7, 20, -30, 0, -8, 'barn'), roof(13, 5, 21, -30, 7, -8, 'tin'),
    box(16, 5, 26, 32, 0, -14, 'tin'), roof(17, 2.4, 27, 32, 5, -14, 'tin'),
  ];
  for (let k = 0; k < 4; k++) {
    const x = 52 + k * 8;
    parts.push(painted(new THREE.CylinderGeometry(3.3, 3.3, 7, 12).translate(x, 3.5, 2), 'tin'), painted(new THREE.ConeGeometry(3.6, 2.2, 12).translate(x, 8.1, 2), 'tin'));
  }
  return join(parts);
}

/** A wooden grain elevator, the tall kind that stood by every prairie siding. */
export function elevator(): THREE.BufferGeometry {
  return join([
    box(11, 22, 13, 0, 0, 0, 'elevator'), roof(12, 5, 14, 0, 22, 0, 'shingle'),
    box(5, 9, 7, 0, 23, 0, 'elevator'), roof(5.6, 2.6, 7.6, 0, 32, 0, 'shingle'),
    box(9, 6, 12, 10, 0, 0, 'elevator'), roof(9.6, 2.6, 12.6, 10, 6, 0, 'shingle'),
    box(14, 9, 11, -24, 0, 0, 'elevator'), roof(15, 3.4, 12, -24, 9, 0, 'shingle'),
  ]);
}

/** Where a pumpjack's beam turns, m up. */
export const BEAM_UP_M = 6.4;

/** A pumpjack's standing half: the skid, the legs, the motor and gearbox, the wellhead. */
export function pumpjack(): THREE.BufferGeometry {
  const top = new THREE.Vector3(0, BEAM_UP_M, 0);
  const parts = [box(12, 0.6, 2.6, -2, 0, 0, 'skid'), box(2.2, 2.4, 1.8, -5.4, 0.6, 0, 'pump'), box(1.4, 1.2, 1.4, -7.6, 0.6, 0, 'skid'), box(0.5, 2.2, 0.5, 5.2, 0, 0, 'skid')];
  for (const [x, z] of [[1.8, 1.2], [1.8, -1.2], [-1.8, 1.2], [-1.8, -1.2]] as const) parts.push(bar(new THREE.Vector3(x, 0.5, z), top, 0.32, 'pump'));
  return join(parts);
}

/** Its beam, turning about y 0: the horse head out over the well, the weight behind. */
export function pumpBeam(): THREE.BufferGeometry {
  return join([box(10, 0.7, 0.5, -0.4, -0.35, 0, 'pump'), box(1.1, 3, 0.6, 4.9, -1.9, 0, 'pump'), box(1.6, 1.6, 1.4, -5.2, -1.1, 0, 'skid')]);
}
