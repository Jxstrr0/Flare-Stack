// Rig move day (Kelbo's pick, 22 Dec 2026): between wells the rig goes to its
// next one, in one short scene that can be skipped. It shows the machinery
// and changes nothing in the game.
//
//   - by road: laid down, trucked to the next lease and stood up (road.ts);
//   - on a pad: walked to the next well with its mast up (walk.ts);
//   - offshore: the jackup's hull comes down into the sea, its legs go up and
//     tugs tow it; the semi pumps out its ballast and is towed; the drillship
//     steams there herself (afloat.ts).
//
// plan.ts has the running order and the cameras, src/data/tuning/move.json
// every number. rig.ts draws what `update` says.

import type * as THREE from 'three';
import type { MachineKit } from '../machine';
import type { KitStyle } from '../rigkit/style';
import type { SeaView } from '../sea';
import type { AddShadow } from '../shadows';
import type { Shot } from '../shot';
import { createSeaMove } from './afloat';
import type { PieceBox } from './parts';
import type { MoveKind, MoveWay, ShotName } from './plan';
import { createRoadMove } from './road';
import { createPadWalk } from './walk';

/** What the rest of the scene needs to know this frame. */
export interface MoveLook {
  name: ShotName;
  shot: Shot;
  /** A matrix for each of PARTS, for the baked rig; left out when it stays in one piece. */
  parts?: readonly THREE.Matrix4[];
  /** The lowest and highest shown of a part that travels in sections, metres in the rig's frame. */
  keep?: readonly (THREE.Vector2 | undefined)[];
  /** Where the mast and all it carries is, from where it stands upright. */
  mast: THREE.Matrix4;
  /** The rig's floor goes with the mast (a pad walk), the drawworks and all. */
  whole?: boolean;
  /** What still stands on the lease: the mast in it, the rig's floor, and anything at all. */
  shows: { mast: boolean; floor: boolean; lease: boolean };
  /** The light tower on the V-door side has been hauled away. */
  towerGone: boolean;
  /** The derrick's floods may come on: it is standing and wired up. */
  floods: boolean;
  /** Offshore: how far the water is up the rig and the jackup's legs are up through its hull, m, how far it has sailed, m, and the highest waves it moves in. */
  sea?: { upM: number; legsM: number; sailedM: number; calmM: number };
}

export interface RigMove {
  group: THREE.Group;
  /** Which part each baked piece is (for BakedRig.takeApart). */
  which?(paint: string, box: PieceBox): number;
  /** Puts everything where it is `t` seconds into the move. */
  update(kind: MoveKind, t: number, aspect: number): MoveLook;
  /** Lights the road like the land it crosses, and the dust or snow the trucks raise by `lit`. */
  setGround?(ground: THREE.Color, glow: number, cover: number, lit: THREE.Color): void;
  /** Floats the tugs on the water as it is now. */
  float?(sea: SeaView, lit: THREE.Color): void;
  shadows(add: AddShadow): void;
  dispose(): void;
}

/** Sets up a move the given `way`, for a rig drawn as `style` in `region`; `seaM` is the water's height at work offshore. */
export function createRigMove(kit: MachineKit, way: MoveWay, style: KitStyle, region: string | null, seaM: number, small: boolean): RigMove {
  if (way === 'pad') return createPadWalk(kit, style, small);
  if (way !== 'road') return createSeaMove(kit, way, style, seaM, small);
  return createRoadMove(kit, style, region, small);
}
