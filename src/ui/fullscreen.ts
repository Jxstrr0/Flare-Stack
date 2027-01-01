// Full screen, where the browser has it: computers, Android and iPads. An
// iPhone doesn't; there the game fills the screen once it's on the Home Screen.

export function canFillScreen(): boolean {
  return typeof document !== 'undefined' && document.fullscreenEnabled === true;
}

export function fillsScreen(): boolean {
  return document.fullscreenElement !== null;
}

/** Into full screen or out of it. Needs to be called from a tap or a key press. */
export function toggleFullScreen(): void {
  if (!canFillScreen()) return;
  // A browser may still say no (a page in a frame): the game just stays as it is.
  void (fillsScreen() ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => undefined);
}
