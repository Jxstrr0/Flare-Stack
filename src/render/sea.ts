// The sea around an offshore rig (docs/rules/GREYBANKS.md, section 10): a
// moving water surface out to the fog, in place of the prairie. Its waves
// grow with the sea state the sim draws (significant wave height), and on
// the semi the water rises and falls past the rig with its heave (the rig
// stays still in the view, the sea moves; nothing moves with reduced
// motion).
//
// Four long-crested sine waves running roughly downwind, summed in the
// vertex shader, with the normal worked out from the same sum so the sun
// glints off the slopes. Lengths in metres.

import * as THREE from 'three';
import tuning from '../data/tuning/render.json';

const T = tuning.sea;

export interface SeaView {
  group: THREE.Group;
  /**
   * Moves the water: `hsM` the significant wave height (m), `heaveM` how far
   * the rig has risen on the swell this moment (m, the semi; 0 on a jackup),
   * `clock` real seconds (held at 0 with reduced motion), `sky` the colour
   * near the horizon (the water gives some of it back), and `sailedM` how
   * far the rig has gone through the water toward -z (rig move day); `top` is
   * the colour of the sky overhead.
   */
  update(hsM: number, heaveM: number, clock: number, sky: THREE.Color, sailedM?: number, top?: THREE.Color): void;
  /** The water's height at x, z now, m in the rig's frame (for things floating on it). */
  heightAt(x: number, z: number): number;
  /** For things drawn lying on the water (wakes): `seaWaves(p, height, slope)` for a shader, and what it reads. */
  readonly surface: { glsl: string; uniforms: Record<string, THREE.IUniform> };
  dispose(): void;
}

// Each wave: direction (degrees from +x toward -z), length (m), and its share of the height.
const WAVES: { dirDeg: number; lengthM: number; share: number }[] = [
  { dirDeg: 200, lengthM: 74, share: 0.42 },
  { dirDeg: 215, lengthM: 47, share: 0.27 },
  { dirDeg: 185, lengthM: 31, share: 0.19 },
  { dirDeg: 240, lengthM: 19, share: 0.12 },
];
const G = 9.81;

/**
 * The height of the sea at x, z (m) for wave amplitude `amp` at `clock`
 * seconds: the same sum of waves the water's shader draws, for things that
 * float on it (src/render/sealife.ts).
 */
export function waveHeight(x: number, z: number, clock: number, amp: number): number {
  let h = 0;
  WAVES.forEach((w, i) => {
    const k = (2 * Math.PI) / w.lengthM;
    const a = w.dirDeg * (Math.PI / 180);
    const ph = (Math.cos(a) * x - Math.sin(a) * z) * k - clock * Math.sqrt(G * k) + i * 1.7;
    h += amp * w.share * Math.sin(ph);
  });
  return h;
}

/** Which way the main swell runs across the sea (a unit x, z): the spray bursts where it meets a leg. */
export const SWELL = { x: Math.cos(WAVES[0]!.dirDeg * (Math.PI / 180)), z: -Math.sin(WAVES[0]!.dirDeg * (Math.PI / 180)) };

/** Small waves as a moving field of slopes: smooth noise's own gradient, drifting. */
const RIPPLES = /* glsl */ `
uniform float uTime;
uniform float uRipple;
uniform vec3 uSkyLow;
uniform vec3 uSkyTop;
varying vec2 vSeaP;
float seaHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
vec2 ripple(vec2 p, float t) {
  p += vec2(0.94, -0.34) * t;
  vec2 i = floor(p); vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f); vec2 du = 6.0 * f * (1.0 - f);
  float a = seaHash(i); float b = seaHash(i + vec2(1.0, 0.0)); float c = seaHash(i + vec2(0.0, 1.0)); float d = seaHash(i + vec2(1.0, 1.0));
  return du * vec2(mix(b - a, d - c, u.y), mix(c - a, d - b, u.x));
}
void main() {`;

