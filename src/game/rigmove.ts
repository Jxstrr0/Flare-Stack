// Rig move day, the game's side (docs/MOVE.md): whether the rig's move to a
// career well plays as it spuds, and how much of it. The scene itself is in
// src/render/move/. Nothing here touches the tour, the money or the clock.

import { getWell } from '../sim/tour';
import type { MoveKind } from '../render/move/plan';
import type { Session } from './session';

/** The moves this player has watched in full, player-wide (not in the save). */
export const MOVES_KEY = 'flarestack.moves.v1';

export interface MoveDue {
  kind: MoveKind;
  /** The rig walks across its pad instead of taking to the road. */
  pad: boolean;
  /** What to remember once a full one has started: this rig, in this region. */
  id: string;
}

/**
 * The move to play before the tour's well, or null for none. The whole move
 * the first time a rig goes to work in a region (and the first time it walks
 * a pad there); the short one from then on, so it isn't a chore.
 */
export function moveDue(session: Session, seen: readonly string[]): MoveDue | null {
  if (!session.career || !session.settings.rigMoves || (session.scene && session.scene !== 'rigMove')) return null;
  const well = getWell(session.tour.wellId);
  // A pad's first well is trucked to; the rig walks to the rest.
  const pad = (session.career.pad?.done ?? 0) > 0;
  const id = [well.rig, well.region, ...(pad ? ['pad'] : [])].join('.');
  return { kind: seen.includes(id) ? 'short' : 'full', pad, id };
}

export function movesSeen(storage: Storage | null): string[] {
  try {
    const seen: unknown = JSON.parse(storage?.getItem(MOVES_KEY) ?? '[]');
    return Array.isArray(seen) ? seen.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function rememberMove(storage: Storage | null, id: string): void {
  try {
    storage?.setItem(MOVES_KEY, JSON.stringify([...new Set([...movesSeen(storage), id])]));
  } catch {
    // Storage full or blocked: the whole move plays again next time.
  }
}
