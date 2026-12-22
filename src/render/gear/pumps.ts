// The mud pumps: triplexes that stroke at the driller's real pump rate. In
// each one a crank drives three crossheads a third of a turn apart, and their
// polished rods run in and out of the liners through the open cradle. All the
// pumps are one mesh.
//
// The crank's angle is added up a frame at a time (never speed times the
// clock), so a change of rate can't make a rod jump.

import * as THREE from 'three';
import tuning from '../../data/tuning/gear.json';
import { box, rod, turned, type MachineKit } from '../machine';
import { kitSizes, type KitStyle } from '../rigkit/style';
import { GearBuilder, bar, pipeRun, sidePlate, type Look } from './kit';

const P = tuning.pumps;
/** What moves on each pump: three rods and the sheave. */
const MOVING = 4;

/** How far a crosshead is from the middle of its stroke, metres (+ toward the crank), with the crank turned `angle` radians from there. */
export function crossheadAt(angle: number): number {
  const r = P.strokeM / 2;
  const swing = r * Math.sin(angle);
  // The slider-crank: crank throw plus what the connecting rod's lean takes off.
  return r * Math.cos(angle) + (P.rodM - Math.sqrt(P.rodM ** 2 - swing ** 2));
}

export interface Pumps {
  mesh: THREE.Mesh;
  /** `spm` is each pump's strokes a minute, `dt` real seconds. */
  update(spm: number, dt: number, still: boolean): void;
  /** For the tests: strokes a minute as drawn now. */
  readonly rate: number;
}

