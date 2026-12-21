// The rotary table at the well centre: the turntable, the master bushing
// with its bowl, and the three-piece slips the crew sets in that bowl to
// hold the pipe while a connection is made or a stand is tripped (Kelbo,
// 19 Dec 2026: "what about the rotary itself on the floor?").
//
// Every rig in the game has a top drive, so, as on a real top-drive rig,
// the table does not turn while drilling: the top drive turns the pipe, and
// the pipe is what you see turning in the table. The slips sit in the bowl
// while they are set and stand on the table beside the pipe while drilling.
// The rig kit's bake has the table's housing under it (land.py, `floor`).
//
// The floor tools live here too (createFloorTools, at the end): the hand
// tongs, the iron roughneck and the elevators the crew works at the table.
//
// Numbers are in render.json `rotary` and `floorTools`. The pure part
// (slipsPlace) is tested.

import * as THREE from 'three';
import tuning from '../data/tuning/render.json';
import type { AddShadow } from './shadows';
import { ease, type FloorWork } from './pose';
import { box, place, plate, rod, tube, turned, type MachineKit, type Surface } from './machine';
import { createRoughneck } from './roughneck';
import { Steelwork, linkAt, turnAbout } from './steelwork';

const T = tuning.rotary;

export interface Rotary {
  readonly group: THREE.Group;
  /** Each frame: how far the slips are from standing on the table (0) to seated in the bowl (1). */
  update(slips: number): void;
  dispose(): void;
}

/**
 * Where the slips are when `t` of the way from standing on the table (0)
 * to seated in the bowl (1): lifted clear in an arc on the way.
 */
export function slipsPlace(t: number): { x: number; y: number; tilt: number } {
  const e = Math.min(1, Math.max(0, t));
  const seatY = T.tableTop + T.bushingHeight;
  return {
    x: T.parkX * (1 - e),
    y: seatY + Math.sin(e * Math.PI) * T.liftM,
    tilt: T.parkTilt * (1 - e),
  };
}

/** The turn of the three segments about the pipe: two handles to the slips hand's side (+x), one away. */
const SLIPS_TURN = -Math.PI / 6;
/** The handles rise this steeply from the segments before they bend up into the grips, radians. */
const HANDLE_RISE = 0.8;
const GRIP_M = 0.12;
/** Where on a segment its handle is fixed: out from the pipe, and up. */
const HANDLE_OUT_M = T.slipsRadius * 0.9;
const HANDLE_UP_M = T.slipsHeight - 0.1;

/**
 * The middles of the two grips the slips hand holds (the left at +z, the
 * right at -z: they face the pipe from +x), with the slips `t` of the way
 * from the table to the bowl.
 */
export function slipsGrips(t: number, left: THREE.Vector3, right: THREE.Vector3): void {
  const p = slipsPlace(t);
  const r = HANDLE_OUT_M + T.handleM * Math.cos(HANDLE_RISE);
  const y = HANDLE_UP_M + Math.sin(HANDLE_RISE) * T.handleM + GRIP_M / 2;
  const x = r * Math.sin(Math.PI / 3 + SLIPS_TURN);
  const z = r * Math.cos(Math.PI / 3 + SLIPS_TURN);
  const cos = Math.cos(p.tilt);
  const sin = Math.sin(p.tilt);
  left.set(p.x + x * cos - y * sin, p.y + x * sin + y * cos, z);
  right.set(left.x, left.y, -z);
}

/** Keeps what a builder makes, so its dispose() frees it all, with a material shorthand. */
function parts(): { own: <X extends { dispose(): void }>(x: X) => X; lambert: (hex: string) => THREE.MeshLambertMaterial; dispose: () => void } {
  const owned: { dispose(): void }[] = [];
  const own = <X extends { dispose(): void }>(x: X): X => {
    owned.push(x);
    return x;
  };
  const lambert = (hex: string): THREE.MeshLambertMaterial => own(new THREE.MeshLambertMaterial({ color: new THREE.Color(hex) }));
  return { own, lambert, dispose: () => owned.forEach((o) => o.dispose()) };
}

