// Rig move day by road (move.ts): the rig is laid down, trucked to the next
// lease and stood back up.
//
// How a land rig really does it, and how it goes here:
//
//   - the pipe is laid down, the guys, the ramp and the catwalk come off, and
//     the crown stand is set out past the V-door;
//   - the mast is lowered over the V-door side on the pins of its V-door
//     legs, and comes to rest on the stand;
//   - the base boxes, the shacks and the tanks go out on step decks; the mast
//     goes as its own trailer, between a tractor and a bogie;
//   - at the new lease it is raised the same way, pinned, and rigged up.
//
// This file puts everything where the running order (plan.ts) says. The
// baked rig is moved in parts (parts.ts), the trucks are trucks.ts, and the
// stand, the raising rams and the road are built here.

import * as THREE from 'three';
import tuning from '../../data/tuning/move.json';
import { countryOf, heightAt } from '../landscape';
import { createPlume, type PlumeLook } from '../plume';
import { box, place, plate, rod, type MachineKit } from '../machine';
import { kitSizes, mastHalfAt, type KitStyle } from '../rigkit/style';
import type { MoveLook, RigMove } from './move';
import { GONE, HERE, PARTS, partOf, type Part } from './parts';
import { mastDeg, moveCamera, shotAt, type ShotName } from './plan';
import { BOGIE, STEP_DECK, createTrucks, type Road, type Truck } from './trucks';

const T = tuning;
const DEG = Math.PI / 180;

/** What rides on a step deck: its parts, its middle on the lease, how long it is, how high its foot is over the pad and, if it goes in sections, the lowest and highest of this one. */
interface Load {
  parts: Part[];
  x: number;
  z: number;
  longM: number;
  footM: number;
  keep?: THREE.Vector2;
}

const snowy = new THREE.Color('#ffffff');

