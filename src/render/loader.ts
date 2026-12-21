// The loader working the lease (rig v2, land rigs): an articulated wheel
// loader on pallet forks, shuttling mud sacks between the yard by the trucks
// and the drop beside the rig, off to the driller's right.
//
//   - It bends in the middle to steer, as the real ones do, and its wheels
//     turn with the ground they cover.
//   - It dips on its tyres as it pulls away and brakes, and climbs over the
//     steel ramps that protect the flare line.
//   - The pallet is always somewhere: on the ground at one end, or on the
//     forks. It never appears or vanishes.
//
// The way is worked out from the clock alone (loaderAt), in real seconds, so
// it drives at the same pace at every game speed. One draw call: a skinned
// mesh whose bones are the machine's joints; its lamps are one more at night.
//
// Presentation only. Numbers are in src/data/tuning/lease.json (loader).

import * as THREE from 'three';
import tuning from '../data/tuning/lease.json';
import render from '../data/tuning/render.json';
import { glowMaterial } from './lease';
import { box, merge, place, plate, rod, type MachineKit, type Surface } from './machine';
import type { AddShadow } from './shadows';

const L = tuning.loader;

// ------------------------------------------------------------ the way it drives

/** Axles this far either side of the hinge, metres. */
const AXLE = 1.5;
const WHEEL_R = 0.72;
/** The pallet's middle ahead of the hinge, with the forks down. */
const REACH = 3.15;
const BEND = (L.bendR * Math.PI) / 2;
/** How far along each branch the hinge is with the forks under the pallet. */
const DROP_S = L.turnZ - L.dropZ;
const YARD_S = AXLE + BEND + (L.yardX - L.laneX - L.bendR);

export type Branch = 'drop' | 'yard';

/** The spot `s` metres along a branch, both starting at the turning place on the lane. */
export function wayAt(branch: Branch, s: number): { x: number; z: number } {
  // The bend starts an axle's length on, so the front wheels are straight at the turning place.
  const into = s - AXLE;
  if (branch === 'drop' || into <= 0) return { x: L.laneX, z: L.turnZ - s };
  const from = L.turnZ - AXLE;
  if (into >= BEND) return { x: L.laneX + L.bendR + into - BEND, z: from - L.bendR };
  const a = into / L.bendR;
  return { x: L.laneX + L.bendR * (1 - Math.cos(a)), z: from - L.bendR * Math.sin(a) };
}

/** How high the ground is at `x`, over the ramps on the flare line. */
export function rampAt(x: number): number {
  const off = Math.abs(x - L.crossX) - L.rampFlatM / 2;
  return L.rampUpM * Math.min(1, Math.max(0, 1 - off / L.rampSlopeM));
}

export interface LoaderPose {
  branch: Branch;
  /** The hinge's place along the branch, metres. */
  s: number;
  /** Its speed along it, m/s, and how fast that changes. */
  v: number;
  a: number;
  /** The forks: 0 on the ground to 1 at carrying height. */
  lift: number;
  /** Where the pallet is. */
  pallet: 'drop' | 'yard' | 'forks';
}

interface Move {
  seconds: number;
  branch: Branch;
  from: number;
  to: number;
  lift: [number, number];
  pallet: LoaderPose['pallet'];
}

/** A drive's length in seconds, easing up to driveMps at its middle and down again. */
const driveS = (metres: number): number => (1.5 * Math.abs(metres)) / L.driveMps;

