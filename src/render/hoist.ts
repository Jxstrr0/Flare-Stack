// The hoisting and rotating gear (Kelbo, 21 Dec 2026: "make the mechanical
// parts look real"): the drawworks on the floor, the drilling line up over
// the crown and down to the travelling block, and the top drive hanging from
// it on its rails, with its links, elevators, service loop and quill.
//
// How it all moves is worked out in hoistmotion.ts; this builds it and puts
// each part where that says. It is one mesh and one draw call: every part is
// tied to a "bone" (three's skinning), and moving a part is moving its bone.
// The line and the service loop are bones too, one to each fall and to each
// ring of the hose. It is made of machine.ts's worn paint.
//
// The rig frame: metres, the well centre at x 0, z 0 on the rig floor, the
// doghouse toward +z. The sheaves turn about z, so they face the driller:
// the fast line comes off the front one on the right, down to the drawworks,
// and the dead line off the back one on the left.

import * as THREE from 'three';
import tuning from '../data/tuning/render.json';
import { SURFACES, box as bevelled, merge, place, plate, rod, tube, turned, type MachineKit } from './machine';
import { EAR_Y, HoistMotion, LINK_M, crownTurn, drumTurn, lineIn, lineLay, travellingTurn, type HoistInput, type HoistLook } from './hoistmotion';
import { ease } from './pose';

const H = tuning.hoist;
const D = H.drawworks;
const SHEAVES = H.lines / 2;
/** The travelling block's sheaves: their middle over the quill, m, and how far apart they sit. */
const BLOCK_Y = tuning.rig.topDriveLength + 1.32;
const PITCH = 0.16;
const LINK_X = 0.28;
/** Rings along the service loop. */
const RINGS = 20;

/** The only baked paints those parts use, so the rest of the rig needn't be searched. */
export const TWIN_PAINTS = ['steel', 'steelDark', 'chrome', 'dark', 'blue', 'red'];

/**
 * The baked rig's own drawworks, crown sheaves and lines, which this moving
 * set takes the place of (rigkit/hide.ts). Its skid stays.
 */
export function bakedTwins(mastHeight: number): (paint: string, x: number, y: number, z: number) => boolean {
  const [dx] = D.at as [number, number];
  const crown = mastHeight + 0.95;
  const from = new THREE.Vector3();
  const line = new THREE.Vector3();
  const p = new THREE.Vector3();
  /** Within a hand of the straight line between two points. */
  const along = (x: number, y: number, z: number, a: V3, b: V3): boolean => {
    from.set(...a);
    line.set(...b).sub(from);
    p.set(x, y, z).sub(from);
    const t = p.dot(line) / line.lengthSq();
    return t > -0.01 && t < 1.01 && p.addScaledVector(line, -t).length() < 0.08;
  };
  const steel = ['steel', 'steelDark', 'chrome'];
  const works = TWIN_PAINTS.filter((p) => p !== 'chrome');
  return (paint, x, y, z) => {
    if (steel.includes(paint) && Math.abs(x) < 0.9 && Math.abs(z) < 0.6 && y > mastHeight + 0.26 && y < mastHeight + 1.6) return true;
    if (works.includes(paint) && Math.abs(x - dx) < 0.93 && y > 0.19 && y < 2 && z > -1 && z < 3.8) return true;
    return paint === 'dark' && (along(x, y, z, [dx - 0.45, 1.3, 1], [0.72, crown, 0]) || along(x, y, z, [-0.72, crown, 0], DEAD_ANCHOR));
  };
}

export interface HoistSize {
  mastHeight: number;
  /** Half the mast's width at a height (it narrows to the crown). */
  halfAt(y: number): number;
  /** The top of the quill's travel, m. */
  topM: number;
}

export interface HoistFrame extends HoistInput {
  /** The quill's height over the rig floor, m. */
  quillM: number;
  /** The elevators: 0 clear of the pipe, 1 latched round the stand (pose.ts FloorWork.elevator). */
  elevator: number;
  /** The top drive's own wrench grips the pipe (it's breaking out). */
  gripping: boolean;
  /** Where the drawn pipe ends: at the quill, or a stump in the table. */
  pipeTopM: number;
}

export interface Hoist {
  readonly group: THREE.Group;
  /**
   * Where a pipe is held: the elevators' middle, in the rig's frame, after
   * this frame's update. Writes into `out`.
   */
  elevatorAt(out: THREE.Vector3): THREE.Vector3;
  /** Where the mud hose joins the gooseneck, pointing down, in the rig's frame after this frame's update. */
  mudHoseAt(out: THREE.Vector3): THREE.Vector3;
  /**
   * Holds the links at `tiltRad` (0 hanging straight, + toward the V-door,
   * - toward the doghouse) and the elevators `closed` (0 to 1) until it is
   * called with null: then they follow the floor crew's work again.
   */
  setLinks(tiltRad: number | null, closed?: number): void;
  update(frame: HoistFrame, dt: number, still: boolean): HoistLook;
}

