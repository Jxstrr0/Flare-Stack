// Rain and sleet on the doghouse glass, with a wiper (Kelbo, 21 Dec 2026).
//
// A pane in front of the view, like the frost (src/render/night.ts): one
// draw call whose fragment shader places the drops from a grid of cells and
// the time, so nothing is updated per drop on the phone's CPU. Drops gather
// on the glass as the rain falls, a few big ones run down it in heavy rain,
// and the wiper sweeps them off. Where the blade has passed is worked out
// from the wiper's sweep and the time (wipeAge in the shader), so the glass
// clears exactly behind the blade without remembering anything.
//
// Its own file rather than night.ts or effects.ts: those are the night's
// lights and the particle systems; this is a third kind (a full-pane shader
// with its own wiper clock). Numbers live in render.json cabin.rainGlass.

import * as THREE from 'three';
import render from '../data/tuning/render.json';

const R = render.cabin.rainGlass;

/** The wiper's speed for this much rain: seconds parked between strokes (intermittent, slow or fast). Pure. */
export function wiperDwell(rain: number): number {
  const [fast, slow, intermittent] = R.dwellS;
  return rain > R.fastAbove ? fast! : rain > R.slowAbove ? slow! : intermittent!;
}

/**
 * Seconds since the wiper last passed `angle` (radians from straight up,
 * inside its sweep) at time `t`, for a stroke of `stroke` seconds out and
 * back and `dwell` seconds parked at the start. Pure, and the shader's
 * wipeAge does the same sums.
 */
export function wipeAge(angle: number, t: number, stroke: number, dwell: number): number {
  const lo = -R.sweepDeg * (Math.PI / 180);
  const hi = R.sweepDeg * (Math.PI / 180);
  if (angle < lo || angle > hi) return Infinity;
  const u = (angle - lo) / (hi - lo);
  const cycle = stroke + dwell;
  const phase = ((t % cycle) + cycle) % cycle;
  const out = (stroke / 2) * u;
  const back = stroke - (stroke / 2) * u;
  if (phase >= back) return phase - back;
  if (phase >= out) return phase - out;
  return phase + cycle - back;
}

const VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

