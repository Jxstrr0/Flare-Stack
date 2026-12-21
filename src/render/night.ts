// Night shift lighting in the 3D window: the touches that make a night tour
// feel like one, on both the first baked rig and rig v2.
//
//   - The floods are sodium lamps: at dusk they strike a dim pinkish glow and
//     warm up to full orange over a few game minutes (sodiumLevel).
//   - Soft beams hang under each flood, faint on a clear night and strong in
//     falling snow or frosty air, where the light catches in the air.
//   - The flare stack out past the lease keeps its pilot lit day and night,
//     and the flame grows when gas comes out of the well: gas at the shakers,
//     and above all gas sent to the flare through the gas buster while a kick
//     is circulated out (src/render/flareburn.ts says how hard it burns). The
//     small pilot burns blue at the root; a growing flame turns yellow, then
//     deep orange, licks harder, leans downwind and, burning hard, trails
//     black smoke (src/render/plume.ts). At night it glows, and burning hard
//     it washes the low sky orange.
//   - Frost creeps in from the edges of the doghouse glass on cold nights and
//     clears after sunrise; the heater keeps the middle clear for the driller.
//
// Presentation only: it reads the tour and never changes it. Numbers are in
// src/data/tuning/night.json. rig.ts makes one NightFx, adds its parts to the
// scene, and calls update() every drawn frame from its light().
//
// Lengths in metres in the rig's frame (the well centre at x 0, z 0 on the
// rig floor, y up).

import * as THREE from 'three';
import tuning from '../data/tuning/night.json';
import render from '../data/tuning/render.json';
import { FlareMeter, flareBurn } from './flareburn';
import { createPlume } from './plume';

const N = tuning;

// ------------------------------------------------------------ pure helpers

/**
 * How bright the sodium floods are and how far they've warmed to orange
 * (both 0 to 1), `minutesOn` game minutes after they struck; null = off.
 */
export function sodiumLevel(minutesOn: number | null): { level: number; warm: number } {
  if (minutesOn === null || minutesOn < 0) return { level: 0, warm: 0 };
  const w = Math.min(1, minutesOn / N.sodium.warmMinutes);
  // Real lamps brighten slowly, then quickly, then settle: an S-curve.
  const s = w * w * (3 - 2 * w);
  return { level: N.sodium.startLevel + (1 - N.sodium.startLevel) * s, warm: s };
}

/**
 * The flame's height above the stack, metres, for gas vented to the flare
 * (bbl a minute) and gas at the shakers (units). The pilot never goes out.
 */
export function flareHeight(ventBblMin: number, gasUnits: number): number {
  const F = N.flare;
  return F.pilotM + (F.maxM - F.pilotM) * flareBurn(ventBblMin, gasUnits);
}

/**
 * The flame's colours for how hard it burns (0 pilot to 1 full): the root
 * (core) and the body. The pilot's small lean flame is blue at the root;
 * more gas burns yellow and sooty, and a big flare deep orange.
 */
export function flameColours(burn: number, core: THREE.Color, body: THREE.Color): void {
  const F = N.flare;
  const b = Math.min(1, Math.max(0, burn));
  // Pilot to a full yellow flame over the first part of the range...
  const lit = Math.min(1, b / F.yellowAt);
  core.set(F.pilotCore).lerp(tmpColour.set(F.coreColour), lit);
  body.set(F.pilotColour).lerp(tmpColour.set(F.flameColour), lit);
  // ...then deeper orange as it burns harder and smokier.
  const soot = Math.min(1, Math.max(0, (b - F.sootFrom) / (1 - F.sootFrom)));
  body.lerp(tmpColour.set(F.sootColour), soot);
}

/** How much black smoke the flame trails (0 none to 1 thick), for how hard it burns. */
export function flareSmoke(burn: number): number {
  const F = N.flare;
  return Math.min(1, Math.max(0, (burn - F.sootFrom) / (1 - F.sootFrom)));
}

const tmpColour = new THREE.Color();

/** How hazy the night air is (how strongly the beams show), 0 to maxOpacity. */
export function beamOpacity(snowfall: number, airTempF: number): number {
  const B = N.beams;
  const cold = airTempF < B.coldF ? B.coldHaze : 0;
  return Math.min(B.maxOpacity, B.clearHaze + B.snowHaze * Math.max(0, snowfall) + cold);
}

