import { readdirSync, readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { addResult, cleanRecord, dailyDateOf, streak } from '../../src/game/daily';
import { encodeSaveCode, SaveCodeError } from '../../src/game/save/code';
import { migrate, type SaveData } from '../../src/game/save/migrations';
import { localSlotStore } from '../../src/game/save/slots';
import { comeBack, dailyTour, inputsFrom, loadSettings, loadWorkingSave, newTour, spud, startCareer, takeOffer, toSave, TOUR_KEY } from '../../src/game/session';
import { jobBoard } from '../../src/game/career';
import { advance } from '../../src/sim/clock';
import { RIGS, useSavedWell, wellById, type RigId } from '../../src/sim/data';
import type { KitId } from '../../src/sim/kit';
import { defaultChoices } from '../../src/sim/plan';
import { generateWell, TEMPLATES } from '../../src/sim/templates';
import { createTour, getWell } from '../../src/sim/tour';
import { opens, readSaveCode } from '../../src/ui/trial';

// Saves that would stop the game (security round, 22 Dec 2026): each is made
// by the game here, then bent. None is a player's.

const copy = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;

function fakeStorage(): Storage {
  const m = new Map<string, string>();
  return {
    get length() {
      return m.size;
    },
    key: (i: number) => [...m.keys()][i] ?? null,
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, String(v)),
    removeItem: (k: string) => void m.delete(k),
    clear: () => m.clear(),
  };
}

/** A career well part-way down, and the same one just handed over. */
function career(): { early: SaveData; done: SaveData; plan: SaveData } {
  const s = newTour();
  startCareer(s, 'trial');
  takeOffer(s, jobBoard(s.career!)[0]!);
  const plan = copy(toSave(s));
  spud(s, defaultChoices(getWell(s.tour.wellId)));
  for (let i = 0; i < 80; i++) advance(s.tour, inputsFrom(s), 0.25, 'fast');
  const early = copy(toSave(s));
  s.tour.mode = 'done';
  return { early, done: copy(toSave(s)), plan };
}

beforeEach(() => {
  vi.stubGlobal('localStorage', fakeStorage());
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

describe('a save gets a trial run before it is played', () => {
  it('every save the game has ever made still opens', () => {
    for (const file of readdirSync('tests/fixtures/saves').filter((f) => /^v\d+\.json$/.test(f))) {
      const raw = JSON.parse(readFileSync(`tests/fixtures/saves/${file}`, 'utf8')) as unknown;
      expect(opens(migrate(raw)), file).toBe(true);
    }
    const c = career();
    for (const save of Object.values(c)) expect(opens(migrate(save))).toBe(true);
    expect(opens(migrate(copy(toSave(dailyTour(loadSettings(), '2026-12-22')))))).toBe(true);
  });

  it('a tour on any rig opens with the kit built into it (the Arctic rig has a mud chiller the shop never sells)', () => {
    const free = newTour();
    for (const rig of Object.keys(RIGS).filter((id) => id !== 'about') as RigId[]) {
      const template = Object.values(TEMPLATES).flat().find((w) => w.rig === rig);
      expect(template, rig).toBeDefined();
      const well = generateWell(template!, 'kit');
      useSavedWell(well);
      const kit = ((RIGS[rig].comesWith ?? []) as KitId[]).map((id) => ({ id, secondHand: false }));
      const tour = createTour(well.id, 'kit', undefined, kit);
      expect(opens(migrate(copy(toSave({ ...free, tour })))), rig).toBe(true);
    }
  });

  it('a save with a part missing is refused, not played', () => {
    const { done } = career();
    for (const key of ['hole', 'bit', 'money', 'casing', 'kicks', 'stats']) {
      const bent = copy(done) as unknown as { tour: Record<string, unknown> };
      delete bent.tour[key];
      expect(() => readSaveCode(encodeSaveCode(bent as unknown as SaveData)), key).toThrow(SaveCodeError);
    }
    expect(readSaveCode(encodeSaveCode(done)).tour.wellId).toBe(done.tour.wellId);
  });

  it('numbers no well could have are refused before anything runs', () => {
    const { early } = career();
    for (const bend of [
      (s: SaveData) => (s.well.start.month = 1e308),
      (s: SaveData) => (s.well.tdFt = 1e308),
      (s: SaveData) => (s.well.tdFt = 1e9),
      (s: SaveData) => (s.well.startDepthFt = -1e12),
      (s: SaveData) => (s.well.shoeFt = -1e12),
      (s: SaveData) => (s.tour.seconds = 1e300),
      (s: SaveData) => (s.tour.seconds = 1e12),
      (s: SaveData) => (s.tour.holeDepthFt = 1e12),
      (s: SaveData) => (s.tour.mud.ppg = 1e12),
      (s: SaveData) => delete (s.tour.radio as Partial<SaveData['tour']['radio']>).quietUntil,
      (s: SaveData) => delete (s.tour.mud as Partial<SaveData['tour']['mud']>).ppg,
    ]) {
      const bent = copy(early);
      bend(bent);
      expect(() => migrate(bent)).toThrow();
    }
  });

  it('leaves the save and the well being played alone', () => {
    const { early, plan } = career();
    const playing = wellById(early.tour.wellId);
    const before = copy(plan);
    opens(plan);
    expect(plan).toEqual(before);
    expect(wellById(early.tour.wellId)).toBe(playing);
  });
});

describe('a stored save that will not open is put aside, never written over', () => {
  it('the tour being played', () => {
    const newer = { ...career().early, version: 9999 };
    localStorage.setItem(TOUR_KEY, JSON.stringify(newer));
    expect(loadWorkingSave()).toBeNull();
    expect(localStorage.getItem(TOUR_KEY)).toBeNull();
    expect(JSON.parse(localStorage.getItem('flarestack.aside.tour')!)).toEqual(newer);
    expect(comeBack()).toBeNull();
    // An update that can read it: it comes back.
    localStorage.setItem('flarestack.aside.tour', JSON.stringify(career().early));
    expect(comeBack()?.career).not.toBeNull();
  });

  it('a slot', async () => {
    const { early } = career();
    const newer = { slot: 2, savedAt: 5, save: { ...early, version: 9999 } };
    localStorage.setItem('flarestack.slot.2', JSON.stringify(newer));
    const store = localSlotStore(localStorage);
    expect(await store.put({ slot: 2, savedAt: 6, save: early })).toBe(true);
    expect(JSON.parse(localStorage.getItem('flarestack.aside.slot.2')!)).toEqual(newer);
    await store.put({ slot: 1, savedAt: 6, save: early });
    await store.put({ slot: 1, savedAt: 7, save: early });
    expect(localStorage.getItem('flarestack.aside.slot.1')).toBeNull();
  });
});

describe('a daily date that is not a real day', () => {
  it('is dropped, so the streak always ends', () => {
    const good = { date: '2026-12-22', template: 't', score: 100, verdict: 'clean' as const, assisted: false };
    const record = cleanRecord({ results: [{ ...good, date: '2026-13-45' }, { ...good, score: null }, { ...good, verdict: { toString: 1 } }, good] });
    expect(record.results).toEqual([good]);
    expect(streak(record, '2026-12-22')).toBe(1);
    expect(addResult(record, { ...good, date: '2026-12-23' }).longest).toBe(2);
    expect(dailyDateOf('esker~daily-2026-13-45')).toBeNull();
    expect(dailyDateOf('esker~daily-2026-12-22')).toBe('2026-12-22');
  });
});
