// Crew personalities (milestone 12, docs/rules/CREW.md; Kelbo, 19 Dec 2026:
// "named hands who remember your record, may quit after a bad incident").
// Sundog's four named hands (docs/VOICES.md) each keep a trust in the
// driller that moves with every well, show it as a word and a line on the
// radio, and may quit after a lost-time incident or a lost well when trust
// is low. Nobody is ever hurt on screen. Pure: the career's seed draws the
// rolls, so the same career always plays out the same.

import tuning from '../data/tuning/hands.json';
import crews from '../data/voice/crews.json';
import type { CrewTrait } from '../sim/crew';
import type { CrewTask, Incident } from '../sim/incidents';
import { Rng } from '../sim/rng';
import type { CareerWell } from './career';

export const ROLES = ['toolpush', 'mudLogger', 'derrickhand', 'floorhand'] as const;
export type Role = (typeof ROLES)[number];

/** Each first hand's one trait (section 1). A new hand has none. */
export type Trait = CrewTrait;
const FIRST: Record<Role, { name: string; trait: Trait }> = {
  toolpush: { name: 'gord', trait: 'steady' },
  mudLogger: { name: 'noor', trait: 'sharp' },
  derrickhand: { name: 'shay', trait: 'feel' },
  floorhand: { name: 'mitch', trait: 'keen' },
};
/** New hands by role, in the order they join (names in the string table, hand.<name>). */
const NEW_HANDS: Record<Role, readonly string[]> = {
  toolpush: [],
  mudLogger: ['priya', 'rowan', 'farah'],
  derrickhand: ['kurt', 'lena', 'amos'],
  floorhand: ['tomas', 'jess', 'wade'],
};

export interface Hand {
  role: Role;
  /** String table key part: hand.<name>. */
  name: string;
  trait: Trait | null;
  /** 0 to 100. */
  trust: number;
  /** Career day they joined. */
  joined: number;
}

export interface Hands {
  crew: Hand[];
  /** Hands who quit, with the career day they went. */
  movedOn: { role: Role; name: string; day: number }[];
}

/** The four named hands at the start of a career, or for an older save. */
export function firstHands(): Hands {
  return { crew: ROLES.map((role) => ({ role, name: FIRST[role].name, trait: FIRST[role].trait, trust: tuning.start, joined: 0 })), movedOn: [] };
}

/**
 * Which recorded cast speaks for each role (docs/VOICES.md, crews): the
 * crew's own (0 is Sundog's first crew, 1 and 2 crews B and C), moved on one
 * for every hand who has quit in that role, so a new hand never sounds like
 * the one they replaced.
 */
export function handVoices(crewSet: number, hands: Hands): Record<Role, number> {
  const casts = 1 + crews.sets.length;
  const voices = Object.fromEntries(ROLES.map((role) => [role, crewSet % casts])) as Record<Role, number>;
  for (const m of hands.movedOn) voices[m.role] = (voices[m.role] + 1) % casts;
  return voices;
}

/** What a well did, as the hands see it. */
export interface WellForHands {
  handedOver: boolean;
  /** The well was lost (a blowout). Left out, any well not handed over counts as lost; a suspended Frostbank well is neither. */
  lost?: boolean;
  kicksKilledCleanly: number;
  nearMisses: number;
  /** The crew task of each recordable and each lost-time incident (null where it isn't known). */
  recordables: (CrewTask | null)[];
  lostTime: (CrewTask | null)[];
  h2sExposures: number;
}

export type TrustWord = 'wary' | 'steady' | 'trusts';

export function trustWord(trust: number): TrustWord {
  return trust < tuning.wary ? 'wary' : trust >= tuning.trusts ? 'trusts' : 'steady';
}

/** True while a hand's trait is working (keen always is). */
export function traitWorks(hand: Hand): boolean {
  return hand.trait === 'keen' || (hand.trait !== null && hand.trust >= tuning.traitFrom);
}

const clamp = (x: number): number => Math.min(100, Math.max(0, Math.round(x)));
const roleOf = (task: CrewTask | null): Role | null => (task === null ? null : (tuning.taskRole as Record<CrewTask, Role>)[task]);

/** How one well moves one hand's trust (section 2). */
export function trustChange(hand: Hand, well: WellForHands): number {
  const t = tuning.trust;
  let d = 0;
  const clean = well.handedOver && well.recordables.length === 0 && well.lostTime.length === 0 && well.h2sExposures === 0;
  if (clean) d += t.cleanWell;
  d += t.kickKilled * well.kicksKilledCleanly + t.nearMiss * well.nearMisses + t.h2sExposure * well.h2sExposures;
  for (const task of well.recordables) d += t.recordable + (roleOf(task) === hand.role ? t.recordableOwn : 0);
  for (const task of well.lostTime) d += t.lostTime + (roleOf(task) === hand.role ? t.lostTimeOwn : 0);
  if (well.lost ?? !well.handedOver) d += t.wellLost;
  return d;
}

export interface HandsChange {
  hands: Hands;
  /** The hands who quit after this well, and who took their places. */
  quit: { role: Role; name: string; replacedBy: string }[];
}

