// The lease after dark and at crew change, in the 3D window (rig v2):
//
//   - Lease lights come on one by one through dusk, each on its own
//     photocell: the light plants' metal-halide lamps strike with a flicker
//     and brighten over a few seconds, throwing a pool of light on the pad,
//     and the shacks' porch lights come on. At dawn they go off in turn.
//   - Crew change (06:00 and 18:00): half an hour before, the next crew's
//     pickups come up the lease road and pull in by the shacks; just after,
//     the last crew's back out and drive away, headlights on in the dark.
//     Land rigs only: offshore crews come and go by helicopter.
//
// Draw calls: the trucks are one instanced mesh, every glow (lamps, porch
// lights, headlights, tail lights) is one set of points, and the two light
// pools are one mesh.
//
// Presentation only: it reads the tour and never changes it. Numbers are in
// src/data/tuning/lease.json (lights, trucks).

import * as THREE from 'three';
import tuning from '../data/tuning/lease.json';
import render from '../data/tuning/render.json';
import { merge, plate } from './machine';
import type { AddShadow } from './shadows';
import safety from '../data/tuning/safety.json';

const L = tuning.lights;
const T = tuning.trucks;

// ------------------------------------------------------------ pure helpers

/**
 * Whether a lease light is on with the sun `sunDeg` above the horizon: each
 * has its own photocell, `offsetDeg` earlier (positive) or later than the
 * floods, so they come on one by one.
 */
export function lightOn(sunDeg: number, offsetDeg: number): boolean {
  return sunDeg < render.sun.floodsBelowDeg + offsetDeg;
}

/**
 * How bright a metal-halide lamp is `secondsOn` real seconds after it was
 * switched on (0 to 1): it flickers while it strikes, then warms to full.
 * `wobble` is a clock for the flicker.
 */
export function strikeLevel(secondsOn: number, wobble: number): number {
  if (secondsOn <= 0) return 0;
  const warm = Math.min(1, secondsOn / L.strikeS);
  const level = 0.25 + 0.75 * warm * warm;
  if (secondsOn >= L.flickerS) return level;
  // Striking: on and off in quick uneven blinks.
  const blink = Math.sin(wobble * 37.0) + Math.sin(wobble * 61.3 + 1.1) > 0.3 ? 1 : 0.15;
  return level * blink;
}

/** Which crew is on the rig, and whether the next one is arriving or the last one leaving, at this hour of the day. */
export interface CrewTime {
  /** The crew on tour now. */
  crew: 'day' | 'night';
  /** The next crew's trucks are on the lease (or on their way in). */
  arriving: boolean;
  /** The last crew's trucks are still on the lease (on their way out). */
  leaving: boolean;
}

export function crewTime(hourOfDay: number): CrewTime {
  const [dayStart, nightStart] = safety.crewChangeHours as [number, number];
  const h = ((hourOfDay % 24) + 24) % 24;
  const day = h >= dayStart && h < nightStart;
  const since = day ? h - dayStart : (h - nightStart + 24) % 24;
  const length = day ? nightStart - dayStart : 24 - (nightStart - dayStart);
  return { crew: day ? 'day' : 'night', arriving: length - since <= T.arriveH, leaving: since < T.leaveH };
}

// ------------------------------------------------------------ the trucks' shape

/**
 * A lease pickup, nose toward +z, standing on y 0: a crew cab with its colours
 * baked into the vertices (white takes the paint), round wheels, a headache
 * rack and the whip flag lease trucks carry so a loader sees them coming.
 * `small` draws it lighter (the Lite tier).
 */
