// Crew v2: the floor crew as Microsoft Rocketbox people (MIT; Kelbo's pick,
// 19 Dec 2026), shown with rig v2 (the default). Built and packed by
// tools/blender/rigkit/crew.py and scripts/rigkit-pack.mjs --crew; the pack
// lives on the studio's assets host (kit-packs.json says which folder).
//
// The first crew (crew.ts) still decides where everyone goes: this wraps
// it, lets it move its box figures as before (spots, connections, the
// blowout escape), and puts a real person where each box figure is, playing
// the move that fits: idle (now and then a look about), work at the table,
// walk, or run. Until the people have loaded, and if they never do, the
// box figures show instead.
//
// Never graphic: the moves are standing, working, walking and running.
// Nobody falls or gets hurt on screen (Kelbo, 17 Dec 2026).

import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import tuning from '../../data/tuning/render.json';
import packs from '../../data/rig/kit-packs.json';
import { CREW } from '../blowout';
import { createCrew, spotFor, type Crew } from '../crew';

const K = tuning.crew;

interface CrewManifest {
  version: number;
  hands: { id: string; glb: string; triangles: number; clips: string[]; materials: Record<string, string> }[];
}

type Move = 'idle' | 'look' | 'work' | 'walk' | 'run';

interface Person {
  root: THREE.Object3D;
  mixer: THREE.AnimationMixer;
  actions: Partial<Record<Move, THREE.AnimationAction>>;
  playing: Move | null;
  hats: THREE.MeshLambertMaterial[];
  last: THREE.Vector3;
  /** Seconds until the next look about, when idle. */
  lookIn: number;
}

/** Walking speed above which a hand runs instead (m/s): the blowout escape. */
const RUN_ABOVE = 2.2;
/** How fast one move blends into the next, seconds. */
const BLEND = 0.25;

export function packUrl(): string {
  return `${packs.base}${packs.crew}/`;
}

/** Which move a hand should play, from how far it went this frame. */
export function moveFor(speed: number, working: boolean): Move {
  if (speed > RUN_ABOVE) return 'run';
  if (speed > 0.15) return 'walk';
  return working ? 'work' : 'idle';
}

export function createKitCrew(): Crew {
  const boxes = createCrew();
  const group = new THREE.Group();
  group.name = 'kit-crew';
  group.add(boxes.group);
  const people: Person[] = [];
  const owned: { dispose(): void }[] = [];
  let supporter = false;
  let disposed = false;

  const paintHats = (): void => {
    const colours = supporter ? K.colours.supporterHat : K.colours.hat;
    people.forEach((p, i) => {
      for (const m of p.hats) m.color.set(colours[i % colours.length]!);
    });
  };

  void (async () => {
    const base = packUrl();
    const res = await fetch(`${base}crew.json`, { mode: 'cors' });
    if (!res.ok) throw new Error(`no crew pack (${res.status})`);
    const manifest = (await res.json()) as CrewManifest;
    const loader = new GLTFLoader();
    const images = new THREE.TextureLoader();
    images.setCrossOrigin('anonymous');
    const textures = new Map<string, Promise<THREE.Texture>>();
    const texture = (file: string): Promise<THREE.Texture> => {
      if (!textures.has(file)) {
        textures.set(
          file,
          images.loadAsync(`${base}${file}`).then((t) => {
            t.colorSpace = THREE.SRGBColorSpace;
            t.flipY = false;
            owned.push(t);
            return t;
          }),
        );
      }
      return textures.get(file)!;
    };
    const loaded = await Promise.all(
      manifest.hands.map(async (hand) => {
        const gltf = await loader.loadAsync(`${base}${hand.glb}`);
        const hats: THREE.MeshLambertMaterial[] = [];
        const meshes: THREE.Mesh[] = [];
        gltf.scene.traverse((o) => {
          if ((o as THREE.Mesh).isMesh) meshes.push(o as THREE.Mesh);
        });
        for (const mesh of meshes) {
          const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          const made = await Promise.all(
            list.map(async (src) => {
              const file = hand.materials[src.name];
              const m = new THREE.MeshLambertMaterial({ name: src.name, ...(file ? { map: await texture(file) } : {}) });
              if (src.name.endsWith('_helmet')) hats.push(m);
              src.dispose();
              owned.push(m);
              return m;
            }),
          );
          mesh.material = Array.isArray(mesh.material) ? made : made[0]!;
          mesh.frustumCulled = false; // skinned: the bounds don't follow the moves
          owned.push(mesh.geometry);
        }
        const mixer = new THREE.AnimationMixer(gltf.scene);
        const actions: Person['actions'] = {};
        for (const clip of gltf.animations) actions[clip.name as Move] = mixer.clipAction(clip);
        return { root: gltf.scene, mixer, actions, playing: null, hats, last: new THREE.Vector3(), lookIn: 6 + Math.random() * 10 } as Person;
      }),
    );
    if (disposed) return;
    people.push(...loaded);
    for (const p of people) group.add(p.root);
    paintHats();
    boxes.group.visible = false;
  })().catch((err: unknown) => {
    console.warn('Flare Stack: the rig v2 crew did not load; keeping the simple figures.', err);
  });

  function play(p: Person, move: Move): void {
    if (p.playing === move) return;
    const next = p.actions[move] ?? p.actions.idle;
    if (!next) return;
    const prev = p.playing ? p.actions[p.playing] : undefined;
    next.reset().setLoop(move === 'look' ? THREE.LoopOnce : THREE.LoopRepeat, Infinity).play();
    next.clampWhenFinished = false;
    if (prev && prev !== next) prev.crossFadeTo(next, BLEND, false);
    p.playing = move;
  }

  return {
    group,
    positions: () => boxes.positions(),
    update(dt, clock, work, blowout, still) {
      boxes.update(dt, clock, work, blowout, still);
      if (!people.length) return;
      const roots = boxes.group.children;
      people.forEach((p, i) => {
        const box = roots[i];
        if (!box) return;
        p.root.visible = box.visible;
        const speed = dt > 0 ? p.last.distanceTo(box.position) / dt : 0;
        p.last.copy(box.position);
        p.root.position.copy(box.position);
        p.root.rotation.y = box.rotation.y;
        const member = CREW[i];
        const atTable = !!member && spotFor(member, work) !== member.at;
        let move = blowout ? (speed > 0.15 ? 'run' : 'idle') : moveFor(speed, atTable);
        // Idle hands look about now and then.
        if (move === 'idle') {
          p.lookIn -= dt;
          if (p.playing === 'look' && p.actions.look?.isRunning()) move = 'look';
          else if (p.lookIn <= 0) {
            move = 'look';
            p.lookIn = 8 + Math.random() * 14;
          }
        }
        play(p, move);
        // Paused (or reduced motion): hold the pose.
        if (!still) p.mixer.update(dt);
      });
    },
    setSupporter(yes) {
      supporter = yes;
      boxes.setSupporter(yes);
      paintHats();
    },
    dispose() {
      disposed = true;
      boxes.dispose();
      group.removeFromParent();
      for (const p of people) p.mixer.stopAllAction();
      for (const o of owned) o.dispose();
    },
  };
}
