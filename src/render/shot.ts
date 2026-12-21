// A "shot": a camera placed anywhere around the rig instead of the driller's
// seat. The start screen uses one for its live view of the rig at dusk, and
// photo mode moves one around with the player's fingers.
//
// While a shot is set (stage.setShot):
//   - the stage draws even when the game is paused or another cab tab is
//     showing (it still stops when the page itself is hidden);
//   - the camera sits at `position` and looks at `target`;
//   - the doghouse's inside, the window frame and the frost on the glass
//     are hidden, since the camera isn't behind the glass any more;
//   - `hour`, when given, sets the sky's hour of day (the same knob as ?at=
//     in the address, and it wins over it). Looks only: the tour's clock runs on.
//   - `gasUnits`, when given, is the gas the flare burns on, and `flareBurn`
//     how hard it burns (looks only too).
//
// Positions are in metres in the rig's world: the rotary table's centre is
// at x 0, z 0 on the rig floor (y = 0), the doghouse sits toward +z and the
// V-door and catwalk toward -z (see rig.ts).

import * as THREE from 'three';

export interface Shot {
  /** Where the camera stands, metres. */
  position: { x: number; y: number; z: number };
  /** The point it looks at, metres. */
  target: { x: number; y: number; z: number };
  /** The view's height in degrees (the window's shape sets its width). */
  fovDeg: number;
  /** The sky's hour of day, 0 to 24 (19.5 is 7:30 in the evening); left out, the tour's own clock. */
  hour?: number;
  /**
   * Gas units at the shakers for the flare to burn on (looks only, like
   * `hour`): the start screen keeps the flare going; left out, the tour's own.
   */
  gasUnits?: number;
  /** How hard the flare burns, 0 (pilot) to 1 (full), looks only: the start screen lights it up; left out, the tour's own. */
  flareBurn?: number;
  /**
   * Photo mode's Sunrise or Sunset: the sky at the hour the sun stands a
   * little above the horizon on the tour's own date and latitude (wins over `hour`).
   */
  golden?: 'sunrise' | 'sunset';
  /**
   * At most this many frames a second, under the player's own cap: the menu
   * backdrop's slow live view, which only has a flame and clouds to move.
   */
  fps?: number;
}

/** Narrowest and widest views a shot may ask for, degrees. */
export const SHOT_FOV_MIN = 8;
export const SHOT_FOV_MAX = 100;

/** The shot's hour of day, kept to 0 to 24; null when the shot leaves it to the tour's clock. */
export function shotHour(shot: Shot | null): number | null {
  if (!shot || shot.hour === undefined || !Number.isFinite(shot.hour)) return null;
  return ((shot.hour % 24) + 24) % 24;
}

/**
 * Puts the camera where the shot says. Cheap enough to call every frame:
 * the projection is only rebuilt when the view's width changes.
 */
export function aimShot(camera: THREE.PerspectiveCamera, shot: Shot): void {
  camera.position.set(shot.position.x, shot.position.y, shot.position.z);
  // Level horizon: look at the target with world-up as up.
  camera.up.set(0, 1, 0);
  camera.lookAt(shot.target.x, shot.target.y, shot.target.z);
  const fov = Math.min(SHOT_FOV_MAX, Math.max(SHOT_FOV_MIN, Number.isFinite(shot.fovDeg) ? shot.fovDeg : 50));
  if (Math.abs(camera.fov - fov) > 1e-6) {
    camera.fov = fov;
    camera.updateProjectionMatrix();
  }
}
