// The pipe the 3D window shows: drill pipe in the well and over the table,
// stands in the setback, a joint in the trough, casing. All of it is one
// shape, a real 31 ft joint with its box and pin tool joints, drawn many
// times in one draw call, so pipe looks the same wherever it is and nothing
// changes when a stand passes from one machine to the next.

import * as THREE from 'three';
import { merge, place, turned, type MachineKit } from './machine';

/** One joint of drill pipe, m (31 ft). A double's stand is two of them, a triple's three. */
export const JOINT_M = 31 * 0.3048;
/** Drill pipe and its tool joints, radius in m. */
const PIPE_R = 0.057;
const TOOL_JOINT_R = 0.08;
/** How far a tool joint runs from the end of a joint, m. */
const TOOL_JOINT_M = 0.26;
/** Casing is this much wider than drill pipe, and its mill varnish browner. */
const CASING_WIDE = 1.55;
const CASING_TINT = new THREE.Color(0.8, 0.72, 0.66);

/** A length of pipe to draw: a joint, a stand, or the string. */
export interface PipeLength {
  /** The pin end's middle, m, and up the pipe from there (a unit vector). */
  foot: [number, number, number];
  up: [number, number, number];
  joints: number;
  casing: boolean;
  /** Turned about its own length, radians: clockwise seen from above. */
  spin: number;
}

export interface Pipes {
  readonly mesh: THREE.InstancedMesh;
  /** Each frame: all the pipe there is. */
  draw(pipe: readonly PipeLength[]): void;
  dispose(): void;
}

/** A joint standing on its pin end at the origin: polished tool joints, and a paint stripe to show it turn. */
function jointGeometry(sides: number): THREE.BufferGeometry {
  const J = JOINT_M;
  const T = TOOL_JOINT_M;
  // Phones get plain square ends: there are dozens of joints, and few are close.
  const fine = sides > 6;
  return merge([
    // The box end: its shoulder, the threads' dark mouth, the hard band and the taper to the pipe.
    ...(fine
      ? [
          place(turned([[PIPE_R, -T - 0.07], [TOOL_JOINT_R, -T], [TOOL_JOINT_R, -0.012], [0.068, 0], [0.036, 0]], sides), 'bright', { worn: 0.5 }),
          place(turned([[0.036, 0], [0.03, -0.05]], sides), 'dark'),
        ]
      : [place(turned([[PIPE_R, -T - 0.07], [TOOL_JOINT_R, -T], [TOOL_JOINT_R, 0], [0, 0]], sides), 'bright', { worn: 0.5 })]),
    place(turned([[PIPE_R, -J + T + 0.05], [PIPE_R, -T - 0.07]], sides), 'pipe', { worn: 0.15 }),
    // The pin end.
    place(turned([...(fine ? ([[0.05, -J], [TOOL_JOINT_R, -J + 0.012]] as const) : ([[TOOL_JOINT_R, -J]] as const)), [TOOL_JOINT_R, -J + T - 0.02], [PIPE_R, -J + T + 0.05]], sides), 'bright', { worn: 0.5 }),
    place(new THREE.PlaneGeometry(0.035, 0.9), 'white', { at: [0, -J + 1.6, PIPE_R + 0.002], worn: 0.6 }),
  ]).translate(0, J, 0);
}

const UP = new THREE.Vector3(0, 1, 0);
const PLAIN = new THREE.Color(1, 1, 1);

/** `most` is the most joints drawn at once. */
export function createPipes(kit: MachineKit, most: number, sides = 10): Pipes {
  const geometry = jointGeometry(sides);
  const mesh = new THREE.InstancedMesh(geometry, kit.material, most);
  mesh.name = 'pipes';
  mesh.frustumCulled = false;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.setColorAt(0, PLAIN);
  mesh.count = 0;
  const m = new THREE.Matrix4();
  const at = new THREE.Vector3();
  const up = new THREE.Vector3();
  const scale = new THREE.Vector3();
  const lean = new THREE.Quaternion();
  const turn = new THREE.Quaternion();
  return {
    mesh,
    draw(pipe) {
      mesh.count = 0;
      for (const p of pipe) {
        up.fromArray(p.up);
        lean.setFromUnitVectors(UP, up).multiply(turn.setFromAxisAngle(UP, -p.spin));
        const wide = p.casing ? CASING_WIDE : 1;
        scale.set(wide, 1, wide);
        at.fromArray(p.foot);
        for (let i = 0; i < p.joints && mesh.count < most; i++) {
          mesh.setMatrixAt(mesh.count, m.compose(at, lean, scale));
          mesh.setColorAt(mesh.count, p.casing ? CASING_TINT : PLAIN);
          mesh.count++;
          at.addScaledVector(up, JOINT_M);
        }
      }
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor!.needsUpdate = true;
    },
    dispose() {
      geometry.dispose();
      mesh.dispose();
    },
  };
}
