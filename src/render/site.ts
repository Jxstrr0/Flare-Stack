// What the rig stands on, away from the prairie (milestone 11): the jackup's
// hull and legs or the semi-submersible's deck and columns under the lease
// deck offshore (docs/rules/GREYBANKS.md, section 10), and the Arctic rig's
// windwalls round the floor and the lower derrick (docs/rules/FROSTBANK.md,
// section 8). Code-built, plain lit shapes in a few draw calls: each kind is
// one merged mesh per paint.
//
// Lengths in metres, in the rig's frame: the well centre at x 0, z 0 on the
// rig floor (y 0); the doghouse toward +z, the V-door toward -z. The baked
// lease's deck is at y = -floorHeight. The floor's sizes come in with the
// rig (render.json's single rig unless told otherwise), so a taller rig's
// hull and windwalls fit its floor.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import tuning from '../data/tuning/render.json';
import { kitSizes } from './rigkit/style';

const S = tuning.site;

export type SiteKind = 'land' | 'jackup' | 'semi' | 'arctic';

export interface SiteView {
  group: THREE.Group;
  dispose(): void;
}

/** A box placed at a point, as geometry ready to merge. */
function box(w: number, h: number, d: number, x: number, y: number, z: number): THREE.BufferGeometry {
  return new THREE.BoxGeometry(w, h, d).translate(x, y, z).toNonIndexed();
}

/** A round member from a to b (a leg chord, a brace), as geometry ready to merge. */
function tube(a: THREE.Vector3, b: THREE.Vector3, r: number, sides = 8): THREE.BufferGeometry {
  const dir = new THREE.Vector3().subVectors(b, a);
  const g = new THREE.CylinderGeometry(r, r, dir.length(), sides, 1, true);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
  g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, 1)));
  return g.toNonIndexed();
}

/** A drum standing on y0 up to y1 (a column), as geometry ready to merge. */
function column(r: number, y0: number, y1: number, x: number, z: number): THREE.BufferGeometry {
  return new THREE.CylinderGeometry(r, r, y1 - y0, 20).translate(x, (y0 + y1) / 2, z).toNonIndexed();
}

/**
 * A jackup leg: three chords on a triangle `side` m across, K-braced every
 * `bay` m, from y0 up to y1, centred on x, z.
 */
function lattice(x: number, z: number, side: number, y0: number, y1: number, bay: number): THREE.BufferGeometry[] {
  const r = side / Math.sqrt(3);
  const corners = [0, 1, 2].map((i) => {
    const a = (i / 3) * Math.PI * 2 + Math.PI / 6;
    return [x + Math.cos(a) * r, z + Math.sin(a) * r] as const;
  });
  const parts: THREE.BufferGeometry[] = [];
  for (const [cx, cz] of corners) parts.push(tube(new THREE.Vector3(cx, y0, cz), new THREE.Vector3(cx, y1, cz), S.chordM, 8));
  for (let y = y0; y + bay <= y1 + 0.01; y += bay) {
    for (let i = 0; i < 3; i++) {
      const [ax, az] = corners[i]!;
      const [bx, bz] = corners[(i + 1) % 3]!;
      parts.push(tube(new THREE.Vector3(ax, y, az), new THREE.Vector3(bx, y + bay / 2, bz), S.braceM, 4));
      parts.push(tube(new THREE.Vector3(bx, y + bay / 2, bz), new THREE.Vector3(ax, y + bay, az), S.braceM, 4));
    }
  }
  return parts;
}

/** A handrail `high` m tall round a rectangle at y0: posts, a mid rail and a top rail. */
function railing(x0: number, x1: number, z0: number, z1: number, y0: number, high: number): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [];
  const t = 0.06;
  for (const y of [y0 + high / 2, y0 + high]) {
    for (const z of [z0, z1]) parts.push(box(x1 - x0, t, t, (x0 + x1) / 2, y, z));
    for (const x of [x0, x1]) parts.push(box(t, t, z1 - z0, x, y, (z0 + z1) / 2));
  }
  const post = (x: number, z: number): number => parts.push(box(t, high, t, x, y0 + high / 2, z));
  const along = Math.round((x1 - x0) / S.postEveryM);
  const back = Math.round((z1 - z0) / S.postEveryM);
  for (let i = 0; i <= along; i++) for (const z of [z0, z1]) post(x0 + ((x1 - x0) * i) / along, z);
  for (let i = 1; i < back; i++) for (const x of [x0, x1]) post(x, z0 + ((z1 - z0) * i) / back);
  return parts;
}

function paint(hex: string): THREE.MeshLambertMaterial {
  return new THREE.MeshLambertMaterial({ color: new THREE.Color(hex) });
}

/** The rig floor's sizes the site fits under and round, m. */
export interface FloorSize {
  floorHalf: number;
  floorHeight: number;
}

