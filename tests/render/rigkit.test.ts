// Rig v2 (the rig kit, tools/blender/rigkit/): its data files are read by the
// Blender script and by the game's loader (src/render/rigkit/kitRig.ts), so
// a slip in one breaks both. These checks keep them sound and in line with
// the parts of the game that move on the rig.

import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import kitMaterials from '../../src/data/rig/kit-materials.json';
import kit from '../../src/data/rig/kit.json';
import packs from '../../src/data/rig/kit-packs.json';
import render from '../../src/data/tuning/render.json';
import { packUrl, useKit } from '../../src/render/rigkit/kitRig';
import { blowoutTimes, CREW, offAt, pathLength } from '../../src/render/blowout';
import { closeLoop, derrickEscape, derrickPath, packUrl as crewPackUrl, rungAt, stripDrift } from '../../src/render/rigkit/kitCrew';
import type { KitStyle } from '../../src/render/rigkit/style';

type Spec = { colour: string; kind: string; texture?: string; colourTexture?: boolean; tile?: number; snow: number; grime: number };
const root = join(import.meta.dirname, '..', '..');
const specs = kitMaterials.materials as Record<string, Spec>;

describe('rig kit (rig v2)', () => {
  it('is the default, with ?rig=v1 for the first rig', () => {
    expect(useKit('')).toBe(true);
    expect(useKit('?gfx=full')).toBe(true);
    expect(useKit('?rig=v2')).toBe(true);
    expect(useKit('?rig=v1')).toBe(false);
    expect(useKit('?gfx=full&rig=v1')).toBe(false);
  });

  it('loads packs from this game\'s folder on the assets host only', () => {
    // The page security policy allows nothing else (vite.config.ts).
    expect(packs.base).toBe('https://assets.longlight.games/flarestack/rigkit/');
    expect(packUrl('single')).toMatch(/^https:\/\/assets\.longlight\.games\/flarestack\/rigkit\/single-[0-9a-z]+\/$/);
  });

  it('lines the single up with the parts the game moves', () => {
    // The top drive, block, pipe and slips are drawn from render.json's rig
    // block; the kit's mast and floor have to match it.
    const s = kit.rigs.single;
    const r = render.rig;
    for (const key of ['floorHalf', 'floorHeight', 'mastHeight', 'mastBaseHalf', 'mastTopHalf', 'mastPanel'] as const) {
      expect(s[key], key).toBe(r[key]);
    }
    expect(s.floods).toEqual(render.floods.lights);
  });

  it('gives every material a colour, a kind, snow and grime', () => {
    for (const [name, m] of Object.entries(specs)) {
      expect(m.colour, `${name}.colour`).toMatch(/^#[0-9a-f]{6}$/);
      expect(['baked', 'grating', 'lamp'], `${name}.kind`).toContain(m.kind);
      for (const k of ['snow', 'grime'] as const) {
        expect(m[k], `${name}.${k}`).toBeGreaterThanOrEqual(0);
        expect(m[k], `${name}.${k}`).toBeLessThanOrEqual(1);
      }
    }
  });

  it('points textures at files that exist, with a tile size', () => {
    for (const [name, m] of Object.entries(specs)) {
      if (!m.texture) continue;
      const file = (kitMaterials.textures as Record<string, string>)[m.texture];
      expect(file, `${name}: texture ${m.texture} listed`).toBeTruthy();
      expect(existsSync(join(root, file!)), `${name}: ${file} exists`).toBe(true);
      expect(m.tile, `${name}.tile`).toBeGreaterThan(0);
    }
  });

  it('has every material the kit scripts paint with', () => {
    const dir = join(root, 'tools', 'blender', 'rigkit');
    const used = new Set<string>();
    for (const f of readdirSync(dir).filter((n) => n.endsWith('.py'))) {
      const src = readFileSync(join(dir, f), 'utf8');
      // Builder calls end with the material name as a quoted string argument.
      for (const call of src.matchAll(/\b(?:lm|vl|lamps|b)\.[a-z_]+\(([^\n]*)/g)) {
        for (const m of call[1]!.matchAll(/(?<![=[])"([a-z][A-Za-z]*)"(?=\s*[,)])/g)) used.add(m[1]!);
      }
    }
    // Keyword values that are not materials (axis="x", along="z" ...).
    for (const word of ['x', 'y', 'z']) used.delete(word);
    expect(used.size).toBeGreaterThan(10);
    const missing = [...used].filter((n) => !(n in specs));
    expect(missing, 'materials the scripts use that kit-materials.json lacks').toEqual([]);
  });

  it('loads the crew from the assets host too', () => {
    expect(crewPackUrl()).toMatch(/^https:\/\/assets\.longlight\.games\/flarestack\/rigkit\/crew-[0-9a-f]+\/$/);
  });

  it('takes the forward travel out of a walk clip but keeps the hips bobbing', () => {
    // A one-second walk loop that carries the hips 1.2 m forward along z and bobs them 5 cm.
    const times = [0, 0.25, 0.5, 0.75, 1];
    const values = times.flatMap((t) => [0, 0.05 * Math.sin(t * Math.PI * 2), 1.2 * t]);
    const clip = new THREE.AnimationClip('walk', 1, [new THREE.VectorKeyframeTrack('Bip01_Pelvis.position', times, values)]);
    expect(stripDrift(clip)).toBeCloseTo(1.2);
    const v = clip.tracks[0]!.values;
    for (let k = 0; k < times.length; k++) {
      expect(v[k * 3 + 2]).toBeCloseTo(0); // no travel left
      expect(v[k * 3 + 1]).toBeCloseTo(0.05 * Math.sin(times[k]! * Math.PI * 2)); // the bob stays
    }
    // A clip with no hips track (or one that stands still) reports no travel.
    expect(stripDrift(new THREE.AnimationClip('idle', 1, []))).toBe(0);
  });

  it('closes a recorded loop: it starts at once and ends where it began, and leaves shared key times alone', () => {
    const times = new Float32Array([0.1, 0.6, 1.1]);
    const hips = new THREE.VectorKeyframeTrack('Bip01_Pelvis.position', [0], [0, 0, 0]);
    hips.times = times;
    hips.values = new Float32Array([0, 1, 0, 0, 1.1, 0, 0, 1.04, 0]);
    const turn = new THREE.QuaternionKeyframeTrack('Bip01_Head.quaternion', [0], [0, 0, 0, 1]);
    turn.times = times; // as the pack's loader shares them
    turn.values = new Float32Array([0, 0, 0, 1, 0, 0.1, 0, 0.995, 0, 0.05, 0, 0.9987]);
    const clip = new THREE.AnimationClip('idle', 1.1, [hips, turn]);
    closeLoop(clip);
    expect(clip.duration).toBeCloseTo(1);
    for (const t of clip.tracks) {
      expect(t.times[0]).toBeCloseTo(0);
      const n = t.getValueSize();
      const v = [...t.values];
      v.slice(-n).forEach((x, a) => expect(x).toBeCloseTo(v[a]!, 3));
    }
    expect(times[0]).toBeCloseTo(0.1);
  });
});

describe('the derrickhand (rig v2)', () => {
  const styles = Object.keys(kit.rigs) as KitStyle[];

  it('climbs the ladder straight up to the monkey board and stands out over the V-door', () => {
    for (const style of styles) {
      const path = derrickPath(style);
      const foot = path.points[path.ladder]!;
      const top = path.points[path.ladder + 1]!;
      expect(foot[1]).toBe(0);
      expect(top[1]).toBe(kit.rigs[style].rackingBoardY);
      expect([top[0], top[2]]).toEqual([foot[0], foot[2]]);
      const stand = path.points[path.points.length - 1]!;
      expect(stand[0]).toBe(0);
      expect(stand[2]).toBeLessThan(-path.half); // out past the V-door face
      // They walk on along the catwalk, whose deck is 1.1 m over the ground.
      expect(path.points[0]![1]).toBeCloseTo(1.1 - kit.rigs[style].floorHeight, 6);
    }
  });

  it('climbs by turns, each foot resting on a rung before it moves on, never back down', () => {
    const rung = render.crew.derrickhand.rungM;
    const onRung = (y: number): boolean => Math.abs(y / rung - Math.round(y / rung)) < 1e-6;
    let last: [number, number] | null = null;
    const rests = [0, 0];
    for (let c = 0; c < 4; c += 0.01) {
      const feet: [number, number] = [rungAt(c, false), rungAt(c, true)];
      feet.forEach((y, i) => (rests[i]! += onRung(y) ? 1 : 0));
      expect(Math.abs(feet[0] - feet[1])).toBeLessThanOrEqual(rung * 2);
      if (last) feet.forEach((y, i) => {
        expect(y).toBeGreaterThanOrEqual(last![i]! - 1e-9);
        expect(y - last![i]!).toBeLessThan(0.05);
      });
      last = feet;
    }
    for (const n of rests) expect(n / 400).toBeGreaterThan(0.18);
  });

  it('has no way off when they are down, rides the escape line from the board, and goes back down the ladder otherwise', () => {
    const path = derrickPath('triple');
    const total = pathLength(path.points);
    expect(derrickEscape(path, 0)).toBeNull();
    const board = derrickEscape(path, total)!;
    expect(board.at[1]).toBe(path.boardY);
    expect(board.route[board.route.length - 1]![1]).toBe(path.ground);
    // Halfway up the ladder: back down the way they came, ending off the rig.
    const climbing = derrickEscape(path, total - 8 - path.boardY / 2)!;
    expect(climbing.at[1]).toBeGreaterThan(0);
    expect(climbing.route[climbing.route.length - 1]).toEqual(path.points[0]);
  });

  it('holds the fire until the derrickhand is down too', () => {
    for (const style of styles) {
      const path = derrickPath(style);
      const aloft = derrickEscape(path, pathLength(path.points))!;
      const times = blowoutTimes('openFlow', [...CREW, aloft]);
      expect(times.fireAt!).toBeGreaterThan(offAt(aloft));
    }
  });
});
