// The well control yard beside the rig: the closing unit (the accumulator:
// bottles of oil kept at pressure by nitrogen, that shut the BOP) and the
// choke manifold the well is bled through during a kill.
//
// At a shut-in the closing unit's handles go over, its pressure drops as the
// bottles empty into the rams, and its pump runs to charge them again. The
// remote choke's stem follows the driller's choke, the gauge on the manifold
// reads the casing pressure, and the lines shake when the well flows.
//
// One mesh for both, its frame's floor on the pad (y 0), at the bake's spots
// (tools/blender/rigkit/land.py lease_kit).

import * as THREE from 'three';
import tuning from '../../data/tuning/gear.json';
import { box, rod, turned, type MachineKit } from '../machine';
import { GearBuilder, bar, pipeRun, type Look } from './kit';

const T = tuning.closing;

/** A dial's needle, radians clockwise from its zero (bottom left), at `share` of full scale. */
export function needleTurn(share: number): number {
  return Math.min(1, Math.max(0, share)) * Math.PI * 1.5;
}

/** The closing unit's pressure, psi, `dt` seconds on: rams closing (`used`, 0 to 1 of a full close) spend it, the pump builds it back. */
export function bottlePsi(now: number, used: number, dt: number): number {
  return Math.min(T.fullPsi, Math.max(T.leastPsi, now - used * T.closePsi) + T.chargePsiPerS * dt);
}

export interface ClosingInput {
  /** How closed the top rams and the annular are, 0 to 1 (wellcontrol.ts). */
  rams: number;
  annular: number;
  /** The driller's choke, 0 shut to 1 open, and what comes through it, bbl/min. */
  choke: number;
  flowBblMin: number;
  casingPsi: number;
  dt: number;
  still: boolean;
}

export interface Closing {
  mesh: THREE.Mesh;
  update(input: ClosingInput): void;
  /** For the tests: the bottles' pressure and the choke's stem as drawn. */
  readonly psi: number;
  readonly choke: number;
}

const HANDLES = [1, 2] as const; // annular, top rams
const BOTTLE_NEEDLE = 3;
const CASING_NEEDLE = 4;
const PUMP = 5;
const STEM = 6;
const LINES = 7;

type V3 = [number, number, number];

// The closing unit's control board and the manifold's gauge both face the rig (-x).
const BOARD_X = 8.42;
const HANDLE_AT: V3[] = [[BOARD_X - 0.06, 1.42, -4.2], [BOARD_X - 0.06, 1.42, -3.75]];
const BOTTLE_DIAL: V3 = [BOARD_X - 0.05, 1.88, -3.98];
const PUMP_AT: V3 = [9.0, 0.86, -1.95];
const CASING_DIAL: V3 = [6.18, 1.72, 2.35];
const LINE_Y = 1.1;

/** A round gauge facing -x, its needle a part of its own. */
function dial(b: GearBuilder, at: V3, radius: number, part: number): void {
  const [x, y, z] = at;
  const back: V3 = [0, 0, Math.PI / 2];
  b.add(turned([[0, 0], [radius + 0.02, 0], [radius + 0.02, 0.05], [radius, 0.055], [radius, 0.045], [0, 0.045]], 20), { surface: 'steelDark' }, [x + 0.045, y, z], back);
  b.add(rod(radius, 0.004, 20), { surface: 'white', worn: 0 }, [x - 0.003, y, z], back);
  for (let k = 0; k <= 6; k++) {
    // Zero at the bottom left as you face it, clockwise to the bottom right; the last mark is red.
    const a = needleTurn(k / 6) + Math.PI * 0.25;
    b.add(box(0.004, radius * 0.24, radius * 0.07, 0), { surface: k === 6 ? 'red' : 'dark', worn: 0 }, [x - 0.007, y - Math.cos(a) * radius * 0.82, z - Math.sin(a) * radius * 0.82], [a, 0, 0]);
  }
  b.add(box(0.005, radius * 0.95, radius * 0.08, 0), { surface: 'red', worn: 0, part }, [x - 0.012, y - radius * 0.33, z]);
  b.add(rod(radius * 0.12, 0.012, 8), { surface: 'dark', worn: 0 }, [x - 0.012, y, z], back);
}