/** How frosted the glass wants to be in this air (0 clear to 1 full), with `dark` 0 day to 1 night. */
export function frostTarget(airTempF: number, dark: number): number {
  const F = N.frost;
  if (airTempF >= F.startF) return 0;
  const cold = Math.min(1, (F.startF - airTempF) / (F.startF - F.fullF));
  // Frost forms on a dark, cold pane; the low sun clears it.
  const night = Math.min(1, Math.max(0, (dark - 0.3) / 0.5));
  return cold * night;
}

/** Moves the frost from `now` toward `target` over `minutes` of game time: slow to grow, quicker to clear. */
export function stepFrost(now: number, target: number, minutes: number): number {
  const F = N.frost;
  if (minutes <= 0) return now;
  if (target > now) return Math.min(target, now + minutes / F.growMinutes);
  return Math.max(target, now - minutes / F.clearMinutes);
}

// ------------------------------------------------------------ textures

/** A small repeatable random number source, so the frost looks the same every visit. */
function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** A soft round glow (a small texture made once, in code). */
function glowTexture(): THREE.DataTexture {
  const size = 64;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const d = Math.min(1, Math.hypot((x + 0.5) / size - 0.5, (y + 0.5) / size - 0.5) * 2);
      const i = (y * size + x) * 4;
      data[i] = data[i + 1] = data[i + 2] = 255;
      data[i + 3] = Math.round(Math.pow(1 - d, 2.2) * 255);
    }
  }
  const tex = new THREE.DataTexture(data, size, size);
  tex.needsUpdate = true;
  return tex;
}

/**
 * The frost's picture, made once in code. Red is the crystals (feathery
 * branches growing in from the edges, over a fine haze); green is how far in
 * from the edge a texel is (0 at the frame, 1 in the clear middle), wobbled
 * so the frost's front is ragged. The shader frosts every texel whose green
 * is under the frost's amount.
 */
export function frostTexture(w = 512, h = 256): THREE.DataTexture {
  const rand = seeded(19122026);
  const crystal = new Float32Array(w * h);
  const at = (x: number, y: number): number => Math.round(y) * w + Math.round(x);
  const plot = (x: number, y: number, v: number): void => {
    if (x < 0 || y < 0 || x > w - 1 || y > h - 1) return;
    const i = at(x, y);
    crystal[i] = Math.min(1, crystal[i]! + v);
  };
  // Branches: each grows a few texels a step, turning a little, and now and
  // then sends off a thinner side branch at about 60 degrees.
  const grow = (x: number, y: number, a: number, len: number, v: number, depth: number): void => {
    for (let s = 0; s < len; s++) {
      plot(x, y, v);
      x += Math.cos(a);
      y += Math.sin(a);
      a += (rand() - 0.5) * 0.25;
      if (depth < 3 && rand() < 0.12) grow(x, y, a + (rand() < 0.5 ? -1 : 1) * 1.05, len * 0.45, v * 0.75, depth + 1);
    }
  };
  for (let k = 0; k < 320; k++) {
    // Start on an edge (mostly the bottom and sides, where frost starts), growing inward.
    const side = rand();
    let x: number;
    let y: number;
    let a: number;
    if (side < 0.4) [x, y, a] = [rand() * w, 0, Math.PI / 2];
    else if (side < 0.6) [x, y, a] = [rand() * w, h - 1, -Math.PI / 2];
    else if (side < 0.8) [x, y, a] = [0, rand() * h, 0];
    else [x, y, a] = [w - 1, rand() * h, Math.PI];
    grow(x, y, a + (rand() - 0.5) * 1.2, 40 + rand() * 110, 0.5, 0);
  }
  // A few loose stars of frost scattered over the pane.
  for (let k = 0; k < 160; k++) {
    const x = rand() * w;
    const y = rand() * h;
    for (let arm = 0; arm < 6; arm++) grow(x, y, (arm * Math.PI) / 3 + rand() * 0.2, 5 + rand() * 8, 0.4, 3);
  }
  // Soften the branches a little (two box blurs), so they read as feathery
  // frost rather than grain, keeping the brighter of sharp and soft.
  const soft = new Float32Array(w * h);
  for (let pass = 0; pass < 2; pass++) {
    const src = pass === 0 ? crystal : soft.slice();
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let sum = 0;
        for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) sum += src[Math.min(h - 1, Math.max(0, y + oy)) * w + Math.min(w - 1, Math.max(0, x + ox))]!;
        soft[y * w + x] = sum / 9;
      }
    }
  }
  for (let i = 0; i < w * h; i++) crystal[i] = Math.max(crystal[i]! * 0.6, Math.min(1, soft[i]! * 2.2));
  // A cheap wobble for the frost front: a few sines at odd angles.
  const wob = (x: number, y: number): number =>
    0.5 * Math.sin(x * 0.055 + y * 0.035) + 0.3 * Math.sin(x * 0.115 - y * 0.095 + 1.3) + 0.2 * Math.sin(-x * 0.205 + y * 0.185 + 2.1);
  const data = new Uint8Array(w * h * 4);
  const cy = 0.45; // the heater's clear patch sits a little low, where the driller looks
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const u = (x + 0.5) / w;
      const v = (y + 0.5) / h;
      // Distance in from the frame as 0 (edge) to 1 (the middle), an
      // ellipse-ish blend so the corners frost first.
      const dx = Math.abs(u - 0.5) * 2;
      const dy = Math.abs(v - cy) / Math.max(cy, 1 - cy);
      const edge = 1 - Math.min(1, Math.pow(Math.pow(dx, 3) + Math.pow(dy, 3), 1 / 3));
      const reach = Math.min(1, Math.max(0, edge + 0.08 * wob(x, y)));
      const i = (y * w + x) * 4;
      data[i] = Math.round(Math.min(1, 0.22 + crystal[y * w + x]!) * 255);
      data[i + 1] = Math.round(reach * 255);
      data[i + 2] = 0;
      data[i + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, w, h);
  tex.magFilter = THREE.LinearFilter;
  // Mipmaps keep the fine branches from sparkling on a small phone window.
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