/** One trip from an end to the other: pick up, back out, turn, drive in, set down, back off and wait. */
function trip(from: Branch, to: Branch): Move[] {
  const start = from === 'drop' ? DROP_S : YARD_S;
  const end = to === 'drop' ? DROP_S : YARD_S;
  const drive = (branch: Branch, a: number, b: number, lift: number, pallet: Move['pallet']): Move => ({ seconds: driveS(b - a), branch, from: a, to: b, lift: [lift, lift], pallet });
  const stand = (seconds: number, branch: Branch, at: number, lift: [number, number], pallet: Move['pallet']): Move => ({ seconds, branch, from: at, to: at, lift, pallet });
  return [
    stand(L.liftS, from, start, [0, 1], 'forks'),
    drive(from, start, 0, 1, 'forks'),
    stand(0.7, to, 0, [1, 1], 'forks'),
    drive(to, 0, end, 1, 'forks'),
    stand(L.liftS, to, end, [1, 0], 'forks'),
    drive(to, end, end - L.offM, 0, to),
    stand(L.restS, to, end - L.offM, [0, 0], to),
    drive(to, end - L.offM, end, 0, to),
  ];
}
const MOVES = [...trip('drop', 'yard'), ...trip('yard', 'drop')];
/** A full round, there and back, real seconds. */
export const ROUND_S = MOVES.reduce((sum, m) => sum + m.seconds, 0);

/** The loader `t` real seconds into its work. */
export function loaderAt(t: number): LoaderPose {
  let left = ((t % ROUND_S) + ROUND_S) % ROUND_S;
  const m = MOVES.find((move) => (left < move.seconds ? true : ((left -= move.seconds), false))) ?? MOVES[MOVES.length - 1]!;
  const u = Math.min(1, left / m.seconds);
  const eased = u * u * (3 - 2 * u);
  const far = m.to - m.from;
  return {
    branch: m.branch,
    s: m.from + far * eased,
    v: (far * 6 * u * (1 - u)) / m.seconds,
    a: far === 0 ? 0 : (far * 6 * (1 - 2 * u)) / (m.seconds * m.seconds),
    lift: m.lift[0] + (m.lift[1] - m.lift[0]) * eased,
    pallet: m.pallet,
  };
}

// ------------------------------------------------------------ the machine

const BONES = ['rear', 'front', 'arms', 'forks', 'frontWheels', 'backWheels', 'pallet', 'ramp'] as const;
type BoneName = (typeof BONES)[number];
/** The lift arms' pivot on the front frame, their length, and their angle down and raised to carry. */
const PIVOT = { y: 1.75, z: 0.75 };
const ARM = 2.3;
const ARM_DOWN = 0.79;
const ARM_CARRY = 0.52;

export interface Loader {
  group: THREE.Group;
  readonly pose: LoaderPose;
  update(input: { dt: number; time: number; dark: number; pixels: number }): void;
  shadows(add: AddShadow, sun: number): void;
  dispose(): void;
}

