// The pipe the 3D window shows: drill pipe in the well and over the table,
// stands in the setback, a joint in the trough, casing. All of it is one
// shape, a real 31 ft joint with its box and pin tool joints, drawn many
// times in one draw call, so pipe looks the same wherever it is and nothing
// changes when a stand passes from one machine to the next.
//
// Call begin(), add() each length of pipe, then end(), once a frame.

import * as THREE from 'three';
import { merge, place, turned, type MachineKit } from './machine';

/** One joint of drill pipe, m (31 ft). A double's stand is two of them, a triple's three. */
export const JOINT_M = 31 * 0.3048;
/** Drill pipe and its tool joints, radius in m (the slips and the wrenches are sized to these). */
export const PIPE_R = 0.057;
export const TOOL_JOINT_R = 0.08;
/** How far a tool joint runs from the end of a joint, m. */
export const TOOL_JOINT_M = 0.26;

export interface PipeRun {
  /** The box end's middle, m. */
  top: readonly [number, number, number];
  /** Which way the pipe runs from there, toward its pin end (any length). */
  down: readonly [number, number, number];
  /** How many joints. */
  joints: number;
  /** Turned about its own length, radians. */
  spin?: number;
  /** Times drill pipe's thickness (casing is wider). */
  wide?: number;
  /** Tints it (plain drill pipe when left out). */
  colour?: THREE.Color;
}

export interface Pipes {
  readonly mesh: THREE.InstancedMesh;
  begin(): void;
  add(run: PipeRun): void;
  end(): void;
  dispose(): void;
}

/** A joint hanging down from its box end at the origin: polished tool joints, and a paint stripe to show it turn. */
function jointGeometry(sides: number): THREE.BufferGeometry {
  const J = JOINT_M;
  const T = TOOL_JOINT_M;
  return merge([
    // The box end: its shoulder, the threads' dark mouth, the hard band and the taper to the pipe.
    place(turned([[PIPE_R, -T - 0.07], [TOOL_JOINT_R, -T], [TOOL_JOINT_R, -0.012], [0.068, 0], [0.036, 0]], sides), 'bright', { worn: 0.5 }),
    place(turned([[0.036, 0], [0.03, -0.05]], sides), 'dark'),
    place(turned([[PIPE_R, -J + T + 0.05], [PIPE_R, -T - 0.07]], sides), 'pipe', { worn: 0.15 }),
    // The pin end.
    place(turned([[0.05, -J], [TOOL_JOINT_R, -J + 0.012], [TOOL_JOINT_R, -J + T - 0.02], [PIPE_R, -J + T + 0.05]], sides), 'bright', { worn: 0.5 }),
    place(new THREE.PlaneGeometry(0.035, 0.9), 'white', { at: [0, -J + 1.6, PIPE_R + 0.002], worn: 0.6 }),
  ]);
}

const DOWN = new THREE.Vector3(0, -1, 0);

/** `most` is the most joints drawn at once. */
export function createPipes(kit: MachineKit, most: number, sides = 10): Pipes {
  const geometry = jointGeometry(sides);
  const mesh = new THREE.InstancedMesh(geometry, kit.material, most);
  mesh.name = 'pipes';
  mesh.frustumCulled = false;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const plain = new THREE.Color(1, 1, 1);
  mesh.setColorAt(0, plain);
  mesh.count = 0;
  const m = new THREE.Matrix4();
  const at = new THREE.Vector3();
  const down = new THREE.Vector3();
  const scale = new THREE.Vector3();
  const lean = new THREE.Quaternion();
  const turn = new THREE.Quaternion();
  return {
    mesh,
    begin() {
      mesh.count = 0;
    },
    add(run) {
      down.fromArray(run.down).normalize();
      lean.setFromUnitVectors(DOWN, down).multiply(turn.setFromAxisAngle(DOWN, run.spin ?? 0));
      const wide = run.wide ?? 1;
      scale.set(wide, 1, wide);
      at.fromArray(run.top);
      for (let i = 0; i < run.joints && mesh.count < most; i++) {
        mesh.setMatrixAt(mesh.count, m.compose(at, lean, scale));
        mesh.setColorAt(mesh.count, run.colour ?? plain);
        mesh.count++;
        at.addScaledVector(down, JOINT_M);
      }
    },
    end() {
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor!.needsUpdate = true;
    },
    dispose() {
      geometry.dispose();
      mesh.dispose();
    },
  };
}
