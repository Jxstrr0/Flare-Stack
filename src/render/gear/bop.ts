// The blowout preventer stack in the cellar: wellhead, drilling spool with
// its choke and kill valves, the ram preventers and the annular on top. At a
// shut-in the top pipe rams drive in (their tail rods follow them into the
// bonnets), the annular's rubber squeezes in round the pipe and the choke
// line's hydraulic valve opens. src/render/wellcontrol.ts says how far along
// each of them is; the shaker camera turns down here to show it.
//
// Its spots are the bake's (tools/blender/rigkit/land.py bop_stack), so the
// choke and kill lines out to the lease still meet it.

import * as THREE from 'three';
import render from '../../data/tuning/render.json';
import { box, rod, tube, turned, type MachineKit } from '../machine';
import { GearBuilder, bar, type Look } from './kit';

const W = render.wellControl;

/**
 * The BOP stack's heights over the cellar floor: the middle of each ram body,
 * and the stack's top.
 */
export function stackTop(rams: number): { ramY: number[]; top: number } {
  const base = 0.15 + 0.68 + 0.56; // wellhead, then the drilling spool
  const ramY = Array.from({ length: rams }, (_, k) => base + 0.3 + k * 0.6);
  return { ramY, top: base + 0.6 * rams + 0.85 };
}

const RAM = [1, 2] as const; // left, right
const PACKER = 3;
const VALVE = 4;
const HOSES = 5;
/** Where a bonnet ends and its tail rod comes out, metres from the middle. */
const BONNET_END = 1.4;

export interface Bop {
  mesh: THREE.Mesh;
  /** How closed the top rams and the annular are, 0 to 1; `shudder` is how far the hoses jump now, metres. */
  update(rams: number, annular: number, shudder: number): void;
}

/** A flange with its ring of nuts, standing on y 0 and `high` tall. */
function flange(b: GearBuilder, look: Look, radius: number, high: number, y: number, nuts = 10): void {
  b.add(turned([[0, 0], [radius - 0.02, 0], [radius, 0.02], [radius, high - 0.02], [radius - 0.02, high], [0, high]], 20), look, [0, y, 0]);
  for (let k = 0; k < nuts; k++) {
    const a = ((k + 0.5) / nuts) * Math.PI * 2;
    b.add(bar(0.024, high + 0.09, 6), { surface: 'steel', worn: 0.4 }, [Math.cos(a) * (radius - 0.055), y - 0.045, Math.sin(a) * (radius - 0.055)]);
  }
}

