// Crew v2: the floor crew as Microsoft Rocketbox people (MIT; Kelbo's pick,
// 19 Dec 2026), shown with rig v2 (the default). Built and packed by
// tools/blender/rigkit/crew.py and scripts/rigkit-pack.mjs --crew; the pack
// lives on the studio's assets host (kit-packs.json says which folder).
//
// The first crew (crew.ts) decides where everyone goes, where their feet
// stand and what their hands hold: this wraps it and draws a real person for
// each of its hands (body.ts). Until the people have loaded, and if they
// never do, its box figures show instead.
//
// The derrickhand (render.json crew.derrickhand) only exists here: while
// the crew trips pipe by hand they climb to the monkey board, the racking
// board this rig's kit bakes, and rack each stand; in a blowout they ride
// the escape line down, and the fire waits for them like everyone else.
//
// Never graphic: the moves are standing, working, walking and running.
// Nobody falls or gets hurt on screen (Kelbo, 17 Dec 2026).

import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import tuning from '../../data/tuning/render.json';
import packs from '../../data/rig/kit-packs.json';
import { alongPath, crewAt, pathLength, type CrewMember, type Vec3 } from '../blowout';
import { createCrew, newGrip, Runner, type BodyPose, type Crew } from '../crew';
import { angleTo, FLAT, Gait, newFoot, type Foot } from '../gait';
import { Glide, smooth } from '../pose';
import { createBody, type Body } from './body';
import { loadModel } from './pack';
import type { PipeScene } from './pipework';
import { kitSizes, mastHalfAt, rampRun, type KitStyle } from './style';

const K = tuning.crew;
const D = K.derrickhand;

interface CrewManifest {
  version: number;
  hands: { id: string; glb: string; triangles: number; clips: string[]; materials: Record<string, string> }[];
}

interface Person {
  root: THREE.Object3D;
  mixer: THREE.AnimationMixer;
  clips: CleanClips;
  body: Body;
  hats: THREE.MeshLambertMaterial[];
  /** Where they were last posed on their feet (null: not yet, or running). */
  at: { x: number; z: number; heading: number } | null;
}

/**
 * Takes the forward travel out of a clip, in place, and returns how fast it
 * went (m/s along the ground). Rocketbox's walk and run carry the body
 * forward (about a metre a loop for the walk) and jump back to the start
 * each loop, while the game moves the hand along itself: left in, the hands
 * surged ahead and snapped back every step or two. The hips keep their
 * up-and-down and side-to-side sway; only the steady drift from the first
 * key to the last goes.
 */
export function stripDrift(clip: THREE.AnimationClip): number {
  const track = clip.tracks.find((t) => /pelvis\.position$/i.test(t.name));
  if (!track || track.times.length < 2) return 0;
  const { times, values } = track;
  const n = times.length;
  const t0 = times[0]!;
  const span = times[n - 1]! - t0;
  if (span <= 0) return 0;
  const d = [0, 1, 2].map((a) => values[(n - 1) * 3 + a]! - values[a]!);
  for (let k = 0; k < n; k++) {
    const f = (times[k]! - t0) / span;
    for (let a = 0; a < 3; a++) values[k * 3 + a]! -= d[a]! * f;
  }
  return Math.hypot(d[0]!, d[2]!) / span;
}

/**
 * Makes a recorded loop run without a hitch, in place: its first key comes
 * at the very start (Rocketbox's come a thirtieth of a second in, and the
 * loop froze for it), and whatever its last pose is short of its first is
 * eased in along the way.
 */