/** How far the far segment folds back to let the pipe in, radians, and the last part of the way over which it swings shut. */
const FAR_OPEN = 2.3;
const FAR_SHUTS = 0.15;
/** The three segments' middles, as angles about the pipe (0 is +z, a quarter turn +x): the slips hand's two, then the far one. */
const SEGMENTS = [Math.PI / 3 + SLIPS_TURN, Math.PI + SLIPS_TURN, (5 * Math.PI) / 3 + SLIPS_TURN];

/** One slips segment and its handle. The far one's handle lies low, under the iron roughneck's jaws. */
function slipsSegment(mid: number, rise: number): THREE.BufferGeometry[] {
  const half = Math.PI / 3 - 0.05;
  const [top, bottom] = [T.slipsHeight - 0.05, -0.05];
  const seat = T.slipsRadius * 0.68;
  // Outside bottom to top, over the shoulder, and down the bore.
  const outline: [number, number][] = [[T.pipeGrip, bottom], [seat, bottom], [T.slipsRadius * 0.95, top - 0.07], [T.slipsRadius, top - 0.06], [T.slipsRadius, top - 0.012], [T.slipsRadius - 0.012, top], [T.pipeGrip, top]];
  const v2 = outline.map((p) => new THREE.Vector2(...p));
  // three's lathe sweeps from +z towards +x: sin for x, cos for z.
  const back = v2.slice(1).map((to, i) => place(new THREE.LatheGeometry([v2[i]!, to], 5, mid - half, half * 2), 'steelDark', { worn: 0.5 }));
  const dies = place(new THREE.LatheGeometry([v2[6]!, v2[0]!], 5, mid - half, half * 2), 'bright', { worn: 1 });
  // The cut ends, a thin plate each.
  const ends = [-1, 1].map((s) => place(plate(outline, 0.003), 'steel', { worn: 0.6 }).rotateY(mid + s * (half - 0.005) - Math.PI / 2));
  // The handle: a short bar out from the top, bent up into a grip.
  const long = T.handleM;
  const lean = Math.PI / 2 - rise;
  const [up, out] = [Math.sin(rise) * long, Math.cos(rise) * long];
  const at = (y: number, r: number): [number, number, number] => [0, HANDLE_UP_M + y, HANDLE_OUT_M + r];
  const low = rise < HANDLE_RISE;
  const handle = [
    place(rod(0.014, long, 6, 0.014, true), 'yellow', { at: at(up / 2, out / 2), turn: [lean, 0, 0], worn: 0.4 }),
    place(rod(0.017, low ? GRIP_M * 0.6 : GRIP_M, 6), 'bright', { at: at(up + (low ? 0.03 : GRIP_M / 2), out), worn: 0.5 }),
    place(box(0.07, 0.06, 0.05, 0), 'steel', { at: at(-0.01, 0.01), worn: 0.6 }),
  ].map((g) => g.rotateY(mid));
  return [...back, dies, ...ends, ...handle];
}

