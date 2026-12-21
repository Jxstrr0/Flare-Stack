// Exhaust, steam and heat shimmer round the lease in the 3D window (rig v2):
//
//   - Diesel haze drifts off the stacks of the gen sets that are running,
//     thicker the harder they work, with a burst of black smoke when the load
//     jumps and the turbo has to catch up (src/render/engines.ts).
//   - On a cold day the gen sets' exhaust condenses into white plumes, and
//     the boiler house and the shacks' heaters steam too. Warm mud coming
//     back steams off the shaker and rises round the rotary table, right in
//     front of the driller.
//   - On a hot day (Ossara's desert in summer) sky-coloured mirage pools
//     shimmer on the far ground.
//
// The plumes are src/render/plume.ts: one draw call each (diesel, steam,
// mud steam), moved by the shader. The mirage is one ring round the lease.
// The first rig (?rig=v1) has no gen sets, boiler or shaker, so only the
// rotary's steam and the mirage show there.
//
// Presentation only: it reads the tour and never changes it. Numbers are in
// src/data/tuning/lease.json (exhaust).

import * as THREE from 'three';
import tuning from '../data/tuning/lease.json';
import { createPlume, type Plume } from './plume';

const E = tuning.exhaust;

/** How much the cold turns exhaust into steam at this air temperature, 0 (none) to 1 (full). */
export function steamAmount(airTempF: number): number {
  return Math.min(1, Math.max(0, (E.steamF - airTempF) / (E.steamF - E.fullF)));
}

/** How strong the heat shimmer is, 0 to 1, at this air temperature with the sky `dark` (0 day to 1 night). */
export function shimmerAmount(airTempF: number, dark: number): number {
  const heat = Math.min(1, Math.max(0, (airTempF - E.shimmerF) / (E.shimmerFullF - E.shimmerF)));
  return heat * Math.min(1, Math.max(0, 1 - dark * 2));
}

/** What the exhaust shows this frame. */
export interface ExhaustInput {
  /** Air on the lease, °F. */
  airTempF: number;
  /** Each gen set at work: how much of its full load it carries and how black its smoke is, 0 to 1 (a stopped one 0 and 0). */
  engines: readonly { load: number; soot: number; turning: number }[];
  /** Mud coming back up the hole, bbl a minute. */
  flowOutBblMin: number;
  /** How dark the sky is, 0 (day) to 1 (night). */
  dark: number;
  /** The wind over the lease, m/s along x and z. */
  wind: { x: number; z: number };
  /** What lights a surface out in the air this frame. */
  lit: THREE.Color;
  /** The sky's colour overhead (the mirage shows it, lying on the ground). */
  sky: THREE.Color;
  /** Real seconds (stands still with reduced motion). */
  time: number;
}

export interface Exhaust {
  group: THREE.Group;
  update(input: ExhaustInput): void;
  /** For the tests: how strong each part is now. */
  readonly state: { diesel: number; steam: number; mudSteam: number; shimmer: number };
  dispose(): void;
}

const MIRAGE_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