/** The stack for a rig with `rams` ram preventers, its foot on the pad (y 0). */
export function createBop(kit: MachineKit, rams: number): Bop {
  const b = new GearBuilder();
  const red: Look = { surface: 'red', mud: 0.3 };
  const steel: Look = { surface: 'steel', mud: 0.3 };
  const { ramY, top } = stackTop(rams);

  // --- The wellhead and its casing valves.
  b.add(turned([[0, 0], [0.3, 0], [0.3, 0.42], [0.36, 0.47], [0.36, 0.6], [0, 0.6]], 18), { surface: 'steelDark', mud: 0.6 }, [0, 0.12, 0]);
  flange(b, { ...steel, mud: 0.45 }, 0.45, 0.12, 0.72);
  b.add(bar(0.06, 0.45, 8), steel, [0, 0.45, 0.25], [Math.PI / 2, 0, 0]);
  b.add(box(0.16, 0.2, 0.12), red, [0, 0.45, 0.52]);

  // --- The drilling spool, with two valves on each wing.
  const spool = 0.83 + 0.28;
  b.add(turned([[0, 0], [0.42, 0], [0.42, 0.09], [0.3, 0.12], [0.3, 0.44], [0.42, 0.47], [0.42, 0.56], [0, 0.56]], 20), red, [0, 0.83, 0]);
  for (const s of [-1, 1]) {
    b.add(bar(s > 0 ? 0.06 : 0.05, 2.12, 10), steel, [s * 0.28, spool, 0], [0, 0, (-s * Math.PI) / 2]);
    for (const [k, x] of [0.72, 1.1].entries()) {
      const at = s * x;
      b.add(box(0.2, 0.26, 0.24), red, [at, spool, 0]);
      for (const e of [-1, 1]) b.add(rod(0.13, 0.035, 14), { ...steel, worn: 0.3 }, [at + e * 0.12, spool, 0], [0, 0, Math.PI / 2]);
      if (k === 1 && s > 0) {
        // The outer choke valve is worked by the closing unit: a cylinder with a stem that shows if it's open.
        b.add(turned([[0, 0], [0.09, 0], [0.11, 0.03], [0.11, 0.3], [0.07, 0.34], [0, 0.34]], 14), { surface: 'yellow', mud: 0.1 }, [at, spool, 0.12], [Math.PI / 2, 0, 0]);
        b.add(bar(0.022, 0.3, 8), { surface: 'bright', part: VALVE, worn: 0.6 }, [at, spool, 0.2], [Math.PI / 2, 0, 0]);
        b.add(bar(0.035, 0.03, 8), { surface: 'orange', part: VALVE }, [at, spool, 0.49], [Math.PI / 2, 0, 0]);
      } else {
        b.add(bar(0.022, 0.26, 8), steel, [at, spool, 0.1], [Math.PI / 2, 0, 0]);
        b.add(new THREE.TorusGeometry(0.13, 0.014, 5, 16), { surface: 'red', worn: 0.4 }, [at, spool, 0.36]);
        b.add(box(0.25, 0.02, 0.02, 0), { surface: 'red' }, [at, spool, 0.36]);
        b.add(box(0.02, 0.25, 0.02, 0), { surface: 'red' }, [at, spool, 0.36]);
      }
    }
  }

  // --- The ram preventers: a body, a bonnet bolted on each side, the operating cylinder and its tail rod.
  ramY.forEach((y, k) => {
    const last = k === rams - 1;
    b.add(box(0.94, 0.5, 0.74, 0.05), red, [0, y, 0]);
    b.add(turned([[0, 0], [0.4, 0], [0.4, 0.1], [0, 0.1]], 20), steel, [0, y + 0.25, 0]);
    for (const [i, s] of [-1, 1].entries()) {
      b.add(box(0.16, 0.46, 0.7, 0.035), { ...red, worn: 0.1 }, [s * 0.57, y, 0]);
      for (const z of [-0.29, -0.1, 0.1, 0.29]) for (const up of [-1, 1]) b.add(bar(0.026, 0.07, 6), { surface: 'steel', worn: 0.4 }, [s * 0.64, y + up * 0.17, z], [0, 0, (-s * Math.PI) / 2]);
      b.add(turned([[0, 0], [0.25, 0], [0.25, 0.05], [0.2, 0.07], [0.2, 0.44], [0.25, 0.46], [0.25, 0.53], [0.13, 0.55], [0.13, 0.75], [0.1, 0.76], [0, 0.76]], 16), red, [s * 0.64, y, 0], [0, 0, (-s * Math.PI) / 2]);
      const rods: Look = { surface: 'bright', worn: 0.7, ...(last ? { part: RAM[i]! } : {}) };
      // Open, the tail rod stands right out.
      b.add(bar(W.rodRadius, W.rodM + 0.12, 12), rods, [s * (BONNET_END - 0.12), y, 0], [0, 0, (-s * Math.PI) / 2]);
      b.add(bar(W.rodRadius + 0.02, 0.05, 12), { ...rods, surface: 'orange', worn: 0 }, [s * (BONNET_END + W.rodM - 0.05), y, 0], [0, 0, (-s * Math.PI) / 2]);
      // Opening and closing hoses, over the bonnet and back behind the stack.
      for (const [j, z] of [0.14, 0.24].entries()) {
        b.add(
          tube([[s * (0.78 + j * 0.3), y + 0.18, z * 0.6], [s * (0.76 + j * 0.28), y + 0.36, z + 0.08], [s * 0.55, y + 0.3, 0.46 + j * 0.05], [s * 0.42, y - 0.05, 0.47 + j * 0.05], [s * 0.4, 0.75, 0.5 + j * 0.05]], 0.019, 14, 5),
          { surface: 'rubber', part: HOSES, hang: (x, yy) => Math.min(1, Math.max(0, (Math.abs(x) - 0.4) * 2.5)) * Math.min(1, Math.abs(yy - y - 0.18) * 6) },
        );
      }
    }
  });

  // --- The annular: a wide body, a screwed head with lifting lugs, and the rubber you can see down its throat.
  const ay = top - 0.85;
  flange(b, steel, 0.46, 0.1, ay - 0.02, 12);
  b.add(turned([[0.4, 0], [0.62, 0.06], [0.64, 0.1], [0.64, 0.5], [0.6, 0.54]], 28), { surface: 'red', mud: 0.4 }, [0, ay + 0.08, 0]);
  b.add(turned([[0.62, 0], [0.62, 0.08], [0.5, 0.2], [0.36, 0.25], [0.3, 0.25], [0.24, 0.12]], 28), { surface: 'red', mud: 0.6 }, [0, ay + 0.6, 0]);
  for (let k = 0; k < 14; k++) {
    const a = (k / 14) * Math.PI * 2;
    b.add(box(0.07, 0.07, 0.05, 0.01), { surface: 'red', worn: 0.3 }, [Math.cos(a) * 0.63, ay + 0.64, Math.sin(a) * 0.63], [0, -a, 0]);
  }
  for (const a of [0.8, 0.8 + Math.PI]) b.add(new THREE.TorusGeometry(0.07, 0.022, 6, 12), { surface: 'yellow', worn: 0.5 }, [Math.cos(a) * 0.47, ay + 0.87, Math.sin(a) * 0.47], [0, -a, 0]);
  // The packer: a ribbed rubber doughnut whose hole shuts on the pipe.
  b.add(turned([[0.13, 0], [0.24, 0], [0.26, 0.05], [0.24, 0.12], [0.17, 0.14], [0.13, 0.1], [0.13, 0]], 20), { surface: 'rubber', part: PACKER }, [0, ay + 0.72, 0]);
  // The drill pipe down through it all.
  b.add(rod(0.063, 1.6, 10), { surface: 'pipe', mud: 0.7 }, [0, top + 0.5, 0]);
  for (const [j, z] of [-0.1, 0.12].entries()) {
    b.add(tube([[0.64, ay + 0.2 + j * 0.25, z], [0.9, ay + 0.3 + j * 0.2, z + 0.12], [0.85, ay - 0.3, 0.45], [0.55, 1.2, 0.55]], 0.024, 16, 6), { surface: 'rubber', part: HOSES, hang: (_x, y) => Math.min(1, Math.max(0, Math.min(ay + 0.2 - y, y - 1.2))) });
  }

  // The four lines from the closing unit (their far end is baked): in behind the stack and up it.
  for (let k = 0; k < 4; k++) {
    const y = 0.6 + 0.3375 * k;
    const x = 0.3 - k * 0.12;
    b.add(tube([[2.625, y, -0.45 + 0.0375 * k], [1.7, y - 0.15, -0.72], [0.8, y + 0.1, -0.78], [x, y + 0.5, -0.56], [x, ay + 0.1 - k * 0.15, -0.52]], 0.02, 16, 5), { surface: 'rubber' });
  }

  const { mesh, parts } = b.build(kit, 'bop', 6);
  return {
    mesh,
    update(rams01, annular, shudder) {
      parts[RAM[0]]!.makeTranslation(W.travelM * rams01, 0, 0);
      parts[RAM[1]]!.makeTranslation(-W.travelM * rams01, 0, 0);
      const s = 1 - 0.5 * annular;
      parts[PACKER]!.makeScale(s, 1 + 0.35 * annular, s).setPosition(0, -(ay + 0.72) * 0.35 * annular, 0);
      parts[VALVE]!.makeTranslation(0, 0, 0.16 * rams01);
      parts[HOSES]!.makeTranslation(shudder * 0.4, shudder * 0.5, shudder);
    },
  };
}
