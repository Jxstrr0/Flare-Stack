// The shaker camera: a small live picture of the shale shakers in a corner
// of the 3D window, like the CCTV monitor real doghouses have (Kelbo's pick,
// 19 Dec 2026). The shakers sit behind the driller, out of the cab's view,
// so this is how the player watches the mud come back and surge on a kick.
//
// How it stays cheap on a phone:
//   - the camera's picture is drawn into a small texture (widthPx x heightPx)
//     only `fps` times a second, not every frame (off on the Lite tier,
//     whose triangle budget has no room for a second picture);
//   - every frame just lays that texture over the corner: one draw call;
//   - it hides when the clear part of the window (between the chips and the
//     tabs) is too short for it, as on a small phone held upright.
//
// It has other posts too (Kelbo, 21 Dec 2026): it turns to the pits, the BOP
// or the choke manifold when that is where things are happening, and a tap
// on the picture goes through them by hand (autoCamera, nextCamera).
//
// The picture is graded like an old security camera: a little washed out,
// grainy, with scan lines, a dark bezel and a blinking red recording dot. All
// of it stands still with reduced motion.
//
// Presentation only: it reads the scene and never changes the tour. Numbers
// are in src/data/tuning/lease.json (shakerCam).

import * as THREE from 'three';
import tuning from '../data/tuning/lease.json';
import { approach, ease } from './pose';

const S = tuning.shakerCam;

/** Where the picture sits in the 3D window, in CSS pixels from the window's bottom-left corner (what WebGL's viewport counts from). */
export interface MonitorBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Where the monitor goes in a window `width` x `height` CSS pixels whose
 * clear part runs from `clear.bottom` to `clear.top` (-1 the window's bottom,
 * 1 its top): top right of the clear part, `screenFrac` of the window wide
 * (up to maxCss), at the camera's shape. `size` is 1 for the full picture, 0
 * for the small one while nothing is happening (quietShare of it). Null when
 * the full picture would not fit.
 */
export function monitorBox(width: number, height: number, clear: { bottom: number; top: number }, size = 1): MonitorBox | null {
  const bandTop = ((1 - clear.top) / 2) * height; // CSS px down from the window's top
  const bandBottom = ((1 - clear.bottom) / 2) * height;
  const room = bandBottom - bandTop - 2 * S.marginCss;
  if (room < S.minBandCss - 2 * S.marginCss || width < S.minWidthCss) return null;
  const aspect = S.widthPx / S.heightPx;
  let w = Math.min(S.maxCss, width * S.screenFrac);
  let h = w / aspect;
  if (h > room) {
    h = room;
    w = h * aspect;
  }
  const share = S.quietShare + (1 - S.quietShare) * size;
  w = Math.round(w * share);
  h = Math.round(h * share);
  const x = Math.round(width - S.marginCss - w);
  const top = Math.round(bandTop + S.marginCss);
  return { x, y: Math.round(height - top - h), w, h };
}

/** True when a new picture is due, `since` real seconds after the last one, at `fps` pictures a second. */
export function pictureDue(since: number | null, fps: number): boolean {
  return since === null || since >= 1 / Math.max(1, fps) - 1e-6;
}

/** Where the camera can look, in the order a tap goes through them. */
export const CAMERAS = ['shakers', 'pits', 'pumps', 'bop', 'choke'] as const;
export type CameraName = (typeof CAMERAS)[number];

/**
 * Where the camera looks by itself. It turns to the pits only once the KICK
 * or LOSS lamp is lit (`lamp`), never before: spotting a kick stays the
 * driller's job. `closing` is the BOP working just after a shut-in.
 */
export function autoCamera(now: { closing: boolean; shutIn: boolean; lamp: boolean }): CameraName {
  if (now.closing) return 'bop';
  if (now.shutIn) return 'choke';
  return now.lamp ? 'pits' : 'shakers';
}

