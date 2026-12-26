// Phone gestures that get in the way of a game (Kelbo, 19 Dec 2026). The
// CSS in style.css does most of it (no long-press selection or callout, no
// double-tap zoom); this covers what CSS can't on every browser: Android's
// long-press menu on a picture or the 3D view, and dragging a picture off
// the page. Text boxes keep their menus (paste a save code), and so does
// the photo's thumbnail (Save image). A mouse's right click is left alone.
//
// Two more on the iPhone (Kelbo, 25 Dec 2026), both checked in a simulator:
// - Double-tap zoom. Safari doesn't always obey the CSS that turns it off.
// - The magnifier. Safari opens it on a tap followed by a hold, even over text
//   that can't be selected (WebKit bug 296492, fixed in November 2026, so
//   phones will have it for years). That is just what a thumb does on a nudge
//   button: tap, tap, hold.
// Both wait for a first tap, and waiting to cancel the second touch is too
// late: Safari doesn't always show it to the page. So in Safari every tap's
// touch is cancelled as it ends, and its click is sent from here instead.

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

/** Where a tap is left to the phone: typing, sliders, links. */
const NATIVE = `${FIELDS}, label, a`;
/** A finger that moved further than this, px, was swiping, not tapping. */
const TAP_SLOP_PX = 10;
/** A touch held longer than this, ms, was a hold, and the phone decides if it clicks. */
const TAP_MS = 700;
/** A touch this soon after the page last moved, ms, only stops the scroll and must not press anything. */
const SCROLL_STOP_MS = 100;

/** True when a finger's touch was a plain tap. Pure, for the tests. */
export function isTap(movedPx: number, heldMs: number, sinceScrollMs: number): boolean {
  return movedPx <= TAP_SLOP_PX && heldMs <= TAP_MS && sinceScrollMs > SCROLL_STOP_MS;
}

/** Stops the long-press menu, picture dragging and double-tap zoom across the page. */
export function quietGestures(root: Document = document): void {
  for (const kind of ['contextmenu', 'dragstart'] as const) {
    root.addEventListener(kind, (e) => {
      const target = e.target instanceof Element ? e.target : null;
      const pointerType = 'pointerType' in e ? (e as PointerEvent).pointerType : undefined;
      if (blocksGesture(kind, !!target?.closest(KEEP_MENU), pointerType)) e.preventDefault();
    });
  }

  // Only Safari (and the iPhone's other browsers, which are Safari inside) has
  // this event. Everywhere else the CSS is enough, so taps are left alone.
  if ('GestureEvent' in window) sendTapsOurselves(root);
}

/** Cancels each tap's touch, so Safari never sees the first half of a double tap, and clicks for it. */
function sendTapsOurselves(root: Document): void {
  let down: { id: number; x: number; y: number; at: number; sinceScroll: number } | null = null;
  let scrolledAt = -Infinity;
  root.addEventListener('scroll', (e) => {
    scrolledAt = e.timeStamp;
  }, { capture: true, passive: true });
  root.addEventListener('touchstart', (e) => {
    const touch = e.changedTouches[0];
    // Two fingers are a pinch, or a thumb on a fader and another on a button: the phone's own business.
    down = touch && e.touches.length === 1
      ? { id: touch.identifier, x: touch.clientX, y: touch.clientY, at: e.timeStamp, sinceScroll: e.timeStamp - scrolledAt }
      : null;
  }, { capture: true, passive: true });
  root.addEventListener('touchcancel', () => {
    down = null;
  }, { capture: true, passive: true });
  // Not passive, so it can cancel. Scrolling never waits for a touchend.
  root.addEventListener('touchend', (e) => {
    const touch = e.changedTouches[0];
    const was = down;
    down = null;
    if (!e.cancelable || !touch || touch.identifier !== was?.id) return;
    if (!isTap(Math.hypot(touch.clientX - was.x, touch.clientY - was.y), e.timeStamp - was.at, was.sinceScroll)) return;
    // A readout redrawn under the finger is no longer on the page: press what took its place.
    const touched = e.target as Element;
    const target = touched.isConnected ? touched : root.elementFromPoint(touch.clientX, touch.clientY);
    if (!target || target.closest(NATIVE)) return;
    e.preventDefault();
    // Tapping away from a text box closes the keyboard, which a cancelled touch would not.
    const typing = root.activeElement;
    if (typing instanceof HTMLElement && typing.matches(FIELDS)) typing.blur();
    if (target.closest(':disabled')) return;
    // detail 1, as from a finger: 0 would read as the keyboard (fader.ts).
    target.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window, detail: 1, clientX: touch.clientX, clientY: touch.clientY }));
  }, { passive: false });
}
