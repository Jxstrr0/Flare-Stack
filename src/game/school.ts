// Kill school (Kelbo's pick PD, 21 Dec 2026): short kicks to practise on, from
// the start screen, two to five minutes each, with a medal and a best time.
//
// Each kick is a small well of its own in src/data/tuning/school.json, rock
// exactly as written and the same seed every time, so a better time is a
// better kill and not better luck. The well is played up to its opening
// moment before the player gets it:
//
//   drilling   a little above the sand: spot the kick yourself
//   flow       a flow check just saw flow: shut in and kill it
//   sheet      shut in, pressures read, the kill sheet up: kill it
//
// It's over when the well is dead (or lost, or drilled to TD with no kick
// taken care of). Bronze is a dead well; silver is a kill with no write-up
// (kickGrade); gold is silver inside the kick's gold time, in played seconds.
//
// A school run is never saved: main.ts keeps the player's own tour and hands
// it back after. Only the best medal and time stay on this phone
// (localStorage flarestack.school.v1).

import tuning from '../data/tuning/school.json';
import { useSavedWell, type WellSpec } from '../sim/data';
import { setAssists } from '../sim/assists';
import { kickGrade } from '../sim/kill';
import { act, createTour, step, type Inputs, type TourState } from '../sim/tour';
import { positionsFor, type Session, type Settings } from './session';
import { createTips } from './tips';

export type SchoolId = 'easy' | 'gas' | 'spot' | 'tight' | 'deep';
export type Medal = 'gold' | 'silver' | 'bronze';

interface SchoolKick {
  id: SchoolId;
  opens: 'drilling' | 'flow' | 'sheet';
  goldSeconds: number;
  well: WellSpec;
}

/** The kicks, easiest first. */
export const SCHOOL = tuning.scenarios as SchoolKick[];

/** What session.scene says on a school run, so nothing of it is saved (session.ts). */
export const SCHOOL_SCENE = 'school';

/** Faders at the usual drilling settings, on the well's own mud. */
function drilling(well: WellSpec): Inputs {
  return { wobKlb: 35, rpm: 170, gpm: 850, mudTargetPpg: well.startMudPpg, chokeOpen: 0 };
}

/** Plays the tour on, a game second a step, until `done` (or for a day, which no kick here comes near). */
function playUntil(tour: TourState, inputs: Inputs, done: () => boolean): void {
  for (let i = 0; i < 86_400 && !done(); i++) step(tour, inputs, 1);
}

/** The kick's tour, played up to its opening moment, and the faders to hand over. */
export function schoolTour(id: SchoolId): { tour: TourState; inputs: Inputs } {
  const kick = SCHOOL.find((k) => k.id === id) as SchoolKick;
  useSavedWell(kick.well);
  const tour = createTour(kick.well.id, SCHOOL_SCENE);
  const drill = drilling(kick.well);
  if (kick.opens === 'drilling') return { tour, inputs: drill };
  const still = { ...drill, wobKlb: 0, rpm: 0, gpm: 0 };
  const sand = kick.well.layers.find((l) => l.cPerm > 0)?.topFt ?? 0;
  playUntil(tour, drill, () => tour.mode === 'drilling' && tour.holeDepthFt >= sand + tuning.intoSandFt);
  act(tour, 'flowCheck');
  playUntil(tour, still, () => tour.mode !== 'flowCheck');
  if (kick.opens === 'sheet') {
    act(tour, 'shutIn');
    playUntil(tour, still, () => tour.killSheet !== null);
  }
  return { tour, inputs: still };
}

/** A school run, ready to play. */
export function schoolSession(id: SchoolId, settings: Settings): Session {
  const { tour, inputs } = schoolTour(id);
  setAssists(tour, settings.assists);
  return {
    tour,
    career: null,
    faders: positionsFor(tour, inputs),
    settings: { ...settings, speed: 'normal', view: tour.killSheet ? 'kill' : 'rig' },
    guide: null,
    tips: createTips(tour),
    planning: false,
    scene: SCHOOL_SCENE,
  };
}

/** How a run came out; no medal when the well was lost or the kick was never killed. */
export interface SchoolResult {
  id: SchoolId;
  medal: Medal | null;
  /** Played seconds, start to dead. */
  seconds: number;
  /** Why it isn't a better medal: lost, missed (drilled on to TD), or written up; null when time is all that's left. */
  fault: 'lost' | 'missed' | 'writeUp' | null;
  assisted: boolean;
}

/** The result once the run is over, or null while it's still on. */
export function schoolResult(id: SchoolId, tour: TourState, seconds: number): SchoolResult | null {
  const base = { id, seconds: Math.round(seconds), assisted: tour.assistedEver };
  if (tour.mode === 'lost') return { ...base, medal: null, fault: 'lost' };
  if (tour.mode === 'td' || tour.mode === 'done') return { ...base, medal: null, fault: 'missed' };
  if (tour.mode !== 'shutIn' || tour.kill?.phase !== 'dead') return null;
  if (tour.kicks.some((k) => kickGrade(k) === 'writeUp')) return { ...base, medal: 'bronze', fault: 'writeUp' };
  const gold = (SCHOOL.find((k) => k.id === id) as SchoolKick).goldSeconds;
  return { ...base, medal: base.seconds <= gold ? 'gold' : 'silver', fault: null };
}

// ------------------------------------------------------------------ record

/** The best run of each kick: medal first, then time. */
export type SchoolRecord = Partial<Record<SchoolId, { medal: Medal; seconds: number; assisted: boolean }>>;

const RANK: Record<Medal, number> = { gold: 3, silver: 2, bronze: 1 };

/** The record with a run added, if it's the kick's best so far. */
export function addRun(record: SchoolRecord, run: SchoolResult): SchoolRecord {
  if (!run.medal) return record;
  const old = record[run.id];
  if (old && (RANK[old.medal] > RANK[run.medal] || (old.medal === run.medal && old.seconds <= run.seconds))) return record;
  return { ...record, [run.id]: { medal: run.medal, seconds: run.seconds, assisted: run.assisted } };
}

/** Keeps only what a record should hold: junk in storage is dropped. */
export function cleanSchoolRecord(raw: unknown): SchoolRecord {
  const out: SchoolRecord = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const { id } of SCHOOL) {
    const r = (raw as Record<string, unknown>)[id] as { medal?: unknown; seconds?: unknown; assisted?: unknown } | undefined;
    if (r && typeof r.seconds === 'number' && Number.isFinite(r.seconds) && typeof r.medal === 'string' && r.medal in RANK) {
      out[id] = { medal: r.medal as Medal, seconds: r.seconds, assisted: r.assisted === true };
    }
  }
  return out;
}

const SCHOOL_KEY = 'flarestack.school.v1';

export function loadSchoolRecord(): SchoolRecord {
  try {
    return cleanSchoolRecord(JSON.parse(localStorage.getItem(SCHOOL_KEY) ?? 'null'));
  } catch {
    return {};
  }
}

export function saveSchoolRecord(record: SchoolRecord): void {
  try {
    localStorage.setItem(SCHOOL_KEY, JSON.stringify(record));
  } catch {
    // Storage full or blocked: carry on without it.
  }
}