export function closeLoop(clip: THREE.AnimationClip): void {
  const first = Math.min(...clip.tracks.map((t) => t.times[0]!));
  const off = new THREE.Quaternion();
  const a = new THREE.Quaternion();
  const none = new THREE.Quaternion();
  for (const track of clip.tracks) {
    // Its own copies: the pack's tracks share their key times.
    const times = track.times.map((t) => t - first);
    const values = track.values.slice();
    track.times = times;
    track.values = values;
    const n = times.length;
    const size = track.getValueSize();
    if (n < 2) continue;
    if (track instanceof THREE.QuaternionKeyframeTrack) {
      off.fromArray(values, (n - 1) * 4).invert().premultiply(a.fromArray(values, 0));
      if (off.w < 0) off.set(-off.x, -off.y, -off.z, -off.w);
      for (let k = 1; k < n; k++) {
        none.identity().slerp(off, k / (n - 1));
        a.fromArray(values, k * 4).premultiply(none).toArray(values, k * 4);
      }
    } else {
      const d = Array.from({ length: size }, (_, i) => values[i]! - values[(n - 1) * size + i]!);
      for (let k = 1; k < n; k++) for (let i = 0; i < size; i++) values[k * size + i]! += (d[i]! * k) / (n - 1);
    }
  }
  clip.resetDuration();
}

export function packUrl(): string {
  return `${packs.base}${packs.crew}/`;
}

// --- The derrickhand ---------------------------------------------------------

export interface DerrickPath {
  /** From the ground off the rig, up the catwalk and ramp, up the ladder, out to the stand on the board. */
  points: Vec3[];
  /** Which segment of `points` is the ladder (climbed slower). */
  ladder: number;
  /** The board's height and the mast's half-width there (land.py half_at). */
  boardY: number;
  half: number;
  ground: number;
}

/** The catwalk's deck over the ground (tools/blender/rigkit/land.py catwalk). */
const CATWALK_M = 1.1;

/** The derrickhand's way up to the monkey board on one rig style (kit.json, land.py). */
export function derrickPath(style: KitStyle): DerrickPath {
  const k = kitSizes(style);
  const ground = -k.floorHeight;
  const y = k.rackingBoardY;
  const half = mastHalfAt(style, y);
  const leg = -k.mastBaseHalf;
  const lx = leg + D.ladder[0]!;
  const lz = leg + D.ladder[1]!;
  const door = -k.floorHalf - 0.2;
  const points: Vec3[] = [
    [D.offAt[0]!, ground + CATWALK_M, door - rampRun(style) + D.offAt[1]!],
    [D.rampX, ground + CATWALK_M, door - rampRun(style)], // the foot of the ramp, to the side of any pipe on it
    [D.rampX, -0.2, door], // the top of the V-door ramp
    [D.rampX, 0, leg - 1.1], // on the floor, outside the mast
    [leg - 1.2, 0, leg - 1.1], // round the leg
    [leg - 1.2, 0, leg + 1.1],
    [lx, 0, leg + 1],
    [lx, 0, lz], // the ladder's foot
    [lx, y, lz], // off the ladder onto the board
    [-half - 0.3, y, -half - 0.6], // along the plank outside the mast (land.py racking_board)
    [-0.38, y, -half - 0.6], // through the gap in the handrail
    [0, y, -half - D.standOut], // the derrickhand's stand
  ];
  return { points, ladder: 7, boardY: y, half, ground };
}

/**
 * The derrickhand's way off the rig `s` metres up their path (null: down
 * and off the rig already). On the board: the escape line (the geronimo)
 * from the board's corner to its foot and away; anywhere else: back the way
 * they came.
 */
export function derrickEscape(path: DerrickPath, s: number): CrewMember | null {
  if (s <= 0) return null;
  const total = pathLength(path.points);
  const at = alongPath(path.points, s);
  let seg = 0;
  while (seg < path.points.length - 2 && pathLength(path.points.slice(0, seg + 2)) < s) seg++;
  const { half, boardY: y, ground } = path;
  let route: Vec3[];
  if (s >= total - 0.01 || seg >= path.ladder + 1) {
    route = [
      [-half - 0.3, y, -half - 0.6],
      [-half - 0.6, y, -half - 0.5], // clip on under the line
      [D.geronimoFoot[0]!, ground, D.geronimoFoot[1]!],
      [D.runOff[0]!, ground, D.runOff[1]!],
    ];
  } else {
    route = path.points.slice(0, seg + 1).reverse();
  }
  return { id: 'derrickhand', at, reactS: D.reactS, route };
}

