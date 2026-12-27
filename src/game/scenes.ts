// Test scenes: `?scene=<id>` opens the game at a set moment of the guided
// first tour, so the layout check (scripts/layout.mjs) and a phone tester
// can see screens that take minutes of play to reach.
//
//   ?scene=killSheet   shut in on the kick, the kill sheet up, Kill tab open
//   ?scene=seniorSheet the same, as a Senior driller who fills the sheet in
//   ?scene=kill        circulating kill mud, the gas on its way up the hole
//   ?scene=lesson      the same, with the first tour's hold-the-line card up
//   ?scene=dead        the kick killed, still shut in: Back to drilling on the button
//   ?scene=done        the tour handed over, with the kick on the end card
//   ?scene=blowout     drilling on through the kick: the well blows out a
//                      moment after the scene opens (the 3D blowout scene)
//   ?scene=lateral     a Fireweed horizontal, sliding round the curve on the
//                      directional driller's call (the section gauges)
//   ?scene=fitted      the same with every upgrade that fits the rig: the
//                      most machinery to draw (scripts/render-check.mjs)
//   ?scene=handTrip    the same with no upgrades, tripping by hand: the most
//                      crew at work to draw
//   ?scene=steerPlan   the plan screen for that horizontal: mud and steering cards
//   ?scene=seaPlan     the plan screen for a Grey Banks well on the jackup
//                      in December (the sea, the outlook, the jack-up wait)
//   ?scene=weather     the same well at its casing point, waiting on weather
//                      to bring the casing aboard
//   ?scene=semiPlan    the plan screen for a deep-water well on the semi
//   ?scene=semiStorm   that well drilling in a storm: the bit off bottom,
//                      waiting on weather past the heave compensator
//   ?scene=riserGas    that well shut in at the seabed with gas past the
//                      stack, rising in the riser: Divert on the button
//   ?scene=eerie       another rig's flare on the horizon (add &at=1 for night)
//   ?scene=disconnect  that well with a storm over the latch limit called:
//                      Disconnect on the button
//   ?scene=shipPlan    the plan screen for the drillship's first well
//   ?scene=drift       that well with half the engines tripped in a rough sea:
//                      the ship heading off the well, Unlatch on the button
//   ?scene=frostPlan   the plan screen for Frostbank's hardest well on a
//                      late-season start (the ice road's line and warning)
//   ?scene=roadGone    that well started an hour before this winter's
//                      deadline: the road goes soft and the well is suspended
//   ?scene=fleet       a Rig manager with a full fleet of three: sitting in
//                      the jackup, one rig drilling off screen (and calling
//                      the player out for its kick), one stacked (open the
//                      career screen from the pause card)
//   ?scene=connection  the practice well's first pipe connection, Hole view
//                      open: the longest words over the chart
//   ?scene=stuck       packed off a few stands down: Jar it and Fish it on
//                      the buttons, DRAG red, the toolpush's call
//   ?scene=finale      the finale card over the cab, for a made-up career
//                      with the four land legend wells handed over
//
//   ?scene=rigMove     the plan screen of a career well: Spud, and the rig moves
//                      in (add &well=greybanks-01 or any other well for its
//                      rig and region, &pad=1 to walk across a pad)
//
// A scene is played the honest way: the sim runs from a fixed seed with the
// controls a driller would use, nothing set by hand. A scene never saves, so
// it can't overwrite the player's own tour, and it sends no play counts.

import drilling from '../data/tuning/drilling.json';
import { setAssists } from '../sim/assists';
import { REGIONS, RIGS, useSavedWell } from '../sim/data';
import { addAtTop, influx, mud, takeTop } from '../sim/column';
import { riserAnnulusBblPerFt } from '../sim/offshore';
import { slowRateGpm } from '../sim/kill';
import { say } from '../sim/radio';
import { sectionsOf } from '../sim/plan';
import { generateWell, templateById, type WellTemplate } from '../sim/templates';
import { monthMeanHsFt } from '../sim/sea';
import { act, createTour, getWell, step, type Inputs, type TourState } from '../sim/tour';
import { newCareer, type Career, type CareerWell } from './career';
import { startEvent } from '../sim/station';
import { KIT, kitFits, type KitId } from '../sim/kit';
import { GUIDE_ORDER } from './guide';
import { positionsFor, type Session, type Settings } from './session';
import { kickDepthFt } from './fleet';
import { Rng } from '../sim/rng';

