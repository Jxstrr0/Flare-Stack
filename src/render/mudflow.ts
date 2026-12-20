// Mud returns over the shale shaker in the 3D window (rig v2). Mud coming
// back up the hole runs over the vibrating screens: the liquid pool spreads
// part way down them, drilled cuttings walk off the far end, and gas in the
// mud makes it froth. On a kick the well gives back more than the pumps put
// in, and the pool surges down the screens until it spills off the end: the
// same warning sign a driller watches for on the shaker camera.
//
// One draw call: the mud on the screens and the cuttings dropping off their
// end are one mesh, drawn by one shader from a few numbers a frame. The
// first rig (?rig=v1) has no shaker, so nothing shows there.
//
// Presentation only: it reads the tour and never changes it. Numbers are in
// src/data/tuning/lease.json (shaker).

import * as THREE from 'three';
import tuning from '../data/tuning/lease.json';

const S = tuning.shaker;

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
  /** The well is on oil-based mud (darker). */
  oilMud: boolean;
  /** What lights a surface out in the air this frame (the sky, plus the floods at night). */
  lit: THREE.Color;
  /** Real seconds, for the flow (stands still with reduced motion). */
  time: number;
  /** Real seconds since the last drawn frame. */
  dt: number;
}

/**
 * How far down the screens the mud pool reaches (0 at the feed, 1 at the end,
 * more = spilling off), for what's coming back (bbl a minute) and returns as
 * a percent of the pumps. Nothing coming back, no pool.
 */
export function shakerReach(flowOutBblMin: number, returnsPct: number): number {
  if (flowOutBblMin <= 0.05) return 0;
  const flow = Math.min(1, flowOutBblMin / S.fullBblMin);
  const surge = Math.max(0, returnsPct - 100) * S.surgePerPct;
  return Math.min(1.3, S.reachIdle + (S.reachFull - S.reachIdle) * flow + surge);
}