/** The three recorded moves the bodies use, made to run in place without a hitch, and how far the run goes in a loop. */
interface CleanClips {
  idle: THREE.AnimationClip;
  walk: THREE.AnimationClip;
  run: THREE.AnimationClip;
  runLoopM: number;
}

function cleanClips(clips: THREE.AnimationClip[]): CleanClips {
  const take = (name: string): THREE.AnimationClip => {
    const clip = clips.find((c) => c.name === name);
    if (!clip) throw new Error(`crew pack: no "${name}" clip`);
    return clip;
  };
  const [idle, walk, run] = [take('idle'), take('walk'), take('run')];
  stripDrift(walk);
  const mps = stripDrift(run);
  for (const c of [idle, walk, run]) closeLoop(c);
  return { idle, walk, run, runLoopM: mps * run.duration };
}

function person(root: THREE.Object3D, clips: CleanClips, hats: THREE.MeshLambertMaterial[]): Person {
  const mixer = new THREE.AnimationMixer(root);
  const { idle, walk, run, runLoopM } = clips;
  const body = createBody(root, mixer, { idle: mixer.clipAction(idle), walk: mixer.clipAction(walk), run: mixer.clipAction(run), runLoopM });
  return { root, mixer, clips, body, hats, at: null };
}

/** One foot or hand on the ladder `c` metres up: it rests on a rung for the first fifth of a cycle, then moves up two, half a cycle after the other. */
export function rungAt(c: number, second: boolean): number {
  const two = 2 * D.rungM;
  const u = c / two + (second ? 0.5 : 0);
  return Math.max(0, two * (Math.floor(u) + smooth((u - Math.floor(u) - 0.2) / 0.8)) - (second ? D.rungM : 0));
}

