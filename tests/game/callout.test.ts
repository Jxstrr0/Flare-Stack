// Fleet call-outs (docs/rules/GREYBANKS.md, section 9): a fleet rig's kick
// calls the Rig manager out. They take the chair on that well for the kill
// and hand it back, or leave it to the rig's crew.

import { afterEach, describe, expect, it } from 'vitest';
import { finishWell, jobBoard, newCareer, playerCanDrill, taperedGain, type Career, type WellResult } from '../../src/game/career';
import { buyFleetRig, chairWell, finishCallout, idleRigsFor, leaveCallout, resolveFleet, sendOffer } from '../../src/game/fleet';
import { cushioned, SPONSORS } from '../../src/game/company';
import { settle } from '../../src/game/economy';
import { buildReport } from '../../src/game/report';
import { newTour, startOver, takeChairFor } from '../../src/game/session';
import { forgetSavedWells, RIGS, useSavedWell, type WellSpec } from '../../src/sim/data';
import { act, createTour, step, takeChair, type Inputs, type TourState } from '../../src/sim/tour';
import { careerView } from '../../src/ui/careerview';
import { formatter } from '../../src/ui/format';
import fleetTuning from '../../src/data/tuning/fleet.json';

afterEach(() => forgetSavedWells());

/** A Rig manager in the jackup with the heavy desert rig drilling an Ossara well off screen. */
function withJob(seed: string): Career {
  const c = buyFleetRig(
    {
      ...newCareer(seed),
      money: 20_000_000,
      reputation: 80,
      rank: 'manager',
      rig: 'jackup',
      rigSpent: RIGS.jackup.price,
      upgrades: [{ id: 'autodriller', secondHand: false }],
    },
    'heavy',
  ) as Career;
  // An Ossara or Fireweed well the heavy rig can drill and the jackup can't
  // (from the first board through the year that has one).
  const offer = [300, 200, 100, 0]
    .flatMap((day) => jobBoard({ ...c, day }))
    .find((o) => !playerCanDrill(c, o) && idleRigsFor(c, o).length > 0)!;
  return sendOffer(c, offer, 2) as Career;
}

/** A handed-over played well, nothing happening. */
function played(career: Career): WellResult {
  return {
    wellId: `played-${career.log.length}`,
    settlement: {
      contract: 'daywork',
      outcome: 'handedOver',
      parHours: 60,
      hours: 60,
      fee: 1_000_000,
      bonus: 0, early: 0,
      standby: 0,
      costs: { rig: 800_000, repairs: 0, bits: 0, mud: 0, casing: 0, other: 0, steering: 0 },
      consumablesPaidBy: 'operator',
      profit: 200_000,
      reputation: { change: 4, reasons: [] },
    },
    kicksKilledCleanly: 0,
    nearMisses: 0,
    recordables: 0,
    lostTime: 0,
    assisted: false,
  };
}

/** The first career (by seed) whose fleet well calls the player out when the played well ends. */
function calledOut(): Career {
  for (let i = 0; i < 100; i++) {
    const c = withJob(`callout-${i}`);
    const next = finishWell(c, played(c)).career;
    if (next.callout) return next;
  }
  throw new Error('no call-out in 100 careers');
}

/** The call-out's tour, as the session starts it. */
function chairTour(career: Career, over: Partial<WellSpec> = {}): TourState {
  const c = career.callout!;
  const rig = career.fleet.find((r) => r.uid === c.uid)!;
  const well = { ...chairWell(career)!, ...over };
  useSavedWell(well);
  const tour = createTour(well.id, c.seed, undefined, rig.upgrades, rig.crew.stars);
  takeChair(tour, rig.uid, c.depthFt);
  return tour;
}

