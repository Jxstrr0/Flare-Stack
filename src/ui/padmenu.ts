// A gamepad in the menus: the d-pad or left stick moves between buttons, A
// presses, B goes back, the bumpers change tab and the right stick scrolls.
// The cab's own gamepad controls are in controls.ts; main.ts sends each frame
// here instead while a menu or card is up (src/ui/layer.ts).

import { B, stick, type PadReading } from './controls';
import { goBack, nextBox, stops, type Direction } from './layer';
import tuning from '../data/tuning/controls.json';

const T = tuning.menu;

/** Which way the d-pad or left stick is pushed, or null. Pure. */
export function padWay(pad: PadReading): Direction | null {
  const held = (i: number): boolean => pad.buttons[i]?.pressed ?? false;
  const x = pad.axes[0] ?? 0;
  const y = pad.axes[1] ?? 0;
  const sideways = Math.abs(x) > Math.abs(y);
  if (held(B.up) || (!sideways && y < -T.push)) return 'up';
  if (held(B.down) || (!sideways && y > T.push)) return 'down';
  if (held(B.left) || (sideways && x < -T.push)) return 'left';
  if (held(B.right) || (sideways && x > T.push)) return 'right';
  return null;
}

/** Moves a slider one step and tells it, as a drag and a let-go would. False when `at` isn't one. */
function slide(at: Element, way: Direction): boolean {
  if (way !== 'left' && way !== 'right') return false;
  if (at instanceof HTMLInputElement && at.type === 'range') {
    if (way === 'right') at.stepUp();
    else at.stepDown();
    at.dispatchEvent(new Event('input', { bubbles: true }));
    at.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  }
  return false;
}

export interface PadMenu {
  /** One frame of the gamepad in `layer`; `before` is the frame before. */
  frame(layer: HTMLElement, pad: PadReading, before: PadReading | null, dt: number): void;
  /** Lets go of a button held with A (the menu went away). */
  release(): void;
}

export function createPadMenu(): PadMenu {
  let way: Direction | null = null;
  /** Seconds until a held direction moves again. */
  let again = 0;
  let holding: HTMLElement | null = null;

  const release = (): void => {
    holding?.dispatchEvent(new Event('pointerup'));
    holding = null;
  };

  function move(layer: HTMLElement, to: Direction): void {
    // The ring shows where a gamepad is, whatever was used before it (style.css).
    document.documentElement.dataset.pad = 'on';
    const all = stops(layer);
    const at = document.activeElement;
    const on = all.find((e) => e === at);
    if (on && slide(on, to)) return;
    // From nowhere (or the page's title), the first press lands on the first button.
    const next = on ? nextBox(on.getBoundingClientRect(), all.map((e) => e.getBoundingClientRect()), to) : 0;
    const target = all[next];
    if (!target) return;
    target.focus({ preventScroll: true });
    target.scrollIntoView({ block: 'nearest' });
  }

  function press(layer: HTMLElement): void {
    const on = stops(layer).find((e) => e === document.activeElement);
    if (!on) return move(layer, 'down');
    if (on.dataset.hold === 'true' && document.documentElement.dataset.taps !== 'two') {
      holding = on;
      on.dispatchEvent(new Event('pointerdown'));
    } else on.click();
  }

  return {
    release,
    frame(layer, pad, before, dt) {
      const pressed = (i: number): boolean => (pad.buttons[i]?.pressed ?? false) && !(before?.buttons[i]?.pressed ?? false);
      const now = padWay(pad);
      if (now !== way) {
        way = now;
        again = T.repeatDelayS;
        if (now) move(layer, now);
      } else if (now && (again -= dt) <= 0) {
        again = T.repeatS;
        move(layer, now);
      }
      if (holding && !(pad.buttons[B.a]?.pressed ?? false)) release();
      if (pressed(B.a)) press(layer);
      else if (pressed(B.b)) goBack();
      else if (pressed(B.lb) || pressed(B.rb)) {
        const tabs = stops(layer).filter((e) => e.getAttribute('role') === 'tab');
        const chosen = tabs.findIndex((e) => e.getAttribute('aria-selected') === 'true');
        const tab = tabs[(chosen + (pressed(B.rb) ? 1 : -1) + tabs.length) % tabs.length];
        tab?.click();
        tab?.focus();
      }
      const scroll = stick(pad.axes[3], tuning.deadZone);
      if (scroll !== 0) {
        // The box that scrolls: one around the button stood on, else the card's own.
        let box: Element | null = layer.contains(document.activeElement) ? document.activeElement : layer.firstElementChild;
        while (box && box !== layer.parentElement && !(box.scrollHeight > box.clientHeight + 1 && getComputedStyle(box).overflowY !== 'visible')) box = box.parentElement;
        box?.scrollBy({ top: scroll * T.scrollPxPerSecond * dt, behavior: 'instant' });
      }
    },
  };
}
