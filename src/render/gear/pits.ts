// The mud pits: the tank the pumps draw from, open on top so you can watch its
// level. It creeps up on a gain and drops on losses (the first sign of a
// kick), foams with gas and swirls round the agitators' paddles.
//
// The mud-gas separator stands beside the shaker's tank and is part of the
// same mesh: gas and mud from the choke go in, the gas leaves up its vent and
// the mud's level bobs in its sight glass, higher the more gas there is.
//
// The level is drawn much bigger than life: 10 bbl in a tank this size is a
// few centimetres, too little to see from the walkway.

import * as THREE from 'three';
import tuning from '../../data/tuning/gear.json';
import { box, rod, tube, turned, type MachineKit } from '../machine';
import { GearBuilder, bar, pipeRun, type Look } from './kit';

const T = tuning.pits;

/** How far under the deck the mud stands, metres, with the pits `gainBbl` up (or down) on where they were. */
export function mudUnderDeck(gainBbl: number): number {
  return Math.min(T.underMost, Math.max(T.underLeast, T.underM - gainBbl * T.perBblM));
}

export interface PitsInput {
  gainBbl: number;
  gasUnits: number;
  /** The mud's colour, and what lights it (the sky, and the floods at night). */
  mud: THREE.Color;
  lit: THREE.Color;
  floods: THREE.Color;
  dt: number;
  still: boolean;
}

export interface Pits {
  group: THREE.Group;
  update(input: PitsInput): void;
  /** For the tests: how far under the deck the mud stands now. */
  readonly under: number;
  dispose(): void;
}

const VERTEX = /* glsl */ `
  varying vec3 vAt;
  void main() {
    vAt = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`;
