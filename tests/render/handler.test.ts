// The pipe handler in 3D (src/render/rigkit/handler.ts): its machines are one
// mesh whose parts stay whole however the arms reach, it takes only the baked
// steel that is in its way, and it asks for its recorded sounds.

import * as THREE from 'three';
import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { HANDLER_SOUNDS, handlerFile } from '../../src/audio/handlersounds';
import kit from '../../src/data/rig/kit.json';
import { createMachineKit } from '../../src/render/machine';
import { createHandler, createHandPipe, inTheWay } from '../../src/render/rigkit/handler';
import { createPipeWork, layoutOf, type PipeWorkInput } from '../../src/render/rigkit/pipework';
import type { KitStyle } from '../../src/render/rigkit/style';

const STYLES = Object.keys(kit.rigs) as KitStyle[];
const input = (job: PipeWorkInput['job']): PipeWorkInput => ({ simQuillM: 5, connection: false, drilling: job === null, job, rpm: 100, roughneck: true, holding: null });

describe('pipe handler in 3D', () => {
  it.each(STYLES)('keeps every part whole and in place through a job on the %s', (style) => {
    const machines = createMachineKit(true);
    const handler = createHandler(style, machines, true);
    const work = createPipeWork(style);
    const mesh = handler.group.children.find((o): o is THREE.SkinnedMesh => o instanceof THREE.SkinnedMesh)!;
    const heard = new Set<string>();
    for (const job of ['out', 'casing'] as const) {
      for (let t = 0; t < 110; t += 0.25) {
        const { scene } = work.step(input(job), 0.25, false);
        handler.update(scene);
        scene.sounds.forEach((s) => heard.add(s));
        for (const bone of mesh.skeleton.bones) {
          // Turned and moved, never stretched: a bad reach would show as a determinant off 1.
          const m = bone.matrixWorld;
          if (Math.abs(m.determinant() - 1) > 1e-6) throw new Error(`a part is stretched at ${t} s on ${job}`);
        }
      }
    }
    for (const s of ['troughLift', 'troughLower', 'pipeSlide', 'rackerMotor', 'clamp', 'release']) expect(heard).toContain(s);
    // Phones are close to the scene's limit (150k triangles on Lite).
    expect(mesh.geometry.getAttribute('position').count / 3).toBeLessThan(5000);
    handler.dispose();
    machines.dispose();
  });

  it.each(STYLES)('draws the pipe by hand on the %s, with the winch line from its place in the mast to its hook', (style) => {
    const machines = createMachineKit(true);
    const hands = createHandPipe(style, machines, true);
    const work = createPipeWork(style, true);
    const mesh = hands.group.children.find((o): o is THREE.SkinnedMesh => o instanceof THREE.SkinnedMesh)!;
    const [, line, hook] = mesh.skeleton.bones;
    const end = new THREE.Vector3();
    for (let t = 0; t < 60; t += 0.25) {
      hands.update(work.step(input('casing'), 0.25, false).scene);
      end.set(0, -1, 0).applyMatrix4(line!.matrixWorld);
      expect(end.distanceTo(new THREE.Vector3().setFromMatrixPosition(hook!.matrixWorld))).toBeLessThan(1e-4);
    }
    expect(mesh.geometry.getAttribute('position').count / 3).toBeLessThan(600);
    hands.dispose();
    machines.dispose();
  });

  it('takes the ties across the front of the mast and leaves the legs, the rails and the ground', () => {
    const gone = inTheWay('single');
    expect(gone('derrick', 0, 5, -2.5)).toBe(true);
    expect(gone('steel', 0, 5, -0.84)).toBe(true);
    expect(gone('steel', 0.42, 5, -0.75)).toBe(false);
    expect(gone('derrick', 2.5, 5, -2.5)).toBe(false);
    expect(gone('derrick', 0, 5, 2.5)).toBe(false);
    expect(gone('derrick', 0, layoutOf('single').topY + 4, -2)).toBe(false);
    expect(gone('pipe', 0, 5, -2.5)).toBe(false);
  });

  it('has every sound file in public/packs/handler/', () => {
    for (const s of HANDLER_SOUNDS) expect(existsSync(`public/${handlerFile(s)}`)).toBe(true);
  });
});
