// Save codes and save versions: a tour goes into a FLR1: code and comes back
// exactly, pasted text is forgiven its chat-app damage, anything else is
// refused with a message the player can read, and every kept save version
// still loads (tests/fixtures/saves).
//
// Fixtures are frozen history: never regenerate an old one. A change to the
// shape of TourState bumps TOUR_STATE_VERSION, adds a migration and adds a
// fixture for the new version (src/game/save/migrations.ts).
//
//   v5.local.json  0.2.0.0's localStorage record ({ tour, faders, guide }),
//                  made by that build: the guided tour, mid-kill
//   v5.code.txt    the same tour as a DOG1: code, made by the first build
//                  with save codes
//   v6.json        0.5.0.0's save (the tour carries its plan): the practice
//                  well on a footage contract, tricone, casing at 2,800 ft
//   v7.json        the first save with the depth log: the practice well on
//                  turnkey, three hours in, a log point every 15 minutes
//   v8.json        the first career save: a new career with second-hand pit
//                  sensors, its first job-board well (esker-02) on daywork
//                  with Early calls on, two hours in, mid-connection
//   v9.json        the first save with the crew and the cold: a career well
//                  on esker-08 in December, an hour in, then twenty minutes
//                  with the pumps off (ice in the lines) and a near miss
//   v10.json       the first save with the string under the brake: the
//                  practice well 25 minutes in, drilled on the brake handle,
//                  on bottom with 15 klb on the bit
//   v11.json       the first save with sour gas: the practice well with its
//                  deep dolomite made sour (2 ppm a gas unit), 30 minutes
//                  in, the crew on air and scavenger in the mud
//   v12.json       the first save with a well path: the practice lateral
//                  (tests/sim/helpers/lateral.ts) five minutes rotating,
//                  then sliding round the curve to 24 degrees, mid-slide
//   v13.json       the first save with pads and crew stars: a Senior
//                  driller on the triple, on well 2 of a 3-well pad of
//                  fireweed-01 (well 1 handed over), 20 minutes drilled
//   v14.json       the first save with salt, heat and the mud system: the
//                  salt test well (tests/sim/helpers/salt.ts) on oil-based
//                  mud and turnkey, 250 ft into the salt, then 40 minutes
//                  circulating with the rotary stopped (the salt closing in)
//   v15.json       the first save offshore: a Toolpush on the jackup, a
//                  greybanks-01 well at its casing point at 8,530 ft in
//                  140 ft of water, waiting on weather with 11 ft seas
//   v16.json       the first save with stuck pipe: the practice well 20
//                  minutes in, stuck (differential) at 550 ft, two jar
//                  hits missed and the third half done
//   v17.json       the first save with the semi's riser: a Rig manager on
//                  the semi, a greybanks-09 well in 2,880 ft of water, ten
//                  minutes drilled, shut in at the seabed with 6 bbl of gas
//                  past the stack, rising in the riser at 2,280 ft
//   v18.json       the first save on the Arctic winter rig: a Rig manager
//                  on a frostbank-06 well started at 23:00 on 9 April, ten
//                  minutes drilled, the road-softening call made, fifty
//                  minutes before this winter's deadline
//   v19.json       the first save with a fleet: a Rig manager sitting in
//                  the jackup (rig 2, a 4-star crew) on a greybanks-01 well
//                  ten minutes drilled, while rig 1, the heavy desert rig
//                  with a 2-star crew, drills ossara-02 off screen
//   v20.json       the first save with rig names and paint: v19's fleet,
//                  the jackup (rig 2) named Northern Lass in orange and
//                  charcoal, rig 1 unnamed in Longlight purple and wheat
//   v21.json       the first save with the legend wells: a Rig manager on
//                  the triple (rig 1, Sundog Nine), Old Nine handed over on
//                  day 388.5, Thunderhead Deep ten minutes in on turnkey,
//                  Noor at trust 62, a breakup waited out in year 1,
//                  Gord's and Mitch's traits working on the tour
//   v22.json       the first save with a practice run: v21's Thunderhead
//                  Deep lost (open flow) and paid in, then tried again as a
//                  practice run, back on the same rock, a connection in
//   v23.json       the first save with the company: v22 with the training
//                  yard built and two sponsorships (minor hockey, the bursary)
//   v24.json       the first save with the player's own mud weights: the
//                  practice well spudded on 9.8 ppg (starting mud) and
//                  10.6 ppg below the casing, five minutes in
//   v25.json       the first save with the crew's pace and records heal:
//                  v23's Thunderhead Deep practice run on Push pace, the
//                  career two clean wells into a streak with 12 reputation
//                  to win back
//   v26.json       the first save with hot-gelled mud: a free-play
//                  super-deep Ossara well (ossara-11), drilled 20 minutes
//                  then 40 minutes with the pumps off
//   v27.json       the first save with a kick nobody shut in: the practice
//                  well with the pay sand flowing at TD, KICK red
//   v28.json       the first save with a job to finish after a shut-in: the
//                  practice well shut in half an hour into a bit trip
//   v29.json       the first save with a bit for each section: a free-play
//                  Coldspring well planned with a tricone below the casing
//   v30.json       the first save with the downhole tools: the hand-made
//                  lateral on a hybrid bit and a rotary steerable, halfway
//                  round the curve, with a return flow sensor on the rig
//   v32.json       the first save with a drillship: a free-play ultra-deep
//                  well with half the engines tripped, the ship drifting off

import { readFileSync } from 'node:fs';
import { newCompany } from '../../src/game/company';
import { deflateSync, strToU8 } from 'fflate';
import { afterEach, describe, expect, it } from 'vitest';
import { checksum, decodeSaveCode, encodeSaveCode, SAVE_CODE_PREFIX, SaveCodeError, toBase64Url } from '../../src/game/save/code';
import { CURRENT_VERSION, FIRST_KEPT_VERSION, fromLocalRecord, migrate, SaveFormatError } from '../../src/game/save/migrations';
import { newTour, payCareerWell, sessionFromSave, toSave, type Settings } from '../../src/game/session';
import { firstHands } from '../../src/game/hands';
import { forgetSavedWells } from '../../src/sim/data';
import { act, getWell, step, type Inputs } from '../../src/sim/tour';

afterEach(() => forgetSavedWells());

