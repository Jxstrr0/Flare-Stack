// The automatic pipe handler in 3D (the pipeHandler upgrade, src/sim/kit.ts),
// shown on rig v2 when the rig has one. Two machines, built here in code
// because they move:
//
//   - the catwalk machine: a long trough on the catwalk. For a connection
//     it slides forward and lifts its front end up the V-door ramp,
//     carrying the next joint with a skate pushing it from behind, then
//     goes back down once the joint hangs in the derrick;
//   - the racker: a column hung from a bridge in the mast at the racking
//     board, which carries stands between the well centre and the setback
//     while the rig trips.
//
// With the handler fitted, nobody handles pipe on the floor: the crew stays
// at its spots during connections (handsOff), which is why the upgrade cuts
// incidents (Kelbo, 19 Dec 2026).
//
// Sizes come from the rig kit (src/data/rig/kit.json), so the machines sit
// on rig v2's catwalk and racking board; timings from
// src/data/tuning/handler.json. Each time a machine starts to move, it posts
// its recorded sound (src/audio/handlersounds.ts).

import * as THREE from 'three';
import tuning from '../../data/tuning/handler.json';
import render from '../../data/tuning/render.json';
import { postHandlerSound } from '../../audio/handlersounds';
import type { RigPose } from '../pose';
import { kitSizes, rampRun, type KitStyle } from './style';

/** Trough length, m: a joint of drill pipe (about 9.4 m) and some. */
const TROUGH = 12.5;
const JOINT = 9.4;
const R = tuning.rack;

export interface HandlerState {
  /** The rig has the pipe handler. */
  fitted: boolean;
  /** What the rig is doing (TourState.mode). */
  mode: string;
}

export interface Handler {
  group: THREE.Group;
  /** True while the handler moves the pipe, so the floorhands keep clear. */
  handsOff(): boolean;
  /**
   * Moves the machines. `realSeconds` is the rig's running real-time clock,
   * the same one the trip pose uses (src/render/pose.ts), so the racker
   * meets each stand at the top of the derrick.
   */
  update(state: HandlerState, pose: RigPose, dt: number, realSeconds: number, still: boolean): void;
  dispose(): void;
}

/** Where the catwalk machine sits for a rig style: the floor's edge, the catwalk's top, the ramp. */
interface Site {
  floorHalf: number;
  /** Top of the catwalk deck (tools/blender/rigkit/land.py catwalk: ground + 1.05). */
  catwalkTop: number;
  /** The V-door ramp runs from the floor's edge this far out to the catwalk. */
  rampRun: number;
}

function siteOf(style: KitStyle): Site {
  const k = kitSizes(style);
  return { floorHalf: k.floorHalf, catwalkTop: -k.floorHeight + 1.05, rampRun: rampRun(style) };
}

/** Height of the V-door ramp at a distance `z` out from the floor's edge (z < -floorHalf). */
export function rampY(z: number, style: KitStyle = 'single'): number {
  const s = siteOf(style);
  const t = Math.min(1, Math.max(0, (-s.floorHalf - z) / s.rampRun));
  return -0.05 + (s.catwalkTop + 0.05 - -0.05) * t;
}

/**
 * Where the trough's front end is, lifted `t` of the way (0 resting on the
 * catwalk, 1 at the V-door), and how much it tilts, radians. The back end
 * always rests on the catwalk.
 */
/**
 * Where the racker is in its cycle (0 to 1) at a moment of a trip: one cycle
 * per stand, out to the well centre as the stand reaches the top of the
 * derrick (0.5), back to the setback with it as the elevators go down.
 */
export function rackPhase(realSeconds: number, cycleS: number): number {
  const c = cycleS;
  return (((realSeconds % c) + c) % c) / c;
}

/** True when the cycle passed `mark` going from `from` to `to` (wrapping at 1). */
export function crossed(from: number, to: number, mark: number): boolean {
  return from <= to ? from < mark && mark <= to : from < mark || mark <= to;
}

export function troughAt(t: number, style: KitStyle = 'single'): { frontZ: number; frontY: number; tilt: number } {
  const s = siteOf(style);
  const restZ = -s.floorHalf - s.rampRun - 0.4;
  const upZ = -s.floorHalf - 0.4;
  const frontZ = restZ + (upZ - restZ) * t;
  const frontY = Math.max(s.catwalkTop + 0.25, rampY(frontZ, style) + 0.35);
  const rise = frontY - (s.catwalkTop + 0.25);
  return { frontZ, frontY, tilt: Math.asin(Math.min(0.9, rise / TROUGH)) };
}

const ease = (t: number): number => t * t * (3 - 2 * t);

