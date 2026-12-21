// The iron roughneck's work at a joint (src/render/roughneckwork.ts): real
// order, no jumps, the same at any frame rate, and home from anywhere. And
// the merged mesh with moving parts it is drawn as (src/render/steelwork.ts).

import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import tuning from '../../src/data/tuning/render.json';
import { createMachineKit } from '../../src/render/machine';
import { createRoughneck } from '../../src/render/roughneck';
import { createRoughneckJob, type RoughneckPose } from '../../src/render/roughneckwork';
import { Steelwork, elbowAt, linkAt, turnAbout } from '../../src/render/steelwork';

const N = tuning.roughneck;

/** Runs one job to the end and keeps every frame. */
function run(work: 'make' | 'break', dt = 1 / 60): { frames: RoughneckPose[]; seconds: number; sounds: number[] } {
  const job = createRoughneckJob();
  const frames: RoughneckPose[] = [];
  const sounds: number[] = [];
  while (!job.done && frames.length < 60 / dt) {
    frames.push({ ...job.step(dt, work) });
    if (job.sound) sounds.push(frames.length * dt);
  }
  return { frames, seconds: frames.length * dt, sounds };
}

describe('the roughneck’s work', () => {
  it('makes a joint up: holds the box, spins it in, then turns it tight, and goes home', () => {
    const { frames, seconds, sounds } = run('make');
    expect(seconds).toBeGreaterThan(5);
    expect(seconds).toBeLessThan(10);
    expect(sounds).toHaveLength(1);
    const spinning = frames.findIndex((p) => p.rpm > N.spinRpm * 0.9);
    const pulling = frames.findIndex((p) => p.torque > 0.1);
    expect(spinning).toBeGreaterThan(0);
    expect(pulling).toBeGreaterThan(spinning);
    for (const p of frames) {
      expect(p.rpm).toBeGreaterThanOrEqual(0);
      // The pipe only turns with the lower jaw holding the box and a grip on the pin.
      if (p.rpm > 1) {
        expect(p.lower).toBeGreaterThan(0.9);
        expect(Math.max(p.spinner, p.upper)).toBeGreaterThan(0.9);
      }
      // It never drives off with a jaw on the pipe.
      if (p.travel < 0.95) expect(Math.max(p.lower, p.spinner, p.upper)).toBeLessThan(0.3);
    }
    const last = frames.at(-1)!;
    expect(last.travel).toBeLessThan(0.02);
    expect(last.torque).toBeCloseTo(0, 2);
  });

  it('breaks a joint out the other way round: pull first, then spin, all anticlockwise', () => {
    const { frames } = run('break');
    const pulling = frames.findIndex((p) => p.torque > 0.1);
    const spinning = frames.findIndex((p) => p.rpm < -N.spinRpm * 0.9);
    expect(pulling).toBeGreaterThan(0);
    expect(spinning).toBeGreaterThan(pulling);
    for (const p of frames) expect(p.rpm).toBeLessThanOrEqual(0);
  });

  it('plays the same at 60, 30 and 10 frames a second', () => {
    const at60 = run('make').seconds;
    expect(run('make', 1 / 30).seconds).toBeCloseTo(at60, 0);
    expect(run('make', 1 / 10).seconds).toBeCloseTo(at60, 0);
  });

  it('never jumps, even sent home halfway and called straight back', () => {
    for (let stop = 0.2; stop < 7; stop += 0.35) {
      const job = createRoughneckJob();
      let was = { ...job.pose };
      for (let i = 0; i < 600; i++) {
        const t = i / 60;
        const p = job.step(1 / 60, t < stop || t > stop + 0.5 ? 'make' : null);
        for (const k of ['travel', 'lift', 'lower', 'spinner', 'upper', 'torque'] as const) expect(Math.abs(p[k] - was[k]), `${k} at ${t}`).toBeLessThan(0.12);
        was = { ...p };
      }
    }
  });
});

describe('machines with moving parts', () => {
  it('turns about a pivot and points a link at its pin', () => {
    const m = new THREE.Matrix4();
    const pivot = new THREE.Vector3(1, 2, 3);
    expect(pivot.clone().applyMatrix4(turnAbout(m, pivot, 'y', 1.1)).distanceTo(pivot)).toBeLessThan(1e-9);
    const from = new THREE.Vector3(1, 1, 0);
    const to = new THREE.Vector3(1, 3, 0);
    expect(new THREE.Vector3(2, 0, 0).applyMatrix4(linkAt(m, from, to)).distanceTo(to)).toBeLessThan(1e-9);
  });

  it('keeps an arm’s links their length, with the elbow up', () => {
    const shoulder = new THREE.Vector3(2.6, 1.2, 0);
    for (let x = 0.8; x < 2.4; x += 0.2) {
      const hand = new THREE.Vector3(x, 1.3, 0);
      const e = elbowAt(shoulder, hand, 1.15, 1.15, new THREE.Vector3());
      expect(e.distanceTo(shoulder)).toBeCloseTo(1.15, 6);
      expect(e.distanceTo(hand)).toBeCloseTo(1.15, 6);
      expect(e.y).toBeGreaterThan(1.2);
    }
  });

  it('merges parts into one mesh and moves them apart', () => {
    const work = new Steelwork(2);
    work.add(0, new THREE.BoxGeometry(1, 1, 1));
    work.add(1, new THREE.BoxGeometry(1, 1, 1));
    const m = work.build(new THREE.MeshBasicMaterial());
    m.parts[1]!.makeTranslation(5, 0, 0);
    m.moved();
    m.mesh.updateMatrixWorld(true);
    m.mesh.computeBoundingBox();
    expect(m.mesh.boundingBox!.max.x).toBeCloseTo(5.5, 5);
    expect(m.mesh.boundingBox!.min.x).toBeCloseTo(-0.5, 5);
    m.dispose();
  });

  it('keeps the roughneck light enough for a phone, and off the pipe until it is lined up', () => {
    const kit = createMachineKit(true);
    const r = createRoughneck(kit);
    const mesh = r.group.children[0] as THREE.SkinnedMesh;
    const at = mesh.geometry.getAttribute('position');
    expect(at.count / 3).toBeLessThan(7500);
    r.group.updateMatrixWorld(true);
    const v = new THREE.Vector3();
    const { frames } = run('make', 1 / 10);
    for (const p of frames) {
      r.update(p);
      r.group.updateMatrixWorld(true);
      let nearest = Infinity;
      for (let i = 0; i < at.count; i++) {
        mesh.getVertexPosition(i, v).applyMatrix4(mesh.matrixWorld);
        nearest = Math.min(nearest, Math.hypot(v.x, v.z));
      }
      // The pipe is 5.7 cm in radius, its joints 8 cm: steel touches it only at the rollers and dies.
      expect(nearest).toBeGreaterThan(p.lower > 0.5 || p.spinner > 0.5 ? 0.055 : 0.08);
    }
    r.dispose();
    kit.dispose();
  });
});