type V3 = readonly [number, number, number];

/** Where the dead line is tied down, by the left of the floor. */
const DEAD_ANCHOR: V3 = [-3.85, -0.6, -0.4];

/** Many moving parts as one mesh: each part is built round its own bone. */
class Works {
  private readonly bones: THREE.Bone[] = [];
  private readonly shapes: THREE.BufferGeometry[] = [];

  /** A new part of the machine, hung on `parent` (or on the rig itself). */
  bone(parent?: THREE.Object3D): THREE.Bone {
    const b = new THREE.Bone();
    parent?.add(b);
    this.bones.push(b);
    return b;
  }

  add(bone: THREE.Bone, ...parts: THREE.BufferGeometry[]): void {
    const g = merge(parts);
    const n = g.getAttribute('position').count;
    const id = this.bones.indexOf(bone);
    const to = new Uint16Array(n * 4);
    const weight = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      to[i * 4] = id;
      weight[i * 4] = 1;
    }
    g.setAttribute('skinIndex', new THREE.BufferAttribute(to, 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(weight, 4));
    this.shapes.push(g);
  }

  /**
   * A hose through `rings` of bones, `r` thick and `off` to one side of them:
   * each length runs from one bone to the next, so it bends as they move.
   */
  hose(rings: readonly THREE.Bone[], off: V3, r: number, sides: number): void {
    const at: number[] = [];
    const out: number[] = [];
    const uv: number[] = [];
    const to: number[] = [];
    const corner = (ring: number, side: number): void => {
      const a = (side / sides) * Math.PI * 2;
      at.push(off[0] + Math.cos(a) * r, off[1], off[2] + Math.sin(a) * r);
      out.push(Math.cos(a), 0, Math.sin(a));
      uv.push(side / sides / 3, ring / 4);
      to.push(this.bones.indexOf(rings[ring]!), 0, 0, 0);
    };
    for (let i = 0; i < rings.length - 1; i++)
      for (let k = 0; k < sides; k++) {
        corner(i, k), corner(i + 1, k), corner(i, k + 1);
        corner(i, k + 1), corner(i + 1, k), corner(i + 1, k + 1);
      }
    const n = at.length / 3;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(out, 3));
    g.setAttribute('aLook', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => [SURFACES.indexOf('rubber'), 0, 0, 0]).flat(), 4));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(to, 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(to.map((_, i) => (i % 4 ? 0 : 1)), 4));
    this.shapes.push(g);
  }

  build(kit: MachineKit): THREE.SkinnedMesh {
    const mesh = new THREE.SkinnedMesh(kit.keep(merge(this.shapes)), kit.material);
    for (const b of this.bones) if (!b.parent) mesh.add(b);
    // Parts are built at their own bone's middle, so nothing has to be undone first.
    mesh.bind(new THREE.Skeleton(this.bones, this.bones.map(() => new THREE.Matrix4())), new THREE.Matrix4());
    mesh.frustumCulled = false; // it reaches from the floor to the crown
    return mesh;
  }
}

/** Points on both sides, x and -x. */
const BOTH = [-1, 1] as const;

