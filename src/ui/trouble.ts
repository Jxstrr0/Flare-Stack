// The card for when the game itself breaks: it couldn't start, or every frame
// is failing. Without it the player sees a blank page or a frozen cab and has
// no idea that the tour is safe and a reload usually fixes it.

import { t } from '../data/strings';
import { el } from './dom';

/** This many bad frames in a row (about a second) is a stuck game, not a hiccup. */
const STUCK_FRAMES = 60;

let shown = false;

/** Shows the card, once. `start` when the game never got going. */
export function showTrouble(start: boolean): void {
  if (shown) return;
  shown = true;
  const reload = el('button', { class: 'update-bar__button', type: 'button' }, [t('update.reload')]);
  reload.addEventListener('click', () => location.reload());
  document.body.append(
    el('div', { class: 'update-bar', role: 'alert' }, [el('span', {}, [t(start ? 'trouble.start' : 'trouble.stuck')]), reload]),
  );
}

/**
 * Wraps the frame function. One bad frame is let go (the browser logs it, as
 * before); a long run of them with no good one between calls `stuck`, once.
 */
export function watchFrames(frame: (now: number) => void, stuck: () => void): (now: number) => void {
  let bad = 0;
  return (now) => {
    // Counted before the frame runs, so one that throws stays counted.
    if (++bad > STUCK_FRAMES) {
      bad = -Infinity;
      stuck();
    }
    frame(now);
    bad = bad === -Infinity ? bad : 0;
  };
}
