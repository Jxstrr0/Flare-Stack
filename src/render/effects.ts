// Particles for the 3D window: falling snow, and the blowout's spray, fire
// and smoke. Each is one draw call: the GPU moves every particle from a
// fixed random seed and the time, so nothing is updated per particle on the
// phone's CPU. Counts and point sizes are kept low on purpose: soft points
// that overlap make the GPU blend the same pixel many times over.

import * as THREE from 'three';
import tuning from '../data/tuning/render.json';

const F = tuning.weather.flakes;
const B = tuning.blowout;

/** Fixed random seeds per particle (repeatable, so the look never changes). */
function seeds(count: number, seed: number): THREE.BufferGeometry {
  let s = seed >>> 0;
  const next = (): number => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  const data = new Float32Array(count * 4);
  for (let i = 0; i < data.length; i++) data[i] = next();
  const g = new THREE.BufferGeometry();
  // three needs a position attribute to draw; the shader works it out.
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  g.setAttribute('aSeed', new THREE.BufferAttribute(data, 4));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4);
  return g;
}

// Shared by every kind: a soft round point that shrinks with distance.
const FRAGMENT = /* glsl */ `
  uniform vec3 uColour;
  uniform float uOpacity;
  varying float vAlpha;
  varying vec3 vTint;
  void main() {
    vec2 d = gl_PointCoord - 0.5;
    float r = length(d) * 2.0;
    if (r > 1.0) discard;
    float a = (1.0 - r * r) * vAlpha * uOpacity;
    gl_FragColor = vec4(uColour * vTint, a);
    #include <colorspace_fragment>
  }
`;

// Rain: a thin bright streak down the middle of the point, slanted a little by the wind.
const RAIN_FRAGMENT = /* glsl */ `
  uniform vec3 uColour;
  uniform float uOpacity;
  uniform float uSlant;
  varying float vAlpha;
  varying vec3 vTint;
  void main() {
    vec2 d = gl_PointCoord - 0.5;
    float x = d.x - d.y * uSlant;
    float a = (1.0 - smoothstep(0.03, 0.09, abs(x))) * (1.0 - smoothstep(0.3, 0.5, abs(d.y))) * vAlpha * uOpacity;
    if (a < 0.01) discard;
    gl_FragColor = vec4(uColour * vTint, a);
    #include <colorspace_fragment>
  }
`;

const HEAD = /* glsl */ `
  attribute vec4 aSeed;
  uniform float uTime;
  uniform float uAmount;
  uniform float uSize;
  uniform float uScale;
  uniform float uMaxPx;
  varying float vAlpha;
  varying vec3 vTint;
`;

const PLACE = /* glsl */ `
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  // Capped: big soft points cost a phone's GPU dearly (every pixel blends).
  gl_PointSize = show * min(uMaxPx, size * uScale / max(0.5, -mv.z));
`;

