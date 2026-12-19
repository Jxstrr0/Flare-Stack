// "How it really works" (milestone 12; Kelbo, 19 Dec 2026: "a short 'how it
// really works' card after each new hazard"). The first time a player meets a
// hazard, the end-of-well report adds a short card on how it works on a real
// rig, so the game teaches the trade as well as the buttons.
//
// This file only reads the tour. The screen calls watch() every frame while
// the clock runs, so passing signs (the LOSS lamp, water in the returns, the
// freeze-up warning) count as well as the totals the tour keeps. Which cards
// a player has read is kept for the player (localStorage
// flarestack.explained.v1), not the save, like the toolpush's tips: what a
// player has learned carries over to a new career. Rules: docs/EXPLAINERS.md.

import alarms from '../data/tuning/alarms.json';
import tuning from '../data/tuning/explainers.json';
import type { TourState } from '../sim/tour';

/** The hazards with a card, in the order the cards show when several are new at once. */
export const EXPLAINERS = [
  'kick',
  'blowout',
  'underground',
  'losses',
  'shallowWater',
  'h2s',
  'stuck',
  'salt',
  'heat',
  'freeze',
  'incident',
] as const;
export type ExplainerId = (typeof EXPLAINERS)[number];

/** The hazards whose sign shows on the tour right now (or whose tally says it happened this well). */
export function metNow(tour: TourState): ExplainerId[] {
  const lossBblHr = tour.live.lossBblMin * 60;
  const met: Record<ExplainerId, boolean> = {
    kick: tour.kicks.length > 0,
    blowout: tour.mode === 'lost' || tour.lost !== null,
    underground: tour.undergroundBbl > 0,
    losses: tour.pit.lossBbl >= tuning.lossBbl || lossBblHr >= alarms.loss.warnBblPerHour,
    shallowWater: tour.water.parcels.length > 0,
    h2s: tour.h2s.peakPpm >= alarms.h2s.warnPpm,
    stuck: tour.stuck.times > 0 || tour.stuck.pipe !== null,
    salt: tour.salt.tightPct >= tuning.saltTightPct || tour.salt.washoutPct >= tuning.saltWashoutPct,
    heat: tour.heat.bottomF >= alarms.temp.warnF,
    freeze: tour.freeze.warned,
    incident: tour.crew.incidents.length > 0,
  };
  return EXPLAINERS.filter((id) => met[id]);
}

// --- What the player has read (localStorage, not the save) -------------------

export const EXPLAINED_KEY = 'flarestack.explained.v1';

/** The cards this player has already been shown; anything unreadable counts as none. */
export function loadExplained(storage: Pick<Storage, 'getItem'> | null): Set<ExplainerId> {
  try {
    const raw: unknown = JSON.parse(storage?.getItem(EXPLAINED_KEY) ?? '[]');
    const known = new Set<string>(EXPLAINERS);
    return new Set(Array.isArray(raw) ? (raw.filter((id) => typeof id === 'string' && known.has(id)) as ExplainerId[]) : []);
  } catch {
    return new Set();
  }
}

export function saveExplained(storage: Pick<Storage, 'setItem'> | null, seen: Set<ExplainerId>): void {
  try {
    storage?.setItem(EXPLAINED_KEY, JSON.stringify(EXPLAINERS.filter((id) => seen.has(id))));
  } catch {
    // Storage full or blocked: the cards just show again next time.
  }
}

export interface Explainers {
  /** Notes the hazards showing on the tour now. Cheap: call it every frame the clock runs. */
  watch(tour: TourState): void;
  /**
   * The new cards for a finished well, marked as read. Asking again for the
   * same well gives the same cards (the report can be drawn twice), and a
   * preview scene marks nothing.
   */
  cardsFor(tour: TourState, preview: boolean): ExplainerId[];
}

export function createExplainers(storage: () => Pick<Storage, 'getItem' | 'setItem'> | null): Explainers {
  const seen = loadExplained(storage());
  // The hazards met on the current well, keyed by its seed and id so a new
  // tour (or a loaded one) starts a fresh list.
  let wellKey = '';
  let met = new Set<ExplainerId>();
  let shown: { key: string; cards: ExplainerId[] } | null = null;
  const keyOf = (tour: TourState): string => `${tour.wellId}|${tour.seed}`;

  function watch(tour: TourState): void {
    const key = keyOf(tour);
    if (key !== wellKey) {
      wellKey = key;
      met = new Set();
    }
    for (const id of metNow(tour)) met.add(id);
  }

  return {
    watch,
    cardsFor(tour, preview) {
      const key = keyOf(tour);
      if (shown?.key === key) return shown.cards;
      watch(tour);
      const cards = EXPLAINERS.filter((id) => met.has(id) && !seen.has(id)).slice(0, tuning.maxCards);
      if (preview) return cards;
      for (const id of cards) seen.add(id);
      if (cards.length > 0) saveExplained(storage(), seen);
      shown = { key, cards };
      return cards;
    },
  };
}