function pickupGeometry(small: boolean): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const add = (shape: THREE.BufferGeometry, x: number, y: number, z: number, hexText: string): void => {
    const g = shape.index ? shape.toNonIndexed() : shape;
    if (g !== shape) shape.dispose();
    g.translate(x, y, z);
    g.deleteAttribute('uv');
    g.computeVertexNormals();
    const c = new THREE.Color(hexText);
    // Shading baked into the colours (the trucks take the scene's light as a
    // whole, like the rig's paint): tops brightest, the sides a little darker,
    // and road dust up the lower panels.
    const [at, normals] = [g.getAttribute('position'), g.getAttribute('normal')];
    const dust = new THREE.Color('#8d8676');
    const here = new THREE.Color();
    const colours: number[] = [];
    for (let i = 0; i < normals.count; i++) {
      const up = normals.getY(i);
      const side = Math.abs(normals.getX(i)) > 0.5 ? 0.72 : 0.84;
      const shade = up > 0 ? side + (1 - side) * up : side + (0.35 - side) * -up;
      here.copy(c).lerp(dust, 0.55 * Math.min(1, Math.max(0, (0.95 - at.getY(i)) / 0.5)) * (hexText === '#ffffff' ? 1 : 0.25));
      colours.push(here.r * shade, here.g * shade, here.b * shade);
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
    // Only the white parts take the truck's own paint.
    g.setAttribute('aPaint', new THREE.Float32BufferAttribute(new Float32Array(normals.count).fill(hexText === '#ffffff' ? 1 : 0), 1));
    parts.push(g);
  };
  const box = (w: number, h: number, l: number, x: number, y: number, z: number, hexText: string): void => add(new THREE.BoxGeometry(w, h, l), x, y, z, hexText);
  /** A side view, [z, y] points, cut `wide` across the truck. */
  const across = (side: readonly (readonly [number, number])[], wide: number, hexText: string): void =>
    add(plate(side, wide).rotateY(-Math.PI / 2), 0, 0, 0, hexText);
  const [front, back] = [1.75, -1.7];
  /** A wheel arch round z, from the front of it to the back, along the body's lower edge. */
  const arch = (z: number): [number, number][] => [[z + 0.5, 0.45], [z + 0.36, 0.78], [z, 0.92], [z - 0.36, 0.78], [z - 0.5, 0.45]];
  // The body: hood, doors and bed sides in one line, arches cut out of it.
  across([[-2.75, 0.45], ...[...arch(back)].reverse(), ...[...arch(front)].reverse(), [2.7, 0.45], [2.78, 0.95], [2.6, 1.14], [1.45, 1.22], [-0.45, 1.2], [-2.75, 1.2]], 1.95, '#ffffff');
  // The cab's glass, raked at both ends, its roof and its pillars.
  across([[1.42, 1.2], [0.72, 1.74], [-0.35, 1.74], [-0.6, 1.2]], 1.72, '#1c2630');
  across([[0.8, 1.72], [0.62, 1.8], [-0.3, 1.8], [-0.42, 1.72]], 1.76, '#ffffff');
  box(1.76, 0.55, 0.09, 0, 1.46, 0.22, '#ffffff');
  // The bed's floor is dark (a liner), with a toolbox and the headache rack behind the cab.
  box(1.6, 0.02, 2.0, 0, 1.21, -1.68, '#26282a');
  box(1.7, 0.3, 0.45, 0, 1.36, -0.92, '#9aa0a5');
  if (!small) {
    box(1.7, 0.06, 0.06, 0, 1.82, -0.66, '#202224');
    for (const x of [-0.8, 0.8]) box(0.06, 0.62, 0.06, x, 1.5, -0.66, '#202224');
  }
  // Bumpers, grille, lamps and mirrors.
  box(2.0, 0.24, 0.2, 0, 0.58, 2.8, '#6d7174');
  box(2.0, 0.2, 0.2, 0, 0.58, -2.82, '#8a8d90');
  box(1.2, 0.26, 0.04, 0, 0.88, 2.76, '#17191b');
  for (const x of [-0.8, 0.8]) {
    box(0.32, 0.2, 0.05, x, 0.9, 2.75, '#e9eef0');
    box(0.16, 0.3, 0.05, x * 1.12, 1.0, -2.76, '#8a1713');
    if (!small) box(0.24, 0.2, 0.08, x * 1.38, 1.36, 1.02, '#17191b');
  }
  // The whip, a flag on top.
  box(0.025, 1.7, 0.025, -0.85, 2.05, -2.6, '#d8d8d2');
  box(0.02, 0.24, 0.34, -0.85, 2.78, -2.78, '#ff5a14');
  const sides = small ? 8 : 16;
  for (const x of [-0.84, 0.84])
    for (const z of [front, back]) {
      add(new THREE.CylinderGeometry(0.4, 0.4, 0.28, sides).rotateZ(Math.PI / 2), x, 0.4, z, '#17191b');
      // Only the rim's outside shows.
      add(new THREE.CircleGeometry(0.23, small ? 6 : 12).rotateY((Math.sign(x) * Math.PI) / 2), x + Math.sign(x) * 0.145, 0.4, z, '#9ea2a6');
    }
  // One shape, so the trucks are one draw call.
  for (const g of parts) for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'color', 'aPaint'].includes(name)) g.deleteAttribute(name);
  return merge(parts);
}