/** Builds what the rig stands on for `kind`, with the sea `seaM` below the rig floor (offshore). */
export function createSite(kind: SiteKind, seaM: number, R: FloorSize = tuning.rig): SiteView {
  const DECK = -R.floorHeight;
  const group = new THREE.Group();
  group.name = `site-${kind}`;
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const add = (parts: THREE.BufferGeometry[], hex: string): void => {
    if (parts.length === 0) return;
    const g = mergeGeometries(parts);
    for (const p of parts) p.dispose();
    const m = paint(hex);
    geometries.push(g);
    materials.push(m);
    group.add(new THREE.Mesh(g, m));
  };
  // The hull's plan: x across, z from the V-door side to the doghouse side.
  const H = S.hull;
  const cx = (H.minX + H.maxX) / 2;
  const cz = (H.minZ + H.maxZ) / 2;
  const w = H.maxX - H.minX;
  const d = H.maxZ - H.minZ;

  if (kind === 'jackup' || kind === 'semi') {
    // The deck past the end of the baked pad, and the handrail round it all.
    const padEnd = -kitSizes('heavy').padHalf;
    add([box(w, 0.1, padEnd - H.minZ, cx, DECK - 0.06, (padEnd + H.minZ) / 2)], S.deckColour);
    add(railing(H.minX + 0.2, H.maxX - 0.2, H.minZ + 0.2, H.maxZ - 0.2, DECK, S.railM), S.railColour);
  }
  if (kind === 'jackup') {
    // The hull: a box under the lease deck, its sides down toward the water.
    add([box(w, H.depthM, d, cx, DECK - 0.15 - H.depthM / 2, cz)], S.hullColour);
    // Three legs through the hull, from under the sea to high above the deck,
    // and the helideck out over the doghouse corner.
    const legs = S.jackupLegs.flatMap((p) => lattice(p.x, p.z, S.legSideM, seaM - 30, DECK + S.legAboveDeckM, S.bayM));
    add(legs, S.legColour);
    add([column(S.heliR, DECK, DECK + 0.4, S.heli.x, S.heli.z), ...S.jackupLegs.map((p) => box(S.legSideM + 2, 3, S.legSideM + 2, p.x, DECK + 1.5, p.z))], S.trimColour);
  } else if (kind === 'semi') {
    // The deck box, then four columns down into the sea and the braces
    // between them above the water. The pontoons are under the surface.
    add([box(w, H.semiDepthM, d, cx, DECK - 0.15 - H.semiDepthM / 2, cz)], S.hullColour);
    const under = DECK - H.semiDepthM;
    const cols = S.semiColumns.map((p) => column(S.columnR, seaM - 25, under, p.x, p.z));
    const [a, b, c, e] = S.semiColumns.map((p) => new THREE.Vector3(p.x, (seaM + under) / 2 + 2, p.z));
    const braces = [tube(a!, b!, 1.1), tube(c!, e!, 1.1), tube(a!, e!, 1.1), tube(b!, c!, 1.1)];
    add([...cols, ...braces], S.columnColour);
    add([column(S.heliR, DECK, DECK + 0.4, S.heli.x, S.heli.z)], S.trimColour);
  } else if (kind === 'arctic') {
    // Windwalls: tarped panels on the floor's two sides and the V-door end
    // up the lower derrick, with the V-door open, and skirts round the
    // substructure down to the pad. The doghouse side stays open: the
    // driller looks in through the doorway.
    const half = R.floorHalf;
    const high = S.windwallM;
    const t = 0.12;
    const panels = [
      box(t, high, half * 2, -half, high / 2, 0),
      box(t, high, half * 2, half, high / 2, 0),
      // The V-door end, either side of the door (2.6 m wide, 4 m high), and over it.
      box(half - 1.3, high, t, -(half + 1.3) / 2, high / 2, -half),
      box(half - 1.3, high, t, (half + 1.3) / 2, high / 2, -half),
      box(2.6, high - 4, t, 0, 4 + (high - 4) / 2, -half),
      // Skirts round the substructure.
      box(t, R.floorHeight, half * 2, -half, DECK + R.floorHeight / 2, 0),
      box(t, R.floorHeight, half * 2, half, DECK + R.floorHeight / 2, 0),
      box(half * 2, R.floorHeight, t, 0, DECK + R.floorHeight / 2, -half),
    ];
    add(panels, S.windwallColour);
    // The steel frame the tarps hang on: a post at each corner and a rail on top.
    const frame = [
      ...[-half, half].flatMap((x) => [-half, half].map((z) => box(0.2, high, 0.2, x, high / 2, z))),
      box(0.2, 0.2, half * 2, -half, high, 0),
      box(0.2, 0.2, half * 2, half, high, 0),
      box(half * 2, 0.2, 0.2, 0, high, -half),
    ];
    add(frame, S.trimColour);
  }
  return {
    group,
    dispose() {
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
    },
  };
}