function addPump(b: GearBuilder, z: number, first: number): void {
  const [f0, f1] = P.fluid as [number, number];
  const [p0, p1] = P.power as [number, number];
  const deck = P.deckUpM;
  const bore = deck + P.boreUpM;
  const frame: Look = { surface: 'steelDark', mud: 0.35 };
  const paint: Look = { surface: 'red', mud: 0.12 };
  const steel: Look = { surface: 'steel', mud: 0.2 };

  // --- The skid: two runners, cross members, a chequer-plate deck.
  for (const s of [-1, 1]) b.add(box(6.2, 0.26, 0.2), frame, [-20.5, deck - 0.15, z + s * 1.85]);
  for (const x of [-23.2, -21.6, -19.6, -17.8]) b.add(box(0.18, 0.2, 3.7), frame, [x, deck - 0.14, z]);
  b.add(box(6.2, 0.03, 3.98, 0), frame, [-20.5, deck - 0.02, z]);

  // --- The power end: a cast case with a sloped back, a lid of inspection covers and ribs.
  const mid = (p0 + p1) / 2;
  const half = (p1 - p0) / 2;
  const outline: [number, number][] = [[-half, 0], [half, 0], [half, 0.75], [half - 0.35, 1.35], [half - 0.95, 1.5], [-0.35, 1.28], [-half, 1.05]];
  // sidePlate draws it across x: turned so the pump runs along x.
  b.add(sidePlate(outline, 1.7), paint, [mid, deck, z], [0, Math.PI / 2, 0]);
  for (const s of [-1, 1]) {
    for (const x of [-1.1, -0.45, 0.2, 0.85]) b.add(box(0.07, 0.95, 0.06), paint, [mid + x, deck + 0.5, z + s * 0.87]);
    b.add(box(2 * half + 0.1, 0.1, 0.16), paint, [mid, deck + 0.05, z + s * 0.9]);
    // The crankshaft's bearing cap, its ring of bolts.
    b.add(turned([[0, 0], [0.36, 0], [0.36, 0.06], [0.3, 0.1], [0, 0.1]], 18), paint, [mid + 0.55, deck + 0.72, z + s * 0.85], [(s * Math.PI) / 2, 0, 0]);
    for (let k = 0; k < 8; k++) {
      const a = (k * Math.PI) / 4;
      b.add(turned([[0, 0], [0.025, 0], [0.025, 0.03], [0, 0.03]], 6), steel, [mid + 0.55 + Math.cos(a) * 0.32, deck + 0.72 + Math.sin(a) * 0.32, z + s * 0.9], [(s * Math.PI) / 2, 0, 0]);
    }
  }
  b.add(box(0.75, 0.05, 1.2), { ...steel, worn: 0.2 }, [mid - 0.95, deck + 1.2, z], [0, 0, 0.17]);
  for (const s of [-1, 1]) b.add(pipeRun([[mid - 1.15, deck + 1.16, z + s * 0.3], [mid - 1.15, deck + 1.3, z + s * 0.3], [mid - 0.75, deck + 1.37, z + s * 0.3], [mid - 0.75, deck + 1.23, z + s * 0.3]], 0.014, 0.04, 6), steel);

  // --- The cradle: open, a trough under it, the rods in sight.
  b.add(box(p0 - f1, 0.05, 1.7), { ...frame, mud: 0.9 }, [(p0 + f1) / 2, deck + 0.24, z]);
  for (const s of [-1, 1]) {
    b.add(box(p0 - f1, 0.22, 0.07), paint, [(p0 + f1) / 2, deck + 0.36, z + s * 0.86]);
    for (const y of [0.32, 0.98]) b.add(bar(0.035, p0 - f1 + 0.1, 8), steel, [p0 + 0.02, deck + y, z + s * 0.8], [0, 0, Math.PI / 2]);
  }

  // --- The fluid end: three modules side by side, their caps, the suction and discharge.
  for (let i = 0; i < 3; i++) {
    const zz = z + (i - 1) * P.boreZ;
    b.add(box(f1 - f0, 1.15, P.boreZ - 0.05, 0.035), { ...paint, mud: 0.4 }, [(f0 + f1) / 2, deck + 0.68, zz]);
    // The liner's clamp ring on the cradle side, the threaded cap on the far one.
    b.add(turned([[0.12, 0], [0.2, 0], [0.2, 0.1], [0.14, 0.13]], 14), { ...steel, worn: 0.3 }, [f1, bore, zz], [0, 0, -Math.PI / 2]);
    b.add(turned([[0, 0], [0.19, 0], [0.19, 0.08], [0.1, 0.09], [0.1, 0.14], [0, 0.14]], 12), { surface: 'steelDark', worn: 0.4 }, [f0, bore, zz], [0, 0, Math.PI / 2]);
    b.add(turned([[0, 0], [0.17, 0], [0.17, 0.09], [0.08, 0.1], [0.08, 0.15], [0, 0.15]], 12), { surface: 'steelDark', worn: 0.4 }, [(f0 + f1) / 2 + 0.12, deck + 1.25, zz]);
    // The crosshead's extension, the polished rod and the clamp between them.
    const part = first + i;
    const midway = (f1 + p0) / 2;
    b.add(bar(0.055, 1.85, 12), { surface: 'bright', part, worn: 0.6 }, [p0 + 0.75, bore, zz], [0, 0, Math.PI / 2]);
    b.add(turned([[0.05, 0], [0.1, 0], [0.1, 0.05], [0.12, 0.05], [0.12, 0.11], [0.05, 0.11]], 12), { surface: 'steel', part, worn: 0.5 }, [midway + 0.055, bore, zz], [0, 0, Math.PI / 2]);
    b.add(box(0.035, 0.13, 0.05), { surface: 'orange', part }, [midway, bore + 0.14, zz]);
    // The wiper the rod runs through, greasy.
    b.add(turned([[0.056, 0], [0.13, 0], [0.13, 0.05], [0.056, 0.05]], 12), { surface: 'grease' }, [p0 + 0.01, bore, zz], [0, 0, Math.PI / 2]);
  }
  b.add(bar(0.14, 1.9, 12), { ...steel, mud: 0.5 }, [f0 + 0.35, deck + 0.02, z - 0.95], [Math.PI / 2, 0, 0]);
  // The discharge block, and the pulsation dampener under the line to the standpipe.
  b.add(bar(0.12, 1.6, 12), steel, [-22.4, deck + 1.36, z - 0.8], [Math.PI / 2, 0, 0]);
  b.add(turned([[0, 0], [0.14, 0], [0.14, 0.05], [0.11, 0.08], [0.34, 0.2], [0.42, 0.4], [0.42, 0.52], [0.34, 0.72], [0.15, 0.84], [0.15, 0.92], [0, 0.92]], 18), { surface: 'yellow', mud: 0.1 }, [-22.4, deck + 1.36, z]);

  // --- The motor on the power end's back, and the belts down to the sheave.
  const my = deck + 2.15;
  const mx = mid + 0.75;
  for (const s of [-1, 1]) b.add(box(0.95, 0.12, 0.14), frame, [mx, deck + 1.5, z + s * 0.45]);
  b.add(turned([[0, 0], [0.42, 0], [0.5, 0.08], [0.5, 1.12], [0.42, 1.2], [0, 1.2]], 18), { surface: 'blue', mud: 0.08 }, [mx, my - 0.02, z - 0.6], [Math.PI / 2, 0, 0]);
  for (let k = 0; k < 7; k++) b.add(turned([[0.5, 0], [0.54, 0.01], [0.54, 0.03], [0.5, 0.04]], 18), { surface: 'blue' }, [mx, my - 0.02, z - 0.42 + k * 0.14], [Math.PI / 2, 0, 0]);
  b.add(box(0.5, 0.35, 0.5), { surface: 'blue' }, [mx, my + 0.6, z]);
  // The guard's back plate and rim: open, so the sheave shows.
  const sheaveY = deck + 0.72;
  const sheaveX = mid + 0.55;
  const face = z + 1.0;
  b.add(rod(0.1, 0.5, 10), { surface: 'bright' }, [sheaveX, sheaveY, face], [Math.PI / 2, 0, 0]);
  const wheel: Look = { surface: 'steelDark', part: first + 3, worn: 0.15 };
  b.add(turned([[0.44, 0], [0.56, 0], [0.53, 0.03], [0.53, 0.05], [0.56, 0.08], [0.53, 0.11], [0.53, 0.13], [0.56, 0.16], [0.44, 0.16]], 28), wheel, [sheaveX, sheaveY, face], [Math.PI / 2, 0, 0]);
  b.add(turned([[0.44, 0.16], [0.44, 0]], 28), wheel, [sheaveX, sheaveY, face], [Math.PI / 2, 0, 0]);
  b.add(turned([[0, 0], [0.13, 0], [0.13, 0.2], [0, 0.2]], 12), wheel, [sheaveX, sheaveY, face - 0.02], [Math.PI / 2, 0, 0]);
  for (let k = 0; k < 5; k++) {
    const a = (k * Math.PI * 2) / 5;
    b.add(box(0.36, 0.09, 0.05), wheel, [sheaveX + Math.cos(a) * 0.29, sheaveY + Math.sin(a) * 0.29, face + 0.08], [0, 0, a]);
  }
  b.add(rod(0.2, 0.18, 16), wheel, [sheaveX, sheaveY, face + 0.08], [Math.PI / 2, 0, 0]);
  b.add(rod(0.2, 0.16, 16), { surface: 'steelDark' }, [mx, my, face + 0.08], [Math.PI / 2, 0, 0]);
  // The belts: two straight runs between the sheaves.
  const lean = Math.atan2(my - sheaveY, mx - sheaveX);
  const long = Math.hypot(my - sheaveY, mx - sheaveX);
  for (const s of [-1, 1]) b.add(box(long, 0.02, 0.13, 0), { surface: 'rubber' }, [(mx + sheaveX) / 2 - s * Math.sin(lean) * 0.385, (my + sheaveY) / 2 + s * Math.cos(lean) * 0.385, face + 0.08], [0, 0, lean - s * Math.asin(0.36 / long)]);
}

