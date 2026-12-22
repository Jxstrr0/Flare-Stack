// The mud hose: from the gooseneck at the top of the standpipe down the mast
// and back up to the top drive, hanging in a loop that opens and closes as the
// top drive travels. It throbs with the pump strokes, stiffens as the pressure
// comes on and swings when the top drive starts, stops or the wind blows.
//
// Its shape is worked out, not simulated: a hose of one length with both ends
// pointing down hangs as two straight legs and half a turn, so it can't tangle
// or stretch at 4x or Skip. Only the swing is a (damped) spring.

import * as THREE from 'three';
import tuning from '../../data/tuning/gear.json';
import { rod, turned, type MachineKit } from '../machine';
import { kitSizes, type KitStyle } from '../rigkit/style';
import { GearBuilder } from './kit';

const H = tuning.mudHose;

/**
 * Where a hose `long` metres long, hanging from `a` and `b`, is `s` metres
 * from `a` along it: down one leg, round the half turn, up the other.
 */
export function hoseAt(a: THREE.Vector3, b: THREE.Vector3, long: number, s: number, out = new THREE.Vector3()): THREE.Vector3 {
  const apart = Math.hypot(b.x - a.x, b.z - a.z);
  const r = apart / 2;
  // How high the half turn starts, from the length left for the legs.
  const turnY = Math.min((a.y + b.y + Math.PI * r - long) / 2, a.y, b.y);
  const down = a.y - turnY;
  const whole = down + Math.PI * r + (b.y - turnY);
  const at = (s / long) * whole;
  let across = 0;
  let y = a.y - at;
  if (at > down) {
    const angle = Math.min(Math.PI, (at - down) / r);
    across = r - Math.cos(angle) * r;
    y = turnY - Math.sin(angle) * r + Math.max(0, at - down - Math.PI * r);
  }
  // A stiff hose would sooner not turn so tight: it bellies out near the bottom.
  const near = Math.min(1, Math.max(0, 1 - (y - turnY) / (4 * r)));
  const ends = Math.min(1, at / r, (whole - at) / r);
  const room = Math.min(1, (Math.min(a.y, b.y) - turnY) / (4 * r)); // none on a leg too short for it
  across += (across - r) * H.bellyShare * near * near * ends * ends * room;
  const t = apart > 0 ? across / apart : 0;
  return out.set(a.x + (b.x - a.x) * t, y, a.z + (b.z - a.z) * t);
}

export interface MudHose {
  mesh: THREE.Mesh;
  /** `end` is where it meets the top drive now, `wind` 0 to 1, `dt` real seconds. */
  update(input: { end: THREE.Vector3; spm: number; psi: number; wind: number; dt: number; still: boolean }): void;
  /** For the tests: the hose's length. */
  readonly longM: number;
  /** For the tests: the gooseneck it hangs from. */
  readonly from: THREE.Vector3;
}

