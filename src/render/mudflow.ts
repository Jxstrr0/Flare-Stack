// The mud over the shale shaker and the cuttings it leaves (rig v2). Mud
// coming back up the hole fills the header box, pours over its weir and pools
// at the foot of the screens; drilled cuttings walk up the slope out of the
// pool, tumble off the lip and slide down the chute to the bin. On a kick the
// well gives back more than the pumps put in, so the pool climbs the screens
// until it runs over the lip, frothing with gas: the same warning sign a
// driller watches for on the shaker camera.
//
// Two draw calls: the mud is one mesh and one shader (the header, the sheet
// over the weir, the pool, and what spills), and the cuttings are one
// instanced lump, moved along the screens in the vertex shader. Both ride on
// the basket. The steel is src/render/gear/shaker.ts.
//
// The flow and the walk are added up here a frame at a time (never speed
// times the clock), so a change of pump rate can't make the mud jump.
//
// Presentation only: it reads the tour and never changes it. Numbers are in
// src/data/tuning/lease.json (shaker) and gear.json (shaker: the machine).

import * as THREE from 'three';
import tuning from '../data/tuning/lease.json';
import gear from '../data/tuning/gear.json';
import { createShakerSteel, screenY } from './gear/shaker';
import type { MachineKit } from './machine';

const S = tuning.shaker;
const G = gear.shaker;

/** What the shaker shows this frame, from the tour. */
export interface ShakerInput {
  /** What is coming out of the well at the surface, bbl a minute (tour.live.flowOutBblMin). */
  flowOutBblMin: number;
  /** Returns compared with pump rate, percent (100 = even). */
  returnsPct: number;
  /** Gas at the shakers, units. */
  gasUnits: number;
  /** How fast the bit is making hole, ft/hr. */
  ropFtHr: number;
  /** Hole drilled, ft: the bin fills with it. */
  holeFt: number;
  /** The well is on oil-based mud (darker). */
  oilMud: boolean;
  /** What lights a surface out in the air this frame (the sky, plus the floods at night). */
  lit: THREE.Color;
  /** The lease floods' light on it (black by day). */
  floods: THREE.Color;
  /** Real seconds since the last drawn frame. */
  dt: number;
  /** Reduced motion: nothing shakes or runs. */
  still: boolean;
}

/**
 * How far up the screens the mud pool reaches (0 at the feed, 1 at the lip,
 * more = spilling off), for what's coming back (bbl a minute) and returns as
 * a percent of the pumps. Nothing coming back, no pool.
 */
export function shakerReach(flowOutBblMin: number, returnsPct: number): number {
  if (flowOutBblMin <= 0.05) return 0;
  const flow = Math.min(1, flowOutBblMin / S.fullBblMin);
  const surge = Math.max(0, returnsPct - 100) * S.surgePerPct;
  return Math.min(1.3, S.reachIdle + (S.reachFull - S.reachIdle) * flow + surge);
}

/**
 * How far the basket is thrown, metres, with the motors at `speed` (0 stopped
 * to 1 running). On the way up and down it passes its springs' own beat (about
 * a third of full speed), where a real basket lurches.
 */
export function basketThrow(speed: number): number {
  if (speed <= 0) return 0;
  const lurch = Math.exp(-(((speed - 0.32) / 0.12) ** 2)) * (G.wobble - 0.3);
  return G.throwM * (Math.min(1, speed * 1.2) + lurch) * Math.min(1, speed * 8);
}

const NOISE = /* glsl */ `
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
  }`;

const { z0, z1, y0, riseM } = G.screen;
const LONG = z1 - z0;