/** The mud pumps of a rig of `style`, on its lease. */
export function createPumps(kit: MachineKit, style: KitStyle): Pumps {
  const size = kitSizes(style) as { floorHeight: number; mudPumps?: number };
  const zs = P.z.slice(0, size.mudPumps ?? 2);
  const b = new GearBuilder();
  zs.forEach((z, i) => addPump(b, z, 1 + i * MOVING));
  const { mesh, parts } = b.build(kit, 'mud-pumps', 1 + zs.length * MOVING);
  mesh.position.y = -size.floorHeight;
  const sheaveAt = [(P.power[0]! + P.power[1]!) / 2 + 0.55, P.deckUpM + 0.72] as const;
  const turn = new THREE.Matrix4();
  let rate: number | null = null;
  let crank = 0;
  return {
    mesh,
    get rate() {
      return rate ?? 0;
    },
    update(spm, dt, still) {
      rate = rate === null || still ? spm : rate + (spm - rate) * (1 - Math.exp(-dt / P.easeS));
      if (rate < 0.2 && spm <= 0) rate = 0;
      if (!still) crank = (crank + (rate / 60) * Math.PI * 2 * dt) % (Math.PI * 200);
      zs.forEach((_, i) => {
        // The pumps never quite keep step with each other.
        const at = crank + i * 0.9;
        for (let k = 0; k < 3; k++) parts[1 + i * MOVING + k]!.makeTranslation(crossheadAt(at + (k * Math.PI * 2) / 3), 0, 0);
        parts[4 + i * MOVING]!.makeTranslation(sheaveAt[0], sheaveAt[1], 0).multiply(turn.makeRotationZ(-at * P.gearRatio)).multiply(turn.makeTranslation(-sheaveAt[0], -sheaveAt[1], 0));
      });
    },
  };
}
