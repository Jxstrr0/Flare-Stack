// The Rig manager's fleet (docs/rules/GREYBANKS.md, section 9): owning up to
// three rigs, sending them wells off the board, the off-screen wells and the
// stacked rigs' cost, and moving between rigs.

import { lullDays } from '../../src/game/calendar';
import { stockPaint, withLook } from '../../src/game/rigLook';
import { describe, expect, it } from 'vitest';
import { buyRig, finishWell, jobBoard, newCareer, playerCanDrill, promotionProgress, type Career, type WellResult } from '../../src/game/career';
import { buyFleetRig, stackedShare, fleetSlots, hireFleetCrew, idleRigsFor, offScreenKit, offScreenWell, outfitFleetRig, sellFleetRig, sendOffer, sitIn, type FleetRig } from '../../src/game/fleet';
import { RIGS } from '../../src/sim/data';
import { Rng } from '../../src/sim/rng';
import { defaultChoices, makePlan, rigHourDollars } from '../../src/sim/plan';
import { generateWell, templateById } from '../../src/sim/templates';
import { crewAfterWell, crewHires, crewVoiceSet, hireCrew } from '../../src/game/career';
import { careerView } from '../../src/ui/careerview';
import crewTuning from '../../src/data/tuning/crew.json';
import upgrades from '../../src/data/upgrades.json';
import { formatter } from '../../src/ui/format';
import fleetTuning from '../../src/data/tuning/fleet.json';
import { newCompany } from '../../src/game/company';
import { crewVoicesFor, newTour, sendOfferFor, takeOffer, type Session } from '../../src/game/session';

/** A Rig manager with money, sitting in the jackup. */
function manager(over: Partial<Career> = {}): Career {
  return {
    ...newCareer('fleet'),
    money: 20_000_000,
    reputation: 80,
    rank: 'manager',
    rig: 'jackup',
    rigSpent: RIGS.jackup.price,
    upgrades: [
      { id: 'autodriller', secondHand: false },
      { id: 'gasDetector', secondHand: false },
    ],
    ...over,
  };
}