describe('call-outs', () => {
  it('come from about calloutShare of the fleet\u2019s kicks, one at a time, and the rig keeps its well', () => {
    let calls = 0;
    const n = 100;
    for (let i = 0; i < n; i++) {
      const c = withJob(`share-${i}`);
      const out = resolveFleet(c, 3, 0);
      if (out.callout) {
        calls++;
        expect(out.callout.uid).toBe(2);
        expect(out.fleet[0]!.job).not.toBeNull();
        expect(out.results[0]).toMatchObject({ callout: true, well: null });
      }
    }
    // A 3-star crew rolls a kick about 30% of the time, and half of those call out.
    expect(calls / n).toBeGreaterThan(0.05);
    expect(calls / n).toBeLessThan(0.3);
    expect(fleetTuning.calloutShare).toBe(0.5);
  });

  it('wait while a call-out is open: that rig\u2019s well doesn\u2019t come in with the next one', () => {
    const c = calledOut();
    const again = resolveFleet(c, 3, 0);
    expect(again.callout).toEqual(c.callout);
    expect(again.results).toEqual([]);
    expect(again.fleet[0]!.job).toEqual(c.fleet[0]!.job);
  });

  it('show a card on the career screen and a line on the fleet report', () => {
    const c = withJob('card');
    const next = calledOut();
    const view = careerView(next, formatter('oilfield'));
    expect(view.callout).toMatchObject({ title: 'Call-out: Sundog 12', take: 'Take the chair', leave: 'Leave it to the crew' });
    expect(view.callout!.line).toMatch(/^Sundog 12 \(heavy desert rig\) is drilling .* into a sand at [\d,]+ ft/);
    expect(careerView(c, formatter('oilfield')).callout).toBeNull();
  });

  it('left to the crew: the well is rolled with its kick, paid in and the rig freed', () => {
    const c = calledOut();
    const out = leaveCallout(c)!;
    expect(out.career.callout).toBeNull();
    expect(out.career.fleet[0]!.job).toBeNull();
    expect(out.result.kicks).toBe(1);
    const well = out.career.log[out.career.log.length - 1]!;
    expect(well).toMatchObject({ offScreen: { uid: 2, rig: 'heavy' } });
    expect(well.chair).toBeUndefined();
    expect(out.career.money).toBe(c.money + well.profit);
    // The same every time (a reload leaves it the same way).
    expect(leaveCallout(c)).toEqual(out);
  });

  it('cut the well down to the kill: just above the sand, light mud, casing set, a short TD', () => {
    const c = calledOut();
    const well = chairWell(c)!;
    const sand = well.layers.find((l) => l.topFt === c.callout!.depthFt)!;
    expect(sand.fluid).toBeTruthy();
    expect(sand.cPerm).toBeGreaterThan(0);
    expect(well.startDepthFt).toBe(c.callout!.depthFt - fleetTuning.chairAboveFt);
    expect(well.startMudPpg).toBeCloseTo(sand.porePpg - fleetTuning.chairMudUnderPpg, 1);
    expect(well.tdFt).toBe(Math.min(well.tdFt, c.callout!.depthFt + fleetTuning.chairPastFt));
    expect(well.casingPoints).toEqual([]);
    expect(well.shoeFt).toBeLessThanOrEqual(well.startDepthFt - 100);
    expect(well.truthIsForecast).toBe(true);
    expect(well.rig).toBe('heavy');
    expect(well.contracts).toEqual([c.callout!.job.contract]);
  });

  it('in the chair: the toolpush calls it, the sand kicks, and opening up dead hands the well back', () => {
    const c = calledOut();
    const tour = chairTour(c);
    expect(tour.chair).toEqual({ uid: 2 });
    expect(tour.radio.quietUntil['radio.chairStart']).toBeDefined();
    const drill: Inputs = { wobKlb: 30, rpm: 120, gpm: 600, mudTargetPpg: tour.mud.ppg, chokeOpen: 0 };
    for (let s = 0; s < 2 * 3600 && tour.pit.influxBbl < 5; s++) step(tour, drill, 1);
    expect(tour.pit.influxBbl).toBeGreaterThanOrEqual(5);
    expect(act(tour, 'shutIn')).toBe(true);
    // Killed (the kill itself is the kill tests' business): dead gauges, the kick out, the mud holding the sand.
    tour.live.poreMarginPpg = 0.1;
    tour.live.sidppPsi = 0;
    tour.live.casingPsi = 0;
    tour.live.kickInHoleBbl = 0;
    expect(act(tour, 'openUp')).toBe(true);
    expect(tour.mode).toBe('done');
    expect(tour.radio.quietUntil['radio.chairBack']).toBeDefined();
    const s = settle(tour);
    expect(s.outcome).toBe('handedBack');
    expect(s.bonus).toBe(0);
    expect(['handedBack', 'writeUp']).toContain(buildReport(tour, s).verdict);
  });

  it('weighted up first, no kick comes: drilled to the short TD, the well goes back with no turnkey price', () => {
    const c = calledOut();
    const sand = chairWell(c)!.layers.find((l) => l.topFt === c.callout!.depthFt)!;
    const heavy = Math.round((sand.porePpg + 0.6) * 10) / 10;
    const tour = chairTour(c, { startMudPpg: heavy });
    tour.plan = { ...tour.plan, contract: 'turnkey' };
    const drill: Inputs = { wobKlb: 30, rpm: 120, gpm: 600, mudTargetPpg: heavy, chokeOpen: 0 };
    for (let s = 0; s < 12 * 3600 && tour.mode !== 'td'; s++) step(tour, drill, 1);
    expect(tour.mode).toBe('td');
    expect(tour.kicks).toHaveLength(0);
    expect(act(tour, 'runCasing')).toBe(true);
    expect(tour.mode).toBe('done');
    const s = settle(tour);
    expect(s.outcome).toBe('handedBack');
    expect(s.fee).toBe(0);
    expect(s.profit).toBeLessThan(0);
  });

  it('handed back: the kill and the rest of the well go in as one fleet well, with the chair marked', () => {
    const c = calledOut();
    const out = finishCallout(c, { wellId: 'x~y~chair', profit: -50_000, reputationChange: 2, lost: false, writeUp: false, recordables: 0, lostTime: 0, hours: 3 })!;
    expect(out.career.callout).toBeNull();
    expect(out.career.fleet[0]!.job).toBeNull();
    const well = out.career.log[out.career.log.length - 1]!;
    expect(well).toMatchObject({ wellId: 'x~y~chair', chair: true, outcome: 'handedOver', offScreen: { uid: 2, rig: 'heavy' } });
    expect(out.career.money).toBe(c.money + well.profit);
    expect(out.result).toMatchObject({ kicks: 1, writeUps: 0 });
    // Its fleet report line says who killed the kick.
    const view = careerView(out.career, formatter('oilfield'), { career: out.career, interest: 0, reputationChange: 0, promotedTo: null, padBonus: 0, walking: false, crewStar: 0, fleet: [out.result], legend: null });
    expect(view.fleetReport[0]).toMatch(/You took the chair and killed its kick cleanly\.$/);
    // A blowout in the chair loses the well.
    const lost = finishCallout(c, { wellId: 'x~y~chair', profit: -900_000, reputationChange: -20, lost: true, writeUp: true, recordables: 0, lostTime: 0, hours: 2 })!;
    expect(lost.career.log[lost.career.log.length - 1]).toMatchObject({ outcome: 'lost', profit: -900_000 });
  });

  it('changes reputation as any other well does: softened by the sponsorships, slower near the top', () => {
    const called = calledOut();
    const c: Career = { ...called, reputation: 90, company: { ...called.company, sponsors: [...SPONSORS] } };
    const chair = { wellId: 'x~y~chair', profit: 0, writeUp: false, recordables: 0, lostTime: 0, hours: 3 };
    const lost = finishCallout(c, { ...chair, reputationChange: -30, lost: true })!;
    expect(lost.career.reputation).toBe(90 + cushioned(c.company, -30));
    expect(lost.career.reputation).toBeGreaterThan(60);
    // The log and the fleet report give the change that was made.
    expect(lost.result.well!.reputationChange).toBe(lost.career.reputation - 90);
    expect(lost.career.log[lost.career.log.length - 1]).toEqual(lost.result.well);
    const killed = finishCallout(c, { ...chair, reputationChange: 20, lost: false })!;
    expect(killed.career.reputation - 90).toBeLessThanOrEqual(taperedGain(90, 25));
  });

  it('can be started over from when the call came in, with the career left alone', () => {
    const session = { ...newTour(), career: calledOut() };
    expect(takeChairFor(session)).toBe(true);
    const [tour, career] = [JSON.stringify(session.tour), JSON.stringify(session.career)];
    session.tour.seconds = 5000;
    session.tour.money.rig = 1e6;
    startOver(session);
    expect(JSON.stringify(session.tour)).toBe(tour);
    expect(JSON.stringify(session.career)).toBe(career);
  });
});