// ------------------------------------------------------------ shaders

const BEAM_VERTEX = /* glsl */ `
  uniform float uLength;
  varying float vAlong;
  varying vec3 vNormal;
  varying vec3 vView;
  void main() {
    vAlong = clamp(-position.y / uLength, 0.0, 1.0);
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vNormal = normalize(normalMatrix * normal);
    vView = normalize(-mv.xyz);
    gl_Position = projectionMatrix * mv;
  }
`;

// Brightest down the middle of the cone and near the lamp; it fades to
// nothing at the cone's edges and its foot, so there are no hard lines.
const BEAM_FRAGMENT = /* glsl */ `
  uniform vec3 uColour;
  uniform float uOpacity;
  varying float vAlong;
  varying vec3 vNormal;
  varying vec3 vView;
  void main() {
    float face = abs(dot(normalize(vNormal), normalize(vView)));
    float a = uOpacity * pow(face, 1.5) * pow(1.0 - vAlong, 0.9) * smoothstep(0.0, 0.08, vAlong);
    gl_FragColor = vec4(uColour * a, a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const FLAME_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

// A flame drawn in the shader: a teardrop that narrows to the top, its edge
// licked by a few moving sines, hot white-yellow at the root, orange above,
// fading out at the tip. uTime stands still with reduced motion.
// uTurb (1 calm to 2 roaring) makes the edge lick harder and faster; uLean
// bends the top downwind (in the flame's own width, across the view).
const FLAME_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform vec3 uColour;
  uniform vec3 uCore;
  uniform float uStrength;
  uniform float uTurb;
  uniform float uLean;
  varying vec2 vUv;
  void main() {
    float y = vUv.y;
    float tt = uTime * (0.7 + 0.3 * uTurb);
    float lick = uTurb * (0.08 * sin(y * 9.0 - tt * 7.0) + 0.05 * sin(y * 17.0 - tt * 11.3 + 1.7));
    float x = (vUv.x - 0.5) * 2.0 + lick * y - uLean * y * y;
    float width = mix(0.55, 0.05, pow(y, 0.8)) * (1.0 + 0.12 * sin(uTime * 5.3));
    float body = 1.0 - smoothstep(width * 0.55, width, abs(x));
    float fade = (1.0 - smoothstep(0.55, 1.0, y)) * smoothstep(0.0, 0.06, y);
    float a = body * fade * uStrength;
    vec3 c = mix(uCore, uColour, smoothstep(0.05, 0.45, y + abs(x) * 0.4));
    gl_FragColor = vec4(c * a, a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const FROST_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

// Frost covers every texel whose reach (green) is under the amount; the
// crystals (red) make it feathery, and the heater's clear patch is never
// covered (uMaxReach stops the front short of the middle).
const FROST_FRAGMENT = /* glsl */ `
  uniform sampler2D uMap;
  uniform float uAmount;
  uniform float uMaxReach;
  uniform float uOpacity;
  uniform vec3 uColour;
  varying vec2 vUv;
  void main() {
    vec4 t = texture2D(uMap, vUv);
    float front = uAmount * uMaxReach;
    float cover = 1.0 - smoothstep(front - 0.1, front + 0.02, t.g);
    // Thicker toward the frame, thinning to the front: frost builds from the edges.
    float depth = 0.45 + 0.55 * smoothstep(0.0, 0.35, front - t.g);
    float a = cover * t.r * depth * uOpacity * step(0.001, uAmount);
    gl_FragColor = vec4(uColour, a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

// ------------------------------------------------------------ the effects

export interface NightInput {
  /** The tour's game clock, seconds. */
  seconds: number;
  /** The floods are switched on (the sun is low). */
  floods: boolean;
  /** How dark the sky is, 0 (day) to 1 (night). */
  dark: number;
  /** Air on the rig floor, °F. */
  airTempF: number;
  /** Falling snow, 0 to 1. */
  snowfall: number;
  /** Gas sent to the flare over the tour so far, bbl (tour.pit.ventedBbl). */
  ventedBbl: number;
  /** Gas at the shakers, units. */
  gasUnits: number;
  /** How hard the flare burns, 0 to 1, in place of the tour's gas (a shot's flareBurn); left out, the tour's own. */
  burn?: number | undefined;
  /** Another rig's flare on the horizon, 0 out to 1 (src/sim/eerie.ts). */
  farLight?: number;
  /** What lights a surface out in the air this frame (the sky, plus the floods at night). */
  lit: THREE.Color;
  camera: THREE.PerspectiveCamera;
  /** Real seconds, for the flame's flicker (stands still with reduced motion). */
  flicker: number;
  /** Real seconds since the last drawn frame. */
  dt: number;
  /** The wind over the lease, m/s along x and z (src/render/plume.ts windOver); still air when left out. */
  wind?: { x: number; z: number };
  /**
   * The sky's hour is pinned (photo mode's Sky button, ?at=): the floods and
   * frost show as settled at that hour instead of warming up over game
   * minutes, since the tour's clock may be standing still.
   */
  settled?: boolean;
}

export interface NightFx {
  /** The beams, the flare and its glow: add to the scene. */
  group: THREE.Group;
  /** Frost over the portrait window's view: add to the camera's frame. */
  frostView: THREE.Mesh;
  /** Frost over the landscape cab's front glass: add to the cabin (seat frame). */
  frostCab: THREE.Mesh;
  /** Shows the code-built flare stack (the first rig has none; rig v2 brings its own). */
  showStack(yes: boolean): void;
  /**
   * Moves everything on for this frame. Returns how bright the floods are
   * (0 off to 1 full) and their colour, for rig.ts's lights and the baked
   * night map.
   */
  update(input: NightInput): { floodLevel: number; floodColour: THREE.Color };
  /** For the tests and ?perf: the flame's height now, the frost's amount. */
  readonly state: { flameM: number; frost: number; floodLevel: number };
  dispose(): void;
}

/**
 * Where the flare stands on this rig: its foot (x, z) and the floor's height
 * over the pad. Rig v2's bigger rigs (src/data/rig/kit.json) have higher
 * floors and their flare further out; the default is the single's.
 */
export interface NightSite {
  floorHeight: number;
  flare: readonly number[];
}

export function createNightFx(where: NightSite = { floorHeight: render.rig.floorHeight, flare: tuning.flare.at }): NightFx {
  const owned: { dispose(): void }[] = [];
  const own = <X extends { dispose(): void }>(x: X): X => {
    owned.push(x);
    return x;
  };
  const group = new THREE.Group();
  group.name = 'night';
  const startColour = new THREE.Color(N.sodium.startColour);
  const fullColour = new THREE.Color(N.sodium.fullColour);
  const floodColour = fullColour.clone();

  // --- Beams under the floods.
  const B = N.beams;
  const beamGeometry = own(new THREE.ConeGeometry(B.radiusM, B.lengthM, 24, 1, true));
  // Apex at the lamp, opening downward along -y.
  beamGeometry.translate(0, -B.lengthM / 2, 0);
  const beamUniforms = {
    uColour: { value: fullColour.clone() },
    uOpacity: { value: 0 },
    uLength: { value: B.lengthM },
  };
  const beamMaterial = own(
    new THREE.ShaderMaterial({
      uniforms: beamUniforms,
      vertexShader: BEAM_VERTEX,
      fragmentShader: BEAM_FRAGMENT,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    }),
  );
  const aim = new THREE.Vector3(B.aimAt[0], B.aimAt[1], B.aimAt[2]);
  const down = new THREE.Vector3(0, -1, 0);
  const beams = new THREE.Group();
  for (const p of render.floods.lights) {
    const beam = new THREE.Mesh(beamGeometry, beamMaterial);
    beam.position.set(p.x, p.y, p.z);
    const dir = new THREE.Vector3().subVectors(aim, beam.position).normalize();
    beam.quaternion.setFromUnitVectors(down, dir);
    // The beam stops at the floor: shorten it to the lamp's height along its line.
    const toFloor = Math.min(B.lengthM, (p.y - aim.y) / Math.max(0.2, -dir.y));
    beam.scale.setScalar(toFloor / B.lengthM);
    beam.renderOrder = 1;
    beams.add(beam);
  }
  beams.visible = false;
  group.add(beams);

  // --- The flare stack.
  const F = N.flare;
  const floorY = -where.floorHeight;
  const [fx, fz] = where.flare as [number, number];
  // The flame sits on the stack's tip: the stack stands on the pad, so on a
  // higher floor its tip is less far above the floor.
  const tipM = F.tipM - (where.floorHeight - render.rig.floorHeight);
  const stackMaterial = own(new THREE.MeshLambertMaterial({ color: new THREE.Color(F.stackColour) }));
  const stack = new THREE.Group();
  const stackHigh = tipM - floorY - 0.4;
  const pipe = new THREE.Mesh(own(new THREE.CylinderGeometry(0.2, 0.22, stackHigh, 10)), stackMaterial);
  pipe.position.set(fx, floorY + stackHigh / 2, fz);
  const tip = new THREE.Mesh(own(new THREE.CylinderGeometry(0.32, 0.32, 0.6, 12)), stackMaterial);
  tip.position.set(fx, floorY + stackHigh + 0.1, fz);
  stack.add(pipe, tip);
  stack.visible = false;
  group.add(stack);

  const flameUniforms = {
    uTime: { value: 0 },
    uColour: { value: new THREE.Color(F.flameColour) },
    uCore: { value: new THREE.Color(F.coreColour) },
    uStrength: { value: 1 },
    uTurb: { value: 1 },
    uLean: { value: 0 },
  };
  const flameGeometry = own(new THREE.PlaneGeometry(1, 1));
  flameGeometry.translate(0, 0.5, 0); // the root at the stack's tip
  const flame = new THREE.Mesh(
    flameGeometry,
    own(
      new THREE.ShaderMaterial({
        uniforms: flameUniforms,
        vertexShader: FLAME_VERTEX,
        fragmentShader: FLAME_FRAGMENT,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        // Drawn over what's behind it (the shader gives colour times alpha),
        // so a big flame keeps its orange against a bright day sky instead
        // of washing out to white; at night it shines the same as before.
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
      }),
    ),
  );
  flame.position.set(fx, tipM, fz);
  flame.renderOrder = 1;
  group.add(flame);

  const glow = own(glowTexture());
  const haloMaterial = own(
    new THREE.SpriteMaterial({ map: glow, color: new THREE.Color(F.flameColour), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false }),
  );
  const halo = new THREE.Sprite(haloMaterial);
  halo.position.set(fx, tipM + 0.6, fz);
  group.add(halo);
  const skyMaterial = own(
    new THREE.SpriteMaterial({ map: glow, color: new THREE.Color(F.flameColour), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false }),
  );
  // Black smoke off the top of a hard-burning flame, drifting downwind.
  const smoke = createPlume([{ x: 0, y: 0, z: 0 }], F.smoke, 4401);
  owned.push(smoke);
  group.add(smoke.mesh);
  const smokeGlow = new THREE.Color();
  const skyGlow = new THREE.Sprite(skyMaterial);
  skyGlow.position.set(fx, tipM + F.skyGlowM * 0.15, fz);
  skyGlow.scale.setScalar(F.skyGlowM);
  skyGlow.renderOrder = -1; // just over the sky, behind the rig
  group.add(skyGlow);

  // --- Another rig's flare, far out on the horizon on a few quiet nights (src/sim/eerie.ts).
  const far = N.farLight;
  const farMaterial = own(
    new THREE.SpriteMaterial({ map: glow, color: new THREE.Color(F.flameColour), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false }),
  );
  const farFlare = new THREE.Sprite(farMaterial);
  farFlare.position.set(far.at[0]!, far.at[1]!, far.at[2]!);
  farFlare.visible = false;
  group.add(farFlare);

  // --- Frost on the glass.
  const R = N.frost;
  const frostMap = own(frostTexture());
  const frostUniforms = {
    uMap: { value: frostMap },
    uAmount: { value: 0 },
    uMaxReach: { value: 1 - R.clearCentre },
    uOpacity: { value: R.maxOpacity },
    uColour: { value: new THREE.Color(R.colour) },
  };
  const frostMaterial = own(
    new THREE.ShaderMaterial({
      uniforms: frostUniforms,
      vertexShader: FROST_VERTEX,
      fragmentShader: FROST_FRAGMENT,
      transparent: true,
      depthWrite: false,
    }),
  );
  // The portrait window: a pane just behind the frame bars (which sit 0.5 m
  // in front of the eye), sized to the view in update().
  const frostView = new THREE.Mesh(own(new THREE.PlaneGeometry(1, 1)), frostMaterial);
  frostView.position.z = -0.51;
  frostView.renderOrder = 3;
  frostView.frustumCulled = false;
  frostView.visible = false;
  // The landscape cab: a pane in the glass opening (render.json cabin.glass).
  const G = render.cabin.glass;
  const frostCab = new THREE.Mesh(own(new THREE.PlaneGeometry(G.right - G.left, G.top - G.bottom)), frostMaterial);
  frostCab.position.set((G.left + G.right) / 2, (G.bottom + G.top) / 2, G.z - 0.005);
  frostCab.renderOrder = 3;
  frostCab.frustumCulled = false;
  frostCab.visible = false;

  // --- What carries over from frame to frame.
  /** Game seconds when the floods struck; null while off. */
  let floodsSince: number | null = null;
  let lastSeconds: number | null = null;
  const meter = new FlareMeter();
  let flameM: number = F.pilotM;
  let frost = 0;
  let floodLevel = 0;
  let first = true;
  const colour = new THREE.Color();
  // The doghouse's own light on the inside of the pane: frost never goes black.
  const glassGlow = new THREE.Color(0.17, 0.19, 0.23);

  return {
    group,
    frostView,
    frostCab,
    get state() {
      return { flameM, frost, floodLevel };
    },
    showStack(yes) {
      stack.visible = yes;
    },
    update(input) {
      const s = input.seconds;
      // A new tour (the clock went back) starts over, as if loaded fresh.
      if (lastSeconds !== null && s < lastSeconds) first = true;
      const gameDt = first || lastSeconds === null ? 0 : s - lastSeconds;

      // Floods: a tour that opens after dark finds them already warm.
      if (!input.floods) floodsSince = null;
      else if (floodsSince === null || input.settled) floodsSince = first || input.settled ? s - N.sodium.warmMinutes * 60 : s;
      const sodium = sodiumLevel(floodsSince === null ? null : (s - floodsSince) / 60);
      floodLevel = sodium.level;
      floodColour.copy(startColour).lerp(fullColour, sodium.warm);

      // Beams: the floods' light caught in the air.
      beams.visible = floodLevel > 0;
      beamUniforms.uOpacity.value = beamOpacity(input.snowfall, input.airTempF) * floodLevel;
      beamUniforms.uColour.value.copy(floodColour);

      // Flare: how hard it burns (src/render/flareburn.ts), eased.
      const want = F.pilotM + (F.maxM - F.pilotM) * (input.burn ?? meter.read(input));
      flameM = first ? want : flameM + (want - flameM) * Math.min(1, input.dt * F.easePerSecond);
      const burn = (flameM - F.pilotM) / (F.maxM - F.pilotM);
      flame.scale.set(flameM * 0.42, flameM, 1);
      // Face the camera, turning about the upright only.
      const facing = Math.atan2(input.camera.position.x - fx, input.camera.position.z - fz);
      flame.rotation.y = facing;
      flameUniforms.uTime.value = input.flicker;
      // By day the flame is pale against the sky; at night it shines.
      flameUniforms.uStrength.value = 0.55 + 0.45 * input.dark;
      flameColours(burn, flameUniforms.uCore.value, flameUniforms.uColour.value);
      flameUniforms.uTurb.value = 1 + 0.6 * burn;
      // The wind across the view bends the flame's top (the plane's +x is the view's right).
      const wind = input.wind ?? { x: 0, z: 0 };
      const across = wind.x * Math.cos(facing) - wind.z * Math.sin(facing);
      flameUniforms.uLean.value = Math.max(-0.6, Math.min(0.6, across * F.leanPerMps));
      haloMaterial.color.copy(flameUniforms.uColour.value);
      skyMaterial.color.copy(flameUniforms.uColour.value);
      // Smoke off the tip of a big flame, lit from below by it at night.
      smokeGlow.copy(flameUniforms.uColour.value).multiplyScalar(0.18 * input.dark * burn);
      smoke.update({
        time: input.flicker,
        strength: flareSmoke(burn),
        wind,
        lit: input.lit,
        glow: smokeGlow,
        origin: { x: fx, y: tipM + flameM * 0.75, z: fz },
      });
      const flick = 1 + 0.08 * Math.sin(input.flicker * 9.1) + 0.05 * Math.sin(input.flicker * 23.3);
      halo.scale.setScalar(F.glowM * (0.35 + 0.65 * burn + 0.3) * flick);
      haloMaterial.opacity = (0.15 + 0.85 * input.dark) * (0.5 + 0.5 * burn);
      skyGlow.visible = burn > 0.05 && input.dark > 0.2;
      skyMaterial.opacity = 0.22 * burn * input.dark * flick;

      const distant = (input.farLight ?? 0) * input.dark;
      farFlare.visible = distant > 0;
      farFlare.scale.setScalar(far.sizeM * (0.5 + 0.5 * distant) * flick);
      farMaterial.opacity = distant;

      // Frost: grows over game minutes toward what the air wants.
      const target = frostTarget(input.airTempF, input.dark);
      frost = first || input.settled ? target : stepFrost(frost, target, gameDt / 60);
      frostUniforms.uAmount.value = frost;
      // Lit by what's outside plus the doghouse's own glow from behind.
      colour.set(R.colour).multiply(input.lit).multiplyScalar(0.9).add(glassGlow);
      frostUniforms.uColour.value.copy(colour);
      const on = frost > 0.001;
      frostView.visible = on;
      frostCab.visible = on;
      if (on) {
        // Fill the view at the pane's distance, whatever the window's shape.
        const cam = input.camera;
        const halfH = Math.tan((cam.fov / 2) * (Math.PI / 180)) * -frostView.position.z;
        frostView.scale.set(halfH * 2 * cam.aspect, halfH * 2, 1);
      }

      lastSeconds = s;
      first = false;
      return { floodLevel, floodColour };
    },
    dispose() {
      for (const o of owned) o.dispose();
    },
  };
}
