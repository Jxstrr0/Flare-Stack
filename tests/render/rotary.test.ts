// The rotary table and slips (src/render/rotary.ts): the slips stand on the
// table beside the pipe while drilling, drop into the bowl at a connection,
// and never pass through the table on the way.

import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import tuning from '../../src/data/tuning/render.json';
import { CREW } from '../../src/render/blowout';
import { atTong } from '../../src/render/crew';
import { createMachineKit } from '../../src/render/machine';
import { armAngle, createRotary, slipsGrips, slipsPlace, tongPlace } from '../../src/render/rotary';

const T = tuning.rotary;

describe('rotary table and slips', () => {
  it('stands the slips on the table beside the pipe, then seats them in the bowl', () => {
    const parked = slipsPlace(0);
    const seated = slipsPlace(1);
    expect(parked.x).toBeCloseTo(T.parkX, 6);
    expect(seated.x).toBeCloseTo(0, 6);
    expect(seated.tilt).toBeCloseTo(0, 6);
    expect(seated.y).toBeCloseTo(T.tableTop + T.bushingHeight, 6);
    // Parked clear of the pipe and inside the table's edge.
    expect(T.parkX - T.slipsRadius).toBeGreaterThan(T.pipeGrip);
    expect(T.parkX + T.slipsRadius).toBeLessThan(T.tableRadius);
  });

  it('lifts them clear of the table on the way, never below it', () => {
    for (let t = 0; t <= 1.0001; t += 0.05) {
      expect(slipsPlace(t).y).toBeGreaterThanOrEqual(T.tableTop + T.bushingHeight - 1e-9);
    }
    expect(slipsPlace(0.5).y).toBeGreaterThan(slipsPlace(0).y + T.liftM * 0.9);
  });

  it('puts the slips where the floor work says, with their two near handles where the hands go', () => {
    const r = createRotary(createMachineKit(true));
    const slips = r.group.children[r.group.children.length - 1] as THREE.Mesh;
    const [left, right] = [new THREE.Vector3(), new THREE.Vector3()];
    for (const t of [0, 0.4, 1]) {
      r.update(t);
      expect(slips.position.x).toBeCloseTo(slipsPlace(t).x, 6);
      slips.updateMatrixWorld(true);
      slipsGrips(t, left, right);
      for (const hand of [left, right]) {
        // There is a handle in each palm: some of the slips' own steel within 7 cm.
        const p = slips.geometry.getAttribute('position');
        const v = new THREE.Vector3();
        let near = Infinity;
        for (let i = 0; i < p.count; i++) near = Math.min(near, v.fromBufferAttribute(p, i).applyMatrix4(slips.matrixWorld).distanceTo(hand));
        expect(near).toBeLessThan(0.07);
      }
      expect(left.z).toBeCloseTo(-right.z, 6);
    }
    r.dispose();
  });
});

describe('the tools face away from the pipe', () => {
  it('points an arm toward its park spot', () => {
    expect(armAngle(1, 0)).toBeCloseTo(0);
    expect(armAngle(0, -1)).toBeCloseTo(Math.PI / 2);
  });
});

describe('the floorhands', () => {
  it('stand at the tong handles clear of the pipe, one either side of the table', () => {
    for (const [id, side] of [['leadTong', -1], ['backupTong', 1]] as const) {
      for (const reach of [0, 0.5, 1]) {
        const at = atTong(id, reach, 0);
        expect(Math.sign(at.x)).toBe(side);
        expect(Math.hypot(at.x, at.z)).toBeGreaterThan(1.4);
        // Facing the pipe, the bar an easy arm's length in front.
        expect(Math.sin(at.heading) * -at.x + Math.cos(at.heading) * -at.z).toBeGreaterThan(0);
        const tong = tongPlace(id, reach, 0);
        expect(Math.hypot(tong.x - at.x, tong.z - at.z)).toBeCloseTo(tuning.floorTools.tongHandleM + tuning.crew.work.behindBarM, 6);
      }
    }
  });

  it('keep clear of the iron roughneck as it swings in', () => {
    // Within 0.9 m of the head's line of travel, on its side of the well, is in its way.
    const [rx, rz] = tuning.floorTools.roughneckPark as [number, number];
    const d = Math.hypot(rx, rz);
    const inTheWay = (x: number, z: number): boolean => (x * rx + z * rz) / d > 0 && Math.abs(x * rz - z * rx) / d < 0.9;
    const [sx, sz] = tuning.crew.work.slipsAt as [number, number];
    expect(inTheWay(sx, sz)).toBe(false);
    for (const m of CREW) expect(inTheWay(m.at[0], m.at[2]), m.id).toBe(false);
  });
});
