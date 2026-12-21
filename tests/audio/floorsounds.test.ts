// The rig floor's recorded sounds and the ambience loops: the pack holds
// what the game loads, credited and small; the mix follows the weather you
// see, the mud coming back and the flare; the top drive groans once as its
// torque climbs past the mark, not every frame.

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import t from '../../src/data/tuning/floorsound.json';
import {
  AMBIENT_LOOPS,
  FLOOR_SOUNDS,
  ambientLevels,
  floorFile,
  groanNow,
  kickFeel,
  postFloorSound,
  sceneAmbient,
  setSceneAmbient,
  takeFloorSounds,
} from '../../src/audio/floorsounds';
import { createTour, type TourState } from '../../src/sim/tour';

const DIR = 'public/packs/floor/';
const ledger = JSON.parse(readFileSync('credits/ledger.json', 'utf8')) as { rows: { file: string; licence: string }[] };
const ALL = [...FLOOR_SOUNDS, ...AMBIENT_LOOPS];

/** A practice tour with the flow out and returns set as given. */
function tour(flowOutBblMin: number, returnsPct: number): TourState {
  const s = createTour('practice', 'floor');
  s.live.flowOutBblMin = flowOutBblMin;
  s.live.returnsPct = returnsPct;
  return s;
}

const CLEAR = { cloud: 0, snowfall: 0, seaShare: 0 };

describe('the floor sound pack', () => {
  it('holds exactly the files the game loads, each credited as ElevenLabs', () => {
    expect(t.pack).toBe('packs/floor/');
    const files = readdirSync(DIR).sort();
    expect(files).toEqual(ALL.map((name) => floorFile(name).slice(t.pack.length)).sort());
    for (const file of files) {
      const row = ledger.rows.find((r) => r.file === `packs/floor/${file}`);
      expect(row, `${file} needs a ledger row`).toBeDefined();
      expect(row!.licence).toBe('ElevenLabs');
    }
  });

  it('pads every loop on both sides in its file', () => {
    for (const name of AMBIENT_LOOPS) {
      const seconds = t.loopSeconds[name];
      // At 64 kbps a file holds about 8 kB a second: loop plus both pads.
      const kb = statSync(floorFile(name).replace(t.pack, DIR)).size / 1000;
      expect(kb, name).toBeGreaterThan((seconds + 2 * t.loopPadSeconds) * 7.5);
      expect(kb, name).toBeLessThan((seconds + 2 * t.loopPadSeconds) * 8.5 + 2);
    }
  });

  it('stays small: under 700 kB for the lot', () => {
    const total = ALL.reduce((sum, name) => sum + statSync(floorFile(name).replace(t.pack, DIR)).size, 0);
    expect(total).toBeLessThan(700_000);
  });
});

describe('the floor sound queue', () => {
  it('hands over what was posted once, oldest first', () => {
    takeFloorSounds();
    postFloorSound('slipsSet');
    postFloorSound('slipsPull');
    expect(takeFloorSounds()).toEqual(['slipsSet', 'slipsPull']);
    expect(takeFloorSounds()).toEqual([]);
  });

  it('drops the oldest when nothing takes them', () => {
    takeFloorSounds();
    for (let i = 0; i < t.maxQueued + 5; i++) postFloorSound('slipsSet');
    expect(takeFloorSounds()).toHaveLength(t.maxQueued);
  });

  it('forgets the scene once it stops drawing', () => {
    setSceneAmbient({ cloud: 0.5, snowfall: 0, seaShare: 0 }, 100);
    expect(sceneAmbient(100.5)?.cloud).toBe(0.5);
    expect(sceneAmbient(100 + t.staleSeconds + 0.1)).toBeNull();
  });
});

