// The session: fader positions to sim inputs, and saving that never breaks
// the game, whatever localStorage holds.

import { afterEach, describe, expect, it, vi } from 'vitest';
import { inputsFrom, loadSession, loadSettings, newTour, rememberLevers, resumeLevers, saveSession, sessionFromSave, spud, toSave } from '../../src/game/session';
import { step, TOUR_STATE_VERSION } from '../../src/sim/tour';

/** A stand-in for localStorage, as a plain map. */
function fakeStorage(initial: Record<string, string> = {}): Storage {
  const data = new Map(Object.entries(initial));
  return {
    get length() {
      return data.size;
    },
    clear: () => data.clear(),
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, String(v)),
    removeItem: (k) => void data.delete(k),
    key: (i) => [...data.keys()][i] ?? null,
  };
}

afterEach(() => vi.unstubAllGlobals());

describe('fader inputs', () => {
  it("start at Kick's usual drilling settings, rounded to sensible steps", () => {
    const usual = inputsFrom(newTour({ ...loadSettings(), well: 'practice' }));
    expect(usual).toMatchObject({ wobKlb: 35, rpm: 170, gpm: 850, chokeOpen: 0 });
    // A new player starts on the guided first tour, with its 9.5 ppg mud and
    // nothing running: the toolpush teaches the faders one at a time.
    const session = newTour();
    expect(inputsFrom(session)).toEqual({ wobKlb: 0, rpm: 0, gpm: 0, mudTargetPpg: 9.5, chokeOpen: 0, pace: 'steady' });
    session.faders.pumps = 0.5004;
    session.faders.rotary = 1.2; // past the top: clamped
    const inputs = inputsFrom(session);
    expect(inputs.gpm % 10).toBe(0);
    expect(inputs.rpm).toBe(200);
  });
});

describe('back to drilling after a kill', () => {
  it('puts the levers back where they were at the shut in, the mud left alone and the choke shut', () => {
    const session = newTour();
    Object.assign(session.faders, { wob: 0.6, rotary: 0.7, pumps: 0.8 });
    session.brake = 0.4;
    rememberLevers(session);
    // Shut in: everything to nothing. Weighted up and killed since.
    Object.assign(session.faders, { wob: 0, rotary: 0, pumps: 0, choke: 0.3, mud: 0.9 });
    session.brake = 0;
    rememberLevers(session); // shut in a second time with the levers down: still remembers
    resumeLevers(session);
    expect(session.faders).toMatchObject({ wob: 0.6, rotary: 0.7, pumps: 0.8, choke: 0, mud: 0.9 });
    expect(session.brake).toBe(0.4);
  });

  it('falls back to the usual drilling settings after a reload', () => {
    // The guided first tour starts at nothing, but by the kill it has been drilling.
    for (const well of ['first', 'practice'] as const) {
      const session = newTour({ ...loadSettings(), well });
      Object.assign(session.faders, { wob: 0, rotary: 0, pumps: 0 });
      resumeLevers(session);
      expect(inputsFrom(session), well).toMatchObject({ wobKlb: 35, rpm: 170, gpm: 850 });
    }
    // Shut in before any fader was up (no reload): they go back to nothing.
    const early = newTour();
    rememberLevers(early);
    resumeLevers(early);
    expect(inputsFrom(early)).toMatchObject({ wobKlb: 0, rpm: 0, gpm: 0 });
  });
});

