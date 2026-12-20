// Sundog's company legacy (late-career update, docs/CAREER.md "Company"):
// what a Rig manager can do with money once the rigs are bought. The
// training yard turns out better crews and hands; community sponsorships
// add a little reputation to every well and cushion reputation hits, which
// is what they're for once reputation is at the top (Kelbo's pick, 20 Dec 2026). Both cost every career day, through passDays in career.ts.
//
// Pure: it reads the career and src/data/tuning/career.json `company`.

import careerTuning from '../data/tuning/career.json';
import { rankOf, RANKS, type Career } from './career';

const tuning = careerTuning.company;

export type SponsorId = keyof typeof tuning.sponsors;
export const SPONSORS = Object.keys(tuning.sponsors) as SponsorId[];

/** The company's own record (save version 23). */
export interface Company {
  /** The training yard is built. */
  yard: boolean;
  /** The community sponsorships Sundog keeps, in the order signed. */
  sponsors: SponsorId[];
}

export function newCompany(): Company {
  return { yard: false, sponsors: [] };
}

/** Why the company can't do something. */
export type CompanyRefusal = 'rank' | 'money' | 'owned';

function refusal(career: Career, price: number): CompanyRefusal | null {
  if (RANKS.indexOf(rankOf(career)) < RANKS.indexOf(tuning.rank as Career['rank'])) return 'rank';
  return career.money < price ? 'money' : null;
}

/** Builds the training yard, once. */
export function buildYard(career: Career): Career | CompanyRefusal {
  if (career.company.yard) return 'owned';
  const no = refusal(career, tuning.yard.price);
  if (no) return no;
  return { ...career, money: career.money - tuning.yard.price, company: { ...career.company, yard: true } };
}

/** Signs a sponsorship: nothing up front, a day rate while it runs. It needs a month of that on hand, so it never signs Sundog into the bank line. */
export function sponsor(career: Career, id: SponsorId): Career | CompanyRefusal {
  if (career.company.sponsors.includes(id)) return 'owned';
  const no = refusal(career, tuning.sponsors[id].perDay * 30);
  if (no) return no;
  return { ...career, company: { ...career.company, sponsors: [...career.company.sponsors, id] } };
}

/** Drops a sponsorship: free, and nothing comes back. */
export function dropSponsor(career: Career, id: SponsorId): Career {
  return { ...career, company: { ...career.company, sponsors: career.company.sponsors.filter((s) => s !== id) } };
}

/** What the yard and the sponsorships cost a career day, dollars. */
export function companyPerDay(company: Company): number {
  return (company.yard ? tuning.yard.perDay : 0) + company.sponsors.reduce((sum, id) => sum + tuning.sponsors[id].perDay, 0);
}

/** What the sponsorships add to a well handed over, reputation points (before the taper near the top). */
export function sponsorsGain(company: Company): number {
  return company.sponsors.reduce((sum, id) => sum + tuning.sponsors[id].perWell, 0);
}

/**
 * A reputation change with the sponsorships' cushion: a loss is cut by each
 * one's share (never past all of it), a gain is left alone. Whole points.
 */
export function cushioned(company: Company, change: number): number {
  if (change >= 0) return change;
  const cushion = Math.min(1, company.sponsors.reduce((sum, id) => sum + tuning.sponsors[id].cushion, 0));
  return Math.round(change * (1 - cushion));
}

/** A crew's stars as the yard turns them out: starBonus better, up to 5. */
export function yardStars(company: Company, stars: number): number {
  return company.yard ? Math.min(5, stars + tuning.yard.starBonus) : stars;
}

/** Clean wells together for a star: fewer with the yard. */
export function starAfterWells(company: Company, usual: number): number {
  return company.yard ? Math.min(usual, tuning.yard.starAfterWells) : usual;
}

/** Trust a hand who joins starts with. */
export function joiningTrust(company: Company, usual: number): number {
  return company.yard ? usual + tuning.yard.trustBonus : usual;
}
