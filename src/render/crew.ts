// The floor crew in the 3D window: two floorhands and the motorhand, low-poly
// figures built here in code (coveralls with reflective stripes, hard hats,
// boots). They stand at their spots while the pipe turns, step up to the
// rotary table as a stand is nearly drilled down, work the connection or the
// trip there, and clear the rig if the well blows out (the route and timing
// come from src/render/blowout.ts).
//
// Fewer, calmer moves (Kelbo, 21 Dec 2026): a hand walks only the way they
// face (turning on the spot first), eases in and out of each walk, stays at
// the table through a trip instead of going back and forth with each stand,
// and waits a moment before walking back. Where the rig has bought the
// machines, the hands stand back: the iron roughneck sends one floorhand
// clear of its arm, and with the pipe handler nobody works at the table.
//
// Never graphic: the figures only stand, walk and run. Nobody falls or gets
// hurt on screen (Kelbo, 17 Dec 2026).

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import tuning from '../data/tuning/render.json';
import { CREW, crewAt, type CrewMember, type Vec3 } from './blowout';
import { approach } from './pose';

const K = tuning.crew;
const M = K.move;
const FACE_FIRST = (M.faceFirstDeg * Math.PI) / 180;

/** The signed short way from angle `from` to angle `to`, radians. */
function angleTo(from: number, to: number): number {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from));
}

/** `from` turned toward `to` (radians) by at most `step`, the short way round. */
export function turnToward(from: number, to: number, step: number): number {
  return from + approach(0, angleTo(from, to), step);
}

/**
 * What the floor needs from the floorhands this frame (rig.ts works it out
 * from the floor's work, src/render/pose.ts).
 */
export interface FloorJob {
  /** Hands wanted at the table: a connection or a trip by hand is on, or the stand is nearly drilled down. */
  table: boolean;
  /** The slips are set (a hand works them each time they go in or come out). */
  slips: boolean;
  /** The hand tongs are on the pipe: the hands go to the handles. */
  tongs: boolean;
  /** The rig has the iron roughneck: it makes the joints up, and the hand on its side stays clear. */
  roughneck: boolean;
}

/** No work for the floorhands: everyone at their own spot. */
export const NO_JOB: FloorJob = { table: false, slips: false, tongs: false, roughneck: false };

/**
 * Where a hand stands for a job at the table, or null when it isn't theirs
 * (they stay at their own spot). `onTongs`: this job has had them on the
 * hand tongs, and they stay at the handles until it's over rather than
 * stepping back and forth to the slips with each stand.
 */
export function workSpot(m: CrewMember, job: FloorJob, onTongs = job.tongs): Vec3 | null {
  if (!job.table || !m.slipsAt) return null;
  if (job.roughneck && m.clearOfRoughneck) return null;
  return tableSpot(m, onTongs && !job.roughneck);
}

/** Where a hand with work at the table stands: at the tong handles, or the slips. */
function tableSpot(m: CrewMember, onTongs: boolean): Vec3 | null {
  return (onTongs && m.workAt) || m.slipsAt || null;
}

/**
 * The next walking speed (m/s) for a hand `dist` metres from where they're
 * going and facing `off` radians away from it: up to `top`, picking up and
 * slowing at `accel` (so they come to a stop on the spot, not past it), and
 * only once they face roughly the right way.
 */
export function walkSpeed(speed: number, dist: number, off: number, top: number, accel: number, dt: number): number {
  const facing = Math.abs(off) > FACE_FIRST ? 0 : Math.cos(off) ** 2;
  const want = Math.min(top, Math.sqrt(2 * accel * Math.max(0, dist))) * facing;
  return approach(speed, want, accel * dt);
}

/** What one hand is doing, for the people drawn over the figures (rigkit/kitCrew.ts). */
export interface HandState {
  /** Working at the table (the slips going in or out, the tong handles). */
  working: boolean;
  /** Turning on the spot, radians a second (0 when walking or standing). */
  turning: number;
  /** Walking speed, m/s (eased: the walk clip keeps step with it). */
  speed: number;
}

export interface Crew {
  group: THREE.Group;
  /** Where each hand stands now, for the blowout to start their routes from. */
  positions(): Vec3[];
  /**
   * Moves the crew. `job` is what the floor needs from the floorhands (they
   * step up to the table or the tongs); `blowout` is the crew's escape, if
   * the well is lost. `speedUp` is how much Fast or Skip hurry
   * the floor work (stage.ts); the hands hurry between spots too, up to
   * crew.hurryMax times a walk, so they keep up instead of turning round
   * halfway.
   */
  update(dt: number, clock: number, job: FloorJob, blowout: { crew: CrewMember[]; t: number } | null, still: boolean, speedUp: number): void;
  /**
   * Rig v2 only (rigkit/kitCrew.ts): sends the derrickhand up to the monkey
   * board (`aloft`) or back down. `share` is how far up its stand the top
   * drive is (0 at the table, 1 at the top), so they take each stand off the
   * elevators as it comes past the board.
   */
  board?(aloft: boolean, share: number): void;
  /** Rig v2 only: the derrickhand's way off the rig while they're up the derrick or on the way (null when they aren't). */
  aloft?(): CrewMember | null;
  /** Longlight-coloured hard hats for a Supporter (looks only), or the everyday ones. */
  setSupporter(yes: boolean): void;
  dispose(): void;
}

