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
  // Embers: sparks carried up past the crown on the fire's own draught, going out as they climb.
  embers: /* glsl */ `
    uniform vec3 uOrigin;
    void main() {
      float life = 3.4;
      float t = fract(uTime / life + aSeed.w) * life;
      float k = t / life;
      vec3 p = uOrigin + vec3((aSeed.x - 0.5) * 5.0, 0.0, (aSeed.z - 0.5) * 5.0);
      p.y += t * (13.0 + aSeed.y * 13.0);
      p.x += sin(t * 2.3 + aSeed.z * 9.0) * 1.8 * t + 1.1 * t * t;
      p.z += cos(t * 1.9 + aSeed.x * 9.0) * 1.8 * t;
      float show = step(aSeed.w, uAmount);
      float size = uSize * (0.6 + aSeed.y);
      vAlpha = (1.0 - k) * smoothstep(0.0, 0.1, k);
      vTint = mix(vec3(1.0, 0.75, 0.35), vec3(1.0, 0.25, 0.05), k);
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

// The blowout's tall shapes: the gas roaring up the mast, the fire that
// catches it and the smoke over both. Each is one upright sheet that turns to
// face the camera, painted by rolling noise, so the whole thing is three draw
// calls and six triangles. `position.y` is 0 at the bottom and 1 at the top.
const PLUME_VERTEX = /* glsl */ `
  uniform vec3 uFoot;
  uniform float uTall;
  uniform float uWide;
  uniform float uLean; // metres downwind (+x) at the top
  varying vec2 vUv;
  void main() {
    vUv = vec2(position.x * 2.0, position.y);
    vec3 root = uFoot + vec3(uLean * position.y * position.y, uTall * position.y, 0.0);
    vec2 to = normalize(cameraPosition.xz - uFoot.xz);
    root += vec3(to.y, 0.0, -to.x) * position.x * uWide;
    gl_Position = projectionMatrix * viewMatrix * vec4(root, 1.0);
  }
`;

const PLUME_NOISE = /* glsl */ `
  uniform float uTime;
  uniform float uAmount;
  uniform float uTall;
  uniform float uWide;
  uniform vec3 uLit;
  uniform vec3 uFire;
  varying vec2 vUv;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
  }
  float billow(vec2 p) {
    return noise(p) * 0.5 + noise(p * 2.1 + 3.7) * 0.28 + noise(p * 4.3 + 9.1) * 0.15 + noise(p * 8.9) * 0.07;
  }
  // Metres on the sheet, rolling up at 'up' m/s, 'grain' lumps a metre.
  vec2 roll(float up, float grain) { return vec2(vUv.x * uWide * 0.5, vUv.y * uTall - uTime * up) * grain; }
