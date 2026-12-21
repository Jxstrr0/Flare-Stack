// The blowout's sound: follows the spray and fire the window shows, plays a
// short while with no window, stays quiet for a well that isn't lost, and
// every recorded line has a loudness trim.

import { describe, expect, it } from 'vitest';
import t from '../../src/data/tuning/audio.json';
import levels from '../../src/data/voice/levels.json';
import crews from '../../src/data/voice/crews.json';
import { blowoutMix } from '../../src/audio/blowoutsound';
import type { SceneAmbient } from '../../src/audio/floorsounds';
import { VOICE_PACKS, voiceGain } from '../../src/audio/voice';
import { ROLES } from '../../src/game/hands';
import { createTour, type TourState } from '../../src/sim/tour';

const B = t.blowout;
const window_ = (spray: number, fire: number): SceneAmbient => ({ cloud: 0, snowfall: 0, seaShare: 0, blowout: { spray, fire } });

function lost(reason: NonNullable<TourState['lost']>['reason']): TourState {
  const s = createTour('practice', 'blowout');
  s.mode = 'lost';
  s.lost = { reason } as TourState['lost'];
  return s;
}

describe('the blowout sound', () => {
  it('is silent until a well is lost', () => {
    expect(blowoutMix(createTour('practice', 'fine'), window_(1, 1), 5, 0)).toEqual({ roar: 0, fire: 0, ground: 0 });
  });

  it('follows the spray and the fire in the window, however long it runs', () => {
    expect(blowoutMix(lost('openFlow'), window_(1, 0), 4, 0)).toMatchObject({ roar: 1, fire: 0 });
    expect(blowoutMix(lost('openFlow'), window_(1, 0.6), 60, 0)).toMatchObject({ roar: 1, fire: 0.6 });
  });

  it('plays with no window (Flat), then dies away under the report', () => {
    const s = lost('openFlow');
    expect(blowoutMix(s, null, 2.5, Infinity).roar).toBeCloseTo(B.unseenShare);
    const fading = blowoutMix(s, null, B.unseenHoldS + B.unseenFadeS / 2, Infinity).roar;
    expect(fading).toBeGreaterThan(0);
    expect(fading).toBeLessThan(B.unseenShare);
    expect(blowoutMix(s, null, B.unseenHoldS + B.unseenFadeS, Infinity).roar).toBe(0);
    // The window shut a moment ago, long after the well was lost: it still fades rather than cutting off.
    expect(blowoutMix(s, null, 40, 1).roar).toBeGreaterThan(0);
  });

  it('says nothing for a save that opens already lost, with no window', () => {
    expect(blowoutMix(lost('openFlow'), null, Infinity, Infinity)).toEqual({ roar: 0, fire: 0, ground: 0 });
  });

  it('only rumbles in the ground when the well breaks down below', () => {
    const mix = blowoutMix(lost('underground'), window_(0, 0), 10, 0);
    expect(mix).toEqual({ roar: 0, fire: 0, ground: 1 });
  });
});

describe('the voice levels', () => {
  it('trims every recorded line, crews B and C included, and nothing else', () => {
    const crew = new Set<string>(ROLES);
    const ids = VOICE_PACKS.flatMap((p) =>
      Object.entries(p.lines).flatMap(([id, l]) => (crew.has(l.speaker) ? [id, ...crews.sets.map((s) => `${id}-${s.id}`)] : [id])),
    );
    expect(Object.keys(levels.db).sort()).toEqual(ids.sort());
    for (const db of Object.values(levels.db)) expect(Math.abs(db)).toBeLessThanOrEqual(t.voice.maxTrimDb);
  });

  it('turns decibels into a gain, and leaves an unknown line alone', () => {
    expect(voiceGain('DOG-NOPE-0001')).toBe(1);
    expect(voiceGain('DOG-PUSH-0001')).toBeCloseTo(10 ** (levels.db['DOG-PUSH-0001'] / 20));
  });
});