/** A box with one colour painted on its vertices, ready to merge. */
function painted(w: number, h: number, d: number, x: number, y: number, z: number, hex: string): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d).translate(x, y, z).toNonIndexed();
  const c = new THREE.Color(hex);
  const n = g.getAttribute('position').count;
  const colours = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(colours, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  return g;
}

interface Figure {
  root: THREE.Group;
  legs: [THREE.Object3D, THREE.Object3D];
  arms: [THREE.Object3D, THREE.Object3D];
  body: THREE.Object3D;
  pos: THREE.Vector3;
  heading: number;
  phase: number;
  /** Walking speed now, m/s. */
  speed: number;
  /** At the table for this job (kept for leaveAfterS after the work stops). */
  atTable: boolean;
  /** Seconds since the table last needed them. */
  idleFor: number;
  /** This job has had them on the hand tongs. */
  onTongs: boolean;
  /** Seconds left working the slips. */
  workLeft: number;
  state: HandState;
  /** The body geometry and where its hard hat's vertices start (the hat is painted last). */
  bodyGeometry: THREE.BufferGeometry;
  hatFrom: number;
}

/** The figures' own crew, which also says what each hand is doing (for the people drawn over them). */
export interface FigureCrew extends Crew {
  states(): HandState[];
}

export function createCrew(): FigureCrew {
  const group = new THREE.Group();
  group.name = 'crew';
  const owned: { dispose(): void }[] = [];
  const material = new THREE.MeshLambertMaterial({ vertexColors: true });
  owned.push(material);

  const figures: Figure[] = CREW.map((m, i) => {
    const coveralls = K.colours.coveralls[i % K.colours.coveralls.length]!;
    const hat = K.colours.hat[i % K.colours.hat.length]!;
    const stripe = K.colours.stripe;
    // Body: torso with waist and chest stripes, head, hard hat with a brim.
    const bodyParts = [
      painted(0.44, 0.62, 0.26, 0, 1.2, 0, coveralls),
      painted(0.45, 0.05, 0.27, 0, 1.0, 0, stripe),
      painted(0.45, 0.05, 0.27, 0, 1.36, 0, stripe),
      painted(0.2, 0.22, 0.2, 0, 1.62, 0, K.colours.skin),
    ];
    const hatFrom = bodyParts.reduce((n, g) => n + g.getAttribute('position').count, 0);
    // The hard hat and its brim go last, so a Supporter's hat colour can be
    // painted over just these vertices (setSupporter) without a new mesh.
    bodyParts.push(painted(0.24, 0.1, 0.26, 0, 1.77, 0, hat), painted(0.3, 0.025, 0.32, 0, 1.73, 0.02, hat));
    const bodyGeometry = mergeGeometries(bodyParts);
    // A leg hangs from the hip (y 0.9) and an arm from the shoulder (y 1.46).
    const legGeometry = mergeGeometries([painted(0.17, 0.8, 0.2, 0, -0.4, 0, coveralls), painted(0.18, 0.1, 0.28, 0, -0.85, 0.04, K.colours.boots)]);
    const armGeometry = mergeGeometries([painted(0.12, 0.58, 0.14, 0, -0.29, 0, coveralls), painted(0.13, 0.05, 0.15, 0, -0.42, 0, stripe)]);
    owned.push(bodyGeometry, legGeometry, armGeometry);

    const root = new THREE.Group();
    // The upper body bends at the hips (y 0.9), carrying the arms with it.
    bodyGeometry.translate(0, -0.9, 0);
    const body = new THREE.Group();
    body.position.y = 0.9;
    body.add(new THREE.Mesh(bodyGeometry, material));
    const limb = (geometry: THREE.BufferGeometry, x: number, y: number): THREE.Object3D => {
      const pivot = new THREE.Group();
      pivot.position.set(x, y, 0);
      pivot.add(new THREE.Mesh(geometry, material));
      return pivot;
    };
    const legs: [THREE.Object3D, THREE.Object3D] = [limb(legGeometry, -0.11, 0.9), limb(legGeometry, 0.11, 0.9)];
    const arms: [THREE.Object3D, THREE.Object3D] = [limb(armGeometry, -0.29, 0.56), limb(armGeometry, 0.29, 0.56)];
    body.add(...arms);
    root.add(body, ...legs);
    group.add(root);
    const pos = new THREE.Vector3(...m.at);
    // Facing the table from the start.
    const heading = Math.atan2(-pos.x, -pos.z);
    return { root, legs, arms, body, pos, heading, phase: i * 1.7, speed: 0, atTable: false, idleFor: 0, onTongs: false, workLeft: 0, state: { working: false, turning: 0, speed: 0 }, bodyGeometry, hatFrom };
  });

  const target = new THREE.Vector3();
  const states = figures.map((f) => f.state);
  let slipsWere: boolean | null = null;

  function pose(f: Figure, swing: number, lean: number): void {
    f.legs[0].rotation.x = swing;
    f.legs[1].rotation.x = -swing;
    f.arms[0].rotation.x = -swing * 0.9;
    f.arms[1].rotation.x = swing * 0.9;
    f.body.rotation.x = lean;
    f.root.position.copy(f.pos);
    f.root.rotation.y = f.heading;
  }

  return {
    group,
    positions: () => figures.map((f) => [f.pos.x, f.pos.y, f.pos.z] as Vec3),
    states: () => states,
    update(dt, clock, job, blowout, still, speedUp) {
      const pace = Math.min(Math.max(1, speedUp), K.hurryMax);
      if (blowout) {
        const poses = crewAt(blowout.t, blowout.crew);
        poses.forEach((p, i) => {
          const f = figures[i];
          if (!f) return; // the derrickhand (rig v2) draws themselves

          f.root.visible = !p.off;
          f.pos.set(...p.at);
          f.heading = p.heading;
          f.speed = 0;
          f.state.working = false;
          f.state.turning = 0;
          f.state.speed = 0;
          f.phase += dt * 11;
          pose(f, p.running && !still ? Math.sin(f.phase) * 0.75 : 0, p.running ? 0.18 : 0);
        });
        return;
      }
      // The slips going in or coming out: the hands at the slips work them.
      const slipsMoved = slipsWere !== null && job.slips !== slipsWere;
      slipsWere = job.slips;
      figures.forEach((f, i) => {
        const m = CREW[i]!;
        f.root.visible = true;
        // Stay at the table through the job, and a moment after it, so a
        // trip or back-to-back connections don't send them to and fro.
        const wanted = workSpot(m, job) !== null;
        f.idleFor = wanted ? 0 : f.idleFor + dt * pace;
        if (wanted) f.atTable = true;
        else if (f.idleFor >= M.leaveAfterS || still) f.atTable = false;
        if (!f.atTable) f.onTongs = false;
        else if (job.tongs && !job.roughneck) f.onTongs = true;
        const spot = f.atTable ? tableSpot(m, f.onTongs) : null;
        target.set(...(spot ?? m.at));
        if (spot && slipsMoved && !f.onTongs) f.workLeft = M.workS;
        f.workLeft = Math.max(0, f.workLeft - dt);
        f.state.working = !!spot && (f.workLeft > 0 || (f.onTongs && job.tongs));
        const dx = target.x - f.pos.x;
        const dz = target.z - f.pos.z;
        const dist = Math.hypot(dx, dz);
        const before = f.heading;
        if (still || dist < 0.01) {
          f.pos.copy(target);
          f.speed = 0;
          f.state.speed = 0;
          // Face the table (turning to it, not snapping round), with a small idle sway.
          const toTable = Math.atan2(-f.pos.x, -f.pos.z);
          f.heading = still ? toTable : turnToward(f.heading, toTable, M.turnRadS * dt);
          f.state.turning = still || dt <= 0 ? 0 : angleTo(before, f.heading) / dt;
          const lean = f.state.working ? 0.35 + Math.sin(clock * 2.2 + f.phase) * 0.08 : 0;
          pose(f, 0, still ? 0 : lean + Math.sin(clock * 0.7 + f.phase) * 0.02);
          return;
        }
        // Turn toward the spot, and walk only once roughly facing it.
        const want = Math.atan2(dx, dz);
        f.heading = turnToward(f.heading, want, M.turnRadS * pace * dt);
        f.speed = walkSpeed(f.speed, dist, angleTo(f.heading, want), M.walkMps * pace, M.accelMps2 * pace * pace, dt);
        const step = Math.min(dist, f.speed * dt);
        f.pos.x += (dx / dist) * step;
        f.pos.z += (dz / dist) * step;
        f.state.speed = f.speed;
        f.state.turning = f.speed < 0.05 && dt > 0 ? angleTo(before, f.heading) / dt : 0;
        // The box figures' stride follows the ground they cover.
        f.phase += step * 5;
        pose(f, Math.sin(f.phase) * 0.4 * Math.min(1, f.speed / 0.6), 0.04);
      });
    },
    setSupporter(yes) {
      const hats = yes ? K.colours.supporterHat : K.colours.hat;
      const c = new THREE.Color();
      figures.forEach((f, i) => {
        c.set(hats[i % hats.length]!);
        const colours = f.bodyGeometry.getAttribute('color') as THREE.BufferAttribute;
        for (let v = f.hatFrom; v < colours.count; v++) colours.setXYZ(v, c.r, c.g, c.b);
        colours.needsUpdate = true;
      });
    },
    dispose() {
      group.removeFromParent();
      for (const o of owned) o.dispose();
    },
  };
}
