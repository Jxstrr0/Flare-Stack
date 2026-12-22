// The 3D rig floor seen from the driller's seat: the sky and the prairie,
// the derrick, the rig floor, and the moving parts (top drive, drilling line,
// the pipe and the slips), lit by the sun or by the sodium floods, with the
// weather (cloud, snow), the floor crew and, if the well is lost, the
// blowout scene: the spray, the crew clearing the floor, then the fire.
//
// The static parts (derrick, floor, lease) come from the Blender-built,
// light-baked rig (src/render/bakedRig.ts, tools/blender/rig.py); a plain
// stand-in built here shows if that can't load. The moving parts stay
// code-built: they follow the tour every frame.
//
// Lengths in metres. The well centre is x 0, z 0 on the rig floor (y 0);
// the doghouse and the camera sit toward +z, the V-door and catwalk toward -z.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import gearTuning from '../data/tuning/gear.json';
import tuning from '../data/tuning/render.json';
import { t } from '../data/strings';
import { wallClock } from '../sim/clock';
import { lamps, type LampLevel } from '../sim/alarms';
import { burnsGas, gasUnits, oilMud, pitGain, type TourState } from '../sim/tour';
import { dayOfYear, goldenAt, hourAtSunDeg, skyAt, sunAzimuthDeg, sunElevationDeg, type RGB } from './look';
import { createCabShake, createFloorWork, isCatchingUp, rigPose, shownPose, type Jolt } from './pose';
import { createFloorTools, createRotary } from './rotary';
import { postHandlerSound } from '../audio/handlersounds';
import { chatterFeel, kickFeel, postFloorSound, torqueShare } from '../audio/floorsounds';
import { cellarShowing, createWellControl } from './wellcontrol';
import { groundTint, seasonAt } from './season';
import { loadBakedRig, type BakedRig } from './bakedRig';
import { loadKitRig, useKit } from './rigkit/kitRig';
import { createKitCrew } from './rigkit/kitCrew';
import { createHandler, createHandPipe, type Handler } from './rigkit/handler';
import { createPipeWork, type PipeWorker } from './rigkit/pipework';
import { kitSizes, kitStyle, rampRun, type KitStyle } from './rigkit/style';
import { hasKit } from '../sim/kit';
import { CREW, blowoutLook, crewAt, routeOn, wideAt, blowoutTimes, type BlowoutLook, type BlowoutTimes, type CrewMember } from './blowout';
import { createCrew } from './crew';
import { createBlowoutFx, createRain, createSnow, moveParticles } from './effects';
import { createRainGlass } from './rainglass';
import { NO_FLASH, frozenShare, hash01, lightningAt, weatherAt } from './weather';
import { postThunder } from '../audio/floorsounds';
import { createCabin, type CabinInput } from './cabin';
import { followTilt, tiltFor, type Gaze } from './gaze';
import { createNightFx } from './night';
import { farLight } from '../sim/eerie';
import { windOver } from './plume';
import { createMudFlow } from './mudflow';
import { createEngines, powerKw } from './engines';
import { createClosing } from './gear/closing';
import { createMudHose } from './gear/mudhose';
import { createPits } from './gear/pits';
import { createPumps } from './gear/pumps';
import { floorHides } from './gear/hidden';
import { createExhaust } from './exhaust';
import { createLease } from './lease';
import { createLoader } from './loader';
import { countryOf, createLandscape, type Landscape } from './landscape';
import { createShadows } from './shadows';
import handlerTuning from '../data/tuning/handler.json';
import { autoCamera, createShakerCam, nextCamera, type CameraName, type MonitorBox } from './shakercam';
import leaseTuning from '../data/tuning/lease.json';
import { createSea, type SeaView } from './sea';
import { createSeaLife, type SeaLife } from './sealife';
import { createSite, type SiteKind, type SiteView } from './site';
import { isArctic, isOffshore, REGIONS, RIGS, wellById, type RegionSpec, type WellSpec } from '../sim/data';
import { jobDone } from '../sim/crew';
import { heaveNowFt, seaNowFt } from '../sim/seatour';
import { limitFt } from '../sim/sea';
import { setSceneAmbient } from '../audio/floorsounds';
import { createMachineKit } from './machine';
import { createHoist } from './hoist';
import { BlockTravel } from './hoistmotion';
import { GEAR_PAINTS, replacedIn } from './gear/replaces';
import { hideBaked } from './rigkit/hide';
import { drawInView } from './rigkit/inview';
import { createRigPaint } from './paint';
import { onShownLook } from '../game/rigLook';
import { aimShot, shotHour, type Shot } from './shot';
import { createRigMove, type MoveLook, type RigMove } from './move/move';
import { moveWay, type MoveKind, type MoveWay } from './move/plan';

/** The single's sizes (render.json), used before a scene picks its rig style. */
const R0 = tuning.rig;
type RigSize = typeof R0;

/**
 * A rig style's sizes (src/data/rig/kit.json) over render.json's rig block:
 * floor, mast and racking board from the kit, the top drive and block as
 * render.json has them. The single's kit sizes match render.json's.
 */
export function rigSize(style: KitStyle): RigSize {
  const k = kitSizes(style);
  return {
    ...R0,
    floorHalf: k.floorHalf,
    floorHeight: k.floorHeight,
    mastHeight: k.mastHeight,
    mastBaseHalf: k.mastBaseHalf,
    mastTopHalf: k.mastTopHalf,
    mastPanel: k.mastPanel,
  };
}

/** Which rig style a tour's well draws as: its own under rig v2 (the default), the single with ?rig=v1. */
export function rigStyleFor(state: Pick<TourState, 'wellId'>): KitStyle {
  return useKit() ? kitStyle(wellById(state.wellId)?.rig ?? 'single') : 'single';
}
const C = tuning.colours;
const DEG = Math.PI / 180;
const FT = 0.3048;

/** An offshore well's rig floor above the sea, m (the rig's air gap). */
function airGapM(well: WellSpec): number {
  return (RIGS[well.rig]?.offshore?.airGapFt ?? 80) * FT;
}

export interface RigScene {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  /** False until the rig has loaded (the flat drawing shows until then). */
  readonly ready: boolean;
  /** Which static rig is showing: the baked one, or the plain stand-in. */
  readonly rigKind: 'loading' | 'baked' | 'stand-in';
  /** The rig style this scene was built for (its floor, mast and bake). */
  readonly style: KitStyle;
  /** When this blowout scene's end-of-tour card is due (scene seconds), once it has started. */
  readonly cardAt: number | null;
  /**
   * Moves the rig to match the tour. `dt` is real seconds since the last
   * drawn frame; with `still` (reduced motion) the view doesn't tilt.
   * `sceneT` is the blowout scene's clock (seconds since the window first
   * showed the well lost), kept by the stage so a quality change or a lost
   * graphics card doesn't start the scene over; null when not lost.
   */
  update(state: TourState, dt: number, still: boolean, sceneT: number | null, speedUp?: number): void;
  /**
   * Fits the camera to the window's shape. `clear` is the part of the window
   * not under the chips and tabs, from -1 (bottom) to 1 (top).
   */
  resize(width: number, height: number, clear: { bottom: number; top: number }, pixelRatio: number): void;
  /**
   * The inside of the doghouse for the landscape cab (milestone 9), with the
   * controls to show this frame; null for the portrait window's plain frame.
   */
  setCabin(input: CabinInput | null): void;
  /** Turns the head away from the work and leans in (src/render/gaze.ts); the inside of the doghouse only. */
  setGaze(gaze: Gaze): void;
  /** The Settings switch for the cab shake (on unless turned off); reduced motion turns it off too. */
  setShake(on: boolean): void;
  /** What the doghouse felt since the last call (a stall, a torque spike, the slips), for a buzz; then forgets it. */
  takeJolt(): Jolt | null;
  /** The view's full angles now, degrees, sitting back (for turning drags and taps into a gaze). */
  readonly fovDeg: { h: number; v: number };
  /** The Longlight Supporter crew kit (looks only): purple hard hats and the pennant on the crown. */
  setSupporter(yes: boolean): void;
  /**
   * Moves the camera off the driller's seat to a shot (src/render/shot.ts),
   * hiding the doghouse's inside, the window frame and its frost; null puts
   * it back in the seat. Cheap to call every frame.
   */
  setShot(shot: Shot | null): void;
  /**
   * Rig move day (src/render/move/): plays the move `t` seconds in, from its
   * own cameras, until it is called with null: to the `pad`'s next well, or
   * to another lease. Call it before update.
   */
  setMove(kind: MoveKind, t: number | null, pad?: boolean): void;
  /**
   * Draws the shaker camera's picture over the window just drawn
   * (src/render/shakercam.ts), when it shows: in the driller's seat, on rig
   * v2's lease, with room in the window, on the Full tier (`lite` takes
   * liteFps pictures a second: none). Returns whether the monitor is on
   * screen.
   */
  drawMonitor(renderer: THREE.WebGLRenderer, lite: boolean): boolean;
  /** Where that monitor sits in the window and what its camera shows; null while it's off. */
  readonly monitor: { box: MonitorBox; camera: CameraName } | null;
  /** Turns the camera to the next machine (a tap on the monitor), until something happens that turns it by itself. */
  nextCamera(): void;
  dispose(): void;
}

/** A box-section member from a to b (a leg, a brace), as geometry ready to merge. */
function member(a: THREE.Vector3, b: THREE.Vector3, thick: number): THREE.BufferGeometry {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  const g = new THREE.BoxGeometry(thick, len, thick);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  const m = new THREE.Matrix4().compose(new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, 1));
  g.applyMatrix4(m);
  return g;
}

/** A box placed at a point, as geometry ready to merge. */
function block(w: number, h: number, d: number, x: number, y: number, z: number): THREE.BufferGeometry {
  return new THREE.BoxGeometry(w, h, d).translate(x, y, z);
}

/** The four-leg derrick: legs, girts and cross-braces (the V-door side is open low down). */
function derrickGeometry(R: RigSize): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const half = (y: number): number => R.mastBaseHalf + (R.mastTopHalf - R.mastBaseHalf) * (y / R.mastHeight);
  const corner = (i: number, y: number): THREE.Vector3 => {
    const sx = i === 0 || i === 3 ? -1 : 1;
    const sz = i < 2 ? 1 : -1;
    return new THREE.Vector3(sx * half(y), y, sz * half(y));
  };
  for (let i = 0; i < 4; i++) parts.push(member(corner(i, 0), corner(i, R.mastHeight), 0.32));
  const levels = Math.floor(R.mastHeight / R.mastPanel);
  for (let k = 1; k <= levels; k++) {
    const y0 = (k - 1) * R.mastPanel;
    const y1 = Math.min(R.mastHeight, k * R.mastPanel);
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      // Faces: 0-1 front (toward the doghouse), 1-2 right, 2-3 back (V-door), 3-0 left.
      parts.push(member(corner(i, y1), corner(j, y1), 0.14));
      const front = i === 0;
      const vDoor = i === 2 && y1 <= 7;
      if (front || vDoor) continue;
      parts.push(member(corner(i, y0), corner(j, y1), 0.1));
      parts.push(member(corner(j, y0), corner(i, y1), 0.1));
    }
  }
  // Crown block and its frame at the top.
  parts.push(block(R.mastTopHalf * 2 + 0.6, 0.6, R.mastTopHalf * 2 + 0.6, 0, R.mastHeight + 0.3, 0));
  // The top drive's guide rail, behind the well centre.
  parts.push(block(0.18, R.mastHeight - 3, 0.18, 0, (R.mastHeight - 3) / 2 + 2, -0.75));
  return mergeGeometries(parts.map((g) => g.toNonIndexed()));
}

