// The phone buzz (milestone 12): the alarms you can feel. A kick lighting
// the KICK lamp, a stuck string turning DRAG red, the H2S siren, shutting in
// and a blowout each buzz the phone, from the same cues the sound uses
// (src/audio/cues.ts). Patterns are in src/data/tuning/haptics.json.
//
// Only where the browser has the Vibration API: Android browsers do, iPhone
// browsers don't, so on an iPhone this quietly does nothing and the pause
// card hides its switch. Never buzzes on a paused tour or a test scene.

import tuning from '../data/tuning/haptics.json';
import type { TourState } from '../sim/tour';
import { cuesBetween, snapshot, type Cue, type SoundSnapshot } from './cues';
import { kickFeel } from './floorsounds';

type Buzzing = keyof typeof tuning.patterns;

/** The buzz for a frame's cues: the strongest one in `order`, or null. Pure. */
export function buzzFor(cues: readonly Cue[]): number[] | null {
  for (const kind of tuning.order as Buzzing[]) {
    if (cues.some((c) => c.kind === kind)) return tuning.patterns[kind];
  }
  return null;
}

/** True where this browser can buzz the phone. */
export function canBuzz(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
}

export interface Haptics {
  /** Call each frame: buzzes on new cues when `on` and the clock is running. */
  update(state: TourState, on: boolean, still: boolean, nowMs: number): void;
  /** Forgets the last frame (a new tour), so it doesn't buzz for what was already lit. */
  reset(): void;
  /**
   * A fader's detent (src/ui/fader.ts): a tiny buzz of `ms`, unless an alarm's
   * buzz is still running (a new vibrate call would cut it short).
   */
  tick(ms: number | number[], nowMs: number): void;
}

export function createHaptics(): Haptics {
  let prev: SoundSnapshot | null = null;
  let lastBuzz = -Infinity;
  /** When the last alarm pattern finishes buzzing. */
  let busyUntil = -Infinity;
  let lastBeat = -Infinity;
  /** The kick's pulse: faster as the kick grows (kickBeat in haptics.json). */
  function beat(state: TourState, nowMs: number): void {
    const b = tuning.kickBeat;
    const feel = kickFeel(state);
    if (feel < b.from) return;
    const every = b.slowMs + (b.fastMs - b.slowMs) * Math.min(1, (feel - b.from) / (1 - b.from));
    if (nowMs - lastBeat < every || nowMs < busyUntil) return;
    lastBeat = nowMs;
    try {
      navigator.vibrate(b.pattern);
    } catch {
      // Not allowed yet (no tap so far): no buzz.
    }
  }
  return {
    update(state, on, still, nowMs) {
      const next = snapshot(state);
      const cues = prev ? cuesBetween(prev, next) : [];
      prev = next;
      if (!on || still || !canBuzz()) return;
      const pattern = nowMs - lastBuzz < tuning.gapMs ? null : buzzFor(cues);
      if (!pattern) return beat(state, nowMs);
      lastBuzz = nowMs;
      busyUntil = nowMs + pattern.reduce((a, b) => a + b, 0);
      try {
        navigator.vibrate(pattern);
      } catch {
        // Some browsers refuse until the page has been tapped: no buzz this time.
      }
    },
    reset() {
      prev = null;
    },
    tick(ms, nowMs) {
      if (!canBuzz() || nowMs < busyUntil) return;
      try {
        navigator.vibrate(ms);
      } catch {
        // Not allowed yet (no tap so far): no buzz.
      }
    },
  };
}
