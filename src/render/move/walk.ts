// Rig move day on a pad (move.ts): the wells of a pad stand a few metres
// apart, so the rig isn't laid down. It walks: a hydraulic foot at each end
// of each base box takes the weight, slides the rig one stride over, sets it
// down, and swings ahead for the next. The mast, the floor and the BOP go
// with it; the tanks, the shacks and the finished well stay where they are.
//
// The rig ends where it always stands, so it starts short of there and the
// well it leaves behind, with its Christmas tree on, comes out from under it.

import * as THREE from 'three';
import tuning from '../../data/tuning/move.json';
import { box, place, rod, turned, type MachineKit } from '../machine';
import { kitSizes, type KitStyle } from '../rigkit/style';
import type { MoveLook, RigMove } from './move';
import { GONE, HERE, PARTS, partOf, type Part } from './parts';
import { moveCamera, shotAt, walkAt } from './plan';

const W = tuning.walk;
/** What walks, and what is out of the way: unhooked, or first back when it has arrived. */
const WALKS: readonly Part[] = ['mast', 'ladder', 'board', 'stands', 'floor', 'baseLeft', 'baseRight', 'access', 'well'];
const AWAY: readonly Part[] = ['guys', 'ramp', 'lines', 'closing', 'choke', 'boiler', 'waterTank', 'fuelTank', 'lightTower', 'windsock', 'powerLine'];