/** Builds the sea at `levelM` below the rig floor. `small` uses a coarser grid (phones). */
export function createSea(levelM: number, small: boolean): SeaView {
  const group = new THREE.Group();
  group.position.y = levelM;
  const cells = small ? T.cellsSmall : T.cells;
  const geometry = new THREE.PlaneGeometry(T.sizeM, T.sizeM, cells, cells);
  geometry.rotateX(-Math.PI / 2);
  const material = new THREE.MeshPhongMaterial({
    color: new THREE.Color(T.colour),
    specular: new THREE.Color(T.specular),
    shininess: T.shininess,
  });
  const uniforms = {
    uTime: { value: 0 },
    uAmp: { value: 0 },
    uSailed: { value: 0 },
    uRipple: { value: 0 },
    uSkyLow: { value: new THREE.Color() },
    uSkyTop: { value: new THREE.Color() },
  };
  // Deep water: a wave of length L travels at angular speed sqrt(g k), k = 2 pi / L.
  const waveLines = WAVES.map((w, i) => {
    const k = (2 * Math.PI) / w.lengthM;
    const omega = Math.sqrt(G * k);
    const a = w.dirDeg * (Math.PI / 180);
    return `  { vec2 d = vec2(${Math.cos(a).toFixed(4)}, ${(-Math.sin(a)).toFixed(4)}); float ph = dot(d, p) * ${k.toFixed(5)} - uTime * ${omega.toFixed(5)} + ${(i * 1.7).toFixed(2)};
    float a = uAmp * ${w.share.toFixed(3)}; h += a * sin(ph); g += d * (a * ${k.toFixed(5)} * cos(ph)); }`;
  }).join('\n');
  const glsl = `uniform float uTime;
uniform float uAmp;
uniform float uSailed;
// The height of the sea at p (m), and its slope.
void seaWaves(vec2 p, out float h, out vec2 g) {
  h = 0.0; g = vec2(0.0);
  p.y -= uSailed;
${waveLines}
}`;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace(
        'void main() {',
        `${glsl}
varying vec2 vSeaP;
void main() {`,
      )
      .replace(
        '#include <beginnormal_vertex>',
        `vec2 seaP = (modelMatrix * vec4(position, 1.0)).xz;
  vSeaP = vec2(seaP.x, seaP.y - uSailed);
  float seaH; vec2 seaG;
  seaWaves(seaP, seaH, seaG);
  vec3 objectNormal = normalize(vec3(-seaG.x, 1.0, -seaG.y));`,
      )
      .replace('#include <begin_vertex>', 'vec3 transformed = vec3(position.x, position.y + seaH, position.z);');
    // The wind's ripples, too small for the grid: they break up the light, and
    // near level the water is a mirror for the sky.
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', RIPPLES)
      .replace(
        '#include <normal_fragment_maps>',
        `float seaFar = length(vViewPosition);
  vec2 slope = ripple(vSeaP * 0.16, uTime * 0.5) * 0.5 + ripple(vSeaP.yx * 0.43 + 7.0, uTime * 0.9) * 0.34${small ? '' : ' + ripple(vSeaP * 1.3 + 3.0, uTime * 1.6) * 0.22 * (1.0 - smoothstep(20.0, 120.0, seaFar))'};
  slope *= uRipple / (1.0 + seaFar * 0.006);
  normal = normalize(normal - (viewMatrix * vec4(slope.x, 0.0, slope.y, 0.0)).xyz);`,
      )
      .replace(
        '#include <opaque_fragment>',
        `vec3 seaEye = normalize(vViewPosition);
  vec3 seaBack = (vec4(reflect(-seaEye, normal), 0.0) * viewMatrix).xyz;
  float mirror = 0.03 + 0.97 * pow(1.0 - clamp(dot(seaEye, normal), 0.0, 1.0), 5.0);
  outgoingLight = mix(outgoingLight, mix(uSkyLow, uSkyTop, smoothstep(0.0, 0.5, abs(seaBack.y))) + reflectedLight.directSpecular, min(mirror, 0.75));
  #include <opaque_fragment>`,
      );
  };
  material.customProgramCacheKey = () => `flarestack-sea-${small}`;
  const water = new THREE.Mesh(geometry, material);
  // The plane's centre moves with nothing, but its waves are worked out in world space.
  water.frustumCulled = false;
  group.add(water);

  return {
    group,
    surface: { glsl, uniforms },
    update(hsM, heaveM, clock, sky, sailedM = 0, top = sky) {
      // The sky's own light off the water, so the sea reads by day and goes dark at night.
      material.emissive.copy(sky).multiplyScalar(T.skyShare);
      // Hs is about four times the standard deviation of the surface; the
      // waves' summed amplitudes make about that height crest to trough.
      uniforms.uAmp.value = (hsM / 2) * T.heightScale;
      uniforms.uTime.value = clock;
      uniforms.uSailed.value = sailedM;
      uniforms.uRipple.value = T.ripple * (0.6 + 0.4 * Math.min(1, hsM / 3));
      uniforms.uSkyLow.value.copy(sky);
      uniforms.uSkyTop.value.copy(top);
      group.position.y = levelM - heaveM;
    },
    heightAt(x, z) {
      return group.position.y + waveHeight(x, z - uniforms.uSailed.value, uniforms.uTime.value, uniforms.uAmp.value);
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}