export const SCENES = ['killSheet', 'seniorSheet', 'kill', 'lesson', 'dead', 'done', 'blowout', 'incident', 'lateral', 'fitted', 'handTrip', 'connection', 'steerPlan', 'seaPlan', 'weather', 'stuck', 'semiPlan', 'semiStorm', 'riserGas', 'disconnect', 'shipPlan', 'drift', 'frostPlan', 'roadGone', 'fleet', 'finale', 'eerie', 'rigMove'] as const;
export type SceneId = (typeof SCENES)[number];

/** The scene asked for in the page address, if it names one. */
export function sceneFromUrl(search: string): SceneId | null {
  const id = new URLSearchParams(search).get('scene');
  return SCENES.includes(id as SceneId) ? (id as SceneId) : null;
}

const DRILL: Inputs = { wobKlb: 35, rpm: 170, gpm: 850, mudTargetPpg: 9.5, chokeOpen: 0 };

/** Runs the tour with the given controls until `done` says stop (or a long limit). */
function runUntil(tour: TourState, inputs: () => Inputs, done: () => boolean): void {
  // One game second a step, as the tests drive the sim.
  for (let i = 0; i < 100_000 && !done(); i++) step(tour, inputs(), 1);
}

/**
 * Fireweed's first horizontal, picked up below the intermediate casing just
 * above the kickoff (so the scene opens in a few seconds), then drilled with
 * "DD slides for you" until a slide is under way round the curve. Fitted, it
 * has every upgrade; the hand trip has none, and pulls out from there.
 */
function playLateral(id: 'lateral' | 'fitted' | 'handTrip'): { tour: TourState; inputs: Inputs } {
  const well = generateWell(templateById('fireweed-01')!, 'scene');
  const kop = well.path!.kopFt;
  const mud = sectionsOf(well, well.casingPoints).at(-1)!.mudPpg;
  useSavedWell({
    ...well,
    id: 'scene-lateral',
    shoeFt: well.casingPoints[0] ?? well.shoeFt,
    casingPoints: [],
    startDepthFt: kop - 30,
    startMudPpg: mud,
    truthIsForecast: true,
  });
  const kit = id === 'lateral' ? undefined : KIT.filter((k) => id === 'fitted' && kitFits(k, well.rig)).map((k) => ({ id: k, secondHand: false }));
  const tour = createTour('scene-lateral', 'scene', undefined, kit);
  setAssists(tour, { ...tour.assists, ddSlides: true });
  const drill: Inputs = { wobKlb: 30, rpm: 120, gpm: 600, mudTargetPpg: mud, chokeOpen: 0 };
  const idle: Inputs = { ...drill, wobKlb: 0, rpm: 0, gpm: 0 };
  const inputs = (): Inputs => (tour.mode === 'connection' ? idle : drill);
  runUntil(tour, inputs, () => tour.holeDepthFt >= kop + 150 && (tour.path?.call?.leftFt ?? 0) > 5);
  if (id === 'handTrip') act(tour, 'bitTrip');
  return { tour, inputs: drill };
}

/** Sets the sea by hand, `hsFt` now and through the outlook. */
function setSea(tour: TourState, hsFt: number): void {
  const well = getWell(tour.wellId);
  const { sea } = tour.sea!;
  sea.prevX = Math.log(hsFt / monthMeanHsFt(REGIONS[well.region]!.sea!, well.start.month));
  sea.x = sea.x.map(() => sea.prevX);
}

/**
 * Grey Banks' first jackup well in a December sea. The weather scene picks
 * it up just above the casing point, sets a 16 ft winter sea by hand (as the
 * storm scene does), drills down to it and asks for casing: the sea is over
 * the crane's limit, so the crew waits on weather.
 */
