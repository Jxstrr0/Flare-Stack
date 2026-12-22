// The shale shaker, built to move (rig v2, on the mud tank beside the
// doghouse). Mud comes in at the header box and pours over its weir onto the
// screens; two motors on a bridge shake the whole basket on four coil
// springs; the mud falls through and the cuttings walk up the slope, off the
// lip, down a chute and into the bin on the pad. The mud itself and the
// cuttings are src/render/mudflow.ts, which rides on the basket.
//
// The shaker's own frame: x across, z the way the cuttings go, y up from the
// tank's deck, its middle at gear.json shaker.at.

import * as THREE from 'three';
import tuning from '../../data/tuning/gear.json';
import { box, place, tube, turned, type MachineKit } from '../machine';
import { GearBuilder, bar, pipeRun, sidePlate, spring, type Gear, type Look } from './kit';

const S = tuning.shaker;

/** Height of the screens over the deck at `z` along the shaker: they climb toward the lip. */
export function screenY(z: number): number {
  return S.screen.y0 + ((z - S.screen.z0) / (S.screen.z1 - S.screen.z0)) * S.screen.riseM;
}

const BASKET = 1;
const HEAP = 2;

export interface ShakerSteel {
  mesh: THREE.Mesh;
  /** `basket` is how far the basket is off its rest, metres; `heap` how full the bin is, 0 to 1. */
  update(basket: THREE.Vector3, rock: number, heap: number): void;
}