/** A handed-over played well of `hours`, at par, nothing happening. */
function played(career: Career, hours = 60): WellResult {
  return {
    wellId: `played-${career.log.length}`,
    settlement: {
      contract: 'daywork',
      outcome: 'handedOver',
      parHours: hours,
      hours,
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

describe('the well in hand', () => {
  it('is off the board while it is drilled, so a fleet rig can\u2019t drill the same hole for a second fee', () => {
    const c = buyFleetRig(manager({ rig: 'heavy', rigSpent: RIGS.heavy.price, day: 300 }), 'heavy') as Career;
    const offer = jobBoard(c).find((o) => !o.pad && playerCanDrill(c, o) && idleRigsFor(c, o).length > 0)!;
    const session = { ...newTour(), career: c };
    takeOffer(session, offer);
    const uid = c.fleet[0]!.uid;
    expect(sendOfferFor(session, offer, uid)).toBe('busy');
    expect(session.career!.fleet[0]!.job).toBeNull();
    const shown = careerView(session.career!, formatter('oilfield'), null, null, session.tour.wellId);
    expect(shown.offers.map((o) => o.offer)).toEqual(jobBoard(c).filter((o) => o.wellSeed !== offer.wellSeed));
    // Any other well can still go.
    const other = jobBoard(c).find((o) => o.wellSeed !== offer.wellSeed && idleRigsFor(c, o).length > 0)!;
    expect(sendOfferFor(session, other, uid)).toBeNull();
  });

  it('is the one the "Last well" line is about, whatever the fleet brought in', () => {
    const c = buyFleetRig(manager({ rig: 'heavy', rigSpent: RIGS.heavy.price, day: 300 }), 'heavy') as Career;
    const sent = sendOffer(c, jobBoard(c).find((o) => idleRigsFor(c, o).length > 0)!, c.fleet[0]!.uid) as Career;
    for (let i = 0; i < 20; i++) {
      const change = finishWell({ ...sent, seed: `mine-${i}` }, played(sent));
      expect(change.well).toMatchObject({ wellId: 'played-0', profit: 200_000 });
      expect(careerView(change.career, formatter('oilfield'), change).change).toMatch(/^Last well: \+\$200,000/);
    }
  });
});

describe('the fleet', () => {
  it('opens at Rig manager: two rigs, then three at 40 wells and reputation 85', () => {
    expect(fleetSlots(newCareer())).toBe(1);
    expect(fleetSlots({ ...manager(), rank: 'toolpush' })).toBe(1);
    const c = manager();
    expect(fleetSlots(c)).toBe(fleetTuning.slots);
    const veteran = {
      ...c,
      reputation: 85,
      log: Array.from({ length: 40 }, (_, i) => ({ wellId: `w${i}`, contract: 'daywork' as const, outcome: 'handedOver' as const, profit: 0, reputationChange: 0, recordables: 0, lostTime: 0, assisted: false, day: i })),
    };
    expect(fleetSlots(veteran)).toBe(fleetTuning.moreSlots);
    expect(fleetSlots({ ...veteran, reputation: 84 })).toBe(fleetTuning.slots);
  });

  it('makes Rig manager a rank you can reach from Toolpush', () => {
    const toolpush = { ...newCareer(), rank: 'toolpush' as const };
    expect(promotionProgress(toolpush)?.rank).toBe('manager');
    expect(promotionProgress(manager())).toBeNull();
  });

  it('gives every free rig at least one well it can drill (late-career update)', () => {
    // A semi drills only its own few Grey Banks wells, so a random board often
    // had none for it and it sat stacked at a fifth of $350k a day.
    let c = buyFleetRig(manager({ rig: 'heavy', rigSpent: RIGS.heavy.price, reputation: 95, money: 60_000_000 }), 'semi') as Career;
    for (let n = 0; n < 12; n++) {
      const board = jobBoard(c);
      expect(board.some((o) => idleRigsFor(c, o).some((r) => r.rig === 'semi'))).toBe(true);
      expect(board.some((o) => playerCanDrill(c, o))).toBe(true);
      c = finishWell(c, played(c)).career;
    }
    // Sending an offer never changes the others.
    const board = jobBoard(c);
    const semiWell = board.find((o) => idleRigsFor(c, o).length > 0)!;
    const sent = sendOffer(c, semiWell, c.fleet[0]!.uid) as Career;
    expect(jobBoard(sent)).toEqual(board.filter((o) => o !== semiWell));
  });

  it('buys a rig into the fleet outright, with its own kit and a new crew and number', () => {
    const c = manager();
    const out = buyFleetRig(c, 'heavy');
    if (typeof out === 'string') throw new Error(out);
    expect(out.money).toBe(c.money - RIGS.heavy.price);
    expect(out.fleet).toHaveLength(1);
    expect(out.fleet[0]).toMatchObject({ uid: 2, rig: 'heavy', job: null, crew: { stars: fleetTuning.newCrewStars, cleanWells: 0 } });
    expect(out.nextRigUid).toBe(3);
    expect(out.rig).toBe('jackup');
    // Full at two rigs, and never below Rig manager or without the money.
    expect(buyFleetRig(out, 'triple')).toBe('slots');
    expect(buyFleetRig({ ...c, rank: 'toolpush' }, 'heavy')).toBe('rank');
    expect(buyFleetRig({ ...c, money: 1000 }, 'heavy')).toBe('money');
  });

  it('shows one more offer a fleet rig, including wells only it can drill', () => {
    const one = manager();
    const two = buyFleetRig(one, 'heavy') as Career;
    const board = jobBoard(two);
    expect(board.length).toBe(jobBoard(one).length + 1);
    // The jackup drills only Grey Banks; the heavy rig drills land wells.
    const land = board.filter((o) => !playerCanDrill(two, o));
    expect(land.length).toBeGreaterThan(0);
    for (const o of land) expect(idleRigsFor(two, o).map((r) => r.uid)).toEqual([2]);
    const view = careerView(two, formatter('oilfield'));
    const card = view.offers.find((o) => !o.take)!;
    expect(card.takeNote).toBeTruthy();
    expect(card.send).toEqual([{ uid: 2, name: 'Sundog 12', label: 'Send Sundog 12' }]);
    expect(view.fleet?.rigs.map((r) => r.title)).toEqual(['Sundog 11: Jackup', 'Sundog 12: Heavy desert rig']);
  });

  it('calls each rig by the name the player gave it, and gives each a Name and paint button', () => {
    const two = buyFleetRig(manager(), 'heavy') as Career;
    const named = { ...two, looks: withLook(two.looks, 2, { name: 'Black Betty', paint: { ...stockPaint(), mast: 'fireRed' } }) };
    const view = careerView(named, formatter('oilfield'));
    expect(view.fleet?.rigs.map((r) => r.title)).toEqual(['Sundog 11: Jackup', 'Black Betty: Heavy desert rig']);
    expect(view.fleet?.rigs[1]!.paint).toMatchObject({ label: 'Name and paint', rigLabel: 'Heavy desert rig', look: { name: 'Black Betty', paint: { mast: 'fireRed' } } });
    const card = view.offers.find((o) => !o.take)!;
    expect(card.send[0]!.label).toBe('Send Black Betty');
    expect(view.rig).toMatchObject({ uid: 1, name: 'Sundog 11', title: 'Sundog 11 · Jackup' });
  });

  it('sends a well to a stacked rig: off the board, the rig busy, and only once', () => {
    const c = buyFleetRig(manager(), 'heavy') as Career;
    const offer = jobBoard(c).find((o) => !playerCanDrill(c, o))!;
    const sent = sendOffer(c, offer, 2);
    if (typeof sent === 'string') throw new Error(sent);
    expect(sent.fleet[0]!.job).toMatchObject({ templateId: offer.templateId, wellSeed: offer.wellSeed });
    expect(jobBoard(sent).some((o) => o.wellSeed === offer.wellSeed)).toBe(false);
    expect(sendOffer(sent, offer, 2)).toBe('rig');
    // A jackup well can't go to the heavy rig.
    const sea = jobBoard(c).find((o) => playerCanDrill(c, o))!;
    expect(sendOffer(c, sea, 2)).toBe('rig');
  });

  it('brings the off-screen well in when the played well ends, the same on a replay', () => {
    // A career whose fleet well comes in without a call-out (tests/game/callout.test.ts has those).
    const sent = Array.from({ length: 20 }, (_, i) => {
      const c = buyFleetRig(manager({ seed: `fleet-${i}` }), 'heavy') as Career;
      return sendOffer(c, jobBoard(c).find((o) => !playerCanDrill(c, o) && idleRigsFor(c, o).length > 0)!, 2) as Career;
    }).find((c) => finishWell(c, played(c)).career.callout === null)!;
    const a = finishWell(sent, played(sent));
    const b = finishWell(sent, played(sent));
    expect(a.career).toEqual(b.career);
    const off = a.career.log.find((w) => w.offScreen);
    expect(off).toMatchObject({ offScreen: { uid: 2, rig: 'heavy' }, contract: expect.any(String) });
    expect(a.career.fleet[0]!.job).toBeNull();
    expect(a.fleet).toHaveLength(1);
    expect(a.fleet[0]!.well).toEqual(off);
    // The played well's own money plus the off-screen well's.
    expect(a.career.money).toBe(sent.money + 200_000 + off!.profit);
    // The fleet report has its line.
    const view = careerView(a.career, formatter('oilfield'), a);
    expect(view.fleetReport).toHaveLength(1);
    expect(view.fleetReport[0]).toMatch(/^Sundog 12 (handed over|lost) /);
  });

  it('charges a stacked rig a share of its day rate for the played well\u2019s days', () => {
    const c = buyFleetRig(manager(), 'heavy') as Career;
    const out = finishWell(c, played(c, 48));
    const days = 48 / 24 + 1 + lullDays(c.seed, c.log.length); // the well, the rig move day and the lull
    const stacked = Math.round(fleetTuning.stackedShare * RIGS.heavy.dayRate * days);
    expect(out.fleet[0]).toMatchObject({ well: null, stackedDollars: stacked });
    expect(out.career.money).toBe(c.money + 200_000 - stacked);
  });

  it('moves the player to a stacked rig: rig kit and crew stay with each rig, kit that travels comes along', () => {
    const c = buyFleetRig({ ...manager(), crew: { stars: 4, cleanWells: 2 } }, 'heavy') as Career;
    const moved = sitIn(c, 2);
    if (typeof moved === 'string') throw new Error(moved);
    expect(moved).toMatchObject({ rig: 'heavy', rigUid: 2, rigSpent: RIGS.heavy.price, crew: { stars: fleetTuning.newCrewStars } });
    // The gas detector travels; the jackup's autodriller stays on the jackup.
    const ids = moved.upgrades.map((u) => u.id);
    expect(ids).toContain('gasDetector');
    expect(ids.filter((id) => id === 'gasDetector')).toHaveLength(1);
    // The heavy rig's own kit is what it came with.
    for (const id of RIGS.heavy.comesWith ?? []) expect(ids).toContain(id);
    expect(moved.fleet[0]).toMatchObject({ uid: 1, rig: 'jackup', crew: { stars: 4, cleanWells: 2 } });
    expect(moved.fleet[0]!.upgrades.map((u) => u.id)).toEqual(['autodriller']);
    expect(moved.day).toBe(c.day + 1);
  });

  it('refuses to move to, or sell, a rig that is drilling', () => {
    const c = buyFleetRig(manager(), 'heavy') as Career;
    const sent = sendOffer(c, jobBoard(c).find((o) => !playerCanDrill(c, o))!, 2) as Career;
    expect(sitIn(sent, 2)).toBe('busy');
    expect(sellFleetRig(sent, 2)).toBe('busy');
    expect(sitIn(c, 9)).toBe('none');
  });

  it('sells a stacked rig for its trade-in', () => {
    const c = buyFleetRig(manager(), 'heavy') as Career;
    const sold = sellFleetRig(c, 2) as Career;
    expect(sold.fleet).toHaveLength(0);
    expect(sold.money).toBe(c.money + Math.round(RIGS.heavy.price * 0.5));
  });

  it('gives a new rig bought by trade-in a new number', () => {
    const c = manager();
    expect(c.rigUid).toBe(1);
    const traded = buyRig(c, 'semi') as Career;
    expect(traded).toMatchObject({ rig: 'semi', rigUid: 2, nextRigUid: 3 });
  });
});

describe('cold stacking (late-career update)', () => {
  it('lays a rig up at coldStackedShare while no work it could drill is open', () => {
    const c = buyFleetRig(manager({ rig: 'heavy', rigSpent: RIGS.heavy.price, reputation: 95 }), 'arctic') as Career;
    // Through a year, the Arctic rig has ice-road work open some days and none on others.
    const shares = new Set(Array.from({ length: 365 }, (_, day) => stackedShare({ ...c, day }, 'arctic')));
    expect([...shares].sort()).toEqual([fleetTuning.coldStackedShare, fleetTuning.stackedShare]);
    const cold = Array.from({ length: 365 }, (_, day) => day).find((day) => stackedShare({ ...c, day }, 'arctic') === fleetTuning.coldStackedShare)!;
    const after = finishWell({ ...c, day: cold }, played({ ...c, day: cold }, 24));
    const stacked = after.fleet[0]!;
    expect(stacked.stackedDollars).toBe(Math.round(fleetTuning.coldStackedShare * RIGS.arctic.dayRate * (after.career.day - cold)));
  });
});

describe('off-screen wells', () => {
  const rig = (stars: number): FleetRig => ({ uid: 2, rig: 'heavy', rigSpent: 0, upgrades: [], crew: { stars, cleanWells: 0 }, job: null });
  const job = { templateId: 'ossara-02', wellSeed: 'os', contract: 'daywork' as const };
  const t = templateById('ossara-02')!;
  const well = { ...generateWell(t, 'os'), rig: 'heavy' as const };
  const par = makePlan(well, { ...defaultChoices(well), contract: 'daywork' }).parHours;

  function many(stars: number): { hours: number; profit: number; lost: number; kicks: number } {
    let hours = 0;
    let profit = 0;
    let lost = 0;
    let kicks = 0;
    const n = 400;
    for (let i = 0; i < n; i++) {
      const r = offScreenWell(rig(stars), job, Rng.fromSeed(`s${i}`), 0);
      hours += r.hours;
      profit += r.well.profit;
      kicks += r.kicks;
      if (r.well.outcome === 'lost') lost++;
    }
    return { hours: hours / n, profit: profit / n, lost, kicks: kicks / n };
  }

  it('take about 1.2 times par with a 3-star crew, longer with a weaker one', () => {
    const three = many(3);
    const one = many(1);
    expect(three.hours / par).toBeGreaterThan(1.15);
    expect(three.hours / par).toBeLessThan(1.3);
    expect(one.hours).toBeGreaterThan(three.hours);
    expect(one.kicks).toBeGreaterThan(three.kicks);
  }, 20_000); // 800 wells: over 5 s on a busy check runner

  it('make money on daywork, and blow out rarely', () => {
    const three = many(3);
    expect(three.profit).toBeGreaterThan(0);
    expect(three.lost).toBeLessThan(6);
  });
});

describe('fitting out a fleet rig (late-career update)', () => {
  it('buys kit for a stacked fleet rig from money on hand, on that rig only', () => {
    const c = buyFleetRig(manager(), 'heavy') as Career;
    const out = outfitFleetRig(c, 2, 'ironRoughneck', false);
    if (typeof out === 'string') throw new Error(out);
    expect(out.money).toBe(c.money - upgrades.items.ironRoughneck.price);
    expect(out.fleet[0]!.upgrades.map((u) => u.id)).toContain('ironRoughneck');
    expect(out.fleet[0]!.rigSpent).toBe(c.fleet[0]!.rigSpent + upgrades.items.ironRoughneck.price);
    // The player's own rig is untouched.
    expect(out.upgrades).toEqual(c.upgrades);
    expect(out.rig).toBe('jackup');
    expect(outfitFleetRig(out, 2, 'ironRoughneck', false)).toBe('owned');
    expect(outfitFleetRig({ ...c, money: 0 }, 2, 'shakers', false)).toBe('money');
    expect(outfitFleetRig(c, 9, 'shakers', false)).toBe('none');
  });

  it('never fits out or rehires a rig that is drilling', () => {
    const c = buyFleetRig(manager(), 'heavy') as Career;
    const sent = sendOffer(c, jobBoard(c).find((o) => !playerCanDrill(c, o))!, 2) as Career;
    expect(outfitFleetRig(sent, 2, 'shakers', false)).toBe('busy');
    expect(hireFleetCrew(sent, 2, { stars: 5, wageDollarsPerDay: 3000 })).toBe('busy');
  });

  it('hires a crew for a fleet rig from its own draw, with no day passing for the player', () => {
    const c = buyFleetRig(manager(), 'heavy') as Career;
    const hires = crewHires(c, 2);
    expect(hires).toHaveLength(crewTuning.hires);
    expect(hires).toEqual(crewHires(c, 2));
    expect(hires).not.toEqual(crewHires(c));
    const hired = hireFleetCrew(c, 2, hires[0]!) as Career;
    expect(hired.fleet[0]!.crew).toEqual({ stars: hires[0]!.stars, cleanWells: 0, voices: 2 });
    expect(hired.day).toBe(c.day);
    expect(hired.crew).toEqual(c.crew);
    expect(hireFleetCrew(c, 9, hires[0]!)).toBe('none');
  });

  it('keeps kit when the player moves to a fleet rig that has its own copy of kit that travels', () => {
    const c = outfitFleetRig(buyFleetRig(manager(), 'heavy') as Career, 2, 'gasDetector', false) as Career;
    const moved = sitIn(c, 2) as Career;
    expect(moved.upgrades.filter((u) => u.id === 'gasDetector')).toHaveLength(1);
    // The player's own gas detector stays on the jackup they left.
    expect(moved.fleet[0]!.upgrades.map((u) => u.id).sort()).toEqual(['autodriller', 'gasDetector']);
  });

  it('lets the shop and the Crew card fit out a stacked fleet rig picked on the screen', () => {
    const c = buyFleetRig(manager(), 'heavy') as Career;
    const f = formatter('oilfield');
    const mine = careerView(c, f);
    expect(mine.fitting?.rigs.map((r) => r.selected)).toEqual([true, false]);
    const theirs = careerView(c, f, null, 2);
    expect(theirs.fitting?.rigs.map((r) => r.selected)).toEqual([false, true]);
    // The heavy rig's built-in kit shows as owned there; the jackup's gas detector doesn't.
    expect(theirs.shop.items.find((i) => i.id === 'gasDetector')?.owned).toBeNull();
    expect(mine.shop.items.find((i) => i.id === 'gasDetector')?.owned).not.toBeNull();
    expect(theirs.crew?.line).toMatch(/^Sundog 12\u2019s crew/);
    expect(theirs.fleet?.rigs[1]?.kit).toMatch(/^(Kit:|No kit)/);
    // A busy rig can't be picked: the screen falls back to the player's own.
    const sent = sendOffer(c, jobBoard(c).find((o) => !playerCanDrill(c, o))!, 2) as Career;
    expect(careerView(sent, f, null, 2).fitting).toBeNull();
  });
});

describe('fleet crews learn (late-career update)', () => {
  it('earn a star after clean wells together and lose one at a lost-time incident, as the player\u2019s crew does', () => {
    const need = crewTuning.starAfterWells;
    expect(crewAfterWell({ stars: 3, cleanWells: need - 1 }, { handedOver: true, recordables: 0, lostTime: 0 }, newCompany())).toEqual({ crew: { stars: 4, cleanWells: 0 }, star: 1 });
    expect(crewAfterWell({ stars: 3, cleanWells: 2 }, { handedOver: true, recordables: 1, lostTime: 0 }, newCompany())).toEqual({ crew: { stars: 3, cleanWells: 0 }, star: 0 });
    expect(crewAfterWell({ stars: 3, cleanWells: 2 }, { handedOver: true, recordables: 0, lostTime: 1 }, newCompany())).toEqual({ crew: { stars: 2, cleanWells: 0 }, star: -1 });
    expect(crewAfterWell({ stars: 5, cleanWells: need }, { handedOver: true, recordables: 0, lostTime: 0 }, newCompany()).star).toBe(0);
  });

  it('count each off-screen well toward the fleet crew\u2019s next star', () => {
    const sent = Array.from({ length: 30 }, (_, i) => {
      const c = buyFleetRig(manager({ seed: `learn-${i}` }), 'heavy') as Career;
      return sendOffer(c, jobBoard(c).find((o) => !playerCanDrill(c, o) && idleRigsFor(c, o).length > 0)!, 2) as Career;
    }).find((c) => {
      const out = finishWell(c, played(c));
      const w = out.career.log.find((x) => x.offScreen);
      return out.career.callout === null && w?.outcome === 'handedOver' && w.recordables === 0 && w.lostTime === 0;
    })!;
    const out = finishWell(sent, played(sent));
    expect(out.career.fleet[0]!.crew).toEqual({ stars: 3, cleanWells: 1, voices: 1 });
  });
});

describe('fleet kit off screen (late-career update)', () => {
  const job = { templateId: 'ossara-02', wellSeed: 'os', contract: 'daywork' as const };
  const bare: FleetRig = { uid: 2, rig: 'heavy', rigSpent: 0, upgrades: [], crew: { stars: 3, cleanWells: 0 }, job: null };
  const kitted: FleetRig = {
    ...bare,
    upgrades: (['ironRoughneck', 'pipeHandler', 'autodriller', 'pvt', 'gasDetector', 'heatedFloor'] as const).map((id) => ({ id, secondHand: false })),
  };

  it('shortens the well, makes incidents rarer and catches kicks sooner', () => {
    const k = offScreenKit(kitted.upgrades);
    expect(k.hours).toBeLessThan(0.9);
    expect(k.incidents).toBeLessThan(0.5);
    expect(k.writeUps).toBeCloseTo(0.48);
    // The same draws, so the kitted rig is never slower.
    for (let i = 0; i < 50; i++) {
      const a = offScreenWell(bare, job, Rng.fromSeed(`k${i}`), 0);
      const b = offScreenWell(kitted, job, Rng.fromSeed(`k${i}`), 0);
      expect(b.hours).toBeLessThanOrEqual(a.hours);
    }
  });

  it('gets no safety help from second-hand kit', () => {
    expect(offScreenKit([{ id: 'ironRoughneck', secondHand: true }]).incidents).toBeCloseTo(1);
    expect(offScreenKit([{ id: 'ironRoughneck', secondHand: true }]).hours).toBeLessThan(1);
  });
});

describe('top-tier kit off screen (late-career update)', () => {
  it('managed pressure drilling halves write-ups and blowouts, and its upkeep is paid on the hours', () => {
    const k = offScreenKit([{ id: 'mpd', secondHand: false }]);
    expect(k.writeUps).toBeCloseTo(0.5);
    expect(k.blowouts).toBeCloseTo(0.5);
    const job = { templateId: 'ossara-02', wellSeed: 'os', contract: 'turnkey' as const };
    const bare: FleetRig = { uid: 2, rig: 'heavy', rigSpent: 0, upgrades: [], crew: { stars: 3, cleanWells: 0 }, job: null };
    const mpd: FleetRig = { ...bare, upgrades: [{ id: 'mpd', secondHand: false }] };
    // Same draws, on turnkey (a fixed fee): the MPD rig is a little quicker
    // but pays its upkeep on every hour.
    const a = offScreenWell(bare, job, Rng.fromSeed('up'), 0);
    const b = offScreenWell(mpd, job, Rng.fromSeed('up'), 0);
    expect(a.well.outcome).toBe('handedOver');
    expect(b.hours).toBeLessThan(a.hours);
    const hour = rigHourDollars(RIGS.heavy);
    expect(b.well.profit).toBeCloseTo(a.well.profit + (a.hours - b.hours) * hour - (b.hours * 12_000) / 24, -1);
  });
});

describe('each crew has its own voices (docs/VOICES.md, crews)', () => {
  it("gives fleet crews and hired crews crew B's or C's voices, and keeps every crew's voices through a swap", () => {
    const c = buyFleetRig(manager(), 'heavy') as Career;
    expect(crewVoiceSet(c.crew)).toBe(0); // Sundog's own crew keeps the first voices
    expect(c.fleet[0]!.crew.voices).toBe(1); // rig 2: crew B
    // A hire never sounds like the crew it replaces.
    const hired = hireFleetCrew(c, 2, { stars: 4, wageDollarsPerDay: 1500 }) as Career;
    expect(hired.fleet[0]!.crew.voices).toBe(2);
    expect(hireCrew(c, { stars: 4, wageDollarsPerDay: 1500 }).crew.voices).toBe(1);
    expect(hireCrew(hireCrew(c, { stars: 4, wageDollarsPerDay: 1500 }), { stars: 4, wageDollarsPerDay: 1500 }).crew.voices).toBe(2);
    // Sitting in swaps crews, voices and all.
    const moved = sitIn(c, 2) as Career;
    expect(moved.crew.voices).toBe(1);
    expect(moved.fleet[0]!.crew.voices).toBe(0);
    // A star won or lost keeps the voices.
    expect(crewAfterWell({ stars: 3, cleanWells: 9, voices: 2 }, { handedOver: true, recordables: 0, lostTime: 0 }, newCompany()).crew.voices).toBe(2);
    expect(crewAfterWell({ stars: 3, cleanWells: 0, voices: 2 }, { handedOver: true, recordables: 0, lostTime: 1 }, newCompany()).crew.voices).toBe(2);
  });

  it("fills in an older save's crews: the player's crew first voices, a fleet crew B or C by rig number, kept once it sits in", () => {
    const old: Career = { ...manager(), fleet: [] };
    const c = buyFleetRig(old, 'heavy') as Career;
    const before: Career = { ...c, crew: { stars: 3, cleanWells: 0 }, fleet: c.fleet.map((r) => ({ ...r, crew: { stars: 3, cleanWells: 0 } })) };
    expect(crewVoiceSet(before.crew)).toBe(0);
    expect(crewVoiceSet(before.fleet[0]!.crew, 2)).toBe(1);
    expect(crewVoiceSet(before.fleet[0]!.crew, 3)).toBe(2);
    const moved = sitIn(before, 2) as Career;
    expect(moved.crew.voices).toBe(1);
    expect(moved.fleet[0]!.crew.voices).toBe(0);
  });

  it("speaks with the fleet crew's voices on a call-out, the player's own otherwise, and the first voices in free play", () => {
    const c = buyFleetRig(manager(), 'heavy') as Career;
    const at = (career: Career | null, chair: { uid: number } | null) => crewVoicesFor({ career, tour: { chair } } as unknown as Session);
    expect(at(c, null)).toEqual({ toolpush: 0, mudLogger: 0, derrickhand: 0, floorhand: 0 });
    expect(at(c, { uid: 2 })).toEqual({ toolpush: 1, mudLogger: 1, derrickhand: 1, floorhand: 1 });
    expect(at(null, null)).toEqual({});
  });
});