function playSea(id: 'seaPlan' | 'weather'): { tour: TourState; inputs: Inputs } {
  const well = generateWell(templateById('greybanks-01')!, 'scene-2');
  const casingFt = well.casingPoints[0] ?? well.tdFt;
  const drill: Inputs = { wobKlb: 30, rpm: 140, gpm: 900, mudTargetPpg: 9.6, chokeOpen: 0 };
  const idle: Inputs = { ...drill, wobKlb: 0, rpm: 0, gpm: 400 };
  if (id === 'seaPlan') {
    useSavedWell({ ...well, id: 'scene-sea' });
    return { tour: createTour('scene-sea', 'scene'), inputs: drill };
  }
  useSavedWell({ ...well, id: 'scene-sea', startDepthFt: casingFt - 30, startMudPpg: 9.6, truthIsForecast: true });
  const tour = createTour('scene-sea', 'scene');
  setSea(tour, 16);
  runUntil(tour, () => (tour.mode === 'connection' ? idle : drill), () => tour.mode === 'casingPoint');
  act(tour, 'runCasing');
  return { tour, inputs: idle };
}

/** The well whose rig moves in, by template: the first tour's rig on the prairie unless the address names another. */
function movingWell(): WellTemplate {
  const asked = typeof location === 'undefined' ? null : new URLSearchParams(location.search).get('well');
  return templateById(asked ?? '') ?? templateById('esker-01')!;
}

/** The semi's scenes. */
type SemiScene = 'semiPlan' | 'semiStorm' | 'riserGas' | 'disconnect';

/**
 * Grey Banks' deepest-water well on the semi. The storm scene drills a
 * minute, then the sea gets up past the heave compensator's limit. The
 * riser scenes drill a minute in a calm sea, then set their moment by hand
 * (as the stuck scene does): gas past the stack, or a storm called.
 */
function playSemi(id: SemiScene): { tour: TourState; inputs: Inputs } {
  const well = generateWell(templateById('greybanks-09')!, 'scene-2');
  useSavedWell({ ...well, id: 'scene-semi' });
  const tour = createTour('scene-semi', 'scene');
  const drill: Inputs = { wobKlb: 30, rpm: 140, gpm: 900, mudTargetPpg: 9.0, chokeOpen: 0 };
  const idle: Inputs = { ...drill, wobKlb: 0, rpm: 0, gpm: 400 };
  if (id === 'semiStorm') {
    // A minute on bottom, then a 24 ft winter storm set by hand (as the stuck
    // scene sets its stuck pipe): the wait, the lamp and the call are the sim's own.
    runUntil(tour, () => drill, () => tour.seconds >= 60);
    setSea(tour, 24);
    runUntil(tour, () => (tour.mode === 'connection' ? idle : drill), () => tour.sea?.waitingFor === 'drill');
  }
  if (id === 'riserGas' || id === 'disconnect') {
    const sea = tour.sea!.sea;
    sea.prevX = -2;
    sea.x = sea.x.map(() => -2);
    runUntil(tour, () => drill, () => tour.seconds >= 60);
    if (id === 'disconnect') {
      // Calm now, a 34 ft storm from the next block on: the toolpush calls it.
      const meanFt = monthMeanHsFt(REGIONS.greyBanks!.sea!, well.start.month);
      sea.x = sea.x.map((x, i) => (i === 0 ? x : Math.log(34 / meanFt)));
      step(tour, drill, 1);
      return { tour, inputs: drill };
    }
    // 6 bbl of gas that got past the stack, its middle 2,400 ft down the riser.
    const col = tour.column;
    const ppg = col.annulus[col.annulus.length - 1]!.ppg;
    const above = 2400 * riserAnnulusBblPerFt(RIGS.semi.pipeOdIn) - 3;
    takeTop(col, above + 6);
    addAtTop(col, influx('gas', 6, 0.052 * ppg * 2400));
    addAtTop(col, mud(ppg, above));
    act(tour, 'shutIn');
    return { tour, inputs: { ...drill, wobKlb: 0, rpm: 0, gpm: 0 } };
  }
  return { tour, inputs: drill };
}

/**
 * Frostbank on the Arctic winter rig. The plan scene opens a late-season
 * start on the hardest well (the ice road's line and its warning). The
 * road scene starts the well an hour of game time before this winter's
 * deadline, so the toolpush calls it a few minutes in and the report shows
 * a suspended well.
 */
function playFrost(id: 'frostPlan' | 'roadGone'): { tour: TourState; inputs: Inputs } {
  const well = generateWell(templateById('frostbank-06')!, 'scene');
  const season = { openDay: 6, softDay: 103 };
  const start = id === 'frostPlan' ? { month: 3, day: 28, minute: 360 } : { month: 4, day: 9, minute: 1380 };
  useSavedWell({ ...well, id: 'scene-frost', season, start });
  const tour = createTour('scene-frost', 'scene');
  const drill: Inputs = { wobKlb: 30, rpm: 140, gpm: 700, mudTargetPpg: 9.0, chokeOpen: 0 };
  if (id === 'roadGone') runUntil(tour, () => drill, () => tour.mode === 'done');
  return { tour, inputs: drill };
}