const fixture = (name: string): string => readFileSync(new URL(`../fixtures/saves/${name}`, import.meta.url), 'utf8');
const settings = (): Settings => newTour().settings;
const GOOD: Inputs = { wobKlb: 35, rpm: 170, gpm: 850, mudTargetPpg: 9.5, chokeOpen: 0 };

/** A code holding any JSON at all, made the way the game makes them. */
function codeOf(value: unknown): string {
  const payload = toBase64Url(deflateSync(strToU8(JSON.stringify(value))));
  return `${SAVE_CODE_PREFIX}${payload}.${checksum(SAVE_CODE_PREFIX + payload)}`;
}

function errorOf(code: string): string {
  try {
    decodeSaveCode(code);
  } catch (err) {
    expect(err).toBeInstanceOf(SaveCodeError);
    return (err as Error).message;
  }
  throw new Error('decoded');
}

describe('the save code', () => {
  it('carries a tour exactly, starting FLR1:', () => {
    const session = newTour();
    for (let i = 0; i < 1200; i++) step(session.tour, GOOD, 1);
    const code = encodeSaveCode(toSave(session));
    expect(code.startsWith('FLR1:')).toBe(true);
    expect(code.length).toBeLessThan(20_000);
    expect(decodeSaveCode(code)).toEqual(JSON.parse(JSON.stringify(toSave(session))));
  });

  it('plays on exactly as if it had never been saved', () => {
    const a = newTour();
    for (let i = 0; i < 900; i++) step(a.tour, GOOD, 1);
    const b = sessionFromSave(decodeSaveCode(encodeSaveCode(toSave(a))), a.settings);
    for (let i = 0; i < 900; i++) {
      step(a.tour, GOOD, 1);
      step(b.tour, GOOD, 1);
    }
    expect(b.tour).toEqual(a.tour);
  });

  it('forgives what chat and notes apps do to it', () => {
    const code = encodeSaveCode(toSave(newTour()));
    const mangled = `Here's my tour: “${code.slice(0, 40)}\n  ${code.slice(40, 90).replace(/-/g, '\u2013')} ${code.slice(90)}”.`;
    expect(() => decodeSaveCode(mangled)).not.toThrow();
    expect(() => decodeSaveCode(code.replace('FLR1:', 'flr1:'))).not.toThrow();
  });

  it('still loads a code made while the game was called Doghouse (DOG1:)', () => {
    const save = toSave(newTour());
    const payload = toBase64Url(deflateSync(strToU8(JSON.stringify(save))));
    const old = `DOG1:${payload}.${checksum('DOG1:' + payload)}`;
    expect(decodeSaveCode(`my old tour: ${old}`)).toEqual(JSON.parse(JSON.stringify(save)));
    // The checksum covers the prefix: an old code relabelled FLR1: is damaged, not quietly loaded.
    expect(errorOf('FLR1:' + old.slice(5))).toContain('damaged');
  });

  it('refuses anything else with a message the player can read', () => {
    const code = encodeSaveCode(toSave(newTour()));
    expect(errorOf('')).toBe('Paste a save code first.');
    expect(errorOf('hello')).toContain('starts with FLR1:');
    expect(errorOf('LMB1.abc.defghij')).toContain('starts with FLR1:');
    expect(errorOf(code.slice(0, code.indexOf('.')))).toContain('cut off');
    expect(errorOf(code.slice(0, -3))).toContain('cut off');
    const flipped = code.slice(0, 50) + (code[50] === 'A' ? 'B' : 'A') + code.slice(51);
    expect(errorOf(flipped)).toContain('damaged');
    expect(errorOf('x'.repeat(300_000))).toContain('far too long');
    expect(errorOf(codeOf({ ...toSave(newTour()), version: CURRENT_VERSION + 1 }))).toContain('newer version');
    expect(errorOf(codeOf({ version: CURRENT_VERSION, tour: {} }))).toContain('can load');
    expect(errorOf(codeOf({ version: 1 }))).toContain('can load');
  });
});

describe('save versions', () => {
  it('start at the 0.2.0.0 release and reach the current one', () => {
    expect(FIRST_KEPT_VERSION).toBe(5);
    expect(CURRENT_VERSION).toBeGreaterThanOrEqual(FIRST_KEPT_VERSION);
    expect(() => migrate({ version: 4 })).toThrow(SaveFormatError);
  });

  it("load 0.2.0.0's saved tour (v5.local.json) and play on", () => {
    const save = migrate(fromLocalRecord(JSON.parse(fixture('v5.local.json'))));
    const session = sessionFromSave(save, settings());
    expect(session.tour.wellId).toBe('first');
    expect(session.tour.kill?.phase).toBe('circulating');
    expect(session.guide?.seen).toHaveLength(4);
    const strokes = session.tour.kill?.strokes ?? 0;
    for (let i = 0; i < 300; i++) step(session.tour, { ...GOOD, wobKlb: 0, rpm: 0, gpm: 130, mudTargetPpg: 10, chokeOpen: 0.45 }, 1);
    expect(session.tour.kill?.strokes ?? 0).toBeGreaterThan(strokes);
  });

  it('decode the first save code (v5.code.txt) to the same tour', () => {
    const fromCode = decodeSaveCode(fixture('v5.code.txt'));
    const fromLocal = migrate(fromLocalRecord(JSON.parse(fixture('v5.local.json'))));
    // The code carries the well as 0.2.0.0's file had it; the local record
    // takes today's file, so only the tours must match.
    // The code's well copy still has 0.2.0.0's $120k budget, which the tour
    // keeps; the local record's copy is today's file, which has no budget.
    expect(fromCode.tour.plan.budget).toBe(120000);
    const { plan: codePlan, ...codeTour } = fromCode.tour;
    const { plan: localPlan, ...localTour } = fromLocal.tour;
    expect(codeTour).toEqual(localTour);
    expect({ ...codePlan, budget: 0 }).toEqual({ ...localPlan, budget: 0 });
    expect(fromCode.faders).toEqual(fromLocal.faders);
    expect(fromCode.guide).toEqual(fromLocal.guide);
  });
});

