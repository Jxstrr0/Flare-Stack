// Crew v2: the floor crew as Microsoft Rocketbox people (MIT; Kelbo's pick,
// 19 Dec 2026), shown with rig v2 (the default). Built and packed by
// tools/blender/rigkit/crew.py and scripts/rigkit-pack.mjs --crew; the pack
// lives on the studio's assets host (kit-packs.json says which folder).
//
// The first crew (crew.ts) still decides where everyone goes: this wraps
// it, lets it move its box figures as before (spots, connections, the
// blowout escape), and puts a real person where each box figure is, playing
// the move that fits: idle (now and then a look about), work at the table,
// walk, or run. Until the people have loaded, and if they never do, the
// box figures show instead.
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
import { crewAt, pathLength, type CrewMember, type Vec3 } from '../blowout';
import { createCrew, turnToward, walkSpeed, type Crew } from '../crew';
import { approach } from '../pose';
import { loadModel } from './pack';
import { kitSizes, rampRun, type KitStyle } from './style';

const K = tuning.crew;
const D = K.derrickhand;

interface CrewManifest {
  version: number;
  hands: { id: string; glb: string; triangles: number; clips: string[]; materials: Record<string, string> }[];
}

type Move = 'idle' | 'look' | 'work' | 'walk' | 'run';

interface Person {
  root: THREE.Object3D;
  mixer: THREE.AnimationMixer;
  actions: Partial<Record<Move, THREE.AnimationAction>>;
  playing: Move | null;
  hats: THREE.MeshLambertMaterial[];
  /** How fast each clip carried the body along as recorded, m/s (stripDrift): the walk and run play faster or slower to match. */
  recorded: Partial<Record<Move, number>>;
  /** Where the figure was last frame (null until the first), for how fast they walk. */
  last: THREE.Vector3 | null;
  /** Seconds until the next look about, when idle. */
  lookIn: number;
}

/** Walking speed above which a hand runs instead (m/s): the blowout escape. */
const RUN_ABOVE = 2.2;
/** How fast one move blends into the next, seconds. */
const BLEND = 0.25;
/** How fast the derrickhand turns on their own path, radians a second (the floor crew turn in crew.ts). */
const DERRICK_TURN = 6;

/**
 * The clip speed for a move at `speed` m/s, when the clip was recorded
 * going `recordedMps`: walking and running keep step with the ground, the
 * rest play as recorded.
 */
