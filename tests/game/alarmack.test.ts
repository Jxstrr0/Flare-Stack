// Acknowledging alarms (Kelbo, 21 Dec 2026): tap the lamp panel and the horn
// stops, the lamps stay lit, and the warnings he rides on purpose stop
// slowing the clock and repeating on the radio. Kick and H2S always slow it.

import { describe, expect, it } from 'vitest';
import drilling from '../../src/data/tuning/drilling.json';
import time from '../../src/data/tuning/time.json';
import { acknowledge, ackFor, quietCall, syncAck, unackedLevels } from '../../src/game/alarmack';
import { lampAcked, lamps, LAMPS, slowsClock, type LampId, type LampLevel } from '../../src/sim/alarms';
import { recentCrewCall, skipMark, skipStop, timeScale, warningSign } from '../../src/sim/clock';
import { say } from '../../src/sim/radio';
import { createTour, type TourState } from '../../src/sim/tour';
import { padCommands } from '../../src/ui/controls';

const dark = (): Record<LampId, LampLevel> => Object.fromEntries(LAMPS.map((id) => [id, 'off'])) as Record<LampId, LampLevel>;
const levels = (set: Partial<Record<LampId, LampLevel>>): Record<LampId, LampLevel> => ({ ...dark(), ...set });

/** A practice tour drilling, with the shoe pressure at `share` of MAASP (the SHOE lamp). */
function ridingTheShoe(share: number): TourState {
  const t = createTour('practice', 'ack');
  t.mode = 'drilling';
  t.live.maaspPsi = 1000;
  t.live.casingPsi = 1000 * share;
  return t;
}

describe('acknowledging lamps', () => {
  it('holds a lit lamp at its level, and forgets it once it goes dark', () => {
    const t = createTour('practice', 'ack-1');
    const ack = ackFor(t);
    expect(ackFor(t)).toBe(ack); // one set per tour
    expect(acknowledge(ack, levels({ shoe: 'warn', kick: 'danger' }), t)).toBe(true);
    expect(lampAcked(ack, 'shoe', 'warn')).toBe(true);
    expect(lampAcked(ack, 'kick', 'danger')).toBe(true);
    // Nothing new to acknowledge the second time.
    expect(acknowledge(ack, levels({ shoe: 'warn', kick: 'danger' }), t)).toBe(false);
    syncAck(ack, levels({ shoe: 'warn' }), t);
    expect(ack.lamps.kick).toBeUndefined();
    expect(ack.lamps.shoe).toBe('warn');
  });

  it('sounds again when a lamp gets worse, or eases and comes back', () => {
    const t = createTour('practice', 'ack-2');
    const ack = ackFor(t);
    acknowledge(ack, levels({ shoe: 'warn' }), t);
    // Amber to red is a new alarm.
    expect(lampAcked(ack, 'shoe', 'danger')).toBe(false);
    // Red acknowledged, eases to amber (still acknowledged), red again sounds.
    acknowledge(ack, levels({ shoe: 'danger' }), t);
    syncAck(ack, levels({ shoe: 'warn' }), t);
    expect(lampAcked(ack, 'shoe', 'warn')).toBe(true);
    syncAck(ack, levels({ shoe: 'danger' }), t);
    expect(lampAcked(ack, 'shoe', 'danger')).toBe(false);
    // Another lamp lighting is new too.
    expect(lampAcked(ack, 'gas', 'warn')).toBe(false);
  });

  it('lets the alarm sounds hear only the lamps not yet acknowledged', () => {
    const t = createTour('practice', 'ack-3');
    const ack = ackFor(t);
    acknowledge(ack, levels({ drag: 'danger' }), t);
    const heard = unackedLevels(ack, levels({ drag: 'danger', gas: 'danger' }));
    expect(heard.drag).toBe('off');
    expect(heard.gas).toBe('danger');
  });
});

