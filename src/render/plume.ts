// Plumes in the 3D window: smoke, exhaust and steam drawn as soft puffs that
// rise, spread and drift downwind. The flare's smoke uses it now; the gen
// sets' exhaust and the cold-day steam will too.
//
// It costs one draw call however many stacks share a plume and however many
// puffs each has: every puff is a quad in one instanced mesh, and the shader
// works out where each puff is from the clock alone (its age is the clock
// plus its own offset, wrapped round its life), so nothing moves on the CPU
// from frame to frame. With reduced motion the clock stands still and the
// puffs hold where they are.
//
// Presentation only. Lengths in metres in the rig's frame (the well centre at
// x 0, z 0 on the rig floor, y up), times in real seconds.

import * as THREE from 'three';
import lease from '../data/tuning/lease.json';
import { approach } from './pose';

/**
 * The wind over the lease, m/s along x and z, for the sky's cloud (0 to 1)
 * and falling snow (0 to 1): a light breeze on a clear day, stronger under
 * cloud and strongest in a snowstorm (lease.json wind).
 */
export function windOver(cloud: number, snowfall: number): { x: number; z: number } {
  const W = lease.wind;
  const speed = W.calmMps + W.cloudMps * Math.max(0, cloud) + W.snowMps * Math.max(0, snowfall);
  const a = (W.dirDeg * Math.PI) / 180;
  return { x: Math.cos(a) * speed, z: Math.sin(a) * speed };
}

export interface PlumeLook {
  /** Puffs per source. */
  puffs: number;
  /** How long a puff lives, real seconds. */
  lifeS: number;
  /** How fast a puff rises at first, m/s; it slows as it cools. */
  riseMps: number;
  /** How far puffs wander sideways from the plume's line by the end of their life, metres. */
  spreadM: number;
  /** A puff's width when it leaves the stack and when it fades, metres. */
  startM: number;
  endM: number;
  /** How solid a puff is at its thickest (0 to 1). */
  opacity: number;
  /** The plume's colour in full daylight, hex. */
  colour: string;
}

/** What a sooty puff turns into: its colour, hex, and how many times as solid it is. */
export interface Soot {
  colour: string;
  opacity: number;
}

export interface PlumeFrame {
  /** The clock, real seconds (stands still with reduced motion). */
  time: number;
  /** How much is coming out, 0 (none: the plume is hidden) to 1. */
  strength: number;
  /** The wind, m/s, along x and z. */
  wind: { x: number; z: number };
  /** What lights a surface out in the air this frame (the sky, plus the floods at night). */
  lit: THREE.Color;
  /** Light from below near the source (the flare's flame), added to the young puffs; black for none. */
  glow?: THREE.Color;
  /** Moves every source by this much (the flare's smoke leaves the flame's tip, which grows). */
  origin?: { x: number; y: number; z: number };
  /**
   * What each source gives out now, in their order: how thick (0 to 1) and how
   * sooty (0 to 1). A puff keeps what its source gave it as it left the stack,
   * so a burst of black smoke climbs away as one. Leave it out for a plume
   * that is the same from every source.
   */
  sources?: readonly { out: number; soot: number }[];
}

export interface Plume {
  mesh: THREE.Mesh;
  /** How much is coming out now, eased toward the frame's strength over lease.json plume.easeS. */
  readonly strength: number;
  update(frame: PlumeFrame): void;
  dispose(): void;
}

const VERTEX = /* glsl */ `
  attribute vec3 aSource;
  attribute float aSeed;
  attribute vec2 aGives;
  uniform float uTime;
  uniform float uLife;
  uniform float uRise;
  uniform float uSpread;
  uniform float uStart;
  uniform float uEnd;
  uniform vec2 uWind;
  uniform vec3 uOrigin;
  varying vec2 vUv;
  varying float vAge;
  varying float vSeed;
  varying float vNear;
  varying vec2 vGives;
  // Cheap repeatable randoms from the puff's seed.
  float hash(float n) { return fract(sin(n) * 43758.5453); }
  void main() {
    float age = fract(uTime / uLife + aSeed);
    float t = age * uLife;
    // Rises fast out of the stack and slows as it cools (an easing out); a hard-working engine blows harder.
    float rise = uRise * (0.55 + 0.45 * aGives.x) * uLife * (1.0 - pow(1.0 - age, 2.0)) * 0.5;
    // Drifts downwind more and more as it rises out of the lee of the rig.
    vec2 drift = uWind * t * (0.35 + 0.65 * age);
    vec2 wander = (vec2(hash(aSeed * 91.7), hash(aSeed * 53.3)) - 0.5) * 2.0 * uSpread * age;
    vec3 centre = uOrigin + aSource + vec3(drift.x + wander.x, rise, drift.y + wander.y);
    float size = mix(uStart, uEnd, pow(age, 0.7));
    // A billboard: the quad's corners laid out in the camera's plane, turned a little per puff.
    float turn = hash(aSeed * 17.1) * 6.2832 + age * (hash(aSeed * 7.3) - 0.5) * 2.0;
    vec2 corner = vec2(cos(turn) * position.x - sin(turn) * position.y, sin(turn) * position.x + cos(turn) * position.y);
    vec4 mv = modelViewMatrix * vec4(centre, 1.0);
    // A puff thins out as the camera comes within its own width of it, so a
    // camera close to the source (the shaker camera) looks through the steam
    // instead of into a white wall: clear at half a width, full at 1.5.
    vNear = smoothstep(0.5 * size, 1.5 * size, -mv.z);
    mv.xy += corner * size;
    gl_Position = projectionMatrix * mv;
    vUv = position.xy + 0.5;
    vAge = age;
    vSeed = aSeed;
    vGives = aGives;
  }
`;