/**
 * The drillship's first well. The plan scene opens its plan; the drift scene
 * drills a minute in a rough autumn sea, then half the engines trip (set by
 * hand; the drift and the calls are the sim's own).
 */
function playShip(id: 'shipPlan' | 'drift'): { tour: TourState; inputs: Inputs } {
  const well = generateWell(templateById('greybanks-10')!, 'scene');
  useSavedWell({ ...well, id: 'scene-ship' });
  const tour = createTour('scene-ship', 'scene');
  const drill: Inputs = { wobKlb: 30, rpm: 140, gpm: 1000, mudTargetPpg: 9.2, chokeOpen: 0 };
  if (id === 'drift') {
    setSea(tour, 14);
    runUntil(tour, () => drill, () => tour.seconds >= 60);
    startEvent(tour, { kind: 'blackout', secondsLeft: 15 * 60, totalSeconds: 15 * 60, size: 0.15 });
  }
  return { tour, inputs: drill };
}

/** The guided well, played by the book up to the scene's moment. */
function playTo(id: SceneId): { tour: TourState; inputs: Inputs } {
  if (id === 'frostPlan' || id === 'roadGone') return playFrost(id);
  if (id === 'lateral' || id === 'fitted' || id === 'handTrip') return playLateral(id);
  if (id === 'steerPlan') {
    useSavedWell({ ...generateWell(templateById('fireweed-01')!, 'scene'), id: 'scene-steer' });
    return { tour: createTour('scene-steer', 'scene'), inputs: { ...DRILL, wobKlb: 0, rpm: 0, gpm: 0 } };
  }
  if (id === 'seaPlan' || id === 'weather') return playSea(id);
  if (id === 'semiPlan' || id === 'semiStorm' || id === 'riserGas' || id === 'disconnect') return playSemi(id);
  if (id === 'shipPlan' || id === 'drift') return playShip(id);
  if (id === 'connection') {
    const tour = createTour('practice', 'scene');
    runUntil(tour, () => DRILL, () => tour.mode === 'connection');
    // A slow one, set by hand: a real one is over in seconds, before a busy computer has looked.
    tour.modeSecondsLeft = 3600;
    return { tour, inputs: DRILL };
  }
  const tour = createTour('first', 'scene');
  const still: Inputs = { ...DRILL, wobKlb: 0, rpm: 0, gpm: 0 };
  // The fleet scene is about the career screen: the guided well, not yet begun.
  if (id === 'fleet') return { tour, inputs: still };
  // The finale card covers the cab; the tour under it only has to exist.
  if (id === 'finale') return { tour, inputs: still };
  if (id === 'rigMove') {
    useSavedWell({ ...generateWell(movingWell(), 'scene'), id: 'scene-move' });
    return { tour: createTour('scene-move', 'scene'), inputs: still };
  }
  if (id === 'eerie') {
    // The light on the horizon at its brightest, set by hand (it is rare);
    // add &at=1 for the small hours.
    runUntil(tour, () => DRILL, () => tour.holeDepthFt >= 1600);
    tour.eerie = { id: 'farLight', fromFt: 0, startedAt: tour.seconds - 24 * 60, doneMinutes: 24 };
    return { tour, inputs: DRILL };
  }
  if (id === 'stuck') {
    // Stuck pipe, set by hand like the incident card (the guided well never
    // sticks by itself): the buttons, the lamp and the call are the sim's own.
    runUntil(tour, () => DRILL, () => tour.holeDepthFt >= 1600);
    tour.stuck.pipe = { kind: 'packOff', atSeconds: tour.seconds, depthFt: Math.round(tour.holeDepthFt), hits: 0, jarLeft: 0, fishLeft: 0, sidetrack: false };
    tour.stuck.times = 1;
    say(tour.radio, tour.seconds, 'toolpush', 'radio.stuckPackOff', 'danger', { depthFt: Math.round(tour.holeDepthFt) }, 0);
    return { tour, inputs: { ...DRILL, wobKlb: 0, rpm: 0 } };
  }
  if (id === 'incident') {
    // The incident card over the cab: a few stands down, then the longest
    // card there is (a lost-time incident), set by hand. Only the card is
    // shown; the sim's own rolls make the real ones.
    runUntil(tour, () => DRILL, () => tour.holeDepthFt >= 1600);
    tour.crew.incidents.push({
      kind: 'lostTime',
      task: 'tripStand',
      cause: 'ignoredFreezeUp',
      what: 'struckByPipe',
      atSeconds: Math.round(tour.seconds),
      tourHour: 7.5,
      depthFt: Math.round(tour.holeDepthFt),
    });
    return { tour, inputs: still };
  }
  // Drill into the sand, flow check, shut in on the flow, wait for the sheet.
  runUntil(tour, () => DRILL, () => tour.holeDepthFt >= 1812);
  if (id === 'blowout') {
    // The wrong way: keep drilling through the kick until the pits are
    // nearly past the point of no return (a few real seconds short, so the
    // 3D window is up before it goes), and let the player watch it go.
    const brink = drilling.blowout.openGainBbl - 3;
    runUntil(tour, () => DRILL, () => tour.pit.gainBbl >= brink || tour.mode === 'lost');
    return { tour, inputs: DRILL };
  }
  act(tour, 'flowCheck');
  runUntil(tour, () => still, () => tour.mode !== 'flowCheck');
  act(tour, 'shutIn');
  runUntil(tour, () => still, () => tour.killSheet !== null);
  const sheet = tour.killSheet;
  if (id === 'killSheet' || id === 'seniorSheet' || !sheet) return { tour, inputs: still };

  // Wait and weight: weight up, then pump kill mud, the choke holding the schedule.
  const mix = sheet.mixPpg;
  runUntil(tour, () => ({ ...still, mudTargetPpg: mix }), () => tour.mud.ppg >= mix - 0.001);
  let choke = 0.45;
  const pumping = (): Inputs => {
    const target = tour.live.killTargetPsi;
    if (target !== null) choke = Math.min(1, Math.max(0, choke + 0.0001 * (tour.live.sppPsi - target)));
    return { ...still, gpm: slowRateGpm(), mudTargetPpg: mix, chokeOpen: choke };
  };
  const started = tour.seconds;
  if (id === 'kill' || id === 'lesson') {
    runUntil(tour, pumping, () => tour.seconds - started >= 60 * 12);
    return { tour, inputs: pumping() };
  }
  runUntil(tour, pumping, () => tour.kill?.phase === 'check');
  // Pumps off holding the choke, then shut it: dead. Open up and drill to TD.
  const quiet = { ...still, mudTargetPpg: mix };
  runUntil(tour, () => ({ ...quiet, chokeOpen: choke }), () => tour.live.sppPsi <= 1);
  runUntil(tour, () => quiet, () => tour.kill?.phase === 'dead');
  if (id === 'dead') return { tour, inputs: quiet };
  act(tour, 'openUp');
  runUntil(tour, () => ({ ...DRILL, mudTargetPpg: mix }), () => tour.mode === 'td');
  act(tour, 'runCasing');
  return { tour, inputs: { ...still, mudTargetPpg: mix } };
}