describe('save version 6', () => {
  it('migrates a version 5 tour to the well file’s own plan, on the bit it had', () => {
    const save = migrate(fromLocalRecord(JSON.parse(fixture('v5.local.json'))));
    expect(save.tour.plan.contract).toBe('daywork');
    expect(save.tour.plan.bit).toBe(save.tour.bit.type);
    expect(save.tour.plan.casingPoints).toEqual(save.well.casingPoints);
    expect(save.tour.plan.parHours).toBeGreaterThan(0);
  });

  it("loads 0.5.0.0's save (v6.json) with its plan and plays on", () => {
    const save = migrate(JSON.parse(fixture('v6.json')));
    const session = sessionFromSave(save, settings());
    expect(session.tour.plan).toMatchObject({ contract: 'footage', bit: 'tricone', casingPoints: [2800] });
    const depth = session.tour.holeDepthFt;
    for (let i = 0; i < 600; i++) step(session.tour, GOOD, 1);
    expect(session.tour.holeDepthFt).toBeGreaterThan(depth);
  });
});

describe('the depth log (version 7)', () => {
  it('starts an older tour with an empty log that fills as it plays', () => {
    const save = migrate(JSON.parse(fixture('v6.json')));
    expect(save.tour.log).toEqual({ seconds: [], depthFt: [] });
    const session = sessionFromSave(save, settings());
    for (let i = 0; i < 1800; i++) step(session.tour, GOOD, 1);
    expect(session.tour.log.seconds.length).toBeGreaterThan(0);
    expect(session.tour.log.seconds.length).toBe(session.tour.log.depthFt.length);
  });

  it("loads v7.json with its log and keeps logging", () => {
    const save = migrate(JSON.parse(fixture('v7.json')));
    expect(save.tour.log.seconds.slice(0, 3)).toEqual([0, 900, 1800]);
    const session = sessionFromSave(save, settings());
    const before = session.tour.log.seconds.length;
    for (let i = 0; i < 1800; i++) step(session.tour, GOOD, 1);
    expect(session.tour.log.seconds.length).toBeGreaterThan(before);
  });

  it('brings v7.json up as free play: the free-play rig, no assists, no career', () => {
    const save = migrate(JSON.parse(fixture('v7.json')));
    expect(save.career).toBeNull();
    expect(save.tour.kit.map((k) => k.id)).toEqual(['pvt', 'gasDetector']);
    expect(save.tour.assistedEver).toBe(false);
    expect(save.tour.flowCheck.thenConnection).toBe(false);
    expect(save.tour.gas.shownUnits).toBeGreaterThan(0);
  });

  it('loads v8.json with its career, kit and assists, and plays on', () => {
    const save = migrate(JSON.parse(fixture('v8.json')));
    expect(save.career).toMatchObject({ seed: 'fixture', rank: 'relief', upgrades: [{ id: 'pvt', secondHand: true }] });
    expect(save.tour.kit).toEqual([{ id: 'pvt', secondHand: true }]);
    expect(save.tour.assists.earlyCalls).toBe(true);
    expect(save.well).toMatchObject({ id: 'esker-02~fixture-0-0', operator: 'redCoulee', contracts: ['daywork'] });
    const session = sessionFromSave(save, settings());
    // The settings hold the assists now; the Assisted mark stays.
    expect(session.tour.assists.earlyCalls).toBe(false);
    expect(session.tour.assistedEver).toBe(true);
    const depth = session.tour.holeDepthFt;
    for (let i = 0; i < 1800; i++) step(session.tour, { ...GOOD, mudTargetPpg: save.tour.mud.targetPpg }, 1);
    expect(session.tour.holeDepthFt).toBeGreaterThan(depth);
  });

  it('brings v8.json up with a clean crew, dry lines and its own weather', () => {
    const save = migrate(JSON.parse(fixture('v8.json')));
    expect(save.tour.crew.incidents).toEqual([]);
    expect(save.tour.freeze.ice).toBe(0);
    expect(save.tour.truth.flows).toEqual([]);
    expect(save.tour.rng.incident).toHaveLength(4);
    expect(save.tour.weather.day).toBe(0);
    // The same save comes up the same way every time.
    expect(migrate(JSON.parse(fixture('v8.json'))).tour.weather).toEqual(save.tour.weather);
  });

  it('loads v9.json with its ice and its near miss, and plays on', () => {
    const save = migrate(JSON.parse(fixture('v9.json')));
    expect(save.tour.freeze.ice).toBeGreaterThan(5);
    expect(save.tour.crew.incidents).toEqual([expect.objectContaining({ kind: 'nearMiss', what: 'pinchedHand' })]);
    expect(save.career?.wellsDrilled).toBe(1);
    const session = sessionFromSave(save, settings());
    // Pumping melts the ice.
    for (let i = 0; i < 600; i++) step(session.tour, { ...GOOD, wobKlb: 0, rpm: 0, mudTargetPpg: save.tour.mud.targetPpg }, 1);
    expect(session.tour.freeze.ice).toBe(0);
  });

  it('brings v9.json up with the bit where the fader left it', () => {
    const raw = JSON.parse(fixture('v9.json'));
    const save = migrate(raw);
    const wob = raw.tour.live.wobKlb as number;
    if (raw.tour.mode === 'drilling' && wob > 0) expect(save.tour.string).toEqual({ offBottomFt: 0, wobKlb: wob });
    else expect(save.tour.string.wobKlb).toBe(raw.tour.mode === 'drilling' ? wob : 0);
    expect(save.tour.live.hookLoadKlb).toBe(0);
  });

  it('loads v10.json on bottom under the brake, and the brake drives it on', () => {
    const save = migrate(JSON.parse(fixture('v10.json')));
    expect(save.tour.string.offBottomFt).toBe(0);
    expect(save.tour.string.wobKlb).toBeGreaterThan(10);
    const session = sessionFromSave(save, settings());
    const depth = session.tour.holeDepthFt;
    const wob = session.tour.string.wobKlb;
    // Set the brake: the bit drills the weight off and the hole still deepens a little.
    for (let i = 0; i < 30; i++) step(session.tour, { ...GOOD, mudTargetPpg: save.tour.mud.targetPpg, brakeRelease: 0 }, 1);
    expect(session.tour.live.wobKlb).toBeLessThan(wob / 2);
    expect(session.tour.holeDepthFt).toBeGreaterThan(depth);
  });

  it('loads v10.json on a sweet well: no H2S, no scavenger, the crew off air', () => {
    const save = migrate(JSON.parse(fixture('v10.json')));
    expect(save.tour.h2s).toEqual({ rawPpm: 0, ppm: 0, scavenger: 0, treatLeft: 0, masks: 'off', maskAt: 0, clearSince: null, stopped: false, peakPpm: 0 });
  });

  it('loads v11.json with its sour well, the crew on air and scavenger holding the H2S down', () => {
    const save = migrate(JSON.parse(fixture('v11.json')));
    expect(save.well.layers.some((l) => (l.sour ?? 0) > 0)).toBe(true);
    expect(save.tour.h2s.masks).toBe('on');
    expect(save.tour.h2s.scavenger).toBeGreaterThan(0);
    const session = sessionFromSave(save, settings());
    for (let i = 0; i < 30; i++) step(session.tour, { ...GOOD, mudTargetPpg: save.tour.mud.targetPpg }, 1);
    // Scavenger catches nine tenths of what the sour dolomite gives.
    expect(session.tour.h2s.ppm).toBeCloseTo(session.tour.h2s.rawPpm * 0.1, 6);
    expect(session.tour.h2s.rawPpm).toBeGreaterThan(0);
  });

  it('loads v12.json mid-slide on its curve, and the slide goes on building angle', () => {
    const save = migrate(JSON.parse(fixture('v12.json')));
    expect(save.well.path).toBeDefined();
    expect(save.tour.path?.slide).not.toBeNull();
    const inc = save.tour.path?.incDeg ?? 0;
    expect(inc).toBeGreaterThan(23);
    const session = sessionFromSave(save, settings());
    const slide: Inputs = { wobKlb: 40, rpm: 0, gpm: 600, mudTargetPpg: 11.2, chokeOpen: 0 };
    for (let i = 0; i < 120; i++) step(session.tour, slide, 1);
    expect(session.tour.live.sliding).toBe(true);
    expect(session.tour.live.incDeg).toBeGreaterThan(inc);
  });

  it('loads v13.json on the second well of its pad, and the board is the third', async () => {
    const { jobBoard } = await import('../../src/game/career');
    const save = migrate(JSON.parse(fixture('v13.json')));
    expect(save.career?.pad).toEqual({ templateId: 'fireweed-01', seed: 'fixture-v13-0-0', wells: 3, done: 1 });
    expect(save.career?.crew).toEqual({ stars: 3, cleanWells: 0 });
    expect(save.tour.crew.stars).toBe(3);
    expect(save.career?.log.at(-1)?.pad).toEqual({ well: 1, wells: 3 });
    expect(save.well.path).toBeDefined();
    expect(jobBoard(save.career!)[0]?.wellSeed).toBe('fixture-v13-0-0-2');
  });

  it('loads v14.json in closing salt on oil-based mud, and reaming opens the hole', async () => {
    const { SALT } = await import('../sim/helpers/salt');
    const save = migrate(JSON.parse(fixture('v14.json')));
    expect(save.well).toEqual(SALT);
    expect(save.tour.plan.mud).toBe('oil');
    expect(save.tour.salt.tightPct).toBeGreaterThan(3);
    expect(save.tour.salt.washoutPct).toBe(0);
    expect(save.tour.heat.mwdDark).toBe(false);
    const session = sessionFromSave(save, settings());
    const tight = session.tour.salt.tightPct;
    for (let i = 0; i < 600; i++) step(session.tour, { wobKlb: 0, rpm: 80, gpm: 600, mudTargetPpg: 10, chokeOpen: 0 }, 1);
    expect(session.tour.salt.tightPct).toBeLessThan(tight);
  });

  it('loads every older save with no salt closing, the MWD alive and water-based mud', () => {
    for (const name of ['v8.json', 'v12.json', 'v13.json']) {
      const raw = JSON.parse(fixture(name));
      const save = migrate(raw);
      expect(save.tour.salt).toEqual({ tightPct: 0, washoutPct: 0 });
      expect(save.tour.heat).toEqual({ bottomF: raw.tour.live.temperatureF, mwdDark: false, lateBreak: null, crewHot: false, offSeconds: 0, gel: null });
      expect(save.tour.plan.mud).toBeUndefined();
    }
  });

  it('refuses bent salt, heat or mud', () => {
    const salt = JSON.parse(fixture('v14.json'));
    salt.tour.salt.tightPct = 'lots';
    expect(() => migrate(salt)).toThrow(SaveFormatError);
    const heat = JSON.parse(fixture('v14.json'));
    heat.tour.heat.lateBreak = { atSeconds: 'soon' };
    expect(() => migrate(heat)).toThrow(SaveFormatError);
    const mud = JSON.parse(fixture('v14.json'));
    mud.tour.plan.mud = 'diesel';
    expect(() => migrate(mud)).toThrow(SaveFormatError);
  });

  it('loads v15.json waiting on weather offshore, and the casing comes aboard when the sea drops', () => {
    const save = migrate(JSON.parse(fixture('v15.json')));
    expect(save.well.waterDepthFt).toBe(140);
    expect(save.career).toMatchObject({ rank: 'toolpush', rig: 'jackup' });
    expect(save.tour.mode).toBe('casingPoint');
    expect(save.tour.sea?.waitingFor).toBe('casing');
    const session = sessionFromSave(save, settings());
    // Calm from here on: the crew starts the casing job by itself.
    const sea = session.tour.sea!.sea;
    sea.x = sea.x.map(() => -2);
    sea.prevX = -2;
    const circulate: Inputs = { wobKlb: 0, rpm: 0, gpm: 400, mudTargetPpg: 9.6, chokeOpen: 0 };
    for (let i = 0; i < 4 * 3600 && session.tour.mode === 'casingPoint'; i++) step(session.tour, circulate, 1);
    expect(session.tour.mode).toBe('casing');
    expect(session.tour.sea?.waitSeconds).toBeGreaterThan(0);
  });

  it('loads every older save on land, with no sea', () => {
    expect(migrate(JSON.parse(fixture('v14.json'))).tour.sea).toBeNull();
    expect(migrate(JSON.parse(fixture('v13.json'))).tour.sea).toBeNull();
    expect(migrate(JSON.parse(fixture('v8.json'))).tour.sea).toBeNull();
  });

  it('refuses a bent sea, or a sea on a well with no water', () => {
    const wait = JSON.parse(fixture('v15.json'));
    wait.tour.sea.waitingFor = 'lunch';
    expect(() => migrate(wait)).toThrow(SaveFormatError);
    const dry = JSON.parse(fixture('v15.json'));
    delete dry.well.waterDepthFt;
    expect(() => migrate(dry)).toThrow(SaveFormatError);
    const stream = JSON.parse(fixture('v15.json'));
    delete stream.tour.rng.sea;
    expect(() => migrate(stream)).toThrow(SaveFormatError);
    const behind = JSON.parse(fixture('v15.json'));
    behind.tour.sea.sea.block = -1e12;
    expect(() => migrate(behind)).toThrow(SaveFormatError);
  });

  it('loads v16.json stuck mid-jar, and the hit finishes where it left off', () => {
    const save = migrate(JSON.parse(fixture('v16.json')));
    expect(save.tour.stuck.pipe).toMatchObject({ kind: 'differential', depthFt: 550, hits: 2, jarLeft: 300 });
    const session = sessionFromSave(save, settings());
    const still: Inputs = { wobKlb: 0, rpm: 0, gpm: 850, mudTargetPpg: 9.5, chokeOpen: 0 };
    for (let i = 0; i < 300; i++) step(session.tour, still, 1);
    // The third hit is done: free, or a third miss.
    expect(session.tour.stuck.pipe === null || session.tour.stuck.pipe.hits === 3).toBe(true);
  });

  it('loads every older save never stuck, with its own stuck stream', () => {
    for (const name of ['v15.json', 'v14.json', 'v8.json']) {
      const save = migrate(JSON.parse(fixture(name)));
      expect(save.tour.stuck).toEqual({ pipe: null, dollars: 0, times: 0, sidetracks: 0 });
      expect(save.tour.rng.stuck).toHaveLength(4);
    }
  });

  it('refuses a bent stuck pipe', () => {
    const kind = JSON.parse(fixture('v16.json'));
    kind.tour.stuck.pipe.kind = 'glued';
    expect(() => migrate(kind)).toThrow(SaveFormatError);
    const cost = JSON.parse(fixture('v16.json'));
    delete cost.tour.stuck.dollars;
    expect(() => migrate(cost)).toThrow(SaveFormatError);
    const stream = JSON.parse(fixture('v16.json'));
    delete stream.tour.rng.stuck;
    expect(() => migrate(stream)).toThrow(SaveFormatError);
  });

  it('loads v17.json with gas in the riser, and it unloads onto the floor', () => {
    const save = migrate(JSON.parse(fixture('v17.json')));
    expect(save.well.rig).toBe('semi');
    expect(save.tour.mode).toBe('shutIn');
    expect(save.tour.riser).toMatchObject({ isolated: true, diverting: false, eds: null, unloads: 0 });
    const session = sessionFromSave(save, settings());
    const shut: Inputs = { wobKlb: 0, rpm: 0, gpm: 0, mudTargetPpg: 9.0, chokeOpen: 0 };
    for (let i = 0; i < 3600 && session.tour.riser!.gas; i++) step(session.tour, shut, 1);
    expect(session.tour.riser!.unloads).toBe(1);
  });

  it('loads every older save with no riser unless it was on the semi', () => {
    for (const name of ['v16.json', 'v15.json', 'v8.json']) expect(migrate(JSON.parse(fixture(name))).tour.riser).toBeNull();
    const semi = JSON.parse(fixture('v16.json'));
    semi.well.rig = 'semi';
    expect(migrate(semi).tour.riser).toMatchObject({ isolated: false, gas: null, eds: null, calledAt: null });
  });

  it('refuses a bent riser record', () => {
    const phase = JSON.parse(fixture('v17.json'));
    phase.tour.riser.eds = { phase: 'floating', secondsLeft: 0 };
    expect(() => migrate(phase)).toThrow(SaveFormatError);
    const gas = JSON.parse(fixture('v17.json'));
    gas.tour.riser.gas = { pv: 'lots' };
    expect(() => migrate(gas)).toThrow(SaveFormatError);
  });

  it('loads v18.json on the ice road, and the road goes soft fifty minutes on', () => {
    const save = migrate(JSON.parse(fixture('v18.json')));
    expect(save.well.rig).toBe('arctic');
    expect(save.well.season).toEqual({ openDay: 6, softDay: 103 });
    expect(save.tour.arctic).toMatchObject({ softWarned: true, stranded: false, chill: false, gel: null });
    const session = sessionFromSave(save, settings());
    const drill: Inputs = { wobKlb: 30, rpm: 140, gpm: 700, mudTargetPpg: 9.0, chokeOpen: 0 };
    for (let i = 0; i < 4000 && session.tour.mode !== 'done'; i++) step(session.tour, drill, 1);
    expect(session.tour.arctic!.stranded).toBe(true);
    expect(session.tour.seconds).toBeCloseTo(3600, -1);
  });

  it('loads every older save with no Arctic state', () => {
    for (const name of ['v17.json', 'v16.json', 'v8.json']) expect(migrate(JSON.parse(fixture(name))).tour.arctic).toBeNull();
  });

  it('refuses a bent Arctic record', () => {
    const flag = JSON.parse(fixture('v18.json'));
    flag.tour.arctic.stranded = 'nearly';
    expect(() => migrate(flag)).toThrow(SaveFormatError);
    const gel = JSON.parse(fixture('v18.json'));
    gel.tour.arctic.gel = { fullPsi: 200 };
    expect(() => migrate(gel)).toThrow(SaveFormatError);
  });

  it('loads v19.json with its fleet: the off-screen well comes in when the played well ends', () => {
    const save = migrate(JSON.parse(fixture('v19.json')));
    expect(save.career).toMatchObject({ rank: 'manager', rig: 'jackup', rigUid: 2, nextRigUid: 3, callout: null });
    expect(save.career!.fleet).toEqual([
      expect.objectContaining({ uid: 1, rig: 'heavy', job: { templateId: 'ossara-02', wellSeed: 'fixture-0-3', contract: 'daywork' } }),
    ]);
  });

  it('loads every older career with one rig, number 1, and no fleet', () => {
    for (const name of ['v18.json', 'v13.json', 'v8.json']) {
      const career = migrate(JSON.parse(fixture(name))).career;
      expect(career).toMatchObject({ rigUid: 1, nextRigUid: 2, fleet: [], callout: null });
    }
  });

  it('loads v20.json with each rig\'s name and paint, and every older career with none', () => {
    const save = migrate(JSON.parse(fixture('v20.json')));
    expect(save.career!.looks).toEqual({
      '2': { name: 'Northern Lass', paint: { mast: 'signalOrange', machinery: 'charcoal', buildings: 'prairieWhite' } },
      '1': { name: '', paint: { mast: 'longlightPurple', machinery: 'sundogBlue', buildings: 'wheatGold' } },
    });
    for (const name of ['v19.json', 'v13.json', 'v8.json']) expect(migrate(JSON.parse(fixture(name))).career!.looks).toEqual({});
  });

  it('loads v21.json with its legend well, and every older career with none', () => {
    const save = migrate(JSON.parse(fixture('v21.json')));
    expect(save.career).toMatchObject({ rank: 'manager', rig: 'triple', legends: [{ id: 'legend-esker', day: 388.5 }], finaleSeen: false, waitedBreakup: 1 });
    expect(save.career!.hands.crew.find((h) => h.role === 'mudLogger')).toMatchObject({ name: 'noor', trust: 62 });
    expect(save.well.legend).toBe(true);
    expect(save.tour.plan.contract).toBe('turnkey');
    expect(save.tour.crew.traits).toEqual(['steady', 'keen']);
    for (const name of ['v20.json', 'v19.json', 'v13.json', 'v8.json']) {
      const older = migrate(JSON.parse(fixture(name)));
      const career = older.career!;
      expect(career, name).toMatchObject({ legends: [], finaleSeen: false, waitedBreakup: null });
      expect(career.hands, name).toEqual(firstHands());
      expect(older.tour.crew.traits, name).toEqual([]);
    }
    expect(migrate(JSON.parse(fixture('v6.json'))).tour.crew.traits).toEqual([]);
  });

  it('plays v21.json on to the end and ticks the legend board once', () => {
    const session = sessionFromSave(migrate(JSON.parse(fixture('v21.json'))), settings());
    session.tour.mode = 'done';
    session.tour.seconds = 120 * 3600;
    const change = payCareerWell(session)!;
    expect(change.legend).toBe('legend-coldspring');
    expect(session.career!.legends.map((l) => l.id)).toEqual(['legend-esker', 'legend-coldspring']);
  });

  it('loads v22.json as a practice run, and every older tour as a real one', () => {
    const save = migrate(JSON.parse(fixture('v22.json')));
    expect(save.tour.practice).toBe(true);
    expect(save.career!.log.map((w) => w.wellId)).toEqual([save.tour.wellId]);
    for (const name of ['v21.json', 'v20.json', 'v13.json', 'v8.json', 'v6.json']) expect(migrate(JSON.parse(fixture(name))).tour.practice, name).toBe(false);
  });

  it('pays nothing into the career when the practice run ends', () => {
    const session = sessionFromSave(migrate(JSON.parse(fixture('v22.json'))), settings());
    const before = JSON.stringify(session.career);
    session.tour.mode = 'done';
    session.tour.seconds = 120 * 3600;
    expect(payCareerWell(session)).toBeNull();
    expect(JSON.stringify(session.career)).toBe(before);
  });

  it('loads v23.json with its company, and every older career with none', () => {
    expect(migrate(JSON.parse(fixture('v23.json'))).career!.company).toEqual({ yard: true, sponsors: ['rink', 'bursary'] });
    for (const name of ['v22.json', 'v21.json', 'v19.json', 'v13.json']) expect(migrate(JSON.parse(fixture(name))).career!.company, name).toEqual(newCompany());
  });

  it('loads v24.json with its mud weights, and every older plan with none', () => {
    const save = migrate(JSON.parse(fixture('v24.json')));
    expect(save.tour.plan.mudPpg).toEqual([9.8, 10.6]);
    expect(save.tour.mud.ppg).toBeCloseTo(9.8, 6);
    for (const name of ['v23.json', 'v22.json', 'v13.json', 'v6.json']) expect(migrate(JSON.parse(fixture(name))).tour.plan.mudPpg, name).toBeUndefined();
  });

  it('loads v25.json with its pace and clean streak, and every older save on Steady with none', () => {
    const save = migrate(JSON.parse(fixture('v25.json')));
    expect(save.tour.crew.pace).toBe('push');
    expect(save.career!.safety).toMatchObject({ cleanStreak: 2, repToWin: 12 });
    for (const name of ['v24.json', 'v23.json', 'v13.json', 'v9.json']) {
      const old = migrate(JSON.parse(fixture(name)));
      expect(old.tour.crew.pace, name).toBe('steady');
      expect('fast' in old.tour.crew, name).toBe(false);
      if (old.career) expect(old.career.safety, name).toMatchObject({ cleanStreak: 0, repToWin: 0 });
    }
  });

  it('loads v26.json with its pumps-off clock, and every older save with none and no gel', () => {
    const save = migrate(JSON.parse(fixture('v26.json')));
    expect(save.well.id).toBe('ossara-11~deep-26');
    expect(save.tour.heat).toMatchObject({ offSeconds: 2400, gel: null });
    for (const name of ['v25.json', 'v14.json', 'v9.json']) expect(migrate(JSON.parse(fixture(name))).tour.heat, name).toMatchObject({ offSeconds: 0, gel: null });
  });

  it('refuses a bent hot gel', () => {
    for (const heat of [{ offSeconds: 'long' }, { gel: { fullPsi: 'lots', pumpedBbl: 0, slow: true, startedAt: 0 } }, { gel: 5 }]) {
      const bent = JSON.parse(fixture('v26.json'));
      bent.tour.heat = { ...bent.tour.heat, ...heat };
      expect(() => migrate(bent), JSON.stringify(heat)).toThrow(SaveFormatError);
    }
  });

  it('plays v26.json on after loading', () => {
    const session = sessionFromSave(migrate(JSON.parse(fixture('v26.json'))), settings());
    const before = session.tour.seconds;
    for (let i = 0; i < 60; i++) step(session.tour, { wobKlb: 30, rpm: 120, gpm: 900, mudTargetPpg: session.tour.mud.ppg, chokeOpen: 0 }, 1);
    expect(session.tour.seconds).toBeGreaterThan(before);
    expect(session.tour.heat.offSeconds).toBe(0);
  });

  it('loads v27.json with its open kick, and plays it on', () => {
    const session = sessionFromSave(migrate(JSON.parse(fixture('v27.json'))), settings());
    expect(session.tour.kicks).toHaveLength(1);
    const before = session.tour.kicks[0]!;
    expect(before).toMatchObject({ ignored: true, openedAt: null });
    const size = before.sizeBbl;
    for (let i = 0; i < 30; i++) step(session.tour, { wobKlb: 0, rpm: 0, gpm: 0, mudTargetPpg: 10.9, chokeOpen: 0 }, 1);
    expect(session.tour.kicks).toHaveLength(1);
    expect(session.tour.kicks[0]!.sizeBbl).toBeGreaterThan(size);
  });

  it('loads v29.json with its bits, and every older save with none', () => {
    expect(migrate(JSON.parse(fixture('v29.json'))).tour.plan.bits).toEqual(['pdc', 'tricone']);
    for (const name of ['v28.json', 'v14.json', 'v6.json']) expect(migrate(JSON.parse(fixture(name))).tour.plan.bits, name).toBeUndefined();
    const bent = JSON.parse(fixture('v29.json'));
    bent.tour.plan.bits = ['pdc', 'diamond'];
    expect(() => migrate(bent)).toThrow(SaveFormatError);
  });
  it('loads v32.json with the ship still drifting off, and every older save with no ship', () => {
    const { tour } = sessionFromSave(migrate(JSON.parse(fixture('v32.json'))), settings());
    expect(tour.station!.event).toMatchObject({ kind: 'blackout' });
    const off = tour.station!.offsetFt;
    expect(off).toBeGreaterThan(0);
    for (let i = 0; i < 30; i++) step(tour, { wobKlb: 30, rpm: 140, gpm: 1000, mudTargetPpg: 9.2, chokeOpen: 0 }, 1);
    expect(tour.station!.offsetFt).toBeGreaterThan(off);
    for (const name of ['v30.json', 'v17.json', 'v6.json']) expect(migrate(JSON.parse(fixture(name))).tour.station, name).toBeNull();
    const bent = JSON.parse(fixture('v32.json'));
    bent.tour.station.event.kind = 'whale';
    expect(() => migrate(bent)).toThrow(SaveFormatError);
  });

  it('loads v30.json with its tools and steers on, and every older save on a motor', () => {
    const { tour } = sessionFromSave(migrate(JSON.parse(fixture('v30.json'))), settings());
    expect(tour.plan).toMatchObject({ bit: 'hybrid', steering: 'steerable' });
    expect(tour.pit.sensorSeconds).toBe(0);
    const { incDeg, toolDollars } = tour.path!;
    for (let i = 0; i < 600; i++) step(tour, { wobKlb: 30, rpm: 120, gpm: 600, mudTargetPpg: 11.2, chokeOpen: 0 }, 1);
    expect(tour.path!.incDeg).toBeGreaterThan(incDeg);
    expect(tour.path!.slidFt).toBe(0);
    expect(tour.path!.toolDollars).toBeGreaterThan(toolDollars!);
    for (const name of ['v29.json', 'v14.json', 'v12.json', 'v6.json']) {
      const old = migrate(JSON.parse(fixture(name))).tour;
      expect(old.plan.steering, name).toBeUndefined();
      expect(old.pit.sensorSeconds, name).toBe(0);
    }
  });

  it('refuses a bent bit, steering tool or flow sensor', () => {
    for (const bend of [
      (tour: Record<string, Record<string, unknown>>) => (tour.plan!.steering = 'rudder'),
      (tour: Record<string, Record<string, unknown>>) => (tour.plan!.bits = ['diamond']),
      (tour: Record<string, Record<string, unknown>>) => (tour.pit!.sensorSeconds = 'long'),
      (tour: Record<string, Record<string, unknown>>) => (tour.path!.toolDollars = 'lots'),
    ]) {
      const bent = JSON.parse(fixture('v30.json'));
      bend(bent.tour);
      expect(() => migrate(bent)).toThrow(SaveFormatError);
    }
  });

  it('loads v28.json and finishes its bit trip, and every older save with no job', () => {
    const session = sessionFromSave(migrate(JSON.parse(fixture('v28.json'))), settings());
    const { tour } = session;
    expect(tour.shutIn.job).toMatchObject({ mode: 'trip' });
    const left = tour.shutIn.job?.secondsLeft;
    act(tour, 'openUp');
    expect(tour.mode).toBe('trip');
    expect(tour.modeSecondsLeft).toBe(left);
    step(tour, GOOD, 1);
    expect(tour.modeSecondsLeft).toBeLessThan(left as number);
    for (const name of ['v27.json', 'v26.json', 'v14.json', 'v6.json']) {
      const old = migrate(JSON.parse(fixture(name))).tour;
      expect(old.shutIn.job, name).toBeNull();
      expect(old.pit, name).toMatchObject({ lowBbl: Math.min(0, old.pit.gainBbl), lowAt: old.seconds, flowingHardSeconds: 0 });
    }
  });

  it('refuses a bent shut-in job', () => {
    for (const job of [{ mode: 'casing', secondsLeft: 60 }, { mode: 'trip', secondsLeft: 'long' }, 5]) {
      const bent = JSON.parse(fixture('v28.json'));
      bent.tour.shutIn.job = job;
      expect(() => migrate(bent), JSON.stringify(job)).toThrow(SaveFormatError);
    }
  });

  it('refuses a bent pace or clean streak', () => {
    const pace = JSON.parse(fixture('v25.json'));
    pace.tour.crew.pace = 'reckless';
    expect(() => migrate(pace)).toThrow(SaveFormatError);
    for (const safety of [{ cleanStreak: -1, repToWin: 0 }, { cleanStreak: 1, repToWin: 'lots' }]) {
      const bent = JSON.parse(fixture('v25.json'));
      bent.career.safety = { ...bent.career.safety, ...safety };
      expect(() => migrate(bent), JSON.stringify(safety)).toThrow(SaveFormatError);
    }
  });

  it('refuses bent mud weights', () => {
    for (const mudPpg of ['heavy', [9.8, 'x'], [-1], [Number.NaN]]) {
      const bent = JSON.parse(fixture('v24.json'));
      bent.tour.plan.mudPpg = mudPpg;
      expect(() => migrate(bent), JSON.stringify(mudPpg)).toThrow(SaveFormatError);
    }
  });

  it('refuses a bent company', () => {
    for (const company of [null, { yard: 'yes', sponsors: [] }, { yard: true, sponsors: ['casino'] }, { yard: false, sponsors: ['rink', 'rink'] }]) {
      const bent = JSON.parse(fixture('v23.json'));
      bent.career.company = company;
      expect(() => migrate(bent), JSON.stringify(company)).toThrow(SaveFormatError);
    }
  });

  it('refuses a bent practice mark', () => {
    const bent = JSON.parse(fixture('v22.json'));
    bent.tour.practice = 'yes';
    expect(() => migrate(bent)).toThrow(SaveFormatError);
  });

  it('refuses bent legend fields, and starts bent hands over', () => {
    const legends = JSON.parse(fixture('v21.json'));
    legends.career.legends = [{ id: 7 }];
    expect(() => migrate(legends)).toThrow(SaveFormatError);
    const finale = JSON.parse(fixture('v21.json'));
    finale.career.finaleSeen = 'yes';
    expect(() => migrate(finale)).toThrow(SaveFormatError);
    const breakup = JSON.parse(fixture('v21.json'));
    breakup.career.waitedBreakup = 'spring';
    expect(() => migrate(breakup)).toThrow(SaveFormatError);
    const hands = JSON.parse(fixture('v21.json'));
    hands.career.hands = { crew: 'gone' };
    expect(migrate(hands).career!.hands).toEqual(firstHands());
    const traits = JSON.parse(fixture('v21.json'));
    traits.tour.crew.traits = ['lucky'];
    expect(() => migrate(traits)).toThrow(SaveFormatError);
  });

  it('refuses bent rig looks', () => {
    const colour = JSON.parse(fixture('v20.json'));
    colour.career.looks['2'].paint.mast = 'neonGreen';
    expect(() => migrate(colour)).toThrow(SaveFormatError);
    const long = JSON.parse(fixture('v20.json'));
    long.career.looks['2'].name = 'x'.repeat(200);
    expect(() => migrate(long)).toThrow(SaveFormatError);
    const missing = JSON.parse(fixture('v20.json'));
    delete missing.career.looks;
    expect(() => migrate(missing)).toThrow(SaveFormatError);
  });

  it('refuses a bent fleet', () => {
    const twice = JSON.parse(fixture('v19.json'));
    twice.career.fleet[0].uid = 2; // the same number as the rig the player sits in
    expect(() => migrate(twice)).toThrow(SaveFormatError);
    const job = JSON.parse(fixture('v19.json'));
    job.career.fleet[0].job = { templateId: 7 };
    expect(() => migrate(job)).toThrow(SaveFormatError);
    const stars = JSON.parse(fixture('v19.json'));
    stars.career.fleet[0].crew.stars = 9;
    expect(() => migrate(stars)).toThrow(SaveFormatError);
  });

  it('keeps a call-out and its tour in the chair, and refuses a bent one', () => {
    const save = JSON.parse(fixture('v19.json'));
    expect(migrate(save).tour.chair).toBeNull();
    save.career.callout = { uid: 1, job: save.career.fleet[0].job, depthFt: 9000, seed: 'fixture:0:fleet:1:chair' };
    save.tour.chair = { uid: 1 };
    const loaded = migrate(save);
    expect(loaded.career!.callout).toMatchObject({ uid: 1, depthFt: 9000 });
    expect(loaded.tour.chair).toEqual({ uid: 1 });
    const bent = JSON.parse(fixture('v19.json'));
    bent.tour.chair = { uid: 'one' };
    expect(() => migrate(bent)).toThrow(SaveFormatError);
    // Every older tour is nobody's call-out.
    expect(migrate(JSON.parse(fixture('v18.json'))).tour.chair).toBeNull();
  });

  it('loads an older career between pads, with a 3-star crew', () => {
    const save = migrate(JSON.parse(fixture('v8.json')));
    expect(save.career?.pad).toBeNull();
    expect(save.career?.crew).toEqual({ stars: 3, cleanWells: 0 });
    expect(save.tour.crew.stars).toBe(3);
    expect(migrate(JSON.parse(fixture('v12.json'))).career).toBeNull();
    expect(migrate(JSON.parse(fixture('v12.json'))).tour.crew.stars).toBe(3);
  });

  it('refuses a bent pad or crew', () => {
    const pad = JSON.parse(fixture('v13.json'));
    pad.career.pad.done = 3;
    expect(() => migrate(pad)).toThrow(SaveFormatError);
    const crew = JSON.parse(fixture('v13.json'));
    crew.career.crew.stars = 9;
    expect(() => migrate(crew)).toThrow(SaveFormatError);
    const tourCrew = JSON.parse(fixture('v13.json'));
    tourCrew.tour.crew.stars = 0;
    expect(() => migrate(tourCrew)).toThrow(SaveFormatError);
  });

  it('loads every older save as a vertical well', () => {
    const save = migrate(JSON.parse(fixture('v11.json')));
    expect(save.tour.path).toBeNull();
    expect(save.tour.stalled).toBe(false);
  });

  it('refuses a path on a well that has none', () => {
    const save = JSON.parse(fixture('v12.json'));
    delete save.well.path;
    expect(() => migrate(save)).toThrow(SaveFormatError);
  });

  it('refuses a save with unknown kit or a bent career', () => {
    const kit = JSON.parse(fixture('v8.json'));
    kit.tour.kit.push({ id: 'jetpack', secondHand: false });
    expect(() => migrate(kit)).toThrow(SaveFormatError);
    const career = JSON.parse(fixture('v8.json'));
    career.career.money = 'lots';
    expect(() => migrate(career)).toThrow(SaveFormatError);
  });

  it('refuses a save whose log is bent', () => {
    const save = JSON.parse(fixture('v7.json'));
    save.tour.log.depthFt.pop();
    expect(() => migrate(save)).toThrow(SaveFormatError);
  });
});

describe('the well travels with the save', () => {
  it("plays a loaded tour on the save's own copy of its well", () => {
    const save = toSave(newTour());
    const edited = structuredClone(save);
    edited.well.layers[0]!.porePpg = 8.1; // as if the well file changed since
    sessionFromSave(edited, settings());
    expect(getWell(save.tour.wellId).layers[0]?.porePpg).toBe(8.1);
    // A new tour goes back to the well file.
    newTour();
    expect(getWell(save.tour.wellId).layers[0]?.porePpg).toBe(save.well.layers[0]?.porePpg);
  });
});