// A soft round puff with a lumpy edge, fading in as it leaves the stack and
// out as it thins. Young puffs can carry the flame's light (uGlow).
const FRAGMENT = /* glsl */ `
  uniform vec3 uColour;
  uniform vec3 uGlow;
  uniform float uOpacity;
  uniform vec4 uSoot;
  varying vec2 vUv;
  varying float vAge;
  varying float vSeed;
  varying float vNear;
  varying vec2 vGives;
  void main() {
    vec2 p = vUv - 0.5;
    float a = atan(p.y, p.x);
    float lump = 0.04 * sin(a * 3.0 + vSeed * 40.0) + 0.025 * sin(a * 7.0 - vSeed * 23.0);
    float d = length(p) * 2.0 - lump;
    float body = 1.0 - smoothstep(0.35, 1.0, d);
    float life = smoothstep(0.0, 0.08, vAge) * (1.0 - smoothstep(0.45, 1.0, vAge));
    float alpha = body * life * vNear * min(1.0, uOpacity * vGives.x * mix(1.0, uSoot.w, vGives.y));
    vec3 c = mix(uColour, uSoot.rgb, vGives.y) + uGlow * (1.0 - smoothstep(0.0, 0.35, vAge));
    gl_FragColor = vec4(c, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/** A small repeatable random number source, so what is scattered with it looks the same every visit. */
export function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** A plume of puffs rising from each of `sources`. */
export function createPlume(sources: readonly { x: number; y: number; z: number }[], look: PlumeLook, seed = 1, soot: Soot = { colour: look.colour, opacity: 1 }): Plume {
  const quad = new THREE.PlaneGeometry(1, 1);
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.index = quad.index;
  geometry.setAttribute('position', quad.getAttribute('position'));
  const n = sources.length * look.puffs;
  const source = new Float32Array(n * 3);
  const seeds = new Float32Array(n);
  const rand = seeded(seed);
  let i = 0;
  for (const s of sources) {
    for (let k = 0; k < look.puffs; k++) {
      source[i * 3] = s.x;
      source[i * 3 + 1] = s.y;
      source[i * 3 + 2] = s.z;
      // Spread evenly round the life, with a little jitter, so the plume never gaps.
      seeds[i] = (k + rand() * 0.6) / look.puffs;
      i++;
    }
  }
  geometry.setAttribute('aSource', new THREE.InstancedBufferAttribute(source, 3));
  geometry.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 1));
  const gives = new THREE.InstancedBufferAttribute(new Float32Array(n * 2).map((_, k) => (k % 2 ? 0 : 1)), 2);
  geometry.setAttribute('aGives', gives);
  /** Each puff's age when last drawn, as a share of its life: it has just left the stack when this drops. */
  const ages = new Float32Array(n).fill(2);
  geometry.instanceCount = n;
  quad.dispose();

  const day = new THREE.Color(look.colour);
  const black = new THREE.Color(soot.colour);
  const sootNow = new THREE.Color();
  const uniforms = {
    uTime: { value: 0 },
    uLife: { value: look.lifeS },
    uRise: { value: look.riseMps },
    uSpread: { value: look.spreadM },
    uStart: { value: look.startM },
    uEnd: { value: look.endM },
    uWind: { value: new THREE.Vector2() },
    uOrigin: { value: new THREE.Vector3() },
    uColour: { value: day.clone() },
    uGlow: { value: new THREE.Color(0, 0, 0) },
    uOpacity: { value: look.opacity },
    uSoot: { value: new THREE.Vector4(0, 0, 0, soot.opacity) },
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    transparent: true,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(geometry, material);
  // The shader moves the puffs far from the sources: three can't see where
  // they are, so the plume is never culled (it's one draw call).
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  mesh.visible = false;
  let strength = 0;
  let lastTime: number | null = null;

  return {
    mesh,
    get strength() {
      return strength;
    },
    update(f) {
      // Thins out and builds up over easeS rather than switching; with the
      // clock standing still (paused, reduced motion) it goes straight there.
      const dt = lastTime === null ? 0 : Math.min(0.25, Math.max(0, f.time - lastTime));
      lastTime = f.time;
      strength = dt > 0 ? approach(strength, f.strength, dt / lease.plume.easeS) : f.strength;
      mesh.visible = strength > 0.01;
      if (!mesh.visible) return;
      if (f.sources) {
        for (let k = 0; k < n; k++) {
          const age = (f.time / look.lifeS + seeds[k]!) % 1;
          if (age < ages[k]!) {
            const from = f.sources[Math.floor(k / look.puffs)]!;
            gives.setXY(k, from.out, from.soot);
            gives.needsUpdate = true;
          }
          ages[k] = age;
        }
        sootNow.copy(black).multiply(f.lit);
        uniforms.uSoot.value.set(sootNow.r, sootNow.g, sootNow.b, soot.opacity);
      }
      uniforms.uTime.value = f.time;
      uniforms.uWind.value.set(f.wind.x, f.wind.z);
      if (f.origin) uniforms.uOrigin.value.set(f.origin.x, f.origin.y, f.origin.z);
      uniforms.uColour.value.copy(day).multiply(f.lit);
      if (f.glow) uniforms.uGlow.value.copy(f.glow);
      uniforms.uOpacity.value = look.opacity * Math.min(1, strength);
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}