describe('acknowledging the crew’s warnings', () => {
  it('quiets the repeats of a warning, never a danger call, and forgets it once it stops', () => {
    const t = createTour('practice', 'ack-4');
    const ack = ackFor(t);
    t.seconds = 10_000;
    say(t.radio, t.seconds, 'toolpush', 'radio.lowFlow', 'warn');
    say(t.radio, t.seconds, 'mudLogger', 'radio.losses', 'danger');
    acknowledge(ack, dark(), t);
    expect(ack.calls['radio.lowFlow']).toBeDefined();
    expect(ack.calls['radio.losses']).toBeUndefined();
    // The call that was showing stays on the strip; the repeat comes in quietly.
    expect(quietCall(ack, t.radio.calls[0]!)).toBe(false);
    t.seconds += drilling.radio.cooldownSeconds;
    say(t.radio, t.seconds, 'toolpush', 'radio.lowFlow', 'warn');
    syncAck(ack, dark(), t);
    const repeat = t.radio.calls[t.radio.calls.length - 1]!;
    expect(quietCall(ack, repeat)).toBe(true);
    // Quiet for a long while: the warning had cleared, so the next one is new.
    t.seconds += drilling.radio.cooldownSeconds * 2;
    syncAck(ack, dark(), t);
    expect(ack.calls['radio.lowFlow']).toBeUndefined();
  });

  it('says a standing warning once, and again only after it has cleared or turned to danger', () => {
    const t = createTour('practice', 'ack-6');
    const cooldown = drilling.radio.cooldownSeconds;
    const hold = (from: number, to: number, urgency: 'warn' | 'danger') => {
      let said = 0;
      for (let at = from; at < to; at += 60) if (say(t.radio, at, 'mudLogger', 'radio.pitGain', urgency)) said++;
      return said;
    };
    expect(hold(0, 5 * cooldown, 'warn')).toBe(1);
    // Worse: said at once, once, and easing back to amber isn't news.
    expect(hold(5 * cooldown, 8 * cooldown, 'danger')).toBe(1);
    expect(hold(8 * cooldown, 9 * cooldown, 'warn')).toBe(0);
    // Gone for a while, then back: a new warning.
    expect(hold(10.5 * cooldown, 11 * cooldown, 'warn')).toBe(1);
  });

  it('only takes warnings from the last few game minutes', () => {
    const t = createTour('practice', 'ack-5');
    t.seconds = 10_000;
    say(t.radio, t.seconds - time.fastCallSeconds - 1, 'toolpush', 'radio.sticking', 'warn');
    expect(acknowledge(ackFor(t), dark(), t)).toBe(false);
  });
});

describe('the clock with alarms acknowledged', () => {
  it('runs on past an acknowledged SHOE lamp, but not past a red one that was amber', () => {
    const t = ridingTheShoe(0.85);
    expect(lamps(t).shoe).toBe('warn');
    expect(slowsClock(t)).toBe(true);
    const ack = ackFor(t);
    acknowledge(ack, lamps(t), t);
    expect(slowsClock(t, true, ack)).toBe(false);
    expect(warningSign(t, true, ack)).toBe(false);
    t.live.casingPsi = 960;
    expect(lamps(t).shoe).toBe('danger');
    expect(slowsClock(t, true, ack)).toBe(true);
  });

  it('always slows for KICK and H2S, acknowledged or not', () => {
    const t = createTour('practice', 'ack-6');
    t.h2s.ppm = 12;
    expect(lamps(t).h2s).toBe('warn');
    const ack = ackFor(t);
    acknowledge(ack, lamps(t), t);
    expect(slowsClock(t, true, ack)).toBe(true);
  });

  it('lets Fast run again once the warning on the radio is acknowledged', () => {
    const t = ridingTheShoe(0);
    t.seconds = 10_000;
    say(t.radio, t.seconds, 'toolpush', 'radio.nearFrac', 'warn', { ppg: 12 });
    expect(recentCrewCall(t)).toBe(true);
    expect(timeScale(t, 'fast')).toBe(time.played);
    const ack = ackFor(t);
    acknowledge(ack, lamps(t), t);
    expect(recentCrewCall(t, ack)).toBe(false);
    expect(timeScale(t, 'fast', ack)).toBe(time.fast);
    // A danger call still counts.
    say(t.radio, t.seconds, 'mudLogger', 'radio.losses', 'danger');
    expect(recentCrewCall(t, ack)).toBe(true);
  });

  it("doesn't end a skip for an acknowledged warning", () => {
    const t = ridingTheShoe(0);
    t.seconds = 10_000;
    const mark = skipMark(t);
    say(t.radio, t.seconds, 'toolpush', 'radio.sticking', 'warn');
    expect(skipStop(t, mark)).not.toBeNull();
    const ack = ackFor(t);
    acknowledge(ack, lamps(t), t);
    expect(skipStop(t, mark, ack)).toBeNull();
  });
});

describe('the gamepad', () => {
  it('acknowledges with the right stick press', () => {
    const up = { axes: [0, 0, 0, 0], buttons: Array.from({ length: 16 }, () => ({ pressed: false, value: 0 })) };
    const down = { ...up, buttons: up.buttons.map((b, i) => (i === 11 ? { pressed: true, value: 1 } : b)) };
    const tuning = { deadZone: 0.15, brakePerSecond: 0.5, faderPerSecond: 0.5, lookDegPerSecond: 90 };
    expect(padCommands(down, up, 1 / 60, tuning)).toContainEqual({ kind: 'ack' });
    expect(padCommands(down, down, 1 / 60, tuning)).not.toContainEqual({ kind: 'ack' });
  });
});