function build(kit: MachineKit): Gear {
  const deckUpM = S.at[1]!;
  const b = new GearBuilder();
  const frame: Look = { surface: 'blue', mud: 0.55 };
  const basket: Look = { surface: 'white', part: BASKET, mud: 0.45 };
  const steel: Look = { surface: 'steel', mud: 0.25 };
  const half = S.halfWidth;

  // --- The skid: two beams, three cross members, and the pan the mud falls into.
  for (const x of [-1, 1]) {
    b.add(box(0.16, 0.05, 2.7), frame, [x * (half + 0.1), 0.025, 0]);
    b.add(box(0.05, 0.14, 2.7), frame, [x * (half + 0.1), 0.12, 0]);
    b.add(box(0.16, 0.05, 2.7), frame, [x * (half + 0.1), 0.215, 0]);
  }
  for (const z of [-1.0, 0.1, 1.15]) b.add(box(half * 2, 0.14, 0.12), frame, [0, 0.13, z]);
  // The pan's four sloped sides.
  b.add(box(0.03, 0.42, 2.2), { ...frame, mud: 0.9 }, [-half + 0.1, 0.4, 0.05], [0, 0, 0.25]);
  b.add(box(0.03, 0.42, 2.2), { ...frame, mud: 0.9 }, [half - 0.1, 0.4, 0.05], [0, 0, -0.25]);
  b.add(box(half * 2 - 0.16, 0.36, 0.03), { ...frame, mud: 0.9 }, [0, 0.38, 1.13]);

  // --- The header box: a tub with its lid off, a weir lip along the front, ribs outside.
  const H = S.header;
  const zMid = (H.z0 + H.z1) / 2;
  const deep = H.z1 - H.z0;
  const wide = half + 0.06;
  for (const x of [-1, 1]) b.add(box(0.04, H.topM, deep), frame, [x * wide, H.topM / 2, zMid]);
  b.add(box(wide * 2, H.topM, 0.04), frame, [0, H.topM / 2, H.z0]);
  b.add(box(wide * 2, H.weirM, 0.04), { ...frame, mud: 0.95 }, [0, H.weirM / 2, H.z1]);
  b.add(box(wide * 2, 0.05, 0.1), { ...steel, mud: 0.7 }, [0, H.weirM, H.z1 + 0.03], [0.5, 0, 0]);
  b.add(box(wide * 2 + 0.1, 0.05, 0.09), frame, [0, H.topM, H.z0]);
  for (const x of [-1, 1]) b.add(box(0.09, 0.05, deep), frame, [x * wide, H.topM, zMid]);
  for (const x of [-0.6, 0, 0.6]) b.add(box(0.05, H.topM - 0.1, 0.06), frame, [x, H.topM / 2, H.z0 - 0.05]);
  // The bypass gate's hand wheel on the side toward the walkway.
  b.add(new THREE.TorusGeometry(0.13, 0.014, 6, 20), { surface: 'red', mud: 0.2 }, [wide + 0.16, 1.0, zMid], [0, Math.PI / 2, 0]);
  b.add(bar(0.016, 0.16, 8), steel, [wide + 0.02, 1.0, zMid], [0, 0, -Math.PI / 2]);
  for (const a of [0, 1, 2]) b.add(bar(0.009, 0.26, 6), { surface: 'red', mud: 0.2 }, [wide + 0.16, 1.0 - Math.cos((a * Math.PI) / 3) * 0.13, zMid - Math.sin((a * Math.PI) / 3) * 0.13], [(a * Math.PI) / 3, 0, 0]);

  // --- The basket: two cut plates, tubes across, the screens' frames.
  const { z0, z1 } = S.screen;
  const side: [number, number][] = [
    [z0 - 0.02, screenY(z0) - 0.2],
    [z1 - 0.3, screenY(z1) - 0.24],
    [z1 + 0.06, screenY(z1) - 0.08],
    [z1 + 0.06, screenY(z1) + 0.12],
    [z1 - 0.35, screenY(z1) + 0.24],
    [0.45, screenY(0.45) + 0.42],
    [-0.45, screenY(-0.45) + 0.46],
    [z0 + 0.12, screenY(z0) + 0.3],
    [z0 - 0.02, screenY(z0) + 0.24],
  ];
  for (const x of [-1, 1]) {
    b.add(sidePlate(side, 0.022, [{ x: -0.62, y: screenY(-0.6) + 0.28, r: 0.07 }, { x: 0.62, y: screenY(0.6) + 0.26, r: 0.06 }]), basket, [x * half, 0, 0]);
    // Stiffeners along the plate, and the rolled edge up top.
    b.add(box(0.05, 0.05, z1 - z0), basket, [x * (half + 0.03), screenY(0) - 0.05, 0.05], [-Math.atan2(S.screen.riseM, z1 - z0), 0, 0]);
    for (const z of [-0.75, 0.05, 0.75]) b.add(box(0.045, 0.42, 0.05), basket, [x * (half + 0.03), screenY(z) + 0.14, z]);
    // Bolt heads where the tubes land.
    for (const z of [-0.85, -0.3, 0.25, 0.8]) b.add(turned([[0, 0], [0.024, 0], [0.024, 0.016], [0, 0.016]], 6), { ...steel, part: BASKET }, [x * (half + 0.012), screenY(z) - 0.13, z], [0, 0, x < 0 ? Math.PI / 2 : -Math.PI / 2]);
  }
  for (const z of [-0.85, -0.3, 0.25, 0.8]) b.add(bar(0.035, half * 2, 10), basket, [-half, screenY(z) - 0.13, z], [0, 0, -Math.PI / 2]);
  // Three screen panels: the woven top, and a frame round each held by wedges.
  const slope = -Math.atan2(S.screen.riseM, z1 - z0);
  const long = (z1 - z0) / 3;
  for (let k = 0; k < 3; k++) {
    const z = z0 + long * (k + 0.5);
    b.add(new THREE.PlaneGeometry(half * 2 - 0.05, long - 0.03, 1, 1).rotateX(-Math.PI / 2), { surface: 'screen', part: BASKET, mud: 0.35 }, [0, screenY(z), z], [slope, 0, 0]);
    b.add(box(half * 2 - 0.05, 0.03, 0.045), { surface: 'steelDark', part: BASKET, mud: 0.75 }, [0, screenY(z + long / 2) - 0.008, z + long / 2 - 0.02], [slope, 0, 0]);
    for (const x of [-1, 1]) {
      b.add(box(0.045, 0.03, long - 0.02), { surface: 'steelDark', part: BASKET, mud: 0.7 }, [x * (half - 0.045), screenY(z) + 0.012, z], [slope, 0, 0]);
      b.add(box(0.035, 0.05, 0.16), { surface: 'orange', part: BASKET, mud: 0.5 }, [x * (half - 0.04), screenY(z) + 0.05, z], [slope + 0.09, 0, 0]);
    }
  }

  // --- The bridge and its two motors, set at 45 degrees so they throw the cuttings up the slope.
  const M = S.motors;
  const my = screenY(M.z) + M.upM;
  b.add(box(half * 2 + 0.02, 0.05, 0.42), basket, [0, my - 0.17, M.z]);
  b.add(box(half * 2 + 0.02, 0.16, 0.04), basket, [0, my - 0.25, M.z - 0.19]);
  b.add(box(half * 2 + 0.02, 0.16, 0.04), basket, [0, my - 0.25, M.z + 0.19]);
  const motor: Look = { surface: 'blue', part: BASKET, mud: 0.25 };
  for (const x of [-1, 1]) {
    const at = (up: number, along: number): [number, number, number] => [x * M.apartM, my + up * 0.8 + along * 0.6, M.z - up * 0.6 + along * 0.8];
    const lean: [number, number, number] = [Math.PI / 2 - Math.asin(0.6), 0, 0];
    // The body with its cooling fins, a domed cover on each end over the weights.
    const fins: [number, number][] = [[0, -0.2], [0.1, -0.2]];
    for (let k = 0; k < 9; k++) fins.push([0.1, -0.18 + k * 0.04], [0.122, -0.178 + k * 0.04], [0.122, -0.162 + k * 0.04], [0.1, -0.16 + k * 0.04]);
    fins.push([0.1, 0.2], [0, 0.2]);
    b.add(turned(fins, 18), motor, at(0, 0), lean);
    for (const e of [-1, 1]) b.add(turned([[0, 0], [0.128, 0], [0.128, 0.012], [0.112, 0.02], [0.104, 0.1], [0.06, 0.13], [0, 0.135]], 18), { ...motor, surface: 'white' }, at(0, e * 0.2), e > 0 ? lean : [lean[0] + Math.PI, 0, 0]);
    // Its foot, and the box the cable goes into.
    b.add(box(0.2, 0.05, 0.3), motor, at(-0.13, 0), [-Math.asin(0.6), 0, 0]);
    b.add(box(0.12, 0.09, 0.13), motor, at(0.14, 0.02), [-Math.asin(0.6), 0, 0]);
    b.add(turned([[0, 0], [0.02, 0], [0.02, 0.05], [0, 0.05]], 8), steel, [x * M.apartM + x * 0.06, my + 0.14, M.z - 0.05], [0, 0, x < 0 ? Math.PI / 2 : -Math.PI / 2]);
    // The cable loops from the motor (moving) down to the skid (still).
    const from: [number, number, number] = [x * (M.apartM + 0.1), my + 0.14, M.z - 0.05];
    const to: [number, number, number] = [x * (half + 0.18), 0.3, M.z - 0.35];
    b.add(
      tube([from, [x * (half + 0.12), my + 0.2, M.z - 0.12], [x * (half + 0.26), my - 0.35, M.z - 0.3], to], 0.013, 14, 6),
      { surface: 'rubber', part: BASKET, mud: 0.3, hang: (_x, y) => Math.min(1, Math.max(0, (y - to[1]) / (from[1] - to[1]))) },
    );
    // The two motors take turns lifting: a tie between them keeps them together.
  }

  // --- The four springs: the foot on the skid stays, the top goes with the basket.
  const G = S.springs;
  for (const x of [-1, 1]) {
    for (const z of G.z) {
      const px = x * (half + 0.1);
      const top = G.footM + G.highM;
      b.add(box(0.2, 0.03, 0.22), frame, [px, G.footM - 0.015, z]);
      b.add(box(0.14, G.footM - 0.24, 0.12), frame, [px, (G.footM + 0.22) / 2, z]);
      b.add(spring(0.062, 0.0125, G.highM, 5), { surface: 'yellow', mud: 0.3, part: BASKET, hang: (_x, y) => Math.min(1, Math.max(0, (y - G.footM) / G.highM)) }, [px, G.footM, z]);
      b.add(turned([[0, 0], [0.08, 0], [0.08, 0.02], [0.03, 0.035], [0, 0.035]], 14), basket, [px, top - 0.002, z]);
      b.add(box(0.2, 0.035, 0.24), basket, [x * (half + 0.09), top + 0.03, z]);
      b.add(sidePlate([[-0.1, 0], [0.1, 0], [0.03, 0.24], [-0.03, 0.24]], 0.02), basket, [x * (half + 0.05), top + 0.045, z]);
    }
  }

  // --- The chute off the lip, over the end of the tank and down to the bin on the pad.
  const C = S.chute;
  const run = Math.hypot(C.z1 - C.z0, C.y0 - C.y1);
  const tilt = Math.atan2(C.y0 - C.y1, C.z1 - C.z0);
  const chuteMid: [number, number, number] = [0, (C.y0 + C.y1) / 2, (C.z0 + C.z1) / 2];
  b.add(box(C.halfWidth * 2, 0.03, run), { surface: 'steel', mud: 0.95 }, chuteMid, [tilt, 0, 0]);
  for (const x of [-1, 1]) {
    b.add(box(0.03, 0.24, run), { ...frame, mud: 0.8 }, [x * C.halfWidth, chuteMid[1] + 0.1, chuteMid[2] + 0.04], [tilt, 0, 0]);
    b.add(box(0.07, 0.07, 0.95), frame, [x * (C.halfWidth - 0.1), 0.3, 1.35], [Math.PI / 2 - 0.05, 0, 0]);
  }

  // --- The cuttings bin on the pad, ribbed like a skip, with the heap in it.
  const B = S.bin;
  const pad = -deckUpM;
  const bz = (B.z0 + B.z1) / 2;
  const bin: Look = { surface: 'orange', mud: 0.7 };
  b.add(box(B.halfWidth * 2, 0.06, B.z1 - B.z0), bin, [0, pad + 0.12, bz]);
  for (const x of [-1, 1]) {
    b.add(box(0.05, B.highM, B.z1 - B.z0), bin, [x * B.halfWidth, pad + 0.1 + B.highM / 2, bz]);
    b.add(box(0.1, 0.09, B.z1 - B.z0 + 0.08), bin, [x * B.halfWidth, pad + 0.1 + B.highM, bz]);
    for (let k = 0; k < 5; k++) b.add(box(0.06, B.highM - 0.1, 0.08), bin, [x * (B.halfWidth + 0.05), pad + 0.1 + B.highM / 2, B.z0 + 0.2 + ((B.z1 - B.z0 - 0.4) * k) / 4]);
    b.add(box(0.14, 0.12, B.z1 - B.z0 + 0.3), { ...bin, surface: 'steelDark' }, [x * (B.halfWidth - 0.25), pad + 0.05, bz]);
  }
  for (const z of [B.z0, B.z1]) {
    b.add(box(B.halfWidth * 2, B.highM, 0.05), bin, [0, pad + 0.1 + B.highM / 2, z]);
    b.add(box(B.halfWidth * 2 + 0.08, 0.09, 0.1), bin, [0, pad + 0.1 + B.highM, z]);
    for (const x of [-0.7, 0, 0.7]) b.add(box(0.08, B.highM - 0.1, 0.06), bin, [x, pad + 0.1 + B.highM / 2, z + Math.sign(z - bz) * 0.05]);
  }
  b.add(heap(B.halfWidth - 0.03, (B.z1 - B.z0) / 2 - 0.03, B.highM), { surface: 'earth', part: HEAP, mud: 0.35 }, [0, 0, 0]);

  return b.build(kit, 'shaker', 3);
}