/** The loader on the lease of a rig whose floor stands `floorHeight` m over it; `small` draws it lighter (the Lite tier). */
export function createLoader(kit: MachineKit, floorHeight: number, small: boolean): Loader {
  const ground = -floorHeight;
  const group = new THREE.Group();
  group.name = 'loader';

  // --- Its parts, each on the joint that moves it, nose toward +z.
  const parts: THREE.BufferGeometry[] = [];
  const bevel = small ? 0 : undefined;
  const sides = small ? 10 : 18;
  const on = (bone: BoneName, g: THREE.BufferGeometry): void => {
    const n = g.getAttribute('position').count;
    const index = new Uint16Array(n * 4);
    const weight = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      index[i * 4] = BONES.indexOf(bone);
      weight[i * 4] = 1;
    }
    g.setAttribute('skinIndex', new THREE.BufferAttribute(index, 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(weight, 4));
    parts.push(g);
  };
  const block = (bone: BoneName, w: number, h: number, d: number, x: number, y: number, z: number, surface: Surface, worn = 0, shade = 0): void =>
    on(bone, place(box(w, h, d, bevel), surface, { at: [x, y, z], worn, shade }));
  // The back half: engine hood, counterweight and cab.
  block('rear', 1.0, 0.5, 2.6, 0, 0.95, -1.35, 'steelDark');
  on('rear', place(plate([[-2.7, 0.95], [-0.95, 0.95], [-0.95, 1.95], [-2.45, 1.8], [-2.7, 1.55]], 1.35), 'yellow', { turn: [0, -Math.PI / 2, 0], worn: 0.15 }));
  block('rear', 1.9, 0.75, 0.4, 0, 1.0, -2.75, 'steelDark', 0.3);
  block('rear', 1.02, 0.5, 0.04, 0, 1.45, -2.72, 'dark');
  block('rear', 1.35, 0.2, 1.3, 0, 1.42, -0.4, 'yellow', 0.3);
  block('rear', 1.22, 1.25, 1.12, 0, 2.12, -0.42, 'steelDark', 0, 0.55);
  block('rear', 1.45, 0.12, 1.4, 0, 2.82, -0.42, 'yellow');
  for (const x of [-0.64, 0.64]) for (const z of [0.14, -0.98]) block('rear', 0.08, 1.3, 0.08, x, 2.13, z, 'yellow');
  for (const x of [-0.98, 0.98]) block('rear', 0.56, 0.06, 1.35, x, 1.5, -1.5, 'yellow', 0.3);
  on('rear', place(rod(0.055, 0.75, small ? 5 : 8), 'steelDark', { at: [0.42, 2.25, -1.6] }));
  block('rear', 0.12, 0.12, 0.12, 0, 2.94, -0.7, 'orange');
  // The steps up to the cab, polished by boots.
  for (const y of [0.55, 0.9]) block('rear', 0.3, 0.04, 0.35, 0.72, y, -0.45, 'bright', 1);
  // The front half: frame, fenders and the tower the arms hang from.
  block('front', 0.8, 0.55, 1.9, 0, 0.92, 0.95, 'steelDark');
  for (const x of [-0.3, 0.3]) on('front', place(plate([[0.2, 0.9], [1.35, 0.9], [1.0, 1.95], [0.55, 1.95]], 0.09), 'yellow', { at: [x, 0, 0], turn: [0, -Math.PI / 2, 0], worn: 0.3 }));
  for (const x of [-0.98, 0.98]) block('front', 0.56, 0.06, 1.3, x, 1.5, 1.5, 'yellow', 0.3);
  // The arms, along +z from their pivot, with the cross tube and the two rams.
  for (const x of [-0.42, 0.42]) block('arms', 0.11, 0.3, ARM, x, 0, ARM / 2, 'yellow', 0.35);
  on('arms', place(rod(0.09, 0.95, small ? 6 : 10), 'steelDark', { at: [0, 0, ARM * 0.62], turn: [0, 0, Math.PI / 2] }));
  for (const x of [-0.24, 0.24]) on('arms', place(rod(0.045, 1.15, small ? 5 : 8), 'bright', { at: [x, -0.24, 0.72], turn: [Math.PI / 2 + 0.25, 0, 0], worn: 1 }));
  // The carriage and its two forks, shiny where the pallets rub.
  for (const y of [0.18, 0.72]) block('forks', 1.25, 0.12, 0.1, 0, y, 0.05, 'steelDark', 0.4);
  for (const x of [-0.5, 0, 0.5]) block('forks', 0.08, 0.6, 0.06, x, 0.45, 0.05, 'steelDark', 0.4);
  for (const x of [-0.33, 0.33]) {
    block('forks', 0.13, 0.75, 0.05, x, 0.4, 0.14, 'steel', 0.8);
    block('forks', 0.13, 0.05, 1.25, x, 0.03, 0.76, 'bright', 1);
  }
  // The wheels, a pair to an axle: tyre, rim and lugs that show them turning.
  for (const bone of ['frontWheels', 'backWheels'] as const) {
    for (const x of [-0.98, 0.98]) {
      on(bone, place(rod(WHEEL_R, 0.5, sides), 'rubber', { at: [x, 0, 0], turn: [0, 0, Math.PI / 2] }));
      const out = x + Math.sign(x) * 0.255;
      on(bone, place(rod(0.36, 0.03, small ? 6 : 12), 'yellow', { at: [out, 0, 0], turn: [0, 0, Math.PI / 2], worn: 0.5 }));
      for (let k = 0; k < (small ? 5 : 10); k++) {
        const a = (k * Math.PI * 2) / (small ? 5 : 10);
        on(bone, place(box(0.5, 0.05, 0.12, 0), 'rubber', { at: [x, Math.cos(a) * WHEEL_R, Math.sin(a) * WHEEL_R], turn: [a, 0, 0], worn: 0.6 }));
      }
    }
  }
  // The pallet, with its sacks strapped down.
  for (const x of [-0.52, 0, 0.52]) block('pallet', 0.1, 0.1, 1.2, x, 0.05, 0, 'brass');
  block('pallet', 1.2, 0.03, 1.2, 0, 0.115, 0, 'brass');
  for (let row = 0; row < 4; row++) {
    // Each layer laid a little off the one below, as hands do it.
    const slip = [0.01, -0.02, 0.015, -0.01][row]!;
    for (const z of [-0.29, 0.29]) block('pallet', 1.1, 0.17, 0.54, slip, 0.22 + row * 0.18, z - slip, 'white');
  }
  for (const x of [-0.3, 0.3]) block('pallet', 0.04, 0.75, 1.17, x, 0.5, 0, 'dark');
  // The steel ramps over the flare line.
  const flat = L.rampFlatM / 2;
  const foot = flat + L.rampSlopeM;
  on('ramp', place(plate([[-foot, 0], [foot, 0], [flat, L.rampUpM], [-flat, L.rampUpM]], 3.6), 'steel', { at: [L.crossX, 0, L.yardZ], worn: 0.5, shade: 0.25 }));

  const geometry = merge(parts);
  const mesh = new THREE.SkinnedMesh(geometry, kit.material);
  const bone = Object.fromEntries(BONES.map((name) => [name, new THREE.Bone()])) as Record<BoneName, THREE.Bone>;
  bone.rear.rotation.order = 'YXZ';
  bone.rear.add(bone.front, bone.backWheels);
  bone.front.add(bone.arms, bone.forks, bone.frontWheels);
  mesh.add(bone.rear, bone.pallet, bone.ramp);
  mesh.bind(new THREE.Skeleton(BONES.map((name) => bone[name]), BONES.map(() => new THREE.Matrix4())), new THREE.Matrix4());
  // Everywhere it goes, so three can leave it out when the view looks away.
  mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3((L.laneX + L.yardX) / 2 + 1, 1.5, -2), 12);
  mesh.position.y = ground;
  group.add(mesh);
  bone.arms.position.set(0, PIVOT.y, PIVOT.z);
  bone.backWheels.position.set(0, WHEEL_R, -AXLE);
  bone.frontWheels.position.set(0, WHEEL_R, AXLE);

  // --- Two work lights and the beacon, on in the dark.
  const lampAt = new THREE.BufferGeometry();
  const white = new THREE.Color(tuning.trucks.headlightColour);
  const amber = new THREE.Color('#ff9a1f');
  lampAt.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 2.8, 0.35, 0.5, 2.8, 0.35, 0, 3.05, -0.7], 3));
  lampAt.setAttribute('aSize', new THREE.Float32BufferAttribute([1, 1, 1.3], 1));
  const lampColour = new THREE.Float32BufferAttribute(new Float32Array(9), 3);
  lampAt.setAttribute('aColour', lampColour);
  const lampPaint = glowMaterial();
  const lamps = new THREE.Points(lampAt, lampPaint);
  lamps.renderOrder = 2;
  bone.rear.add(lamps);

  let clock = 0;
  let pose = loaderAt(0);
  const palletYaw = { drop: Math.PI, yard: Math.PI / 2 };

  /** Puts every joint where the pose has it. */
  function show(time: number): void {
    const here = wayAt(pose.branch, pose.s);
    const front = wayAt(pose.branch, pose.s + AXLE);
    const back = wayAt(pose.branch, pose.s - AXLE);
    const [up, down] = [rampAt(front.x), rampAt(back.x)];
    const yaw = Math.atan2(here.x - back.x, here.z - back.z);
    const steer = Math.atan2(front.x - here.x, front.z - here.z) - yaw;
    const hum = Math.sin(time * 47) * 0.003;
    bone.rear.position.set(here.x, (up + down) / 2 + hum, here.z);
    // Nose up over the ramp and pulling away, down as it brakes.
    bone.rear.rotation.set(-Math.atan2(up - down, AXLE * 2) - pose.a * L.nod, yaw, 0);
    bone.front.rotation.y = Math.atan2(Math.sin(steer), Math.cos(steer));
    bone.arms.rotation.x = ARM_DOWN + (ARM_CARRY - ARM_DOWN) * pose.lift;
    const a = bone.arms.rotation.x;
    // The linkage keeps the forks level whatever the arms do.
    bone.forks.position.set(0, PIVOT.y - Math.sin(a) * ARM - (PIVOT.y - Math.sin(ARM_DOWN) * ARM) + 0.01, PIVOT.z + Math.cos(a) * ARM);
    const roll = pose.s / WHEEL_R;
    bone.backWheels.rotation.x = roll;
    bone.frontWheels.rotation.x = roll;
    if (pose.pallet === 'forks') {
      if (bone.pallet.parent !== bone.forks) bone.forks.add(bone.pallet);
      bone.pallet.position.set(0, 0, REACH - (PIVOT.z + Math.cos(ARM_DOWN) * ARM));
      bone.pallet.rotation.y = 0;
    } else {
      if (bone.pallet.parent !== mesh) mesh.add(bone.pallet);
      const at = wayAt(pose.pallet, (pose.pallet === 'drop' ? DROP_S : YARD_S) + REACH);
      bone.pallet.position.set(at.x, 0.01, at.z);
      bone.pallet.rotation.y = palletYaw[pose.pallet];
    }
  }
  show(0);

  const spot = new THREE.Vector3();
  return {
    group,
    get pose() {
      return pose;
    },
    update({ dt, time, dark, pixels }) {
      clock += dt;
      pose = loaderAt(clock);
      show(time);
      lamps.visible = dark > 0.3;
      if (lamps.visible) {
        lampPaint.uniforms.uPixels!.value = pixels;
        // A strobe: short, once a second and a bit.
        const flash = time % 1.2 < 0.15 ? 1 : 0.12;
        for (const k of [0, 1]) lampColour.setXYZ(k, white.r * dark, white.g * dark, white.b * dark);
        lampColour.setXYZ(2, amber.r * flash, amber.g * flash, amber.b * flash);
        lampColour.needsUpdate = true;
      }
    },
    shadows(add, sun) {
      const S = render.shadows;
      const long = 1 / S.sunFrom[1]!;
      const { x, z } = bone.rear.position;
      const yaw = bone.rear.rotation.y;
      add(x, ground, z, 1.1, 2.6, 0.3, yaw, S.contactDark);
      add(x - S.sunFrom[0]! * long * 1.2, ground, z - S.sunFrom[2]! * long * 1.2, 1.1, 2.4, 0.5, yaw, S.sunDark * sun);
      group.updateMatrixWorld();
      spot.setFromMatrixPosition(bone.pallet.matrixWorld);
      add(spot.x, ground, spot.z, 0.6, 0.6, 0.15 + pose.lift * 0.3, yaw, S.contactDark * (1 - 0.5 * pose.lift));
    },
    dispose() {
      geometry.dispose();
      mesh.skeleton.dispose();
      lampAt.dispose();
      lampPaint.dispose();
    },
  };
}
