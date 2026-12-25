// What the rig stands on, away from the prairie (milestone 11): the jackup's
// hull and legs, the semi-submersible's deck box and columns or the drillship's
// hull under the kit's deck offshore (docs/rules/GREYBANKS.md, section 10), and the Arctic rig's
// windwalls round the floor and the lower derrick (docs/rules/FROSTBANK.md,
// section 8). Code-built, plain lit shapes in a few draw calls: each kind is
// one merged mesh per paint.
//
// Lengths in metres, in the rig's frame: the well centre at x 0, z 0 on the
// rig floor (y 0); the doghouse toward +z, the V-door toward -z. The baked
// deck is at y = -floorHeight. The floor's sizes come in with the
// rig (render.json's single rig unless told otherwise), so a taller rig's
// hull and windwalls fit its floor.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import tuning from '../data/tuning/render.json';
import { RIGS, isArctic, type RigId } from '../sim/data';

const S = tuning.site;

/** The rigs that stand in the sea: on legs, on columns, or a ship. */
export type SeaSite = 'jackup' | 'semi' | 'ship';
export type SiteKind = 'land' | 'arctic' | SeaSite;

/** Whether a rig stands in the sea. */
export const atSea = (kind: SiteKind): kind is SeaSite => kind !== 'land' && kind !== 'arctic';

/** What a rig stands on: a ship's hull on thrusters, afloat on anchors with its BOP on the seabed, on legs with it on deck, Frostbank's walls, or the lease. */
export function siteOf(rig: RigId): SiteKind {
  const { offshore } = RIGS[rig];
  if (offshore) return offshore.thrusters ? 'ship' : offshore.bop === 'subsea' ? 'semi' : 'jackup';
  return isArctic(rig) ? 'arctic' : 'land';
}