/**
 * The flowline from the bell nipple under the rig floor to the back of the
 * header box. A mesh of its own: it reaches so far under the floor that the
 * whole shaker would be drawn from the driller's seat if they were one.
 */
function flowline(kit: MachineKit, floorHeight: number, floorHalf: number): THREE.Mesh {
  const [ox, deckUpM, oz] = S.at as [number, number, number];
  const F = S.flowline;
  const H = S.header;
  const startY = floorHeight + F.fromY - deckUpM;
  const inbound = [
    [-floorHalf - 0.35 - ox, startY, F.fromZ - oz],
    [F.outX - ox, startY + (F.inletUpM - startY) * 0.5, F.fromZ + 0.15 - oz],
    [F.outX - ox, F.inletUpM + 0.04, F.backZ - oz],
    [0, F.inletUpM, F.backZ - oz],
    [0, F.inletUpM, H.z0 + 0.01],
  ] as const;
  const flange = turned([[F.radius, 0], [F.radius + 0.07, 0], [F.radius + 0.07, 0.035], [F.radius, 0.035]], 18);
  const pipe = kit.mesh([
    place(pipeRun(inbound, F.radius, 0.5, 14), 'steel', { mud: 0.45 }),
    place(flange, 'steel', { at: [0, F.inletUpM, H.z0 - 0.05], turn: [Math.PI / 2, 0, 0], mud: 0.25 }),
  ]);
  pipe.name = 'flowline';
  return pipe;
}