/** The hose for a rig of `style`; `lowest` is where it meets the top drive with that right down. */
export function createMudHose(kit: MachineKit, style: KitStyle, lowest: THREE.Vector3): MudHose {
  const size = kitSizes(style);
  const leg = size.mastBaseHalf + (size.mastTopHalf - size.mastBaseHalf) * (size.standpipeTop / size.mastHeight);
  const from = new THREE.Vector3(leg + H.gooseneck[0]!, size.standpipeTop + H.gooseneck[1]!, leg + H.gooseneck[2]!);
  const to = lowest.clone();
  const r = Math.hypot(from.x - to.x, from.z - to.z) / 2;
  const long = from.y - to.y + 2 * H.dropM + Math.PI * r;

  // Built straight down from 0: the hose, and a union on each end.
  const links = Math.ceil(long / H.linkM);
  const link = long / links;
  const b = new GearBuilder();
  const along = (_x: number, y: number): number => Math.min(links, -y / link);
  const hose = new THREE.CylinderGeometry(H.radius, H.radius, long, 7, links, true).translate(0, -long / 2, 0);
  b.add(hose, { surface: 'rubber', along });
  const union = (): THREE.BufferGeometry => turned([[0.08, 0], [0.1, 0.02], [0.1, 0.2], [0.14, 0.21], [0.14, 0.31], [0.08, 0.32]], 10);
  b.add(union(), { surface: 'steel', worn: 0.4 }, [0, -0.3, 0]);
  b.add(union(), { surface: 'steel', worn: 0.4, part: links }, [0, -long + 0.3, 0], [Math.PI, 0, 0]);
  // The safety clamps, for the cable that would catch it if a union let go.
  const clamp = Math.round(H.clampM / link);
  b.add(rod(0.115, 0.08, 10), { surface: 'red', part: clamp }, [0, -clamp * link, 0]);
  b.add(rod(0.115, 0.08, 10), { surface: 'red', part: links - clamp }, [0, -long + clamp * link, 0]);
  const { mesh, parts } = b.build(kit, 'mud-hose', links + 1);
  // It can be anywhere in the mast.
  mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, size.mastHeight / 2, 0), size.mastHeight / 2);

  const swing = new THREE.Vector2();
  const speed = new THREE.Vector2();
  let beat = 0;
  let firm = 0;
  let was: number | null = null;
  let travel = 0;
  const points = Array.from({ length: links + 1 }, () => new THREE.Vector3());
  const [x, y, z, side, front] = Array.from({ length: 5 }, () => new THREE.Vector3()) as [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3];
  const back = new THREE.Matrix4();

  return {
    mesh,
    longM: long,
    from,
    update({ end, spm, psi, wind, dt, still }) {
      to.copy(end);
      const step = Math.min(dt, 0.1);
      const load = Math.min(1, Math.max(0, psi) / H.fullPsi);
      if (still || was === null || dt <= 0) {
        if (still || was === null) {
          swing.set(0, 0);
          speed.set(0, 0);
          firm = load;
        }
      } else {
        // The loop is thrown by the top drive's changes of speed (never harder than its own top speed at 1x).
        const now = Math.max(-1.5, Math.min(1.5, (end.y - was) / dt));
        speed.x += (now - travel) * H.swingPerMps * Math.PI * 2 * H.swingHz;
        travel = now;
        const w = Math.PI * 2 * H.swingHz;
        // In small steps, so a slow frame can't blow the spring up.
        const n = Math.ceil(step / (1 / 60));
        for (let i = 0; i < n; i++) {
          const h = step / n;
          speed.x += (-w * w * swing.x - 2 * H.swingDamp * speed.x) * h;
          speed.y += (w * w * (wind * H.windM - swing.y) - 2 * H.swingDamp * speed.y) * h;
          swing.addScaledVector(speed, h);
        }
        firm += (load - firm) * (1 - Math.exp(-step * 1.6));
        beat += step * (spm / 60) * 3 * Math.PI * 2;
      }
      was = end.y;

      // Along the loop, and square to it.
      x.set(to.x - from.x, 0, to.z - from.z).normalize();
      z.set(-x.z, 0, x.x);
      for (let k = 0; k <= links; k++) {
        const t = k / links;
        const p = hoseAt(from, to, long, t * long, points[k]!);
        // Its ends are bolted down; the middle goes furthest.
        const free = Math.sin(Math.PI * t) ** 2;
        const throb = still ? 0 : Math.sin(beat - t * 9) * H.pulseM * load * free;
        p.addScaledVector(x, (swing.x + throb) * free).addScaledVector(z, (swing.y + throb * 0.6) * free);
        p.y += H.kickM * firm * free;
      }
      for (let k = 0; k <= links; k++) {
        y.copy(points[Math.max(0, k - 1)]!).sub(points[Math.min(links, k + 1)]!).normalize();
        // z stays square to the loop, so the hose never twists.
        side.crossVectors(y, z).normalize();
        front.crossVectors(side, y);
        parts[k]!.makeBasis(side, y, front).setPosition(points[k]!).multiply(back.makeTranslation(0, k * link, 0));
      }
    },
  };
}
