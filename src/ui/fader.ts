// A vertical console fader, thumb-sized.
//
// Drag anywhere on the track (the thumb jumps to the finger), or use the
// keyboard: arrows step, Page Up and Page Down take big steps, Home and End
// go to the ends. Screen readers hear it as a slider with its value.
//
// Tactile faders (Kelbo, 21 Dec 2026), for moving one or two ticks:
// - Detents: a drag clicks into whole steps (the same steps the arrow keys
//   take), and each step crossed calls onDetent (the screen buzzes the phone
//   and plays a soft click).
// - Precision drag: slide the finger sideways off the track while dragging
//   and the same movement moves the fader a quarter as far (controls.json
//   fineScale). Back over the track, it moves one to one again.
// - Nudge buttons: − and + under the track, one step a tap, repeating while
//   held. CSS shows them only where each gets a full tap target (gloves mode
//   or a wide screen).

import controls from '../data/tuning/controls.json';
import { el, setAttr, setData, setText } from './dom';

const T = controls.fader;

export interface FaderOptions {
  id: string;
  /** Short label under the fader. */
  label: string;
  /** Long label for screen readers. */
  longLabel: string;
  /** Start position, 0 (bottom) to 1 (top). */
  value: number;
  /** Steps across the travel: per arrow key, per detent, per nudge tap (asked each time: the rig can change). */
  steps: () => number;
  onChange: (value: number) => void;
  /** A finger moved the fader across one or more detents (drag or nudge button). */
  onDetent?: () => void;
  /** Screen-reader names of the − and + buttons, and the readout's "fine" note. */
  words?: { down: string; up: string; fine: string };
}

export interface Fader {
  root: HTMLElement;
  /** Sets the position without telling onChange (for loading a save). */
  set(value: number): void;
  /** Updates the readout above the track and the screen-reader value. */
  show(readout: string, spoken: string): void;
  /** A dashed line across the track at a position worth aiming for (the plan's mud), or null for none. */
  mark(at: number | null): void;
  setDisabled(disabled: boolean, note?: string): void;
  value(): number;
}

/** The nearest whole step to `v` with `steps` steps across the travel. Pure. */
export function snapToStep(v: number, steps: number): number {
  if (!(steps > 0)) return clamp01(v);
  return clamp01(Math.round(clamp01(v) * steps) / steps);
}

