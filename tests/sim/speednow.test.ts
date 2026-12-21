// The speed the clock really runs, and what holds Fast back (Kelbo, 21 Dec
// 2026: the speed button said Fast while a warning held the game at 1x).

import { describe, expect, it } from 'vitest';
import time from '../../src/data/tuning/time.json';
import { acknowledge, ackFor } from '../../src/game/alarmack';
import { lamps } from '../../src/sim/alarms';
import { speedNow } from '../../src/sim/clock';
import { say } from '../../src/sim/radio';
import { createTour } from '../../src/sim/tour';

const quiet = () => {
  const t = createTour('practice', 'speed');
  t.seconds = 10_000; // well past the briefing
  return t;
};

describe('speedNow', () => {
  it('reads 1x played and Fast x4 on quiet drilling, held by nothing', () => {
    const t = quiet();
    expect(speedNow(t, 'normal')).toEqual({ times: 1, held: null });
    expect(speedNow(t, 'fast')).toEqual({ times: time.fast / time.played, held: null });
    expect(speedNow(t, 'skip').times).toBe(time.skip / time.played);
  });

  it('says which lamp holds Fast, and runs once it is acknowledged', () => {
    const t = quiet();
    t.live.maaspPsi = 1000;
    t.live.casingPsi = 850;
    expect(speedNow(t, 'fast')).toEqual({ times: 1, held: { kind: 'lamp', lamp: 'shoe' } });
    const ack = ackFor(t);
    acknowledge(ack, lamps(t), t);
    expect(speedNow(t, 'fast', ack).held).toBeNull();
  });

  it('names a crew warning, and the rig when shut in', () => {
    const t = quiet();
    say(t.radio, t.seconds, 'toolpush', 'radio.sticking', 'warn');
    expect(speedNow(t, 'fast').held).toEqual({ kind: 'call', key: 'radio.sticking' });
    const s = quiet();
    s.mode = 'shutIn';
    expect(speedNow(s, 'fast').held).toEqual({ kind: 'rig' });
  });
});