export function createRotary(kit: MachineKit): Rotary {
  const group = new THREE.Group();
  group.name = 'rotary';
  const top = T.tableTop + 0.002;
  const bushTop = T.tableTop + T.bushingHeight;
  const half = T.bushingSize / 2;
  const pieces: THREE.BufferGeometry[] = [
    // The turntable, flush on the housing: a worn walking face, a raised rim,
    // and the dark gap of the oil seal round it.
    place(turned([[T.tableRadius + 0.045, top - 0.03], [T.tableRadius + 0.045, top + 0.004], [T.tableRadius + 0.012, top + 0.004]], 32), 'grease'),
    place(turned([[T.tableRadius + 0.012, top - 0.02], [T.tableRadius + 0.012, top + 0.01], [T.tableRadius - 0.05, top + 0.01], [T.tableRadius - 0.06, top]], 32), 'steel', { worn: 0.8 }),
    place(turned([[T.tableRadius - 0.06, top], [half, top]], 32), 'steelDark', { worn: 0.3 }),
  ];
  for (let i = 0; i < 12; i++) {
    const a = ((i + 0.5) / 12) * Math.PI * 2;
    // Cleats for boots to grip, and the rim's bolts.
    pieces.push(place(box(0.2, 0.008, 0.022, 0), 'steel', { at: [Math.cos(a) * 0.51, top + 0.003, Math.sin(a) * 0.51], turn: [0, -a, 0], worn: 1 }));
    pieces.push(place(rod(0.014, 0.014, 6), 'bright', { at: [Math.cos(a + 0.26) * (T.tableRadius - 0.025), top + 0.013, Math.sin(a + 0.26) * (T.tableRadius - 0.025)], worn: 0.6 }));
  }
  // The table's lock, on its rim.
  pieces.push(
    place(box(0.1, 0.05, 0.16, 0), 'steel', { at: [T.tableRadius + 0.08, T.tableTop + 0.02, 0.25] }),
    place(box(0.06, 0.035, 0.3, 0.008), 'yellow', { at: [T.tableRadius + 0.05, T.tableTop + 0.06, 0.25], turn: [0, 0.12, 0], worn: 0.4 }),
  );
  // The master bushing: a square insert split in two, each half with its
  // lifting pockets, and the tapered bowl down its middle.
  for (const s of [-1, 1]) {
    const edge: [number, number][] = [[s * 0.004, half], [s * half, half], [s * half, -half], [s * 0.004, -half]];
    for (let i = 0; i <= 8; i++) {
      const a = -Math.PI / 2 + (i / 8) * Math.PI;
      edge.push([s * Math.max(0.004, Math.cos(a) * T.bowlRadius), Math.sin(a) * T.bowlRadius]);
    }
    if (s > 0) edge.reverse();
    pieces.push(place(plate(edge, T.bushingHeight), 'steel', { at: [0, T.tableTop + T.bushingHeight / 2, 0], turn: [-Math.PI / 2, 0, 0], worn: 0.7 }));
    for (const z of [-1, 1]) pieces.push(place(rod(0.022, 0.004, 8), 'dark', { at: [s * (half - 0.05), bushTop + 0.001, z * (half - 0.05)] }));
  }
  // The bowl's own wall, seen from inside (its outline runs down). The baked
  // housing closes it off at the table, so the depth below is only drawn dark.
  pieces.push(
    place(turned([[T.bowlRadius, bushTop], [T.bowlRadius * 0.92, T.tableTop + 0.004]], 16), 'steel', { shade: 0.3, worn: 1 }),
    place(new THREE.CircleGeometry(T.bowlRadius, 16), 'grease', { at: [0, T.tableTop + 0.005, 0], turn: [-Math.PI / 2, 0, 0], shade: 0.85 }),
  );
  group.add(kit.mesh(pieces));

  // The slips: the two segments the slips hand carries, hinged together, and
  // the far one on its own hinge, folded back until the pipe is inside.
  const work = new Steelwork(2);
  work.add(0, ...slipsSegment(SEGMENTS[0]!, HANDLE_RISE), ...slipsSegment(SEGMENTS[1]!, HANDLE_RISE));
  work.add(1, ...slipsSegment(SEGMENTS[2]!, 0.12));
  const pin = (angle: number): THREE.Vector3 => new THREE.Vector3(Math.sin(angle), 0, Math.cos(angle)).multiplyScalar(T.slipsRadius * 0.97);
  const hinge = pin(SEGMENTS[1]! + Math.PI / 3);
  for (const at of [hinge, pin((SEGMENTS[0]! + SEGMENTS[1]!) / 2)]) work.add(0, place(rod(0.014, 0.1, 6), 'bright', { at: [at.x, T.slipsHeight - 0.09, at.z], worn: 0.5 }));
  const slips = work.build(kit.material);
  group.add(slips.mesh);

  return {
    group,
    update(set) {
      const p = slipsPlace(set);
      slips.mesh.position.set(p.x, p.y, 0);
      slips.mesh.rotation.z = p.tilt;
      turnAbout(slips.parts[1]!, hinge, 'y', -FAR_OPEN * ease(Math.min(1, (1 - set) / FAR_SHUTS)));
      slips.moved();
    },
    dispose: slips.dispose,
  };
}