/** A session at the scene's moment, on the Kill tab for the kill scenes and the Rig tab for the blowout. */
/**
 * A Rig manager forty wells in, with the third fleet slot open: sitting in
 * the jackup, the heavy desert rig drilling an Ossara well off screen (and
 * calling the player out for a kick), and the triple stacked.
 */
function fleetCareer(): Career {
  const career = newCareer('scene');
  const log = Array.from({ length: 40 }, (_, i) => ({
    wellId: `scene-${i}`,
    contract: 'daywork' as const,
    outcome: 'handedOver' as const,
    profit: 400_000,
    reputationChange: 3,
    recordables: 0,
    lostTime: 0,
    assisted: false,
    day: i * 4,
  }));
  const job = { templateId: 'ossara-02', wellSeed: 'scene-40-3', contract: 'daywork' as const };
  const depthFt = kickDepthFt(job, 'heavy', Rng.fromSeed('scene:callout')) ?? 12_000;
  return {
    ...career,
    callout: { uid: 2, job, depthFt, seed: 'scene:callout' },
    money: 12_000_000,
    reputation: 90,
    rank: 'manager',
    wellsDrilled: 40,
    day: 160,
    rig: 'jackup',
    rigSpent: RIGS.jackup.price,
    upgrades: ((RIGS.jackup.comesWith ?? []) as KitId[]).map((id) => ({ id, secondHand: false })),
    crew: { stars: 4, cleanWells: 1 },
    log,
    rigUid: 1,
    nextRigUid: 4,
    fleet: [
      {
        uid: 2,
        rig: 'heavy',
        rigSpent: RIGS.heavy.price,
        upgrades: [],
        crew: { stars: 2, cleanWells: 0 },
        job,
      },
      { uid: 3, rig: 'triple', rigSpent: RIGS.triple.price, upgrades: [], crew: { stars: 5, cleanWells: 3 }, job: null },
    ],
  };
}

