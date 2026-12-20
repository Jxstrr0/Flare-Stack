// Small bits of life for the menus (Kelbo, 20 Dec 2026: "add some flair and
// life into the menus and UI"). Most of the motion is CSS (the "Menu flair"
// block at the end of style.css); this file holds the one piece CSS can't do:
// numbers that count up to their new value, such as the profit on the well
// report or the money on the career screen.
//
// With reduce motion turned on, numbers simply change, as they always did.

import { setText } from './dom';

/** True when the player's device asks for reduced motion (false where there is no window, as in tests). */
function reducedMotion(): boolean {
  return typeof matchMedia !== 'function' || matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** How long a count takes, ms. Short enough never to hold the player up. */
const COUNT_MS = 650;

/** The first run of digits in a reading, with its commas and decimals: "$5,125" -> "5,125". */
const NUMBER = /\d[\d,]*(?:\.\d+)?/;

interface Counting {
  /** The number the element last settled on, to count on from next time. */
  value: number | null;
  /** The animation frame running, if any. */
  frame: number;
}
const counting = new WeakMap<HTMLElement, Counting>();

/** The number in a reading, or null when it has none. "-$2,000" gives 2000: the sign stays in the words around it. */
function numberIn(text: string): { value: number; at: number; length: number; decimals: number } | null {
  const m = NUMBER.exec(text);
  if (!m) return null;
  const digits = m[0];
  const dot = digits.indexOf('.');
  return {
    value: Number(digits.replace(/,/g, '')),
    at: m.index,
    length: digits.length,
    decimals: dot < 0 ? 0 : digits.length - dot - 1,
  };
}

/**
 * Sets a reading's text, counting its number up (or down) to the new value.
 * `from` is where to start; leave it out to count on from the number the
 * element showed last (the first time, the text is simply set). The words
 * round the number ("$", "ft") stay as they are in the new text.
 */
export function countTo(node: HTMLElement, text: string, from?: number): void {
  const state = counting.get(node) ?? { value: null, frame: 0 };
  counting.set(node, state);
  cancelAnimationFrame(state.frame);
  const target = numberIn(text);
  const start = from ?? state.value;
  state.value = target?.value ?? null;
  if (!target || start === null || start === target.value || reducedMotion()) {
    setText(node, text);
    return;
  }
  const before = text.slice(0, target.at);
  const after = text.slice(target.at + target.length);
  const format = new Intl.NumberFormat('en-CA', {
    minimumFractionDigits: target.decimals,
    maximumFractionDigits: target.decimals,
  });
  const began = performance.now();
  const step = (now: number): void => {
    const p = Math.min(1, (now - began) / COUNT_MS);
    if (p >= 1) {
      setText(node, text);
      return;
    }
    // Ease out: quick at first, settling gently on the value.
    const eased = 1 - (1 - p) ** 3;
    setText(node, before + format.format(start + (target.value - start) * eased) + after);
    state.frame = requestAnimationFrame(step);
  };
  state.frame = requestAnimationFrame(step);
}
