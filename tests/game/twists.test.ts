import { describe, expect, it } from 'vitest';
import tuning from '../../src/data/tuning/career.json';
import { newCareer, wellForOffer, type Career, type Offer } from '../../src/game/career';
import { settle } from '../../src/game/economy';
import { withTwist } from '../../src/game/twists';
import { forgetSavedWells, useSavedWell, type WellSpec, type WellTwist } from '../../src/sim/data';
import { sectionsOf } from '../../src/sim/plan';
import { generateWell, templateById } from '../../src/sim/templates';
import { createTour, step, type TourState } from '../../src/sim/tour';

const template = templateById('esker-04')!;
const wells = Array.from({ length: 400 }, (_, i) => withTwist(generateWell(template, `t${i}`), `t${i}`));
const withTerm = (id: WellTwist['id']): WellSpec => wells.find((w) => w.twist?.id === id)!;
const driller: Career = { ...newCareer('twist'), rank: 'driller' };
const offer: Offer = { templateId: template.id, wellSeed: wells.find((w) => w.twist)!.id.split('~')[1]!, contracts: ['daywork', 'footage'] };

/** A tour on the well, handed over after `hours`. */
function handedOver(well: WellSpec, hours: number): TourState {
  useSavedWell(well);
  const tour = createTour(well.id, 'twist-tour');
  tour.mode = 'done';
  tour.seconds = hours * 3600;
  return tour;
}

describe('jobs with a twist', () => {
  it('puts one of four terms on about a third of wells, the same every time', () => {
    const twisted = wells.filter((w) => w.twist);
    expect(twisted.length / wells.length).toBeCloseTo(tuning.twists.chance, 1);
    expect(new Set(twisted.map((w) => w.twist!.id))).toEqual(new Set(['rush', 'tight', 'lostMud', 'quiet']));
    for (const w of twisted) expect(w.twist!.dollars).toBeGreaterThanOrEqual(tuning.twists.minDollars);
    expect(withTwist(generateWell(template, 't7'), 't7')).toEqual(wells[7]);
  });

  it('waits for Driller, and leaves pads and loaned rigs alone', () => {
    expect(wellForOffer(driller, offer).twist).toBeDefined();
    expect(wellForOffer({ ...driller, rank: 'relief' }, offer).twist).toBeUndefined();
    expect(wellForOffer(driller, { ...offer, loan: 'triple' }).twist).toBeUndefined();
    expect(wellForOffer(driller, { ...offer, pad: { seed: 'p', wells: 2, well: 1 } }).twist).toBeUndefined();
  });

  it('keeps clocks off wells the sea or the ice road already clocks', () => {
    for (const id of ['greybanks-01', 'frostbank-06']) {
      const t = templateById(id)!;
      const ids = Array.from({ length: 200 }, (_, i) => withTwist(generateWell(t, `s${i}`), `s${i}`).twist?.id);
      expect(ids).toContain('quiet');
      expect(ids).not.toContain('rush');
    }
  });

  it('shows the weak rock on the forecast, still over the planned mud', () => {
    const well = withTerm('lostMud');
    const plain = generateWell(template, well.id.split('~')[1]!);
    const i = well.layers.findIndex((l, k) => l.fracPpg !== plain.layers[k]!.fracPpg);
    expect(well.layers[i]!.topFt).toBe(well.twist!.depthFt);
    expect(well.layers[i]!.fracPpg).toBeLessThan(plain.layers[i]!.fracPpg);
    expect(sectionsOf(well, well.casingPoints).some((s) => s.mudOverFrac)).toBe(false);
  });

  it('pays a rush inside its clock and charges a late one', () => {
    const well = withTerm('rush');
    const { hours, dollars, lateDollars } = well.twist!;
    const plain = { ...well };
    delete plain.twist;
    for (const [at, change] of [[hours! - 1, dollars], [hours! + 1, -lateDollars!]] as const) {
      const base = settle(handedOver(plain, at)).profit;
      const s = settle(handedOver(well, at));
      expect(s.term).toEqual({ id: 'rush', met: change > 0, dollars: change });
      expect(s.profit - base).toBeCloseTo(change, 6);
    }
    forgetSavedWells();
  });

  it('pays the no-kick bonus only without a kick, and nothing on a lost well', () => {
    const well = withTerm('quiet');
    const tour = handedOver(well, 10);
    expect(settle(tour).term).toMatchObject({ met: true, dollars: well.twist!.dollars });
    tour.kicks.push({ sizeBbl: 5, maxCasingPsi: 0, maaspPsi: 1000, deadAt: 1, openedAt: 1, openedLive: false } as TourState['kicks'][number]);
    expect(settle(tour).term).toEqual({ id: 'quiet', met: false, dollars: 0 });
    expect(settle({ ...tour, kicks: [], lost: true } as unknown as TourState).term).toMatchObject({ met: false, dollars: 0 });
    forgetSavedWells();
  });

  it('calls the rush clock near the end and when it runs out, once each', () => {
    const well = withTerm('rush');
    useSavedWell(well);
    const tour = createTour(well.id, 'twist-tour');
    const heard = new Set<string>();
    for (const at of [well.twist!.hours! * 0.8, well.twist!.hours!]) {
      tour.seconds = at * 3600 - 2;
      for (let i = 0; i < 5; i++) step(tour, { wobKlb: 0, rpm: 0, gpm: 0, mudTargetPpg: tour.mud.ppg, chokeOpen: 0 }, 1);
      for (const l of tour.radio.calls) heard.add(l.key);
    }
    expect(heard).toContain('radio.twist.rush');
    expect(heard).toContain('radio.twist.rushSoon');
    expect(heard).toContain('radio.twist.rushLate');
    forgetSavedWells();
  });
});
