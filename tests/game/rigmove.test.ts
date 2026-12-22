// Rig move day (docs/MOVE.md): which wells open with the rig moving in, and how much of it plays.

import { afterEach, describe, expect, it } from 'vitest';
import { newCareer } from '../../src/game/career';
import { MOVES_KEY, moveDue, movesSeen, rememberMove } from '../../src/game/rigmove';
import { newTour, type Session } from '../../src/game/session';
import { forgetSavedWells, useSavedWell } from '../../src/sim/data';
import { generateWell, templateById } from '../../src/sim/templates';
import { createTour } from '../../src/sim/tour';

afterEach(() => forgetSavedWells());

function onWell(template: string, padDone: number | null = null): Session {
  const session = newTour(); // forgets any saved well, so it goes first
  useSavedWell({ ...generateWell(templateById(template)!, 'move'), id: 'move-well' });
  const pad = padDone === null ? null : { templateId: template, seed: 'move', wells: 3, done: padDone };
  return { ...session, career: { ...newCareer('move'), pad }, tour: createTour('move-well', 'move') };
}

function storage(): Storage {
  const held = new Map<string, string>();
  return { getItem: (k: string) => held.get(k) ?? null, setItem: (k: string, v: string) => void held.set(k, v) } as unknown as Storage;
}

describe('the move to a well', () => {
  it('plays whole the first time a rig works in a region, then short', () => {
    const first = moveDue(onWell('esker-01'), [])!;
    expect(first).toEqual({ kind: 'full', pad: false, id: 'single.esker' });
    expect(moveDue(onWell('esker-01'), [first.id])!.kind).toBe('short');
    // A new rig, or the same one somewhere new, is worth the whole move again.
    expect(moveDue(onWell('esker-06'), [first.id])!.kind).toBe('full');
    expect(moveDue(onWell('coldspring-01'), [first.id])!.kind).toBe('full');
  });

  it('trucks to a pad and walks to the rest of its wells', () => {
    expect(moveDue(onWell('fireweed-05', 0), [])).toMatchObject({ pad: false, id: 'triple.fireweed' });
    expect(moveDue(onWell('fireweed-05', 1), ['triple.fireweed'])).toEqual({ kind: 'full', pad: true, id: 'triple.fireweed.pad' });
    expect(moveDue(onWell('fireweed-05', 2), ['triple.fireweed.pad'])!.kind).toBe('short');
  });

  it('never plays off the career, in a test scene or with the switch off', () => {
    const s = onWell('esker-01');
    expect(moveDue({ ...s, career: null }, [])).toBeNull();
    expect(moveDue({ ...s, scene: 'fleet' }, [])).toBeNull();
    expect(moveDue({ ...s, settings: { ...s.settings, rigMoves: false } }, [])).toBeNull();
  });
});

describe('remembering what has been watched', () => {
  it('keeps each move once', () => {
    const box = storage();
    rememberMove(box, 'single.esker');
    rememberMove(box, 'single.esker');
    rememberMove(box, 'jackup.greyBanks');
    expect(movesSeen(box)).toEqual(['single.esker', 'jackup.greyBanks']);
  });

  it('starts again from junk, and does without storage', () => {
    const box = storage();
    box.setItem(MOVES_KEY, '{"no":1}');
    expect(movesSeen(box)).toEqual([]);
    box.setItem(MOVES_KEY, 'not json');
    expect(movesSeen(box)).toEqual([]);
    expect(movesSeen(null)).toEqual([]);
    expect(() => rememberMove(null, 'x')).not.toThrow();
  });
});