export function createPadWalk(kit: MachineKit, style: KitStyle, small: boolean): RigMove {
  const K = kitSizes(style);
  const ground = -K.floorHeight;
  const grow = K.mastHeight / kitSizes('single').mastHeight;
  const half = K.floorHalf;
  const bevel = small ? 0 : undefined;
  const n = small ? 8 : 16;
  const group = new THREE.Group();
  group.name = 'pad-walk';

  // --- The walking gear: a jack hung off each end of each base box, and its foot.
  const corners = [-1, 1].flatMap((sx) => [-1, 1].map((sz) => ({ x: sx * (half - 0.9), z: sz * (half + 1.65), sz })));
  const jacks = kit.mesh(
    corners.flatMap(({ x, z, sz }) => [
      // The bracket off the box's beams, top and bottom, and the cylinder between.
      place(box(1.5, 0.4, 1.7, bevel), 'yellow', { at: [x, ground + 3.05, z - sz * 0.5], worn: 0.15 }),
      place(box(1.5, 0.3, 1.7, bevel), 'yellow', { at: [x, ground + 1.35, z - sz * 0.5], worn: 0.15 }),
      ...[-0.62, 0.62].map((dx) => place(box(0.12, 1.6, 1.5, 0), 'yellow', { at: [x + dx, ground + 2.2, z - sz * 0.55], worn: 0.15 })),
      place(rod(0.36, 2.5, n), 'yellow', { at: [x, ground + 2.35, z], worn: 0.1 }),
      place(rod(0.4, 0.16, n), 'steelDark', { at: [x, ground + 1.12, z], worn: 0.5 }),
      place(rod(0.4, 0.14, n), 'steelDark', { at: [x, ground + 3.6, z], worn: 0.4 }),
      place(rod(0.05, 1.7, 6), 'rubber', { at: [x + 0.42, ground + 2.7, z] }),
    ]),
  );
  /** The rods ride with the rig sideways and with the feet up and down; the feet slide under them. */
  const rods = kit.mesh(corners.flatMap(({ x, z }) => [place(rod(0.24, 1.7, n), 'bright', { at: [x, ground + 1.25, z], worn: 0.7 }), place(box(0.95, 0.2, 0.95, bevel), 'steelDark', { at: [x, ground + 0.46, z], worn: 0.6 })]));
  const feet = kit.mesh(
    corners.flatMap(({ x, z }) => [
      place(box(1.9, 0.2, 3.1, bevel), 'blue', { at: [x, ground + 0.1, z], worn: 0.35 }),
      // The rails the jack rolls along.
      ...[-0.6, 0.6].map((dx) => place(box(0.16, 0.2, 2.9, bevel), 'steelDark', { at: [x + dx, ground + 0.3, z], worn: 0.7 })),
      place(box(0.7, 0.06, 2.7, 0), 'bright', { at: [x, ground + 0.24, z], worn: 0.8 }),
      ...[-1.42, 1.42].map((dz) => place(box(1.5, 0.3, 0.14, bevel), 'blue', { at: [x, ground + 0.33, z + dz], worn: 0.35 })),
    ]),
  );
  const rig = new THREE.Group();
  rig.add(jacks);
  group.add(rig, rods, feet);

  // --- The well it leaves: the casing head and its tree, inside four posts.
  const apart = half + W.apartM;
  const wheel = (x: number, y: number, z: number, along: 'x' | 'z'): THREE.BufferGeometry[] => {
    const turn: [number, number, number] = along === 'x' ? [0, 0, Math.PI / 2] : [Math.PI / 2, 0, 0];
    return [place(turned([[0.17, -0.02], [0.21, -0.02], [0.21, 0.02], [0.17, 0.02], [0.17, -0.02]], n), 'red', { at: [x, y, z], turn }), place(rod(0.03, 0.3, 6), 'steelDark', { at: [x - (along === 'x' ? Math.sign(x) * 0.12 : 0), y, z - (along === 'z' ? Math.sign(z) * 0.12 : 0)], turn })];
  };
  const tree = kit.mesh(
    [
      place(rod(0.42, 0.24, n), 'steelDark', { at: [0, 0.12, 0] }),
      place(rod(0.3, 0.5, n), 'steel', { at: [0, 0.45, 0], worn: 0.3 }),
      ...[0.72, 1.12, 1.52].map((y) => place(rod(0.27, 0.09, n), 'steelDark', { at: [0, y, 0], worn: 0.4 })),
      ...[0.92, 1.32].flatMap((y) => [place(box(0.34, 0.32, 0.34, bevel), 'orange', { at: [0, y, 0], worn: 0.1 }), ...wheel(0, y, 0.42, 'z')]),
      place(box(0.36, 0.34, 0.36, bevel), 'orange', { at: [0, 1.72, 0], worn: 0.1 }),
      ...[-1, 1].flatMap((s) => [place(box(0.42, 0.24, 0.24, bevel), 'orange', { at: [s * 0.42, 1.72, 0], worn: 0.1 }), ...wheel(s * 0.78, 1.72, 0, 'x')]),
      place(rod(0.09, 0.4, n), 'steelDark', { at: [0, 2.06, 0] }),
      place(turned([[0, 0.13], [0.11, 0.1], [0.12, -0.1], [0, -0.1]], n), 'steelDark', { at: [0, 2.32, 0] }),
      ...[-1, 1].flatMap((x) => [-1, 1].map((z) => place(rod(0.07, 1.2, 8), 'yellow', { at: [x * 1.3, 0.6, z * 1.3], worn: 0.3 }))),
      ...[-1, 1].flatMap((s) => [place(rod(0.04, 2.6, 6), 'yellow', { at: [0, 1.1, s * 1.3], turn: [0, 0, Math.PI / 2] }), place(rod(0.04, 2.6, 6), 'yellow', { at: [s * 1.3, 1.1, 0], turn: [Math.PI / 2, 0, 0] })]),
    ].map((g) => g.translate(0, ground, -apart)),
  );
  group.add(tree);

  const parts = PARTS.map(() => new THREE.Matrix4());
  const rigAt = new THREE.Matrix4();
  let off = 0;

  return {
    group,
    which: (paint, b) => PARTS.indexOf(partOf(style, paint, b)),
    update(kind, t, aspect): MoveLook {
      const { name, f, s, left } = shotAt('pad', kind, t);
      const long = s + left;
      // Whole strides that end where the rig stands; the close look is from the middle of the walk.
      const last = name === 'walk';
      const strides = last ? Math.floor((long - W.doneS) / W.strideS) : long / W.strideS + 1;
      const at = last ? Math.max(0, strides - Math.max(0, (long - W.doneS - s) / W.strideS)) : s / W.strideS;
      const w = walkAt(Math.min(at, strides));
      const arrived = last && at >= strides;
      off = (w.gone - strides) * W.strideM - (last ? 0 : W.strideM);
      const up = arrived ? 0 : w.rigUp * W.liftM;
      const feetUp = arrived ? W.liftM : Math.max(w.feetUp * W.liftM, 0);
      rigAt.makeTranslation(0, up, off);
      parts.forEach((m, i) => m.copy(WALKS.includes(PARTS[i]!) ? rigAt : AWAY.includes(PARTS[i]!) ? GONE : HERE));
      rig.position.set(0, up, off);
      rods.position.set(0, feetUp, off);
      feet.position.set(0, feetUp, off + (arrived ? 0 : w.reach * W.strideM));
      return { name, shot: moveCamera(name, f, aspect, last ? grow : 1, ground, last ? 0 : half - kitSizes('single').floorHalf), parts, mast: rigAt, whole: true, shows: { mast: true, floor: true, lease: true }, towerGone: true, floods: last && left < tuning.floodsS };
    },
    shadows(add) {
      for (const sx of [-1, 1]) add(sx * (half - 0.9), ground, off, 1.4, half + 0.6, 1, 0, 0.6);
      add(0, ground, off, half - 1, half - 0.5, 2.5, 0, 0.35);
      for (const { x, z } of corners) add(x, ground, z + off, 1, 1.6, 0.4, 0, 0.6);
    },
    dispose() {
      // The kit frees its shapes.
    },
  };
}