/** The next camera after `from`; `bop` is false where the stack is out of sight (offshore). */
export function nextCamera(from: CameraName, bop: boolean): CameraName {
  const next = CAMERAS[(CAMERAS.indexOf(from) + 1) % CAMERAS.length]!;
  return next === 'bop' && !bop ? nextCamera(next, bop) : next;
}

/** Somewhere to stand and look; `fovDeg` left out means the shakers' own. */
export interface CameraPost {
  at: THREE.Vector3;
  look: THREE.Vector3;
  fovDeg?: number;
}

export interface ShakerCam {
  /** The security camera itself, on a post over the shakers. */
  camera: THREE.PerspectiveCamera;
  /** Fits the picture to the window (CSS pixels) and its clear part; it hides when there's no room. */
  resize(width: number, height: number, clear: { bottom: number; top: number }): void;
  /** Where the picture sits now, or null while hidden (for the tests). */
  readonly box: MonitorBox | null;
  /**
   * Draws the monitor over the window just drawn: a new picture of `scene`
   * first when one is due (at `fps` a second). `now` is real seconds;
   * `time` is the grain's clock (stands still with reduced motion). With
   * `busy` the picture grows to its full size over growS; it shrinks back after.
   * Returns whether it drew a new picture.
   */
  draw(renderer: THREE.WebGLRenderer, scene: THREE.Scene, now: number, time: number, fps: number, busy?: boolean): boolean;
  /** Forget the last picture (the camera is hidden or the scene changed): the next draw takes a new one first. */
  reset(): void;
  /**
   * Points the camera at a machine; `cellar` is the BOP's post
   * (src/render/wellcontrol.ts), which goes by the rig. A change takes a new
   * picture at the next draw.
   */
  look(name: CameraName, cellar: CameraPost): void;
  dispose(): void;
}

const VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