export function createHoist(kit: MachineKit, size: HoistSize, small: boolean): Hoist {
  // On Lite only the big plates keep their bevelled edges.
  const box: typeof bevelled = (w, h, d, bevel = 0.02) => bevelled(w, h, d, small && bevel < 0.03 ? 0 : bevel);
  const round = small ? 9 : 16; // sides on the big round parts
  const thin = small ? 5 : 8;
  const works = new Works();
  const rig = works.bone();
  const lie = [Math.PI / 2, 0, 0] as const; // stands a turned shape's axis along z

  // --- The drawworks: a drum on the floor's right, its disc brake toward the driller
  const [dx, dy] = D.at as [number, number];
  works.add(
    rig,
    // Gear case and the two motors behind it.
    place(box(1.35, 1.35, 0.5, 0.05), 'blue', { at: [dx, 0.88, D.backZ - 0.32] }),
    place(box(0.9, 0.7, 0.04, 0), 'steel', { at: [dx, 1.0, D.backZ - 0.06] }),
    ...BOTH.flatMap((s) => [
      place(rod(0.33, 1.0, round), 'white', { at: [dx + s * 0.36, 0.72, D.backZ - 1.05], turn: lie }),
      place(rod(0.36, 0.08, round), 'steelDark', { at: [dx + s * 0.36, 0.72, D.backZ - 1.5], turn: lie }),
      place(box(0.3, 0.26, 0.5, 0), 'steelDark', { at: [dx + s * 0.36, 1.16, D.backZ - 1.05] }),
    ]),
    // The bearing stands either end of the drum.
    ...[D.backZ + 0.04, D.frontZ].map((z) => place(plate([[-0.6, 0.18 - dy], [0.6, 0.18 - dy], [0.24, 0.2], [-0.24, 0.2]], 0.1), 'blue', { at: [dx, dy, z] })),
    place(rod(0.2, 0.14, thin), 'steelDark', { at: [dx, dy, D.frontZ + 0.02], turn: lie }),
    // A guard hoop over the drum, and the cowl it carries behind.
    place(tube([[dx - 0.72, 0.2, D.frontZ - 0.12], [dx - 0.74, 1.2, D.frontZ - 0.12], [dx - 0.3, 1.86, D.frontZ - 0.12], [dx + 0.4, 1.86, D.frontZ - 0.12], [dx + 0.76, 1.2, D.frontZ - 0.12], [dx + 0.76, 0.2, D.frontZ - 0.12]], 0.03, small ? 10 : 18, 5), 'yellow', { worn: 0.4 }),
    place(box(0.06, 1.1, D.frontZ - D.backZ - 0.2, 0.01), 'yellow', { at: [dx + 0.76, 0.95, (D.frontZ + D.backZ) / 2] }),
    // The disc brake's calipers, either side of the disc, and their hoses.
    ...BOTH.flatMap((s) => [
      place(box(0.2, 0.36, 0.26, 0.025), 'red', { at: [dx + s * 0.58, dy + 0.12, D.discZ] }),
      place(box(0.1, 0.8, 0.12, 0), 'steelDark', { at: [dx + s * 0.68, 0.58, D.discZ] }),
      place(tube([[dx + s * 0.66, dy + 0.26, D.discZ + 0.08], [dx + s * 0.76, dy + 0.4, D.discZ + 0.16], [dx + s * 0.74, 0.6, D.discZ + 0.4], [dx + s * 0.3, 0.45, D.discZ + 0.6]], 0.018, 8, 4), 'rubber'),
    ]),
    // The brake's hydraulic unit, low on the skid in front.
    place(box(0.8, 0.36, 0.5, 0.03), 'blue', { at: [dx, 0.36, D.discZ + 0.8] }),
    place(rod(0.1, 0.2, thin), 'steel', { at: [dx - 0.2, 0.64, D.discZ + 0.8] }),
    place(box(0.2, 0.12, 0.2, 0), 'steelDark', { at: [dx + 0.2, 0.6, D.discZ + 0.8] }),
  );
  const drum = works.bone(rig);
  const spool = works.bone(rig);
  const drumLong = D.frontZ - D.backZ - 0.28;
  const flange = (z: number): THREE.BufferGeometry[] => [
    place(rod(0.62, 0.05, round), 'steel', { at: [0, 0, z], turn: lie, worn: 0.5 }),
    // The clamp that ties the line to the flange, which shows it turning.
    place(box(0.1, 0.22, 0.03, 0), 'yellow', { at: [0, 0.48, z + 0.035] }),
  ];
  // The brake disc, polished where the pads run, with its cooling holes and a painted mark.
  const ring = (r0: number, r1: number, z: number): THREE.BufferGeometry => turned([[r1, z], [r0, z]], round);
  const holes = (n: number, r: number, hole: number, z: number): THREE.BufferGeometry[] =>
    Array.from({ length: n }, (_, i) => {
      const a = (i / n) * Math.PI * 2;
      return place(new THREE.CircleGeometry(hole, small ? 5 : 8), 'dark', { at: [Math.cos(a) * r, Math.sin(a) * r, z], shade: 0.5 });
    });
  works.add(
    drum,
    ...flange(-drumLong / 2 - 0.03),
    ...flange(drumLong / 2 + 0.03),
    place(rod(0.66, 0.05, small ? 14 : 28), 'bright', { at: [0, 0, D.discZ - (D.frontZ + D.backZ) / 2], turn: lie, worn: 1 }),
    place(rod(0.3, 0.09, round), 'steelDark', { at: [0, 0, D.discZ - (D.frontZ + D.backZ) / 2], turn: lie }),
    place(box(0.05, 0.16, 0.012, 0), 'yellow', { at: [0, 0.2, D.discZ - (D.frontZ + D.backZ) / 2 + 0.047] }),
  );
  const discFace = D.discZ - (D.frontZ + D.backZ) / 2 + 0.028;
  const discHoles = works.bone(drum);
  works.add(discHoles, ...holes(7, 0.45, 0.055, discFace));
  const discBlur = works.bone(rig);
  works.add(discBlur, place(ring(0.39, 0.51, discFace), 'steel', { turn: lie }));
  // The line wound on: ridges, so it reads as wraps.
  const wraps = small ? 12 : 24;
  const laid: [number, number][] = [];
  for (let i = 0; i <= wraps * 2; i++) laid.push([i % 2 ? 1 : 0.95, (i / (wraps * 2) - 0.5) * drumLong]);
  works.add(spool, place(turned(laid, small ? 8 : 12), 'steelDark', { turn: lie, worn: 0.6 }));

  // --- The crown: five sheaves in the mast's crown frame
  const crownY = size.mastHeight + 0.95;
  const sheave = (r: number, sides: number): THREE.BufferGeometry =>
    turned([[r * 0.5, -0.03], [r * 0.86, -0.03], [r, -0.055], [r * 0.93, 0], [r, 0.055], [r * 0.86, 0.03], [r * 0.5, 0.03]], sides);
  const zOf = (i: number, n: number): number => (i - (n - 1) / 2) * PITCH;
  for (let i = 0; i <= SHEAVES; i++) works.add(rig, place(sheave(H.sheaveRadius, small ? 8 : 14), 'steel', { at: [0, crownY, zOf(i, SHEAVES + 1)], turn: lie, worn: 0.6 }));
  works.add(rig, place(rod(0.08, SHEAVES * PITCH + 0.5, thin), 'bright', { at: [0, crownY, 0], turn: lie }));
  // The beams under them and the bearing plates either side.
  for (const z of BOTH) {
    works.add(
      rig,
      place(box(1.7, 0.3, 0.16, 0.02), 'steelDark', { at: [0, crownY - 0.5, z * 0.52] }),
      place(plate([[-0.5, -0.36], [0.5, -0.36], [0.16, 0.18], [-0.16, 0.18]], 0.05), 'steel', { at: [0, crownY, z * 0.52] }),
    );
  }
  const crownFront = works.bone(rig);
  crownFront.position.set(0, crownY, zOf(SHEAVES, SHEAVES + 1));
  works.add(crownFront, place(box(0.05, 0.3, 0.01, 0), 'yellow', { at: [0, 0.22, 0.05] }));

  // --- The travelling block and the top drive under it
  const body = works.bone(rig);
  body.name = 'hoist';
  const cheek: [number, number][] = [[-0.2, -0.74], [0.2, -0.74], [0.5, -0.28], [0.5, 0.26], [0.34, 0.62], [-0.34, 0.62], [-0.5, 0.26], [-0.5, -0.28]];
  const cheekZ = (SHEAVES * PITCH) / 2 + 0.07;
  for (let i = 0; i < SHEAVES; i++) works.add(body, place(sheave(H.sheaveRadius, small ? 9 : 16), 'steel', { at: [0, BLOCK_Y, zOf(i, SHEAVES)], turn: lie, worn: 0.6 }));
  works.add(
    body,
    ...BOTH.flatMap((s) => [
      // Cheek plates, open in the middle so the front sheave shows turning, with a wear band.
      place(plate(cheek, 0.045, s > 0 ? [{ x: 0, y: 0, r: 0.33 }] : []), 'yellow', { at: [0, BLOCK_Y, s * cheekZ], worn: 0.12 }),
      place(box(0.05, 0.42, cheekZ * 2, 0.012), 'yellow', { at: [s * 0.475, BLOCK_Y - 0.02, 0], worn: 0.2 }),
      // Straps that tie the plates over the sheaves.
      place(box(0.09, 0.09, cheekZ * 2, 0.01), 'steelDark', { at: [s * 0.2, BLOCK_Y + 0.56, 0] }),
    ]),
    ...[-0.3, -0.1, 0.1].map((x) => place(plate([[x, -0.58], [x + 0.1, -0.58], [x + 0.2, -0.42], [x + 0.1, -0.42]], 0.006), 'dark', { at: [0, BLOCK_Y, cheekZ + 0.026] })),
    // The pin the sheaves turn on.
    place(rod(0.1, cheekZ * 2 + 0.12, thin), 'bright', { at: [0, BLOCK_Y, 0], turn: lie }),
    place(rod(0.15, 0.05, thin), 'steelDark', { at: [0, BLOCK_Y, cheekZ + 0.04], turn: lie }),
    // The becket and its pin, holding the top drive's bail.
    place(box(0.26, 0.42, 0.22, 0.03), 'steelDark', { at: [0, BLOCK_Y - 0.86, 0], worn: 0.3 }),
    place(rod(0.06, 0.4, thin), 'bright', { at: [0, BLOCK_Y - 0.9, 0], turn: lie }),
    ...BOTH.map((s) => place(tube([[s * 0.55, 1.15, -0.16], [s * 0.57, 1.9, -0.16], [s * 0.5, 2.45, -0.1], [s * 0.2, 2.76, -0.02], [0, 2.82, 0]], 0.05, small ? 8 : 14, thin), 'steelDark', { worn: 0.5 })),
  );
  const frontSheave = works.bone(body);
  frontSheave.position.set(0, BLOCK_Y, zOf(SHEAVES - 1, SHEAVES));
  works.add(frontSheave, place(box(0.05, 0.14, 0.008, 0), 'yellow', { at: [0, 0.24, 0.036] }));
  const sheaveHoles = works.bone(frontSheave);
  works.add(sheaveHoles, ...holes(5, 0.24, 0.062, 0.034));
  const sheaveBlur = works.bone(body);
  sheaveBlur.position.copy(frontSheave.position);
  works.add(sheaveBlur, place(ring(0.175, 0.305, 0.033), 'steelDark', { turn: lie }));

  const fins: [number, number][] = [[0.27, 0], [0.27, 0.05], [0.235, 0.05]];
  const nFins = small ? 3 : 6;
  for (let i = 0; i < nFins; i++) {
    const y = 0.1 + (i * 0.5) / nFins;
    fins.push([0.235, y], [0.257, y + 0.012], [0.257, y + 0.035], [0.235, y + 0.047]);
  }
  fins.push([0.235, 0.66], [0.2, 0.74], [0, 0.74]);
  const [mx, my, mz] = tuning.rig.mudHoseAt as [number, number, number];
  works.add(
    body,
    // The gear case, with its cover, bolts and sight glass.
    place(box(1.04, 0.5, 0.76, 0.045), 'blue', { at: [0, 1.16, -0.04], worn: 0.08 }),
    place(box(0.62, 0.3, 0.03, 0.01), 'blue', { at: [0, 1.17, 0.35], worn: 0.25 }),
    ...[-0.26, 0, 0.26].flatMap((x) => [1.06, 1.28].map((y) => place(box(0.035, 0.035, 0.02, 0), 'bright', { at: [x, y, 0.372] }))),
    place(rod(0.03, 0.02, 6), 'brass', { at: [0.42, 1.12, 0.345], turn: lie }),
    // Two motors standing on it, each with its blower.
    ...BOTH.flatMap((s) => [
      place(turned(fins, round), 'white', { at: [s * 0.29, 1.41, 0.02] }),
      place(rod(0.13, 0.12, thin), 'steelDark', { at: [s * 0.29, 2.2, 0.02] }),
      place(box(0.26, 0.2, 0.3, 0.02), 'white', { at: [s * 0.29, 2.34, 0.06] }),
      place(box(0.2, 0.13, 0.01, 0), 'dark', { at: [s * 0.29, 2.34, 0.215] }),
      // Its terminal box, and the cable down to the junction box at the back.
      place(box(0.15, 0.24, 0.09, 0.012), 'steel', { at: [s * 0.29, 1.82, 0.29] }),
    ]),
    // The swivel between them, and the gooseneck out to where the mud hose lands (render.json mudHoseAt).
    place(rod(0.095, 1.0, thin), 'steel', { at: [0, 1.9, 0] }),
    place(rod(0.12, 0.12, thin), 'brass', { at: [0, 2.3, 0] }),
    place(tube([[0, 2.36, 0], [0.04, 2.56, 0.04], [mx * 0.55, my + 0.42, mz * 0.6], [mx * 0.95, my + 0.3, mz * 0.95], [mx, my, mz]], 0.055, small ? 9 : 16, thin), 'steel', { worn: 0.2 }),
    place(rod(0.09, 0.1, thin), 'red', { at: [mx, my + 0.04, mz], worn: 0.4 }),
    // Down to the pipe handler: the bonnet, and the ring the links hang from.
    place(turned([[0.12, 0.5], [0.33, 0.5], [0.37, 0.54], [0.37, 0.66], [0.3, 0.72], [0.25, 0.72], [0.25, 0.92]], round), 'steelDark', { worn: 0.35 }),
    ...BOTH.map((s) => place(box(0.12, 0.2, 0.24, 0.02), 'steelDark', { at: [s * LINK_X, EAR_Y + 0.03, 0], worn: 0.7 })),
    // The brackets the tilt rams push from, under the gear case.
    ...BOTH.map((s) => place(box(0.1, 0.2, 0.12, 0), 'steelDark', { at: [s * (LINK_X + 0.07), 0.84, 0.2] })),
    // The arm that carries its pipe wrench, and the wrench's cylinder.
    place(box(0.2, 0.86, 0.08, 0.015), 'blue', { at: [0, 0.2, -0.3], worn: 0.3 }),
    place(box(0.34, 0.24, 0.14, 0.02), 'blue', { at: [0, -0.15, -0.25], worn: 0.3 }),
    // The dolly on the guide rails: a frame behind, and four shoes round the rails.
    ...BOTH.flatMap((s) => [
      place(box(0.11, 1.85, 0.1, 0.012), 'blue', { at: [s * 0.42, 1.88, -0.53], worn: 0.15 }),
      place(box(0.1, 0.12, 0.26, 0), 'blue', { at: [s * 0.36, 1.2, -0.42] }),
      ...[1.05, 2.7].flatMap((y) => [
        place(box(0.18, 0.28, 0.3, 0.02), 'steelDark', { at: [s * 0.42, y, -0.72], worn: 0.6 }),
        place(rod(0.075, 0.15, thin), 'bright', { at: [s * 0.42, y + 0.2, -0.6], turn: [0, 0, Math.PI / 2] }),
      ]),
    ]),
    ...[1.45, 2.1, 2.75].map((y) => place(box(0.8, 0.1, 0.06, 0), 'blue', { at: [0, y, -0.53] })),
    // The junction box the service loop comes into, on the left.
    place(box(0.2, 0.42, 0.26, 0.02), 'steel', { at: [-0.62, 1.75, -0.38] }),
    ...BOTH.map((s) => place(tube([[-0.6, 1.95, -0.3], [-0.45, 2.1, -0.32], [s * 0.29 - 0.05, 2.0, -0.24]], 0.022, 6, 4), 'rubber')),
  );

  // The wrench's two jaws, which close on the pipe to break it out.
  const jaws = BOTH.map((s) => {
    const jaw = works.bone(body);
    works.add(jaw, place(box(0.15, 0.24, 0.34, 0.02), 'blue', { at: [s * 0.075, 0, 0], worn: 0.3 }), place(box(0.03, 0.18, 0.12, 0), 'bright', { at: [s * -0.005, 0, 0] }));
    return { jaw, s };
  });

  // The quill and saver sub, turning, with a painted stripe down one side.
  const quill = works.bone(body);
  works.add(
    quill,
    place(turned([[0.06, -0.01], [0.082, 0], [0.082, 0.2], [0.105, 0.24], [0.105, 0.52]], small ? 8 : 12), 'bright', { worn: 0.5 }),
    place(box(0.03, 0.2, 0.012, 0), 'yellow', { at: [0, 0.1, 0.08] }),
    place(box(0.035, 0.22, 0.012, 0), 'yellow', { at: [0, 0.37, 0.103] }),
  );

  // --- The links on their ears, the rams that tilt them, and the elevators, which hang from their feet
  const links = works.bone(body);
  links.position.y = EAR_Y;
  for (const s of BOTH)
    works.add(
      links,
      place(rod(0.032, LINK_M - 0.16, thin), 'steel', { at: [s * LINK_X, -LINK_M / 2, 0], worn: 0.4 }),
      ...[0, -LINK_M].map((y) => place(new THREE.TorusGeometry(0.075, 0.03, small ? 4 : 6, small ? 7 : 10), 'steel', { at: [s * LINK_X, y, 0], turn: [0, Math.PI / 2, 0], worn: 1 })),
      place(box(0.09, 0.09, 0.09, 0), 'steelDark', { at: [s * LINK_X, -0.62, 0] }),
    );
  const barrel = works.bone(body);
  const ram = works.bone(body);
  for (const s of BOTH) {
    works.add(barrel, place(rod(0.036, 0.42, thin), 'blue', { at: [s * (LINK_X + 0.07), 0.21, 0], worn: 0.3 }));
    works.add(ram, place(rod(0.018, 0.6, 5), 'bright', { at: [s * (LINK_X + 0.07), -0.3, 0], worn: 1 }));
  }
  const elevators = works.bone(links);
  elevators.position.y = -LINK_M;
  works.add(elevators, ...BOTH.map((s) => place(box(0.16, 0.09, 0.1, 0.012), 'red', { at: [s * 0.22, 0.0, 0], worn: 0.7 })));
  // Two halves on a hinge at the back, their latch at the front.
  const halves = BOTH.map((s) => {
    const half = works.bone(elevators);
    half.position.set(0, 0, -0.15);
    const outline = [[0.07, -0.1], [0.15, -0.1], [0.165, -0.06], [0.165, 0.06], [0.15, 0.1], [0.07, 0.1], [0.07, -0.1]].map(([r, y]) => new THREE.Vector2(r, y));
    works.add(
      half,
      place(new THREE.LatheGeometry(outline, small ? 5 : 8, s > 0 ? 0 : Math.PI, Math.PI), 'red', { at: [0, 0, 0.15], worn: 0.45 }),
      place(box(0.07, 0.12, 0.05, 0), 'bright', { at: [s * 0.04, 0, 0.33] }),
    );
    return { half, s };
  });

  // --- The drilling line: one bone to a run, a metre of line stretched to fit
  const wire = (): THREE.Bone => {
    const b = works.bone(rig);
    works.add(b, place(rod(H.lineRadius, 1, small ? 4 : 6, H.lineRadius, true).translate(0, 0.5, 0), 'steelDark', { worn: 0.5 }));
    return b;
  };
  const falls = Array.from({ length: H.lines }, wire);
  const fast = wire();
  const dead = wire();

  // --- The service loop: power and hydraulics, from the mast's left side to the top drive
  const hung = Array.from({ length: RINGS }, () => works.bone(rig));
  works.hose(hung, [0, 0, 0], 0.052, small ? 5 : 8);
  works.hose(hung, [0.085, 0, 0.03], 0.03, small ? 4 : 6);

  const anchorY = size.topM * 0.62 + 2.4;
  const anchor = new THREE.Vector3(-size.halfAt(anchorY) + 0.12, anchorY, -0.45);
  works.add(rig, place(box(0.22, 0.3, 0.2, 0.02), 'steelDark', { at: [anchor.x - 0.02, anchor.y + 0.12, anchor.z] }));
  const plug = new THREE.Vector3(-0.66, 1.56, -0.36);

  // --- The drill string's top: the pipe from the table to the quill (a metre of it, stretched)
  const string = works.bone(rig);
  string.rotation.order = 'XZY'; // it turns about itself, then leans
  const pipe = works.bone(string);
  works.add(
    pipe,
    place(rod(0.057, 1, small ? 8 : 12, 0.057, true).translate(0, 0.5, 0), 'pipe', { worn: 0.3 }),
    place(box(0.02, 1, 0.012, 0).translate(0, 0.5, 0.054), 'bright'),
  );
  const joint = works.bone(string);
  works.add(
    joint,
    place(turned([[0.057, -0.62], [0.08, -0.55], [0.08, 0], [0.05, 0]], small ? 8 : 12), 'bright', { worn: 0.6 }),
    place(box(0.03, 0.4, 0.012, 0), 'yellow', { at: [0, -0.28, 0.078] }),
  );

  const mesh = works.build(kit);
  const group = new THREE.Group();
  group.name = 'hoist-gear';
  group.add(mesh);

  // --- Every frame ----------------------------------------------------------------
  const motion = new HoistMotion();
  const up = new THREE.Vector3(0, 1, 0);
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const along = new THREE.Vector3();
  /** Runs a wire from one point to another. */
  function run(bone: THREE.Bone, from: THREE.Vector3, to: THREE.Vector3): void {
    along.subVectors(to, from);
    const long = along.length();
    bone.position.copy(from);
    bone.quaternion.setFromUnitVectors(up, along.divideScalar(long));
    bone.scale.set(1, long, 1);
  }
  const drumZ = (D.frontZ + D.backZ) / 2;
  drum.position.set(dx, dy, drumZ);
  spool.position.copy(drum.position);
  discBlur.position.copy(drum.position);
  /** Swaps holes for a smooth band once they go by too fast to see (a wheel at 30 pictures a second would seem to turn backward). */
  function blur(sharp: THREE.Bone, smooth: THREE.Bone, radS: number): void {
    const fastNow = Math.abs(radS) > H.blurRadS;
    sharp.scale.setScalar(fastNow ? 1e-4 : 1);
    smooth.scale.setScalar(fastNow ? 1 : 1e-4);
  }
  let held: { tilt: number; closed: number } | null = null;
  let tiltNow: number | null = null;
  let grip = 0;
  // The loop's own length: just clear of the floor with the top drive at the table.
  const loopLong = anchor.y + (tuning.rig.stickUp + plug.y) - 2 * H.loopClearM;

  function hangLoop(q: number, look: HoistLook): void {
    a.copy(anchor);
    b.set(plug.x + look.shakeX, q + plug.y, plug.z);
    // Two legs joined by half a turn at the bottom.
    const half = Math.abs(b.x - a.x) / 2;
    const bottom = (a.y + b.y - loopLong) / 2 + half * 0.35 + look.loopHeave;
    const legA = Math.max(0.05, a.y - bottom - half);
    const legB = Math.max(0.05, b.y - bottom - half);
    const bend = Math.PI * half;
    const total = legA + bend + legB;
    const at = (s: number, out: THREE.Vector3): THREE.Vector3 => {
      let x: number;
      let y: number;
      if (s <= legA) {
        x = a.x;
        y = a.y - s;
      } else if (s <= legA + bend) {
        const t = (s - legA) / half;
        x = a.x + half - half * Math.cos(t);
        y = bottom + half - half * Math.sin(t);
      } else {
        x = b.x;
        y = bottom + half + (s - legA - bend);
      }
      // It swings from both ends, most at the bottom.
      const low = Math.max(0, 1 - (y - bottom) / Math.max(0.5, Math.min(legA, legB) + half));
      out.set(x + look.loopSwing * low * low, y, a.z + (b.z - a.z) * (s / total) + look.loopSwing * 0.4 * low * low);
      return out;
    };
    for (let i = 0; i < RINGS; i++) {
      // More rings round the bend than down the straight legs.
      const u = i / (RINGS - 1);
      const s = u < 0.2 ? (u / 0.2) * legA : u > 0.8 ? legA + bend + ((u - 0.8) / 0.2) * legB : legA + ((u - 0.2) / 0.6) * bend;
      const bone = hung[i]!;
      at(s, bone.position);
      at(Math.min(total, s + 0.02), along);
      at(Math.max(0, s - 0.02), a);
      bone.quaternion.setFromUnitVectors(up, along.sub(a).normalize());
      a.copy(anchor);
    }
  }

  return {
    group,
    elevatorAt(out) {
      return elevators.getWorldPosition(out);
    },
    mudHoseAt(out) {
      return body.localToWorld(out.set(mx, my, mz));
    },
    setLinks(tiltRad, closed = 0) {
      held = tiltRad === null ? null : { tilt: tiltRad, closed };
    },
    update(f, dt, still) {
      const look = motion.step(f, dt, still);
      const q = f.quillM - look.dipM;
      const travel = f.quillM - tuning.rig.stickUp;

      body.position.set(look.shakeX, q, look.shakeZ);
      body.rotation.y = look.twist;

      // The line is paid in and out by the drum; the sheaves turn with it (clockwise seen from the doghouse as the block climbs).
      const line = lineIn(travel);
      frontSheave.rotation.z = -travellingTurn(SHEAVES - 1, travel);
      crownFront.rotation.z = -crownTurn(SHEAVES, travel);
      drum.rotation.z = drumTurn(line);
      spool.rotation.z = drum.rotation.z;
      // The spool fattens as the line comes in.
      const full = H.drumRadius * (0.93 + 0.1 * (travel / Math.max(1, size.topM)));
      spool.scale.set(full, full, 1);
      const lineMps = f.blockMps * H.lines;
      blur(sheaveHoles, sheaveBlur, lineMps / H.sheaveRadius);
      blur(discHoles, discBlur, lineMps / H.drumRadius);

      // Falls: odd ones down the right of the sheaves, even ones down the left.
      const r = H.sheaveRadius;
      for (let n = 0; n < H.lines; n++) {
        const right = n % 2 === 0;
        const side = right ? 1 : -1;
        a.set(look.shakeX + side * r * 0.95, q + BLOCK_Y, zOf(n >> 1, SHEAVES));
        b.set(side * r * 0.95, crownY, zOf((n + 1) >> 1, SHEAVES + 1));
        run(falls[n]!, a, b);
      }
      // The fast line touches the drum's near side, where it lies across the drum.
      a.set(r * 0.95, crownY, zOf(SHEAVES, SHEAVES + 1));
      const toX = dx - a.x;
      const toY = dy - a.y;
      const far = Math.hypot(toX, toY);
      const lean = Math.atan2(toY, toX) - Math.asin(full / far);
      const reach = Math.sqrt(far * far - full * full);
      b.set(a.x + Math.cos(lean) * reach, a.y + Math.sin(lean) * reach, drumZ + (lineLay(line) * (drumLong - 0.08)) / 2);
      run(fast, a, b);
      a.set(-r * 0.95, crownY, zOf(0, SHEAVES + 1));
      b.set(...DEAD_ANCHOR);
      run(dead, a, b);

      // The quill and the string, clockwise from above.
      quill.rotation.y = -look.turn;
      string.rotation.y = -look.turn;
      const top = f.pipeTopM >= f.quillM - 1e-3 ? q : f.pipeTopM;
      pipe.scale.y = Math.max(0.01, top);
      joint.position.y = top;
      const shake = top === q ? 1 : 0;
      // The pipe leans with the top drive's shudder, held by the table at its foot.
      string.rotation.z = shake * -Math.atan2(look.shakeX, Math.max(1, q));
      string.rotation.x = shake * Math.atan2(look.shakeZ, Math.max(1, q));

      // The wrench's jaws.
      grip = still ? 0 : grip + ((f.gripping ? 1 : 0) - grip) * (1 - Math.exp(-dt * 9));
      for (const { jaw, s } of jaws) jaw.position.set(s * (0.15 - 0.055 * grip), -0.15, 0);

      // The links lean back out of the way, further as the top drive nears the
      // table (they would foul the floor), and hang straight to take a stand.
      const low = 1 - Math.min(1, Math.max(0, (f.quillM - H.linkLowM) / (H.linkClearM - H.linkLowM)));
      const lean0 = H.linkRest + (H.linkTable - H.linkRest) * ease(low);
      const want = held ? held.tilt : -lean0 * (1 - ease(f.elevator));
      // Once they hold a pipe from the V-door they go exactly where it is, with no swing of their own.
      const holding = held !== null && held.closed > 0;
      tiltNow = tiltNow === null || still || holding ? want : tiltNow + (want - tiltNow) * (1 - Math.exp(-dt * H.linkEase));
      const tilt = tiltNow + (holding ? 0 : 1) * look.linkSwing * (0.35 + 0.65 * Math.min(1, Math.abs(tiltNow)));
      links.rotation.x = tilt;
      // The elevators hang from the links' feet, so they stay level (nearly: their pins are stiff).
      elevators.rotation.x = -tilt * 0.85 + look.linkSwing * 0.5;
      const closed = held ? held.closed : ease(f.elevator);
      for (const { half, s } of halves) half.rotation.y = s * (1 - closed) * H.elevatorOpenRad;
      // The tilt rams, from the bonnet to a third of the way down the links.
      const footY = EAR_Y - Math.cos(tilt) * 0.62;
      const footZ = -Math.sin(tilt) * 0.62;
      const baseY = 0.78;
      const baseZ = 0.2;
      const ramTilt = Math.atan2(-(footZ - baseZ), -(footY - baseY));
      barrel.position.set(0, baseY, baseZ);
      barrel.rotation.x = ramTilt + Math.PI;
      ram.position.set(0, footY, footZ);
      ram.rotation.x = ramTilt + Math.PI;

      hangLoop(q, look);
      return look;
    },
  };
}
