// The tools the floor crew uses at a connection, built by the game so they
// can move: the hand tongs (a lead tong and a backup tong, each hung on its
// line up the mast and parked either side of the rotary table), the iron
// roughneck (only on rigs that have bought it, parked on its pedestal at
// the side of the floor), and the elevators hanging under the top drive on
// their two links.
//
// What they do each frame comes from src/render/floorwork.ts; this file only
// draws it. Numbers are in render.json `floorTools`.

import * as THREE from 'three';
import tuning from '../data/tuning/render.json';
import type { FloorWork } from './floorwork';

const T = tuning.floorTools;
const R = tuning.rig;

export interface FloorTools {
  /** The tongs and the roughneck, on the rig floor (well centre at 0, 0, 0). */
  readonly group: THREE.Group;
  /** The links and elevators: add to the top drive's group, under the quill. */
  readonly elevators: THREE.Group;
  /** Each frame: what the crew is doing, and whether this rig has the iron roughneck. */
  update(work: FloorWork, roughneck: boolean): void;
  dispose(): void;
}

/** Eases in and out. */
const ease = (t: number): number => t * t * (3 - 2 * t);

/**
 * The angle (about the vertical) that points a part's +x arm from the well
 * centre toward (x, z): three.js turns +x toward -z for a positive angle.
 */
export function armAngle(x: number, z: number): number {
  return Math.atan2(-z, x);
}

/** How far back the links lean while drilling, radians (their foot swings toward the doghouse). */
const LINK_LEAN = 1.0;
/** Link length, m, and where they hang from under the top drive. */
const LINK_M = 1.5;
const EAR_Y = 0.5;