/** The heap of cuttings, one metre-scale mound: its part's matrix lifts it as the bin fills. */
function heap(halfX: number, halfZ: number, high: number): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(halfX * 2, halfZ * 2, 12, 12).rotateX(-Math.PI / 2);
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) / halfX;
    const z = p.getZ(i) / halfZ;
    // Steepest under the chute, at the end nearest the tank.
    const mound = Math.max(0, 1 - Math.hypot(x * 0.8, z + 0.35) * 0.8);
    const lumps = Math.sin(x * 9 + z * 4) * Math.sin(z * 11 - x * 3) * 0.05;
    p.setY(i, high * (0.45 + 0.6 * mound + lumps));
  }
  g.computeVertexNormals();
  return g;
}

/** The shaker's steel, for a rig floor `floorHeight` over the pad and `floorHalf` out to its edge (where the flowline comes from). */
export function createShakerSteel(kit: MachineKit, floorHeight: number, floorHalf: number): ShakerSteel {
  const { mesh, parts } = build(kit);
  mesh.add(flowline(kit, floorHeight, floorHalf));
  const deckUpM = S.at[1]!;
  const turn = new THREE.Matrix4();
  const back = new THREE.Matrix4().makeTranslation(0, -1, 0);
  const B = S.bin;
  return {
    mesh,
    update(basket, rock, full) {
      // The basket's throw, and a little rock about its middle.
      parts[BASKET]!.makeTranslation(basket.x, basket.y + 1, basket.z).multiply(turn.makeRotationX(rock)).multiply(back);
      parts[HEAP]!.makeScale(1, 0.15 + 0.75 * full, 1).setPosition(0, -deckUpM + 0.12, (B.z0 + B.z1) / 2);
    },
  };
}
