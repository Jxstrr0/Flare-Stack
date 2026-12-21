// Steady gauges through a connection. The crew stops the pumps and the bit
// every stand, so rate, returns and pump pressure used to drop to nothing and
// jump back every few seconds of play, and their trend lines turned into
// square waves. Those three now keep their last drilling reading, dimmed,
// until the well is drilling as before. The gauges that tell of a kick with
// the pumps off (pit, gas, the hole's weight) are never held.
//
// Pure: it reads the tour and remembers three numbers. The sim is unchanged.

import type { TourState } from '../sim/tour';
import type { GaugeId, GaugeView } from './view';

/** The gauges the pumps and the bit drive. */
export const HELD_GAUGES: readonly GaugeId[] = ['spp', 'returns', 'rate'];
/** Pump pressure this near its old reading is back up, as a share of it. */
const BACK_SHARE = 0.9;
/** Longest wait for that, seconds of well time: past it the new reading is news (a washout, slower pumps). */
const BACK_S = 10;

export class GaugeHold {
  private kept: Partial<Record<GaugeId, GaugeView>> | null = null;
  /** The last look was in a connection, or still waiting for the pressure after one. */
  private waiting = false;
  /** Well time drilling began again after the connection. */
  private backAt: number | null = null;
  private lastS = 0;

  /** The held readings to show instead of the live ones, or null outside a connection. */
  update(tour: TourState, gauges: Readonly<Record<GaugeId, GaugeView>>): Partial<Record<GaugeId, GaugeView>> | null {
    // The clock went back: a new well or a loaded save.
    if (tour.seconds < this.lastS) this.kept = null;
    this.lastS = tour.seconds;
    // The Auto flow check assist's look at the well belongs to its connection.
    const connecting = tour.mode === 'connection' || (tour.mode === 'flowCheck' && tour.flowCheck.thenConnection);
    if (connecting) {
      this.waiting = true;
      this.backAt = null;
      return this.kept;
    }
    if (tour.mode !== 'drilling') {
      // Shut in, a trip, a flow check of the player's own: every reading live.
      this.kept = null;
      this.waiting = false;
      return null;
    }
    if (this.kept && this.waiting) {
      this.backAt ??= tour.seconds;
      const back = gauges.spp.value >= (this.kept.spp?.value ?? 0) * BACK_SHARE;
      if (!back && tour.seconds - this.backAt < BACK_S) return this.kept;
    }
    this.waiting = false;
    const turning = tour.live.gpm > 0 && tour.live.ropFtHr > 0;
    // Kept without its amber: a held reading is no warning of anything now.
    this.kept = turning ? Object.fromEntries(HELD_GAUGES.map((id) => [id, { ...gauges[id], level: 'off' }])) : null;
    return null;
  }
}