describe('the ambience mix', () => {
  it('is silent with the window shut (nothing outside to hear)', () => {
    const mix = ambientLevels(tour(10, 100), null, 1);
    for (const name of AMBIENT_LOOPS) expect(mix.loops[name]).toBe(0);
    expect(mix.kickHiss).toBe(0);
    expect(mix.muffleHz).toBe(t.muffle.openHz);
  });

  it('keeps a light wind and the flare pilot on a clear day', () => {
    const mix = ambientLevels(tour(0, 0), CLEAR, 0);
    expect(mix.loops.wind).toBeCloseTo(t.levels.wind * t.wind.base);
    expect(mix.loops.flare).toBeCloseTo(t.levels.flare * t.flarePilot);
    expect(mix.loops.rain).toBe(0);
    expect(mix.loops.sleet).toBe(0);
    expect(mix.loops.shaker).toBe(0);
  });

  it('blows harder, sleets and muffles in heavy snow', () => {
    const clear = ambientLevels(tour(0, 0), CLEAR, 0);
    const snow = ambientLevels(tour(0, 0), { cloud: 1, snowfall: 1, seaShare: 0 }, 0);
    expect(snow.loops.wind).toBeGreaterThan(clear.loops.wind!);
    expect(snow.loops.sleet).toBeCloseTo(t.levels.sleet);
    expect(snow.muffleHz).toBeCloseTo(t.muffle.snowHz);
  });

  it('rains on the roof offshore only as the sea nears the limit', () => {
    expect(ambientLevels(tour(0, 0), { ...CLEAR, seaShare: 0.5 }, 0).loops.rain).toBe(0);
    expect(ambientLevels(tour(0, 0), { ...CLEAR, seaShare: 1 }, 0).loops.rain).toBeCloseTo(t.levels.rain);
  });

  it('rains and sleets on the roof as the window shows it, and blows harder in a storm', () => {
    expect(ambientLevels(tour(0, 0), { ...CLEAR, rain: 1 }, 0).loops.rain).toBeCloseTo(t.levels.rain);
    expect(ambientLevels(tour(0, 0), { ...CLEAR, sleet: 1 }, 0).loops.sleet).toBeCloseTo(t.levels.sleet);
    const calm = ambientLevels(tour(0, 0), CLEAR, 0).loops.wind!;
    expect(ambientLevels(tour(0, 0), { ...CLEAR, storm: 1 }, 0).loops.wind).toBeGreaterThan(calm);
    expect(ambientLevels(tour(0, 0), { ...CLEAR, blow: 1 }, 0).loops.wind).toBeGreaterThan(calm);
  });

  it('runs the shaker and flowline with the returns, and hisses on a kick', () => {
    const steady = ambientLevels(tour(t.returns.fullBblMin, 100), CLEAR, 0);
    expect(steady.loops.shaker).toBeCloseTo(t.levels.shaker);
    expect(steady.kickHiss).toBe(0);
    const kick = ambientLevels(tour(t.returns.fullBblMin, 100 + t.returns.kickFullPct), CLEAR, 0);
    expect(kick.kickHiss).toBeCloseTo(t.levels.kickHiss);
  });

  it('roars with the flare', () => {
    const lit = ambientLevels(tour(0, 0), CLEAR, 1);
    expect(lit.loops.flare).toBeCloseTo(t.levels.flare);
  });

  it('goes still when the well is lost', () => {
    const s = tour(t.returns.fullBblMin, 150);
    s.mode = 'lost';
    const mix = ambientLevels(s, CLEAR, 0);
    expect(mix.loops.shaker).toBe(0);
    expect(mix.kickHiss).toBe(0);
  });
});

describe('the top drive groan', () => {
  it('groans as the torque climbs past the mark, not while it stays there', () => {
    const mark = t.groanShare;
    expect(groanNow(mark - 0.1, mark + 0.01, false, false, 99)).toBe(true);
    expect(groanNow(mark + 0.01, mark + 0.02, false, false, 99)).toBe(false);
  });

  it('groans on a stall, but never twice inside the gap', () => {
    expect(groanNow(0, 0, false, true, 99)).toBe(true);
    expect(groanNow(0, 1, false, true, t.groanGapSeconds - 0.1)).toBe(false);
  });
});

describe('the kick felt', () => {
  it('grows with the pit gain and stops once the well is shut in', () => {
    const s = tour(10, 100);
    expect(kickFeel(s)).toBe(0);
    s.pit.shownBbl = t.returns.feelFullBbl / 2;
    expect(kickFeel(s)).toBeCloseTo(0.5);
    expect(ambientLevels(s, CLEAR, 0).kickRumble).toBeCloseTo(t.levels.kickRumble * 0.5);
    s.mode = 'shutIn';
    expect(kickFeel(s)).toBe(0);
  });
});