// The picture, graded like a security camera. The texture holds the scene's
// light before tone mapping (a render target skips it), so the tone mapping
// and colour-space chunks finish it here, as the main window does.
const FRAGMENT = /* glsl */ `
uniform sampler2D uPicture;
uniform float uTime;
uniform vec2 uSize;
uniform float uGrain;
uniform float uScan;
uniform float uWash;
uniform float uVignette;
uniform float uBezel;
uniform vec3 uTint;
uniform vec3 uBezelColour;
uniform vec3 uRec;
varying vec2 vUv;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
}

void main() {
  vec2 px = vUv * uSize;
  // The bezel: a dark frame round the picture, uBezel pixels wide.
  float edge = min(min(px.x, uSize.x - px.x), min(px.y, uSize.y - px.y));
  if (edge < uBezel) {
    gl_FragColor = vec4(uBezelColour, 1.0);
    #include <colorspace_fragment>
    return;
  }
  vec3 col = texture2D(uPicture, vUv).rgb;
  // Washed out toward grey, with a faint tint.
  float grey = dot(col, vec3(0.299, 0.587, 0.114));
  col = mix(col, vec3(grey), uWash) * uTint;
  // Grain that changes about 15 times a second, and scan lines.
  float n = hash(floor(px) + floor(uTime * 15.0) * 7.31) - 0.5;
  col *= 1.0 + n * uGrain;
  col *= 1.0 - uScan * (0.5 + 0.5 * sin(px.y * 3.14159));
  // Darker toward the corners.
  vec2 c = vUv - 0.5;
  col *= 1.0 - uVignette * dot(c, c) * 2.0;
  // The recording dot, top left, blinking once a second.
  vec2 recAt = px - vec2(uBezel + 6.0, uSize.y - uBezel - 6.0);
  float on = step(0.5, fract(uTime * 0.5 + 0.25));
  float rec = (1.0 - smoothstep(2.0, 3.0, length(recAt))) * on;
  col = mix(col, uRec, rec);
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/** The shaker camera for a rig whose floor stands `floorHeight` m over the pad. */
export function createShakerCam(floorHeight: number): ShakerCam {
  const ground = -floorHeight;
  const camera = new THREE.PerspectiveCamera(S.fovDeg, S.widthPx / S.heightPx, 0.2, 400);
  const post = (v: { at: number[]; look: number[]; fovDeg: number }): CameraPost => ({
    at: new THREE.Vector3(v.at[0]!, ground + v.at[1]!, v.at[2]!),
    look: new THREE.Vector3(v.look[0]!, ground + v.look[1]!, v.look[2]!),
    fovDeg: v.fovDeg,
  });
  const home = post(S);
  const posts = { shakers: home, pits: post(S.views.pits), pumps: post(S.views.pumps), choke: post(S.views.choke) };
  let viewing: CameraName = 'shakers';
  camera.position.copy(home.at);
  camera.lookAt(home.look);

  const target = new THREE.WebGLRenderTarget(S.widthPx, S.heightPx, {
    type: THREE.HalfFloatType,
    depthBuffer: true,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
  });

  const material = new THREE.ShaderMaterial({
    uniforms: {
      uPicture: { value: target.texture },
      uTime: { value: 0 },
      uSize: { value: new THREE.Vector2(1, 1) },
      uGrain: { value: S.grain },
      uScan: { value: S.scan },
      uWash: { value: S.wash },
      uVignette: { value: S.vignette },
      uBezel: { value: S.bezelPx },
      uTint: { value: new THREE.Color(S.tint) },
      uBezelColour: { value: new THREE.Color(S.bezelColour) },
      uRec: { value: new THREE.Color(S.recColour).multiplyScalar(2) },
    },
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    depthTest: false,
    depthWrite: false,
  });
  // A quad over the whole viewport (the viewport is set to the monitor's box).
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  quad.frustumCulled = false;
  const hud = new THREE.Scene();
  hud.add(quad);
  const hudCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  let box: MonitorBox | null = null;
  let last: number | null = null;
  // How big the picture is now, 0 (quiet) to 1 (full), and what it sits in.
  let size = 0;
  let drawnAt: number | null = null;
  let fit: () => MonitorBox | null = () => null;
  const keepViewport = new THREE.Vector4();

  return {
    camera,
    get box() {
      return box;
    },
    resize(width, height, clear) {
      fit = () => monitorBox(width, height, clear, ease(size));
      box = fit();
    },
    draw(renderer, scene, now, time, fps, busy = false) {
      const want = busy ? 1 : 0;
      const step = drawnAt === null ? 0 : (now - drawnAt) / S.growS;
      drawnAt = now;
      if (size !== want) {
        size = approach(size, want, step);
        box = fit();
      }
      if (!box) return false;
      let fresh = false;
      if (pictureDue(last === null ? null : now - last, fps)) {
        last = now;
        renderer.setRenderTarget(target);
        renderer.render(scene, camera);
        renderer.setRenderTarget(null);
        fresh = true;
      }
      material.uniforms.uTime!.value = time;
      const pr = renderer.getPixelRatio();
      (material.uniforms.uSize!.value as THREE.Vector2).set(box.w * pr, box.h * pr);
      material.uniforms.uBezel!.value = S.bezelPx * pr;
      // Over the picture just drawn: no clearing, only the monitor's corner.
      renderer.getViewport(keepViewport);
      const autoClear = renderer.autoClear;
      renderer.autoClear = false;
      renderer.setViewport(box.x, box.y, box.w, box.h);
      renderer.render(hud, hudCamera);
      renderer.setViewport(keepViewport); // getViewport gives CSS pixels, as setViewport takes them
      renderer.autoClear = autoClear;
      return fresh;
    },
    reset() {
      last = null;
    },
    look(name, cellar) {
      if (name === viewing) return;
      viewing = name;
      const next = name === 'bop' ? cellar : posts[name];
      camera.position.copy(next.at);
      camera.lookAt(next.look);
      camera.fov = next.fovDeg ?? S.fovDeg;
      camera.updateProjectionMatrix();
      last = null;
    },
    dispose() {
      target.dispose();
      material.dispose();
      quad.geometry.dispose();
    },
  };
}
