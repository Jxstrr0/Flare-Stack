// Takes the baked rig apart for rig move day (move.ts).
//
// The bake is a handful of big meshes, one for each paint, so a mast can't be
// lowered or a shack loaded as they are. Baking them apart would cost a draw
// call for every piece in every paint. Instead each corner is given the
// number of the part it belongs to, and the kit's shader moves it with that
// part's matrix (kitRig.ts): any number of parts, no draw call added, and the
// same pack works in the cab and on the road.
//
// A part is found by where things stand (tools/blender/rigkit/land.py lays
// them out): corners that touch are welded into pieces (a girt, a wall, a
// skid), and each piece goes to the part its box falls in.

import * as THREE from 'three';
import type { KitStyle } from '../rigkit/style';
import { kitSizes, mastHalfAt, rampRun } from '../rigkit/style';

/** What a land rig comes apart into. `ground` stays: the pad, the berms and the road. */
export const PARTS = [
  'ground',
  'mast',
  'ladder',
  'board',
  'guys',
  'stands',
  'ramp',
  'floor',
  'baseLeft',
  'baseRight',
  'access',
  'lines',
  'well',
  'officeShack',
  'changeShack',
  'partsShack',
  'fuelTank',
  'boiler',
  'waterTank',
  'closing',
  'choke',
  'lightTower',
  'windsock',
  'powerLine',
  'rest',
] as const;
export type Part = (typeof PARTS)[number];

/** Where a part is when it has gone, and when it hasn't moved. */
export const GONE = new THREE.Matrix4().makeScale(0, 0, 0);
export const HERE = new THREE.Matrix4();

/** A piece's box, metres in the rig's frame. */
export interface PieceBox {
  min: readonly [number, number, number];
  max: readonly [number, number, number];
}

/** Things that stand by themselves on the pad: the part, and the middle and half size of its ground. */
const STANDING: readonly [Part, number, number, number, number][] = [
  ['officeShack', 17, 8, 2.6, 6.6],
  ['changeShack', 17, 22, 2.6, 6.6],
  ['partsShack', -20, 14, 2.5, 5.6],
  ['fuelTank', 10.5, -20.5, 3, 4.5],
  ['boiler', 19, -10, 3.4, 4.6],
  ['waterTank', 24, -10, 1.9, 2.4],
  ['closing', 9.5, -3.5, 2.1, 2.6],
  ['choke', 7.5, 2.5, 2.1, 1.6],
  ['lightTower', 14, -14.5, 1.3, 1.6],
  ['windsock', 27.4, -27, 1.4, 0.8],
];