/** The derrickhand, on their feet, on the ladder, at the board and on the escape line. */
function createDerrickhand(path: DerrickPath): {
  readonly s: number;
  /** Where they stand, on their feet (null on the ladder). */
  readonly at: Vec3 | null;
  /** Where their hands are on the rope, while they work at the board. */
  readonly hands: THREE.Vector3 | null;
  update(up: boolean, rope: PipeScene['rope'], dt: number, still: boolean): BodyPose | null;
  /** The escape: hanging on the line or sliding down the ladder is a pose, on their feet it's the run (their Runner). */
  escape(run: Runner, dt: number): BodyPose | null;
  /** The well is behind them: off the rig. */
  gone(): void;
} {
  const { points, ladder } = path;
  const total = pathLength(points);
  const foot = pathLength(points.slice(0, ladder + 1));
  const top = pathLength(points.slice(0, ladder + 2));
  const rung = points[ladder]![0] - D.reachM;
  let s = 0;
  const speed = new Glide(0, 1.2, 8);
  /** 0 on their feet, 1 on the ladder. */
  const mount = new Glide(0, 1.4, 9);
  const hold = new Glide(0, 2.2, 10);
  const slide = new Glide(0, 3, 10);
  const pace = new Glide(D.walkMPerS, 1.5, 6);
  let climbing = false;
  /** How far each foot's rung is from the height they are at. */
  let offRung: [number, number] = [0, 0];

  // The walkways under their feet: the path's own height at the nearest place on it.
  const ground = (x: number, z: number): { x: number; y: number; z: number } => {
    const [from, to] = s > (foot + top) / 2 ? [ladder + 1, points.length - 1] : [0, ladder];
    let best = Infinity;
    let y = 0;
    for (let i = from; i < to; i++) {
      const a = points[i]!;
      const b = points[i + 1]!;
      const dx = b[0] - a[0];
      const dz = b[2] - a[2];
      const f = THREE.MathUtils.clamp(((x - a[0]) * dx + (z - a[2]) * dz) / (dx * dx + dz * dz || 1), 0, 1);
      const d = Math.hypot(a[0] + dx * f - x, a[2] + dz * f - z);
      if (d < best - 1e-6) {
        best = d;
        y = a[1] + (b[1] - a[1]) * f;
      }
    }
    return { x, y, z };
  };
  const gait = new Gait(points[0]![0], points[0]![2], 0, ground);
  const feet: [Foot, Foot] = [newFoot(1), newFoot(-1)];
  const stance = { x: 0, z: 0, vx: 0, vz: 0, heading: 0, forward: 0, cycle: 0, feet };
  const pose: BodyPose = { gait, grips: [newGrip(), newGrip()], hold: 0, lean: 0, look: new THREE.Vector3() };

  /** Both hands on something in front of them (`ahead` of them, `apart` from its middle), palms toward it. */
  function grip(x: number, z: number, h: number, ahead: number, apart: number, heights: [number, number], over = 0.55): void {
    const sin = Math.sin(h);
    const cos = Math.cos(h);
    pose.grips.forEach((g, i) => {
      const side = i === 0 ? apart : -apart;
      g.at.set(x + sin * ahead + cos * side, heights[i]!, z + cos * ahead - sin * side);
      g.fingers.set(sin * over, Math.sqrt(1 - over * over), cos * over);
      g.palm.set(sin * Math.sqrt(1 - over * over), -over, cos * Math.sqrt(1 - over * over));
    });
  }
  /** On the ladder, `c` metres up it, by `m` (0 still on their feet beside it); `down` from stepping rung to rung (0) to sliding (1). */
  function onLadder(c: number, m: number, down = 0): BodyPose {
    const at = points[ladder]!;
    const h = -Math.PI / 2;
    // Sliding, the feet come in level from the rungs they were on.
    if (down === 0) offRung = [rungAt(c, false) - c, rungAt(c, true) - c];
    const rungs = offRung.map((off) => c + off * (1 - down)) as [number, number];
    const k = smooth(m);
    const mix = (a: number, b: number): number => a + (b - a) * k;
    stance.x = mix(gait.x, at[0]);
    stance.z = mix(gait.z, at[2]);
    stance.heading = gait.heading + angleTo(gait.heading, h) * k;
    feet.forEach((f, i) => {
      const g = gait.feet[i]!;
      // Facing -x, their left is toward +z. The ball of the foot is on the rung.
      f.x = mix(g.x, rung + 0.15);
      f.z = mix(g.z, at[2] + f.side * 0.11);
      f.y = mix(g.y, rungs[i]!);
      // The hips go up evenly, low enough for both feet's rungs.
      f.floor = mix(g.floor, c - D.kneesM);
      f.yaw = g.yaw + angleTo(g.yaw, h) * k;
    });
    // Opposite hand and foot go up together, as far as the ladder's top: its rails end handsTopM over the board.
    const top = path.boardY + D.handsTopM;
    const hand = (y: number): number => (y + 5 * D.rungM + top - Math.hypot(y + 5 * D.rungM - top, 0.1)) / 2;
    grip(at[0], at[2], h, D.reachM - 0.02, 0.14 + 0.09 * down, [hand(rungs[1]), hand(rungs[0])]);
    stance.cycle = gait.cycle;
    pose.gait = stance;
    pose.hold = pose.snug = k;
    pose.lean = 0;
    pose.look.set(rung - 0.5, (rungs[0] + rungs[1]) / 2 + 2, at[2]);
    return pose;
  }

  return {
    get s() {
      return s;
    },
    get at() {
      return climbing ? null : ([gait.x, ground(gait.x, gait.z).y, gait.z] as Vec3);
    },
    get hands() {
      return s === total && !climbing && pose.hold > 0.5 ? pose.grips[0].at : null;
    },
    gone() {
      s = 0;
      climbing = false;
      slide.snap(0);
    },
    update(up, rope, dt, still) {
      const goal = up ? total : 0;
      if (still) {
        s = goal;
        climbing = false;
        mount.snap(0);
        const end = points[points.length - 1]!;
        gait.place(end[0], end[2], 0);
        pose.gait = gait;
        pose.snug = 0;
        pose.hold = pose.lean = 0;
        pose.look.set(0, path.boardY, 0);
        return s > 0 ? pose : null;
      }
      if (s <= 0 && up) {
        const [a, b] = [points[0]!, points[1]!];
        gait.place(a[0], a[2], Math.atan2(b[0] - a[0], b[2] - a[2]));
      }
      if (s <= 0 && !up) return null;
      const end = up ? top : foot;
      if (climbing) {
        const there = Math.abs(end - s) < 0.005;
        const m = mount.step(there ? 0 : 1, dt);
        if (there) {
          s = end;
          const at = points[up ? ladder + 1 : ladder]!;
          if (m > 0.98) gait.place(at[0], at[2], -Math.PI / 2);
          if (m < 0.01) climbing = false;
        } else if (m > 0.98) {
          const way = Math.sign(end - s);
          const v = speed.step(Math.min(D.climbMPerS, Math.abs(end - s) * 4 + 0.02), dt);
          s = way > 0 ? Math.min(end, s + v * dt) : Math.max(end, s - v * dt);
        }
        return onLadder(s - foot, m);
      }
      // On their feet: after a point a stride ahead on the path, to the ladder or the end.
      const stop = up ? (s <= foot ? foot : total) : s >= top ? top : 0;
      const way = Math.sign(stop - s);
      const STRIDE = 0.7;
      for (let i = 0; i < 40 && s !== stop; i++) {
        const [cx, , cz] = alongPath(points, s);
        if (Math.hypot(cx - gait.x, cz - gait.z) > STRIDE) break;
        s = way > 0 ? Math.min(stop, s + 0.03) : Math.max(stop, s - 0.03);
      }
      const [x, y, z] = alongPath(points, s);
      const atEnd = s === stop;
      const onBoard = atEnd && stop === total;
      // At the board they face the stand they have a rope on, or the well.
      const heading = onBoard ? (rope ? Math.atan2(rope.at[0] - gait.x, rope.at[2] - gait.z) : 0) : atEnd ? -Math.PI / 2 : Math.atan2(x - gait.x, z - gait.z);
      // Until the end, the point ahead keeps moving: they step for where they will be.
      const far = Math.hypot(x - gait.x, z - gait.z);
      // Shorter steps up and down the ramp.
      const grade = far > 0.1 ? Math.abs(y - ground(gait.x, gait.z).y) / far : 0;
      const mps = pace.step(D.walkMPerS * (1 - D.rampSlows * grade), dt);
      const on = atEnd || far < 1e-6 ? 0 : mps / far;
      gait.step({ x, z, heading, speed: mps, vx: (x - gait.x) * on, vz: (z - gait.z) * on }, dt);
      if (atEnd && !onBoard && far < 0.04 && gait.speed < 0.05) {
        if (stop === 0) return null;
        climbing = true;
        speed.snap(0);
      }
      // At the board: hands on the rope as they pull a stand in or let it out.
      const { x: gx, z: gz, heading: gh } = gait;
      const floor = gait.feet[0].floor;
      pose.hold = hold.step(onBoard && rope ? 1 : 0, dt);
      grip(gx, gz, gh, 0.5, 0.06, [floor + 1.35, floor + 1.15], 0.8);
      pose.gait = gait;
      pose.snug = 0;
      pose.lean = 0;
      if (onBoard) rope ? pose.look.fromArray(rope.at) : pose.look.set(0, path.boardY + 1.4, 0);
      else pose.look.set(gx + Math.sin(gh) * 3, floor + 1.2, gz + Math.cos(gh) * 3);
      return pose;
    },
    escape(run, dt) {
      const at = run.at;
      if (!run.running) {
        // Looking, letting go.
        if (climbing) return onLadder(s - foot, mount.step(1, dt));
        pose.gait = gait;
        pose.snug = 0;
        pose.hold = hold.step(0, dt);
        return pose;
      }
      // Down the ladder or the line until the ground is near; running before and after.
      if (climbing && at.y > 0.25) return onLadder(at.y, mount.step(1, dt), slide.step(1, dt));
      if (climbing || s < top || at.y > path.boardY - 0.05 || at.y < path.ground + 0.25) return null;
      // Hanging from the escape line, legs trailing.
      stance.x = at.x;
      stance.z = at.z;
      stance.heading = run.heading;
      const sin = Math.sin(run.heading);
      const cos = Math.cos(run.heading);
      for (const f of feet) {
        f.x = at.x + cos * f.side * 0.1 - sin * 0.25;
        f.z = at.z - sin * f.side * 0.1 - cos * 0.25;
        f.y = f.floor = at.y + 0.12;
        f.yaw = run.heading;
      }
      grip(at.x, at.z, run.heading, 0.12, 0.14, [at.y + 2, at.y + 2], 0.7);
      pose.gait = stance;
      pose.hold = hold.step(1, dt);
      pose.look.set(at.x + sin * 5, at.y, at.z + cos * 5);
      return pose;
    },
  };
}

