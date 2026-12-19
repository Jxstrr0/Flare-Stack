// How hard the flare stack is burning, 0 (just the pilot) to 1 (full size),
// for the flame in the 3D window (src/render/night.ts) and the flare's roar
// (src/audio, the visual thread's sound batch). No three.js here, so the
// sound code can use it without pulling in the 3D window.
//
// Two things feed the flare: gas sent through the gas buster while a kick is
// circulated out (by far the most), and gas at the shakers. The sim keeps
// only the running total of vented gas (tour.pit.ventedBbl), so the rate
// comes from watching that total move over game time (FlareMeter).
//
// Presentation only: it reads the tour and never changes it. Numbers are in
// src/data/tuning/night.json (flare).

import tuning from '../data/tuning/night.json';

const F = tuning.flare;

/**
 * How hard the flare burns, 0 to 1, for gas vented to it (bbl a minute) and
 * gas at the shakers (units). ventBblMin of vented gas a minute is full
 * size; gas at the shakers alone gets the flame only part way (gasShare).
 */
export function flareBurn(ventBblMin: number, gasUnits: number): number {
  const vent = Math.min(1, Math.max(0, ventBblMin) / F.ventBblMin);
  const gas = Math.min(1, Math.max(0, gasUnits) / F.gasUnits) * F.gasShare;
  return Math.min(1, vent + gas);
}

/** What a FlareMeter reads from the tour each frame. */
export interface FlareReading {
  /** The tour's game clock, seconds. */
  seconds: number;
  /** Gas sent to the flare over the tour so far, bbl (tour.pit.ventedBbl). */
  ventedBbl: number;
  /** Gas at the shakers, units (gasUnits(tour) in src/sim/tour.ts). */
  gasUnits: number;
}

/**
 * Watches the tour's vented-gas total and turns it into a burn level.
 * Make one per user (the flame has its own, the sound its own) and call
 * read() once a frame. Gas reaches the flare in slugs from one sim step to
 * the next, so the rate is smoothed over about a game minute.
 */
export class FlareMeter {
  /** Gas going to the flare, bbl a minute, smoothed. */
  ventBblMin = 0;
  private lastSeconds: number | null = null;
  private lastVented = 0;

  /** The burn level now, 0 to 1 (flareBurn of the smoothed vent rate and the gas at the shakers). */
  read(now: FlareReading): number {
    // A new tour (the clock went back) or the first look: start from here.
    if (this.lastSeconds === null || now.seconds < this.lastSeconds || now.ventedBbl < this.lastVented) {
      this.lastSeconds = now.seconds;
      this.lastVented = now.ventedBbl;
      this.ventBblMin = 0;
    }
    const gameDt = now.seconds - this.lastSeconds;
    if (gameDt > 0) {
      const rate = ((now.ventedBbl - this.lastVented) / gameDt) * 60;
      const k = Math.min(1, gameDt / 60);
      this.ventBblMin += (rate - this.ventBblMin) * k;
      this.lastSeconds = now.seconds;
      this.lastVented = now.ventedBbl;
    }
    return flareBurn(this.ventBblMin, now.gasUnits);
  }
}
