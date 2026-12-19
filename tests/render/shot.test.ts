import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { aimShot, shotHour, SHOT_FOV_MAX, SHOT_FOV_MIN, type Shot } from '../../src/render/shot';

const shot: Shot = { position: { x: 30, y: 4, z: 40 }, target: { x: 0, y: 20, z: 0 }, fovDeg: 35 };

describe('shot camera', () => {
  it('stands where the shot says and looks at its target', () => {
    const camera = new THREE.PerspectiveCamera(50, 1.5, 0.1, 900);
    aimShot(camera, shot);
    expect(camera.position.toArray()).toEqual([30, 4, 40]);
    const look = new THREE.Vector3();
    camera.getWorldDirection(look);
    const want = new THREE.Vector3(-30, 16, -40).normalize();
    expect(look.distanceTo(want)).toBeLessThan(1e-6);
    expect(camera.fov).toBe(35);
  });

  it('keeps the horizon level', () => {
    const camera = new THREE.PerspectiveCamera();
    aimShot(camera, shot);
    // The camera's right-hand side stays flat (no roll).
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
    expect(Math.abs(right.y)).toBeLessThan(1e-9);
  });

  it('keeps the view within sensible limits', () => {
    const camera = new THREE.PerspectiveCamera();
    aimShot(camera, { ...shot, fovDeg: 1 });
    expect(camera.fov).toBe(SHOT_FOV_MIN);
    aimShot(camera, { ...shot, fovDeg: 170 });
    expect(camera.fov).toBe(SHOT_FOV_MAX);
    aimShot(camera, { ...shot, fovDeg: Number.NaN });
    expect(camera.fov).toBe(50);
  });

  it('reads the hour, or leaves it to the tour clock', () => {
    expect(shotHour(null)).toBeNull();
    expect(shotHour(shot)).toBeNull();
    expect(shotHour({ ...shot, hour: 19.5 })).toBe(19.5);
    expect(shotHour({ ...shot, hour: 25 })).toBe(1);
    expect(shotHour({ ...shot, hour: -1 })).toBe(23);
  });
});
