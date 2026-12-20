// Trying a lost well again (Kelbo, 20 Dec 2026: "add all QOL you think is
// ideal"): the same well on the same seed, so the same rock. A career well
// comes back as a practice run that pays nothing into the career.

import { afterEach, describe, expect, it } from 'vitest';
import { jobBoard } from '../../src/game/career';
import { canRetry, newTour, payCareerWell, retryWell, spud, startCareer, takeOffer } from '../../src/game/session';
import { forgetSavedWells } from '../../src/sim/data';
import { defaultChoices } from '../../src/sim/plan';
import { getWell } from '../../src/sim/tour';
import { buildReport } from '../../src/game/report';
import { settle } from '../../src/game/economy';

afterEach(() => forgetSavedWells());

const lose = (session: ReturnType<typeof newTour>): void => {
  session.tour.mode = 'lost';
  session.tour.lost = { reason: 'openFlow', atSeconds: session.tour.seconds };
};

describe('trying a lost well again', () => {
  it('only offers it on a lost well', () => {
    const session = newTour();
    expect(canRetry(session)).toBe(false);
    session.tour.mode = 'done';
    expect(canRetry(session)).toBe(false);
    lose(session);
    expect(canRetry(session)).toBe(true);
    session.scene = 'done';
    expect(canRetry(session)).toBe(false);
  });

  it('runs a free-play well again on the same rock, as a real run', () => {
    const session = newTour();
    const { wellId, seed, truth } = session.tour;
    lose(session);
    retryWell(session);
    expect(session.tour.wellId).toBe(wellId);
    expect(session.tour.seed).toBe(seed);
    expect(session.tour.truth).toEqual(truth);
    expect(session.tour.mode).not.toBe('lost');
    expect(session.tour.practice).toBe(false);
  });

  it('runs a lost career well again as a practice run on the same plan, kit and crew, and pays nothing', () => {
    const session = newTour();
    session.career = startCareer(session, 'retry');
    takeOffer(session, jobBoard(session.career)[0]!);
    spud(session, { ...defaultChoices(getWell(session.tour.wellId)), contract: 'footage' });
    const { wellId, seed, plan, kit, truth } = session.tour;
    lose(session);
    expect(payCareerWell(session)).not.toBeNull();
    const career = JSON.stringify(session.career);
    retryWell(session);
    expect(session.tour).toMatchObject({ wellId, seed, practice: true, kit });
    expect(session.tour.plan.contract).toBe(plan.contract);
    expect(session.tour.truth).toEqual(truth);
    expect(session.planning).toBe(true);
    // Spud on the plan screen keeps it a practice run.
    spud(session, { ...defaultChoices(getWell(wellId)), contract: 'daywork' });
    expect(session.tour.practice).toBe(true);
    session.tour.mode = 'done';
    expect(payCareerWell(session)).toBeNull();
    expect(JSON.stringify(session.career)).toBe(career);
    expect(buildReport(session.tour, settle(session.tour)).practice).toBe(true);
    // Lost again, it can be tried again, still as practice.
    lose(session);
    retryWell(session);
    expect(session.tour.practice).toBe(true);
  });
});