/** A gate valve on a line along x: its body, flanges and a hand wheel on top. */
function gate(b: GearBuilder, x: number, z: number): void {
  const red: Look = { surface: 'red', part: LINES, mud: 0.15 };
  b.add(box(0.2, 0.26, 0.2, 0.03), red, [x, LINE_Y, z]);
  for (const e of [-1, 1]) b.add(rod(0.125, 0.04, 14), { surface: 'steel', part: LINES }, [x + e * 0.13, LINE_Y, z], [0, 0, Math.PI / 2]);
  b.add(turned([[0, 0], [0.09, 0], [0.09, 0.05], [0.05, 0.07], [0.04, 0.2], [0, 0.2]], 12), red, [x, LINE_Y + 0.12, z]);
  b.add(bar(0.014, 0.16, 6), { surface: 'bright', part: LINES }, [x, LINE_Y + 0.3, z]);
  b.add(new THREE.TorusGeometry(0.12, 0.013, 5, 18), { surface: 'yellow', worn: 0.4, part: LINES }, [x, LINE_Y + 0.38, z], [Math.PI / 2, 0, 0]);
  for (const a of [0, Math.PI / 2]) b.add(box(0.23, 0.014, 0.018, 0), { surface: 'yellow', part: LINES }, [x, LINE_Y + 0.38, z], [0, a, 0]);
}

