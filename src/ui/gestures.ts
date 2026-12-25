// Phone gestures that get in the way of a game (Kelbo, 19 Dec 2026). The
// CSS in style.css does most of it (no long-press selection or callout, no
// double-tap zoom); this covers what CSS can't on every browser: Android's
// long-press menu on a picture or the 3D view, and dragging a picture off
// the page. Text boxes keep their menus (paste a save code), and so does
// the photo's thumbnail (Save image). A mouse's right click is left alone.
//
// Two more on the iPhone (Kelbo, 25 Dec 2026), both checked in a simulator:
// - Double-tap zoom. Safari doesn't always obey the CSS that turns it off:
//   quick taps on the tabs or the gauges still zoomed. So a second tap's
//   touch is cancelled as it ends, and its click is sent from here instead.
// - The magnifier. Safari opens it on a tap followed by a hold, even over text
//   that can't be selected (WebKit bug 296492, fixed in November 2026, so
//   phones will have it for years). That is just what a thumb does on a nudge
//   button: tap, tap, hold. Only cancelling the second touch as it lands
//   stops it, and that is stopMagnifier.

/** Boxes to type in or pick from, where the phone's own touch behaviour stays. */
const FIELDS = 'input, textarea, select, [contenteditable="true"]';
/** Where the phone's own long-press menu still opens. */
const KEEP_MENU = `${FIELDS}, .photo__thumb`;

/** True when this long-press menu or drag should be stopped. Pure, for the tests. */
export function blocksGesture(kind: 'contextmenu' | 'dragstart', inKeptPlace: boolean, pointerType: string | undefined): boolean {
  if (inKeptPlace) return false;
  // A right click on a computer is the player's own business.
  if (kind === 'contextmenu' && pointerType === 'mouse') return false;
  return true;
}

/** A touch this soon after a tap, ms, is the second half of a double tap. */
const SECOND_TAP_MS = 400;
/** A finger that moved further than this, px, was swiping, not tapping. */
const TAP_SLOP_PX = 10;
/** A touch held longer than this, ms, was a hold: the phone sends no click for it either. */
const CLICK_MS = 700;
/** Where even a second tap is left to the phone: typing, sliders, links. */
const NATIVE = `${FIELDS}, a`;

/** True when a touch follows a tap closely enough to zoom or open the magnifier. Pure, for the tests. */
export function isSecondTap(now: number, lastTapAt: number, fingers: number): boolean {
  // Two fingers are a pinch, and pinch zoom stays.
  return fingers === 1 && now - lastTapAt < SECOND_TAP_MS;
}

/** The finger that is down now: where and when it landed, and whether it follows a tap. */
let down: { id: number; x: number; y: number; at: number; second: boolean } | null = null;

/** Stops the long-press menu, picture dragging and double-tap zoom across the page. */
export function quietGestures(root: Document = document): void {
  for (const kind of ['contextmenu', 'dragstart'] as const) {
    root.addEventListener(kind, (e) => {
      const target = e.target instanceof Element ? e.target : null;
      const pointerType = 'pointerType' in e ? (e as PointerEvent).pointerType : undefined;
      if (blocksGesture(kind, !!target?.closest(KEEP_MENU), pointerType)) e.preventDefault();
    });
  }

  let lastTapAt = -Infinity;
  // Capture, so stopMagnifier below already knows about this touch.
  root.addEventListener('touchstart', (e) => {
    const touch = e.changedTouches[0];
    if (!touch) return;
    const second = isSecondTap(e.timeStamp, lastTapAt, e.touches.length) && !(e.target as Element).closest(NATIVE);
    down = { id: touch.identifier, x: touch.clientX, y: touch.clientY, at: e.timeStamp, second };
  }, { capture: true, passive: true });
  root.addEventListener('touchcancel', () => {
    down = null;
  }, { capture: true, passive: true });
  // Not passive, so it can cancel. Scrolling never waits for a touchend.
  root.addEventListener('touchend', (e) => {
    const touch = e.changedTouches[0];
    const was = down;
    if (!touch || touch.identifier !== was?.id) return;
    down = null;
    if (Math.hypot(touch.clientX - was.x, touch.clientY - was.y) > TAP_SLOP_PX) return;
    lastTapAt = e.timeStamp;
    if (!was.second || !e.cancelable) return;
    e.preventDefault();
    const target = e.target as Element;
    if (e.timeStamp - was.at > CLICK_MS || target.closest(':disabled')) return;
    // detail 1, as from a finger: 0 would read as the keyboard (fader.ts).
    target.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window, detail: 1, clientX: touch.clientX, clientY: touch.clientY }));
  }, { passive: false });
}

/** Something round this element can scroll, so a cancelled touch would lose a swipe. */
function scrolls(from: Element): boolean {
  for (let e: Element | null = from; e; e = e.parentElement) {
    if (e.scrollHeight <= e.clientHeight + 1 && e.scrollWidth <= e.clientWidth + 1) continue;
    if (e === document.scrollingElement || /auto|scroll/.test(getComputedStyle(e).overflow)) return true;
  }
  return false;
}

/**
 * Keeps the magnifier away from `root`: the cab and the buttons people tap
 * quickly or hold. Not the whole page, because the phone has to ask the page
 * before each scroll that starts on an element listened to like this.
 * Pointer events still arrive, so faders and holds work as ever.
 */
export function stopMagnifier(root: HTMLElement): void {
  root.addEventListener('touchstart', (e) => {
    const target = e.target as Element;
    if (down?.second && e.cancelable && (target.closest('button, [role="slider"]') || !scrolls(target))) e.preventDefault();
  }, { passive: false });
}