// Pools of sky lying on the far ground: patches along the ring (uv.x round
// it), brightest at the ground and thinning upward, their tops wobbling.
const MIRAGE_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uStrength;
  uniform vec3 uSky;
  varying vec2 vUv;
  float hash(float n) { return fract(sin(n) * 43758.5453); }
  float noise(float x) {
    float i = floor(x);
    float f = fract(x);
    return mix(hash(i), hash(i + 1.0), f * f * (3.0 - 2.0 * f));
  }
  void main() {
    float x = vUv.x * 90.0;
    float pools = smoothstep(0.35, 0.65, noise(x + uTime * 0.05) * 0.7 + noise(x * 2.7 - uTime * 0.08) * 0.3);
    float wobble = 0.03 * sin(vUv.x * 600.0 + uTime * 9.0) + 0.02 * sin(vUv.x * 1500.0 - uTime * 13.0);
    float top = 0.3 + 0.25 * noise(x * 0.6) + wobble;
    // Shimmering streaks across the pools, as the hot air bends the light.
    float streak = 0.75 + 0.25 * sin(vUv.y * 60.0 - uTime * 6.0 + noise(x * 4.0) * 6.0);
    float a = pools * streak * (1.0 - smoothstep(top - 0.25, top, vUv.y)) * uStrength;
    gl_FragColor = vec4(uSky, a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/**
 * The exhaust, steam and shimmer for a rig whose floor stands `floorHeight`
 * m over the pad, with `genSets` gen sets. `kit` is false on the first rig,
 * which has no gen sets, boiler, shacks or shaker in its bake.
 */
export function createExhaust(floorHeight: number, genSets: number, kit: boolean): Exhaust {
  const ground = -floorHeight;
  const group = new THREE.Group();
  group.name = 'exhaust';
  const stacks = kit
    ? E.genSetX.slice(0, genSets).flatMap((x) => [-1, 1].map((side) => ({ x: x + side * E.stackDx, y: ground + E.stackUpM, z: E.stackZ })))
    : [];
  const [bx, bz, bUp] = E.boiler as [number, number, number];
  const steamSources = kit
    ? [...stacks, { x: bx, y: ground + bUp, z: bz }, ...E.heaters.map(([x, z, up]) => ({ x: x!, y: ground + up!, z: z! }))]
    : [];
  const [mx, mz, mUp] = E.warmMud as [number, number, number];
  const mudSources = [...(kit ? [{ x: mx, y: ground + mUp, z: mz }] : []), { x: 0, y: E.rotaryUpM, z: 0 }];

  const parts: Plume[] = [];
  const diesel = stacks.length ? createPlume(stacks, E.diesel, 7101, { colour: E.sootColour, opacity: E.sootOpacity }) : null;
  const steam = steamSources.length ? createPlume(steamSources, E.steam, 7102) : null;
  const mudSteam = createPlume(mudSources, E.mudSteam, 7103);
  for (const p of [diesel, steam, mudSteam]) {
    if (!p) continue;
    parts.push(p);
    group.add(p.mesh);
  }

  const mirageGeometry = new THREE.CylinderGeometry(E.mirageM, E.mirageM, E.mirageHighM, 96, 1, true);
  mirageGeometry.translate(0, ground + E.mirageHighM / 2 - 0.5, 0);
  const mirageUniforms = { uTime: { value: 0 }, uStrength: { value: 0 }, uSky: { value: new THREE.Color() } };
  const mirageMaterial = new THREE.ShaderMaterial({
    uniforms: mirageUniforms,
    vertexShader: MIRAGE_VERTEX,
    fragmentShader: MIRAGE_FRAGMENT,
    transparent: true,
    depthWrite: false,
    side: THREE.BackSide,
    fog: false,
  });
  const mirage = new THREE.Mesh(mirageGeometry, mirageMaterial);
  mirage.visible = false;
  group.add(mirage);

  const state = { diesel: 0, steam: 0, mudSteam: 0, shimmer: 0 };
  const stackGives = stacks.map(() => ({ out: 0, soot: 0 }));
  const noGlow = new THREE.Color(0, 0, 0);
  const steamLit = new THREE.Color();

  return {
    group,
    get state() {
      return { ...state };
    },
    update(input) {
      const cold = steamAmount(input.airTempF);
      // Two stacks to an engine. One that is running always smokes a little.
      stackGives.forEach((s, i) => {
        const e = input.engines[i >> 1];
        s.out = e ? e.turning * (0.3 + 0.7 * Math.min(1, e.load)) : 0;
        s.soot = e?.soot ?? 0;
      });
      const thickest = stackGives.reduce((most, s) => Math.max(most, s.out), 0);
      const returns = Math.min(1, Math.max(0, input.flowOutBblMin) / E.fullBblMin);
      // In the cold the exhaust is steam: the grey haze gives way to the white plume.
      state.diesel = diesel ? thickest * (1 - 0.7 * cold) : 0;
      state.steam = steam ? cold : 0;
      state.mudSteam = cold * returns;
      state.shimmer = shimmerAmount(input.airTempF, input.dark);
      const frame = { time: input.time, wind: input.wind, lit: input.lit, glow: noGlow };
      diesel?.update({ ...frame, strength: thickest > 0 ? 1 - 0.7 * cold : 0, sources: stackGives });
      // Steam scatters the light it's in, so it stays white under the floods at night.
      steamLit.copy(input.lit).multiplyScalar(E.steamGain);
      steam?.update({ ...frame, lit: steamLit, strength: state.steam });
      mudSteam.update({ ...frame, lit: steamLit, strength: state.mudSteam });
      mirage.visible = state.shimmer > 0.01;
      if (mirage.visible) {
        mirageUniforms.uTime.value = input.time;
        mirageUniforms.uStrength.value = E.mirageStrength * state.shimmer;
        mirageUniforms.uSky.value.copy(input.sky);
      }
    },
    dispose() {
      for (const p of parts) p.dispose();
      mirageGeometry.dispose();
      mirageMaterial.dispose();
    },
  };
}