export function createHandler(style: KitStyle = 'single'): Handler {
  const site = siteOf(style);
  const FLOOR_HALF = site.floorHalf;
  const CATWALK_TOP = site.catwalkTop;
  const RAMP_RUN = site.rampRun;
  const group = new THREE.Group();
  group.name = 'pipe-handler';
  group.visible = false;
  const owned: { dispose(): void }[] = [];
  const mat = (hex: string): THREE.MeshLambertMaterial => {
    const m = new THREE.MeshLambertMaterial({ color: hex });
    owned.push(m);
    return m;
  };
  const box = (w: number, h: number, d: number, m: THREE.Material): THREE.Mesh => {
    const g = new THREE.BoxGeometry(w, h, d);
    owned.push(g);
    return new THREE.Mesh(g, m);
  };
  const paint = mat(render.colours.machine); // machine orange, unlike the yellow mast
  const steel = mat('#5c636b');
  const pipeMat = mat('#7d838b');

  // --- The catwalk machine ---------------------------------------------------
  // The trough pivots at its back end; its children lie along -z from the front.
  const trough = new THREE.Group();
  const bed = box(0.7, 0.32, TROUGH, paint);
  bed.position.set(0, 0, -TROUGH / 2);
  const lip = box(0.78, 0.08, TROUGH, steel);
  lip.position.set(0, 0.17, -TROUGH / 2);
  const jointGeometry = new THREE.CylinderGeometry(0.06, 0.06, JOINT, 8);
  jointGeometry.rotateX(Math.PI / 2);
  owned.push(jointGeometry);
  const joint = new THREE.Mesh(jointGeometry, pipeMat);
  joint.position.set(0, 0.26, -0.4 - JOINT / 2);
  const skate = box(0.5, 0.42, 0.6, steel);
  skate.position.set(0, 0.32, -0.4 - JOINT - 0.3);
  trough.add(bed, lip, joint, skate);
  // The base frame on the catwalk and the lifting arm under the front.
  const base = box(1.1, 0.2, TROUGH + 1, steel);
  base.position.set(0, CATWALK_TOP + 0.1, -FLOOR_HALF - RAMP_RUN - 0.4 - TROUGH / 2);
  const arm = box(0.22, 1, 0.22, paint);
  group.add(trough, base, arm);

  // --- The racker in the mast ----------------------------------------------
  const boardY = kitSizes(style).rackingBoardY;
  const bridge = box(4.6, 0.3, 0.3, paint);
  bridge.position.set(0, boardY + 0.9, -1.4);
  const carriage = new THREE.Group();
  const column = box(0.28, boardY - 0.6, 0.28, paint);
  column.position.y = (boardY - 0.6) / 2 + 0.6;
  const head = box(0.5, 0.4, 0.5, steel);
  head.position.y = boardY + 0.6;
  // Grippers at the top and bottom of the column reach toward the stand.
  const gripTop = box(0.12, 0.12, 0.9, steel);
  gripTop.position.set(0, boardY - 0.3, 0.45);
  const gripLow = box(0.12, 0.12, 0.9, steel);
  gripLow.position.set(0, 1.4, 0.45);
  const standGeometry = new THREE.CylinderGeometry(0.06, 0.06, boardY - 0.2, 8);
  owned.push(standGeometry);
  const stand = new THREE.Mesh(standGeometry, pipeMat);
  stand.position.set(0, (boardY - 0.2) / 2 + 0.1, 0.9);
  carriage.add(column, head, gripTop, gripLow, stand);
  group.add(bridge, carriage);

  // Setback spot (where stands stand on the floor) and the well centre.
  const setback = new THREE.Vector3(-1.2, 0, -2.4);
  const centre = new THREE.Vector3(0, 0, -0.9);

  let lift = 0; // 0 stowed, 1 up at the V-door
  let rack = 0; // racker cycle, 0..1
  let racking = false; // the racker was running last frame
  let busy = false;

  function placeTrough(t: number): void {
    const { frontZ, frontY, tilt } = troughAt(ease(t), style);
    trough.position.set(0, frontY, frontZ);
    trough.rotation.x = -tilt; // the back end is lower (further out, -z)
    // The lifting arm from the base up under the trough's front.
    const footY = CATWALK_TOP + 0.2;
    const len = Math.max(0.05, frontY - 0.16 - footY);
    arm.scale.y = len;
    arm.position.set(0, footY + len / 2, frontZ - 0.6);
    arm.visible = frontZ < -FLOOR_HALF - RAMP_RUN * 0.15 || t > 0.02;
  }

  function placeRacker(t: number): void {
    // Out to the well centre, grip the stand, carry it back to the setback,
    // let go: the stand is on the racker between the grip and the release.
    const out = t < R.gripAt ? ease(t / R.gripAt) : ease((1 - t) / (1 - R.gripAt));
    carriage.position.lerpVectors(setback, centre, out);
    stand.visible = t >= R.gripAt && t < R.releaseAt;
  }

  placeTrough(0);
  placeRacker(0);

  return {
    group,
    handsOff: () => group.visible && busy,
    update(state, pose, dt, realSeconds, still) {
      group.visible = state.fitted;
      if (!state.fitted) {
        busy = false;
        racking = false;
        return;
      }
      const connecting = state.mode === 'connection';
      const tripping = state.mode === 'trip' || state.mode === 'casing';
      busy = connecting || tripping;
      // Up for a connection until the joint hangs in the derrick, then down.
      const wantUp = connecting && pose.slips && !pose.newJoint;
      const step = still ? 1 : dt / tuning.liftSeconds;
      const was = lift;
      lift = wantUp ? Math.min(1, lift + step) : Math.max(0, lift - step);
      // Sounds as each move starts: up, the joint pushed up the trough, down.
      if (wantUp && was === 0 && lift > 0) postHandlerSound('troughLift');
      if (wantUp && was < 1 && lift === 1) postHandlerSound('pipeSlide');
      if (!wantUp && was === 1 && lift < 1) postHandlerSound('troughLower');
      joint.visible = wantUp || (lift > 0 && !pose.newJoint && connecting);
      placeTrough(lift);
      // The racker carries a stand each time one comes up the derrick while
      // tripping; otherwise it parks. Reduced motion: it holds still.
      if (tripping && !still) {
        const next = rackPhase(realSeconds, pose.cycleS);
        if (racking) {
          if (R.motorAt.some((m) => crossed(rack, next, m))) postHandlerSound('rackerMotor');
          if (crossed(rack, next, R.gripAt)) postHandlerSound('clamp');
          if (crossed(rack, next, R.releaseAt)) postHandlerSound('release');
        }
        rack = next;
        racking = true;
      } else {
        racking = false;
        if (!tripping) rack = 0;
      }
      placeRacker(rack);
    },
    dispose() {
      group.removeFromParent();
      for (const o of owned) o.dispose();
    },
  };
}
