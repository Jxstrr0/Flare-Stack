// "How it really works": each hazard's sign counts as met, each card shows
// once per player, at most a few on one report, and a preview marks nothing.

import { describe, expect, it } from "vitest";
import alarms from "../../src/data/tuning/alarms.json";
import tuning from "../../src/data/tuning/explainers.json";
import {
  EXPLAINED_KEY,
  EXPLAINERS,
  createExplainers,
  loadExplained,
  metNow,
} from "../../src/game/explainers";
import { createTour, type TourState } from "../../src/sim/tour";
import { hasString } from "../../src/data/strings";

function memoryStorage(): Storage {
  const data = new Map<string, string>();
  return {
    get length() {
      return data.size;
    },
    clear: () => data.clear(),
    getItem: (k) => data.get(k) ?? null,
    key: (i) => [...data.keys()][i] ?? null,
    removeItem: (k) => void data.delete(k),
    setItem: (k, v) => void data.set(k, String(v)),
  };
}

const fresh = (seed = "e-1"): TourState => createTour("practice", seed);

describe("explainers", () => {
  it("has a title and a body for every card", () => {
    for (const id of EXPLAINERS) {
      expect(hasString(`explain.${id}.title`), id).toBe(true);
      expect(hasString(`explain.${id}.body`), id).toBe(true);
    }
  });

  it("meets nothing on a fresh tour", () => {
    expect(metNow(fresh())).toEqual([]);
  });

  it("reads each hazard's sign from the tour", () => {
    const tour = fresh();
    tour.h2s.peakPpm = alarms.h2s.warnPpm;
    tour.stuck.times = 1;
    tour.salt.tightPct = tuning.saltTightPct;
    tour.heat.bottomF = alarms.temp.warnF;
    tour.freeze.warned = true;
    tour.pit.lossBbl = tuning.lossBbl;
    tour.undergroundBbl = 1;
    tour.water.parcels.push({ bbl: 1, outAtBbl: 100 });
    expect(metNow(tour)).toEqual(["underground", "losses", "shallowWater", "h2s", "stuck", "salt", "heat", "freeze"]);
  });

  it("counts a passing loss rate as losses", () => {
    const tour = fresh();
    tour.live.lossBblMin = alarms.loss.warnBblPerHour / 60;
    expect(metNow(tour)).toEqual(["losses"]);
  });

  it("shows each card once per player, and the same cards again for the same well", () => {
    const storage = memoryStorage();
    const ex = createExplainers(() => storage);
    const tour = fresh();
    ex.watch(tour);
    tour.freeze.warned = true;
    ex.watch(tour);
    tour.freeze.warned = false; // the warning passed before the end of the well
    expect(ex.cardsFor(tour, false)).toEqual(["freeze"]);
    expect(ex.cardsFor(tour, false)).toEqual(["freeze"]);
    expect([...loadExplained(storage)]).toEqual(["freeze"]);

    // A new well with the same hazard: nothing new. A fresh page knows too.
    const next = fresh("e-2");
    next.freeze.warned = true;
    expect(ex.cardsFor(next, false)).toEqual([]);
    expect(createExplainers(() => storage).cardsFor(next, false)).toEqual([]);
  });

  it("holds back cards past the cap for a later well", () => {
    const storage = memoryStorage();
    const ex = createExplainers(() => storage);
    const tour = fresh();
    tour.h2s.peakPpm = 99;
    tour.stuck.times = 1;
    tour.heat.bottomF = 999;
    tour.freeze.warned = true;
    expect(ex.cardsFor(tour, false)).toEqual(["h2s", "stuck", "heat"].slice(0, tuning.maxCards));
    const later = fresh("e-2");
    later.freeze.warned = true;
    expect(ex.cardsFor(later, false)).toEqual(["freeze"]);
  });

  it("marks nothing on a preview scene", () => {
    const storage = memoryStorage();
    const tour = fresh();
    tour.stuck.times = 1;
    expect(createExplainers(() => storage).cardsFor(tour, true)).toEqual(["stuck"]);
    expect(storage.getItem(EXPLAINED_KEY)).toBeNull();
  });

  it("reads junk in storage as nothing read", () => {
    const storage = memoryStorage();
    storage.setItem(EXPLAINED_KEY, "{oops");
    expect(loadExplained(storage).size).toBe(0);
    storage.setItem(EXPLAINED_KEY, '["kick","nope",3]');
    expect([...loadExplained(storage)]).toEqual(["kick"]);
    expect(loadExplained(null).size).toBe(0);
  });
});