/** A soft round glow for the floodlights (a small texture made once, in code). */
function glowTexture(): THREE.DataTexture {
  const size = 64;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x + 0.5) / size - 0.5;
      const dy = (y + 0.5) / size - 0.5;
      const d = Math.min(1, Math.sqrt(dx * dx + dy * dy) * 2);
      const a = Math.pow(1 - d, 2.2);
      const i = (y * size + x) * 4;
      data[i] = 255;
      data[i + 1] = 255;
      data[i + 2] = 255;
      data[i + 3] = Math.round(a * 255);
    }
  }
  const tex = new THREE.DataTexture(data, size, size);
  tex.needsUpdate = true;
  return tex;
}

/** A small repeatable random number source, so the stars sit in the same place every visit. */
function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** How far a clear day sees over the plain, m, before the haze takes it. */
const CLEAR_FAR_M = 420;

const SKY_VERTEX = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    gl_Position = p.xyww; // always at the far plane
  }
`;

// The sky: ground colour below the horizon, horizon colour fading up to the
// top colour, and a warm glow round the sun when it is low. At sunrise and
// sunset (uGolden, render.json sky.golden) the horizon on the sun's side
// burns orange and the sky opposite takes a pink band (the Belt of Venus).
// The sun's disc shows while it is up. Clouds drift across, a few on a clear
// day and more as it clouds over, their undersides catching the low sun.
// `octaves` sets the clouds' detail: fewer on phones.
const skyFragment = (octaves: number): string => /* glsl */ `
  uniform vec3 uTop;
  uniform vec3 uHorizon;
  uniform vec3 uGround;
  uniform vec3 uSunDir;
  uniform vec3 uSunColour;
  uniform float uSun;
  uniform float uGolden;
  uniform vec3 uGlow;
  uniform vec3 uBelt;
  uniform float uDisc;
  uniform float uCloud;
  uniform vec3 uCloudShade;
  uniform vec3 uCloudLit;
  uniform float uTime;
  varying vec3 vDir;
  float skyHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float skyNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(skyHash(i), skyHash(i + vec2(1.0, 0.0)), u.x), mix(skyHash(i + vec2(0.0, 1.0)), skyHash(i + vec2(1.0, 1.0)), u.x), u.y);
  }
  void main() {
    float h = vDir.y;
    vec3 c = mix(uHorizon, uTop, smoothstep(0.0, 0.55, h));
    // Which side of the sky the sun is on, 1 toward it, 0 away.
    vec2 sunFlat = normalize(uSunDir.xz + vec2(1e-4));
    vec2 viewFlat = normalize(vDir.xz + vec2(1e-4));
    float side = dot(sunFlat, viewFlat) * 0.5 + 0.5;
    float low = 1.0 - smoothstep(0.0, 0.32, h);
    c = mix(c, uGlow, uGolden * low * side * side * 0.85);
    float belt = smoothstep(0.02, 0.1, h) * (1.0 - smoothstep(0.12, 0.3, h));
    c = mix(c, uBelt, uGolden * 0.55 * belt * (1.0 - side) * (1.0 - side));
    float toSun = max(dot(vDir, uSunDir), 0.0);
    float glow = pow(toSun, 24.0) * uSun * 0.5 + pow(toSun, 6.0) * uGolden * 0.35;
    c += uSunColour * glow * smoothstep(-0.05, 0.02, h);
    // The clouds: a layer overhead, seen flatter toward the horizon.
    if (uCloud > 0.0 && h > 0.0) {
      vec2 uv = vDir.xz / (h + 0.12) * vec2(2.0, 3.2) + vec2(uTime, uTime * 0.4);
      float n = 0.0;
      float amp = 0.5;
      for (int i = 0; i < ${octaves}; i++) {
        n += amp * skyNoise(uv);
        uv = uv * 2.1 + vec2(1.7, 9.2);
        amp *= 0.5;
      }
      n /= 1.0 - pow(0.5, float(${octaves}));
      float cover = smoothstep(1.0 - uCloud, 1.0 - uCloud + 0.2, n) * smoothstep(0.0, 0.1, h);
      // Thick cloud is darker underneath; the side toward a low sun is lit up.
      vec3 cloud = mix(uCloudShade, uCloudLit, clamp(side * (0.5 + 0.5 * uGolden) + (1.0 - uGolden) * 0.5, 0.0, 1.0));
      cloud *= 1.0 - 0.35 * smoothstep(0.5, 1.0, n);
      c = mix(c, cloud, cover * 0.92);
    }
    c = mix(c, uGround, smoothstep(0.0, -0.04, h));
    // The sun's disc, behind the clouds' gaps only where they are thin.
    float disc = smoothstep(uDisc - 0.00003, uDisc, dot(vDir, uSunDir)) * smoothstep(-0.01, 0.01, h);
    c += uSunColour * disc * uSun * 2.0;
    gl_FragColor = vec4(c, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/**
 * Builds the scene. `small` picks the 1k lightmaps (phones) over the 2k ones.
 */
/**
 * Builds the rig scene for one rig style (src/render/rigkit/style.ts): its
 * floor, mast and bake. A well on another style needs a new scene
 * (src/render/stage.ts rebuilds it); without rig v2 every rig is the single.
 */
export function createRigScene(renderer: THREE.WebGLRenderer, small: boolean, style: KitStyle = 'single'): RigScene {
  const R = rigSize(style);
  const scene = new THREE.Scene();
  const owned: { dispose(): void }[] = [];
  const own = <T extends { dispose(): void }>(x: T): T => {
    owned.push(x);
    return x;
  };
  const colour = (hexText: string): THREE.Color => new THREE.Color(hexText);
  const lambert = (hexText: string): THREE.MeshLambertMaterial => own(new THREE.MeshLambertMaterial({ color: colour(hexText) }));

  // --- Camera: the driller's seat --------------------------------------------
  // The doghouse sits the same walk from the floor's edge on every rig, so a
  // bigger floor moves the seat back.
  const cam = { ...tuning.camera, z: tuning.camera.z + (R.floorHalf - R0.floorHalf) };
  const camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.1, 900);
  camera.position.set(cam.x, cam.y, cam.z);
  // Horizontal distance from the seat to the well centre, and the view's tilt (radians, up).
  const reach = Math.hypot(cam.x - cam.lookX, cam.z);
  const yaw = Math.atan2(cam.x - cam.lookX, cam.z);
  let pitch = 0;
  let pitchKnown = false;
  let clearBand = { bottom: -1, top: 1 };
  /** A point `f` of the way up the clear band, as -1 (bottom) to 1 (top) of the view. */
  const inBand = (f: number): number => clearBand.bottom + (clearBand.top - clearBand.bottom) * f;
  // The view's height in degrees sitting back; leaning in (the gaze's zoom, the lean at the table) narrows camera.fov.
  let baseFov = camera.fov;
  /** How far the driller leans in to watch the crew at the table, 1 sitting back. */
  let lean = 1;
  const leanedFov = (zoom: number): number => (2 * Math.atan(Math.tan((baseFov / 2) * DEG) / zoom)) / DEG;
  /** Tilt that puts a point `height` m above the floor at `at` (-1 bottom to 1 top) of the view. */
  const pitchFor = (height: number, at: number): number => tiltFor(height, at, cam.y, reach, leanedFov(lean));
  // Where the driller has turned to look, in the doghouse (degrees, and the zoom).
  let gazeYaw = 0;
  let gazePitch = 0;
  let gazeZoom = 1;
  // The cab shake's nudge this frame (pose.ts createCabShake), degrees.
  let shakePitch = 0;
  let shakeYaw = 0;
  /** The landscape cab: seated inside the whole doghouse (else the portrait window's plain frame, with the console under it). */
  let whole = false;
  /** Seated at the console, whatever the window's shape: the head can turn. */
  let seatedIn = false;
  const atWork = new THREE.Quaternion();
  const tilt = new THREE.Euler(0, 0, 0, 'YXZ');
  function aim(): void {
    camera.rotation.set(pitch + (gazePitch + shakePitch) * DEG, yaw + (gazeYaw + shakeYaw) * DEG, 0, 'YXZ');
    // The window's frame stays where it is as the head turns away from it.
    if (gazePitch === 0 && gazeYaw === 0) frame.quaternion.identity();
    else frame.quaternion.copy(camera.quaternion).invert().multiply(atWork.setFromEuler(tilt.set(pitch + shakePitch * DEG, yaw + shakeYaw * DEG, 0)));
  }
  /** The camera's height of view for the gaze's zoom and the lean; the window frame stays on the view's edges. */
  function fitZoom(): void {
    const fov = leanedFov(gazeZoom * lean);
    frame.scale.set(1 / lean, 1 / lean, 1);
    if (Math.abs(fov - camera.fov) > 1e-6) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
  }
  /** A camera somewhere around the rig instead of the seat (the start screen, photo mode); null in the seat. */
  let shot: Shot | null = null;
  /** The blowout's outside view while it plays (blowout.ts wideAt); a shot wins over it. */
  let wide: Shot | null = null;
  /** Rig move day, while it plays: which version, how far in, and what this frame of it shows. */
  let moveOn: { kind: MoveKind; pad: boolean; t: number; look: MoveLook | null } | null = null;
  let mover: { move: RigMove; region: string | null; way: MoveWay } | null = null;
  /** The shot or the rig move the scene is set for. */
  const staged = (): Shot | null => shot ?? moveOn?.look?.shot ?? null;
  /** The camera away from the seat, whoever has moved it there. */
  const away = (): Shot | null => staged() ?? wide;
  /** The view from the edge of the lease, `t` seconds after the cut. */
  function wideShot(t: number): Shot {
    const V = tuning.blowout.wide;
    const back = Math.sqrt(R.mastHeight / R0.mastHeight);
    const u = Math.min(1, Math.max(0, t / V.overS));
    const f = 1 - (1 - u) * (1 - u);
    const at = (k: number): number => V.from[k]! + (V.to[k]! - V.from[k]!) * f;
    return {
      position: { x: at(0) * back, y: at(1) - R.floorHeight, z: at(2) * back },
      target: { x: 0, y: R.mastHeight * (camera.aspect < 1 ? V.tallLookShare : V.lookShare), z: 0 },
      fovDeg: camera.aspect < 1 ? V.tallFovDeg : V.fovDeg,
    };
  }

  // --- Sky, stars, prairie ----------------------------------------------------
  const skyUniforms = {
    uTop: { value: new THREE.Color() },
    uHorizon: { value: new THREE.Color() },
    uGround: { value: new THREE.Color() },
    uSunDir: { value: new THREE.Vector3(0, 1, 0) },
    uSunColour: { value: new THREE.Color() },
    uSun: { value: 0 },
    uGolden: { value: 0 },
    uGlow: { value: new THREE.Color(tuning.sky.golden.glow) },
    uBelt: { value: new THREE.Color(tuning.sky.golden.belt) },
    // cos of half the disc's width: a view this close to the sun is on its disc.
    uDisc: { value: Math.cos((tuning.sky.golden.discDeg / 2) * DEG) },
    uCloud: { value: 0 },
    uCloudShade: { value: new THREE.Color() },
    uCloudLit: { value: new THREE.Color() },
    uTime: { value: 0 },
  };
  const sky = new THREE.Mesh(
    own(new THREE.SphereGeometry(500, 32, 16)),
    own(new THREE.ShaderMaterial({ uniforms: skyUniforms, vertexShader: SKY_VERTEX, fragmentShader: skyFragment(small ? 3 : 5), side: THREE.BackSide, depthWrite: false })),
  );
  sky.renderOrder = -2;
  sky.frustumCulled = false;
  scene.add(sky);

  const rand = seeded(20261217);
  const starPositions: number[] = [];
  for (let i = 0; i < 700; i++) {
    // Even over the upper sky, a little above the horizon.
    const y = 0.06 + rand() * 0.94;
    const a = rand() * Math.PI * 2;
    const rr = Math.sqrt(1 - y * y);
    starPositions.push(Math.cos(a) * rr * 450, y * 450, Math.sin(a) * rr * 450);
  }
  const starGeometry = own(new THREE.BufferGeometry());
  starGeometry.setAttribute('position', new THREE.Float32BufferAttribute(starPositions, 3));
  const starMaterial = own(new THREE.PointsMaterial({ color: 0xdfe8ff, size: 1.6, sizeAttenuation: false, transparent: true, depthWrite: false, fog: false }));
  const stars = new THREE.Points(starGeometry, starMaterial);
  stars.renderOrder = -1;
  scene.add(stars);

  const groundMaterial = lambert('#10161e');
  const ground = new THREE.Mesh(own(new THREE.PlaneGeometry(1600, 1600)), groundMaterial);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -R.floorHeight - 0.3; // just under the lease pad
  scene.add(ground);
  scene.fog = new THREE.Fog(0x141d2a, 60, CLEAR_FAR_M);

  // --- Lights -----------------------------------------------------------------
  const hemi = new THREE.HemisphereLight(0xffffff, 0x202020, 0.5);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffffff, 0);
  scene.add(sun, sun.target);
  const floods: THREE.PointLight[] = [];
  const glow = own(glowTexture());
  const glowMaterial = own(
    new THREE.SpriteMaterial({ map: glow, color: colour(tuning.floods.colour), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false }),
  );
  const lampMaterial = own(new THREE.MeshBasicMaterial({ color: colour(C.flood), fog: false }));
  const lampGeometry = own(new THREE.BoxGeometry(0.5, 0.35, 0.3));
  const lampGroup = new THREE.Group();
  const lampBoxes: THREE.Mesh[] = [];
  // The floods hang where this rig style's lamps are baked (kit.json; the single's match render.json).
  for (const p of kitSizes(style).floods) {
    const light = new THREE.PointLight(colour(tuning.floods.colour), tuning.floods.intensity, tuning.floods.range, 2);
    light.position.set(p.x, p.y, p.z);
    floods.push(light);
    scene.add(light);
    const lamp = new THREE.Mesh(lampGeometry, lampMaterial);
    lamp.position.set(p.x, p.y, p.z);
    lampBoxes.push(lamp);
    const halo = new THREE.Sprite(glowMaterial);
    halo.position.set(p.x, p.y, p.z);
    halo.scale.setScalar(5);
    lampGroup.add(halo);
  }
  scene.add(lampGroup);

  // --- Where the rig stands (milestone 11) -------------------------------------
  // The prairie by default; offshore the sea and the hull, in the Arctic the
  // windwalls, and the sky at the region's latitude. Set from the tour's well
  // on the first frame and whenever the well changes.
  let siteFor = '';
  let siteKind: SiteKind = 'land';
  let siteWell: WellSpec | null = null;
  let siteRegion: RegionSpec | null = null;
  let site: SiteView | null = null;
  let sea: SeaView | null = null;
  // Spray, the supply boat, the crew change helicopter and gulls, offshore (sealife.ts).
  let seaLife: SeaLife | null = null;
  // The region's own country round the lease, on land (landscape.ts), and how far a clear day sees there.
  let landscape: Landscape | null = null;
  let landscapeFor: string | null = null;
  let clearFarM = CLEAR_FAR_M;
  /** The sky's hour this frame (light() sets it), for the boat's and helicopter's day. */
  let skyHour = 12;
  let latitudeDeg = tuning.sun.latitudeDeg;
  const seaColour = colour(tuning.sea.colour);
  function placeSite(state: TourState): void {
    if (state.wellId === siteFor) return;
    siteFor = state.wellId;
    const well = wellById(state.wellId) ?? null;
    const region = well ? (REGIONS[well.region] ?? null) : null;
    siteWell = well;
    siteRegion = region;
    latitudeDeg = region?.latitudeDeg ?? tuning.sun.latitudeDeg;
    siteKind = !well ? 'land' : isOffshore(well.rig) ? (well.rig === 'semi' ? 'semi' : 'jackup') : isArctic(well.rig) ? 'arctic' : 'land';
    const offshore = siteKind === 'jackup' || siteKind === 'semi';
    for (const old of [site, sea, seaLife]) {
      if (!old) continue;
      scene.remove(old.group);
      old.dispose();
    }
    // The sea sits the rig's air gap below the rig floor.
    const seaM = offshore && well ? -airGapM(well) : 0;
    site = siteKind === 'land' ? null : createSite(siteKind, seaM, R);
    sea = offshore ? createSea(seaM, small) : null;
    seaLife = offshore ? createSeaLife(siteKind as 'jackup' | 'semi', -R.floorHeight, seaM) : null;
    if (site) scene.add(site.group);
    if (sea) scene.add(sea.group);
    if (seaLife) {
      scene.add(seaLife.group);
      scaleParticles();
    }
    ground.visible = !offshore;
    const country = offshore ? null : countryOf(well?.region ?? null);
    const next = country ? (well?.region ?? null) : null;
    if (next !== landscapeFor) {
      landscapeFor = next;
      landscape?.dispose();
      landscape = country ? createLandscape(country, -R.floorHeight - 0.3, small) : null;
      clearFarM = country?.clearFarM ?? CLEAR_FAR_M;
      if (landscape) {
        scene.add(landscape.group);
        scaleParticles();
      }
    }
    // The plain carries on past the country's edge, a little lower.
    ground.position.y = -R.floorHeight - (country?.dropM ?? 0.3);
    baked?.setSite?.(offshore);
    // Offshore crews come and go by helicopter: no trucks.
    lease.setTrucks(!offshore);
    syncStack();
  }

  // --- Static rig ----------------------------------------------------------------
  // The Blender-built rig with its baked light (src/render/bakedRig.ts). If it
  // can't load (offline before it was ever cached, a broken pack), a plain
  // stand-in built here takes its place, so the window still shows a rig.
  let baked: BakedRig | null = null;
  let ready = false;
  let rigKind: 'loading' | 'baked' | 'stand-in' = 'loading';
  let disposed = false;
  function buildStandIn(): void {
    const standIn = new THREE.Group();
    const derrick = new THREE.Mesh(own(derrickGeometry(R)), lambert(C.derrick));
    standIn.add(derrick);

    const floorParts: THREE.BufferGeometry[] = [
      // The rig floor, with a gap at the V-door where the catwalk comes up.
      block(R.floorHalf * 2, 0.3, R.floorHalf * 2, 0, -0.15, 0),
      // Substructure boxes under the floor.
      block(1.2, R.floorHeight, R.floorHalf * 2, -R.floorHalf + 0.6, -R.floorHeight / 2, 0),
      block(1.2, R.floorHeight, R.floorHalf * 2, R.floorHalf - 0.6, -R.floorHeight / 2, 0),
      // Handrails along the open sides.
      block(0.06, 1.1, R.floorHalf * 2, R.floorHalf - 0.05, 0.55, 0),
      block(R.floorHalf * 2, 0.06, 0.06, 0, 1.1, -R.floorHalf + 0.05),
    ];
    // The catwalk ramp from the V-door down to the pipe racks.
    const ramp = new THREE.BoxGeometry(1.4, 0.2, 13);
    ramp.rotateX(Math.atan2(R.floorHeight, 12));
    ramp.translate(0, -R.floorHeight / 2, -R.floorHalf - 6);
    floorParts.push(ramp, block(1.6, 0.8, 12, 0, -R.floorHeight + 0.4, -R.floorHalf - 18));
    const floor = new THREE.Mesh(own(mergeGeometries(floorParts.map((g) => g.toNonIndexed()))), lambert(C.floor));
    standIn.add(floor);

    // Pipe on the racks past the catwalk: one instanced cylinder.
    const rackPipe = own(new THREE.CylinderGeometry(0.06, 0.06, 9.4, 8));
    rackPipe.rotateX(Math.PI / 2);
    const racks = new THREE.InstancedMesh(rackPipe, lambert(C.pipe), 30);
    const m = new THREE.Matrix4();
    for (let i = 0; i < 30; i++) {
      const row = Math.floor(i / 10);
      const col = i % 10;
      m.makeTranslation(-3.2 + col * 0.15 + (col >= 5 ? 5.0 : 0), -R.floorHeight + 0.95 + row * 0.12, -R.floorHalf - 18);
      racks.setMatrixAt(i, m);
    }
    standIn.add(racks);
    scene.add(standIn);
    lampGroup.add(...lampBoxes);
  }
  (useKit() ? loadKitRig : loadBakedRig)(renderer, small, style).then(
    (rig) => {
      // The window may have closed (graphics lost, Flat chosen) while it loaded.
      if (disposed) return rig.dispose();
      baked = rig;
      // The moving mud gear (src/render/gear/) stands where the bake's did.
      if (useKit()) hideBaked(rig.group, GEAR_PAINTS, replacedIn(style));
      // Only what's in the window is drawn, cut to suit the view from the driller's seat.
      const seat = new THREE.PerspectiveCamera(baseFov, camera.aspect, camera.near, camera.far);
      seat.position.set(cam.x, cam.y, cam.z);
      seat.rotation.set(pitch, yaw, 0, 'YXZ');
      drawInView(rig.group, seat);
      rig.setWear?.(wear);
      scene.add(rig.group);
      rig.setSite?.(siteKind === 'jackup' || siteKind === 'semi');
      night.showStack(rig.group.name !== 'kit-rig');
      painter.adopt(rig.group);
      rigKind = 'baked';
      ready = true;
      syncStack();
    },
    (err: unknown) => {
      if (disposed) return;
      console.warn('Flare Stack: the baked rig did not load; showing the stand-in.', err);
      buildStandIn();
      night.showStack(true);
      painter.adopt(scene);
      rigKind = 'stand-in';
      ready = true;
    },
  );

  // --- The doghouse window frame, in front of the camera ----------------------
  const frame = new THREE.Group();
  const frameMaterial = own(new THREE.MeshBasicMaterial({ color: colour(C.frame), fog: false }));
  const frameBar = (w: number, h: number, x: number, y: number): void => {
    const bar = new THREE.Mesh(own(new THREE.PlaneGeometry(w, h)), frameMaterial);
    bar.position.set(x, y, -0.5);
    frame.add(bar);
  };
  // Sill along the bottom, a mullion left of centre, a header along the top.
  frameBar(4, 0.03, 0, -0.27);
  frameBar(0.009, 2, -0.17, 0);
  frameBar(4, 0.016, 0, 0.3);
  camera.add(frame);
  scene.add(camera);

  // --- The inside of the doghouse (landscape cab only) ---------------------------
  // It sits at the seat and turns with it, but doesn't tilt with the view:
  // look up after the block and the derrick shows through the roof window.
  const cabin = createCabin({
    brake: t('brake.label'),
    set: t('brake.setMark'),
    off: t('brake.offMark'),
    auto: t('console.auto'),
    rotary: t('fader.rotary'),
    pumps: t('fader.pumps'),
    mud: t('fader.mud'),
    choke: t('fader.choke'),
    stop: t('console.stop'),
  });
  cabin.group.position.set(cam.x, cam.y, cam.z);
  cabin.group.rotation.set(0, yaw, 0);
  cabin.group.visible = false;
  scene.add(cabin.group);
  own(cabin);
  /** How bright the sky is for the cab's steel, 0 night to 1 day (set in light()). */
  let skyLight = 1;

  // What every machine the game builds is made of (machine.ts): one worn-paint material.
  const machines = own(createMachineKit(small, R.floorHalf));
  // The same for the ones out on the lease, which take the floods' light another way (lease.json yard).
  const yard = own(createMachineKit(small));
  const noFloods = new THREE.Color(0);

  // --- Moving parts: top drive, block, drilling line, drawworks, pipe ----
  // One mesh and one draw call (hoist.ts), with the drawworks and the lines.
  /** Half the derrick's width at a height: it narrows from mastBaseHalf at the floor to mastTopHalf at the crown. */
  const mastHalf = (y: number): number => R.mastBaseHalf - ((R.mastBaseHalf - R.mastTopHalf) * y) / R.mastHeight;
  // The longest stand of the rigs drawn in this style sets how far the block travels.
  const standFt = Math.max(...Object.entries(RIGS).map(([id, r]) => (kitStyle(id) === style ? r.standFt : 0))) || RIGS.single!.standFt;
  const topM = R.stickUp + standFt * FT;
  const hoist = createHoist(machines, { mastHeight: R.mastHeight, halfAt: mastHalf, topM }, small);
  scene.add(hoist.group);

  // Rotary table, master bushing and slips (rotary.ts).
  const rotary = own(createRotary(machines));
  scene.add(rotary.group);
  // Tongs and iron roughneck (rotary.ts), worked by the floor crew (pose.ts).
  const tools = own(createFloorTools(R.mastHeight * 0.35, machines));
  scene.add(tools.group);
  const floorWork = createFloorWork();
  // Gas cut mud at the table and the BOP closing in the cellar (wellcontrol.ts).
  const wellControl = own(createWellControl(machines, R.floorHeight));
  scene.add(wellControl.group);
  /** The cellar's game-built parts sit on rig v2's baked stack, on land (offshore the stack is out of sight). */
  function syncStack(): void {
    const land = siteKind === 'land' || siteKind === 'arctic';
    wellControl.setStack(useKit() && rigKind === 'baked' ? (kitSizes(style) as { bopRams?: number }).bopRams ?? 2 : null, land);
  }

  // --- Crew, weather and the blowout ----------------------------------------------
  const crew = useKit() ? createKitCrew(style) : createCrew();
  scene.add(crew.group);
  // All the pipe on rig v2, and the machines or the crew that move it
  // (src/render/rigkit/handler.ts and pipework.ts): made on the first frame,
  // and again if the rig buys the pipe handler.
  let handler: Handler | null = null;
  let pipeWork: PipeWorker | null = null;
  let handlerFitted: boolean | null = null;
  const snow = createSnow(small);
  scene.add(snow.points);
  // Rain and sleet falling, and on the doghouse glass with its wiper (rainglass.ts).
  const rain = createRain(small);
  scene.add(rain.points);
  const rainGlass = createRainGlass(small);
  frame.add(rainGlass.view);
  cabin.shell.add(rainGlass.cab);
  const fx = createBlowoutFx(small);
  scene.add(fx.group);
  owned.push(crew, snow, rain, rainGlass, fx);
  // Night shift lighting (src/render/night.ts): the sodium floods warming up,
  // their beams, the flare and frost on the glass.
  const night = createNightFx({ floorHeight: R.floorHeight, flare: kitSizes(style).flare });
  scene.add(night.group);
  frame.add(night.frostView);
  cabin.shell.add(night.frostCab);
  owned.push(night);
  // Mud returns over the shale shaker (src/render/mudflow.ts), on rig v2's mud tank.
  const mudFlow = createMudFlow(machines, R.floorHeight, R.floorHalf, small);
  scene.add(mudFlow.group);
  owned.push(mudFlow);
  // The gen sets carrying what the rig draws (src/render/engines.ts), on rig v2's baked houses.
  const genSets = (kitSizes(style) as { genSets?: number }).genSets ?? 2;
  const engines = createEngines(yard, R.floorHeight, genSets, small);
  engines.group.visible = false;
  scene.add(engines.group);
  owned.push(engines);
  // The mud pumps stroke at the driller's rate.
  const mudPumps = createPumps(machines, style);
  scene.add(mudPumps.mesh);
  // The pits: their level is the first sign of a kick.
  const pits = own(createPits(machines, R.floorHeight));
  scene.add(pits.group);
  // The closing unit and the choke manifold beside the rig.
  const closing = createClosing(machines);
  closing.mesh.position.y = -R.floorHeight;
  scene.add(closing.mesh);
  /** The mud gear is in the scene: rig v2's bake has loaded, with its stand-ins hidden. */
  let gearUp = false;
  // Each machine and the box it moves in, measured once the bake is in.
  const gear = [mudFlow.group, mudPumps.mesh, pits.group, closing.mesh].map((what) => ({ what, box: new THREE.Box3() }));
  const inPicture = new THREE.Frustum();
  const toPicture = new THREE.Matrix4();
  const stackBox = new THREE.Box3(new THREE.Vector3(-2.5, -R.floorHeight, -1), new THREE.Vector3(2.5, -0.5, 1));
  /**
   * What gets drawn. From the seat (null) the floor hides all of it, but for
   * a sliver of the pits on a rig with a low floor (Lite saves the
   * triangles). For a shot from outside or the shaker camera (`from`), only
   * what is out of its picture or behind the rig floor is left out.
   */
  function showGear(from: THREE.PerspectiveCamera | null): void {
    if (from) {
      from.updateMatrixWorld();
      inPicture.setFromProjectionMatrix(toPicture.multiplyMatrices(from.projectionMatrix, from.matrixWorldInverse));
    }
    const seen = (box: THREE.Box3): boolean => from !== null && inPicture.intersectsBox(box) && !floorHides(from.position, box, R.floorHalf);
    for (const { what, box } of gear) {
      if (gearUp && box.isEmpty()) box.setFromObject(what).expandByScalar(0.3);
      what.visible = gearUp && (from ? seen(box) : what === pits.group && !small && R.floorHeight < gearTuning.pits.seenBelowFloorM);
    }
    wellControl.showStack(seen(stackBox));
  }
  showGear(null);
  /** The driller's choke, 0 shut to 1 open (the cab's knob). */
  let chokeOpen = 0;
  // The mud hose up the mast to the top drive (its gooseneck is part of rig v2's bake).
  const hoseOnDrive = tuning.rig.mudHoseAt as [number, number, number];
  const hoseEnd = new THREE.Vector3();
  let hoseWind = 0;
  const mudHose = createMudHose(machines, style, hoseEnd.set(hoseOnDrive[0], R.stickUp + hoseOnDrive[1], hoseOnDrive[2]));
  scene.add(mudHose.mesh);
  // The loader shuttling mud sacks across the lease (src/render/loader.ts), rig v2's land rigs only.
  const loader = createLoader(yard, R.floorHeight, small);
  loader.group.visible = false;
  scene.add(loader.group);
  owned.push(loader);
  // Diesel exhaust, cold-day steam and hot-day shimmer (src/render/exhaust.ts).
  const exhaust = createExhaust(R.floorHeight, genSets, useKit());
  scene.add(exhaust.group);
  owned.push(exhaust);
  // Lease lights at dusk and the crews' trucks at crew change (src/render/lease.ts), rig v2's lease only.
  const lease = createLease(R.floorHeight, kitSizes(style).padHalf, small);
  lease.group.visible = false;
  scene.add(lease.group);
  owned.push(lease);
  // Soft shadows under the crew, the machines and the trucks (src/render/shadows.ts).
  const shadows = createShadows(R.floorHalf);
  scene.add(shadows.mesh);
  owned.push(shadows);
  /** How much sun gets through for them, 0 to 1 (set in light()). */
  let sunThrough = 0;
  // The shaker camera (src/render/shakercam.ts): the shakers behind the
  // driller, as a small live picture in the corner of the window.
  const shakerCam = createShakerCam(R.floorHeight);
  /** Something is up at the shakers (or the BOP is closing): the picture grows. */
  let shakersBusy = false;
  /** Where the camera turns by itself, and where the player has turned it (null: nowhere). */
  let cameraAuto: CameraName = 'shakers';
  let cameraPicked: CameraName | null = null;
  let monitorOn = false;
  owned.push(shakerCam);
  /** The window's height in device pixels (the lease's glows are sized by it). */
  let pixelHeight = 600;
  // The rig's paint and its name banner (src/render/paint.ts), following the
  // look of the rig being drilled (src/game/rigLook.ts).
  const painter = createRigPaint();
  // The name banner hangs on the front rail (paint.json, the single's floor):
  // on a bigger floor the rail is further out.
  painter.board.position.z += R.floorHalf - R0.floorHalf;
  scene.add(painter.board);
  for (const kit of [machines, yard]) {
    painter.adoptColour(kit.colours.yellow, 'mast');
    painter.adoptColour(kit.colours.blue, 'machinery');
  }
  painter.adopt(scene);
  // The rig's wear (render.json wear): grime and rust from the wells since
  // it was bought or last had kit fitted, on rig v2's bake.
  let wear = 0;
  const stopLook = onShownLook((look, uid) => {
    painter.setLook(look, uid);
    wear = (look?.wells ?? 0) / tuning.wear.fullAfterWells;
    baked?.setWear?.(wear);
    machines.setWear(wear);
    yard.setWear(wear);
  });
  owned.push(painter, { dispose: () => void stopLook() });

  // --- The Supporter pennant on the derrick (render.json supporter) ----------
  // A short staff clamped to the front left leg, in the driller's view, with
  // a Longlight purple pennant and an ivory stripe streaming out to the left:
  // one vertex-coloured mesh, hidden unless the player is a Supporter.
  const S = tuning.supporter;
  const pennant = new THREE.Group();
  const legHalf = mastHalf(S.heightM);
  pennant.position.set(-legHalf - 0.08, S.heightM, legHalf);
  pennant.rotation.y = Math.PI; // the flag is drawn along +x; this sends it out to the left
  // The flag: a triangle from the staff out to the tip, and a thin ivory
  // stripe along its middle; drawn from both sides.
  const flagShape = (h: number, len: number, hex: string, z: number): THREE.BufferGeometry => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, h / 2, z, 0, -h / 2, z, len, 0, z], 3));
    const c = colour(hex);
    g.setAttribute('color', new THREE.Float32BufferAttribute([c.r, c.g, c.b, c.r, c.g, c.b, c.r, c.g, c.b], 3));
    g.computeVertexNormals();
    return g;
  };
  // The staff, painted the same way so staff and flag are one draw call.
  const staffGeometry = new THREE.BoxGeometry(0.06, S.staffM, 0.06).translate(0, S.staffM / 2, 0).toNonIndexed();
  staffGeometry.deleteAttribute('uv'); // the flag has none, and merged parts must match
  const staffColour = colour(S.staff);
  staffGeometry.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: staffGeometry.getAttribute('position').count }, () => [staffColour.r, staffColour.g, staffColour.b]).flat(), 3));
  // The stripe sits a hair off each face, so it shows from both sides.
  const flagStripe = (z: number): THREE.BufferGeometry => flagShape(S.flagHighM * 0.22, S.flagM * 0.8, S.stripe, z);
  const flagGeometry = own(mergeGeometries([flagShape(S.flagHighM, S.flagM, S.flag, 0), flagStripe(0.01), flagStripe(-0.01)]));
  flagGeometry.translate(0, S.staffM - S.flagHighM / 2, 0);
  // The flag turns about the staff, so it and the staff are separate pieces
  // of one mesh: the staff's vertices sit on the turning axis and barely move.
  const pennantGeometry = own(mergeGeometries([staffGeometry, flagGeometry]));
  staffGeometry.dispose();
  // Lit like the snow: by the sky, and the floods at night (set each frame),
  // since the floods' lamps don't reach this high on the leg.
  const flagMaterial = own(new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }));
  const flag = new THREE.Mesh(pennantGeometry, flagMaterial);
  pennant.add(flag);
  pennant.visible = false;
  scene.add(pennant);
  // ?weather=clear, cloud or snow forces the weather, for testing.
  const weatherPin = typeof location === 'undefined' ? null : new URLSearchParams(location.search).get('weather');
  // ?at=21.5 (or 21:30) pins the sky to that hour of the tour's day, for
  // previewing dusk and night; looks only, the tour's clock runs on.
  const atText = typeof location === 'undefined' ? null : new URLSearchParams(location.search).get('at');
  const [atH, atM] = (atText ?? '').split(':').map(Number);
  const atPin = atText && Number.isFinite(atH) ? (atH! + (Number.isFinite(atM) ? atM! / 60 : 0)) % 24 : null;
  const W = tuning.weather;
  const overcast = colour(W.overcast);
  const cloudDay = colour(tuning.sky.golden.cloudDay);
  const cloudLit = colour(tuning.sky.golden.cloudLit);
  const snowColour = colour(W.snowColour);
  const landSky = new THREE.Color();
  const landSun = new THREE.Color();
  const landSnow = new THREE.Color();
  const landFire = new THREE.Color();
  const dropColour = colour(W.drops.colour);
  const fogColour = colour(W.wet.fogColour);
  const murkGrey = new THREE.Color();
  const flashColour = colour(tuning.sky.lightning.colour);
  const fireColour = colour(tuning.blowout.fireColour);
  const floodWhiteLight = new THREE.Color(0.95, 1, 0.55);
  const floodLight = colour(tuning.floods.colour).multiplyScalar(0.45);
  // The baked night map already carries the floods' orange: tint it only by
  // how far a warming lamp's colour is from that (white once fully warm).
  const floodBase = colour(tuning.floods.colour);
  const floodWhite = new THREE.Color(1 / floodBase.r, 1 / floodBase.g, 1 / floodBase.b);
  // The way the wind blows across the pad (lease.json wind: 0 deg = +x, 90 = +z), for snow drifts.
  const windDir = new THREE.Vector2(Math.cos(leaseTuning.wind.dirDeg * DEG), Math.sin(leaseTuning.wind.dirDeg * DEG));

  // --- Each frame ---------------------------------------------------------------
  let realClock = 0;
  // The top drive as drawn: it follows the sim's at a believable speed, with weight (hoistmotion.ts).
  let travel: BlockTravel | null = null;
  const sunDir = new THREE.Vector3();
  const bakedDay = new THREE.Color();
  const machineSun = new THREE.Color();
  const leaseFloods = new THREE.Color();
  const mudNow = new THREE.Color();
  const nightTint = new THREE.Color();
  const lit = new THREE.Color();
  const floodNow = new THREE.Color();
  const forward = new THREE.Vector3();
  const setColour = (c: THREE.Color, rgb: RGB): THREE.Color => c.setRGB(rgb[0], rgb[1], rgb[2], THREE.SRGBColorSpace);
  const mixRGB = (a: RGB, b: THREE.Color, t: number): RGB => {
    const c = new THREE.Color().setRGB(a[0], a[1], a[2], THREE.SRGBColorSpace).lerp(b, t);
    const out = c.getRGB({ r: 0, g: 0, b: 0 }, THREE.SRGBColorSpace);
    return [out.r, out.g, out.b];
  };
  const luma = (c: RGB): number => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];

  // The blowout: the crew's escape from where they stood when the window
  // first saw the well lost, and the scene's times from that.
  let lost: { crew: CrewMember[]; times: BlowoutTimes; burns: boolean } | null = null;
  let fire = 0;
  /** The blowout as this frame draws it, for the light and the sound; null with no lost well. */
  let blowNow: BlowoutLook | null = null;
  /** The clock flames flicker by; it stands still with reduced motion. */
  let flickerClock = 0;
  /** Reduced motion this frame: no lightning flashes, the glass holds still. */
  let stillNow = false;
  /** The last storm slot that flashed (lightningAt), so its thunder is sent once. */
  let thunderSlot = -1;

  function light(state: TourState, dt: number): void {
    const clock = wallClock(state);
    const n = dayOfYear(clock.month, clock.day);
    // A shot's hour (the start screen's dusk, photo mode) wins over ?at=;
    // photo mode's Sunrise and Sunset find the hour from the tour's date and latitude.
    const view = staged();
    const golden = view?.golden;
    const pinnedHour = golden ? hourAtSunDeg(n, tuning.sky.golden.photoSunDeg, golden === 'sunset', latitudeDeg) : (shotHour(view) ?? atPin);
    const hour = pinnedHour ?? clock.hour + clock.minute / 60;
    skyHour = hour;
    // At the region's latitude: Grey Banks' short winter days, Frostbank's polar night.
    const elev = sunElevationDeg(n, hour, latitudeDeg);
    const look = skyAt(elev);
    // With the derrick lying down or on the road its floods are off, till it stands again.
    if (moveOn?.look && !moveOn.look.floods) look.floods = false;
    skyLight = Math.min(1, look.hemi / tuning.cabin.dayHemi);
    // (A rig move's shots are hours apart; the weather holds so that the snow doesn't come and go between them.)
    const drawn = weatherAt(state.seed, clock.month, clock.day, moveOn ? clock.hour : hour, weatherPin);
    // The ground's season (season.ts): breakup mud, summer grass, autumn gold; Ossara's sand.
    const season = seasonAt(clock.month, clock.day, siteWell?.region ?? null);
    // Frostbank is drilled only in winter: the pad is always under snow. Ossara's desert never sees it.
    const offshoreSite = siteKind === 'jackup' || siteKind === 'semi';
    const base = siteKind === 'arctic' ? { ...drawn, cover: 1 } : season.desert ? { ...drawn, snowfall: 0, cover: 0, rain: 0, storm: 0, fog: 0, blow: 0 } : drawn;
    // Rain turns to sleet as the air on the floor nears freezing, and to snow below that.
    const airF = state.live.airTempF;
    // (?weather=rain, storm or sleet pins the look whatever the air.)
    const pinnedWet = weatherPin === 'rain' || weatherPin === 'storm' || weatherPin === 'sleet';
    const frozen = weatherPin === 'sleet' ? 0.7 : pinnedWet ? 0 : frozenShare(airF);
    const toSnow = !pinnedWet && airF < tuning.weather.wet.sleetF[0]! - 3;
    const w = {
      ...base,
      snowfall: toSnow ? Math.max(base.snowfall, base.rain) : base.snowfall,
      rain: toSnow ? 0 : base.rain,
      // Nothing lies on a deck at sea to blow about.
      blow: offshoreSite ? 0 : base.blow,
    };
    // A rig moves in a fair spell: no rain or fog, a light snow at most.
    if (moveOn) Object.assign(w, { rain: 0, storm: 0, fog: 0, blow: 0, snowfall: Math.min(w.snowfall, 0.25), cloud: Math.min(w.cloud, 0.7) });
    // Cloud greys the sky toward an overcast as bright as the sky was, and
    // hides the sun and stars.
    if (w.cloud > 0) {
      const grey = overcast.clone().multiplyScalar(Math.min(1.2, luma(look.horizon) * 1.25 + 0.02));
      look.top = mixRGB(look.top, grey, w.cloud * 0.85);
      look.horizon = mixRGB(look.horizon, grey, w.cloud * 0.7);
      look.hemiColour = mixRGB(look.hemiColour, overcast, w.cloud * 0.5);
      look.sun *= 1 - w.cloud * 0.9;
      look.stars *= 1 - w.cloud;
    }
    // Fog and blowing snow wash the sky out toward a grey as bright as it was.
    // Fog or blowing snow: how much of the distance is lost (render.json weather.wet).
    const murk = Math.max(w.fog, w.blow * tuning.weather.wet.blowMurk);
    if (murk > 0) {
      const grey = murkGrey.copy(fogColour).multiplyScalar(Math.min(1.1, luma(look.horizon) * 1.2 + 0.03));
      look.top = mixRGB(look.top, grey, murk * 0.95);
      look.horizon = mixRGB(look.horizon, grey, murk * 0.9);
      look.sun *= 1 - murk * 0.7;
      look.stars *= 1 - murk;
    }
    // The prairie's season tints its colour; the sky still sets how bright it is.
    if (siteKind === 'land') {
      const tint = groundTint(season);
      look.ground = [look.ground[0] * tint[0], look.ground[1] * tint[1], look.ground[2] * tint[2]];
    }
    // Snow on the ground, lit by the sky (and the floods at night).
    if (w.cover > 0) {
      const white = snowColour.clone().multiplyScalar(Math.min(1, 0.05 + look.hemi * 1.1 + (look.floods ? 0.08 : 0)));
      look.ground = mixRGB(look.ground, white, w.cover * 0.85);
    }
    setColour(skyUniforms.uTop.value, look.top);
    setColour(skyUniforms.uHorizon.value, look.horizon);
    setColour(skyUniforms.uGround.value, look.ground);
    // Offshore, the sky's lower half is the sea far out, lit by the sky.
    if (sea) skyUniforms.uGround.value.copy(seaColour).multiplyScalar(0.25 + look.hemi * 0.9).lerp(skyUniforms.uHorizon.value, 0.25);
    // In fog the ground far out is as grey as the sky over it: no hard line at the horizon.
    if (murk > 0) skyUniforms.uGround.value.lerp(skyUniforms.uHorizon.value, murk);
    setColour(skyUniforms.uSunColour.value, look.sunColour);
    skyUniforms.uSun.value = look.sun;
    // Sunrise and sunset colour, dimmed under heavy cloud; and the clouds
    // themselves: some every day (a share drawn from the seed and the date),
    // more as the weather clouds over, lit by the sky and the low sun.
    const G = tuning.sky.golden;
    const goldenNow = goldenAt(elev) * (1 - w.cloud * 0.6);
    skyUniforms.uGolden.value = goldenNow;
    const clearShare = G.clearCloud[0]! + hash01(`${state.seed}:${clock.month}:${clock.day}:sky`) * (G.clearCloud[1]! - G.clearCloud[0]!);
    // In fog or blowing snow the clouds above are lost in the murk.
    skyUniforms.uCloud.value = Math.min(0.95, clearShare + w.cloud * 0.6) * (1 - murk);
    const shade = skyUniforms.uCloudShade.value;
    setColour(shade, look.hemiColour).multiplyScalar(look.hemi * look.hemi * 0.5).lerp(skyUniforms.uHorizon.value, 0.3);
    skyUniforms.uCloudLit.value.copy(cloudDay).multiplyScalar(Math.min(1, look.hemi * look.hemi)).lerp(cloudLit, goldenNow * 0.8);
    skyUniforms.uTime.value = flickerClock * G.cloudDrift;
    // Bearing from north toward east; the rig faces north (-z), east is +x.
    const az = sunAzimuthDeg(hour) * DEG;
    const el = elev * DEG;
    sunDir.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)).normalize();
    skyUniforms.uSunDir.value.copy(sunDir);
    sun.position.copy(sunDir).multiplyScalar(60);
    sun.intensity = look.sun;
    sunThrough = Math.min(1, look.sun / tuning.shadows.fullSun);
    setColour(sun.color, look.sunColour);
    // Lightning in a summer storm after dark: the sky and the pad flash, and thunder follows.
    const flash = stillNow ? NO_FLASH : lightningAt(realClock, w.storm, 1 - skyLight, state.seed);
    if (flash.slot >= 0 && flash.slot !== thunderSlot && flash.sinceS >= 0) {
      thunderSlot = flash.slot;
      postThunder(flash.thunderDelayS, w.storm);
    }
    if (flash.light > 0) {
      skyUniforms.uTop.value.lerp(flashColour, flash.light * 0.6);
      skyUniforms.uHorizon.value.lerp(flashColour, flash.light * 0.75);
    }
    hemi.intensity = look.hemi + flash.light * tuning.sky.lightning.hemi;
    setColour(hemi.color, look.hemiColour);
    if (flash.light > 0) hemi.color.lerp(flashColour, flash.light);
    setColour(hemi.groundColor, look.ground);
    setColour(groundMaterial.color, look.ground);
    // Low sun gives the prairie almost no direct light: let it carry some of
    // the sky's glow, so dusk and dawn don't leave it black.
    const groundGlow = Math.max(0, 1 - look.sun / 1.6);
    groundMaterial.emissive.copy(groundMaterial.color).multiplyScalar(groundGlow);
    if (moveOn) mover?.move.setGround?.(groundMaterial.color, groundGlow, w.cover, lit.copy(hemi.color).multiplyScalar(look.hemi * 1.6));
    landscape?.update({
      ground: groundMaterial.color,
      glow: groundGlow,
      snow: landSnow.copy(snowColour).multiplyScalar(Math.min(1, 0.015 + look.hemi * 1.1)),
      cover: w.cover,
      sky: landSky.copy(hemi.color).multiplyScalar(hemi.intensity * 0.6),
      sun: landSun.copy(sun.color).multiplyScalar(look.sun * 0.45),
      sunDir,
      dark: 1 - skyLight,
      green: season.green,
      gold: season.autumn,
      time: stillNow ? 0 : realClock,
      fire: landFire.copy(fireColour).multiplyScalar(fire * 1.3),
    });
    if (scene.fog instanceof THREE.Fog) {
      setColour(scene.fog.color, look.horizon);
      // Falling snow closes the view in; fog and blowing snow close it right in, rain a little.
      const thick = Math.max(murk, w.rain * 0.15);
      const Wet = tuning.weather.wet;
      scene.fog.near = Math.min(60 - 50 * w.snowfall, 60 * (Wet.fogNearM / 60) ** thick);
      scene.fog.far = Math.min(clearFarM + (120 - clearFarM) * w.snowfall, clearFarM * (Wet.fogFarM / clearFarM) ** thick);
    }
    starMaterial.opacity = look.stars;
    stars.visible = look.stars > 0.01;
    // Night shift: the sodium floods strike dim and warm up to full orange
    // (src/render/night.ts), which also moves the beams, flare and frost on.
    lit.copy(hemi.color).multiplyScalar(look.hemi * 1.6);
    if (look.floods) lit.add(floodLight);
    const wind = windOver(w.cloud, Math.max(w.snowfall, w.blow, w.storm));
    hoseWind = Math.min(1, Math.hypot(wind.x, wind.z) / 14);
    const sodium = night.update({
      seconds: state.seconds,
      floods: look.floods,
      dark: 1 - skyLight,
      airTempF: state.live.airTempF,
      snowfall: w.snowfall,
      // A helium well's gas doesn't burn: the flare stays at its pilot (ESKER.md, section 8).
      ventedBbl: state.pit.ventedBbl,
      gasUnits: staged()?.gasUnits ?? gasUnits(state),
      burn: shot?.flareBurn,
      farLight: farLight(state),
      lit,
      camera,
      flicker: flickerClock,
      dt,
      wind,
      settled: pinnedHour !== null && !moveOn,
    });
    // A lease under sodium reads cream, not orange, once the eye settles (as the bake has it).
    leaseFloods.copy(sodium.floodColour).lerp(floodWhiteLight, 0.6).multiplyScalar(look.floods ? sodium.floodLevel * leaseTuning.shaker.floodGain : 0);
    // The mud gear stands on rig v2's lease: nothing before its bake has loaded, or on the first rig.
    gearUp = useKit() && rigKind === 'baked';
    mudNow.set(oilMud(state) ? leaseTuning.shaker.oilMud : leaseTuning.shaker.mud);
    if (gearUp) {
      mudPumps.update(state.live.spm, dt, stillNow);
      pits.update({ gainBbl: pitGain(state), gasUnits: staged()?.gasUnits ?? gasUnits(state), mud: mudNow, lit, floods: leaseFloods, dt, still: stillNow });
      mudFlow.update({
        flowOutBblMin: state.live.flowOutBblMin,
        returnsPct: state.live.returnsPct,
        gasUnits: staged()?.gasUnits ?? gasUnits(state),
        ropFtHr: state.live.ropFtHr,
        holeFt: state.holeDepthFt,
        oilMud: oilMud(state),
        lit,
        floods: leaseFloods,
        dt,
        still: stillNow,
      });
    }
    // The gen sets and boiler are rig v2's: wait for its bake (the first rig has only the rotary's steam).
    lease.group.visible = useKit() && rigKind === 'baked';
    if (lease.group.visible) {
      lease.resize(pixelHeight, camera.fov);
      lease.update({ sunDeg: elev, hourOfDay: hour, dark: 1 - skyLight, time: flickerClock, dt, settled: pinnedHour !== null, lit, towerGone: !!moveOn?.look?.towerGone });
    }
    engines.group.visible = lease.group.visible;
    if (engines.group.visible) engines.update({ kw: state.lost ? 0 : powerKw(state.live, travel?.v ?? 0), lit, time: flickerClock, dt, still: stillNow });
    loader.group.visible = lease.group.visible && (siteKind === 'land' || siteKind === 'arctic');
    // In a blowout the operator has run for it: the loader stands where it was.
    if (loader.group.visible) loader.update({ dt: stillNow || state.lost ? 0 : dt, time: flickerClock, dark: 1 - skyLight, pixels: pixelHeight / (2 * Math.tan((camera.fov * DEG) / 2)) });
    exhaust.group.visible = !useKit() || rigKind === 'baked';
    if (exhaust.group.visible) {
      exhaust.update({
        airTempF: state.live.airTempF,
        engines: engines.state.sets,
        flowOutBblMin: state.live.flowOutBblMin,
        dark: 1 - skyLight,
        wind,
        lit,
        sky: skyUniforms.uTop.value,
        time: flickerClock,
      });
    }
    for (const f of floods) {
      f.visible = look.floods;
      f.intensity = tuning.floods.intensity * sodium.floodLevel;
      f.color.copy(sodium.floodColour);
    }
    lampGroup.visible = look.floods;
    glowMaterial.color.copy(sodium.floodColour);
    glowMaterial.opacity = sodium.floodLevel;
    // The baked rig: the day map tinted by the sky, the night map by the
    // floods, turning orange and stronger while the rig burns.
    bakedDay.copy(hemi.color).multiplyScalar(look.hemi);
    const floodsOn = sodium.floodLevel;
    const flicker = fire * (3 + 0.25 * Math.sin(flickerClock * 13) + 0.15 * Math.sin(flickerClock * 31.7));
    nightTint.copy(sodium.floodColour).multiply(floodWhite).lerp(fireColour, Math.min(1, fire));
    baked?.setLight(bakedDay, Math.max(floodsOn, flicker), w.cover, nightTint);
    // Breakup's mud and puddles on the pad, and snow drifting up the rig (rig v2's surfaces).
    const offshore = siteKind === 'jackup' || siteKind === 'semi';
    baked?.setSeason?.({
      wet: offshore ? 0 : season.wet * (1 - w.cover),
      driftM: offshore ? 0 : w.cover * tuning.season.driftM,
      windX: windDir.x,
      windZ: windDir.y,
      sky: skyUniforms.uHorizon.value,
    });
    // What lights a snowflake or the spray: the sky, plus the floods at night
    // (scaled back while they warm up).
    lit.copy(hemi.color).multiplyScalar(look.hemi * 1.6);
    if (look.floods) lit.add(floodNow.copy(floodLight).multiplyScalar(sodium.floodLevel));
    painter.setLight(lit);
    // The machines mirror the sky and the pad, and glint in the sun (machine.ts).
    const machineLight = {
      sky: skyUniforms.uHorizon.value,
      ground: skyUniforms.uGround.value,
      sunDir,
      sun: machineSun.copy(sun.color).multiplyScalar(Math.min(1, look.sun * 0.5)),
      snow: siteKind === 'jackup' || siteKind === 'semi' ? w.cover * 0.5 : w.cover,
      mud: mudNow,
      floods: leaseFloods,
    };
    machines.setLight(machineLight);
    // Its floodlight is in its colour, below.
    yard.setLight({ ...machineLight, floods: noFloods });
    yard.material.color.setScalar(1);
    if (look.floods) yard.material.color.add(floodNow.copy(nightTint).multiplyScalar(sodium.floodLevel * leaseTuning.yard.floodGain));
    // Snow falling, and blown off the ground on a windy day (driven hard along the wind).
    const flakes = Math.max(w.snowfall, w.blow * 0.9);
    snow.points.visible = flakes > 0.01;
    snow.uniforms.uAmount!.value = flakes;
    const gale = 1 + w.blow * tuning.weather.wet.blowWind;
    const moving = stillNow ? 0 : dt;
    if (snow.points.visible) moveParticles(snow, W.flakes.windMPerS * gale, W.flakes.windMPerS * 0.3 * gale, W.flakes.fallMPerS, moving);
    // Rain, or sleet falling slower and whiter.
    rain.points.visible = w.rain > 0.01;
    if (rain.points.visible) {
      rain.uniforms.uAmount!.value = w.rain;
      moveParticles(rain, wind.x * 0.5, wind.z * 0.5, W.drops.fallMPerS + (W.drops.sleetFallMPerS - W.drops.fallMPerS) * frozen, moving);
      (rain.uniforms.uColour!.value as THREE.Color).copy(dropColour).lerp(snowColour, frozen * 0.6).multiply(lit).multiplyScalar(1.5);
    }
    rainGlass.update({ rain: w.rain, sleet: frozen, time: flickerClock, lit, camera, still: stillNow });
    // Flakes catch the light brightly (they are lit from every side).
    (snow.uniforms.uColour!.value as THREE.Color).copy(snowColour).multiply(lit).multiplyScalar(1.8);
    if (pennant.visible) flagMaterial.color.copy(lit).multiplyScalar(S.litGain);
    // What the sound hears of the weather you see: wind and sleet with the
    // cloud and snow, and offshore the sea against the rig's drilling limit
    // (src/audio/floorsounds.ts). A lost well only from the seat: behind the
    // report card its roar dies away.
    const drillLimitFt = siteWell ? limitFt(siteWell.rig, 'drill') : null;
    const seaShare = sea && siteWell && siteRegion && drillLimitFt ? seaNowFt(state, siteWell, siteRegion) / drillLimitFt : 0;
    setSceneAmbient({ cloud: w.cloud, snowfall: w.snowfall, seaShare, rain: w.rain * (1 - frozen), sleet: w.rain * frozen, blow: w.blow, storm: w.storm, ...(blowNow && !shot ? { blowout: blowNow } : {}) }, performance.now() / 1000);
  }

  const cabShake = createCabShake();
  let shakeOn = true;
  /** The slips as last drawn (null before the first frame). */
  let slipsSeated: boolean | null = null;
  /** The tour's mode last frame, to catch the moment the well is shut in. */
  let modeShown: TourState['mode'] | null = null;
  /** The last jolt not yet taken by takeJolt. */
  let jolt: Jolt | null = null;

  function update(state: TourState, dt: number, still: boolean, sceneClock: number | null, speedUp = 1): void {
    realClock += dt;
    // The blowout scene (the sim has stopped; the scene runs on its own clock).
    if (state.lost && sceneClock !== null && !lost) {
      // A scene already under way (after a quality change) starts from the
      // crew's usual spots; a new one from where they stand now.
      const at = sceneClock > 0.5 ? CREW.map((m) => m.at) : crew.positions();
      const floor = { floorHalf: R.floorHalf, floorHeight: R.floorHeight, ramp: rampRun(style) - rampRun('single') };
      const escape = CREW.map((m, i) => ({ ...m, at: [at[i]![0], 0, at[i]![2]] as [number, number, number], route: routeOn(m.route, floor) }));
      // The derrickhand, if they're up the derrick: the fire waits for them too.
      const aloft = crew.aloft?.();
      if (aloft) escape.push(aloft);
      const burns = burnsGas(state);
      lost = { crew: escape, times: blowoutTimes(state.lost.reason, escape, burns), burns };
    } else if (!state.lost) lost = null;
    const sceneT = sceneClock ?? 0;
    const blow = lost && state.lost ? blowoutLook(state.lost.reason, sceneT, lost.crew, lost.burns) : null;
    fire = blow?.fire ?? 0;
    blowNow = blow;
    flickerClock = still ? 1.7 : realClock;
    stillNow = still;

    placeSite(state);
    playMove();
    light(state, dt);
    if (sea && siteWell && siteRegion) {
      // The waves the sim is drawing now; on the semi the water rises and
      // falls past the rig with the heave (still with reduced motion).
      // A rig on the move waits for a calm sea, and floats higher or lower in it.
      const moving = moveOn?.look?.sea;
      const hsM = Math.min(seaNowFt(state, siteWell, siteRegion) * FT, moving?.calmM ?? Infinity);
      const heaveM = moving ? -moving.upM : still ? 0 : (heaveNowFt(state, siteWell, siteRegion) * FT) * Math.sin((realClock * 2 * Math.PI) / tuning.sea.heavePeriodS);
      sea.update(hsM, heaveM, still ? 0 : realClock, skyUniforms.uHorizon.value, moving?.sailedM, skyUniforms.uTop.value);
      site?.raiseLegs(moving?.legsM ?? 0);
      if (moving) mover?.move.float?.(sea, lit);
      seaLife?.update({ hourOfDay: skyHour, hsM, sea, dark: 1 - skyLight, lit, time: flickerClock, dt, still });
    }
    // On a trip the top drive runs to the floor work's own clock, which waits for the crew at the table.
    const simPose = rigPose(state, floorWork.tripS);
    // The floor crew's steps at a connection or on a trip stand (pose.ts):
    // they hold the top drive and the slips while the joint is made up.
    const roughneck = hasKit(state.kit, 'ironRoughneck');
    const pipeHandler = useKit() && hasKit(state.kit, 'pipeHandler');
    const tripping = state.mode === 'trip' || state.mode === 'casing';
    const shownQuill = travel?.x ?? null;
    const behind = shownQuill !== null && isCatchingUp(simPose.quillM, shownQuill);
    const hurry = speedUp > 1;
    // The pipe handler or the crew does the whole job, in its real order (pipework.ts).
    if (useKit() && pipeHandler !== handlerFitted) {
      handlerFitted = pipeHandler;
      handler?.group.removeFromParent();
      handler?.dispose();
      handler = (pipeHandler ? createHandler : createHandPipe)(style, machines, small);
      pipeWork = createPipeWork(style, !pipeHandler);
      scene.add(handler.group);
    }
    const handled = pipeWork
      ? pipeWork.step(
          {
            simQuillM: simPose.quillM,
            connection: state.mode === 'connection',
            drilling: state.mode === 'drilling' || state.mode === 'connection' || state.mode === 'flowCheck',
            job: state.mode === 'casing' ? 'casing' : state.mode === 'trip' ? (jobDone(state) < 0.5 ? 'out' : 'in') : null,
            rpm: simPose.rpm,
            roughneck,
            // At Fast and Skip the crew stands back and the pipe moves by itself.
            holding: hurry ? null : crew.holding(),
          },
          // A lost well stops the machines where they are.
          state.lost ? 0 : dt * Math.min(speedUp, tuning.rig.hurryMax),
          still,
        )
      : null;
    const work = handled?.floor ?? floorWork.step(
      {
        connection: state.mode === 'connection' || behind,
        drilling: state.mode === 'drilling' || state.mode === 'connection' || state.mode === 'flowCheck',
        tripping,
        atTable: shownQuill !== null && shownQuill <= R.stickUp + 0.05,
        caughtUp: !behind,
        leftM: state.mode === 'drilling' && shownQuill !== null ? shownQuill - R.stickUp : Infinity,
        cycleS: simPose.cycleS,
        roughneck,
        quillM: shownQuill ?? simPose.quillM,
        hurry,
        holding: crew.holding(),
      },
      dt,
      still,
    );
    for (const sound of work.sounds) postFloorSound(sound);
    // Reduced motion, or the first frame: the top drive goes straight to its place.
    if (handled) {
      travel ??= new BlockTravel(handled.scene.quillM);
      const was = travel.x;
      travel.snap(handled.scene.quillM);
      if (dt > 0 && !still) travel.v = (travel.x - was) / dt;
    } else if (!travel || still) travel = new BlockTravel(simPose.quillM);
    else {
      const to = work.quill === 'hold' ? null : work.quill === 'lower' ? R.stickUp : simPose.quillM;
      travel.step(to, dt, tuning.rig.topDriveMps * Math.min(speedUp, tuning.rig.hurryMax));
    }
    const pose = shownPose(simPose, travel.x);
    pose.rpm = work.rpm ?? pose.rpm;
    if (!still) {
      pose.slips = work.onSlips;
      pose.newJoint = work.newJoint;
    }
    const q = pose.quillM;
    const rating = RIGS[wellById(state.wellId)?.rig ?? 'single']?.hookLoadKlb ?? RIGS.single!.hookLoadKlb;
    hoist.setLinks(handled?.scene.linkTilt ?? null, work.elevator);
    const hung = hoist.update(
      {
        quillM: q,
        blockMps: travel.v,
        rpm: pose.rpm,
        strain: blow ? 0 : torqueShare(state),
        stalled: state.stalled && !blow,
        load: state.live.hookLoadKlb / rating,
        onSlips: pose.slips,
        elevator: work.elevator,
        gripping: work.step === 'breakOut',
        // With the slips set and no new joint yet, only the stump stands in the table.
        // On rig v2 the string is drawn with the rest of the pipe (handler.ts).
        pipeTopM: handled ? 0 : pose.slips && !pose.newJoint ? R.stickUp : q,
      },
      dt,
      still,
    );
    // The string the handler draws dips with the block that carries it.
    if (handled && !pose.slips) handled.scene.pipe[0]!.foot[1] -= hung.dipM;
    mudHose.mesh.visible = useKit() && rigKind === 'baked';
    if (mudHose.mesh.visible) mudHose.update({ end: hoist.mudHoseAt(hoseEnd), spm: state.live.spm, psi: state.live.sppPsi, wind: hoseWind, dt, still: stillNow });
    rotary.update(work.slips);
    // The doghouse feels the floor: a rattle near the torque limit, a jolt
    // on a stall or spike, a thump as the slips go in (not on the first frame).
    const felt = cabShake.step(
      {
        // A lost well: the sim has stopped, and only the blowout shakes the cab.
        share: blow ? 0 : torqueShare(state),
        stalled: state.stalled && !blow,
        slipsSet: slipsSeated === false && work.slips === 1,
        kick: kickFeel(state),
        blowout: blow ? Math.max((state.lost?.reason === 'underground' ? 1 : blow.spray) * tuning.shake.sprayShare, blow.fire) : 0,
        chatter: chatterFeel(state),
        shutIn: modeShown !== null && state.mode === 'shutIn' && modeShown !== 'shutIn',
      },
      dt,
      shakeOn && !still && !shot && !moveOn,
    );
    slipsSeated = work.slips === 1;
    modeShown = state.mode;
    // The shaker camera's picture grows with the lamps that are about the mud
    // coming back, never before them: spotting a kick stays the driller's job.
    const board = lamps(state);
    const alight = (l: LampLevel): boolean => l === 'warn' || l === 'danger';
    const bopMoving = cellarShowing(wellControl.sinceShutIn) && wellControl.hasStack;
    const auto = autoCamera({ closing: bopMoving, shutIn: state.mode === 'shutIn', lamp: alight(board.kick) || alight(board.loss) });
    // Something new happening takes the camera back from the player.
    if (auto !== cameraAuto) cameraPicked = null;
    cameraAuto = auto;
    shakersBusy = cameraPicked !== null || auto !== 'shakers' || alight(board.gas) || alight(board.h2s);
    shakePitch = felt.pitchDeg;
    shakeYaw = felt.yawDeg;
    jolt = felt.jolt ?? jolt;
    tools.update(work, roughneck);
    wellControl.update({
      flowOutBblMin: state.live.flowOutBblMin,
      gpm: state.live.gpm,
      gasUnits: staged()?.gasUnits ?? gasUnits(state),
      shutIn: state.mode === 'shutIn',
      oilMud: oilMud(state),
      lit,
      time: flickerClock,
      dt,
      still,
    });
    if (gearUp) {
      const shut = state.mode === 'shutIn';
      closing.update({ rams: wellControl.closed, annular: wellControl.annular, choke: shut ? chokeOpen : 0, flowBblMin: shut ? state.live.flowOutBblMin : 0, casingPsi: state.live.casingPsi, dt, still });
    }

    // The crew works the connection, or clears the rig.
    if (handled) handler?.update(handled.scene);
    for (const sound of handled?.scene.sounds ?? []) postHandlerSound(sound);
    // On a trip by hand the derrickhand works the stands up on the monkey
    // board; the pipe handler's racker does that job where it's fitted.
    const handTrip = state.mode === 'trip' && !pipeHandler;
    crew.board?.(handTrip && !state.lost, handled?.scene.rope ?? null);
    crew.update(dt, realClock, work, lost ? { crew: lost.crew, t: sceneT } : null, still);
    castShadows(q, lost ? crewAt(sceneT, lost.crew).map((p) => p.off) : null);
    // The pennant streams off the crown with a slow flutter (still with reduced motion).
    if (pennant.visible) flag.rotation.y = still ? 0 : Math.sin(realClock * Math.PI * 2 * S.waveHz) * S.waveM;
    // Reduced motion: the particles and the flicker hold still.
    fx.group.visible = !!blow;
    if (blow && state.lost) fx.update(flickerClock, blow.spray, blow.fire, blow.smoke, lit, state.lost.reason === 'bop');
    snow.uniforms.uTime!.value = still ? 0 : realClock;
    rain.uniforms.uTime!.value = snow.uniforms.uTime!.value;
    camera.getWorldDirection(forward);
    (snow.uniforms.uCentre!.value as THREE.Vector3).copy(camera.position).addScaledVector(forward, W.flakes.radius * 0.6);
    (rain.uniforms.uCentre!.value as THREE.Vector3).copy(snow.uniforms.uCentre!.value as THREE.Vector3);

    // The driller's eyes follow the top drive up and down the derrick, only
    // as far as keeps the crew on the floor in the bottom of the window.
    // Seated in the 3D doghouse the driller looks straighter out of the
    // glass, and up through the roof window as the block climbs.
    const aimAt = whole ? tuning.cabin.aim : cam;
    const low = pitchFor(0, inBand(aimAt.tableAt));
    const high = pitchFor(pose.topM + R.topDriveLength + R.blockLength, inBand(aimAt.blockAt));
    const f = still ? 0.5 : Math.min(1, Math.max(0, (q - R.stickUp) / Math.max(1, pose.topM - R.stickUp)));
    // They lean in a little while the crew works at the table (not at Fast or
    // Skip, where the stands go by too quickly for it).
    const leanTo = (work.step !== 'idle' || work.crew.slips !== 'off') && !blow && !still && !hurry ? cam.leanIn : 1;
    lean = still ? 1 : lean + (leanTo - lean) * Math.min(1, dt * cam.leanPerSecond);
    // In a blowout the view tilts up a little to take in the spray, with the
    // floor and the crew clearing it still in sight.
    const want = blow ? low + (high - low) * tuning.blowout.lookUp : followTilt(low, high, pitchFor(0, inBand(cam.floorAt)), f);
    pitch = pitchKnown ? pitch + (want - pitch) * Math.min(1, dt * cam.followPerSecond) : want;
    pitchKnown = true;
    const cut = blow && lost && !shot ? wideAt(lost.times) : null;
    const was = wide;
    wide = cut !== null && sceneT >= cut ? wideShot(still ? 0 : sceneT - cut) : null;
    if (was && !away()) sitDown();
    if (away()) applyShot();
    else {
      fitZoom();
      aim();
    }
    showGear(away() ? camera : null);
    dressForMove();
  }

  const AT_REST = new THREE.Matrix4();
  const alongside = new THREE.Vector3();
  /** Rig move day: puts the rig's parts where the move has them, before anything is lit or drawn. */
  function playMove(): void {
    if (!moveOn || !baked) return;
    const region = siteWell?.region ?? null;
    const way = moveWay(siteKind, moveOn.pad);
    if (!mover || mover.region !== region || mover.way !== way) {
      if (mover) scene.remove(mover.move.group);
      mover?.move.dispose();
      mover = { move: createRigMove(yard, way, style, region, siteWell ? -airGapM(siteWell) : 0, small), region, way };
      scene.add(mover.move.group);
    }
    const look = (moveOn.look = mover.move.update(moveOn.kind, moveOn.t, camera.aspect));
    if (mover.move.which) baked.takeApart?.(mover.move.which, look.parts, look.keep);
    // On a pad walk the drawworks and the name board go along with the mast.
    const goes = look.whole ? alongside.setFromMatrixPosition(look.mast) : alongside.set(0, 0, 0);
    hoist.setMast(look.whole ? AT_REST : look.mast);
    hoist.group.position.copy(goes);
  }
  /** Nobody is on the floor and no pipe is in the hole while the rig moves; on the road none of the lease shows. */
  function dressForMove(): void {
    const look = moveOn?.look ?? null;
    if (!look && !dressed) return;
    dressed = !!look;
    const { mast, floor, lease: onLease } = look?.shows ?? { mast: true, floor: true, lease: true };
    if (mover) mover.move.group.visible = !!look;
    hoist.group.visible = mast;
    painter.board.visible = floor && !look?.whole;
    if (seaLife) seaLife.group.visible = !look;
    night.group.visible = onLease;
    // The Arctic rig's windwalls are the first off and the last back on.
    if (site && siteKind === 'arctic') site.group.visible = !look;
    for (const o of [crew.group, tools.group, rotary.group, wellControl.group, ...(handler ? [handler.group] : [])]) o.visible = !look;
    if (!look) return;
    for (const o of [mudHose.mesh, loader.group, pennant, lampGroup]) o.visible = false;
    // The shakers' work is too small to see from a move's cameras, and offshore so is all the mud gear under the deck.
    mudFlow.group.visible = false;
    if (look.sea) for (const g of gear) g.what.visible = false;
    // On a pad walk the choke manifold is out of the rig's way.
    if (look.whole) closing.mesh.visible = false;
    if (!onLease) for (const o of [lease.group, engines.group, exhaust.group, ...gear.map((g) => g.what)]) o.visible = false;
  }
  let dressed = false;

  /** Lays this frame's shadows: the floor crew (not anyone up the derrick), the machines, the block and the trucks. `off`: who has left the rig in a blowout. */
  function castShadows(quillM: number, off: boolean[] | null): void {
    const S = tuning.shadows;
    shadows.begin(sunThrough);
    if (moveOn?.look && mover) {
      mover.move.shadows(shadows.add);
      return shadows.end();
    }
    crew.positions().forEach(([x, y, z], i) => {
      if (!off?.[i]) shadows.stand(x, y, z, S.handRadius, S.handHighM);
    });
    tools.shadows(shadows.add);
    const [colX, colZ] = handlerTuning.racker.column as [number, number];
    if (handlerFitted) shadows.add(colX, 0, colZ, 0.3, 0.3, 0.3, 0, S.contactDark);
    const T = S.topDrive;
    shadows.add(0, 0, 0, T.half, T.half, T.radius, 0, T.dark * Math.max(0, 1 - quillM / T.fromM));
    if (lease.group.visible) lease.shadows(shadows.add, sunThrough);
    if (loader.group.visible) loader.shadows(shadows.add, sunThrough);
    shadows.end();
  }

  function resize(width: number, height: number, clear: { bottom: number; top: number }, pixelRatio: number): void {
    pixelHeight = height * pixelRatio;
    clearBand = clear.top - clear.bottom > 0.2 ? clear : { bottom: -1, top: 1 };
    const aspect = width / Math.max(1, height);
    camera.aspect = aspect;
    // Keep the width of view; let the height follow the window's shape, within limits.
    const hf = (cam.hfovDeg / 2) * DEG;
    const vf = 2 * Math.atan(Math.tan(hf) / aspect) / DEG;
    baseFov = Math.min(cam.vfovMaxDeg, Math.max(cam.vfovMinDeg, vf));
    camera.fov = baseFov;
    camera.updateProjectionMatrix();
    viewPx = { height, pixelRatio };
    shakerCam.resize(width, height, clearBand);
    if (away()) applyShot();
    scaleParticles();
    // The frame bars sit on the window's edges whatever its shape.
    const halfH = Math.tan((baseFov / 2) * DEG) * 0.5;
    const halfW = halfH * aspect;
    const [sill, mullion, header] = frame.children as THREE.Mesh[];
    sill!.position.y = -halfH + 0.02;
    header!.position.y = halfH - 0.01;
    mullion!.position.x = -halfW * 0.38;
    mullion!.scale.y = halfH;
    // The frost fills it, just behind the bars (leaning in scales the whole frame: fitZoom).
    const behind = -night.frostView.position.z / 0.5;
    night.frostView.scale.set(2 * halfW * behind, 2 * halfH * behind, 1);
  }

  /** The window's height and pixel ratio, for sizing particles to the view. */
  let viewPx = { height: 1, pixelRatio: 1 };
  /** Particle sizes: drawing-buffer pixels per metre at 1 m away, for the view's height now. */
  function scaleParticles(): void {
    const pxPerM = (viewPx.height * viewPx.pixelRatio) / (2 * Math.tan((camera.fov / 2) * DEG));
    snow.uniforms.uScale!.value = pxPerM;
    rain.uniforms.uScale!.value = pxPerM;
    fx.setScale(pxPerM);
    seaLife?.setScale(pxPerM);
    landscape?.setScale(pxPerM);
  }
  function applyShot(): void {
    const view = away();
    if (!view) return;
    const fov = camera.fov;
    aimShot(camera, view);
    // A move's cameras stand far out, some just over the sea: the sky's horizon goes with them.
    if (moveOn) sky.position.copy(camera.position);
    else sky.position.set(0, 0, 0);
    if (camera.fov !== fov) scaleParticles();
  }
  /** Back in the driller's seat after a shot. */
  function sitDown(): void {
    sky.position.set(0, 0, 0);
    camera.position.set(cam.x, cam.y, cam.z);
    camera.up.set(0, 1, 0);
    camera.fov = baseFov;
    camera.updateProjectionMatrix();
    fitZoom();
    aim();
    scaleParticles();
  }

  return {
    scene,
    camera,
    get ready() {
      return ready;
    },
    style,
    get rigKind() {
      return rigKind;
    },
    get cardAt() {
      return lost?.times.cardAt ?? null;
    },
    update,
    resize,
    get fovDeg() {
      const v = baseFov;
      const h = 2 * Math.atan(Math.tan((v / 2) * DEG) * camera.aspect) / DEG;
      return { h, v };
    },
    setGaze(gaze) {
      // Only seated at the console, not in a shot.
      const on = seatedIn;
      gazeYaw = on ? gaze.yawDeg : 0;
      gazePitch = on ? gaze.pitchDeg : 0;
      gazeZoom = on ? gaze.zoom : 1;
      if (away()) return;
      fitZoom();
      aim();
    },
    setShake(on) {
      shakeOn = on;
    },
    takeJolt() {
      const was = jolt;
      jolt = null;
      return was;
    },
    setCabin(input) {
      if (input) chokeOpen = input.knobs[2];
      // A shot stands outside the doghouse: no inside, no window frame (or its frost).
      const seated = away() === null;
      // Under the portrait window the console is out of sight until the head turns down to it: nothing drawn at rest.
      const lowest = pitch / DEG + gazePitch - camera.fov / 2;
      const seen = lowest < tuning.cabin.desk.seenDeg;
      seatedIn = seated && input !== null;
      cabin.group.visible = seatedIn && (!!input?.whole || (gazePitch < -1 && seen));
      whole = seatedIn && !!input?.whole;
      frame.visible = seated && !whole;
      // The monitors are only repainted while the view reaches down to them.
      if (input && seated) cabin.update(input, skyLight, flickerClock, realClock, stillNow, cabin.group.visible && seen);
    },
    setShot(next) {
      const was = shot;
      shot = next;
      if (next) {
        cabin.group.visible = false;
        frame.visible = false;
        applyShot();
      } else if (was) {
        sitDown();
        frame.visible = true;
      }
    },
    setMove(kind, t, pad = false) {
      const was = moveOn;
      moveOn = t === null ? null : { kind, pad, t, look: was?.look ?? null };
      if (moveOn) {
        cabin.group.visible = false;
        frame.visible = false;
      } else if (was) {
        baked?.takeApart?.(null);
        hoist.setMast(null);
        hoist.group.position.set(0, 0, 0);
        site?.raiseLegs(0);
        frame.visible = true;
        if (!shot) sitDown();
      }
    },
    drawMonitor(r, lite) {
      const fps = lite ? leaseTuning.shakerCam.liteFps : shakersBusy ? leaseTuning.shakerCam.fps : leaseTuning.shakerCam.quietFps;
      if (away() || !useKit() || rigKind !== 'baked' || fps <= 0) {
        shakerCam.reset();
        monitorOn = false;
        return false;
      }
      // The picture is the outside only: no doghouse inside or window frame.
      // Particles and glows are sized for the picture while it is taken.
      const showing = cameraPicked ?? cameraAuto;
      const cellar = showing === 'bop';
      shakerCam.look(showing, wellControl.cellarView);
      // Every post looks down on the lease: the country is out of the picture, and the stack too but from its own.
      const hidden = [cabin.group, frame, painter.board, ...(cellar ? [] : [wellControl.group]), ...(landscape ? [landscape.group] : [])].filter((o) => o.visible);
      for (const o of hidden) o.visible = false;
      showGear(shakerCam.camera);
      const camFov = shakerCam.camera.fov;
      const pxPerM = leaseTuning.shakerCam.heightPx / (2 * Math.tan((camFov / 2) * DEG));
      snow.uniforms.uScale!.value = pxPerM;
      rain.uniforms.uScale!.value = pxPerM;
      fx.setScale(pxPerM);
      lease.resize(leaseTuning.shakerCam.heightPx, camFov);
      shakerCam.draw(r, scene, realClock, flickerClock, fps, shakersBusy);
      for (const o of hidden) o.visible = true;
      showGear(null);
      scaleParticles();
      lease.resize(pixelHeight, camera.fov);
      monitorOn = shakerCam.box !== null;
      return monitorOn;
    },
    get monitor() {
      return monitorOn && shakerCam.box ? { box: shakerCam.box, camera: cameraPicked ?? cameraAuto } : null;
    },
    nextCamera() {
      const next = nextCamera(cameraPicked ?? cameraAuto, wellControl.hasStack);
      cameraPicked = next === cameraAuto ? null : next;
    },
    setSupporter(yes) {
      crew.setSupporter(yes);
      pennant.visible = yes;
    },
    dispose() {
      disposed = true;
      handler?.dispose();
      mover?.move.dispose();
      for (const o of owned) o.dispose();
      site?.dispose();
      sea?.dispose();
      seaLife?.dispose();
      landscape?.dispose();
      baked?.dispose();
    },
  };
}