describe('saving', () => {
  it('works with no storage at all (private mode)', () => {
    vi.stubGlobal('localStorage', undefined);
    const session = loadSession();
    expect(session.tour.wellId).toBe('first');
    expect(() => saveSession(session)).not.toThrow();
  });

  it('resumes a saved tour exactly, under flarestack.* keys only', () => {
    const storage = fakeStorage({ 'someone.else': 'keep' });
    vi.stubGlobal('localStorage', storage);
    const first = newTour();
    first.tour.holeDepthFt = 1234;
    saveSession(first);
    const keys = Array.from({ length: storage.length }, (_, i) => storage.key(i));
    expect(keys.filter((k) => k !== 'someone.else').every((k) => k?.startsWith('flarestack.'))).toBe(true);
    expect(storage.getItem('someone.else')).toBe('keep');
    const again = loadSession();
    expect(again.tour.holeDepthFt).toBe(1234);
    expect(again.tour.seed).toBe(first.tour.seed);
  });

  it('starts a new tour if the save is junk or from another version', () => {
    vi.stubGlobal('localStorage', fakeStorage({ 'flarestack.tour.v1': '{not json' }));
    expect(loadSession().tour.holeDepthFt).toBe(1400); // the guided well's surface shoe
    vi.stubGlobal(
      'localStorage',
      fakeStorage({ 'flarestack.tour.v1': JSON.stringify({ tour: { version: 0 }, faders: {} }) }),
    );
    expect(loadSession().tour.version).toBe(TOUR_STATE_VERSION);
  });
});

describe('the next well', () => {
  it('starts new players on the guided tour, and keeps the choice from the pause card', () => {
    const storage = fakeStorage();
    vi.stubGlobal('localStorage', storage);
    const first = newTour();
    expect(first.tour.wellId).toBe('first');
    expect(first.guide).toEqual({ seen: [], showing: null });
    first.settings.well = 'practice';
    saveSession(first);
    const next = newTour();
    expect(next.tour.wellId).toBe('practice');
    expect(next.guide).toBeNull();
  });

  it('falls back to the guided tour if the saved choice is junk', () => {
    vi.stubGlobal('localStorage', fakeStorage({ 'flarestack.settings.v1': JSON.stringify({ well: 'gone' }) }));
    expect(newTour().tour.wellId).toBe('first');
  });

  it('keeps the Display switches: plain gauges off and the screen awake unless set', () => {
    vi.stubGlobal('localStorage', fakeStorage());
    expect(loadSettings().plainGauges).toBe(false);
    expect(loadSettings().awake).toBe(true);
    vi.stubGlobal('localStorage', fakeStorage({ 'flarestack.settings.v1': JSON.stringify({ plainGauges: true, awake: false }) }));
    expect(loadSettings().plainGauges).toBe(true);
    expect(loadSettings().awake).toBe(false);
    vi.stubGlobal('localStorage', fakeStorage({ 'flarestack.settings.v1': JSON.stringify({ plainGauges: 'yes', awake: 0 }) }));
    expect(loadSettings().plainGauges).toBe(false);
    expect(loadSettings().awake).toBe(true);
  });

  it('saves the guide with the tour', () => {
    vi.stubGlobal('localStorage', fakeStorage());
    const session = newTour();
    session.guide = { seen: ['connection'], showing: 'connection' };
    saveSession(session);
    expect(loadSession().guide).toEqual({ seen: ['connection'], showing: 'connection' });
  });
});

describe('the plan screen', () => {
  const practice = () => newTour({ ...loadSettings(), well: 'practice' });

  it('opens a new tour on the plan screen, except on the guided first tour', () => {
    expect(practice().planning).toBe(true);
    expect(newTour({ ...loadSettings(), well: 'first' }).planning).toBe(false);
  });

  it('spuds on the player\u2019s plan, on the same well and the same rock', () => {
    const session = practice();
    const { seed, truth } = session.tour;
    spud(session, { contract: 'turnkey', bit: 'tricone', casingPoints: [2400] });
    expect(session.planning).toBe(false);
    expect(session.tour.seed).toBe(seed);
    expect(session.tour.truth).toEqual(truth);
    expect(session.tour.plan).toMatchObject({ contract: 'turnkey', bit: 'tricone', casingPoints: [2400] });
    expect(session.tour.bit.type).toBe('tricone');
  });

  it('opens the plan screen again for a saved tour that never started, and not for one under way', () => {
    const session = practice();
    expect(sessionFromSave(toSave(session), session.settings).planning).toBe(true);
    spud(session, { contract: 'daywork', bit: 'pdc', casingPoints: [] });
    step(session.tour, inputsFrom(session), 1);
    expect(sessionFromSave(toSave(session), session.settings).planning).toBe(false);
  });
});