// ------------------------------------------------------------ glows

const GLOW_VERTEX = /* glsl */ `
  attribute float aSize;
  attribute vec3 aColour;
  uniform float uPixels;
  varying vec3 vColour;
  void main() {
    vColour = aColour;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = aSize * uPixels / max(0.5, -mv.z);
    gl_Position = projectionMatrix * mv;
  }
`;

const GLOW_FRAGMENT = /* glsl */ `
  varying vec3 vColour;
  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    float a = pow(max(0.0, 1.0 - d), 2.2);
    gl_FragColor = vec4(vColour * a, a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/** Paint for a cloud of soft lights (THREE.Points with aColour and aSize in metres); uPixels is device pixels per metre at 1 m. */
export function glowMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { uPixels: { value: 600 } },
    vertexShader: GLOW_VERTEX,
    fragmentShader: GLOW_FRAGMENT,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}

const POOL_FRAGMENT = /* glsl */ `
  uniform vec3 uColour;
  varying vec2 vUv;
  varying float vLevel;
  void main() {
    float d = length(vUv - 0.5) * 2.0;
    float a = pow(max(0.0, 1.0 - d), 1.6) * vLevel;
    gl_FragColor = vec4(uColour * a, a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const POOL_VERTEX = /* glsl */ `
  attribute float aLevel;
  varying vec2 vUv;
  varying float vLevel;
  void main() {
    vUv = uv;
    vLevel = aLevel;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

// ------------------------------------------------------------ the effects

/** What the lease shows this frame. */
export interface LeaseInput {
  /** The sun's height above the horizon, degrees. */
  sunDeg: number;
  /** The hour of the day on the lease (0 to 24), as the sky shows it. */
  hourOfDay: number;
  /** How dark the sky is, 0 (day) to 1 (night). */
  dark: number;
  /** Real seconds (stands still with reduced motion). */
  time: number;
  /** Real seconds since the last drawn frame. */
  dt: number;
  /** Show everything at once as it should be at this hour (a new tour, photo mode's pinned sky). */
  settled: boolean;
  /** What lights a surface out in the air this frame (the sky, plus the floods at night). */
  lit: THREE.Color;
  /** Rig move day: the second light tower, on the V-door side, has been hauled away. */
  towerGone: boolean;
}

export interface Lease {
  group: THREE.Group;
  /** The window's height in device pixels and the camera's view height (degrees), for the glows' size. */
  resize(pixelHeight: number, fovDeg: number): void;
  /** Land rigs have crew trucks; offshore crews fly. */
  setTrucks(yes: boolean): void;
  update(input: LeaseInput): void;
  /** Adds the trucks' shadows on the pad (shadows.ts), with `sun` 0 to 1 getting through. */
  shadows(add: AddShadow, sun: number): void;
  /** For the tests: each light's level now, and each truck's state. */
  readonly state: { lights: number[]; trucks: ('away' | 'parked' | 'moving')[] };
  dispose(): void;
}

interface Bay {
  x: number;
  z: number;
  heading: number;
}

interface Drive {
  kind: 'in' | 'out';
  start: number;
  curve: THREE.CatmullRomCurve3;
}

/** The lease lights and crew trucks for a rig whose floor stands `floorHeight` m over a pad `padHalf` m wide each way. */
export function createLease(floorHeight: number, padHalf: number, small = false): Lease {
  const ground = -floorHeight;
  const group = new THREE.Group();
  group.name = 'lease';
  const owned: { dispose(): void }[] = [];

  // --- Glows: every lamp, porch light, headlight and tail light is one point.
  const lamps: { x: number; y: number; z: number; tower: number }[] = [];
  L.towers.forEach(([x, z, up], t) => {
    for (const dx of L.lampDx) lamps.push({ x: x! + dx, y: ground + up!, z: z! + (z! < 0 ? 0.25 : -0.25), tower: t });
  });
  const porches = L.porches.map(([x, z, up]) => ({ x: x!, y: ground + up!, z: z! }));
  const truckCount = T.dayBays.length + T.nightBays.length;
  const glowCount = lamps.length + porches.length + truckCount * 4;
  const glowPos = new Float32Array(glowCount * 3);
  const glowColour = new Float32Array(glowCount * 3);
  const glowSize = new Float32Array(glowCount);
  const glowGeometry = new THREE.BufferGeometry();
  glowGeometry.setAttribute('position', new THREE.BufferAttribute(glowPos, 3));
  glowGeometry.setAttribute('aColour', new THREE.BufferAttribute(glowColour, 3));
  glowGeometry.setAttribute('aSize', new THREE.BufferAttribute(glowSize, 1));
  glowGeometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 400);
  const glowPaint = glowMaterial();
  const glows = new THREE.Points(glowGeometry, glowPaint);
  glows.frustumCulled = false;
  glows.renderOrder = 2;
  group.add(glows);
  owned.push(glowGeometry, glowPaint);
  lamps.forEach((l, i) => glowPos.set([l.x, l.y, l.z], i * 3));
  porches.forEach((p, i) => glowPos.set([p.x, p.y, p.z], (lamps.length + i) * 3));
  const towerColour = new THREE.Color(L.towerColour);
  const porchColour = new THREE.Color(L.porchColour);
  const headColour = new THREE.Color(T.headlightColour);
  const tailColour = new THREE.Color(T.tailColour);

  // --- Pools of light on the pad under the light plants (one mesh).
  const poolGeometry = new THREE.BufferGeometry();
  const poolPos: number[] = [];
  const poolUv: number[] = [];
  const poolIndex: number[] = [];
  L.towers.forEach(([x, z], t) => {
    const r = L.poolM / 2;
    const y = ground + 0.06;
    poolPos.push(x! - r, y, z! - r, x! + r, y, z! - r, x! + r, y, z! + r, x! - r, y, z! + r);
    poolUv.push(0, 0, 1, 0, 1, 1, 0, 1);
    const b = t * 4;
    poolIndex.push(b, b + 2, b + 1, b, b + 3, b + 2);
  });
  const poolLevel = new Float32Array(L.towers.length * 4);
  poolGeometry.setAttribute('position', new THREE.Float32BufferAttribute(poolPos, 3));
  poolGeometry.setAttribute('uv', new THREE.Float32BufferAttribute(poolUv, 2));
  poolGeometry.setAttribute('aLevel', new THREE.BufferAttribute(poolLevel, 1));
  poolGeometry.setIndex(poolIndex);
  const poolMaterial = new THREE.ShaderMaterial({
    uniforms: { uColour: { value: towerColour.clone().multiplyScalar(L.poolOpacity) } },
    vertexShader: POOL_VERTEX,
    fragmentShader: POOL_FRAGMENT,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  const pools = new THREE.Mesh(poolGeometry, poolMaterial);
  pools.renderOrder = 1;
  group.add(pools);
  owned.push(poolGeometry, poolMaterial);

  // --- The trucks: one instanced mesh, painted per truck.
  const truckGeometry = pickupGeometry(small);
  // Lit by the scene's light as a whole (update's `lit`), like the rig's paint: the
  // floods light them at night, which three's own lights here would not.
  const truckMaterial = new THREE.MeshBasicMaterial({ vertexColors: true });
  truckMaterial.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('void main() {', 'attribute float aPaint;\nvoid main() {')
      .replace('#include <color_vertex>', '#include <color_vertex>\n\tvColor.rgb = color.rgb * mix( vec3( 1.0 ), instanceColor.rgb, aPaint );');
  };
  const trucks = new THREE.InstancedMesh(truckGeometry, truckMaterial, truckCount);
  trucks.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  T.paints.slice(0, truckCount).forEach((p, i) => trucks.setColorAt(i, new THREE.Color(p)));
  trucks.frustumCulled = false;
  group.add(trucks);
  owned.push(truckGeometry, truckMaterial);
  const extra = padHalf - 30;
  const roadX = T.roadX + extra;
  const bays: Bay[] = [...T.dayBays, ...T.nightBays].map(([x, z, h]) => ({ x: x!, z: z!, heading: (h! * Math.PI) / 180 }));
  const setOf = (i: number): 'day' | 'night' => (i < T.dayBays.length ? 'day' : 'night');
  const v = (x: number, z: number): THREE.Vector3 => new THREE.Vector3(x, ground, z);
  const gateIn = 30 + extra - 2;
  function arrival(b: Bay): THREE.CatmullRomCurve3 {
    return new THREE.CatmullRomCurve3(
      [v(roadX, T.roadFarZ), v(roadX, T.gateZ - 10), v(roadX - 3, T.gateZ), v(gateIn, T.gateZ), v(b.x + 6, (T.gateZ + b.z) / 2), v(b.x + 2.5, b.z), v(b.x, b.z)],
      false,
      'centripetal',
    );
  }
  function departure(b: Bay): THREE.CatmullRomCurve3 {
    const back = b.x + T.backM;
    return new THREE.CatmullRomCurve3(
      [v(back, b.z), v(back + 1.5, (T.gateZ + b.z) / 2), v(gateIn, T.gateZ), v(roadX - 3, T.gateZ), v(roadX, T.gateZ - 10), v(roadX, T.roadFarZ)],
      false,
      'centripetal',
    );
  }
  const present: boolean[] = bays.map(() => false);
  const drives: (Drive | null)[] = bays.map(() => null);
  const shown: ('away' | 'parked' | 'moving')[] = bays.map(() => 'away');
  let trucksOn = true;
  let first = true;
  let lastHour: number | null = null;
  let clock = 0;

  // --- What carries over: when each light came on (real seconds), null while off.
  const lightSince: (number | null)[] = [...L.towers.map(() => null), ...porches.map(() => null)];
  const lightLevel: number[] = lightSince.map(() => 0);

  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const lean = new THREE.Euler(0, 0, 0, 'YXZ');
  const one = new THREE.Vector3(1, 1, 1);
  const zero = new THREE.Vector3(0, 0, 0);
  const p = new THREE.Vector3();
  const tangent = new THREE.Vector3();
  const nose = new THREE.Vector3();
  const side = new THREE.Vector3();
  const carAt = new THREE.Vector3();
  const lampAt = new THREE.Vector3();

  /** Places truck i at `at` facing `yaw` (0 = +z), or hides it. */
  function place(i: number, at: THREE.Vector3 | null, yaw = 0, nod = 0): void {
    if (!at) m.compose(zero, q.identity(), zero);
    else m.compose(at, q.setFromEuler(lean.set(nod, yaw, 0)), one);
    trucks.setMatrixAt(i, m);
  }
  /** Sets glow k's colour and size (black hides it). */
  function glow(k: number, c: THREE.Color | null, size: number, level = 1): void {
    if (c) glowColour.set([c.r * level, c.g * level, c.b * level], k * 3);
    else glowColour.set([0, 0, 0], k * 3);
    glowSize[k] = size;
  }

  return {
    group,
    get state() {
      return { lights: [...lightLevel], trucks: [...shown] };
    },
    resize(pixelHeight, fovDeg) {
      glowPaint.uniforms.uPixels!.value = pixelHeight / (2 * Math.tan(((fovDeg / 2) * Math.PI) / 180));
    },
    setTrucks(yes) {
      trucksOn = yes;
      // Offshore they aren't drawn at all, rather than drawn at no size.
      trucks.visible = yes;
    },
    update(input) {
      clock += input.dt;
      const now = clock;
      // A new tour, or the hour jumping back (a new day's tour, photo mode's
      // Sky button): show everything as it should be, at once.
      const settle = first || input.settled || (lastHour !== null && Math.abs(input.hourOfDay - lastHour) > 3 && Math.abs(input.hourOfDay - lastHour) < 21);
      lastHour = input.hourOfDay;

      // Lights: each on its own photocell.
      const offsets = [...L.towers.map((t) => t[3]!), ...L.porches.map((p) => p[3]!)];
      offsets.forEach((off, i) => {
        const on = lightOn(input.sunDeg, off) && !(input.towerGone && i === 1);
        if (!on) lightSince[i] = null;
        else if (lightSince[i] === null) lightSince[i] = settle ? now - L.strikeS : now;
        const since = lightSince[i] === null ? 0 : now - lightSince[i]!;
        // Towers strike; porch lights just come on.
        lightLevel[i] = lightSince[i] === null ? 0 : i < L.towers.length ? strikeLevel(since, input.time + i * 3.7) : 1;
      });
      lamps.forEach((l, k) => glow(k, towerColour, L.glowM, lightLevel[l.tower]! * (0.4 + 0.6 * input.dark)));
      porches.forEach((_, k) => glow(lamps.length + k, porchColour, L.porchGlowM, lightLevel[L.towers.length + k]! * input.dark));
      L.towers.forEach((_, t) => poolLevel.fill(lightLevel[t]! * input.dark, t * 4, t * 4 + 4));
      poolGeometry.getAttribute('aLevel').needsUpdate = true;
      pools.visible = input.dark > 0.05;

      // Trucks: the crews on the lease at this hour.
      const ct = crewTime(input.hourOfDay);
      const other = ct.crew === 'day' ? 'night' : 'day';
      const base = lamps.length + porches.length;
      bays.forEach((b, i) => {
        const set = setOf(i);
        // The crew on tour is parked; the other crew's trucks are here only
        // while it arrives (before the change) or leaves (just after).
        const wanted = trucksOn && (set === ct.crew || (set === other && (ct.arriving || ct.leaving)));
        const stagger = (i % T.dayBays.length) * 2.5;
        if (settle || !trucksOn) {
          present[i] = wanted;
          drives[i] = null;
        } else if (wanted && !present[i]) {
          present[i] = true;
          drives[i] = { kind: 'in', start: now + stagger, curve: arrival(b) };
        } else if (!wanted && present[i]) {
          present[i] = false;
          drives[i] = { kind: 'out', start: now + stagger, curve: departure(b) };
        }
        const d = drives[i];
        let moving = false;
        if (d) {
          const f = (now - d.start) / T.driveS;
          if (f >= 1) drives[i] = null;
          else if (f < 0) {
            // Waiting its turn: still parked (leaving) or not here yet (arriving).
            if (d.kind === 'out') place(i, v(b.x, b.z), b.heading);
            else place(i, null);
          } else if (d.kind === 'out' && f < 0.2) {
            // Backing out of the bay, nose still toward the shacks.
            const k = f / 0.2;
            const s = k * k * (3 - 2 * k);
            p.set(b.x + T.backM * s, ground, b.z);
            place(i, p, b.heading);
            moving = true;
          } else {
            const k = d.kind === 'out' ? (f - 0.2) / 0.8 : f;
            // Easing in to the bay and away from it.
            const u = d.kind === 'in' ? 1 - (1 - k) * (1 - k) : k * k;
            d.curve.getPointAt(Math.min(1, u), p);
            d.curve.getTangentAt(Math.min(1, u), tangent);
            // Braking in, or squatting as it pulls away: u bends by 2 over the drive.
            const sinceStart = k * T.driveS * (d.kind === 'out' ? 0.8 : 1);
            const pull = ((d.kind === 'in' ? -2 : 2) * d.curve.getLength()) / T.driveS ** 2;
            place(i, p, Math.atan2(tangent.x, tangent.z), -pull * T.nod * Math.min(1, sinceStart, (1 - f) * T.driveS));
            moving = true;
          }
        }
        if (!drives[i]) place(i, present[i] ? v(b.x, b.z) : null, b.heading);
        shown[i] = moving ? 'moving' : present[i] ? 'parked' : 'away';
        // Headlights and tail lights while driving in the dark.
        const lit = moving && input.dark > 0.3;
        if (lit) {
          trucks.getMatrixAt(i, m);
          const pos = carAt.setFromMatrixPosition(m);
          q.setFromRotationMatrix(m);
          nose.set(0, 0, 1).applyQuaternion(q);
          side.set(1, 0, 0).applyQuaternion(q);
          for (const [k, s, f, c] of [
            [0, -0.7, 2.85, headColour],
            [1, 0.7, 2.85, headColour],
            [2, -0.8, -2.85, tailColour],
            [3, 0.8, -2.85, tailColour],
          ] as const) {
            const at = lampAt.copy(pos).addScaledVector(side, s).addScaledVector(nose, f);
            glowPos.set([at.x, at.y + 0.75, at.z], (base + i * 4 + k) * 3);
            glow(base + i * 4 + k, c, k < 2 ? T.headlightM : T.headlightM * 0.5, input.dark);
          }
        } else for (let k = 0; k < 4; k++) glow(base + i * 4 + k, null, 0);
      });
      truckMaterial.color.copy(input.lit).multiplyScalar(0.8);
      trucks.instanceMatrix.needsUpdate = true;
      glowGeometry.getAttribute('position').needsUpdate = true;
      glowGeometry.getAttribute('aColour').needsUpdate = true;
      glowGeometry.getAttribute('aSize').needsUpdate = true;
      first = false;
    },
    shadows(add, sun) {
      const S = render.shadows;
      const [across, along] = S.truckHalf as [number, number];
      const long = Math.hypot(S.sunFrom[0]!, S.sunFrom[2]!) / S.sunFrom[1]!;
      for (let i = 0; i < truckCount; i++) {
        if (shown[i] === 'away') continue;
        trucks.getMatrixAt(i, m);
        p.setFromMatrixPosition(m);
        nose.set(0, 0, 1).applyQuaternion(q.setFromRotationMatrix(m));
        const yaw = Math.atan2(nose.x, nose.z);
        add(p.x, p.y, p.z, across, along, 0.25, yaw, S.contactDark);
        // Away from the sun, as far as half its height throws it.
        const off = (S.truckHighM * long) / 2 / Math.hypot(S.sunFrom[0]!, S.sunFrom[2]!);
        add(p.x - S.sunFrom[0]! * off, p.y, p.z - S.sunFrom[2]! * off, across, along, 0.35, yaw, S.sunDark * sun);
      }
    },
    dispose() {
      for (const o of owned) o.dispose();
      trucks.dispose();
    },
  };
}