function movingCareer(): Career {
  const { id, rig } = movingWell();
  const pad = new URLSearchParams(location.search).get('pad') === '1';
  return { ...newCareer('scene'), rank: 'manager', rig, reputation: 92, pad: pad ? { templateId: id, seed: 'scene', wells: 3, done: 1 } : null };
}

export function sceneSession(id: SceneId, settings: Settings): Session {
  const { tour, inputs } = playTo(id);
  const semi = id === 'semiPlan' || id === 'semiStorm' || id === 'riserGas' || id === 'disconnect';
  const frost = id === 'frostPlan' || id === 'roadGone';
  const land = id === 'lateral' || id === 'fitted' || id === 'handTrip' || id === 'steerPlan';
  const ship = id === 'shipPlan' || id === 'drift';
  const offshore = semi || ship || id === 'seaPlan' || id === 'weather';
  return {
    tour,
    // A Senior driller's career, so the player fills in the kill sheet (src/ui/killform.ts);
    // a Toolpush on the jackup offshore.
    career:
      id === 'seniorSheet'
        ? { ...newCareer('scene'), rank: 'senior' }
        : offshore
          ? { ...newCareer('scene'), ...(semi || ship ? { rank: 'manager', reputation: 92 } : { rank: 'toolpush', reputation: 75 }), rig: getWell(tour.wellId).rig }
          : frost
            ? { ...newCareer('scene'), rank: 'manager', rig: 'arctic', reputation: 92 }
            : id === 'rigMove'
              ? movingCareer()
              : id === 'fleet'
              ? fleetCareer()
              : null,
    faders: positionsFor(tour, inputs),
    settings: {
      ...settings,
      view: id === 'done' || land || offshore || frost || id === 'rigMove' ? settings.view : id === 'blowout' ? 'rig' : id === 'connection' ? 'hole' : 'kill',
    },
    planning: id === 'steerPlan' || id === 'seaPlan' || id === 'semiPlan' || id === 'shipPlan' || id === 'frostPlan' || id === 'rigMove',
    // The lesson scene: the steps before the hold-the-line card done, so it comes up at once.
    guide: id === 'lesson' ? { seen: GUIDE_ORDER.slice(0, GUIDE_ORDER.indexOf('killHold')), showing: null } : null,
    tips: null,
    scene: id,
  };
}

/**
 * ?scene=finale: a made-up Rig manager's career with the four land legend
 * wells handed over, for the finale card (src/ui/finale.ts). Not a real
 * career: nothing is saved.
 */
export function finaleSample(): { career: Career; legends: { id: string; day: number }[] } {
  const ids = ['esker-03', 'coldspring-02', 'fireweed-04', 'ossara-05', 'legend-esker', 'legend-coldspring', 'legend-fireweed', 'legend-ossara'];
  const log: CareerWell[] = ids.map((t, i) => ({
    wellId: `${t}~finale-${i}`,
    contract: 'turnkey',
    outcome: 'handedOver',
    profit: 400_000,
    reputationChange: 5,
    recordables: i === 2 ? 1 : 0,
    lostTime: i === 1 ? 1 : 0,
    assisted: false,
    day: 40 + i * 60,
  }));
  return {
    career: { ...newCareer('finale'), rank: 'manager', rig: 'heavy', reputation: 96, wellsDrilled: 8, kicksKilledCleanly: 5, day: 520, log },
    legends: ids.slice(4).map((id, i) => ({ id, day: 280 + i * 60 })),
  };
}