export function createClosing(kit: MachineKit): Closing {
  const b = new GearBuilder();
  const red: Look = { surface: 'red', mud: 0.1 };
  const steel: Look = { surface: 'steel', mud: 0.1 };
  const dark: Look = { surface: 'steelDark', mud: 0.4 };

  // --- The closing unit: its skid, the bottles in two rows on a rack, the oil tank.
  for (const x of [8.1, 10.9]) b.add(box(0.16, 0.24, 4), dark, [x, 0.32, -3.5]);
  b.add(box(2.7, 0.04, 4), { surface: 'steelDark', mud: 0.6 }, [9.5, 0.44, -3.5]);
  const bottle: [number, number][] = [[0, 0], [0.08, 0.02], [0.13, 0.1], [0.13, 1.1], [0.11, 1.22], [0.05, 1.3], [0.05, 1.36], [0.035, 1.37], [0.035, 1.43], [0, 1.43]];
  for (const x of [9.95, 10.45]) {
    b.add(bar(0.045, 3.3, 8), steel, [x, 0.56, -5.2], [Math.PI / 2, 0, 0]);
    for (const y of [0.95, 1.5]) for (const e of [-1, 1]) b.add(box(0.03, 0.06, 3.4, 0), { surface: 'yellow' }, [x + e * 0.15, y, -3.55]);
    for (let k = 0; k < 7; k++) {
      b.add(turned(bottle, 14), { surface: 'red', worn: 0.12 }, [x, 0.66, -5.05 + k * 0.5]);
    }
  }
  b.add(box(0.75, 0.66, 2.7, 0.03), red, [8.85, 0.79, -3.85]);
  b.add(rod(0.09, 0.05, 12), steel, [8.85, 1.14, -4.9]);
  for (const z of [-4.75, -3.05]) b.add(box(0.06, 1.05, 0.06), red, [BOARD_X + 0.05, 1.6, z]);
  b.add(box(0.04, 0.9, 1.8, 0.01), { surface: 'white', worn: 0.15 }, [BOARD_X, 1.68, -3.9]);
  // Five handles: only the annular's and the top rams' go over at a shut-in, the rest stay open.
  for (let k = 0; k < 5; k++) {
    const z = -4.65 + k * 0.45;
    if (z > -3) continue;
    b.add(rod(0.05, 0.08, 10), steel, [BOARD_X - 0.05, 1.42, z], [0, 0, Math.PI / 2]);
    const i = HANDLE_AT.findIndex((h) => Math.abs(h[2] - z) < 0.01);
    const part = i < 0 ? 0 : HANDLES[i]!;
    b.add(bar(0.013, 0.2, 6), { surface: 'bright', part }, [BOARD_X - 0.1, 1.42, z], [0.6, 0, 0]);
    b.add(new THREE.SphereGeometry(0.032, 10, 7), { surface: 'dark', part }, [BOARD_X - 0.1, 1.42 + Math.cos(0.6) * 0.21, z + Math.sin(0.6) * 0.21]);
  }
  dial(b, BOTTLE_DIAL, 0.15, BOTTLE_NEEDLE);

  // Its charging pump: a motor, a belt wheel with a painted spoke, and the pump.
  b.add(rod(0.17, 0.5, 14), { surface: 'blue' }, [9.0, 0.86, -2.02 - 0.32], [Math.PI / 2, 0, 0]);
  b.add(box(0.5, 0.3, 0.4, 0.03), { surface: 'blue' }, [9.0, 0.61, -2.3]);
  b.add(turned([[0, 0], [0.22, 0], [0.22, 0.02], [0.2, 0.035], [0.22, 0.05], [0.22, 0.07], [0, 0.07]], 18), { surface: 'steelDark', part: PUMP }, [9.0, 0.86, -1.98], [Math.PI / 2, 0, 0]);
  b.add(box(0.05, 0.36, 0.02, 0), { surface: 'orange', part: PUMP }, [9.0, 0.86, -1.9]);
  b.add(box(0.55, 0.45, 0.5, 0.04), { surface: 'blue' }, [9.7, 0.7, -1.85]);
  // The pipes out to the stack.
  for (let k = 0; k < 4; k++) b.add(pipeRun([[8.5, 0.62 + k * 0.1, -2.62 + k * 0.09], [7.9, 0.62 + k * 0.1, -2.62 + k * 0.09], [7.9, 0.3, -2.62 + k * 0.09]], 0.022, 0.07, 6), steel);

  // --- The choke manifold: an inlet header, three lines across it, and the buffer tank they empty into.
  for (const z of [1.5, 3.5]) b.add(box(3.4, 0.2, 0.14), dark, [7.5, 0.3, z]);
  for (const x of [5.9, 7.5, 9.1]) b.add(box(0.14, 0.2, 2.1), dark, [x, 0.3, 2.5]);
  b.add(box(3.3, 0.03, 2, 0), { surface: 'steelDark', mud: 0.7 }, [7.5, 0.41, 2.5]);
  const lines = [1.7, 2.35, 3.0];
  const pipe: Look = { surface: 'steel', part: LINES, mud: 0.1 };
  b.add(bar(0.085, 1.5, 12), pipe, [6.3, LINE_Y, 1.6], [Math.PI / 2, 0, 0]);
  for (const z of [1.6, 3.1]) b.add(rod(0.14, 0.05, 14), pipe, [6.3, LINE_Y, z], [Math.PI / 2, 0, 0]);
  // The choke line comes in along the ground (baked) and climbs to the header.
  b.add(pipeRun([[5.98, 0.28, 2.2], [5.98, LINE_Y, 2.2], [6.3, LINE_Y, 2.2]], 0.06, 0.16, 10), steel);
  b.add(turned([[0, 0], [0.16, 0.04], [0.21, 0.12], [0.21, 1.68], [0.16, 1.76], [0, 1.8]], 18), { surface: 'red', part: LINES, mud: 0.2 }, [8.75, LINE_Y, 1.45], [Math.PI / 2, 0, 0]);
  for (const z of [1.7, 2.9]) {
    b.add(box(0.3, 0.5, 0.08), dark, [8.75, 0.66, z]);
    b.add(box(0.08, 0.6, 0.08), dark, [6.3, 0.72, z]);
  }
  lines.forEach((z, i) => {
    b.add(bar(0.06, 2.35, 10), pipe, [8.65, LINE_Y, z], [0, 0, Math.PI / 2]);
    gate(b, 6.75, z);
    if (i === 1) {
      // The middle line is the blowdown: a second gate, no choke.
      gate(b, 7.75, z);
      return;
    }
    // A choke: a heavy body, and what works it sticking up at a slant.
    b.add(box(0.3, 0.32, 0.28, 0.04), { surface: 'orange', part: LINES, mud: 0.1 }, [7.75, LINE_Y, z]);
    for (const e of [-1, 1]) b.add(rod(0.14, 0.05, 14), pipe, [7.75 + e * 0.19, LINE_Y, z], [0, 0, Math.PI / 2]);
    if (i === 0) {
      // The remote choke: a hydraulic cylinder, and a stem that stands out as it opens.
      b.add(turned([[0, 0], [0.09, 0], [0.09, 0.08], [0.12, 0.1], [0.12, 0.42], [0.08, 0.46], [0, 0.46]], 16), { surface: 'yellow', part: LINES }, [7.75, LINE_Y + 0.15, z]);
      b.add(bar(0.028, 0.4, 10), { surface: 'bright', part: STEM, worn: 0.7 }, [7.75, LINE_Y + 0.24, z]);
      b.add(bar(0.045, 0.035, 10), { surface: 'orange', part: STEM, worn: 0 }, [7.75, LINE_Y + 0.63, z]);
      // Its scale: a post with a mark at shut and one at open.
      b.add(box(0.02, 0.46, 0.05, 0), steel, [7.75, LINE_Y + 0.84, z - 0.12]);
      for (const y of [0.65, 0.65 + T.stemM]) b.add(box(0.024, 0.014, 0.07, 0), { surface: 'red', worn: 0 }, [7.75, LINE_Y + y, z - 0.1]);
    } else {
      b.add(bar(0.03, 0.4, 10), pipe, [7.75, LINE_Y + 0.15, z]);
      b.add(new THREE.TorusGeometry(0.17, 0.015, 5, 20), { surface: 'yellow', worn: 0.4, part: LINES }, [7.75, LINE_Y + 0.52, z], [Math.PI / 2, 0, 0]);
      for (const a of [0, Math.PI / 2]) b.add(box(0.33, 0.016, 0.02, 0), { surface: 'yellow', part: LINES }, [7.75, LINE_Y + 0.52, z], [0, a, 0]);
    }
  });
  // The casing pressure gauge, up on the header.
  b.add(bar(0.02, 0.42, 6), steel, [6.3, LINE_Y, 2.35]);
  b.add(bar(0.02, 0.14, 6), steel, [6.3, 1.52, 2.35]);
  dial(b, CASING_DIAL, 0.19, CASING_NEEDLE);
  b.add(bar(0.016, 0.12, 6), steel, [6.2, 1.62, 2.35], [0, 0, -Math.PI / 2]);

  const { mesh, parts } = b.build(kit, 'closing-unit', 8);
  const back = new THREE.Matrix4();
  /** Turns a part about a line along `axis` through `at`. */
  const turn = (part: number, at: V3, axis: 'x' | 'z', angle: number): void => {
    const m = parts[part]!;
    if (axis === 'x') m.makeRotationX(angle);
    else m.makeRotationZ(angle);
    m.setPosition(...at).multiply(back.makeTranslation(-at[0], -at[1], -at[2]));
  };

  let psi = T.fullPsi;
  let was: number | null = null;
  let choke: number | null = null;
  let casing: number | null = null;
  let pump = 0;
  let speed = 0;
  let clock = 0;
  return {
    mesh,
    get psi() {
      return psi;
    },
    get choke() {
      return choke ?? 0;
    },
    update({ rams, annular, choke: wantChoke, flowBblMin, casingPsi, dt, still }) {
      // Opening the BOP takes oil too, so either way spends the bottles.
      const closed = (rams + annular) / 2;
      psi = bottlePsi(psi, was === null ? 0 : Math.abs(closed - was), dt);
      was = closed;
      const ease = (now: number | null, want: number, seconds: number): number => (now === null || still ? want : now + (want - now) * (1 - Math.exp(-dt / seconds)));
      choke = ease(choke, wantChoke, T.chokeEaseS);
      casing = ease(casing, casingPsi, 0.4);
      // The handles are thrown as the rams start.
      turn(HANDLES[0], HANDLE_AT[0]!, 'x', -1.2 * Math.min(1, annular * 5));
      turn(HANDLES[1], HANDLE_AT[1]!, 'x', -1.2 * Math.min(1, rams * 5));
      turn(BOTTLE_NEEDLE, BOTTLE_DIAL, 'x', needleTurn(psi / T.dialPsi) + Math.PI * 0.25);
      turn(CASING_NEEDLE, CASING_DIAL, 'x', needleTurn(casing / T.casingDialPsi) + Math.PI * 0.25);
      if (!still) {
        clock += dt;
        speed += ((psi < T.fullPsi ? 1 : 0) - speed) * (1 - Math.exp(-dt / 0.6));
        pump = (pump + (speed * dt * T.pumpRpm * Math.PI * 2) / 60) % (Math.PI * 2);
      }
      turn(PUMP, PUMP_AT, 'z', pump);
      parts[STEM]!.makeTranslation(0, T.stemM * choke, 0);
      // Gas and mud coming through the choke shake the pipework.
      const shake = still ? 0 : T.shakeM * Math.min(1, flowBblMin / T.shakeBblMin) * Math.min(1, choke * 8);
      parts[LINES]!.makeTranslation(0, shake * Math.sin(clock * 47), shake * 0.7 * Math.sin(clock * 38));
    },
  };
}
