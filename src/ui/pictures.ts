// Pictures on the career screen's cards (Kelbo, 21 Dec 2026): each rig on
// the Rigs tab, each piece of kit in the Shop and each named hand on the
// Crew tab. The rigs are drawn by the game's own 3D stage at dusk
// (scripts/thumbs.mjs), the kit is rendered in Blender in a matching set
// (tools/blender/pictures/shop.py), and the crew are our Rocketbox hands
// (docs/LOOK.md, "Card pictures" says how to make them again).
//
// Small WebP files, bundled with hashed names, so they never go stale. They
// load lazily as a card scrolls into view, and the service worker keeps
// each one once seen, for offline play. A card with no picture yet simply
// shows none.

import { el } from './dom';
import { hasString, tDynamic } from '../data/strings';

/** Every picture's address, by file name without ".webp" (rig-double, kit-pipeHandler, hand-gord). */
const FILES: Record<string, string> = Object.fromEntries(
  Object.entries(import.meta.glob<string>('./pictures/*.webp', { eager: true, query: '?url', import: 'default' })).map(([path, url]) => [
    path.slice('./pictures/'.length, -'.webp'.length),
    url,
  ]),
);

export type PictureKind = 'rig' | 'kit' | 'hand';

/** The picture's size in the file, pixels (twice what a phone card shows), so the card keeps its shape while it loads. */
const SIZE: Record<PictureKind, { width: number; height: number }> = {
  rig: { width: 640, height: 360 },
  kit: { width: 640, height: 360 },
  hand: { width: 192, height: 192 },
};

/**
 * The picture for a rig id, a kit id or a hand's name, with its words for a
 * screen reader (picture.<kind>.<id> in the string table), or null if there
 * isn't one.
 */
export function picture(kind: PictureKind, id: string): HTMLImageElement | null {
  const src = FILES[`${kind}-${id}`];
  if (!src) return null;
  const key = `picture.${kind}.${id}`;
  return el('img', {
    class: `pic pic--${kind}`,
    src,
    alt: hasString(key) ? tDynamic(key) : '',
    loading: 'lazy',
    decoding: 'async',
    width: String(SIZE[kind].width),
    height: String(SIZE[kind].height),
  });
}
