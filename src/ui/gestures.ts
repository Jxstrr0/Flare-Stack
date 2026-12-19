// Phone gestures that get in the way of a game (Kelbo, 19 Dec 2026). The
// CSS in style.css does most of it (no long-press selection or callout, no
// double-tap zoom); this covers what CSS can't on every browser: Android's
// long-press menu on a picture or the 3D view, and dragging a picture off
// the page. Text boxes keep their menus (paste a save code), and so does
// the photo's thumbnail (Save image). A mouse's right click is left alone.

/** Where the phone's own long-press menu still opens. */
const KEEP_MENU = 'input, textarea, select, [contenteditable="true"], .photo__thumb';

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
