// The Supporter crew kit (Kelbo, 18 Dec 2026): looks only. A Supporter's crew
// wears Longlight-coloured hard hats; nothing else about the figures changes.

import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import tuning from '../../src/data/tuning/render.json';
import { createCrew, NO_JOB, type FloorJob } from '../../src/render/crew';

/** Every vertex colour in the crew, as hex, figure by figure. */
function colours(group: THREE.Group): string[][] {
  const out: string[][] = [];
  for (const figure of group.children) {
    const seen = new Set<string>();
    figure.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      const c = (o.geometry as THREE.BufferGeometry).getAttribute('color');
      const col = new THREE.Color();
      for (let i = 0; i < c.count; i++) seen.add(`#${col.setRGB(c.getX(i), c.getY(i), c.getZ(i)).getHexString()}`);
    });
    out.push([...seen].sort());
  }
  return out;
}

describe('the Supporter crew kit', () => {
  it('paints the hard hats Longlight colours and back, and nothing else', () => {
    const crew = createCrew();
    const everyday = colours(crew.group);
    crew.setSupporter(true);
    const kit = colours(crew.group);
    kit.forEach((figure, i) => {
      expect(figure).toContain(tuning.crew.colours.supporterHat[i]!.toLowerCase());
      // Only the hat colour changed: the coveralls, stripes, skin and boots stay.
      const lost = everyday[i]!.filter((c) => !figure.includes(c));
      expect(lost).toEqual([tuning.crew.colours.hat[i]!.toLowerCase()]);
    });
    crew.setSupporter(false);
    expect(colours(crew.group)).toEqual(everyday);
    crew.dispose();
  });

  it('keeps the Supporter colours to the studio palette', () => {
    // Longlight's own colours (the site's --ll-* variables).
    const LONGLIGHT = ['#7b3fc4', '#b48ce8', '#d97757', '#faf9f5', '#141413'];
    for (const hex of [...tuning.crew.colours.supporterHat, tuning.supporter.flag, tuning.supporter.stripe]) {
      expect(LONGLIGHT).toContain(hex.toLowerCase());
    }
  });
});

