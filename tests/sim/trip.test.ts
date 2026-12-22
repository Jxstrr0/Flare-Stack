import { afterEach, describe, expect, it } from 'vitest';
import { advance } from '../../src/sim/clock';
import type { Pace } from '../../src/sim/crew';
import { forgetSavedWells, useSavedWell, type WellSpec } from '../../src/sim/data';
import { sectionsOf } from '../../src/sim/plan';
import { generateWell, TEMPLATES } from '../../src/sim/templates';
import type { KickRecord } from '../../src/sim/kill';
import { act, createTour, step, type TourState } from '../../src/sim/tour';
import { swabPpg, tripSwingPsi, type PullConditions } from '../../src/sim/trip';

const pull: PullConditions = { mudPpg: 12, holeIn: 8.75, pipeOdIn: 5, pace: 'steady', holePct: 100, kit: [] };

describe('swab and surge', () => {
  it('sucks on the way out, pushes on the way in, and fades as the pipe comes out', () => {
    // 0.03 x 12 ppg x 90 ft/min / (8.75 - 5) in = 8.64 psi for every 1,000 ft.
    expect(tripSwingPsi(0, 10000, pull)).toBeCloseTo(-86.4, 5);
    expect(tripSwingPsi(0.25, 10000, pull)).toBeCloseTo(-43.2, 5);
    expect(tripSwingPsi(0.5, 10000, pull)).toBeCloseTo(0, 5);
    expect(tripSwingPsi(1, 10000, pull)).toBeCloseTo(86.4 * 0.7, 5);
  });

  it('is worse at Push, in a dirty hole and in a tight one, and MPD holds most of it back', () => {
    const steady = swabPpg(pull);
    expect(swabPpg({ ...pull, pace: 'careful' })).toBeLessThan(steady);
    expect(swabPpg({ ...pull, pace: 'push' })).toBeGreaterThan(steady);
    expect(swabPpg({ ...pull, holePct: 50 })).toBeGreaterThan(steady);
    expect(swabPpg({ ...pull, holeIn: 6 })).toBeGreaterThan(steady);
    expect(swabPpg({ ...pull, kit: [{ id: 'mpd', secondHand: false }] })).toBeCloseTo(steady * 0.3, 5);
  });
});

/**
 * Pulls out of the bottom section of a deep Coldspring well and back in, on
 * the plan's own mud less `lighter`, with rock exactly as forecast.
 */
function trip(pace: Pace, lighter = 0, kicks: KickRecord[] = [], drilledFt = 0): TourState {
  const made = generateWell(TEMPLATES.coldspring![2]!, 'trip');
  const section = sectionsOf(made, made.casingPoints).at(-1)!;
  const mud = section.mudPpg - lighter;
  const well: WellSpec = { ...made, id: `trip-${pace}-${lighter}`, shoeFt: section.shoeFt, casingPoints: [], startDepthFt: section.baseFt - 5, startMudPpg: mud, truthIsForecast: true };
  useSavedWell(well);
  const s = createTour(well.id, 'trip');
  const inputs = { wobKlb: 0, rpm: 0, gpm: 0, mudTargetPpg: mud, chokeOpen: 0, pace };
  step(s, inputs, 1);
  s.kicks.push(...kicks);
  s.log.depthFt[0]! -= drilledFt;
  act(s, 'bitTrip');
  for (let i = 0; s.mode === 'trip' && !('radio.tripFill' in s.radio.quietUntil) && i < 5000; i++) advance(s, inputs, 0.5, 'normal');
  return s;
}

describe('a trip', () => {
  afterEach(() => forgetSavedWells());

  it('is safe on the plan\u2019s own mud at Steady and Careful', () => {
    for (const pace of ['steady', 'careful'] as const) {
      const s = trip(pace);
      expect(s.mode).toBe('drilling');
      expect(s.pit.influxBbl).toBe(0);
      expect('radio.tripThin' in s.radio.quietUntil).toBe(false);
    }
  });

  it('pulls in a kick on light mud, sooner at Push: warned before the pipe moves, called when the hole stops taking its fill', () => {
    for (const [pace, lighter] of [['push', 0.1], ['steady', 0.2]] as const) {
      const s = trip(pace, lighter);
      expect(s.pit.influxBbl).toBeGreaterThan(0);
      expect('radio.tripThin' in s.radio.quietUntil).toBe(true);
      expect('radio.tripFill' in s.radio.quietUntil).toBe(true);
      // Caught early: the call comes long before the well is lost.
      expect(s.stats.maxGainBbl).toBeLessThan(15);
      expect(act(s, 'shutIn')).toBe(true);
    }
  });

  it('doesn\u2019t swab again right after a kill: the crew pumps the pipe out', () => {
    const killed: KickRecord = { shutInAt: 0, sizeBbl: 5, sidppPsi: 100, sicpPsi: 150, maxCasingPsi: 200, maaspPsi: 900, method: null, deadAt: 0, openedAt: 0, openedLive: false };
    const s = trip('push', 0.1, [killed]);
    expect(s.pit.influxBbl).toBe(0);
    expect('radio.tripPumpOut' in s.radio.quietUntil).toBe(true);
    // Two days waiting on weather to run casing, with no new hole: still pumped out. Drilled on since: not any more.
    const old = { ...killed, openedAt: -48 * 3600 };
    expect(trip('push', 0.1, [old]).pit.influxBbl).toBe(0);
    expect(trip('push', 0.1, [old], 200).pit.influxBbl).toBeGreaterThan(0);
    // Opened up with pressure still on it is no kill.
    expect(trip('push', 0.1, [{ ...killed, openedLive: true }]).pit.influxBbl).toBeGreaterThan(0);
  });
});