export function createFader(o: FaderOptions): Fader {
  let value = clamp01(o.value);
  let disabled = false;

  const readout = el('span', { class: 'fader__readout', 'aria-hidden': 'true' });
  const fill = el('span', { class: 'fader__fill' });
  const thumb = el('span', { class: 'fader__thumb' });
  const mark = el('span', { class: 'fader__mark', hidden: true });
  const track = el(
    'div',
    {
      class: 'fader__track',
      role: 'slider',
      tabindex: 0,
      id: `fader-${o.id}`,
      'aria-label': o.longLabel,
      'aria-orientation': 'vertical',
      'aria-valuemin': 0,
      'aria-valuemax': 100,
    },
    [fill, mark, thumb],
  );
  const label = el('span', { class: 'fader__label' }, [o.label]);
  const fine = el('span', { class: 'fader__fine', 'aria-hidden': 'true' }, [o.words?.fine ?? '']);

  // The nudge buttons: one step a tap, repeating while held.
  const nudgeButton = (dir: 1 | -1): HTMLButtonElement => {
    const b = el('button', {
      class: `fader__nudge fader__nudge--${dir > 0 ? 'up' : 'down'}`,
      type: 'button',
      'aria-label': (dir > 0 ? o.words?.up : o.words?.down) ?? '',
    }, [dir > 0 ? '+' : '−']);
    let timer: number | null = null;
    const stop = (): void => {
      if (timer !== null) window.clearTimeout(timer);
      timer = null;
    };
    const step = (): void => {
      if (disabled) return stop();
      move(value + dir / o.steps());
    };
    b.addEventListener('pointerdown', (e) => {
      if (disabled || e.button > 0) return;
      e.preventDefault(); // no focus ring flash or text selection on a long hold
      step();
      const again = (delay: number): void => {
        timer = window.setTimeout(() => {
          step();
          again(T.repeatMs);
        }, delay);
      };
      stop();
      again(T.repeatDelayMs);
    });
    for (const end of ['pointerup', 'pointercancel', 'pointerleave'] as const) b.addEventListener(end, stop);
    // Keyboard and screen readers press it with a click (detail 0); a pointer already stepped on pointerdown.
    b.addEventListener('click', (e) => {
      if (e.detail === 0) step();
    });
    b.addEventListener('contextmenu', (e) => e.preventDefault());
    return b;
  };
  const nudges = el('span', { class: 'fader__nudges' }, [nudgeButton(-1), nudgeButton(1)]);
  const root = el('div', { class: 'fader', 'data-fader': o.id }, [readout, track, label, nudges, fine]);

  function draw(): void {
    const pct = `${(value * 100).toFixed(2)}%`;
    fill.style.height = pct;
    thumb.style.bottom = pct;
    setAttr(track, 'aria-valuenow', String(Math.round(value * 100)));
  }

  function change(next: number): void {
    const v = clamp01(next);
    if (v === value) return;
    value = v;
    draw();
    o.onChange(value);
  }

  /** A finger's move: clicks into the nearest step, and ticks for each step crossed. */
  function move(next: number): void {
    const before = value;
    change(snapToStep(next, o.steps()));
    if (value !== before) o.onDetent?.();
  }

  // The drag: the thumb jumps to the finger, then follows it one to one, or a
  // quarter as far while the finger is off to the side of the track. `want` is
  // where the finger asks for (unsnapped), so slow fine moves still add up.
  // The track's box is read once per drag: it doesn't move under a captured pointer.
  let drag: { box: DOMRect; y: number; want: number; fine: boolean } | null = null;

  track.addEventListener('pointerdown', (e) => {
    if (disabled) return;
    track.setPointerCapture(e.pointerId);
    track.focus({ preventScroll: true });
    const box = track.getBoundingClientRect();
    const want = 1 - (e.clientY - box.top) / box.height;
    drag = { box, y: e.clientY, want, fine: false };
    move(want);
    e.preventDefault();
  });
  track.addEventListener('pointermove', (e) => {
    if (disabled || !drag || !track.hasPointerCapture(e.pointerId)) return;
    const box = drag.box;
    const side = Math.max(box.left - e.clientX, e.clientX - box.right);
    const fineNow = side > T.fineOffPx;
    if (fineNow !== drag.fine) {
      drag.fine = fineNow;
      setData(root, 'fine', fineNow ? 'true' : 'false');
    }
    const scale = fineNow ? T.fineScale : 1;
    drag.want = clamp01(drag.want - ((e.clientY - drag.y) / box.height) * scale);
    drag.y = e.clientY;
    move(drag.want);
  });
  const endDrag = (): void => {
    if (!drag) return;
    if (drag.fine) setData(root, 'fine', 'false');
    drag = null;
  };
  track.addEventListener('pointerup', endDrag);
  track.addEventListener('pointercancel', endDrag);
  track.addEventListener('lostpointercapture', endDrag);

  track.addEventListener('keydown', (e) => {
    if (disabled) return;
    const step = 1 / o.steps();
    const moves: Record<string, number> = {
      ArrowUp: value + step,
      ArrowRight: value + step,
      ArrowDown: value - step,
      ArrowLeft: value - step,
      PageUp: value + step * 10,
      PageDown: value - step * 10,
      Home: 0,
      End: 1,
    };
    const next = moves[e.key];
    if (next === undefined) return;
    e.preventDefault();
    change(next);
  });

  draw();

  return {
    root,
    set(v) {
      value = clamp01(v);
      draw();
    },
    show(text, spoken) {
      setText(readout, text);
      setAttr(track, 'aria-valuetext', spoken);
    },
    mark(at) {
      mark.hidden = at === null;
      if (at !== null) mark.style.bottom = `${(clamp01(at) * 100).toFixed(2)}%`;
    },
    setDisabled(d, note) {
      if (d !== disabled) {
        for (const b of nudges.children) (b as HTMLButtonElement).disabled = d;
        if (d) endDrag();
      }
      disabled = d;
      setData(root, 'disabled', d ? 'true' : 'false');
      setAttr(track, 'aria-disabled', d ? 'true' : null);
      if (d && note) setText(readout, note);
    },
    value: () => value,
  };
}

function clamp01(x: number): number {
  return Math.min(1, Math.max(0, x));
}
