// Phone gestures that get in the way of a game (Kelbo, 19 Dec 2026). The
// CSS in style.css does most of it (no long-press selection or callout, no
// double-tap zoom); this covers what CSS can't on every browser: Android's
// long-press menu on a picture or the 3D view, and dragging a picture off
// the page. Text boxes keep their menus (paste a save code), and so does
// the photo's thumbnail (Save image). A mouse's right click is left alone.
//
// It also stops the iPhone's magnifier. Safari opens it on a tap followed by
// a hold, even over text that can't be selected (WebKit bug 296492, fixed in
// November 2026, so phones will have it for years). That is just what a thumb
// does on a nudge button: tap, tap, hold. Only script can stop it, by
// cancelling the second touch as it lands (Kelbo, 25 Dec 2026).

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

/** Stops the long-press menu and picture dragging across the page. */
export function quietGestures(root: Document = document): void {
  for (const kind of ['contextmenu', 'dragstart'] as const) {
    root.addEventListener(kind, (e) => {
      const target = e.target instanceof Element ? e.target : null;
      const pointerType = 'pointerType' in e ? (e as PointerEvent).pointerType : undefined;
      if (blocksGesture(kind, !!target?.closest(KEEP_MENU), pointerType)) e.preventDefault();
    });
  }
}

/** A touch this soon after a tap, ms, is the second half of a double tap. */
const SECOND_TAP_MS = 400;
/** A finger that moved further than this, px, was swiping, not tapping. */
const TAP_SLOP_PX = 10;
/** A touch held longer than this, ms, was a hold: the phone sends no click for it either. */
const CLICK_MS = 700;
/** Controls the phone handles itself: typing, sliders, links. */
const NATIVE = `${FIELDS}, label, a`;

/** True when a touch follows a tap closely enough to open the magnifier. Pure, for the tests. */
export function isSecondTap(now: number, lastTapAt: number, fingers: number): boolean {
  // Two fingers are a pinch, and pinch zoom stays.
  return fingers === 1 && now - lastTapAt < SECOND_TAP_MS;
}

/** When the last tap anywhere ended. */
let lastTapAt = -Infinity;
/** Where the finger that is down now landed, and whether its touch was cancelled. */
let down: { id: number; x: number; y: number; at: number; stopped: boolean } | null = null;
/** The last touchstart dealt with: a hold button inside the cab hears it before the cab does. */
let seen: Event | null = null;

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
 *
 * Pointer events still arrive, so faders and holds work as ever. The click is
 * lost with the touch, so a quick second tap gets its click from here.
 */
export function stopMagnifier(root: HTMLElement): void {
  root.addEventListener('touchstart', (e) => {
    const touch = e.changedTouches[0];
    const target = e.target;
    if (e === seen || !touch || !(target instanceof Element)) return;
    seen = e;
    const stopped = isSecondTap(e.timeStamp, lastTapAt, e.touches.length)
      && e.cancelable
      && !target.closest(NATIVE)
      && (target.closest('button, [role="slider"]') !== null || !scrolls(target));
    if (stopped) e.preventDefault();
    down = { id: touch.identifier, x: touch.clientX, y: touch.clientY, at: e.timeStamp, stopped };
  }, { passive: false });
  root.addEventListener('touchend', (e) => {
    const touch = e.changedTouches[0];
    const was = down;
    if (!touch || !was || touch.identifier !== was.id) return;
    down = null;
    if (Math.hypot(touch.clientX - was.x, touch.clientY - was.y) > TAP_SLOP_PX) return;
    lastTapAt = e.timeStamp;
    if (!was.stopped || e.timeStamp - was.at > CLICK_MS || !(e.target instanceof Element)) return;
    if (e.target.closest(':disabled')) return;
    // detail 1, as from a finger: 0 would read as the keyboard (fader.ts).
    e.target.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window, detail: 1, clientX: touch.clientX, clientY: touch.clientY }));
  }, { passive: true });
  root.addEventListener('touchcancel', () => {
    down = null;
  }, { passive: true });
}
