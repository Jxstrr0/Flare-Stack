// What's on top: the start screen, a card, or nothing but the cab. Escape and
// a gamepad use it, so both work the same way on every menu in the game
// without each menu knowing about them.
//
// A card's way out is marked data-back on its own Back, Close or Resume
// button; going back is a tap on it.

/** The menu or card over the middle of the screen, or null when the cab is in play. */
export function topLayer(): HTMLElement | null {
  const at = document.elementFromPoint(window.innerWidth / 2, window.innerHeight / 2);
  return at?.closest<HTMLElement>('.title, .photo, [aria-modal="true"]') ?? null;
}

const shows = (e: HTMLElement): boolean => e.getClientRects().length > 0;

/** Taps the top card's way out. False when it has none (the start screen, an incident card). */
export function goBack(): boolean {
  const back = [...(topLayer()?.querySelectorAll<HTMLElement>('[data-back]') ?? [])].find(shows);
  back?.click();
  return back !== undefined;
}

/** Everything in a layer that a gamepad can stand on. */
export function stops(layer: HTMLElement): HTMLElement[] {
  const all = layer.querySelectorAll<HTMLElement>('button:not(:disabled), a[href], input:not(:disabled), select, textarea, summary, [role="slider"]');
  return [...all].filter(shows);
}

export type Direction = 'up' | 'down' | 'left' | 'right';
export type Box = Pick<DOMRect, 'left' | 'right' | 'top' | 'bottom'>;

/** How much being off to one side counts against a choice, next to being further on. */
const SIDE_WEIGHT = 3;

/**
 * The box to move to from `from`, or -1 when nothing lies that way: the
 * nearest one ahead, with one straight ahead beating one off to the side. Pure.
 */
export function nextBox(from: Box, boxes: readonly Box[], way: Direction): number {
  const upright = way === 'up' || way === 'down';
  const forward = way === 'down' || way === 'right';
  // The edges along the way we're going, and across it.
  const [near, far] = upright ? (['top', 'bottom'] as const) : (['left', 'right'] as const);
  const [side, other] = upright ? (['left', 'right'] as const) : (['top', 'bottom'] as const);
  let best = -1;
  let bestCost = Infinity;
  boxes.forEach((box, i) => {
    const middle = (b: Box): number => (b[near] + b[far]) / 2;
    const on = forward ? middle(box) - middle(from) : middle(from) - middle(box);
    if (on <= 1) return;
    const gap = Math.max(0, forward ? box[near] - from[far] : from[near] - box[far]);
    // Nothing off to the side when the two overlap across the way.
    const aside = Math.max(0, box[side] - from[other], from[side] - box[other]);
    const cost = gap + aside * SIDE_WEIGHT + on / 1000;
    if (cost < bestCost) [best, bestCost] = [i, cost];
  });
  return best;
}