// aKind: 0 the header's pool, 1 the sheet over the weir, 2 the screens, 3 what spills off the lip.
// uv.x runs across, uv.y the way the mud goes.
const VERTEX = /* glsl */ `
  attribute float aKind;
  uniform float uReach;
  uniform float uSurge;
  uniform float uFull;
  uniform float uFlow;
  uniform float uTime;
  uniform vec3 uBasket;
  varying vec2 vUv;
  varying float vKind;
  varying float vDeep;
  varying vec3 vAt;
  ${NOISE}
  void main() {
    vUv = uv;
    vKind = aKind;
    vec3 p = position;
    vDeep = 0.05;
    if (aKind < 0.5) {
      // The header fills up to the weir, higher the harder it flows, and heaves on a surge.
      p.y += uFull * (0.03 + 0.05 * uSurge) - (1.0 - uFull) * 0.35;
      p.y += (noise(p.xz * 6.0 + uTime * 1.4) - 0.5) * (0.02 + 0.07 * uSurge) * uFull;
    } else if (aKind < 1.5) {
      p.z += (noise(vec2(uv.x * 9.0, uv.y * 2.0 - uFlow * 3.0)) - 0.5) * 0.05 * uv.y + 0.07 * uSurge * uv.y;
      p.y += uFull * (0.03 + 0.05 * uSurge) * (1.0 - uv.y);
      p += uBasket * uv.y;
    } else if (aKind < 2.5) {
      // The pool lies level against the climbing screens: it is deep at the feed and runs out at uReach.
      float level = ${y0.toFixed(4)} + ${riseM.toFixed(4)} * uReach + 0.012;
      float ripple = (noise(vec2(uv.x * 7.0, uv.y * 11.0 - uFlow * 4.0)) - 0.5) * (0.018 + 0.05 * uSurge);
      vDeep = level - p.y;
      p.y = max(p.y + 0.004, level + ripple * smoothstep(0.0, 0.05, vDeep));
      p += uBasket;
    } else {
      p.z += uv.y * 0.14 * (0.5 + uSurge) + (noise(vec2(uv.x * 10.0, uv.y * 3.0 - uFlow * 4.0)) - 0.5) * 0.06 * uv.y;
      p += uBasket * (1.0 - uv.y);
    }
    vAt = p;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`;

const FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uFlow;
  uniform float uWalk;
  uniform float uReach;
  uniform float uFull;
  uniform float uFoam;
  uniform float uSurge;
  uniform float uCuttings;
  uniform vec3 uMud;
  uniform vec3 uRock;
  uniform vec3 uLit;
  uniform vec3 uEye;
  varying vec2 vUv;
  varying float vKind;
  varying float vDeep;
  varying vec3 vAt;
  ${NOISE}
  float swell(vec2 q) { return noise(q) * 0.62 + noise(q * 2.7 + 5.3) * 0.38; }
  void main() {
    // Metres along and across, dragged along with the flow.
    float run = vKind < 0.5 ? 0.25 : vKind < 1.5 ? 3.0 : vKind < 2.5 ? 1.0 : 2.6;
    vec2 m = vec2(vAt.x, vKind > 0.5 && vKind < 1.5 || vKind > 2.5 ? -vAt.y * 0.55 : vAt.z);
    vec2 q = vec2(m.x * 6.5, m.y * 5.0 - uFlow * run * 5.0);
    if (vKind < 0.5) q += vec2(sin(uTime * 0.7 + m.y * 5.0), cos(uTime * 0.6 + m.x * 4.0)) * 0.35;
    float h = swell(q);
    vec2 slope = vec2(swell(q + vec2(0.12, 0.0)) - h, swell(q + vec2(0.0, 0.12)) - h) / 0.12;
    vec3 n = normalize(vec3(-slope.x * 0.3, 1.0, -slope.y * 0.3));
    vec3 toEye = normalize(uEye - vAt);
    float rim = pow(1.0 - clamp(dot(n, toEye), 0.0, 1.0), 4.0);
    float glint = pow(clamp(dot(reflect(-toEye, n), normalize(vec3(0.35, 0.85, 0.4))), 0.0, 1.0), 70.0);
    vec3 c = uMud * (0.72 + 0.4 * h);
    // Gas-cut mud goes pale and frothy: a foam that rides the flow, in two sizes of bubble.
    float raft = smoothstep(0.72 - 0.42 * uFoam, 0.92 - 0.36 * uFoam, noise(q * 0.8 + 3.0) * 0.7 + noise(q * 2.3) * 0.3) * step(0.01, uFoam);
    // Bubbles crowd together like cells, never in rows: each a small dome with
    // a glint on it, dark where they meet. Too far off to make out, they melt
    // into their average.
    vec2 b = vec2(m.x, m.y - uFlow * run);
    b = b * 85.0 + vec2(noise(b * 9.0), noise(b * 9.0 + 7.7)) * 1.5;
    vec3 near = vec3(9.0, 0.0, 0.0);
    for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
      vec2 cell = floor(b) + vec2(i, j);
      vec2 to = cell + vec2(hash(cell + 1.7), hash(cell + 4.9)) - b;
      // Bubbles differ in size: a big one crowds its neighbours out.
      float d = length(to) - 0.35 * hash(cell + 2.3);
      if (d < near.x) near = vec3(d, to);
    }
    float dome = 1.0 - smoothstep(0.0, 0.6, near.x);
    float froth = mix(dome * 0.7 + 0.5 * (1.0 - smoothstep(0.05, 0.2, length(near.yz + vec2(0.12, 0.16)))), 0.45, clamp(length(fwidth(b)) - 0.35, 0.0, 1.0));
    vec3 pale = mix(uMud, vec3(0.74, 0.66, 0.52), 0.42);
    c = mix(c, pale * (0.7 + 0.4 * h), uFoam * 0.35);
    c = mix(c, pale * (0.62 + 0.75 * froth), raft * 0.75);
    c += (rim * 0.22 + glint * 0.3) * (1.0 - 0.7 * raft);
    float a = 1.0;
    if (vKind < 0.5) a = smoothstep(0.0, 0.05, uFull);
    else if (vKind < 1.5) {
      // Thin where little flows: it breaks into fingers.
      float finger = noise(vec2(m.x * 9.0, 2.0)) * 0.7 + noise(vec2(m.x * 22.0, m.y * 4.0 - uFlow * 6.0)) * 0.3;
      a = smoothstep(0.75 - 0.85 * uFull, 0.85 - 0.75 * uFull, finger) * smoothstep(0.0, 0.06, uFull);
    } else if (vKind < 2.5) {
      // The pool's ragged edge, then damp grit creeping up the last of the slope.
      float ragged = (noise(vec2(m.x * 8.0, uTime * 0.8)) - 0.5) * 0.02 + (noise(vec2(m.x * 22.0, uTime * 2.0)) - 0.5) * 0.008;
      float pool = smoothstep(-0.012, 0.012, vDeep + ragged) * step(0.01, uReach);
      vec2 g = vec2(m.x, m.y - uWalk);
      float bed = noise(g * 13.0) * 0.55 + noise(g * 37.0) * 0.45;
      float grit = smoothstep(0.72 - 0.42 * uCuttings, 0.8 - 0.35 * uCuttings, bed) * step(0.01, uCuttings) * (1.0 - pool);
      vec3 damp = uRock * (0.45 + 0.75 * hash(floor(g * 130.0)));
      // Just past the edge the screen is still wet.
      float wet = (1.0 - pool) * smoothstep(-0.05, -0.01, vDeep) * step(0.01, uReach);
      c = mix(mix(uMud * 0.55, damp, grit), c, pool);
      a = max(max(pool, grit * 0.92), wet * 0.5);
      // Bare screen: its weave, until it's too far off to make out.
      vec2 weave = m * 190.0;
      float holes = (1.0 - smoothstep(0.2, 0.36, max(abs(fract(weave.x) - 0.5), abs(fract(weave.y) - 0.5)))) * clamp(1.2 - length(fwidth(weave)), 0.0, 1.0);
      c = a > 0.02 ? c : vec3(0.02);
      a = max(a, holes * 0.6 * (1.0 - a));
    } else {
      float spill = clamp((uReach - 0.96) * 6.0, 0.0, 1.0);
      float strand = noise(vec2(m.x * 7.0, vUv.y * 1.2 - uFlow * 5.0)) * 0.6 + noise(vec2(m.x * 19.0, vUv.y * 2.5 - uFlow * 9.0)) * 0.4;
      a = smoothstep(0.85 - 0.75 * spill, 1.0 - 0.6 * spill, strand) * step(0.001, spill) * (1.0 - smoothstep(0.85, 1.0, vUv.y));
    }
    if (a < 0.02) discard;
    gl_FragColor = vec4(c * uLit, a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

// Each lump runs its own way along the same path: out of the pool, up the
// screens in little hops, off the lip, down the chute, into the bin.
const ROCK_VERTEX = /* glsl */ `
  attribute vec4 aSeed;
  uniform float uWalk;
  uniform float uReach;
  uniform float uCuttings;
  uniform float uHop;
  uniform vec3 uBasket;
  varying vec3 vN;
  varying float vTone;
  mat3 about(vec3 k, float a) {
    float c = cos(a);
    float s = sin(a);
    float t = 1.0 - c;
    return mat3(t * k.x * k.x + c, t * k.x * k.y + s * k.z, t * k.x * k.z - s * k.y, t * k.x * k.y - s * k.z, t * k.y * k.y + c, t * k.y * k.z + s * k.x, t * k.x * k.z + s * k.y, t * k.y * k.z - s * k.x, t * k.z * k.z + c);
  }
  void main() {
    float way = fract(aSeed.x + uWalk * 0.3);
    float start = clamp(uReach - 0.1 - 0.25 * aSeed.y, 0.02, 0.9);
    vec3 at = vec3((aSeed.z - 0.5) * ${(G.halfWidth * 2 - 0.16).toFixed(3)}, 0.0, 0.0);
    float turn = aSeed.w * 6.28 + way * 9.0;
    vec3 lip = vec3(at.x, ${(y0 + riseM).toFixed(4)}, ${(z1 + 0.03).toFixed(4)});
    vec3 c0 = vec3(at.x, ${(G.chute.y0 - 0.09).toFixed(4)}, ${(G.chute.z0 + 0.14).toFixed(4)});
    vec3 c1 = vec3(at.x, ${(G.chute.y1 + 0.04).toFixed(4)}, ${G.chute.z1.toFixed(4)});
    vec3 end = vec3(at.x * 0.9, ${(-G.at[1]! + G.bin.highM * 0.75).toFixed(4)}, ${(G.chute.z1 + 0.32).toFixed(4)});
    if (way < 0.62) {
      float s = mix(start, 1.0, way / 0.62);
      at.y = ${y0.toFixed(4)} + ${riseM.toFixed(4)} * s + 0.008;
      at.z = ${z0.toFixed(4)} + ${LONG.toFixed(4)} * s;
      at.y += uHop * 0.016 * abs(sin(way * 95.0 + aSeed.w * 40.0));
      at += uBasket;
    } else if (way < 0.68) {
      float f = (way - 0.62) / 0.06;
      at = mix(lip, c0, vec3(f, f * f, f));
      turn += f * 5.0;
    } else if (way < 0.9) {
      float f = (way - 0.68) / 0.22;
      at = mix(c0, c1, f * (0.55 + 0.45 * f));
      at.x += sin(f * 7.0 + aSeed.w * 9.0) * 0.03;
      turn += f * 7.0;
    } else {
      float f = (way - 0.9) / 0.1;
      at = mix(c1, end, vec3(f, f * f, f));
      turn += f * 6.0;
    }
    // More of them the faster the bit makes hole; each grows out of the mud and is gone in the bin.
    float show = smoothstep(aSeed.y * 0.95, aSeed.y * 0.95 + 0.08, uCuttings);
    float size = (0.012 + 0.024 * aSeed.w * aSeed.w) * show * smoothstep(0.0, 0.05, way) * (1.0 - smoothstep(0.97, 1.0, way));
    mat3 r = about(normalize(vec3(aSeed.w - 0.3, 0.4, aSeed.z - 0.5)), turn);
    vN = r * normal;
    vTone = 0.65 + 0.6 * fract(aSeed.w * 7.7);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(at + r * (position * vec3(1.35, 0.7, 1.0)) * size, 1.0);
  }
`;
const ROCK_FRAGMENT = /* glsl */ `
  uniform vec3 uRock;
  uniform vec3 uLit;
  varying vec3 vN;
  varying float vTone;
  void main() {
    vec3 n = normalize(vN);
    float day = 0.45 + 0.55 * clamp(dot(n, normalize(vec3(0.35, 0.85, 0.4))), 0.0, 1.0);
    gl_FragColor = vec4(uRock * vTone * day * uLit, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export interface MudFlow {
  /** The shaker, its mud and its cuttings. */
  group: THREE.Group;
  update(input: ShakerInput): void;
  /** For the tests: how far up the screens the pool reaches now. */
  readonly reach: number;
  /** For the tests: how fast the motors turn now, 0 to 1. */
  readonly running: number;
  dispose(): void;
}

function mudGeometry(): THREE.BufferGeometry {
  const at: number[] = [];
  const uvs: number[] = [];
  const kinds: number[] = [];
  const index: number[] = [];
  const sheet = (kind: number, across: number, along: number, point: (u: number, v: number) => [number, number, number]): void => {
    const first = at.length / 3;
    for (let j = 0; j <= along; j++) {
      for (let i = 0; i <= across; i++) {
        const u = i / across;
        const v = j / along;
        at.push(...point(u, v));
        uvs.push(u, v);
        kinds.push(kind);
        if (i < across && j < along) {
          const a = first + j * (across + 1) + i;
          index.push(a, a + across + 1, a + 1, a + 1, a + across + 1, a + across + 2);
        }
      }
    }
  };
  const w = G.halfWidth;
  const H = G.header;
  const x = (u: number, half: number): number => (u * 2 - 1) * half;
  sheet(0, 10, 4, (u, v) => [x(u, w + 0.03), H.weirM, H.z0 + 0.02 + v * (H.z1 - H.z0 + 0.03)]);
  // Over the weir and down onto the first screen: slow at the top, falling faster.
  sheet(1, 14, 7, (u, v) => [x(u, w - 0.03), H.weirM + 0.005 - v * v * (H.weirM - y0 - 0.03), H.z1 + 0.03 + v * 0.27]);
  sheet(2, 14, 26, (u, v) => [x(u, w - 0.035), screenY(z0 + v * LONG), z0 + v * LONG]);
  sheet(3, 14, 6, (u, v) => [x(u, w - 0.05), y0 + riseM + 0.01 - v * v * 0.36, z1 + 0.02 + v * 0.1]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setAttribute('aKind', new THREE.Float32BufferAttribute(kinds, 1));
  g.setIndex(index);
  g.computeBoundingSphere();
  return g;
}

/** The shaker of a rig whose floor stands `floorHeight` m over the pad and reaches `floorHalf` m out. */
export function createMudFlow(kit: MachineKit, floorHeight: number, floorHalf: number, small = false): MudFlow {
  const group = new THREE.Group();
  group.name = 'mud-returns';
  group.position.set(G.at[0]!, G.at[1]! - floorHeight, G.at[2]!);
  const steel = createShakerSteel(kit, floorHeight, floorHalf);
  group.add(steel.mesh);

  const mudColour = new THREE.Color(S.mud);
  const oilColour = new THREE.Color(S.oilMud);
  const uniforms = {
    uTime: { value: 0 },
    uFlow: { value: 0 },
    uWalk: { value: 0 },
    uReach: { value: 0 },
    uFull: { value: 0 },
    uSurge: { value: 0 },
    uFoam: { value: 0 },
    uCuttings: { value: 0 },
    uHop: { value: 0 },
    uBasket: { value: new THREE.Vector3() },
    uMud: { value: mudColour.clone() },
    uRock: { value: new THREE.Color(S.cuttings) },
    uLit: { value: new THREE.Color(1, 1, 1) },
    uEye: { value: new THREE.Vector3() },
  };
  const geometry = mudGeometry();
  const material = new THREE.ShaderMaterial({ uniforms, vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  const mud = new THREE.Mesh(geometry, material);
  mud.renderOrder = 1;
  // The sheen needs the eye in the shaker's own frame (the window's camera and the shaker camera both draw it).
  mud.onBeforeRender = (_r, _s, camera) => void group.worldToLocal(uniforms.uEye.value.setFromMatrixPosition(camera.matrixWorld));
  group.add(mud);

  const count = small ? S.lumps / 2 : S.lumps;
  const lump = new THREE.OctahedronGeometry(1, 0);
  const rocks = new THREE.InstancedBufferGeometry();
  rocks.setAttribute('position', lump.getAttribute('position'));
  rocks.setAttribute('normal', lump.getAttribute('normal'));
  const seeds = new Float32Array(count * 4);
  // A fixed scatter (golden-ratio steps), so it looks the same every visit.
  for (let i = 0; i < count; i++) seeds.set([(i * 0.618034) % 1, (i * 0.754878) % 1, (i * 0.569841) % 1, (i * 0.8191725) % 1], i * 4);
  rocks.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 4));
  rocks.instanceCount = count;
  // From the header to the bin.
  rocks.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, -0.5, 1), 3.2);
  const rockMaterial = new THREE.ShaderMaterial({ uniforms, vertexShader: ROCK_VERTEX, fragmentShader: ROCK_FRAGMENT });
  const lumps = new THREE.Mesh(rocks, rockMaterial);
  group.add(lumps);

  let reach = 0;
  let cuttings = 0;
  let foam = 0;
  let speed = 0;
  let beat = 0;
  let quietS = Infinity;
  let heap: number | null = null;
  let first = true;
  const basket = uniforms.uBasket.value;
  const flood = new THREE.Color();

  return {
    group,
    get reach() {
      return reach;
    },
    get running() {
      return speed;
    },
    update(input) {
      const flowing = input.flowOutBblMin > 0.05;
      const want = shakerReach(input.flowOutBblMin, input.returnsPct);
      // The pool spreads and draws back over a second or two, not in one frame.
      const k = first ? 1 : 1 - Math.exp(-input.dt * S.easePerSecond);
      reach += (want - reach) * k;
      cuttings += ((flowing ? Math.min(1, Math.max(0, input.ropFtHr) / S.fullAtFtHr) : 0) - cuttings) * k * 0.6;
      foam += (Math.min(1, Math.max(0, input.gasUnits) / S.foamUnits) - foam) * k;
      // The motors: on with the first mud, off a while after the last.
      quietS = flowing ? 0 : quietS + input.dt;
      const on = quietS < G.idleS ? 1 : 0;
      speed = first || input.still ? on : on > speed ? Math.min(1, speed + input.dt / G.runUpS) : Math.max(0, speed - input.dt / G.runUpS);
      const full = (Math.floor(input.holeFt) % G.binFt) / G.binFt;
      heap = heap === null || input.still ? full : heap + (full - heap) * (1 - Math.exp(-input.dt * 0.8));
      first = false;

      const flow = Math.min(1, Math.max(0, input.flowOutBblMin) / S.fullBblMin);
      const dt = input.still ? 0 : input.dt;
      uniforms.uTime.value += dt;
      uniforms.uFlow.value += dt * (S.speedMin + S.speedFull * flow);
      uniforms.uWalk.value += dt * S.walkMps * speed;
      beat += dt * Math.PI * 2 * G.throwHz * Math.max(0.3, speed);
      const thrown = input.still ? 0 : basketThrow(speed);
      // Straight up the slope and back, a hair of sideways in it.
      basket.set(Math.sin(beat * 0.51) * thrown * 0.12, Math.sin(beat) * thrown, Math.sin(beat) * thrown);
      steel.update(basket, Math.sin(beat + 0.6) * thrown * 0.35, heap);
      uniforms.uReach.value = reach;
      uniforms.uFull.value = Math.min(1, reach / S.reachIdle);
      uniforms.uSurge.value = Math.min(1, Math.max(0, reach - S.reachFull) / 0.5);
      uniforms.uFoam.value = foam;
      uniforms.uCuttings.value = cuttings;
      uniforms.uHop.value = input.still ? 0 : speed;
      uniforms.uMud.value.copy(input.oilMud ? oilColour : mudColour);
      // Wet mud drinks the light: less of the sky than dry steel, and its share of the floods.
      uniforms.uLit.value.copy(input.lit).multiplyScalar(0.62).add(flood.copy(input.floods).multiplyScalar(0.55));
            lumps.visible = cuttings > 0.01;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
      lump.dispose();
      rocks.dispose();
      rockMaterial.dispose();
    },
  };
}
