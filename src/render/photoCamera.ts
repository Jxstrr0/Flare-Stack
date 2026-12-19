// Photo mode's free camera (Kelbo's visual push, 19 Dec 2026): an orbit
// around a point on the lease. Drag turns it round the point, pinch or the
// mouse wheel moves in and out, two fingers or a right-drag slide the point
// itself. Pure maths (no DOM, no three.js), so it is tested on its own; the
// photo screen turns touches into these calls and hands the pose to the
// stage as a shot.
//
// Lengths in metres in the rig's frame (the well centre at x 0, z 0 on the
// rig floor, y up; the doghouse toward +z). Angles in degrees.

import tuning from '../data/tuning/photo.json';

const P = tuning.camera;
const DEG = Math.PI / 180;

export interface Orbit {
  /** The point the camera looks at. */
  target: [number, number, number];
  /** Bearing round the target, degrees: 0 looks from +z (the doghouse side) toward -z. */
  yawDeg: number;
  /** Height angle, degrees above the target's level. */
  pitchDeg: number;
  /** Distance from the target, metres. */
  distance: number;
  /** Lens: the view's height in degrees. */
  fovDeg: number;
}

export interface Pose {
  position: [number, number, number];
  target: [number, number, number];
  fovDeg: number;
}

/** Where photo mode starts: behind the doghouse, looking up at the derrick. */
export function startOrbit(): Orbit {
  return {
    target: [P.start.target[0]!, P.start.target[1]!, P.start.target[2]!],
    yawDeg: P.start.yawDeg,
    pitchDeg: P.start.pitchDeg,
    distance: P.start.distance,
    fovDeg: P.fovDeg,
  };
}

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

/** Keeps an orbit inside its limits: never under the ground, never far off the lease. */
export function clampOrbit(o: Orbit): Orbit {
  const [x, y, z] = o.target;
  const out: Orbit = {
    target: [clamp(x, -P.leaseHalf, P.leaseHalf), clamp(y, P.targetMinY, P.targetMaxY), clamp(z, -P.leaseHalf, P.leaseHalf)],
    yawDeg: ((o.yawDeg % 360) + 360) % 360,
    pitchDeg: clamp(o.pitchDeg, P.pitchMinDeg, P.pitchMaxDeg),
    distance: clamp(o.distance, P.distanceMin, P.distanceMax),
    fovDeg: clamp(o.fovDeg, P.fovMinDeg, P.fovMaxDeg),
  };
  // Low angles from far out would dip the camera under the prairie: lift the pitch.
  const ground = P.groundY + P.eyeAboveGround;
  const minPitch = Math.asin(clamp((ground - out.target[1]) / out.distance, -1, 1)) / DEG;
  if (out.pitchDeg < minPitch) out.pitchDeg = Math.min(P.pitchMaxDeg, minPitch);
  return out;
}

/** The camera's place for an orbit. */
export function poseOf(o: Orbit): Pose {
  const yaw = o.yawDeg * DEG;
  const pitch = o.pitchDeg * DEG;
  const flat = Math.cos(pitch) * o.distance;
  const [tx, ty, tz] = o.target;
  return {
    position: [tx + Math.sin(yaw) * flat, ty + Math.sin(pitch) * o.distance, tz + Math.cos(yaw) * flat],
    target: [tx, ty, tz],
    fovDeg: o.fovDeg,
  };
}

/** A one-finger drag (or left-drag) of dx, dy pixels on a view `heightPx` tall: turns round the target. */
export function turn(o: Orbit, dx: number, dy: number, heightPx: number): Orbit {
  const perPx = (P.turnDegPerScreen / Math.max(1, heightPx)) * (o.fovDeg / P.fovDeg);
  return clampOrbit({ ...o, yawDeg: o.yawDeg - dx * perPx, pitchDeg: o.pitchDeg + dy * perPx });
}

/** Moves in (factor < 1) or out (factor > 1): a pinch's spread ratio inverted, or the wheel. */
export function dolly(o: Orbit, factor: number): Orbit {
  return clampOrbit({ ...o, distance: o.distance * factor });
}

/**
 * Slides the target by dx, dy pixels (two fingers, or a right-drag), across
 * the view and up and down, so the point under the fingers follows them.
 */
export function pan(o: Orbit, dx: number, dy: number, heightPx: number): Orbit {
  // Metres per pixel at the target's distance.
  const perPx = (2 * Math.tan((o.fovDeg / 2) * DEG) * o.distance) / Math.max(1, heightPx);
  const yaw = o.yawDeg * DEG;
  // The view's right is (cos yaw, 0, -sin yaw); screen up moves the target up.
  const [x, y, z] = o.target;
  return clampOrbit({
    ...o,
    target: [x - Math.cos(yaw) * dx * perPx, y + dy * perPx, z + Math.sin(yaw) * dx * perPx],
  });
}

/** Zooms the lens (narrower view = closer look) by `factor`, within its limits. */
export function zoomLens(o: Orbit, factor: number): Orbit {
  return clampOrbit({ ...o, fovDeg: o.fovDeg * factor });
}