describe('the floor crew moving', () => {
  const M = tuning.crew.move;
  const dt = 1 / 30;
  const SLIPS = { ...NO_JOB, table: true, slips: true };

  /** A crew set at their spots, and a way to run it with a job for some seconds, recording each frame. */
  function floor() {
    const crew = createCrew();
    crew.update(0, 0, NO_JOB, null, true, 1);
    let clock = 0;
    const frames: { at: number[][]; heading: number[] }[] = [];
    const run = (job: FloorJob | ((t: number) => FloorJob), seconds: number, speedUp = 1): void => {
      for (let t = 0; t < seconds; t += dt) {
        crew.update(dt, clock, typeof job === 'function' ? job(t) : job, null, false, speedUp);
        clock += dt;
        frames.push({ at: crew.positions(), heading: crew.group.children.map((c) => c.rotation.y) });
      }
    };
    return { crew, run, frames };
  }
  const near = (a: number[], b: number[]): boolean => Math.hypot(a[0]! - b[0]!, a[2]! - b[2]!) < 0.05;
  const turn = (a: number, b: number): number => Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a)));

  it('turns toward where they go instead of snapping round, and hurries on Fast up to hurryMax', () => {
    const walk = (speedUp: number): { maxTurn: number; seconds: number } => {
      const { crew, run, frames } = floor();
      const slips = tuning.crew.members[0]!.slipsAt!;
      run(SLIPS, 10, speedUp);
      const seconds = frames.findIndex((f) => near(f.at[0]!, slips)) * dt;
      let maxTurn = 0;
      for (let k = 1; k < frames.length; k++) maxTurn = Math.max(maxTurn, turn(frames[k - 1]!.heading[0]!, frames[k]!.heading[0]!));
      crew.dispose();
      return { maxTurn: speedUp === 1 ? maxTurn : 0, seconds };
    };
    const played = walk(1);
    expect(played.seconds).toBeGreaterThan(0);
    expect(played.maxTurn).toBeLessThanOrEqual(M.turnRadS * dt + 1e-6);
    const fast = walk(4);
    expect(fast.seconds).toBeCloseTo(played.seconds / tuning.crew.hurryMax, 1);
  });

  it('walks the way they face, picking up and slowing down instead of sliding or stopping dead', () => {
    const { crew, run, frames } = floor();
    run(SLIPS, 6);
    run(NO_JOB, 12); // back to their spots after the linger
    for (let h = 0; h < 2; h++) {
      let last = 0;
      for (let k = 1; k < frames.length; k++) {
        const a = frames[k - 1]!.at[h]!;
        const b = frames[k]!.at[h]!;
        const dx = b[0]! - a[0]!;
        const dz = b[2]! - a[2]!;
        const v = Math.hypot(dx, dz) / dt;
        if (v > 0.05) {
          // Moving: never sideways or backwards.
          expect(turn(frames[k]!.heading[h]!, Math.atan2(dx, dz))).toBeLessThan((M.faceFirstDeg * Math.PI) / 180 + 1e-6);
        }
        // Speed changes no faster than the walk's pick-up, but for the last step onto the spot.
        const m = tuning.crew.members[h]!;
        const arriving = [m.at, m.slipsAt!].some((spot) => Math.hypot(b[0]! - spot[0]!, b[2]! - spot[2]!) < 0.02);
        if (!arriving) expect(Math.abs(v - last)).toBeLessThanOrEqual(M.accelMps2 * dt + 1e-6);
        last = v;
      }
    }
    crew.dispose();
  });

  it('stays at the table through a trip, and walks back a while after it ends', () => {
    const { crew, run, frames } = floor();
    const [hand1, hand2] = tuning.crew.members;
    // A trip: the slips in and out every few seconds, the tongs on each stand.
    run((t) => ({ ...SLIPS, slips: t % 6 < 2.5, tongs: t % 6 > 0.3 && t % 6 < 2 }), 40);
    const trip = frames.slice(5 * 30); // once they have got there
    // On the tongs from the first stand, they stay at the handles: no to and fro.
    for (const f of trip) {
      expect(near(f.at[0]!, hand1!.workAt!)).toBe(true);
      expect(near(f.at[1]!, hand2!.workAt!)).toBe(true);
    }
    const ended = frames.length;
    run(NO_JOB, M.leaveAfterS + 8);
    // Still at the table just before leaveAfterS, home after.
    expect(near(frames[ended + Math.floor((M.leaveAfterS - 0.2) * 30)]!.at[1]!, hand2!.workAt!)).toBe(true);
    expect(near(frames[frames.length - 1]!.at[1]!, hand2!.at)).toBe(true);
    crew.dispose();
  });

  it('works the slips as they go in and come out, and stands by between', () => {
    const { crew, run } = floor();
    run({ ...SLIPS, slips: false }, 4); // stepped up, ready for the slips
    expect(crew.states()[0]!.working).toBe(false);
    run(SLIPS, 0.5);
    expect(crew.states()[0]!.working).toBe(true);
    run(SLIPS, M.workS);
    expect(crew.states()[0]!.working).toBe(false);
    crew.dispose();
  });

  it('stands back where the machines do the work', () => {
    const { crew, run } = floor();
    const [hand1, hand2, motorhand] = tuning.crew.members;
    run({ ...SLIPS, roughneck: true, tongs: false }, 8);
    const at = crew.positions();
    // The roughneck comes in on floorhand 1's side: they stay at their spot; floorhand 2 works the slips.
    expect(near(at[0]!, hand1!.at)).toBe(true);
    expect(near(at[1]!, hand2!.slipsAt!)).toBe(true);
    expect(near(at[2]!, motorhand!.at)).toBe(true);
    crew.dispose();
  });
});
