// The heavy haulers of rig move day (move.ts): oilfield tractors, step-deck
// trailers for the shacks and boxes, and the two bolsters and the rear bogie
// that carry a mast, which is its own trailer: its base rides over the
// tractor's fifth wheel and the bogie is chained under it near the crown.
//
// One draw call for each shape (they are instanced), whatever the number of
// trucks, made of the machine kit's worn paint (../machine.ts).
//
// A truck is placed by how far along its road its fifth wheel is: the steer
// axle, the fifth wheel and the trailer's axles each stand on the road, and
// the tractor and trailer hang between them, so they bend at the hitch on a
// curve and pitch over a rise. The wheels turn with the ground they cover.

import * as THREE from 'three';
import { box, merge, place, plate, rod, turned, type MachineKit, type Surface } from '../machine';
import type { AddShadow } from '../shadows';

/** The tractor, metres from its fifth wheel (z forward): its axles, its nose and tail, and the fifth wheel's height. */
export const TRACTOR = { steerZ: 5.35, drives: [1.35, 0, -1.35], noseZ: 6.75, tailZ: -2.3, hitchY: 1.32, half: 1.28 } as const;
/** The step deck behind it: its deck's height and ends, and its axles. */
export const STEP_DECK = { deckY: 1.02, fromZ: -2.75, toZ: -13.9, axles: [-10.7, -12, -13.3], half: 1.3 } as const;
/** The bogie under the far end of a mast: its axles about its middle, and the height a bolster holds the load at. */
export const BOGIE = { axles: [1.35, 0, -1.35], bolsterY: 1.95 } as const;
const TYRE_R = 0.52;
const SMALL_TYRE_R = 0.42;

/** A road: where its middle is `s` metres along it. */
export type Road = (s: number, out: THREE.Vector3) => THREE.Vector3;

export interface Truck {
  /** How far along the road its fifth wheel is, m. */
  s: number;
  /** What it pulls: a step deck, or a mast on a bogie bogieM behind the fifth wheel, its legs half[0] and half[1] out from the middle at the two bolsters. */
  pulls: 'deck' | { bogieM: number; half: readonly [number, number] };
}

export interface Trucks {
  group: THREE.Group;
  /** Puts the trucks on their road. Returns the frame of each one's load: on the deck's middle, or along the mast from the front bolster (z forward, y up from the ground's level). */
  place(road: Road, trucks: readonly Truck[], time: number): readonly THREE.Matrix4[];
  shadows(add: AddShadow): void;
  dispose(): void;
}

