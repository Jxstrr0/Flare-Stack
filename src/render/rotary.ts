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
// Numbers are in render.json `rotary`. The pure part (slipsPlace) is tested.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import tuning from '../data/tuning/render.json';
import { postFloorSound } from '../audio/floorsounds';

const T = tuning.rotary;

export interface Rotary {
  readonly group: THREE.Group;
  /** Each frame: are the slips set (from the pose), and how far to move them. */
  update(slipsSet: boolean, dt: number, still: boolean): void;
  dispose(): void;
}

/** Eases in and out. */
const ease = (t: number): number => t * t * (3 - 2 * t);

/**
 * Where the slips are when `t` of the way from standing on the table (0)
 * to seated in the bowl (1): lifted clear in an arc on the way.
 */
export function slipsPlace(t: number): { x: number; y: number; tilt: number } {
  const e = ease(Math.min(1, Math.max(0, t)));
  const seatY = T.tableTop + T.bushingHeight;
  return {
    x: T.parkX * (1 - e),
    y: seatY + Math.sin(e * Math.PI) * T.liftM,
    tilt: T.parkTilt * (1 - e),
  };
}

export function createRotary(colours: { steel: string; toolJoint: string; derrick: string }): Rotary {
  const owned: { dispose(): void }[] = [];
  const own = <X extends { dispose(): void }>(x: X): X => {
    owned.push(x);
    return x;
  };
  const lambert = (hex: string): THREE.MeshLambertMaterial => own(new THREE.MeshLambertMaterial({ color: new THREE.Color(hex) }));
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
  const parts: THREE.BufferGeometry[] = [];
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
    const start = (i * 2 * Math.PI) / 3 + gap / 2;
    const sweep = (2 * Math.PI) / 3 - gap;
    const seg = new THREE.LatheGeometry(outline, 6, start, sweep);
    parts.push(seg.toNonIndexed());
    const mid = start + sweep / 2;
    // three's lathe sweeps from +z towards +x: sin for x, cos for z.
    const ox = Math.sin(mid);
    const oz = Math.cos(mid);
    // The handle: a short bar out from the top, bent up into a grip.
    const bar = new THREE.CylinderGeometry(0.014, 0.014, T.handleM, 5);
    bar.rotateX(Math.PI / 2 - 0.35);
    bar.translate(0, Math.sin(0.35) * T.handleM * 0.5, T.handleM / 2);
    const grip = new THREE.CylinderGeometry(0.016, 0.016, 0.12, 5);
    grip.translate(0, Math.sin(0.35) * T.handleM + 0.06, T.handleM * Math.cos(0.35));
    for (const g of [bar, grip]) {
      g.rotateY(mid);
      g.translate(ox * T.slipsRadius * 0.9, T.slipsHeight - 0.1, oz * T.slipsRadius * 0.9);
      parts.push(g.toNonIndexed());
    }
    for (const g of [seg, bar, grip]) g.dispose();
  }
  const slipsGeometry = own(mergeGeometries(parts));
  for (const p of parts) p.dispose();
  const slipsMaterial = lambert(colours.toolJoint);
  slipsMaterial.side = THREE.DoubleSide; // the wedges' cut faces are open
  const slips = new THREE.Mesh(slipsGeometry, slipsMaterial);
  group.add(slips);

  let set = 0; // 0 standing on the table, 1 seated in the bowl
  let known = false;
  let wanted = false; // what the slips were last asked for

  function place(): void {
    const p = slipsPlace(set);
    slips.position.set(p.x, p.y, 0);
    slips.rotation.z = p.tilt;
  }

  return {
    group,
    update(slipsSet, dt, still) {
      const want = slipsSet ? 1 : 0;
      // The hands just set or pulled the slips: the sound lands as they move
      // (src/audio/floorsounds.ts). Not on the first frame, which only
      // shows where they already are.
      if (known && slipsSet !== wanted) postFloorSound(slipsSet ? 'slipsSet' : 'slipsPull');
      wanted = slipsSet;
      if (!known || still) set = want;
      else {
        const step = dt / T.moveSeconds;
        set = want > set ? Math.min(want, set + step) : Math.max(want, set - step);
      }
      known = true;
      place();
    },
    dispose() {
      for (const o of owned) o.dispose();
    },
  };
}