// --- The floor tools ---------------------------------------------------------
// Built by the game so they can move: the hand tongs (a lead tong and a
// backup tong, each hung on its line up the mast and parked either side of
// the rotary table), the iron roughneck (only on rigs that have bought it,
// parked on its pedestal at the side of the floor), and the elevators
// hanging under the top drive on their two links. What they do each frame
// comes from the floor work in pose.ts; this only draws it.

const TOOLS = tuning.floorTools;

export interface FloorTools {
  /** The tongs and the roughneck, on the rig floor (well centre at 0, 0, 0). */
  readonly group: THREE.Group;
  /** The links and elevators: add to the top drive's group, under the quill. */
  readonly elevators: THREE.Group;
  /** Each frame: what the crew is doing, and whether this rig has the iron roughneck. */
  update(work: FloorWork, roughneck: boolean): void;
  /** Adds their shadows on the floor (shadows.ts). */
  shadows(add: AddShadow): void;
  dispose(): void;
}

/**
 * The angle (about the vertical) that points a part's +x arm from the well
 * centre toward (x, z): three.js turns +x toward -z for a positive angle.
 */
export function armAngle(x: number, z: number): number {
  return Math.atan2(-z, x);
}

/** The hand tongs, lead and backup: which side of the pipe they park and work on, and how high. The lead one turns for torque. */
export const TONGS = {
  leadTong: { side: -1, y: TOOLS.tongLeadY, turns: true },
  backupTong: { side: 1, y: TOOLS.tongBackupY, turns: false },
} as const;

/**
 * Where a hand tong is: its jaws (x, z) and the angle its arm points out at,
 * `reach` of the way from its park spot to the pipe and `torque` through its
 * pull. It slides in along its own arm, so its hand walks straight in too.
 */
export function tongPlace(id: keyof typeof TONGS, reach: number, torque: number): { x: number; z: number; angle: number } {
  const { side, turns } = TONGS[id];
  const [px, pz] = TOOLS.tongPark as [number, number];
  // Making a joint up turns it clockwise seen from above.
  return { x: side * px * (1 - reach), z: pz * (1 - reach), angle: armAngle(side * px, pz) - (turns ? TOOLS.tongTurnRad * torque : 0) };
}

/** What moves on a hand tong: its body, its two jaws and the line it hangs on. */
const TONG_PARTS = 4;
/** The jaws' hinge (the +z one's; the other mirrors it), how far they swing open, and where the line holds the tong. */
const JAW_PIN = new THREE.Vector3(0.03, 0, 0.17);
const JAW_SWING = 0.95;
const BAIL = new THREE.Vector3(0.6, 0.17, 0);

/** An arc of steel round the pipe, `from` to `to` radians from the arm, as an outline to cut a plate to. */
function arc(from: number, to: number, inner: number, outer: number, steps: number): [number, number][] {
  const on = (r: number, f: number): [number, number] => [Math.cos(from + (to - from) * f) * r, Math.sin(from + (to - from) * f) * r];
  const line = Array.from({ length: steps + 1 }, (_, i) => i / steps);
  return [...line.map((f) => on(outer, f)), ...line.reverse().map((f) => on(inner, f))];
}