function tractorShape(small: boolean): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const bevel = small ? 0 : undefined;
  const sides = small ? 7 : 14;
  const block = (w: number, h: number, d: number, x: number, y: number, z: number, s: Surface, worn = 0, shade = 0, b = bevel): void => void parts.push(place(box(w, h, d, b), s, { at: [x, y, z], worn, shade }));
  /** A side view, [z, y] points, cut `wide` across the truck. */
  const across = (side: readonly (readonly [number, number])[], wide: number, s: Surface, worn = 0, x = 0): void => void parts.push(place(plate(side, wide), s, { at: [x, 0, 0], turn: [0, -Math.PI / 2, 0], worn }));
  const upright = (r: number, long: number, x: number, y: number, z: number, s: Surface, n = sides): void => void parts.push(place(rod(r, long, n), s, { at: [x, y, z], worn: 0.3 }));
  // Frame rails, cross members and the fifth wheel's plate.
  for (const x of [-0.42, 0.42]) block(0.1, 0.28, 8.2, x, 0.9, 1.75, 'steelDark');
  for (const z of [-2.1, -0.7, 0.7]) block(0.8, 0.2, 0.12, 0, 0.9, z, 'steelDark', 0, 0, 0);
  across([[-0.62, 1.1], [0.42, 1.1], [0.5, TRACTOR.hitchY], [-0.4, TRACTOR.hitchY], [-0.7, 1.2]], 0.95, 'steelDark', 0.7);
  // Fenders over the drives, and mud flaps.
  for (const x of [-0.98, 0.98]) {
    for (const z of TRACTOR.drives) if (!small || z === 0) block(0.58, 0.03, small ? 3.6 : 0.95, x, 1.14, z, 'steelDark', 0.5, 0, 0);
    block(0.58, 0.62, 0.03, x, 0.68, -2.12, 'rubber', 0, 0, 0);
  }
  // Cab and sleeper, one side view: a raked windscreen, a flat roof.
  across([[1.95, 1.0], [4.28, 1.0], [4.3, 2.12], [3.92, 2.96], [3.1, 3.04], [3.0, 3.3], [1.95, 3.3]], 2.16, 'blue', 0.05);
  across([[4.325, 2.16], [3.98, 2.86], [3.92, 2.83], [4.26, 2.15]], 1.9, 'dark');
  for (const x of [-1.085, 1.085]) {
    // The door: its window, its seam, a grab rail and the steps.
    across([[3.2, 2.14], [4.06, 2.14], [3.8, 2.78], [3.2, 2.78]], 0.02, 'dark', 0, x);
    if (!small) {
      across([[3.12, 1.05], [3.15, 1.05], [3.15, 2.85], [3.12, 2.85]], 0.012, 'dark', 0, x);
      block(0.02, 0.05, 0.16, x * 1.01, 2.0, 3.34, 'bright', 1, 0, 0);
      upright(0.018, 1.0, x * 1.05, 2.0, 3.02, 'bright', 5);
      across([[2.2, 2.5], [2.65, 2.5], [2.65, 2.8], [2.2, 2.8]], 0.02, 'dark', 0, x);
    }
    // Tanks along the frame, with their straps and the step over them.
    parts.push(place(rod(0.34, 1.75, small ? 8 : 16), 'bright', { at: [x * 0.82, 0.8, 2.95], turn: [Math.PI / 2, 0, 0], worn: 0.3 }));
    if (!small) for (const z of [2.4, 3.5]) parts.push(place(rod(0.352, 0.06, 16), 'steelDark', { at: [x * 0.82, 0.8, z], turn: [Math.PI / 2, 0, 0] }));
    block(0.5, 0.05, 1.9, x * 0.9, 1.13, 2.95, 'bright', 0.8, 0, 0);
    // The stacks, heat shields and rain bends.
    upright(0.085, 2.75, x * 1.03, 2.45, 1.78, 'bright');
    upright(0.125, 1.25, x * 1.03, 2.2, 1.78, 'steel');
    parts.push(place(rod(0.085, 0.3, sides), 'bright', { at: [x * 1.03, 3.9, 1.7], turn: [-0.65, 0, 0], worn: 0.3 }));
    // Front fenders, over the steer wheels.
    const f = TRACTOR.steerZ;
    across([[f - 0.95, 1.0], [f - 0.62, 1.0], [f - 0.45, 1.16], [f, 1.22], [f + 0.45, 1.16], [f + 0.66, 0.92], [f + 0.98, 0.92], [f + 0.85, 1.26], [f + 0.4, 1.42], [f - 0.3, 1.42], [f - 0.95, 1.3]], 0.42, 'blue', 0.15, x * 0.92);
    // Lamps in their pods, and mirrors on their arms.
    block(0.3, 0.24, 0.12, x * 0.86, 1.36, 6.3, 'bright', 0, 0, 0);
    block(0.24, 0.17, 0.02, x * 0.86, 1.36, 6.37, 'white', 0, 0, 0);
    block(0.1, 0.62, 0.2, x * 1.24, 2.45, 4.12, 'dark', 0, 0, 0);
    if (!small) block(0.28, 0.03, 0.03, x * 1.12, 2.72, 4.1, 'steelDark', 0, 0, 0);
  }
  // The hood, falling toward the nose, its grille, and the moose bumper.
  across([[4.25, 1.05], [6.28, 1.05], [6.3, 1.86], [5.9, 2.0], [4.25, 2.16]], 1.36, 'blue', 0.08);
  block(1.12, 0.86, 0.06, 0, 1.44, 6.32, 'bright', 0.5, 0, 0);
  if (!small) for (let k = 0; k < 7; k++) block(0.035, 0.78, 0.03, -0.48 + k * 0.16, 1.44, 6.36, 'dark', 0, 0, 0);
  else block(0.9, 0.7, 0.03, 0, 1.44, 6.36, 'dark', 0, 0, 0);
  block(2.5, 0.42, 0.18, 0, 0.72, 6.5, 'bright', 0.6);
  for (const y of [1.15, 1.5, 1.85]) if (!small || y === 1.5) parts.push(place(rod(0.04, 2.3, 6), 'steelDark', { at: [0, y, 6.62], turn: [0, 0, Math.PI / 2] }));
  for (const x of [-1.1, -0.4, 0.4, 1.1]) block(0.06, 1.15, 0.06, x, 1.38, 6.62, 'steelDark', 0, 0, 0);
  // The headache rack, the winch and its spool of line behind the cab, and a deck between the rails.
  block(1.0, 0.05, 1.0, 0, 1.08, 1.32, 'steelDark', 0.7, 0, 0);
  for (const x of [-0.95, 0, 0.95]) block(0.09, 1.9, 0.09, x, 2.05, 1.72, 'steelDark', 0.2, 0, 0);
  for (const y of [1.6, 2.3, 2.98]) block(2.0, 0.09, 0.07, 0, y, 1.72, 'steelDark', 0.2, 0, 0);
  parts.push(place(turned([[0.3, -0.42], [0.3, -0.36], [0.19, -0.36], [0.19, 0.36], [0.3, 0.36], [0.3, 0.42]], small ? 8 : 14), 'steel', { at: [0, 1.42, 1.25], turn: [0, 0, Math.PI / 2], worn: 0.6 }));
  // The beacon and the marker lights along the roof; a wide load sign across the bumper.
  upright(0.09, 0.14, 0, 3.12, 3.5, 'orange', 8);
  for (const x of [-0.7, -0.35, 0.35, 0.7]) block(0.1, 0.05, 0.06, x, 3.06, 3.75, 'orange', 0, 0, 0);
  block(1.9, 0.3, 0.03, 0, 0.98, 6.68, 'yellow', 0, 0, 0);
  return merge(parts);
}