export function createKitCrew(style: KitStyle = 'single'): Crew {
  const boxes = createCrew();
  const group = new THREE.Group();
  group.name = 'kit-crew';
  group.add(boxes.group);
  const people: Person[] = [];
  const owned: { dispose(): void }[] = [];
  let supporter = false;
  let disposed = false;
  // The derrickhand: only here while the crew trips by hand.
  const path = derrickPath(style);
  const climber = createDerrickhand(path);
  let derrick: Person | null = null;
  let up = false;
  /** The stand they have a rope on, and the rope. */
  let rope: PipeScene['rope'] = null;
  const ropeMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 1, 5).rotateX(Math.PI / 2), new THREE.MeshLambertMaterial({ color: D.ropeColour }));
  ropeMesh.visible = false;
  group.add(ropeMesh);
  owned.push(ropeMesh.geometry, ropeMesh.material);
  const ropeEnd = new THREE.Vector3();
  const tiedAt = new THREE.Vector3(0.38, path.boardY + 0.55, -path.half - D.standOut);
  let escaping: Runner | null = null;

  const paintHats = (): void => {
    const colours = supporter ? K.colours.supporterHat : K.colours.hat;
    people.forEach((p, i) => {
      for (const m of p.hats) m.color.set(colours[i % colours.length]!);
    });
  };

  void (async () => {
    const base = packUrl();
    const res = await fetch(`${base}crew.json`, { mode: 'cors' });
    if (!res.ok) throw new Error(`no crew pack (${res.status})`);
    const manifest = (await res.json()) as CrewManifest;
    const loader = new GLTFLoader();
    const images = new THREE.TextureLoader();
    images.setCrossOrigin('anonymous');
    const textures = new Map<string, Promise<THREE.Texture>>();
    const texture = (file: string): Promise<THREE.Texture> => {
      if (!textures.has(file)) {
        textures.set(
          file,
          images.loadAsync(`${base}${file}`).then((t) => {
            t.colorSpace = THREE.SRGBColorSpace;
            t.flipY = false;
            owned.push(t);
            return t;
          }),
        );
      }
      return textures.get(file)!;
    };
    const loaded = await Promise.all(
      manifest.hands.map(async (hand) => {
        const gltf = await loadModel(loader, `${base}${hand.glb}`);
        const hats: THREE.MeshLambertMaterial[] = [];
        const meshes: THREE.Mesh[] = [];
        gltf.scene.traverse((o) => {
          if ((o as THREE.Mesh).isMesh) meshes.push(o as THREE.Mesh);
        });
        for (const mesh of meshes) {
          const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          const made = await Promise.all(
            list.map(async (src) => {
              const file = hand.materials[src.name];
              const m = new THREE.MeshLambertMaterial({ name: src.name, ...(file ? { map: await texture(file) } : {}) });
              if (src.name.endsWith('_helmet')) hats.push(m);
              src.dispose();
              owned.push(m);
              return m;
            }),
          );
          mesh.material = Array.isArray(mesh.material) ? made : made[0]!;
          mesh.frustumCulled = false; // skinned: the bounds don't follow the moves
          owned.push(mesh.geometry);
        }
        return person(gltf.scene, cleanClips(gltf.animations), hats);
      }),
    );
    if (disposed) return;
    people.push(...loaded);
    // The people take over from the figures, whose hands they follow.
    boxes.group.removeFromParent();
    for (const p of people) group.add(p.root);
    // The derrickhand: a copy of one of the crew (same meshes and materials,
    // its own skeleton and moves), here only for a trip.
    const model = loaded[D.pack] ?? loaded[0];
    if (model) {
      derrick = person(cloneSkinned(model.root), model.clips, []);
    }
    paintHats();
  })().catch((err: unknown) => {
    console.warn('Flare Stack: the rig v2 crew did not load; keeping the simple figures.', err);
  });

  /** On the rig or off it. Off, they are out of the scene, so nothing is worked out for them. */
  function show(p: Person, yes: boolean): void {
    if (yes === !!p.root.parent) return;
    if (yes) group.add(p.root);
    else p.root.removeFromParent();
  }
  /** With no time gone by (paused, or reduced motion) they only need posing if they were put somewhere else. */
  function pose(p: Person, b: BodyPose, dt: number): void {
    const { x, z, heading } = b.gait;
    if (dt === 0 && p.at?.x === x && p.at.z === z && p.at.heading === heading) return;
    p.at = { x, z, heading };
    p.body.pose(b, dt);
  }
  function run(p: Person, r: Runner, dt: number): void {
    p.at = null;
    p.body.run(r, dt);
  }

  /** The rope from the derrickhand's hands to the stand (tied to the board until they are up there); it goes out and comes back with `hold`. */
  function drawRope(yes: boolean): void {
    ropeMesh.visible = yes && !!rope && rope.hold > 0.02;
    if (!rope || !ropeMesh.visible) return;
    const from = climber.hands ?? tiedAt;
    ropeEnd.copy(from).lerp(ropeMesh.position.fromArray(rope.at), rope.hold);
    ropeMesh.scale.z = from.distanceTo(ropeEnd);
    ropeMesh.position.lerpVectors(from, ropeEnd, 0.5);
    ropeMesh.lookAt(ropeEnd);
  }

  function moveDerrick(p: Person, dt: number, blowout: { crew: CrewMember[]; t: number } | null, still: boolean): void {
    if (!blowout) {
      escaping = null;
      const b = climber.update(up, rope, dt, still);
      show(p, !!b);
      if (b) pose(p, b, dt);
      return;
    }
    const m = blowout.crew.find((c) => c.id === 'derrickhand');
    const to = m ? crewAt(blowout.t, [m])[0]! : null;
    show(p, !!to && !to.off);
    if (!m || !to || to.off) return climber.gone();
    escaping ??= new Runner(m.at, p.root.rotation.y, FLAT);
    escaping.step(to, dt);
    const b = climber.escape(escaping, dt);
    if (b) pose(p, b, dt);
    else run(p, escaping, dt);
  }

  return {
    group,
    positions: () => boxes.positions(),
    holding: () => boxes.holding(),
    update(dt, clock, work, blowout, still) {
      boxes.update(dt, clock, work, blowout, still);
      const step = still ? 0 : dt;
      boxes.hands().forEach((h, i) => {
        const p = people[i];
        if (!p) return;
        show(p, !h.run?.off);
        if (h.run?.off) return;
        if (h.run?.running) run(p, h.run, step);
        else pose(p, h, step);
      });
      if (derrick) moveDerrick(derrick, step, blowout, still);
      drawRope(!blowout);
    },
    board(aloft, on) {
      up = aloft;
      rope = on;
    },
    aloft() {
      const m = derrickEscape(path, climber.s);
      return m && { ...m, at: climber.at ?? m.at };
    },
    setSupporter(yes) {
      supporter = yes;
      boxes.setSupporter(yes);
      paintHats();
    },
    dispose() {
      disposed = true;
      boxes.dispose();
      group.removeFromParent();
      for (const p of people) p.mixer.stopAllAction();
      derrick?.mixer.stopAllAction();
      for (const o of owned) o.dispose();
    },
  };
}