/** One hand tong: its jaws round the origin, its lever out along +x to the crossbar the floorhand pushes. */
function addTong(work: Steelwork, first: number): void {
  const [body, jawL, jawR, line] = [first, first + 1, first + 2, first + 3] as const;
  const flat = (outline: [number, number][], thick: number, y: number, surface: Surface, worn = 0.25): THREE.BufferGeometry =>
    place(plate(outline, thick), surface, { at: [0, y, 0], turn: [-Math.PI / 2, 0, 0], worn });
  const r = TOOLS.jointRadius;
  const end = TOOLS.tongHandleM;
  // The head: a heavy crescent on the lever's side of the pipe, its wear plates and its dies.
  work.add(body, flat(arc(-1.45, 1.45, r + 0.035, 0.215, 8), 0.13, 0, 'blue'), flat(arc(-1.2, 1.2, r + 0.045, 0.19, 6), 0.155, 0, 'steelDark'));
  for (const a of [-0.8, 0.8]) work.add(body, place(box(0.036, 0.11, 0.07, 0), 'bright', { at: [Math.cos(a) * (r + 0.02), 0, Math.sin(a) * (r + 0.02)], turn: [0, -a, 0], worn: 1 }));
  // The lever: a deep web that tapers to the crossbar, with a flange above and below.
  const web: [number, number][] = [[0.17, -0.065], [end - 0.06, -0.035], [end + 0.03, -0.035], [end + 0.03, 0.035], [end - 0.06, 0.035], [0.17, 0.065]];
  work.add(body, place(plate(web, 0.03), 'blue', { worn: 0.15 }));
  const lean = 0.03 / (end - 0.2);
  for (const s of [-1, 1]) work.add(body, place(box(end - 0.2, 0.014, 0.085, 0), 'blue', { at: [(end + 0.1) / 2, s * 0.053, 0], turn: [0, 0, -s * lean], worn: 0.35 }));
  // The crossbar, polished where hands hold it, and the eye for the snub line.
  work.add(body, place(rod(0.024, 0.5, 8), 'bright', { at: [end, 0, 0], turn: [Math.PI / 2, 0, 0], worn: 0.8 }), place(rod(0.036, 0.07, 8), 'steel', { at: [end, 0, 0], turn: [Math.PI / 2, 0, 0] }));
  work.add(body, place(turned([[0.02, -0.012], [0.045, -0.012], [0.045, 0.012], [0.02, 0.012], [0.02, -0.012]], 8), 'steel', { at: [end + 0.07, 0, 0], worn: 0.6 }));
  // The bail it hangs by, and the line.
  work.add(body, place(tube([[0.32, 0.05, 0], [0.42, 0.13, 0], [BAIL.x, BAIL.y - 0.015, 0], [0.78, 0.12, 0], [0.88, 0.04, 0]], 0.017, 10, 5), 'steel', { worn: 0.3 }));
  work.add(line, place(rod(0.011, 1, 5, 0.011, true), 'dark', { at: [0.5, 0, 0], turn: [0, 0, -Math.PI / 2] }));
  // The jaws, hinged either side, each with a die.
  for (const [jaw, s] of [[jawL, 1], [jawR, -1]] as const) {
    const shape = arc(1.5, 2.95, r + 0.03, 0.2, 6).map(([x, z]): [number, number] => [x, -s * z]);
    if (s > 0) shape.reverse();
    work.add(jaw, flat(shape, 0.1, 0, 'steel', 0.5), place(rod(0.024, 0.18, 8), 'bright', { at: [JAW_PIN.x, 0, s * JAW_PIN.z] }));
    const a = 2.4;
    work.add(jaw, place(box(0.034, 0.09, 0.06, 0), 'bright', { at: [Math.cos(a) * (r + 0.018), 0, s * Math.sin(a) * (r + 0.018)], turn: [0, -s * a, 0], worn: 1 }));
  }
}

/** How far back the links lean while drilling, radians (their foot swings toward the doghouse). */
const LINK_LEAN = 1.0;
/** Link length, m, and where they hang from under the top drive. */
const LINK_M = 1.5;
const EAR_Y = 0.5;

