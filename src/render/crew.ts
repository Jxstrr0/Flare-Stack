// The floor crew in the 3D window: two floorhands and the motorhand, low-poly
// figures built here in code (coveralls with reflective stripes, hard hats,
// boots). They stand at their spots while the pipe turns, step in to the
// rotary table for a connection, and clear the rig if the well blows out
// (the route and timing come from src/render/blowout.ts).
//
// Never graphic: the figures only stand, walk and run. Nobody falls or gets
// hurt on screen (Kelbo, 17 Dec 2026).

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import tuning from '../data/tuning/render.json';
import { CREW, crewAt, type CrewMember, type Vec3 } from './blowout';
import { approach } from './pose';

const K = tuning.crew;
/** A hand's walking pace, m/s (rigkit/kitCrew.ts plays its walk clip at this speed as recorded). */
export const WALK_MPS = 1.4;
/** How fast a hand turns to face a new way, radians a second (half a turn in about half a second). */
const TURN = 6;

/** `from` turned toward `to` (radians) by at most `step`, the short way round. */
export function turnToward(from: number, to: number, step: number): number {
  return from + approach(0, Math.atan2(Math.sin(to - from), Math.cos(to - from)), step);
}

/**
 * What the floorhands are doing: nothing to do (at their spots), the slips
 * (at the table: setting them, pulling them, standing by while the top drive
 * climbs or the iron roughneck works), or the hand tongs (at the handles).
 */
export type CrewWork = 'none' | 'slips' | 'tongs';

/** Where a hand stands for a piece of work, or null when it isn't theirs (they stay at their own spot). */
export function workSpot(m: CrewMember, work: CrewWork): Vec3 | null {
  if (work === 'tongs' && m.workAt) return m.workAt;
  if (work !== 'none' && m.slipsAt) return m.slipsAt;
  return null;
}

export interface Crew {
  group: THREE.Group;
  /** Where each hand stands now, for the blowout to start their routes from. */
  positions(): Vec3[];
  /**
   * Moves the crew. `work` is what the floorhands are doing at a connection
   * or trip (they step in to the table or the tongs); `blowout` is the crew's
   * escape, if the well is lost. `speedUp` is how much Fast or Skip hurry
   * the floor work (stage.ts); the hands hurry between spots too, up to
   * crew.hurryMax times a walk, so they keep up instead of turning round
   * halfway.
   */
  update(dt: number, clock: number, work: CrewWork, blowout: { crew: CrewMember[]; t: number } | null, still: boolean, speedUp: number): void;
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
  /** The body geometry and where its hard hat's vertices start (the hat is painted last). */
  bodyGeometry: THREE.BufferGeometry;
  hatFrom: number;
}

export function createCrew(): Crew {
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
    return { root, legs, arms, body, pos, heading: Math.PI, phase: i * 1.7, bodyGeometry, hatFrom };
  });

  const target = new THREE.Vector3();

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
    update(dt, clock, work, blowout, still, speedUp) {
      const pace = Math.min(Math.max(1, speedUp), K.hurryMax);
      if (blowout) {
        const poses = crewAt(blowout.t, blowout.crew);
        poses.forEach((p, i) => {
          const f = figures[i];
          if (!f) return; // the derrickhand (rig v2) draws themselves

          f.root.visible = !p.off;
          f.pos.set(...p.at);
          f.heading = p.heading;
          f.phase += dt * 11;
          pose(f, p.running && !still ? Math.sin(f.phase) * 0.75 : 0, p.running ? 0.18 : 0);
        });
        return;
      }
      figures.forEach((f, i) => {
        const m = CREW[i]!;
        f.root.visible = true;
        const spot = workSpot(m, work);
        const busy = spot !== null;
        target.set(...(spot ?? m.at));
        const away = target.distanceTo(f.pos);
        if (still || away < 0.02) {
          f.pos.copy(target);
          // Face the table (turning to it, not snapping round), with a small idle sway.
          const toTable = Math.atan2(-f.pos.x, -f.pos.z);
          f.heading = still ? toTable : turnToward(f.heading, toTable, TURN * dt);
          const lean = busy ? 0.35 + Math.sin(clock * 2.2 + f.phase) * 0.08 : 0;
          pose(f, 0, still ? 0 : lean + Math.sin(clock * 0.7 + f.phase) * 0.02);
          return;
        }
        const step = Math.min(away, WALK_MPS * pace * dt);
        f.heading = turnToward(f.heading, Math.atan2(target.x - f.pos.x, target.z - f.pos.z), TURN * dt);
        f.pos.addScaledVector(target.sub(f.pos).normalize(), step);
        f.phase += dt * 7 * pace;
        pose(f, Math.sin(f.phase) * 0.4, 0.04);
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
