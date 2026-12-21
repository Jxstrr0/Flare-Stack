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
import { clipRate, derrickEscape, derrickPath, moveFor, packUrl as crewPackUrl, stripDrift } from '../../src/render/rigkit/kitCrew';
import { turnToward } from '../../src/render/crew';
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

  it('picks a crew move that fits: stand, work, walk or run, nothing else', () => {
    expect(moveFor(0, false)).toBe('idle');
    expect(moveFor(0, true)).toBe('work');
    expect(moveFor(1.4, true)).toBe('walk');
    expect(moveFor(4, false)).toBe('run');
  });

  it("doesn't flicker between walk and stand at the ends of a walk, and steps round to turn", () => {
    // Slowing to a stop keeps walking a little lower than it takes to start.
    expect(moveFor(0.09, false, false)).toBe('idle');
    expect(moveFor(0.09, false, true)).toBe('walk');
    expect(moveFor(0.02, false, true)).toBe('idle');
    // Turning on the spot steps round rather than swivelling on the heels.
    expect(moveFor(0, true, false, 3)).toBe('walk');
    expect(moveFor(0, true, false, 0.5)).toBe('work');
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

  it('plays the walk and run in step with the ground, and turns the short way round', () => {
    expect(clipRate('walk', 1.4, 1.4)).toBeCloseTo(1);
    expect(clipRate('walk', 0.45, 0.99)).toBeCloseTo(0.45 / 0.99); // the ladder: slow steps
    expect(clipRate('walk', 2.1, 1.4)).toBeCloseTo(1.5);
    expect(clipRate('idle', 3, 1)).toBe(1);
    expect(clipRate('run', 99, 2.7)).toBe(2.5);
    expect(clipRate('walk', 1.4, undefined)).toBe(1);
    // From just left of north to just right: a small turn through north, not round the back.
    expect(turnToward(Math.PI - 0.1, -Math.PI + 0.1, 1)).toBeCloseTo(Math.PI + 0.1);
    expect(turnToward(0, 2, 0.5)).toBeCloseTo(0.5);
    expect(turnToward(0, 0.2, 0.5)).toBeCloseTo(0.2);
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
      // They walk on from off the rig, on the ground.
      expect(path.points[0]![1]).toBe(-kit.rigs[style].floorHeight);
    }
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