function deckShape(small: boolean): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const bevel = small ? 0 : undefined;
  const block = (w: number, h: number, d: number, x: number, y: number, z: number, s: Surface, worn = 0, b = bevel): void => void parts.push(place(box(w, h, d, b), s, { at: [x, y, z], worn }));
  const { deckY, fromZ, toZ } = STEP_DECK;
  const long = fromZ - toZ;
  const mid = (fromZ + toZ) / 2;
  // The neck over the drives, and the step down to the deck.
  parts.push(place(plate([[1.1, 1.36], [-2.55, 1.36], [-2.95, deckY], [-2.75, 0.62], [-2.3, 1.12], [1.1, 1.18]], 1.1), 'red', { turn: [0, -Math.PI / 2, 0], worn: 0.2 }));
  block(2.5, 0.07, 3.55, 0, 1.4, -0.7, 'steelDark', 0.5);
  // The deck: planks between the side rails, the beams under it, chain pockets along both sides.
  block(2.3, 0.06, long, 0, deckY - 0.03, mid, 'brass', 0.3, 0);
  for (const x of [-1.24, 1.24]) block(0.12, 0.22, long, x, deckY - 0.1, mid, 'red', 0.4);
  for (const x of [-0.5, 0.5]) block(0.14, 0.34, long - 0.5, x, deckY - 0.26, mid, 'red', 0.1);
  if (!small) for (let z = fromZ - 0.6; z > toZ + 0.3; z -= 1.15) for (const x of [-1.32, 1.32]) block(0.05, 0.1, 0.1, x, deckY - 0.08, z, 'steelDark', 0.8, 0);
  // Fenders' flaps, the tail's lamps and the landing legs, up.
  block(2.4, 0.2, 0.08, 0, deckY - 0.12, toZ - 0.03, 'red', 0.3, 0);
  for (const x of [-1, 1]) {
    block(0.28, 0.1, 0.03, x, deckY - 0.12, toZ - 0.085, 'orange', 0, 0);
    block(0.6, 0.5, 0.03, x * 0.92, 0.5, toZ + 0.1, 'rubber', 0, 0);
    block(0.12, 0.55, 0.12, x * 0.7, 0.75, fromZ - 0.7, 'steelDark', 0.5, 0);
  }
  block(1.5, 0.26, 0.03, 0, deckY - 0.45, toZ - 0.05, 'yellow', 0, 0);
  return merge(parts);
}