// Each agitator turns the mud round it: slow far out, a dimple in the middle.
const FRAGMENT = /* glsl */ `
  uniform vec2 uPaddles[ ${T.paddles.length} ];
  uniform float uTurn;
  uniform float uFoam;
  uniform float uUnder;
  uniform vec3 uMud;
  uniform vec3 uLit;
  uniform vec3 uEye;
  varying vec3 vAt;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
  }
  // Two copies of the swirl half a cycle apart, faded over each other, so it never winds up tight.
  float swirl(vec2 p, float phase) {
    float h = 0.0;
    float all = 0.0;
    for (int k = 0; k < ${T.paddles.length}; k++) {
      vec2 d = p - uPaddles[k];
      float r = length(d);
      float a = phase * 2.4 / (0.35 + r);
      vec2 q = mat2(cos(a), -sin(a), sin(a), cos(a)) * d;
      float w = exp(-r * 1.3);
      h += w * (noise(q * 3.2 + float(k) * 9.0) * 0.65 + noise(q * 8.0) * 0.35);
      all += w;
    }
    return h / max(all, 0.0001);
  }
  void main() {
    float a = fract(uTurn);
    float b = fract(uTurn + 0.5);
    float h = mix(swirl(vAt.xz, b), swirl(vAt.xz, a), 1.0 - abs(a * 2.0 - 1.0));
    float near = 9.0;
    for (int k = 0; k < ${T.paddles.length}; k++) near = min(near, length(vAt.xz - uPaddles[k]));
    vec3 toEye = normalize(uEye - vAt);
    float slope = (h - 0.5) * 0.5;
    float rim = pow(1.0 - clamp(toEye.y + slope * 0.4, 0.0, 1.0), 3.0);
    vec3 c = uMud * (0.68 + 0.55 * h) * (0.7 + 0.3 * smoothstep(0.0, 0.5, near));
    float raft = smoothstep(0.75 - 0.5 * uFoam, 0.95 - 0.45 * uFoam, h + 0.25 * noise(vAt.xz * 30.0)) * step(0.01, uFoam);
    c = mix(c, mix(uMud, vec3(0.74, 0.66, 0.52), 0.42) * (0.7 + 0.5 * noise(vAt.xz * 60.0)), raft * 0.8);
    c += rim * 0.2 * (1.0 - raft);
    // Down in the tank it stands in the walls' shade.
    float wall = min(min(vAt.x - ${T.x[0]!.toFixed(2)}, ${T.x[1]!.toFixed(2)} - vAt.x), min(vAt.z - ${T.z[0]!.toFixed(2)}, ${T.z[1]!.toFixed(2)} - vAt.z));
    c *= 1.0 - 0.55 * exp(-wall * 2.2 / (0.4 + uUnder));
    gl_FragColor = vec4(c * uLit, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

export function createPits(kit: MachineKit, floorHeight: number): Pits {
  const group = new THREE.Group();
  group.name = 'mud-pits';
  const top = T.deckUpM;
  group.position.y = top - floorHeight;
  const [x0, x1] = T.x as [number, number];
  const [z0, z1] = T.z as [number, number];
  const wide = x1 - x0;
  const long = z1 - z0;
  const mx = (x0 + x1) / 2;
  const mz = (z0 + z1) / 2;
  const deep = 1.9;
  const b = new GearBuilder();
  const steel: Look = { surface: 'steel', mud: 0.25 };
  const inside: Look = { surface: 'steel', mud: 0.95, shade: 0.35 };

  // --- The deck round the open pit, a kerb round the hole, the walls down to the mud.
  for (const s of [-1, 1]) {
    const outX = s < 0 ? T.outerX[0]! : T.outerX[1]!;
    const edgeX = s < 0 ? x0 : x1;
    b.add(box(Math.abs(outX - edgeX), 0.05, T.outerZ[1]! - T.outerZ[0]!, 0), steel, [(outX + edgeX) / 2, -0.025, (T.outerZ[0]! + T.outerZ[1]!) / 2]);
    const outZ = s < 0 ? T.outerZ[0]! : T.outerZ[1]!;
    const edgeZ = s < 0 ? z0 : z1;
    b.add(box(wide, 0.05, Math.abs(outZ - edgeZ), 0), steel, [mx, -0.025, (outZ + edgeZ) / 2]);
    b.add(box(0.05, 0.12, long + 0.05), { ...steel, mud: 0.6 }, [edgeX, 0.05, mz]);
    b.add(box(wide, 0.12, 0.05), { ...steel, mud: 0.6 }, [mx, 0.05, edgeZ]);
    b.add(box(0.03, deep, long, 0), inside, [edgeX + s * 0.015, -deep / 2, mz]);
    b.add(box(wide, deep, 0.03, 0), inside, [mx, -deep / 2, edgeZ + s * 0.015]);
  }
  // A baffle across the middle, and the walkway over it.
  b.add(box(wide, deep, 0.06, 0), inside, [mx, -deep / 2 - 0.12, mz]);
  b.add(box(wide, 0.05, 0.7), steel, [mx, 0.02, mz]);
  for (const s of [-1, 1]) {
    for (const y of [0.55, 1.05]) b.add(bar(0.022, wide, 6), { surface: 'yellow' }, [x0, y, mz + s * 0.34], [0, 0, -Math.PI / 2]);
    for (let k = 0; k <= 3; k++) b.add(bar(0.022, 1.05, 6), { surface: 'yellow' }, [x0 + 0.05 + ((wide - 0.1) * k) / 3, 0, mz + s * 0.34]);
  }

  // --- The agitators: a beam over the pit, a motor and gearbox, a shaft with paddles down in the mud.
  const motor = (px: number, pz: number): void => {
    b.add(turned([[0, 0], [0.24, 0], [0.24, 0.05], [0.19, 0.09], [0.19, 0.3], [0.23, 0.32], [0.23, 0.37], [0, 0.37]], 14), { surface: 'blue', mud: 0.25 }, [px, 0.25, pz]);
    const fins: [number, number][] = [[0, 0], [0.13, 0]];
    for (let k = 0; k < 7; k++) fins.push([0.13, 0.03 + k * 0.05], [0.155, 0.033 + k * 0.05], [0.155, 0.05 + k * 0.05], [0.13, 0.053 + k * 0.05]);
    fins.push([0.13, 0.42], [0.16, 0.43], [0.15, 0.55], [0.06, 0.58], [0, 0.58]);
    b.add(turned(fins, 14), { surface: 'blue', mud: 0.1 }, [px, 0.62, pz]);
    b.add(box(0.13, 0.16, 0.1), { surface: 'blue' }, [px + 0.17, 0.85, pz]);
  };
  // The shaker's tank is decked over: only its motors show.
  for (const z of T.shakerTankMotorsZ) motor(T.paddles[0]![0]!, z);
  T.paddles.forEach(([px, pz], i) => {
    const part = 1 + i;
    for (const s of [-1, 1]) b.add(box(wide + 0.3, 0.14, 0.08), { surface: 'blue', mud: 0.4 }, [mx, 0.14, pz! + s * 0.2]);
    b.add(box(0.62, 0.04, 0.55), { surface: 'blue', mud: 0.3 }, [px!, 0.23, pz!]);
    motor(px!, pz!);
    b.add(rod(0.035, 2.1, 10), { surface: 'steel', part, mud: 0.8 }, [px!, -0.85, pz!]);
    b.add(turned([[0, 0], [0.09, 0], [0.09, 0.12], [0, 0.12]], 8), { surface: 'steel', part }, [px!, 0.05, pz!]);
    // One painted key, so you can see it turn.
    b.add(box(0.05, 0.1, 0.035), { surface: 'orange', part }, [px! + 0.095, 0.11, pz!]);
    for (let k = 0; k < 4; k++) b.add(box(0.55, 0.12, 0.025), { surface: 'steel', part, mud: 1 }, [px! + Math.cos((k * Math.PI) / 2) * 0.3, -T.underM - 0.3, pz! - Math.sin((k * Math.PI) / 2) * 0.3], [0.5, (k * Math.PI) / 2, 0]);
  });
  // The mud guns' line along one side, with a jet elbow down over each half.
  b.add(pipeRun([[x1 - 0.12, 0.2, z0 + 0.2], [x1 - 0.12, 0.2, z1 - 0.2]], 0.05, 0.1, 8), { ...steel, mud: 0.5 });
  for (const z of [z0 + 1.1, z1 - 1.1]) b.add(pipeRun([[x1 - 0.12, 0.2, z], [x1 - 0.45, 0.24, z], [x1 - 0.6, -0.4, z]], 0.035, 0.1, 7), { ...steel, mud: 0.7 });

  // --- The mud-gas separator, its foot on the mats.
  const FLOAT = 1 + T.paddles.length;
  const [sx, sz] = T.separator.at as [number, number];
  const foot = 0.2 - top;
  const white: Look = { surface: 'white', mud: 0.12 };
  b.add(turned([[0, 0.3], [0.25, 0.34], [0.42, 0.46], [0.45, 0.6], [0.45, 3.3], [0.42, 3.44], [0.25, 3.56], [0.1, 3.6], [0.1, 3.72], [0, 3.72]], 24), white, [sx, foot, sz]);
  for (const y of [0.62, 1.95, 3.28]) b.add(new THREE.TorusGeometry(0.455, 0.02, 5, 24), white, [sx, foot + y, sz], [Math.PI / 2, 0, 0]);
  b.add(rod(0.17, 0.06, 16), steel, [sx, foot + 3.7, sz]);
  for (let k = 0; k < 4; k++) {
    const a = Math.PI / 4 + (k * Math.PI) / 2;
    b.add(box(0.09, 0.75, 0.09), steel, [sx + Math.cos(a) * 0.4, foot + 0.37, sz + Math.sin(a) * 0.4], [0, -a, 0]);
  }
  // The manway, the inlet from the choke, and the mud's way back to the tank.
  b.add(rod(0.24, 0.12, 18), white, [sx + 0.46, foot + 1.3, sz], [0, 0, Math.PI / 2]);
  b.add(rod(0.28, 0.035, 18), steel, [sx + 0.52, foot + 1.3, sz], [0, 0, Math.PI / 2]);
  b.add(pipeRun([[sx + 0.95, foot, sz - 0.2], [sx + 0.95, foot + 2.6, sz - 0.2], [sx + 0.4, foot + 2.6, sz - 0.1]], 0.06, 0.18, 8), steel);
  b.add(tube([[sx - 0.25, foot + 0.5, sz], [sx - 0.62, foot + 0.6, sz], [sx - 0.62, foot + 2.3, sz], [sx - 0.8, foot + 2.7, sz - 0.05], [sx - 1.05, foot + 2.5, sz - 0.1]], 0.07, 16, 8), { ...steel, mud: 0.6 });
  // The sight glass: a dark slot up its side with the level in it.
  const glassAt = (r: number, y: number): [number, number, number] => [sx - Math.SQRT1_2 * r, foot + y, sz + Math.SQRT1_2 * r];
  b.add(box(0.1, 1.5, 0.05), { surface: 'steelDark' }, glassAt(0.47, 1.65), [0, -Math.PI / 4, 0]);
  b.add(box(0.06, 1.36, 0.02, 0), { surface: 'dark', worn: 0 }, glassAt(0.495, 1.65), [0, -Math.PI / 4, 0]);
  b.add(box(0.075, 0.09, 0.02, 0), { surface: 'orange', worn: 0, part: FLOAT }, glassAt(0.51, 1.1), [0, -Math.PI / 4, 0]);

  const { mesh, parts } = b.build(kit, 'pits-steel', 2 + T.paddles.length);
  group.add(mesh);

  const uniforms = {
    uPaddles: { value: T.paddles.map(([x, z]) => new THREE.Vector2(x, z)) },
    uTurn: { value: 0 },
    uFoam: { value: 0 },
    uUnder: { value: T.underM },
    uMud: { value: new THREE.Color() },
    uLit: { value: new THREE.Color() },
    uEye: { value: new THREE.Vector3() },
  };
  const geometry = new THREE.PlaneGeometry(wide, long).rotateX(-Math.PI / 2).translate(mx, 0, mz);
  const material = new THREE.ShaderMaterial({ uniforms, vertexShader: VERTEX, fragmentShader: FRAGMENT });
  const mud = new THREE.Mesh(geometry, material);
  mud.onBeforeRender = (_r, _s, camera) => void mud.worldToLocal(uniforms.uEye.value.setFromMatrixPosition(camera.matrixWorld));
  group.add(mud);

  const flood = new THREE.Color();
  const back = new THREE.Matrix4();
  let under: number | null = null;
  let angle = 0;
  let clock = 0;
  return {
    group,
    get under() {
      return under ?? T.underM;
    },
    update(input) {
      const want = mudUnderDeck(input.gainBbl);
      const k = under === null || input.still ? 1 : 1 - Math.exp(-input.dt / T.easeS);
      under = (under ?? want) + (want - (under ?? want)) * k;
      mud.position.y = -under;
      if (!input.still) {
        clock += input.dt;
        angle = (angle + (input.dt * T.rpm * Math.PI * 2) / 60) % (Math.PI * 2);
        uniforms.uTurn.value = (uniforms.uTurn.value + input.dt * 0.11) % 1;
      }
      T.paddles.forEach(([x, z], i) => parts[1 + i]!.makeRotationY(angle + i).setPosition(x!, 0, z!).multiply(back.makeTranslation(-x!, 0, -z!)));
      uniforms.uFoam.value += (Math.min(1, input.gasUnits / T.foamUnits) - uniforms.uFoam.value) * k;
      // The separator's level works up and down as slugs of gas come through.
      const gas = uniforms.uFoam.value;
      parts[FLOAT]!.makeTranslation(0, T.separator.riseM * gas * (0.75 + 0.17 * Math.sin(clock * 1.7) + 0.08 * Math.sin(clock * 4.3)), 0);
      uniforms.uUnder.value = under;
      uniforms.uMud.value.copy(input.mud);
      uniforms.uLit.value.copy(input.lit).multiplyScalar(0.62).add(flood.copy(input.floods).multiplyScalar(0.55));
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}