export function clipRate(move: Move, speed: number, recordedMps: number | undefined): number {
  if ((move !== 'walk' && move !== 'run') || !recordedMps) return 1;
  return Math.min(2.5, Math.max(0.3, speed / recordedMps));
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

export function packUrl(): string {
  return `${packs.base}${packs.crew}/`;
}

/** Below this speed a walking hand has stopped (m/s); they start walking above twice it, so the clip doesn't flicker at the ends of a walk. */
const STOP_BELOW = 0.06;
/** Turning on the spot faster than this (radians a second), a standing hand steps round instead of swivelling on their heels. */
const STEP_ROUND = 1.2;

/**
 * Which move a hand should play: from how fast they go (`walking`: they
 * were walking last frame), whether they're working, and how fast they turn
 * on the spot (stepping round plays the walk, slowly).
 */
export function moveFor(speed: number, working: boolean, walking = false, turning = 0): Move {
  if (speed > RUN_ABOVE) return 'run';
  if (speed > (walking ? STOP_BELOW : STOP_BELOW * 2)) return 'walk';
  if (Math.abs(turning) > STEP_ROUND) return 'walk';
  return working ? 'work' : 'idle';
}

/** The walk clip's speed while stepping round on the spot (a turn of `turning` radians a second). */
function stepRoundRate(turning: number): number {
  return Math.min(1, 0.35 + Math.abs(turning) * 0.12);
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

/** The derrickhand's way up to the monkey board on one rig style (kit.json, land.py). */
export function derrickPath(style: KitStyle): DerrickPath {
  const k = kitSizes(style);
  const ground = -k.floorHeight;
  const y = k.rackingBoardY;
  const half = k.mastBaseHalf + (k.mastTopHalf - k.mastBaseHalf) * (y / k.mastHeight);
  const lx = -k.mastBaseHalf + D.ladder[0]!;
  const lz = -k.mastBaseHalf + D.ladder[1]!;
  const points: Vec3[] = [
    [D.offAt[0]!, ground, D.offAt[1]!],
    [0, ground + 1, -5.2 - rampRun(style)], // the catwalk's far end
    [0, -0.2, -5.2], // the top of the V-door ramp
    [lx, 0, lz], // the ladder's foot
    [lx, y, lz], // off the ladder onto the board
    [-half - 0.3, y, -half + 0.1], // along the belly board
    [0, y, -half - D.standOut], // the derrickhand's stand
  ];
  return { points, ladder: 3, boardY: y, half, ground };
}

function segLength(a: Vec3, b: Vec3): number {
  return Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
}

/** Where along the path `s` metres is, and which segment that's on. */
function onPath(points: Vec3[], s: number): { at: Vec3; seg: number } {
  let left = Math.max(0, s);
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!;
    const b = points[i]!;
    const len = segLength(a, b);
    if (left <= len && len > 0) {
      const f = left / len;
      return { at: [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f], seg: i - 1 };
    }
    left -= len;
  }
  return { at: [...points[points.length - 1]!] as Vec3, seg: points.length - 2 };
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
  const { at, seg } = onPath(path.points, s);
  const { half, boardY: y, ground } = path;
  let route: Vec3[];
  if (s >= total - 0.01 || seg >= path.ladder + 1) {
    route = [
      [-half - 0.3, y, -half + 0.1],
      [-half - 0.6, y, -half - 0.3], // clip on under the line
      [D.geronimoFoot[0]!, ground, D.geronimoFoot[1]!],
      [D.runOff[0]!, ground, D.runOff[1]!],
    ];
  } else {
    route = path.points.slice(0, seg + 1).reverse();
  }
  return { id: 'derrickhand', at, reactS: D.reactS, route };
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
  // The derrickhand: their path for this rig, how far up it they are (m), where they're headed.
  const path = derrickPath(style);
  const total = pathLength(path.points);
  let derrick: Person | null = null;
  let up = false;
  let topShare = 0;
  let s = 0;
  let derrickSpeed = 0;
  let racking = 0;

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
        const mixer = new THREE.AnimationMixer(gltf.scene);
        const actions: Person['actions'] = {};
        const recorded: Person['recorded'] = {};
        for (const clip of gltf.animations) {
          recorded[clip.name as Move] = stripDrift(clip);
          actions[clip.name as Move] = mixer.clipAction(clip);
        }
        return { root: gltf.scene, mixer, actions, playing: null, hats, recorded, last: null, lookIn: 6 + Math.random() * 10 } as Person;
      }),
    );
    if (disposed) return;
    people.push(...loaded);
    for (const p of people) group.add(p.root);
    // The derrickhand: a copy of one of the crew (same meshes and materials,
    // its own skeleton and moves), hidden until a trip.
    const model = loaded[D.pack] ?? loaded[0];
    if (model) {
      const root = cloneSkinned(model.root);
      root.visible = false;
      const mixer = new THREE.AnimationMixer(root);
      const actions: Person['actions'] = {};
      for (const [name, action] of Object.entries(model.actions)) actions[name as Move] = mixer.clipAction(action.getClip());
      derrick = { root, mixer, actions, playing: null, hats: [], recorded: model.recorded, last: null, lookIn: 0 };
      group.add(root);
    }
    paintHats();
    boxes.group.visible = false;
  })().catch((err: unknown) => {
    console.warn('Flare Stack: the rig v2 crew did not load; keeping the simple figures.', err);
  });

  function play(p: Person, move: Move, rate = 1): void {
    const now = p.playing ? p.actions[p.playing] : undefined;
    if (p.playing === move) {
      if (now) now.timeScale = rate;
      return;
    }
    const next = p.actions[move] ?? p.actions.idle;
    if (!next) return;
    next.reset().setLoop(move === 'look' ? THREE.LoopOnce : THREE.LoopRepeat, Infinity).play();
    next.timeScale = rate;
    // The look about plays once and holds its last pose, so it hands back to
    // idle by blending from that pose rather than from the model's rest pose.
    next.clampWhenFinished = move === 'look';
    if (now && now !== next) now.crossFadeTo(next, BLEND, false);
    p.playing = move;
  }

  /** Faces the derrickhand toward `want` (radians), turning rather than snapping round; at once when `still`. */
  function face(p: Person, want: number, dt: number, still: boolean): void {
    p.root.rotation.y = still ? want : turnToward(p.root.rotation.y, want, DERRICK_TURN * dt);
  }

  const spot = new THREE.Vector3();

  function moveDerrick(p: Person, dt: number, blowout: { crew: CrewMember[]; t: number } | null, still: boolean): void {
    const was = p.root.position.clone();
    let move: Move;
    let rate = 1;
    if (blowout) {
      const m = blowout.crew.find((c) => c.id === 'derrickhand');
      const pose = m ? crewAt(blowout.t, [m])[0]! : null;
      p.root.visible = !!pose && !pose.off;
      if (!pose || pose.off) return;
      s = 0; // off the rig once it's over
      p.root.position.set(...pose.at);
      face(p, pose.heading, dt, still);
      // Down the ladder or the escape line: holding on, not running.
      const dy = Math.abs(p.root.position.y - was.y);
      const flat = Math.hypot(p.root.position.x - was.x, p.root.position.z - was.z);
      move = !pose.running ? 'idle' : dy > flat * 0.5 ? 'idle' : 'run';
      if (move === 'run' && dt > 0) rate = clipRate('run', flat / dt, p.recorded.run);
    } else {
      // Up the path while the crew trips by hand, back down and off after.
      const target = up ? total : 0;
      if (still) s = target;
      else {
        // Picking up and slowing down at the ends, like the floor crew (crew.ts walkSpeed).
        const { seg } = onPath(path.points, s);
        const top = seg === path.ladder ? D.climbMPerS : D.walkMPerS;
        derrickSpeed = walkSpeed(derrickSpeed, Math.abs(target - s), 0, top, K.move.accelMps2, dt);
        s = approach(s, target, derrickSpeed * dt);
      }
      p.root.visible = s > 0;
      if (s <= 0) return;
      const { at, seg } = onPath(path.points, s);
      spot.set(...at);
      const onBoard = s >= total - 0.01;
      if (onBoard) {
        // At the stand: facing the pipe to take the stand off the elevators
        // as they come up past the board, then a step to the fingers.
        const toFingers = topShare > 0.85 ? 0 : 1;
        racking += (toFingers - racking) * Math.min(1, dt * 3);
        if (still) racking = toFingers;
        spot.x -= racking * D.rackStepM;
        p.root.rotation.y = racking * -Math.PI / 2; // racking eases already
      } else if (seg === path.ladder) {
        face(p, Math.PI / 2, dt, still); // facing the ladder
      } else {
        const a = path.points[seg]!;
        const b = path.points[seg + 1]!;
        const sign = up ? 1 : -1;
        face(p, Math.atan2((b[0] - a[0]) * sign, (b[2] - a[2]) * sign), dt, still);
      }
      p.root.position.copy(spot);
      move = onBoard ? 'work' : 'walk';
      // On the ladder the steps slow to the climb, one rung at a time, instead of a brisk walk.
      rate = onBoard ? 1 : clipRate('walk', derrickSpeed, p.recorded.walk);
    }
    play(p, move, rate);
    if (!still) p.mixer.update(dt);
  }

  return {
    group,
    positions: () => boxes.positions(),
    update(dt, clock, work, blowout, still, speedUp) {
      boxes.update(dt, clock, work, blowout, still, speedUp);
      if (!people.length) return;
      const roots = boxes.group.children;
      const hands = boxes.states();
      people.forEach((p, i) => {
        const box = roots[i];
        if (!box) return;
        p.root.visible = box.visible;
        // The crew's own eased walking speed; in a blowout, how far they ran this frame.
        const ran = dt > 0 && p.last ? p.last.distanceTo(box.position) / dt : 0;
        (p.last ??= new THREE.Vector3()).copy(box.position);
        p.root.position.copy(box.position);
        p.root.rotation.y = box.rotation.y; // the box turns smoothly (crew.ts)
        const hand = hands[i];
        const speed = blowout ? ran : (hand?.speed ?? 0);
        const turning = hand?.turning ?? 0;
        let move = blowout ? (speed > 0.15 ? 'run' : 'idle') : moveFor(speed, !!hand?.working, p.playing === 'walk', turning);
        // Idle hands look about now and then.
        if (move === 'idle') {
          p.lookIn -= dt;
          if (p.playing === 'look' && p.actions.look?.isRunning()) move = 'look';
          else if (p.lookIn <= 0) {
            move = 'look';
            p.lookIn = 8 + Math.random() * 14;
          }
        }
        // Stepping round on the spot (crew.ts only reports a turn while the hand stands).
        const rate = move === 'walk' && turning ? stepRoundRate(turning) : clipRate(move, speed, p.recorded[move]);
        play(p, move, rate);
        // Paused (or reduced motion): hold the pose.
        if (!still) p.mixer.update(dt);
      });
      if (derrick) moveDerrick(derrick, dt, blowout, still);
    },
    board(aloft, share) {
      up = aloft;
      topShare = share;
    },
    aloft: () => derrickEscape(path, s),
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
