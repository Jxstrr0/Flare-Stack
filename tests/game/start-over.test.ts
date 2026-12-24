// Starting a well over (Kelbo, 24 Dec 2026: "just have a hard reset / start
// over per well"): the well in progress from the top, on the same rock, with
// nothing from the wiped try kept, charged or gained.

import { afterEach, describe, expect, it } from 'vitest';
import { jobBoard } from '../../src/game/career';
import { canPutBack, canStartOver, dailyTour, inputsFrom, loadSettings, newTour, payCareerWell, putBack, sessionFromSave, spud, startCareer, startOver, takeOffer, toSave, type Session } from '../../src/game/session';
import { migrate } from '../../src/game/save/migrations';
import { advance } from '../../src/sim/clock';
import { forgetSavedWells } from '../../src/sim/data';
import { defaultChoices } from '../../src/sim/plan';
import { getWell } from '../../src/sim/tour';

afterEach(() => forgetSavedWells());

const json = (x: unknown): string => JSON.stringify(x);

/** A new career's first job off the board, on its plan screen. */
function job(seed: string): Session {
  const session = newTour();
  takeOffer(session, jobBoard(startCareer(session, seed))[0]!);
  return session;
}

const spudIt = (session: Session): void => spud(session, defaultChoices(getWell(session.tour.wellId)));

/** Drills on through the real clock, as the frame loop does. */
function drill(session: Session, realSeconds: number): void {
  for (let s = 0; s < realSeconds; s += 0.1) advance(session.tour, inputsFrom(session), 0.1, 'fast');
}

describe('starting a well over', () => {
  it('puts a career well back on its plan screen as it was, and leaves the career alone', () => {
    const session = job('over');
    const planned = json(session.tour);
    const career = json(session.career);
    spudIt(session);
    const spudded = json(session.tour);
    drill(session, 60);
    expect(session.tour.holeDepthFt).toBeGreaterThan(getWell(session.tour.wellId).startDepthFt);
    // A bad try: money burned, someone hurt, the levers and kill sheet remembered.
    session.tour.money.rig += 500_000;
    session.tour.crew.incidents.push({ kind: 'lostTime' } as never);
    session.sheetChecked = 1;
    session.beforeShutIn = { wob: 1 };
    expect(canStartOver(session)).toBe(true);
    startOver(session);
    expect(json(session.tour)).toBe(planned);
    expect(json(session.career)).toBe(career);
    expect(session.planning).toBe(true);
    expect(session.sheetChecked).toBeUndefined();
    expect(session.beforeShutIn).toBeUndefined();
    // The same plan spuds into the very same well.
    spudIt(session);
    expect(json(session.tour)).toBe(spudded);
  });

  it('is still the paid well, paid once', () => {
    const session = job('paid');
    for (let i = 0; i < 3; i++) {
      spudIt(session);
      drill(session, 5);
      startOver(session);
    }
    spudIt(session);
    const tour = session.tour;
    expect(tour.practice).toBe(false);
    tour.holeDepthFt = getWell(tour.wellId).tdFt;
    tour.mode = 'done';
    expect(payCareerWell(session)).not.toBeNull();
    expect(payCareerWell(session)).toBeNull();
    expect(session.career?.log).toHaveLength(1);
    // Paid in: too late to start over.
    expect(canStartOver(session)).toBe(false);
    startOver(session);
    expect(session.tour).toBe(tour);
  });

  it('lets the job go back on the board after it, with the board as it was', () => {
    const session = newTour();
    const career = startCareer(session, 'back');
    const board = jobBoard(career);
    takeOffer(session, board[0]!);
    spudIt(session);
    drill(session, 5);
    startOver(session);
    expect(canPutBack(session)).toBe(true);
    const after = putBack(session);
    expect(after.career).toEqual(career);
    expect(jobBoard(after.career!)).toEqual(board);
  });

  it('survives a save and a load on the plan screen', () => {
    const session = job('save');
    spudIt(session);
    drill(session, 5);
    startOver(session);
    const loaded = sessionFromSave(migrate(JSON.parse(json(toSave(session)))), session.settings);
    expect(loaded.planning).toBe(true);
    expect(json(loaded.tour)).toBe(json(session.tour));
    expect(json(loaded.career)).toBe(json(session.career));
  });

  it('keeps a practice run a practice run', () => {
    const session = job('practice');
    spudIt(session);
    session.tour.practice = true;
    drill(session, 5);
    startOver(session);
    expect(session.tour.practice).toBe(true);
  });

  it('starts the guided first tour again with its toolpush, straight in', () => {
    const session = newTour({ ...loadSettings(), well: 'first' });
    const seed = session.tour.seed;
    session.guide!.showing = null;
    drill(session, 5);
    startOver(session);
    expect(session.tour).toMatchObject({ wellId: 'first', seed, seconds: 0 });
    expect(session.guide).not.toBeNull();
    expect(session.planning).toBe(false);
  });

  it('is not there on a plan screen, a lost well or the daily tour', () => {
    const session = job('no');
    expect(canStartOver(session)).toBe(false);
    spudIt(session);
    expect(canStartOver(session)).toBe(true);
    session.tour.mode = 'lost';
    expect(canStartOver(session)).toBe(false);
    const daily = dailyTour(loadSettings(), '2026-12-24');
    spudIt(daily);
    drill(daily, 5);
    expect(canStartOver(daily)).toBe(false);
  });
});
