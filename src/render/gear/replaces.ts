// Which pieces of rig v2's bake the moving gear stands in for (gear.json
// `replaces`). rig.ts leaves these out as the rig loads (rigkit/hide.ts), so nothing is
// drawn twice and no rig has to be baked again.

import tuning from '../../data/tuning/gear.json';
import { stackTop } from './bop';
import { kitSizes, type KitStyle } from '../rigkit/style';

/** One region to clear: a box (heights over the pad) or a run of pipe, and the paints to drop in it. */
interface Replaced {
  paints: string[];
  /** x0, x1, y0, y1, z0, z1; a null y1 is the top of the rig's BOP stack. */
  box?: (number | null)[];
  /** Corners of a run; a null height is the bake's flowline height at the floor. */
  along?: (number | null)[][];
  within?: number;
}

const ALL: Replaced[] = [...tuning.shaker.replaces, ...tuning.pumps.replaces, ...tuning.bop.replaces, ...tuning.pits.replaces, ...tuning.closing.replaces];

/** Every paint they use, so meshes of other paints are passed over. */
export const GEAR_PAINTS = [...new Set(ALL.flatMap((r) => r.paints))];

/** Says whether a baked triangle of `paint`, its middle at (x, y, z) in the rig's frame, is one the gear replaces. */
export function replacedIn(style: KitStyle): (paint: string, x: number, y: number, z: number) => boolean {
  const { floorHeight, floorHalf, bopRams = 2 } = kitSizes(style) as { floorHeight: number; floorHalf: number; bopRams?: number };
  const stack = stackTop(bopRams).top + 0.05;
  return (paint, x, y, z) => {
    const up = y + floorHeight;
    return ALL.some((r) => {
      if (!r.paints.includes(paint)) return false;
      if (r.box) {
        const [x0, x1, y0, y1, z0, z1] = r.box.map((v) => v ?? stack) as [number, number, number, number, number, number];
        return x > x0 && x < x1 && up > y0 && up < y1 && z > z0 && z < z1;
      }
      // The flowline leaves the floor's edge: only the run past that is ours.
      const [a, b] = r.along!.map(([px, py, pz], i) => [i === 0 ? -floorHalf - 0.4 : px!, py ?? floorHeight + tuning.shaker.flowline.fromY, pz!]) as [number[], number[]];
      if (x > a[0]!) return false;
      const d = b.map((v, k) => v - a[k]!);
      const p = [x - a[0]!, up - a[1]!, z - a[2]!];
      const t = Math.min(1, Math.max(0, (p[0]! * d[0]! + p[1]! * d[1]! + p[2]! * d[2]!) / (d[0]! ** 2 + d[1]! ** 2 + d[2]! ** 2)));
      return Math.hypot(p[0]! - t * d[0]!, p[1]! - t * d[1]!, p[2]! - t * d[2]!) < r.within!;
    });
  };
}
