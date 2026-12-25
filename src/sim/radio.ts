// The crew radio: the sim's way of talking to the player.
//
// The sim never writes text. It posts a call with a string-table key and some
// numbers; the screen turns that into words (src/data/strings/). That keeps
// every player-facing word in one place, ready for voice lines later.
// Pure: no DOM, no clock, no Math.random.

import tuning from '../data/tuning/drilling.json';

/** Who is talking. Each has a voice and a colour on the radio strip. */
export type Speaker = 'toolpush' | 'mudLogger' | 'derrickhand' | 'floorhand' | 'directional' | 'bridge';

/** How urgent a call is: white, amber or red on the strip. */
export type Urgency = 'info' | 'warn' | 'danger';

export interface RadioCall {
  /** Counts up from 1, so the screen can tell a new call from an old one. */
  id: number;
  /** Game second of the tour when it was said. */
  atSeconds: number;
  speaker: Speaker;
  /** String-table key, for example `radio.connection`. */
  key: string;
  /** Numbers and words the line fills in. */
  params: Record<string, number | string>;
  urgency: Urgency;
}

export interface RadioLog {
  calls: RadioCall[];
  nextId: number;
  /** Game second until which each key stays quiet. */
  quietUntil: Record<string, number>;
}

/** How many calls the log keeps. Older ones drop off. */
const KEEP = 30;

export function createRadio(): RadioLog {
  return { calls: [], nextId: 1, quietUntil: {} };
}

/**
 * Posts a call unless the same key spoke too recently. Returns true if it went out.
 * With no `quietSeconds`, a warning is said once and then holds its tongue for
 * as long as the sim keeps asking for it: it can speak again only once the
 * trouble has been gone for cooldownSeconds, or when it turns from a warning
 * into danger. `quietSeconds` makes a call repeat on that beat instead (0
 * means always say it).
 */
export function say(
  log: RadioLog,
  atSeconds: number,
  speaker: Speaker,
  key: string,
  urgency: Urgency,
  params: Record<string, number | string> = {},
  quietSeconds?: number,
): boolean {
  // Danger keeps its own time, so a warning already said can't swallow it.
  const slot = urgency === 'danger' ? `${key}!` : key;
  const until = log.quietUntil[slot];
  const quiet = until !== undefined && atSeconds < until;
  if (!quiet || quietSeconds === undefined) {
    // Danger said is the warning said too, when it eases back.
    log.quietUntil[slot] = log.quietUntil[key] = atSeconds + (quietSeconds ?? tuning.radio.cooldownSeconds);
  }
  if (quiet) return false;
  log.calls.push({ id: log.nextId++, atSeconds, speaker, key, params, urgency });
  if (log.calls.length > KEEP) log.calls.splice(0, log.calls.length - KEEP);
  return true;
}

/** The newest call, if any. */
export function latest(log: RadioLog): RadioCall | undefined {
  return log.calls[log.calls.length - 1];
}