const VERTEX = /* glsl */ `
  attribute float aKind;
  varying vec2 vUv;
  varying float vKind;
  void main() {
    vUv = uv;
    vKind = aKind;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

// The screens (kind 0): uv.x across, uv.y down the slope from the feed. The
// liquid pool covers the screens down to uReach with a ragged, moving edge;
// below it damp cuttings creep off the end. The drop (kind 1): cuttings, or
// mud spilling over, falling off the end of the screens.
const FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uReach;
  uniform float uSpeed;
  uniform float uFoam;
  uniform float uCuttings;
  uniform vec3 uMud;
  uniform vec3 uRock;
  uniform vec3 uLit;
  uniform vec2 uSize;
  varying vec2 vUv;
  varying float vKind;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
  }
  void main() {
    vec3 c;
    float a;
    if (vKind < 0.5) {
      // The shaker's shake: a fine fast judder in the pattern.
      vec2 uv = vUv + vec2(0.0, 0.004 * sin(uTime * 180.0));
      float flowY = uv.y * 6.0 - uTime * uSpeed * 6.0;
      float n = noise(vec2(uv.x * 9.0, flowY)) * 0.6 + noise(vec2(uv.x * 23.0, flowY * 2.3)) * 0.4;
      float edge = uReach + 0.06 * (noise(vec2(uv.x * 7.0, uTime * 1.3)) - 0.5);
      float pool = 1.0 - smoothstep(edge - 0.07, edge + 0.01, uv.y);
      // Wet sheen in streaks running down the slope.
      float sheen = pow(noise(vec2(uv.x * 14.0, flowY * 0.7)), 5.0);
      vec3 liquid = uMud * (0.82 + 0.3 * n) + vec3(0.35) * sheen;
      // Gas-cut mud froths: pale round bubbles riding the flow, thickest near the feed.
      vec2 m = vec2(uv.x * uSize.x, uv.y * uSize.y); // metres on the screen
      vec2 q = vec2(m.x * 28.0, (m.y - uTime * uSpeed * uSize.y) * 28.0);
      vec2 cell = floor(q);
      float pick = hash(cell);
      float r = 0.18 + 0.2 * hash(cell + 7.1);
      float bubble = (1.0 - smoothstep(r - 0.06, r, length(fract(q) - 0.5))) * step(1.0 - 0.6 * uFoam, pick);
      float froth = bubble * (1.0 - 0.6 * uv.y) * step(0.01, uFoam);
      liquid = mix(liquid, vec3(0.88, 0.85, 0.78), froth);
      // Cuttings: fine grit creeping off the screens below the pool, slower than the mud.
      vec2 g = vec2(m.x * 45.0, (m.y - uTime * 0.25) * 45.0);
      float grit = step(0.45, hash(floor(g))) * (1.0 - smoothstep(0.25, 0.45, length(fract(g) - 0.5)));
      float rock = grit * uCuttings * (1.0 - pool) * step(uv.y, 1.0);
      c = mix(uRock * (0.75 + 0.5 * hash(floor(g) + 3.3)), liquid, pool);
      a = max(pool * 0.97, rock * 0.9);
    } else {
      // Falling streaks off the end: cuttings, and mud too once the pool spills.
      float spill = clamp((uReach - 1.0) * 4.0, 0.0, 1.0);
      float n = noise(vec2(vUv.x * 11.0, vUv.y * 3.0 + uTime * 5.0));
      float streaks = smoothstep(0.55 - 0.4 * spill, 0.75, n);
      float amount = max(uCuttings * 0.7, spill);
      c = mix(uRock, uMud, spill) * (0.8 + 0.3 * n);
      a = streaks * amount * (1.0 - smoothstep(0.75, 1.0, vUv.y));
    }
    gl_FragColor = vec4(c * uLit, a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export interface MudFlow {
  mesh: THREE.Mesh;
  update(input: ShakerInput): void;
  /** For the tests: how far down the screens the pool reaches now. */
  readonly reach: number;
  dispose(): void;
}

/** The mud on the shaker of a rig whose floor stands `floorHeight` m over the pad. */
export function createMudFlow(floorHeight: number): MudFlow {
  const ground = -floorHeight;
  const yFeed = ground + S.feedUpM;
  const yEnd = ground + S.endUpM;
  const yDrop = yEnd - S.dropM;
  // Two quads: the screens (sloping down from the feed to the end), then the drop off the end.
  const positions = [
    S.x0, yFeed, S.feedZ, S.x1, yFeed, S.feedZ, S.x1, yEnd, S.endZ, S.x0, yEnd, S.endZ,
    S.x0, yEnd, S.endZ + 0.02, S.x1, yEnd, S.endZ + 0.02, S.x1, yDrop, S.endZ + 0.12, S.x0, yDrop, S.endZ + 0.12,
  ];
  const uvs = [0, 0, 1, 0, 1, 1, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1];
  const kinds = [0, 0, 0, 0, 1, 1, 1, 1];
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setAttribute('aKind', new THREE.Float32BufferAttribute(kinds, 1));
  geometry.setIndex([0, 2, 1, 0, 3, 2, 4, 6, 5, 4, 7, 6]);
  geometry.computeBoundingSphere();

  const mudColour = new THREE.Color(S.mud);
  const oilColour = new THREE.Color(S.oilMud);
  const uniforms = {
    uTime: { value: 0 },
    uReach: { value: 0 },
    uSpeed: { value: S.speedMin },
    uFoam: { value: 0 },
    uCuttings: { value: 0 },
    uMud: { value: mudColour.clone() },
    uRock: { value: new THREE.Color(S.cuttings) },
    uLit: { value: new THREE.Color(1, 1, 1) },
    // The screens' size, metres (across, down the slope), so bubbles and grit stay round.
    uSize: { value: new THREE.Vector2(S.x1 - S.x0, Math.hypot(S.endZ - S.feedZ, S.feedUpM - S.endUpM)) },
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'mud-returns';
  mesh.renderOrder = 1;
  mesh.visible = false;
  let reach = 0;
  let cuttings = 0;
  let first = true;

  return {
    mesh,
    get reach() {
      return reach;
    },
    update(input) {
      const want = shakerReach(input.flowOutBblMin, input.returnsPct);
      // The pool spreads and draws back over a second or two, not in one frame.
      const k = first ? 1 : Math.min(1, input.dt * S.easePerSecond);
      reach += (want - reach) * k;
      const wantCuttings = input.flowOutBblMin > 0.05 ? Math.min(1, Math.max(0, input.ropFtHr) / S.fullAtFtHr) : 0;
      cuttings += (wantCuttings - cuttings) * k;
      first = false;
      mesh.visible = reach > 0.01 || cuttings > 0.01;
      if (!mesh.visible) return;
      const flow = Math.min(1, Math.max(0, input.flowOutBblMin) / S.fullBblMin);
      uniforms.uTime.value = input.time;
      uniforms.uReach.value = reach;
      uniforms.uSpeed.value = S.speedMin + S.speedFull * flow;
      uniforms.uFoam.value = Math.min(1, Math.max(0, input.gasUnits) / S.foamUnits);
      uniforms.uCuttings.value = cuttings;
      uniforms.uMud.value.copy(input.oilMud ? oilColour : mudColour);
      uniforms.uLit.value.copy(input.lit);
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}