/** The particle kinds, each a vertex shader that places a particle by its seed and the time. */
const KINDS = {
  // Snow in a box around the camera, falling and drifting, wrapped round.
  snow: /* glsl */ `
    uniform vec3 uCentre;
    uniform float uRadius;
    uniform vec3 uDrift;
    void main() {
      vec3 box = vec3(uRadius, uRadius * 0.6, uRadius);
      // uDrift: how far the wind and the fall have carried the air (moveParticles).
      vec3 drift = vec3(uDrift.x, -uDrift.y, uDrift.z);
      drift.x += sin(uTime * 1.3 + aSeed.w * 40.0) * 0.3;
      vec3 local = mod(aSeed.xyz * box * 2.0 + drift, box * 2.0) - box;
      vec3 p = uCentre + local;
      float show = step(aSeed.w, uAmount);
      float size = uSize * (0.6 + aSeed.x * 0.8);
      vAlpha = 0.9;
      vTint = vec3(1.0);
      ${PLACE}
    }
  `,
  // Rain (and sleet) in the same box, falling fast and blown by the wind.
  rain: /* glsl */ `
    uniform vec3 uCentre;
    uniform float uRadius;
    uniform vec3 uDrift;
    void main() {
      vec3 box = vec3(uRadius, uRadius * 0.6, uRadius);
      vec3 drift = vec3(uDrift.x, -uDrift.y, uDrift.z);
      vec3 local = mod(aSeed.xyz * box * 2.0 + drift, box * 2.0) - box;
      vec3 p = uCentre + local;
      float show = step(aSeed.w, uAmount);
      float size = uSize * (0.7 + aSeed.x * 0.6);
      vAlpha = 0.55;
      vTint = vec3(1.0);
      ${PLACE}
    }
  `,
  // Mud and gas blowing up out of the well and falling back.
  spray: /* glsl */ `
    uniform vec3 uOrigin;
    void main() {
      float life = 2.4;
      float t = fract(uTime / life + aSeed.w) * life;
      vec3 v = vec3((aSeed.x - 0.5) * 2.6, 14.0 + aSeed.y * 9.0, (aSeed.z - 0.5) * 2.6);
      vec3 p = uOrigin + v * t + vec3(1.6 * t * t, -4.9 * t * t, 0.0);
      float show = step(aSeed.w, uAmount) * step(-6.0, p.y);
      float size = uSize * (0.35 + t * 0.8);
      vAlpha = 0.95 * (1.0 - 0.7 * t / life);
      vTint = vec3(0.8 + aSeed.y * 0.4);
      ${PLACE}
    }
  `,
  // Flames: rising, swirling, yellow to orange to red as they cool.
  fire: /* glsl */ `
    uniform vec3 uOrigin;
    void main() {
      float life = 1.3;
      float t = fract(uTime / life + aSeed.w) * life;
      float a = aSeed.x * 6.2832;
      float r = sqrt(aSeed.y) * 3.2;
      vec3 p = uOrigin + vec3(cos(a) * r, 0.0, sin(a) * r);
      p.y += t * (4.0 + aSeed.z * 5.0);
      p.x += sin(t * 5.0 + aSeed.z * 9.0) * 0.4 * t + 1.2 * t * t;
      p.xz *= 1.0 - t * 0.25;
      float show = step(aSeed.w, uAmount);
      float k = t / life;
      float size = uSize * (1.0 + 1.5 * sin(k * 3.1416));
      vAlpha = 1.0 - k;
      vTint = mix(vec3(1.0, 0.8, 0.4), vec3(0.9, 0.18, 0.03), k);
      ${PLACE}
    }
  `,
  // Smoke above the fire, rising, spreading and drifting downwind.
  smoke: /* glsl */ `
    uniform vec3 uOrigin;
    void main() {
      float life = 7.0;
      float t = fract(uTime / life + aSeed.w) * life;
      vec3 p = uOrigin + vec3((aSeed.x - 0.5) * 4.0, 0.0, (aSeed.z - 0.5) * 4.0);
      p += vec3(1.8 * t, (3.0 + aSeed.y * 1.5) * t, 0.3 * t) + vec3((aSeed.x - 0.5), 0.0, (aSeed.z - 0.5)) * t * 1.5;
      float show = step(aSeed.w, uAmount);
      float k = t / life;
      float size = uSize * (1.0 + k * 3.0);
      vAlpha = 0.55 * sin(k * 3.1416);
      vTint = vec3(1.0);
      ${PLACE}
    }
  `,
};

type Kind = keyof typeof KINDS;

export interface Particles {
  points: THREE.Points;
  uniforms: Record<string, THREE.IUniform>;
  dispose(): void;
}