/** Which part a piece of `paint` belongs to on a land rig. */
export function partOf(style: KitStyle, paint: string, { min, max }: PieceBox): Part {
  const k = kitSizes(style);
  const ground = -k.floorHeight;
  const [x, y, z] = [0, 1, 2].map((i) => (min[i]! + max[i]!) / 2) as [number, number, number];
  const across = Math.max(max[0] - min[0], max[2] - min[2]);
  const half = k.floorHalf;
  if (paint === 'dark' && x > k.padHalf + 3 && max[1] > ground + 7) return 'powerLine';
  if (paint === 'pad' || paint === 'berm' || x > k.padHalf + 1) return 'ground';
  const [flareX, flareZ] = k.flare as [number, number];
  if (Math.hypot(x - flareX, z - flareZ) < 9) return 'ground';

  // Off the ground and in the derrick's shape: the mast and all that rides in it.
  const inMast = Math.max(Math.abs(x), Math.abs(z)) - mastHalfAt(style, Math.max(0, y));
  if (paint === 'dark' && min[1] < k.mastHeight && max[1] > ground + 0.3 && y > -k.floorHeight + 0.5 && (across > 1.2 || inMast > 1.4 || max[1] - min[1] > 3)) return 'guys';
  if ((paint === 'pipe' || paint === 'chrome') && z < -1 && z > -half && Math.abs(x) < 2.3 && max[1] > 2 && y < k.rackingBoardY + 1) return 'stands';
  const top = mastHalfAt(style, k.rackingBoardY);
  if (Math.abs(y - k.rackingBoardY) < 1.7 && z < -top + 0.45 && z > -top - 3 && Math.abs(x) < top + 1 && paint !== 'steel' && (min[2] < -top - 0.3 || paint === 'grating' || paint === 'rail') && !(x < -top - 0.2 && min[2] > -top - 0.2)) return 'board';
  // The caged ladder up to the board stands plumb beside the V-door's left leg, so it isn't part of the leaning mast's shape.
  if (paint === 'rail' && Math.abs(x + k.mastBaseHalf + 0.65) < 1 && Math.abs(z + k.mastBaseHalf - 0.2) < 1.6 && max[1] < k.rackingBoardY + 2.4 && max[1] > 1.6) return 'ladder';
  if (y > 1.35 && inMast < 1.9) return 'mast';
  // The legs' shoes and the foot of the ladder stand on the floor.
  const corner = Math.hypot(Math.abs(x) - k.mastBaseHalf, Math.abs(z) - k.mastBaseHalf);
  if (paint !== 'red' && min[1] > -0.02 && max[1] > 0.1 && (corner < 0.5 || (x < -k.mastBaseHalf && corner < 1.1)) && Math.abs(x) < half - 0.6) return 'mast';

  const rampEnd = -half - rampRun(style);
  if (z < -half + 0.02 && z > rampEnd - 16 && Math.abs(x) < 7.4 && (z < -half - 0.6 || Math.abs(x) < 1.1)) return 'ramp';
  if (z > half + 0.05 && Math.abs(x - 1) < 0.9 && y > -0.5) return 'access';
  if (x < -half - 0.02 && x > -half - 1.6 && Math.abs(z) < half + 1 && across < 6) return 'access';
  if (Math.abs(x) < half + 0.5 && Math.abs(z) < half + 0.8) {
    if (max[1] < ground + 0.5 && Math.hypot(x, z) < 1) return 'ground'; // the cellar
    if (y > -0.75) return 'floor';
    if (Math.abs(x) > half - 2.1) return x < 0 ? 'baseLeft' : 'baseRight';
    return Math.abs(z) > half - 0.6 ? 'floor' : 'well';
  }
  for (const [part, cx, cz, hx, hz] of STANDING) if (Math.abs(x - cx) < hx && Math.abs(z - cz) < hz && across < 13) return part;
  // The mud, steam and power lines from the pumps and houses to the floor.
  if ((paint === 'steel' || paint === 'steelDark') && max[1] > ground + 1.6 && across > 3 && min[0] < half + 1 && max[0] > -half - 1 && min[2] < half && max[2] > -half) return 'lines';
  return 'rest';
}

/**
 * Sorts a mesh's corners into parts: which piece each corner is welded to,
 * then which part each piece is. Returns a part number a corner. `toRig`
 * takes the mesh's corners to the rig's frame.
 */
export function sortCorners(at: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, index: ArrayLike<number>, toRig: THREE.Matrix4, which: (box: PieceBox) => number): Float32Array {
  const n = at.count;
  const v = new THREE.Vector3();
  const spot = new Float32Array(n * 3);
  const lead = Int32Array.from({ length: n }, (_, i) => i);
  const find = (i: number): number => {
    while (lead[i] !== i) i = lead[i] = lead[lead[i]!]!;
    return i;
  };
  const join = (a: number, b: number): void => {
    const [p, q] = [find(a), find(b)];
    if (p !== q) lead[q] = p;
  };
  // Corners in the same place (to 2 mm) are one corner: the bake splits them where a surface turns.
  const seen = new Map<string, number>();
  for (let i = 0; i < n; i++) {
    v.fromBufferAttribute(at, i).applyMatrix4(toRig).toArray(spot, i * 3);
    const key = `${Math.round(v.x * 500)},${Math.round(v.y * 500)},${Math.round(v.z * 500)}`;
    const first = seen.get(key);
    if (first === undefined) seen.set(key, i);
    else join(first, i);
  }
  for (let i = 0; i < index.length; i += 3) {
    join(index[i]!, index[i + 1]!);
    join(index[i]!, index[i + 2]!);
  }
  const boxes = new Map<number, { min: [number, number, number]; max: [number, number, number] }>();
  for (let i = 0; i < n; i++) {
    const id = find(i);
    let b = boxes.get(id);
    if (!b) boxes.set(id, (b = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] }));
    for (let a = 0; a < 3; a++) {
      const s = spot[i * 3 + a]!;
      if (s < b.min[a]!) b.min[a] = s;
      if (s > b.max[a]!) b.max[a] = s;
    }
  }
  const part = new Map<number, number>();
  for (const [id, box] of boxes) part.set(id, which(box));
  return Float32Array.from({ length: n }, (_, i) => part.get(find(i))!);
}