export function createRoadMove(kit: MachineKit, style: KitStyle, region: string | null, small: boolean): RigMove {
  const K = kitSizes(style);
  const ground = -K.floorHeight;
  const single = kitSizes('single');
  const grow = K.mastHeight / single.mastHeight;
  const half = (y: number): number => mastHalfAt(style, y);
  const group = new THREE.Group();
  group.name = 'rig-move';
  const owned: { dispose(): void }[] = [];

  // --- The crown stand: two trestles and a timbered beam the V-door legs come down on.
  const hinge = new THREE.Vector3(0, T.mast.pinY, -half(0));
  const standAt = T.mast.standShare * K.mastHeight;
  const standZ = hinge.z - standAt;
  /** The underside of the V-door legs there, with the mast lying level. */
  const standY = hinge.y + (half(0) - half(standAt)) - 0.14;
  const standHigh = standY - ground;
  const reach = half(standAt);
  const bevel = small ? 0 : undefined;
  const steel = (w: number, h: number, d: number, x: number, y: number, z: number, s: 'yellow' | 'steelDark' | 'brass' = 'yellow', turn: [number, number, number] = [0, 0, 0]): THREE.BufferGeometry => place(box(w, h, d, bevel), s, { at: [x, y, z], turn, worn: 0.25 });
  const stand: THREE.BufferGeometry[] = [steel(reach * 2 + 1.2, 0.34, 0.4, 0, standHigh - 0.35, 0), steel(reach * 2 + 1, 0.18, 0.46, 0, standHigh - 0.09, 0, 'brass')];
  const splay = 0.9 + standHigh * 0.12;
  for (const x of [-reach, reach]) {
    const legHigh = standHigh - 0.5;
    const long = Math.hypot(legHigh, splay);
    for (const s of [-1, 1]) stand.push(steel(0.2, long, 0.2, x, 0.1 + legHigh / 2, (s * splay) / 2, 'yellow', [-s * Math.atan2(splay, legHigh), 0, 0]));
    stand.push(steel(0.16, 0.16, splay * 1.1, x, 0.1 + legHigh * 0.45, 0), steel(0.6, 0.12, splay * 2 + 0.9, x, 0.06, 0, 'steelDark'));
  }
  const braceLong = Math.hypot(reach * 2, standHigh * 0.7);
  for (const s of [-1, 1]) stand.push(steel(braceLong, 0.1, 0.1, 0, standHigh * 0.48, s * 0.12, 'yellow', [0, 0, s * Math.atan2(standHigh * 0.7, reach * 2)]));
  for (const g of stand) g.translate(0, ground, standZ);

  // --- The raising rams: a pair of three-stage cylinders from skids on the pad to lugs on the V-door legs.
  const h = K.floorHeight;
  const lugY = T.mast.lugShare * h;
  // Far enough out that a ram standing its longest clears the edge of the floor.
  const share = h / (h + lugY);
  const footZ = (-K.floorHalf - 0.75 + share * half(lugY)) / (1 - share);
  const foot = new THREE.Vector3(0, ground + 0.55, footZ);
  const lugX = half(lugY) + 0.02;
  for (const s of [-1, 1]) {
    stand.push(
      place(box(1.1, 0.14, 3.2, bevel), 'steelDark', { at: [s * lugX, ground + 0.07, footZ], worn: 0.4 }),
      ...[-0.26, 0.26].map((dx) => place(plate([[-0.5, 0.1], [0.5, 0.1], [0.16, 0.72], [-0.16, 0.72]], 0.08), 'yellow', { at: [s * lugX + dx, ground, footZ], turn: [0, Math.PI / 2, 0], worn: 0.3 })),
      place(rod(0.09, 0.7, 8), 'bright', { at: [s * lugX, foot.y, footZ], turn: [0, 0, Math.PI / 2] }),
    );
  }
  // The power pack that drives them, and its hoses.
  stand.push(
    place(box(1.3, 0.95, 1.9, bevel), 'blue', { at: [lugX + 2.6, ground + 0.62, footZ], worn: 0.2 }),
    place(box(1.4, 0.14, 2.1, 0), 'steelDark', { at: [lugX + 2.6, ground + 0.08, footZ] }),
    place(rod(0.05, 0.7, 6), 'steelDark', { at: [lugX + 2.9, ground + 1.4, footZ - 0.5] }),
    ...[-1, 1].map((s) => place(rod(0.035, 0.1, 5), 'rubber', { at: [s * lugX, ground + 0.03, footZ + 0.4] })),
    place(box(lugX * 2 + 2, 0.05, 0.08, 0), 'rubber', { at: [1, ground + 0.03, footZ + 0.35] }),
  );
  const fixed = kit.mesh(stand);
  const longest = Math.hypot(hinge.z + (half(0) - half(lugY)) - footZ, lugY - foot.y);
  const lugLying = new THREE.Vector3(0, hinge.y + (half(0) - half(lugY)), hinge.z - lugY + hinge.y);
  const shortest = lugLying.distanceTo(foot);
  const stages = 3;
  const stageLong = shortest - 0.25;
  /** Each stage slides out of the one before; built along y from its own foot. */
  const rams = Array.from({ length: stages }, (_, i) => {
    const r = 0.21 - i * 0.045;
    const n = small ? 8 : 14;
    const m = kit.mesh(
      [-1, 1].flatMap((s) => [
        place(rod(r, stageLong, n), i === 0 ? 'yellow' : 'bright', { at: [s * lugX, stageLong / 2, 0], worn: i === 0 ? 0.1 : 0.8 }),
        place(rod(r + 0.03, 0.14, n), 'steelDark', { at: [s * lugX, stageLong - 0.06, 0] }),
        ...(i === stages - 1 ? [place(box(0.26, 0.34, 0.26, bevel), 'steelDark', { at: [s * lugX, stageLong + 0.12, 0] })] : []),
      ]),
    );
    m.frustumCulled = false;
    return m;
  });
  const standing = new THREE.Group();
  standing.add(fixed, ...rams);
  group.add(standing);

  // --- The trucks and what they carry.
  const base = K.floorHalf - 0.9;
  const boxLong = K.floorHalf * 2 + 1;
  /** A tall base goes in two tiers, cut through the belt of beams between them. */
  const belt = h > T.convoy.boxM ? ground / 2 : null;
  const LOADS: Load[] = [
    { parts: ['baseLeft'], x: -base, z: 0, longM: boxLong, footM: 0, ...(belt ? { keep: new THREE.Vector2(ground - 1, belt + 0.2) } : {}) },
    { parts: ['officeShack'], x: 17, z: 8, longM: 11, footM: 0.1 },
    { parts: ['baseRight'], x: base, z: 0, longM: boxLong, footM: belt ? belt - 0.2 - ground : 0, ...(belt ? { keep: new THREE.Vector2(belt - 0.2, 1) } : {}) },
    { parts: ['changeShack'], x: 17, z: 22, longM: 11, footM: 0.1 },
  ];
  /** A tall mast goes in sections too, parted just under a row of girts: its crown end leads the way. */
  const mastFrom = K.mastHeight > T.convoy.mastM ? Math.floor((K.mastHeight - T.convoy.mastM) / K.mastPanel) * K.mastPanel - 0.3 : 0;
  const trucks = createTrucks(kit, 5, half(0), small);
  group.add(trucks.group);
  /** The mast from standing on the floor to lying on its truck: the V-door legs level on the bolsters, its foot at the tractor. */
  const FRONT = mastFrom + 1.35;
  const taper = Math.atan2(half(0) - half(K.mastHeight), K.mastHeight);
  const onTruck = new THREE.Matrix4()
    .makeTranslation(0, BOGIE.bolsterY + 0.13, 0)
    .multiply(new THREE.Matrix4().makeRotationX(-taper))
    .multiply(new THREE.Matrix4().makeBasis(new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, -1), new THREE.Vector3(0, 1, 0)))
    .multiply(new THREE.Matrix4().makeTranslation(0, -FRONT, half(FRONT)));
  const bogieM = T.convoy.bogieShare * (K.mastHeight - mastFrom) - 1.35;
  const hauled = { bogieM, half: [half(FRONT), half(bogieM + FRONT)] as const };

  // --- The road between leases: a graded gravel road, up out of its ditches, over the region's own hills.
  const country = countryOf(region);
  const V = T.convoy;
  const [px, pz] = V.roadAt as [number, number];
  const far = Math.hypot(px, pz);
  /** Toward the lease from the road, and the way the convoy goes. */
  const [inX, inZ] = [-px / far, -pz / far];
  const [goX, goZ] = [inZ, -inX];
  const levels = new Map<number, number>();
  const level = (k: number): number => {
    let y = levels.get(k);
    if (y === undefined) {
      y = 0;
      for (const d of [-V.halfM, 0, V.halfM]) y = Math.max(y, country ? heightAt(country, px + goX * k * 8 + inX * d, pz + goZ * k * 8 + inZ * d) : 0);
      levels.set(k, y);
    }
    return y;
  };
  /** The graded height `s` metres along: the land's, with its bumps taken out. */
  const graded = (s: number): number => {
    let sum = 0;
    let all = 0;
    const at = s / 8;
    for (let k = Math.floor(at) - 4; k <= Math.floor(at) + 5; k++) {
      const w = Math.max(0, 1 - Math.abs(k - at) / 4.5) ** 2;
      sum += level(k) * w;
      all += w;
    }
    return ground + sum / all + V.upM;
  };
  const highway: Road = (s, out) => out.set(px + goX * s, graded(s), pz + goZ * s);
  const roadGeometry = new THREE.BufferGeometry();
  {
    // Across it: ditch, shoulder, wheel tracks and the gravel between them. [across, down, shade]
    const line: [number, number, number][] = [[-V.halfM - 5, -V.upM - 1.6, 0.8], [-V.halfM, -0.1, 0.92], [-3.3, 0, 1.06], [-2.9, 0, 0.5], [-1.9, 0, 0.5], [-1.5, 0, 1.05], [1.5, 0, 1.05], [1.9, 0, 0.5], [2.9, 0, 0.5], [3.3, 0, 1.06], [V.halfM, -0.1, 0.92], [V.halfM + 5, -V.upM - 1.6, 0.8]];
    const at: number[] = [];
    const shade: number[] = [];
    const index: number[] = [];
    const n = Math.ceil(V.roadLongM / 4);
    for (let i = 0; i <= n; i++) {
      const s = (i - n / 2) * 4;
      const y = graded(s);
      line.forEach(([d, down, c], j) => {
        at.push(px + goX * s - inX * d, y + down, pz + goZ * s - inZ * d);
        const mottle = 0.95 + 0.1 * Math.abs(Math.sin(i * 12.9898 + j * 78.233) % 1);
        shade.push(c * mottle, c * mottle, c * mottle);
        if (i > 0 && j > 0) {
          const [a, b, c2, d2] = [(i - 1) * line.length + j - 1, (i - 1) * line.length + j, i * line.length + j - 1, i * line.length + j];
          index.push(a, b, c2, b, d2, c2);
        }
      });
    }
    roadGeometry.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
    roadGeometry.setAttribute('color', new THREE.Float32BufferAttribute(shade, 3));
    roadGeometry.setIndex(index);
    roadGeometry.computeVertexNormals();
  }
  const roadPaint = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const road = new THREE.Mesh(roadGeometry, roadPaint);
  road.visible = false;
  group.add(road);
  owned.push(roadGeometry, roadPaint);
  const gravel = new THREE.Color('#a59a88');
  /** Dust off the drive wheels of every truck on the road, or snow in winter, left hanging behind them. */
  const wheelsAt = [0, ...[0, 1, 2].map((i) => -bogieM - 22 - i * V.gapM)].flatMap((s, i) => [s, s - (i === 0 ? bogieM : 12)]);
  const dust = createPlume(wheelsAt.flatMap((s) => [-1, 1].map((d) => ({ x: goX * s + inX * d, y: 0.25, z: goZ * s + inZ * d }))), { ...(T.dust as unknown as PlumeLook), puffs: small ? 8 : 14 }, 7301);
  const dustLit = new THREE.Color();
  const dry = new THREE.Color(T.dust.dry);
  group.add(dust.mesh);
  owned.push(dust);
  /** Out of the lease: straight down its road. */
  const leaseRoad: Road = (s, out) => out.set(s, ground, 6);

  // --- Every frame.
  const parts = PARTS.map(() => new THREE.Matrix4());
  const set = (part: Part, m: THREE.Matrix4): void => void parts[PARTS.indexOf(part)]!.copy(m);
  const keep: (THREE.Vector2 | undefined)[] = PARTS.map(() => undefined);
  const mastSection = mastFrom > 0 ? new THREE.Vector2(mastFrom, 1e3) : undefined;
  const mast = new THREE.Matrix4();
  const lug = new THREE.Vector3();
  const m1 = new THREE.Matrix4();
  let now: { name: ShotName; deg: number } = { name: 'stand', deg: 0 };

  /** Leans the mast over the V-door on its pins, and holds the rams to it. */
  function lean(deg: number): void {
    mast.makeTranslation(hinge.x, hinge.y, hinge.z).multiply(m1.makeRotationX(-deg * DEG)).multiply(m1.makeTranslation(-hinge.x, -hinge.y, -hinge.z));
    lug.set(0, lugY, -half(lugY) - 0.05).applyMatrix4(mast);
    const long = lug.distanceTo(foot);
    const tilt = Math.atan2(lug.z - foot.z, lug.y - foot.y);
    const out = (Math.min(long, longest + 1) - stageLong - 0.12) / (stages - 1);
    rams.forEach((r, i) => {
      r.position.copy(foot).add(lug.clone().sub(foot).normalize().multiplyScalar(out * i));
      r.rotation.x = tilt;
    });
  }

  /** Puts the loads on their trucks, wherever those are. */
  function haul(way: Road, line: readonly (Truck & { load: Load | 'mast' })[], time: number): void {
    const frames = trucks.place(way, line, time);
    line.forEach(({ load }, i) => {
      if (load === 'mast') {
        mast.copy(frames[i]!).multiply(onTruck);
        set('mast', mast);
        keep[PARTS.indexOf('mast')] = mastSection;
        return;
      }
      m1.makeTranslation(-load.x, STEP_DECK.deckY - ground - load.footM, Math.min((STEP_DECK.fromZ + STEP_DECK.toZ) / 2, STEP_DECK.fromZ - load.longM / 2) - load.z).premultiply(frames[i]!);
      for (const p of load.parts) {
        set(p, m1);
        keep[PARTS.indexOf(p)] = load.keep;
      }
    });
  }

  return {
    group,
    which: (paint, b) => PARTS.indexOf(partOf(style, paint, b)),
    update(kind, t, aspect): MoveLook {
      const { name, f, s } = shotAt('road', kind, t);
      const deg = mastDeg(name, s);
      now = { name, deg };
      const onRoad = name === 'road';
      const hauling = onRoad || name === 'gate';
      standing.visible = !hauling;
      trucks.group.visible = hauling;
      road.visible = onRoad;
      for (const p of PARTS) set(p, onRoad ? GONE : HERE);
      keep.fill(undefined);
      // What comes off before the mast can: the pipe, the lines, the ramp and the ways up.
      for (const p of ['guys', 'stands', 'ramp', 'access', 'lines', 'fuelTank'] as const) set(p, GONE);
      const shot = moveCamera(name, f, aspect, hauling ? 1 : grow, onRoad ? 0 : ground);
      const padMore = K.padHalf - single.padHalf;
      if (name === 'gate') for (const p of [shot.position, shot.target]) p.x += padMore;
      // First away and last back: what would stand between the camera and the mast.
      if (name === 'lower' || name === 'stand') for (const p of ['boiler', 'waterTank', 'lightTower', 'windsock', 'powerLine'] as const) set(p, GONE);
      dust.mesh.visible = false;
      if (!hauling) {
        lean(deg);
        set('mast', mast);
        set('board', mast);
        set('ladder', mast);
      } else {
        for (const p of ['mast', 'ladder', 'board', 'floor', 'well', 'baseLeft', 'baseRight'] as const) set(p, GONE);
        if (onRoad) {
          const lead = V.roadFromM + s * V.roadMps;
          haul(highway, [{ s: lead, pulls: hauled, load: 'mast' }, ...LOADS.slice(1, 4).map((load, i) => ({ s: lead - bogieM - 22 - i * V.gapM, pulls: 'deck' as const, load }))], t);
          const from = highway(lead, new THREE.Vector3());
          const drag = V.roadMps * T.dust.drag;
          dust.update({ time: t, strength: 1, wind: { x: -goX * drag, z: -goZ * drag }, lit: dustLit, origin: from });
          // From the road's own frame to the lease's.
          for (const p of [shot.position, shot.target]) {
            const [x, z] = [p.x, p.z];
            p.x = px + goX * x + inX * z;
            p.z = pz + goZ * x + inZ * z;
            p.y += graded(x) + (p === shot.position ? -V.upM : 0);
          }
        } else {
          const lead = 27 + padMore + s * V.gateMps;
          haul(leaseRoad, LOADS.slice(0, 2).map((load, i) => ({ s: lead - i * V.gapM, pulls: 'deck' as const, load })), t);
        }
      }
      return { name, shot, parts, keep, mast, shows: { mast: !hauling, floor: !hauling, lease: !onRoad }, towerGone: name === 'lower' || name === 'stand', floods: name === 'stand' && T.shots.stand.seconds - s < T.floodsS };
    },
    setGround(colour, glow, cover, lit) {
      dustLit.copy(dry).lerp(snowy, cover).multiply(lit);
      // Gravel, dusted by whatever covers the land beside it.
      roadPaint.color.copy(gravel).multiplyScalar(Math.max(0.05, Math.max(colour.r, colour.g, colour.b)) * (1 - 0.12 * cover)).lerp(colour, 0.25 + 0.2 * cover);
      roadPaint.emissive.copy(roadPaint.color).multiplyScalar(glow);
    },
    shadows(add) {
      if (now.name === 'gate' || now.name === 'road') return trucks.shadows(add);
      // The mast's own shade on the pad, darker as it comes down to it.
      const low = Math.max(0, (now.deg - 45) / 45);
      if (low > 0) add(0, ground, hinge.z - K.mastHeight / 2 - 1, half(K.mastHeight / 2) - 0.2, K.mastHeight / 2 - 2, 1.2, 0, 0.42 * low);
      add(0, ground, standZ, reach + 0.3, splay * 0.6, 0.4, 0, 0.55);
      for (const sx of [-1, 1]) add(sx * lugX, ground, footZ, 0.4, 1.5, 0.3, 0, 0.6);
    },
    dispose() {
      trucks.dispose();
      for (const o of owned) o.dispose();
    },
  };
}