export function createFloorTools(colours: { steel: string; toolJoint: string; drawworks: string }, lineTopY: number): FloorTools {
  const owned: { dispose(): void }[] = [];
  const own = <X extends { dispose(): void }>(x: X): X => {
    owned.push(x);
    return x;
  };
  const lambert = (hex: string): THREE.MeshLambertMaterial => own(new THREE.MeshLambertMaterial({ color: new THREE.Color(hex) }));
  const box = (w: number, h: number, d: number, m: THREE.Material): THREE.Mesh => new THREE.Mesh(own(new THREE.BoxGeometry(w, h, d)), m);
  const steel = lambert(colours.steel);
  const jaws = lambert(colours.toolJoint);
  const tongPaint = lambert(colours.drawworks);
  const machine = lambert('#d9852b'); // machine orange, like the pipe handler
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

  // --- The hand tongs ---------------------------------------------------------
  // Each tong's origin is its jaws; the arm runs out along +x to the handle.
  function makeTong(): THREE.Group {
    const tong = new THREE.Group();
    const head = box(0.36, 0.24, 0.36, jaws);
    head.position.x = 0.1;
    const arm = box(1.0, 0.16, 0.2, tongPaint);
    arm.position.x = 0.75;
    const handle = new THREE.Mesh(own(new THREE.CylinderGeometry(0.03, 0.03, 0.5, 6)), steel);
    handle.rotation.x = Math.PI / 2;
    handle.position.x = 1.25;
    tong.add(head, arm, handle);
    return tong;
  }
  const [parkX, parkZ] = T.tongPark as [number, number];
  const tongs = [
    // The lead tong on the left bites the box above the joint; the backup on
    // the right holds the pin below it.
    { tong: makeTong(), side: -1, y: T.tongLeadY, turns: true },
    { tong: makeTong(), side: 1, y: T.tongBackupY, turns: false },
  ].map((t) => {
    const line = new THREE.Mesh(lineGeometry, lineMat);
    group.add(t.tong, line);
    const park = new THREE.Vector3(t.side * parkX, t.y, parkZ);
    const top = new THREE.Vector3(t.side * parkX * 0.9, lineTopY, parkZ * 0.8);
    return { ...t, line, park, top, angle: armAngle(t.side * parkX, parkZ) };
  });
  const hang = new THREE.Vector3();

  // --- The iron roughneck -----------------------------------------------------
  const roughneck = new THREE.Group();
  roughneck.visible = false;
  const [rnX, rnZ] = T.roughneckPark as [number, number];
  const pedestal = box(0.6, 1.3, 0.6, machine);
  pedestal.position.set(rnX, 0.65, rnZ);
  const rnHead = new THREE.Group();
  const frame = box(0.5, 1.0, 0.7, machine);
  frame.position.set(0.2, 0, 0);
  const spinners = [-0.15, 0.15].map((dz) => {
    const roller = new THREE.Mesh(own(new THREE.CylinderGeometry(0.09, 0.09, 0.32, 10)), steel);
    roller.position.set(-0.1, 0.25, dz);
    return roller;
  });
  const wrench = box(0.42, 0.18, 0.42, jaws);
  wrench.position.set(-0.05, -0.2, 0);
  rnHead.add(frame, ...spinners, wrench);
  const rnArm = box(1, 0.2, 0.26, machine);
  roughneck.add(pedestal, rnHead, rnArm);
  group.add(roughneck);
  const rnAngle = armAngle(rnX, rnZ);
  const rnHome = new THREE.Vector3(rnX, 0, rnZ).multiplyScalar(0.7);
  const rnHeadY = (T.tongLeadY + T.tongBackupY) / 2;

  // --- The elevators under the top drive -------------------------------------
  const elevators = new THREE.Group();
  elevators.name = 'elevators';
  elevators.position.y = EAR_Y;
  for (const x of [-0.42, 0.42]) {
    const link = new THREE.Mesh(own(new THREE.CylinderGeometry(0.035, 0.035, LINK_M, 6)), steel);
    link.position.set(x, -LINK_M / 2, 0);
    elevators.add(link);
  }
  const ring = new THREE.Mesh(own(new THREE.TorusGeometry(0.16, 0.06, 6, 16)), lambert(colours.steel));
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
      // The roughneck does the make-up where the rig has one; the hand tongs
      // stay parked on their lines either way.
      roughneck.visible = hasRoughneck;
      const tongReach = hasRoughneck ? 0 : work.reach;
      for (const t of tongs) {
        const r = ease(tongReach);
        // In along a shallow arc toward the doghouse side, so it swings
        // round the slips rather than through them.
        t.tong.position.set(t.park.x * (1 - r), t.y, t.park.z * (1 - r) + Math.sin(r * Math.PI) * 0.25);
        const torqueTurn = t.turns ? -t.side * 0.35 * work.torque : 0;
        t.tong.rotation.y = t.angle + torqueTurn;
        hang.set(t.tong.position.x + Math.cos(t.tong.rotation.y) * 0.6, t.y + 0.1, t.tong.position.z - Math.sin(t.tong.rotation.y) * 0.6);
        stretch(t.line, hang, t.top);
      }
      if (hasRoughneck) {
        const r = ease(work.reach);
        rnHead.position.set(rnHome.x * (1 - r), rnHeadY, rnHome.z * (1 - r));
        rnHead.rotation.y = rnAngle;
        wrench.rotation.y = 0.4 * work.torque;
        for (const roller of spinners) roller.rotation.y += work.rpm && work.rpm > 0 ? 0.6 : 0;
        // The arm from the pedestal's top to the back of the head.
        const fromX = rnX;
        const fromZ = rnZ;
        const toX = rnHead.position.x + Math.cos(rnAngle) * 0.4;
        const toZ = rnHead.position.z - Math.sin(rnAngle) * 0.4;
        const len = Math.hypot(toX - fromX, toZ - fromZ);
        rnArm.position.set((fromX + toX) / 2, R.stickUp + 0.2, (fromZ + toZ) / 2);
        rnArm.rotation.y = armAngle(toX - fromX, toZ - fromZ);
        rnArm.scale.x = Math.max(0.05, len);
      }
      // The links lean back clear of the pipe while drilling and hang
      // straight with the elevators latched round the stand.
      elevators.rotation.x = -LINK_LEAN * (1 - ease(work.elevator));
      latch.position.z = 0.2 - 0.1 * work.elevator;
    },
    dispose() {
      for (const o of owned) o.dispose();
    },
  };
}