`;

const PLUME_FRAGMENTS = {
  // Gas and mud: a hard jet at the table that opens into a ragged cloud.
  gas: /* glsl */ `
    void main() {
      float h = vUv.y / max(0.05, uAmount);
      float half_ = mix(0.07, 0.8, pow(clamp(h, 0.0, 1.0), 0.8));
      float n = billow(roll(26.0, 0.42) * vec2(1.4, 0.6));
      float n2 = billow(roll(15.0, 0.17) + 7.0);
      float edge = abs(vUv.x) / half_ + (n - 0.5) * 1.1 * h + (n2 - 0.5) * 1.2 * h;
      float a = (1.0 - smoothstep(0.55, 1.0, edge)) * (1.0 - smoothstep(0.55, 1.0, h + (n2 - 0.5) * 0.5));
      // The fire eats most of the gas once it burns (uFire).
      a *= mix(1.0, 0.5, clamp(h, 0.0, 1.0)) * smoothstep(0.0, 0.15, uAmount) * (1.0 - 0.75 * min(1.0, uFire.r));
      vec3 c = uLit * mix(vec3(0.16, 0.115, 0.07), vec3(0.5, 0.48, 0.44), clamp(h * 1.1 + (n - 0.5) * 0.9, 0.0, 1.0)) * (0.45 + 0.9 * n);
      c += uFire * 0.3 * n * (1.0 - 0.6 * h);
      gl_FragColor = vec4(c, a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  // Fire: white-hot at the table, orange tongues tearing off toward the crown.
  fire: /* glsl */ `
    void main() {
      float h = vUv.y / max(0.05, uAmount);
      float n = billow(roll(17.0, 0.34) * vec2(1.3, 0.55));
      float n2 = billow(roll(10.0, 0.13) + 4.0);
      float sway = (n2 - 0.5) * 0.7 * h;
      float half_ = mix(0.1, 0.62, smoothstep(0.0, 0.42, h)) * (1.0 - 0.55 * smoothstep(0.5, 1.0, h));
      float d = 1.0 - abs(vUv.x + sway) / half_;
      float heat = d * 1.25 + (n - 0.55) * 2.1 * (0.35 + h) - pow(max(h, 0.0), 2.2) * 1.1;
      float body = smoothstep(0.0, 0.45, heat);
      vec3 c = mix(vec3(0.75, 0.09, 0.01), vec3(1.0, 0.36, 0.05), smoothstep(0.08, 0.5, heat));
      c = mix(c, vec3(1.0, 0.76, 0.32), smoothstep(0.5, 1.05, heat));
      c = mix(c, vec3(1.0, 0.95, 0.8), smoothstep(1.0, 1.5, heat));
      gl_FragColor = vec4(c * 1.7, body * smoothstep(0.0, 0.1, uAmount));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  // Smoke: black and rolling, lit from underneath by the fire.
  smoke: /* glsl */ `
    void main() {
      float h = vUv.y;
      float n = billow(roll(8.0, 0.11));
      float n2 = billow(roll(5.0, 0.045) + 2.0);
      float half_ = mix(0.16, 0.85, pow(h, 0.7));
      float edge = abs(vUv.x + (n2 - 0.5) * 0.5 * h) / half_ + (n - 0.5) * 0.9;
      float a = (1.0 - smoothstep(0.5, 1.0, edge)) * smoothstep(0.0, 0.14, h) * (1.0 - smoothstep(0.55 , 1.0, h / max(0.05, uAmount) + (n2 - 0.5) * 0.3));
      vec3 c = uLit * 0.035 * (0.3 + 1.4 * n) + uFire * vec3(0.9, 0.36, 0.14) * pow(1.0 - h, 4.0) * smoothstep(0.4, 0.8, n) * 0.4;
      gl_FragColor = vec4(c, a * 0.96);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
};

/** One of the blowout's tall sheets, `tallM` by `wideM`, standing at the well. */
function plumeSheet(kind: keyof typeof PLUME_FRAGMENTS, S: { footM: number; tallM: number; wideM: number; leanM: number }): { mesh: THREE.Mesh; uniforms: Record<string, THREE.IUniform>; dispose(): void } {
  // A few bands up its height, for the lean.
  const geometry = new THREE.PlaneGeometry(1, 1, 1, 8).translate(0, 0.5, 0);
  const uniforms: Record<string, THREE.IUniform> = {
    uFoot: { value: new THREE.Vector3(0, S.footM, 0) },
    uTall: { value: S.tallM },
    uWide: { value: S.wideM },
    uLean: { value: S.leanM },
    uTime: { value: 0 },
    uAmount: { value: 0 },
    uLit: { value: new THREE.Color() },
    uFire: { value: new THREE.Color() },
  };
  const material = new THREE.ShaderMaterial({ uniforms, vertexShader: PLUME_VERTEX, fragmentShader: PLUME_NOISE + PLUME_FRAGMENTS[kind], transparent: true, depthWrite: false, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = `blowout-${kind}`;
  mesh.frustumCulled = false;
  return {
    mesh,
    uniforms,
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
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
  // Clods of mud thrown out of the hole, and embers over the fire: small and
  // sharp against the tall sheets, which carry the shape.
  const spray = particles('spray', small ? 160 : 320, B.sprayColour, { size: 0.22, seed: 11, maxPx: 24 });
  const embers = particles('embers', small ? 70 : 160, B.fireColour, { additive: true, size: 0.35, seed: 13, maxPx: 14 });
  embers.uniforms.uOrigin!.value.set(0, 6, 0);
  const sheets = { smoke: plumeSheet('smoke', B.smoke), gas: plumeSheet('gas', B.gas), fire: plumeSheet('fire', B.fire) };
  // Back to front, so the blending reads: smoke, gas, mud, fire, embers.
  [sheets.smoke.mesh, sheets.gas.mesh, spray.points, sheets.fire.mesh, embers.points].forEach((o, i) => {
    o.renderOrder = 1 + i * 0.2;
    group.add(o);
  });
  const light = new THREE.PointLight(B.fireColour, 0, B.lightM, 1.6);
  light.position.set(0, 12, 0);
  group.add(light);
  const sprayBase = new THREE.Color(B.sprayColour);
  return {
    group,
    light,
    update(time, s, f, k, lit, fromBop) {
      for (const p of [spray, embers]) p.uniforms.uTime!.value = time;
      spray.points.visible = s > 0;
      spray.uniforms.uAmount!.value = s;
      // The BOP gives way below the floor; an open well blows out of the table.
      const from = fromBop ? -1.6 : 0.4;
      spray.uniforms.uOrigin!.value.y = from;
      sheets.gas.uniforms.uFoot!.value.y = from;
      // The spray is lit by the sky and floods, and by the fire once it burns.
      (spray.uniforms.uColour!.value as THREE.Color).copy(sprayBase).multiply(lit).lerp(new THREE.Color(B.fireColour), f * 0.4);
      embers.points.visible = f > 0;
      embers.uniforms.uAmount!.value = f;
      // A flicker from two out-of-step waves, gentle: never a strobe.
      const flicker = 1 + 0.12 * Math.sin(time * 7.3) + 0.07 * Math.sin(time * 17.7);
      light.intensity = f * B.lightPower * flicker;
      for (const [kind, amount] of [['gas', s], ['smoke', k], ['fire', f]] as const) {
        const sheet = sheets[kind];
        sheet.mesh.visible = amount > 0.01;
        sheet.uniforms.uTime!.value = time;
        sheet.uniforms.uAmount!.value = amount;
        (sheet.uniforms.uLit!.value as THREE.Color).copy(lit);
        (sheet.uniforms.uFire!.value as THREE.Color).set(B.fireColour).multiplyScalar(f * flicker);
      }
    },
    setScale(px) {
      for (const p of [spray, embers]) p.uniforms.uScale!.value = px;
    },
    dispose() {
      group.removeFromParent();
      spray.dispose();
      embers.dispose();
      for (const sheet of Object.values(sheets)) sheet.dispose();
    },
  };
}