function bogieShape(small: boolean): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const bevel = small ? 0 : undefined;
  const block = (w: number, h: number, d: number, x: number, y: number, z: number, s: Surface, worn = 0): void => void parts.push(place(box(w, h, d, bevel), s, { at: [x, y, z], worn }));
  for (const x of [-0.45, 0.45]) block(0.14, 0.34, 4.3, x, 0.98, 0, 'red', 0.2);
  for (const z of [-1.9, 0, 1.9]) block(1.1, 0.24, 0.2, 0, 0.98, z, 'red', 0.2);
  for (const x of [-0.98, 0.98]) {
    block(0.6, 0.03, 4.0, x, 1.13, 0, 'steelDark', 0.5);
    block(0.6, 0.6, 0.03, x, 0.66, -2.15, 'rubber');
    block(0.24, 0.1, 0.05, x, 1.0, -2.14, 'orange');
  }
  block(1.6, 0.26, 0.03, 0, 0.98, -2.2, 'yellow');
  return merge(parts);
}

/** A turntable with a cradle of beams and timber on it: what a mast's legs lie on. Its top is at y 0. */
function bolsterShape(small: boolean, half: number): THREE.BufferGeometry {
  const wide = half * 2 + 0.8;
  return merge([
    place(rod(0.5, 0.12, small ? 10 : 18), 'steel', { at: [0, -0.56, 0], worn: 0.6 }),
    place(box(wide, 0.3, 0.4, small ? 0 : undefined), 'steelDark', { at: [0, -0.35, 0], worn: 0.3 }),
    place(box(wide, 0.18, 0.46, 0), 'brass', { at: [0, -0.1, 0], worn: 0.4 }),
    // Stakes that keep the legs from sliding off.
    ...[-1, 1].map((s) => place(box(0.12, 0.62, 0.3, 0), 'steelDark', { at: [s * (wide / 2 - 0.06), 0.02, 0], worn: 0.5 })),
  ]);
}

/** One wheel, or a pair of duals, turning about x; radius 1 and width 1, sized by its instance. */
function wheelShape(small: boolean): THREE.BufferGeometry {
  const n = small ? 10 : 18;
  const lie = [0, 0, Math.PI / 2] as const;
  return merge([
    place(turned([[0.55, -0.5], [0.93, -0.5], [1, -0.4], [1, 0.4], [0.93, 0.5], [0.55, 0.5]], n), 'rubber', { turn: lie, worn: 0.3 }),
    // The rim's dish on the outside, its hub and nuts, so it reads as turning.
    ...[-1, 1].flatMap((s) => [
      place(turned(s < 0 ? [[0.56, 0.42], [0.2, 0.3]] : [[0.2, -0.3], [0.56, -0.42]], n), 'white', { turn: lie, worn: 0.5 }),
      place(rod(0.2, 0.12, small ? 6 : 10), 'steel', { at: [s * 0.36, 0, 0], turn: lie, worn: 0.6 }),
      ...Array.from({ length: small ? 3 : 6 }, (_, i) => {
        const a = (i * Math.PI * 2) / (small ? 3 : 6);
        return place(box(0.05, 0.12, 0.12, 0), 'dark', { at: [s * 0.4, Math.cos(a) * 0.4, Math.sin(a) * 0.4], turn: [a, 0, 0] });
      }),
    ]),
  ]);
}

const UP = new THREE.Vector3(0, 1, 0);