function particles(kind: Kind, count: number, colour: string, opts: { additive?: boolean; size: number; seed: number; maxPx?: number; fragment?: string }): Particles {
  const geometry = seeds(count, opts.seed);
  const uniforms: Record<string, THREE.IUniform> = {
    uTime: { value: 0 },
    uAmount: { value: 0 },
    uSize: { value: opts.size },
    uScale: { value: 300 },
    uMaxPx: { value: opts.maxPx ?? 96 },
    uColour: { value: new THREE.Color(colour) },
    uOpacity: { value: 1 },
    uOrigin: { value: new THREE.Vector3() },
    uCentre: { value: new THREE.Vector3() },
    uRadius: { value: F.radius },
    uDrift: { value: new THREE.Vector3() },
    uSlant: { value: 0 },
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: HEAD + KINDS[kind],
    fragmentShader: opts.fragment ?? FRAGMENT,
    transparent: true,
    depthWrite: false,
    blending: opts.additive ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  points.visible = false;
  points.name = kind;
  return {
    points,
    uniforms,
    dispose() {
      points.removeFromParent();
      geometry.dispose();
      material.dispose();
    },
  };
}

/** Falling snow: `amount` 0 to 1 sets how many flakes fall. */
export function createSnow(small: boolean): Particles {
  return particles('snow', small ? F.lite : F.full, tuning.weather.snowColour, { size: F.sizeM, seed: 7, maxPx: 18 });
}

/** Falling rain (render.json weather.drops): `amount` 0 to 1 sets how many drops fall. */
export function createRain(small: boolean): Particles {
  const D = tuning.weather.drops;
  return particles('rain', small ? D.lite : D.full, D.colour, { size: D.sizeM, seed: 19, maxPx: D.maxPx, fragment: RAIN_FRAGMENT });
}

/**
 * Carries falling snow or rain along: the wind (m/s along x and z) and the
 * fall (m/s down) over `dt` seconds, added up here rather than in the shader
 * so a change of wind or fall speed never makes the particles jump. Kept
 * inside one wrap of the particles' box (the shader wraps by the same box),
 * so the numbers stay small however long it falls.
 */
const wrap = (v: number, size: number): number => ((v % size) + size) % size;

export function moveParticles(p: Particles, windX: number, windZ: number, fall: number, dt: number): void {
  const d = p.uniforms.uDrift!.value as THREE.Vector3;
  const r = p.uniforms.uRadius!.value as number;
  d.set(wrap(d.x + windX * dt, 2 * r), wrap(d.y + fall * dt, 1.2 * r), wrap(d.z + windZ * dt, 2 * r));
}

export interface BlowoutFx {
  group: THREE.Group;
  /** The fire's own light on the code-built parts. */
  light: THREE.PointLight;
  /**
   * Shows the spray, fire and smoke (each 0 to 1) at `time` seconds. `lit`
   * is how much light falls on the spray (the sky and the floods).
   */
  update(time: number, spray: number, fire: number, smoke: number, lit: THREE.Color, fromBop: boolean): void;
  setScale(pxPerUnit: number): void;
  dispose(): void;
}

export function createBlowoutFx(small: boolean): BlowoutFx {
  const group = new THREE.Group();
  group.name = 'blowout';
  const spray = particles('spray', small ? 260 : 480, B.sprayColour, { size: 0.8, seed: 11, maxPx: 72 });
  const fire = particles('fire', small ? 140 : 260, B.fireColour, { additive: true, size: 1.0, seed: 13, maxPx: 110 });
  // Additive flames pile up fast: keep each one faint so the fire has shape.
  fire.uniforms.uOpacity!.value = 0.32;
  const smoke = particles('smoke', small ? 36 : 60, B.smokeColour, { size: 2.0, seed: 17, maxPx: 160 });
  fire.uniforms.uOrigin!.value.set(0, 0.2, 0);
  smoke.uniforms.uOrigin!.value.set(0, 7, 0);
  // Fire over the smoke, spray in front: order them so the blending reads.
  smoke.points.renderOrder = 1;
  spray.points.renderOrder = 2;
  fire.points.renderOrder = 3;
  group.add(smoke.points, spray.points, fire.points);
  const light = new THREE.PointLight(B.fireColour, 0, 60, 1.6);
  light.position.set(0, 4, 0);
  group.add(light);
  const sprayBase = new THREE.Color(B.sprayColour);
  return {
    group,
    light,
    update(time, s, f, k, lit, fromBop) {
      for (const p of [spray, fire, smoke]) p.uniforms.uTime!.value = time;
      spray.points.visible = s > 0;
      spray.uniforms.uAmount!.value = s;
      // The BOP gives way below the floor; an open well blows out of the table.
      spray.uniforms.uOrigin!.value.set(0, fromBop ? -1.6 : 0.4, 0);
      // The spray is lit by the sky and floods, and by the fire once it burns.
      (spray.uniforms.uColour!.value as THREE.Color).copy(sprayBase).multiply(lit).lerp(new THREE.Color(B.fireColour), f * 0.4);
      fire.points.visible = f > 0;
      fire.uniforms.uAmount!.value = f;
      smoke.points.visible = k > 0;
      smoke.uniforms.uAmount!.value = k;
      // A flicker from two out-of-step waves.
      light.intensity = f * (90 + 25 * Math.sin(time * 13) + 15 * Math.sin(time * 31.7));
    },
    setScale(px) {
      for (const p of [spray, fire, smoke]) p.uniforms.uScale!.value = px;
    },
    dispose() {
      group.removeFromParent();
      spray.dispose();
      fire.dispose();
      smoke.dispose();
    },
  };
}