export function createFloorTools(
  colours: { steel: string; toolJoint: string },
  lineTopY: number,
  kit: MachineKit,
): FloorTools {
  const { own, lambert, dispose } = parts();
  const block = (w: number, h: number, d: number, m: THREE.Material): THREE.Mesh => new THREE.Mesh(own(new THREE.BoxGeometry(w, h, d)), m);
  const steel = lambert(colours.steel);
  const jaws = lambert(colours.toolJoint);

  const group = new THREE.Group();
  group.name = 'floor-tools';

  // --- The hand tongs, both in one mesh.
  const ids = Object.keys(TONGS) as (keyof typeof TONGS)[];
  const [parkX, parkZ] = TOOLS.tongPark as [number, number];
  const work = new Steelwork(ids.length * TONG_PARTS);
  ids.forEach((_, i) => addTong(work, i * TONG_PARTS));
  const tongs = work.build(kit.material);
  group.add(tongs.mesh);
  const partsOf = ids.map((_, i) => tongs.parts.slice(i * TONG_PARTS, (i + 1) * TONG_PARTS) as [THREE.Matrix4, THREE.Matrix4, THREE.Matrix4, THREE.Matrix4]);
  const at = ids.map(() => ({ x: 0, z: 0, angle: 0 }));
  const local = new THREE.Matrix4();
  const hang = new THREE.Vector3();
  // Hung from the mast over the middle of its arm's way in and out.
  const tops = ids.map((id) => new THREE.Vector3(TONGS[id].side * parkX * 1.2, lineTopY, parkZ * 1.2));

  // --- The iron roughneck (roughneck.ts)
  const roughneck = own(createRoughneck(kit));
  roughneck.group.visible = false;
  group.add(roughneck.group);

  // --- The elevators under the top drive
  const elevators = new THREE.Group();
  elevators.name = 'elevators';
  elevators.position.y = EAR_Y;
  const linkGeometry = own(new THREE.CylinderGeometry(0.035, 0.035, LINK_M, 6));
  for (const x of [-0.42, 0.42]) {
    const link = new THREE.Mesh(linkGeometry, steel);
    link.position.set(x, -LINK_M / 2, 0);
    elevators.add(link);
  }
  const ring = new THREE.Mesh(own(new THREE.TorusGeometry(0.16, 0.06, 6, 16)), steel);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = -LINK_M;
  const ears = block(0.94, 0.1, 0.14, steel);
  ears.position.y = -LINK_M + 0.05;
  const latch = block(0.14, 0.12, 0.12, jaws);
  latch.position.set(0, -LINK_M, 0.2);
  elevators.add(ring, ears, latch);

  return {
    group,
    elevators,
    update(work, hasRoughneck) {
      // A rig with the roughneck has its hand tongs put away.
      roughneck.group.visible = hasRoughneck;
      tongs.mesh.visible = !hasRoughneck;
      if (!hasRoughneck) {
        const r = work.tongs ? work.reach : 0;
        ids.forEach((id, i) => {
          const p = (at[i] = tongPlace(id, r, work.torque));
          const [body, jawL, jawR, line] = partsOf[i]!;
          body.makeRotationY(p.angle).setPosition(p.x, TONGS[id].y, p.z);
          // The jaws swing shut on the pipe over the last of the way in.
          const open = JAW_SWING * (1 - ease(Math.max(0, (r - 0.85) / 0.15)));
          jawL.multiplyMatrices(body, turnAbout(local, JAW_PIN, 'y', open));
          jawR.multiplyMatrices(body, turnAbout(local, hang.set(JAW_PIN.x, 0, -JAW_PIN.z), 'y', -open));
          hang.copy(BAIL).applyMatrix4(body);
          linkAt(line, hang, tops[i]!).multiply(local.makeScale(hang.distanceTo(tops[i]!), 1, 1));
        });
        tongs.moved();
      }
      if (hasRoughneck) roughneck.update(work.roughneck);
      // The links lean back clear of the pipe while drilling and hang
      // straight with the elevators latched round the stand.
      elevators.rotation.x = -LINK_LEAN * (1 - ease(work.elevator));
      latch.position.z = 0.2 - 0.1 * work.elevator;
    },
    shadows(add) {
      const dark = tuning.shadows.contactDark;
      if (roughneck.group.visible) roughneck.shadows(add);
      else for (const t of at) add(t.x, 0, t.z, 0.35, 0.05, 0.1, t.angle, dark * 0.5);
    },
    dispose,
  };
}
