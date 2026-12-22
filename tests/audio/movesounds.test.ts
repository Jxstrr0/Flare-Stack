// Rig move day's sounds: they follow what the scene shows (the motor works
// only while something moves, a thud lands as the mast does), and every
// recording they name is one the rig has, with its credit.

import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import tuning from '../../src/data/tuning/move.json';
import ledger from '../../credits/ledger.json';
import { moveHits, moveMix, workAt } from '../../src/audio/movesounds';
import { mastDeg, moveSeconds, seaRun, walkAt, type MoveKind, type MoveWay, type ShotName } from '../../src/render/move/plan';

const WAYS = Object.keys(tuning.runs) as MoveWay[];
const S = tuning.sound;
const long = (name: ShotName): number => tuning.shots[name].seconds;

describe('the sound of a rig move', () => {
  it('has something to hear in every shot of every move, and no level gone wild', () => {
    for (const way of WAYS) {
      for (const kind of ['full', 'short'] as MoveKind[]) {
        for (let t = 0; t < moveSeconds(way, kind); t += 0.1) {
          const levels = Object.values(moveMix(way, kind, t)).map((l) => l.level);
          expect(Math.max(...levels), `${way} ${t}`).toBeGreaterThan(0.02);
          for (const l of levels) expect(l).toBeLessThanOrEqual(1.5);
        }
      }
    }
  });

  it('works the motor while the mast turns, and rests it once the mast is home', () => {
    expect(workAt('lower', 4)).toBeGreaterThan(0.5);
    expect(workAt('land', 2)).toBeGreaterThan(0.3);
    expect(workAt('stand', 2)).toBeGreaterThan(0.3);
    expect(workAt('stand', long('stand') - 1)).toBeLessThan(0.1);
    expect(workAt('jackUp', 2)).toBeGreaterThan(0.5);
    expect(workAt('jackUp', long('jackUp') - 1)).toBeLessThan(0.05);
    expect(workAt('walk', long('walk') - 1)).toBeLessThan(0.05);
  });

  it('brings the convoy up louder as it comes to the camera', () => {
    for (const name of ['gate', 'road'] as const) {
      for (let s = 0.5; s < long(name); s += 0.5) expect(workAt(name, s), name).toBeGreaterThanOrEqual(workAt(name, s - 0.5) - 0.02);
      expect(workAt(name, long(name))).toBeGreaterThan(workAt(name, 0) * 1.8);
    }
  });

  it('lands each thud as the picture does', () => {
    const hit = (name: keyof typeof S.hits): number => (S.hits[name] as [number, string, number][]).find(([, sound]) => sound === 'thud')![0];
    // Within a frame or two of where the mast or the hull comes to rest.
    expect(mastDeg('land', hit('land') - 0.05)).toBeGreaterThan(89.5);
    expect(mastDeg('land', hit('land') - 0.5)).toBeLessThan(89.9);
    expect(mastDeg('stand', hit('stand') - 0.05)).toBeLessThan(0.5);
    expect(mastDeg('stand', hit('stand') - 0.5)).toBeGreaterThan(0.1);
    expect(seaRun('jackUp', tuning.sea.upM, hit('jackUp'))).toBeCloseTo(0, 1);
    // A pad rig is back on its mats as its thud plays, and wasn't just before.
    const down = (S.stride as [number, string, number][]).find(([, sound]) => sound === 'thud')![0];
    expect(walkAt(down).rigUp).toBeLessThan(0.05);
    expect(walkAt(down - 0.08).rigUp).toBeGreaterThan(0.2);
  });

  it('plays every one-off once, however the frames fall, and none after the rig has stopped walking', () => {
    for (const way of WAYS) {
      const all = moveHits(way, 'full', 0, Infinity);
      const seen = [];
      for (let t = 0; t < moveSeconds(way, 'full'); t += 0.07) seen.push(...moveHits(way, 'full', t, t + 0.07));
      expect(seen).toEqual(all);
      expect(all.length).toBeGreaterThan(0);
    }
    const walked = tuning.shots.step.seconds + tuning.shots.walk.seconds - tuning.walk.doneS;
    expect(Math.max(...moveHits('pad', 'full', 0, Infinity).map((h) => h.at))).toBeLessThanOrEqual(walked);
  });

  it('only names recordings that are there and credited', () => {
    const credited = new Set(ledger.rows.map((r) => r.file));
    const files = [...Object.values(S.layers).flatMap((l) => ('file' in l ? [l.file] : [])), ...Object.values(S.hitFiles)];
    for (const file of files) {
      expect(existsSync(`public/${file}`), file).toBe(true);
      expect(credited.has(file), file).toBe(true);
    }
  });
});