// The glass, in units of its height from the wiper's pivot (bottom middle).
const FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uWiper;
  uniform float uRain;
  uniform float uSleet;
  uniform float uAspect;
  uniform float uWiping;
  uniform float uStroke;
  uniform float uDwell;
  uniform float uSweep;
  uniform float uArm;
  uniform float uCell;
  uniform float uFill;
  uniform float uRunners;
  uniform vec3 uLit;
  uniform vec3 uBlade;
  varying vec2 vUv;

  float hash(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  // Seconds since the blade last passed angle a (see wipeAge in rainglass.ts).
  float wipeAge(float a) {
    if (uWiping < 0.5 || abs(a) > uSweep) return 1e4;
    float u = (a + uSweep) / (2.0 * uSweep);
    float cycle = uStroke + uDwell;
    float phase = mod(uWiper, cycle);
    float outT = uStroke * 0.5 * u;
    float backT = uStroke - uStroke * 0.5 * u;
    if (phase >= backT) return phase - backT;
    if (phase >= outT) return phase - outT;
    return phase + cycle - backT;
  }

  // Where the blade is now, radians from straight up (parked at the left).
  float bladeAngle() {
    float phase = mod(uWiper, uStroke + uDwell);
    float halfS = uStroke * 0.5;
    float k = phase < halfS ? phase / halfS : phase < uStroke ? 1.0 - (phase - halfS) / halfS : 0.0;
    return -uSweep + 2.0 * uSweep * k;
  }

  void main() {
    // The glass seen from the pivot: x across, y up, in heights of the pane.
    vec2 p = vec2((vUv.x - 0.5) * uAspect, vUv.y + 0.04);
    float r = length(p);
    float a = atan(p.x, p.y);
    float swept = r < uArm ? wipeAge(a) : 1e4;

    vec4 col = vec4(0.0);
    // Drops: one to a cell, each with its own size, place and time to land.
    vec2 g = p / uCell;
    vec2 id = floor(g);
    vec2 f = fract(g) - 0.5;
    float h1 = hash(id);
    float h2 = hash(id + 17.3);
    float h3 = hash(id + 41.7);
    // Rain lands on a cell some time after the blade cleared it (more rain, sooner)
    // and each drop lives a while, so unwiped glass keeps changing too.
    float life = 5.0 + 7.0 * h3;
    float own = mod(uTime + h1 * life, life);
    float age = min(own, swept);
    float due = h2 * uFill;
    float present = step(h1, uRain) * step(due, age);
    vec2 at = (vec2(h2, h3) - 0.5) * 0.6;
    float size = (0.12 + 0.22 * h3) * (0.6 + 0.4 * uRain);
    vec2 d = (f - at) / size;
    // Sleet sits flatter and lumpier than a round drop.
    d.y *= 1.0 + 0.4 * uSleet;
    float dist = length(d);
    float body = 1.0 - smoothstep(0.75, 1.0, dist);
    float rim = smoothstep(0.55, 0.95, dist) * body;
    float glint = 1.0 - smoothstep(0.0, 0.35, length(d - vec2(-0.3, 0.35)));
    // A drop is mostly clear: a faint body lit like the view behind it, a darker
    // rim where it bends the light, and a bright glint near the top.
    vec3 water = mix(uLit * 0.95 + 0.06, vec3(0.92, 0.95, 1.0) * max(0.4, length(uLit) * 0.6), uSleet);
    col.rgb = mix(water, uLit * 0.3, rim * (1.0 - uSleet) * 0.8) + glint * (uLit * 0.6 + 0.2);
    col.a = present * body * (0.14 + 0.3 * uSleet + 0.3 * rim + 0.55 * glint);

    // Runners: in heavy rain a few big drops run down, trailing a wet line.
    if (uRunners > 0.5 && uRain > 0.45) {
      float colW = uCell * 3.0;
      float cx = floor(p.x / colW);
      float hr = hash(vec2(cx, 7.1));
      if (hr < (uRain - 0.45) * 1.4) {
        float speed = 0.05 + 0.08 * hash(vec2(cx, 3.3));
        float span = 1.3;
        float runT = mod(uTime * speed + hr * span, span);
        float headY = 1.1 - runT;
        float x = (cx + 0.3 + 0.4 * hr) * colW + 0.004 * sin(headY * 40.0 + hr * 9.0);
        vec2 head = vec2(x, headY);
        float run = runT / speed;
        // A runner the blade has swept since it set off is gone.
        float keep = step(run, r < uArm ? wipeAge(atan(head.x, head.y)) : 1e4);
        float hd = length((p - head) / vec2(0.012, 0.016));
        float headA = (1.0 - smoothstep(0.7, 1.0, hd));
        float trail = (1.0 - smoothstep(0.002, 0.004, abs(p.x - x))) * step(headY, p.y) * (1.0 - smoothstep(0.0, 0.25, p.y - headY));
        float ra = keep * max(headA * 0.6, trail * 0.22);
        col.rgb = mix(col.rgb, uLit * 0.6 + 0.15, ra);
        col.a = max(col.a, ra);
      }
    }

    // The blade itself: a dark arm from the pivot, while the wipers run.
    if (uWiping > 0.5) {
      float b = bladeAngle();
      vec2 dir = vec2(sin(b), cos(b));
      float along = dot(p, dir);
      float across = abs(p.x * dir.y - p.y * dir.x);
      float blade = (1.0 - smoothstep(0.006, 0.011, across)) * step(0.02, along) * step(along, uArm);
      col.rgb = mix(col.rgb, uBlade, blade);
      col.a = max(col.a, blade * 0.92);
    }

    if (col.a < 0.004) discard; // bare glass: skip the blend
    gl_FragColor = col;
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export interface RainGlassInput {
  /** 0 to 1: how hard rain or sleet is hitting the glass. */
  rain: number;
  /** 0 rain to 1 sleet. */
  sleet: number;
  /** Real seconds (stands still with reduced motion). */
  time: number;
  /** The light outside (the sky, plus the floods at night). */
  lit: THREE.Color;
  camera: THREE.PerspectiveCamera;
  /** Reduced motion: the drops hold still and the wiper stays parked. */
  still: boolean;
}

export interface RainGlass {
  /** Over the portrait window's view: add to the camera's frame. */
  view: THREE.Mesh;
  /** Over the landscape cab's front glass: add to the cabin. */
  cab: THREE.Mesh;
  update(input: RainGlassInput): void;
  dispose(): void;
}

export function createRainGlass(small: boolean): RainGlass {
  const uniforms = {
    uTime: { value: 0 },
    uWiper: { value: 0 },
    uRain: { value: 0 },
    uSleet: { value: 0 },
    uAspect: { value: 1 },
    uWiping: { value: 0 },
    uStroke: { value: R.strokeS },
    uDwell: { value: R.dwellS[2]! },
    uSweep: { value: R.sweepDeg * (Math.PI / 180) },
    uArm: { value: R.armShare },
    uCell: { value: small ? R.cellLite : R.cell },
    uFill: { value: R.fillS },
    uRunners: { value: small ? 0 : 1 },
    uLit: { value: new THREE.Color() },
    uBlade: { value: new THREE.Color(R.blade) },
  };
  const material = new THREE.ShaderMaterial({ uniforms, vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false });
  const geometry = new THREE.PlaneGeometry(1, 1);
  // The portrait window: just in front of the frost pane (night.ts, -0.51).
  const view = new THREE.Mesh(geometry, material);
  view.position.z = -0.508;
  view.renderOrder = 4;
  view.frustumCulled = false;
  view.visible = false;
  // The landscape cab: the glass opening (render.json cabin.glass).
  const G = render.cabin.glass;
  const cabGeometry = new THREE.PlaneGeometry(G.right - G.left, G.top - G.bottom);
  const cab = new THREE.Mesh(cabGeometry, material);
  cab.position.set((G.left + G.right) / 2, (G.bottom + G.top) / 2, G.z - 0.004);
  cab.renderOrder = 4;
  cab.frustumCulled = false;
  cab.visible = false;
  const cabAspect = (G.right - G.left) / (G.top - G.bottom);

  // The wiper keeps its own clock, so a change of speed doesn't jump the blade.
  let wiperClock = 0;
  let lastTime: number | null = null;
  // Rain on the glass eases in and dries off, rather than switching.
  let wet = 0;

  return {
    view,
    cab,
    update(input) {
      const dt = lastTime === null ? 0 : Math.max(0, Math.min(0.25, input.time - lastTime));
      lastTime = input.time;
      wet += (input.rain - wet) * Math.min(1, dt / R.easeS);
      if (input.still) wet = input.rain;
      const on = wet > 0.02;
      view.visible = on;
      cab.visible = on;
      if (!on) return;
      const dwell = wiperDwell(wet);
      const wiping = !input.still && wet > R.wipeAbove;
      // The wiper's clock runs only while wiping (a stopped wiper parks where its dwell leaves it).
      if (wiping) wiperClock += dt;
      uniforms.uTime.value = input.time;
      uniforms.uWiper.value = wiperClock;
      uniforms.uRain.value = wet;
      uniforms.uSleet.value = input.sleet;
      uniforms.uWiping.value = wiping ? 1 : 0;
      uniforms.uDwell.value = dwell;
      uniforms.uLit.value.copy(input.lit).multiplyScalar(0.9).addScalar(0.05);
      // Fill the view at the pane's distance, whatever the window's shape.
      const cam = input.camera;
      const halfH = Math.tan((cam.fov / 2) * (Math.PI / 180)) * -view.position.z;
      view.scale.set(halfH * 2 * cam.aspect, halfH * 2, 1);
      // One material for both panes, and only one shows at a time: the cab's when seated in the landscape cab.
      uniforms.uAspect.value = cab.parent?.visible ? cabAspect : cam.aspect;
    },
    dispose() {
      view.removeFromParent();
      cab.removeFromParent();
      geometry.dispose();
      cabGeometry.dispose();
      material.dispose();
    },
  };
}