/**
 * The crew after a well: trust moves, and after a lost-time incident or a
 * lost well a hand under quitUnder may quit (never the toolpush). The roll
 * comes from the career's seed and well count. A hand who joins starts at
 * newStart trust (more with the training yard, src/game/company.ts).
 */
export function afterWell(hands: Hands, well: WellForHands, seed: string, wellCount: number, day: number, newStart = tuning.newStart): HandsChange {
  const crew = hands.crew.map((h) => ({ ...h, trust: clamp(h.trust + trustChange(h, well)) }));
  const quit: HandsChange['quit'] = [];
  const movedOn = [...hands.movedOn];
  const bad = well.lostTime.length > 0 || (well.lost ?? !well.handedOver);
  if (bad) {
    const rng = Rng.fromSeed(`${seed}:${wellCount}:hands`);
    crew.forEach((h, i) => {
      // Every hand rolls, so one hand's roll never changes another's.
      const roll = rng.next();
      if (tuning.neverQuits.includes(h.role) || h.trust >= tuning.quitUnder || roll >= tuning.quitChance) return;
      const gone = movedOn.filter((m) => m.role === h.role).length;
      const next = NEW_HANDS[h.role][gone % NEW_HANDS[h.role].length] ?? h.name;
      movedOn.push({ role: h.role, name: h.name, day });
      quit.push({ role: h.role, name: h.name, replacedBy: next });
      crew[i] = { role: h.role, name: next, trait: null, trust: newStart, joined: day };
    });
  }
  return { hands: { crew, movedOn }, quit };
}

/** How the player's last well went, as the hands talk about it: the worst thing first. */
export type LastWell = 'first' | 'lost' | 'hurt' | 'legend' | 'kick' | 'broke' | 'clean';

/** How many lines each role has for each kind of last well (string table, hand.say.<role>.<kind>.<n>). */
export const HAND_LINES: Record<LastWell, number> = { first: 1, lost: 2, hurt: 2, legend: 1, kick: 2, broke: 1, clean: 3 };

/** The last well in the career log the player drilled, as the hands talk about it. */
export function lastWellFor(log: readonly CareerWell[]): LastWell {
  const last = log.filter((w) => !w.offScreen).at(-1);
  if (!last) return 'first';
  if (last.outcome === 'lost') return 'lost';
  if (last.recordables > 0 || last.lostTime > 0) return 'hurt';
  if (last.outcome === 'handedOver' && last.wellId.startsWith('legend-')) return 'legend';
  if ((last.kicksKilled ?? 0) > 0) return 'kick';
  return last.profit < 0 ? 'broke' : 'clean';
}

/**
 * Which line a hand says between wells (section 2), as a string table key:
 * their role's own line for how the last well went, and after a clean one,
 * for how much they trust the driller. The well count picks which, so it varies.
 */
export function lineFor(hand: Hand, log: readonly CareerWell[]): string {
  const last = lastWellFor(log);
  const kind = last === 'clean' ? `clean.${trustWord(hand.trust)}` : last;
  return `hand.say.${hand.role}.${kind}.${(log.length % HAND_LINES[last]) + 1}`;
}

/** The traits working this well, for the tour (tour.crew.traits). */
export function workingTraits(hands: Hands): CrewTrait[] {
  return hands.crew.filter(traitWorks).map((h) => h.trait as CrewTrait);
}

/**
 * A well as the hands see it, from its incidents. An H2S exposure counts as
 * an exposure, not a second recordable as well.
 */
export function wellForHands(handedOver: boolean, lost: boolean, kicksKilledCleanly: number, incidents: readonly Pick<Incident, 'kind' | 'task' | 'what'>[]): WellForHands {
  const gas = (i: Pick<Incident, 'what'>): boolean => i.what === 'gasExposure';
  return {
    handedOver,
    lost,
    kicksKilledCleanly,
    nearMisses: incidents.filter((i) => i.kind === 'nearMiss').length,
    recordables: incidents.filter((i) => i.kind === 'recordable' && !gas(i)).map((i) => i.task),
    lostTime: incidents.filter((i) => i.kind === 'lostTime').map((i) => i.task),
    h2sExposures: incidents.filter(gas).length,
  };
}

/** A save's hands, checked: anything unreadable starts over with the four named hands. */
export function cleanHands(raw: unknown): Hands {
  if (!raw || typeof raw !== 'object') return firstHands();
  const r = raw as Partial<Hands>;
  if (!Array.isArray(r.crew) || r.crew.length !== ROLES.length) return firstHands();
  const crew = ROLES.map((role) => {
    const h = (r.crew as Partial<Hand>[]).find((x) => x?.role === role);
    if (!h || typeof h.name !== 'string' || typeof h.trust !== 'number') return null;
    return { role, name: h.name, trait: (h.trait ?? null) as Trait | null, trust: clamp(h.trust), joined: typeof h.joined === 'number' ? h.joined : 0 };
  });
  if (crew.some((h) => h === null)) return firstHands();
  const movedOn = Array.isArray(r.movedOn) ? r.movedOn.filter((m) => m && typeof m.name === 'string' && ROLES.includes(m.role)) : [];
  return { crew: crew as Hand[], movedOn };
}
