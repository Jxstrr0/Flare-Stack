// The pipe the 3D window shows: drill pipe in the well and over the table,
// stands in the setback, a joint in the trough, casing. All of it is one
// shape, a real 31 ft joint with its box and pin tool joints, drawn many
// times in one draw call, so pipe looks the same wherever it is and nothing
// changes when a stand passes from one machine to the next.
//
// Call begin(), add() each length of pipe, then end(), once a frame.

import * as THREE from 'three';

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
  colour?: THREE.Color;
}

export interface Pipes {
  readonly mesh: THREE.InstancedMesh;
  begin(): void;
  add(run: PipeRun): void;
  end(): void;
  dispose(): void;
}

/** A joint hanging down from its box end at the origin: the tool joints polished, a paint stripe to show it turn. */
function jointGeometry(sides: number): THREE.BufferGeometry {
  // Down the outside: radius, height, and how bright from here to the next.
  const rings: readonly [number, number, number][] = [
    [0.036, 0, 0.12],
    [0.066, 0, 1.5],
    [TOOL_JOINT_R, -0.014, 1.5],
    [TOOL_JOINT_R, -0.075, 0.75], // the hard band
    [TOOL_JOINT_R + 0.002, -0.115, 1.4],
    [TOOL_JOINT_R, -TOOL_JOINT_M, 0.85],
    [PIPE_R, -TOOL_JOINT_M - 0.07, 0.8],
    [PIPE_R, -JOINT_M + TOOL_JOINT_M + 0.05, 0.85],
    [TOOL_JOINT_R, -JOINT_M + TOOL_JOINT_M - 0.02, 1.35],
    [TOOL_JOINT_R, -JOINT_M + 0.012, 1.5],
    [0.05, -JOINT_M, 0.5],
    [0, -JOINT_M, 0],
  ];
  const at: number[] = [];
  const normal: number[] = [];
  const colour: number[] = [];
  const point = (r: number, y: number, a: number, nr: number, ny: number, shade: number): void => {
    at.push(Math.sin(a) * r, y, Math.cos(a) * r);
    normal.push(Math.sin(a) * nr, ny, Math.cos(a) * nr);
    colour.push(shade, shade, shade);
  };
  for (let k = 0; k + 1 < rings.length; k++) {
    const [r0, y0, shade] = rings[k]!;
    const [r1, y1] = rings[k + 1]!;
    const len = Math.hypot(r1 - r0, y1 - y0) || 1;
    const nr = (y0 - y1) / len;
    const ny = (r1 - r0) / len;
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * Math.PI * 2;
      const b = ((i + 1) / sides) * Math.PI * 2;
      // One side of the body carries the stripe.
      const s = k === 6 && i === 0 ? 2.1 : shade;
      const quad: [number, number, number][] = [
        [r0, y0, a],
        [r1, y1, a],
        [r1, y1, b],
        [r0, y0, a],
        [r1, y1, b],
        [r0, y0, b],
      ];
      for (const [r, y, t] of quad) point(r, y, t, nr, ny, s);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colour, 3));
  return g;
}

const DOWN = new THREE.Vector3(0, -1, 0);

/** `most` is the most joints drawn at once. */
export function createPipes(colour: string, most: number, sides = 10): Pipes {
  const geometry = jointGeometry(sides);
  const material = new THREE.MeshLambertMaterial({ vertexColors: true });
  const mesh = new THREE.InstancedMesh(geometry, material, most);
  mesh.name = 'pipes';
  mesh.frustumCulled = false;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const steel = new THREE.Color(colour);
  mesh.setColorAt(0, steel);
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
        mesh.setColorAt(mesh.count, run.colour ?? steel);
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
      material.dispose();
      mesh.dispose();
    },
  };
}