/** Room for `most` trucks; `mastHalf` is how wide the bolsters have to be for the mast's legs. */
export function createTrucks(kit: MachineKit, most: number, mastHalf: number, small: boolean): Trucks {
  const group = new THREE.Group();
  group.name = 'haulers';
  const shapes = {
    tractor: tractorShape(small),
    deck: deckShape(small),
    bogie: bogieShape(small),
    bolster: bolsterShape(small, mastHalf),
    wheel: wheelShape(small),
  };
  const room = { tractor: most, deck: most, bogie: 1, bolster: 2, wheel: most * 14 };
  const mesh = Object.fromEntries(
    (Object.keys(shapes) as (keyof typeof shapes)[]).map((k) => {
      const m = new THREE.InstancedMesh(shapes[k], kit.material, room[k]);
      m.frustumCulled = false;
      m.count = 0;
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      group.add(m);
      return [k, m];
    }),
  ) as unknown as Record<keyof typeof shapes, THREE.InstancedMesh>;
  const loads = Array.from({ length: most }, () => new THREE.Matrix4());
  const tractors = Array.from({ length: most }, () => new THREE.Matrix4());
  const under: { at: THREE.Vector3; yaw: number; half: number }[] = [];

  const add = (which: keyof typeof shapes, m: THREE.Matrix4): void => {
    const i = mesh[which].count;
    if (i >= room[which]) return;
    mesh[which].setMatrixAt(i, m);
    mesh[which].count = i + 1;
  };
  const [a, b, along, side, up] = Array.from({ length: 5 }, () => new THREE.Vector3()) as [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3];
  /** A frame at `at` whose z runs from `back` to `front` along the road's slope. */
  const frame = (out: THREE.Matrix4, at: THREE.Vector3, front: THREE.Vector3, back: THREE.Vector3): THREE.Matrix4 => {
    along.subVectors(front, back).normalize();
    side.crossVectors(UP, along).normalize();
    up.crossVectors(along, side);
    return out.makeBasis(side, up, along).setPosition(at);
  };
  const spin = new THREE.Matrix4();
  const wheelAt = new THREE.Matrix4();
  const wheels = (of: THREE.Matrix4, axles: readonly number[], s: number, r: number, wide: number, trackHalf: number): void => {
    for (const z of axles)
      for (const x of [-trackHalf, trackHalf]) {
        wheelAt.makeTranslation(x, r, z);
        spin.makeRotationX((s + z) / r).scale(up.set(wide, r, r));
        add('wheel', wheelAt.premultiply(of).multiply(spin));
      }
  };
  const rest = new THREE.Matrix4();

  return {
    group,
    place(road, trucks, time) {
      for (const m of Object.values(mesh)) m.count = 0;
      under.length = 0;
      trucks.forEach((t, i) => {
        const hitch = new THREE.Vector3();
        road(t.s, hitch);
        road(t.s + TRACTOR.steerZ, a);
        const tractor = frame(tractors[i]!, hitch, a, hitch);
        under.push({ at: hitch.clone().addScaledVector(along, 2.2), yaw: Math.atan2(along.x, along.z), half: 4 });
        wheels(tractor, [TRACTOR.steerZ], t.s, TYRE_R, 0.32, 1.02);
        wheels(tractor, TRACTOR.drives, t.s, TYRE_R, 0.62, 0.95);
        // The cab hums and nods a little on its springs; the wheels stay down.
        rest.makeRotationX(Math.sin(time * 5.1 + i * 2) * 0.0022).setPosition(0, Math.sin(time * 7.7 + i) * 0.008, 0);
        add('tractor', tractor.multiply(rest));
        const back = t.pulls === 'deck' ? STEP_DECK.axles[1] : -t.pulls.bogieM;
        road(t.s + back, b);
        const load = frame(loads[i]!, hitch, hitch, b);
        const yaw = Math.atan2(along.x, along.z);
        if (t.pulls === 'deck') {
          under.push({ at: hitch.clone().addScaledVector(along, (STEP_DECK.fromZ + STEP_DECK.toZ) / 2), yaw, half: (STEP_DECK.fromZ - STEP_DECK.toZ) / 2 });
          wheels(load, STEP_DECK.axles, t.s, SMALL_TYRE_R, 0.56, 0.98);
          rest.makeRotationZ(Math.sin(time * 3.3 + i * 1.7) * 0.002);
          add('deck', load.multiply(rest));
        } else {
          const cradle = (half: number): THREE.Matrix4 => rest.makeScale((half + 0.4) / (mastHalf + 0.4), 1, 1).setPosition(0, BOGIE.bolsterY, 0);
          add('bolster', wheelAt.copy(load).multiply(cradle(t.pulls.half[0])));
          const bogie = new THREE.Matrix4();
          road(t.s + back + 1, a);
          road(t.s + back - 1, up);
          frame(bogie, b, a.clone(), up.clone());
          under.push({ at: b.clone(), yaw: Math.atan2(along.x, along.z), half: 2.2 });
          wheels(bogie, BOGIE.axles, t.s, TYRE_R, 0.62, 0.95);
          add('bogie', bogie);
          add('bolster', bogie.multiply(cradle(t.pulls.half[1])));
        }
      });
      for (const m of Object.values(mesh)) m.instanceMatrix.needsUpdate = true;
      return loads;
    },
    shadows(add2) {
      for (const u of under) add2(u.at.x, u.at.y + 0.02, u.at.z, 0.95, u.half, 0.5, u.yaw, 0.7);
    },
    dispose() {
      for (const m of Object.values(mesh)) m.dispose();
      for (const g of Object.values(shapes)) g.dispose();
    },
  };
}
