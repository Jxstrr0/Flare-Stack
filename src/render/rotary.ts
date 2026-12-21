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
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import tuning from '../data/tuning/render.json';
import type { AddShadow } from './shadows';
import { ease, type FloorWork } from './pose';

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

export function createRotary(colours: { steel: string; toolJoint: string; derrick: string }): Rotary {
  const { own, lambert, dispose } = parts();
  const group = new THREE.Group();
  group.name = 'rotary';

  // The turntable, flush on the housing, with a yellow lock lever on its rim.
  const table = new THREE.Mesh(own(new THREE.CylinderGeometry(T.tableRadius, T.tableRadius, T.tableThick, 32)), lambert(colours.steel));
  table.position.y = T.tableTop - T.tableThick / 2 + 0.002;
  const lock = new THREE.Mesh(own(new THREE.BoxGeometry(0.08, 0.06, 0.3)), lambert(colours.derrick));
  lock.position.set(T.tableRadius + 0.02, T.tableTop + 0.02, 0.25);

  // The master bushing: a square insert with a tapered bowl down its middle.
  const bushingGeometry = own(new THREE.BoxGeometry(T.bushingSize, T.bushingHeight, T.bushingSize));
  const bushing = new THREE.Mesh(bushingGeometry, lambert(colours.toolJoint));
  bushing.position.y = T.tableTop + T.bushingHeight / 2;
  const bowl = new THREE.Mesh(
    own(new THREE.CylinderGeometry(T.bowlRadius, T.bowlRadius * 0.7, T.bushingHeight + 0.01, 20, 1, true)),
    own(new THREE.MeshLambertMaterial({ color: new THREE.Color('#15191e'), side: THREE.DoubleSide })),
  );
  bowl.position.y = bushing.position.y;
  group.add(table, lock, bushing, bowl);

  // Three slip segments round the pipe, each with a bent handle out and up,
  // merged into one mesh: they're carried as a set.
  const pieces: THREE.BufferGeometry[] = [];
  const gap = 0.22;
  // Each segment is a hollow wedge turned from its outline (bore, then the
  // tapered back that sits in the bowl), so its top shows the grip, not a
  // solid cap.
  const outline = [
    new THREE.Vector2(T.pipeGrip, -0.05),
    new THREE.Vector2(T.slipsRadius * 0.68, -0.05),
    new THREE.Vector2(T.slipsRadius, T.slipsHeight - 0.05),
    new THREE.Vector2(T.pipeGrip, T.slipsHeight - 0.05),
    new THREE.Vector2(T.pipeGrip, -0.05),
  ];
  for (let i = 0; i < 3; i++) {
    const start = (i * 2 * Math.PI) / 3 + gap / 2 + SLIPS_TURN;
    const sweep = (2 * Math.PI) / 3 - gap;
    const seg = new THREE.LatheGeometry(outline, 6, start, sweep);
    pieces.push(seg.toNonIndexed());
    const mid = start + sweep / 2;
    // three's lathe sweeps from +z towards +x: sin for x, cos for z.
    const ox = Math.sin(mid);
    const oz = Math.cos(mid);
    // The handle: a short bar out from the top, bent up into a grip.
    const bar = new THREE.CylinderGeometry(0.014, 0.014, T.handleM, 5);
    bar.rotateX(Math.PI / 2 - HANDLE_RISE);
    bar.translate(0, Math.sin(HANDLE_RISE) * T.handleM * 0.5, (Math.cos(HANDLE_RISE) * T.handleM) / 2);
    const grip = new THREE.CylinderGeometry(0.016, 0.016, GRIP_M, 5);
    grip.translate(0, Math.sin(HANDLE_RISE) * T.handleM + GRIP_M / 2, T.handleM * Math.cos(HANDLE_RISE));
    for (const g of [bar, grip]) {
      g.rotateY(mid);
      g.translate(ox * HANDLE_OUT_M, HANDLE_UP_M, oz * HANDLE_OUT_M);
      pieces.push(g.toNonIndexed());
    }
    for (const g of [seg, bar, grip]) g.dispose();
  }
  const slipsGeometry = own(mergeGeometries(pieces));
  for (const p of pieces) p.dispose();
  const slipsMaterial = lambert(colours.toolJoint);
  slipsMaterial.side = THREE.DoubleSide; // the wedges' cut faces are open
  const slips = new THREE.Mesh(slipsGeometry, slipsMaterial);
  group.add(slips);

  return {
    group,
    update(set) {
      const p = slipsPlace(set);
      slips.position.set(p.x, p.y, 0);
      slips.rotation.z = p.tilt;
    },
    dispose,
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

/** How far back the links lean while drilling, radians (their foot swings toward the doghouse). */
const LINK_LEAN = 1.0;
/** Link length, m, and where they hang from under the top drive. */
const LINK_M = 1.5;
const EAR_Y = 0.5;

export function createFloorTools(
  colours: { steel: string; toolJoint: string; drawworks: string; machine: string },
  lineTopY: number,
): FloorTools {
  const { own, lambert, dispose } = parts();
  const box = (w: number, h: number, d: number, m: THREE.Material): THREE.Mesh => new THREE.Mesh(own(new THREE.BoxGeometry(w, h, d)), m);
  const steel = lambert(colours.steel);
  const jaws = lambert(colours.toolJoint);
  const tongPaint = lambert(colours.drawworks);
  const machine = lambert(colours.machine);
  const lineMat = lambert('#20252b');

  const group = new THREE.Group();
  group.name = 'floor-tools';

  // A thin line from a point to another (a cylinder one metre tall, scaled).
  const lineGeometry = own(new THREE.CylinderGeometry(0.012, 0.012, 1, 4));
  lineGeometry.translate(0, 0.5, 0);
  const up = new THREE.Vector3(0, 1, 0);
  const along = new THREE.Vector3();
  function stretch(line: THREE.Mesh, from: THREE.Vector3, to: THREE.Vector3): void {
    along.subVectors(to, from);
    const length = along.length();
    line.position.copy(from);
    line.quaternion.setFromUnitVectors(up, along.normalize());
    line.scale.set(1, Math.max(0.01, length), 1);
  }

  // --- The hand tongs: each tong's origin is its jaws; the arm runs out along +x to the handle.
  const headGeometry = own(new THREE.BoxGeometry(0.36, 0.24, 0.28));
  const armGeometry = own(new THREE.BoxGeometry(1.0, 0.16, 0.2));
  const handleGeometry = own(new THREE.CylinderGeometry(0.03, 0.03, 0.5, 6));
  function makeTong(): THREE.Group {
    const tong = new THREE.Group();
    const head = new THREE.Mesh(headGeometry, jaws);
    head.position.x = 0.1;
    const arm = new THREE.Mesh(armGeometry, tongPaint);
    arm.position.x = 0.75;
    const handle = new THREE.Mesh(handleGeometry, steel);
    handle.rotation.x = Math.PI / 2;
    handle.position.x = TOOLS.tongHandleM;
    tong.add(head, arm, handle);
    return tong;
  }
  const [parkX, parkZ] = TOOLS.tongPark as [number, number];
  const tongs = (Object.keys(TONGS) as (keyof typeof TONGS)[]).map((id) => {
    const tong = makeTong();
    const line = new THREE.Mesh(lineGeometry, lineMat);
    group.add(tong, line);
    // Hung from the mast over the middle of its arm's way in and out.
    return { id, tong, line, top: new THREE.Vector3(TONGS[id].side * parkX * 1.2, lineTopY, parkZ * 1.2) };
  });
  const hang = new THREE.Vector3();

  // --- The iron roughneck
  const roughneck = new THREE.Group();
  roughneck.visible = false;
  const [rnX, rnZ] = TOOLS.roughneckPark as [number, number];
  const pedestal = box(0.6, 1.3, 0.6, machine);
  pedestal.position.set(rnX, 0.65, rnZ);
  const rnHead = new THREE.Group();
  const frame = box(0.5, 1.0, 0.7, machine);
  frame.position.set(0.2, 0, 0);
  const rollerGeometry = own(new THREE.CylinderGeometry(0.09, 0.09, 0.32, 10));
  for (const dz of [-0.15, 0.15]) {
    const roller = new THREE.Mesh(rollerGeometry, steel);
    roller.position.set(-0.1, 0.25, dz);
    rnHead.add(roller);
  }
  const wrench = box(0.42, 0.18, 0.42, jaws);
  wrench.position.set(-0.05, -0.2, 0);
  rnHead.add(frame, wrench);
  const rnArm = box(1, 0.2, 0.26, machine);
  roughneck.add(pedestal, rnHead, rnArm);
  group.add(roughneck);
  const rnAngle = armAngle(rnX, rnZ);
  const rnHome = new THREE.Vector3(rnX, 0, rnZ).multiplyScalar(0.7);
  const rnHeadY = (TOOLS.tongLeadY + TOOLS.tongBackupY) / 2;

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
  const ears = box(0.94, 0.1, 0.14, steel);
  ears.position.y = -LINK_M + 0.05;
  const latch = box(0.14, 0.12, 0.12, jaws);
  latch.position.set(0, -LINK_M, 0.2);
  elevators.add(ring, ears, latch);

  return {
    group,
    elevators,
    update(work, hasRoughneck) {
      // The hand tongs come in only when they do the work; where the rig
      // has the roughneck they stay parked on their lines.
      roughneck.visible = hasRoughneck;
      const r = work.tongs ? work.reach : 0;
      for (const t of tongs) {
        const p = tongPlace(t.id, r, work.torque);
        const y = TONGS[t.id].y;
        t.tong.position.set(p.x, y, p.z);
        t.tong.rotation.y = p.angle;
        hang.set(p.x + Math.cos(p.angle) * 0.6, y + 0.1, p.z - Math.sin(p.angle) * 0.6);
        stretch(t.line, hang, t.top);
      }
      if (hasRoughneck) {
        const reach = work.tongs ? 0 : work.reach;
        rnHead.position.set(rnHome.x * (1 - reach), rnHeadY, rnHome.z * (1 - reach));
        rnHead.rotation.y = rnAngle;
        wrench.rotation.y = 0.4 * work.torque;
        // The arm from the pedestal's top to the back of the head.
        const toX = rnHead.position.x + Math.cos(rnAngle) * 0.4;
        const toZ = rnHead.position.z - Math.sin(rnAngle) * 0.4;
        rnArm.position.set((rnX + toX) / 2, tuning.rig.stickUp + 0.2, (rnZ + toZ) / 2);
        rnArm.rotation.y = armAngle(toX - rnX, toZ - rnZ);
        rnArm.scale.x = Math.max(0.05, Math.hypot(toX - rnX, toZ - rnZ));
      }
      // The links lean back clear of the pipe while drilling and hang
      // straight with the elevators latched round the stand.
      elevators.rotation.x = -LINK_LEAN * (1 - ease(work.elevator));
      latch.position.z = 0.2 - 0.1 * work.elevator;
    },
    shadows(add) {
      const dark = tuning.shadows.contactDark;
      for (const t of tongs) add(t.tong.position.x, 0, t.tong.position.z, 0.35, 0.05, 0.1, t.tong.rotation.y, dark * 0.5);
      if (!roughneck.visible) return;
      add(rnX, 0, rnZ, 0.25, 0.25, 0.15, 0, dark);
      add(rnHead.position.x, 0, rnHead.position.z, 0.2, 0.25, 0.15, rnAngle, dark * 0.7);
    },
    dispose,
  };
}