export interface SiteView {
  group: THREE.Group;
  /** Rig move day: raises the jackup's legs through its hull, this many metres over where they stand on the seabed. */
  raiseLegs(m: number): void;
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

function paint(hex: string): THREE.MeshLambertMaterial {
  return new THREE.MeshLambertMaterial({ color: new THREE.Color(hex) });
}

/** The drillship's outline at `up` of the way from the waterline (0) to the deck (1), all the way round: the bow rakes back and draws in toward the water. */
export function shipOutline(up: number): [number, number][] {
  const { deck, flare, rakeM } = S.ship;
  const wide = Math.max(...deck.map(([x]) => x!));
  const from = deck.filter(([x]) => x === wide).pop()![1]!;
  const tip = deck[deck.length - 1]![1]!;
  const half = deck.map(([x, z]): [number, number] => {
    // 0 where the bow begins to 1 at its tip.
    const fore = Math.min(1, Math.max(0, (z! - from) / (tip - from)));
    const keep = 1 - (1 - flare) * (1 - up) * fore;
    return [x! * keep, z! + rakeM * (1 - up) * fore];
  });
  return [...half, ...half.slice(0, -1).reverse().map(([x, z]): [number, number] => [-x, z])];
}

/** The hull's skin between two outlines, from y0 up to y1; `open` leaves out the side from the last point back to the first. */
function skin(low: [number, number][], y0: number, high: [number, number][], y1: number, open = false): THREE.BufferGeometry {
  const at: number[] = [];
  low.forEach((a, i) => {
    const j = (i + 1) % low.length;
    if (open && j === 0) return;
    const [b, c, d] = [low[j]!, high[i]!, high[j]!];
    at.push(a[0], y0, a[1], b[0], y0, b[1], c[0], y1, c[1], b[0], y0, b[1], d[0], y1, d[1], c[0], y1, c[1]);
  });
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  g.computeVertexNormals();
  return g;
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
  const legsGroup = new THREE.Group();
  group.add(legsGroup);
  const add = (parts: THREE.BufferGeometry[], hex: string, to = group): void => {
    if (parts.length === 0) return;
    const g = mergeGeometries(parts);
    for (const p of parts) p.dispose();
    const m = paint(hex);
    geometries.push(g);
    materials.push(m);
    to.add(new THREE.Mesh(g, m));
  };
  // The hull's plan: x across, z from the V-door side to the doghouse side.
  const H = S.hull;
  const cx = (H.minX + H.maxX) / 2;
  const cz = (H.minZ + H.maxZ) / 2;
  const w = H.maxX - H.minX;
  const d = H.maxZ - H.minZ;

  if (kind === 'jackup') {
    // The hull: a box under the lease deck, its sides down toward the water.
    add([box(w, H.depthM, d, cx, DECK - 0.15 - H.depthM / 2, cz)], S.hullColour);
    // Three legs through the hull, from under the sea to high above the deck.
    const legs = S.jackupLegs.flatMap((p) => lattice(p.x, p.z, S.legSideM, seaM - 30, DECK + S.legAboveDeckM, S.bayM));
    add(legs, S.legColour, legsGroup);
    add(S.jackupLegs.map((p) => box(S.legSideM + 2, 3, S.legSideM + 2, p.x, DECK + 1.5, p.z)), S.trimColour);
  } else if (kind === 'semi') {
    // The deck box, then four columns down into the sea and the braces
    // between them above the water, and the two pontoons it all floats on,
    // which only show when it moves (src/render/move/afloat.ts).
    add([box(w, H.semiDepthM, d, cx, DECK - 0.15 - H.semiDepthM / 2, cz)], S.hullColour);
    const under = DECK - H.semiDepthM;
    const cols = S.semiColumns.map((p) => column(S.columnR, seaM - 25, under, p.x, p.z));
    const [a, b, c, e] = S.semiColumns.map((p) => new THREE.Vector3(p.x, (seaM + under) / 2 + 2, p.z));
    const P = S.semiPontoon;
    const pontoons = [...new Set(S.semiColumns.map((p) => p.x))].flatMap((x) => [
      box(P.wideM, P.highM, P.toZ - P.fromZ, x, P.topM - P.highM / 2, (P.fromZ + P.toZ) / 2),
      // Rounded ends.
      ...[P.fromZ, P.toZ].map((z) => column(P.wideM / 2, P.topM - P.highM, P.topM, x, z)),
    ]);
    const braces = [tube(a!, b!, 1.1), tube(c!, e!, 1.1), tube(a!, e!, 1.1), tube(b!, c!, 1.1)];
    add([...cols, ...braces, ...pontoons], S.columnColour);
  } else if (kind === 'ship') {
    // The hull from the deck to the keel: dark topsides with a pale band
    // under the rail, the red bottom showing just over the sea, and a
    // bulwark round the bow.
    const P = S.ship;
    const top = DECK - 0.05;
    const upAt = (y: number): number => (y - seaM) / (top - seaM);
    const boot = seaM + P.bootM;
    const ring = (y: number): [number, number][] => shipOutline(Math.max(0, upAt(y)));
    add([skin(ring(top - 1.5), top - 1.5, ring(top), top)], P.bandColour);
    // A plain deck, for the stand-in rig: the baked one lies over it.
    add([new THREE.ShapeGeometry(new THREE.Shape(ring(top).map(([x, z]) => new THREE.Vector2(x, -z)))).rotateX(-Math.PI / 2).translate(0, top - 0.1, 0)], S.hullColour);
    add([skin(ring(seaM - P.draftM), seaM - P.draftM, ring(seaM), seaM), skin(ring(seaM), seaM, ring(boot), boot)], P.bootColour);
    const bow = shipOutline(1).filter(([, z]) => z <= P.bulwarkFromZ);
    const wall = skin(bow, top, bow.map(([x, z]) => [x * 1.01, z - 0.4]), top + P.bulwarkM, true);
    add([skin(ring(boot), boot, ring(top - 1.5), top - 1.5), wall], P.hullColour);
    // The bulwark is seen from the deck too.
    materials[materials.length - 1]!.side = THREE.DoubleSide;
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
    raiseLegs(m) {
      legsGroup.position.y = m;
    },
    dispose() {
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
    },
  };
}
