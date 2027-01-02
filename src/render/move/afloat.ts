// Rig move day offshore (move.ts). The rig stays where it is in the picture
// and the sea does the moving: it rises round a jackup's hull as the hull is
// jacked down into it, drops away from a semi as it pumps out its ballast,
// and runs aft past them under tow.
//
//   - A jackup's hull comes down its legs and floats; then the legs come up
//     out of the seabed through it, and tugs tow it with them standing high.
//     At the new well the legs go down and the hull climbs them clear of the sea.
//   - A semi rises till its pontoons break the surface, is towed on them, and
//     takes on ballast at the new well till only its columns stand in the sea.
//   - The drillship needs no tugs: she steams there on her own thrusters and
//     holds herself over the new well.
//
// Here are the tugs, their lines and the wakes; the legs and the pontoons are
// site.ts's, the water sea.ts's.

import * as THREE from 'three';
import tuning from '../../data/tuning/move.json';
import render from '../../data/tuning/render.json';
import { shipOutline } from '../site';
import type { SeaSite } from '../siteKind';
import { box, merge, place, plate, rod, type MachineKit, type Surface } from '../machine';
import { createPlume, type PlumeLook } from '../plume';
import type { SeaView } from '../sea';
import { kitSizes, type KitStyle } from '../rigkit/style';
import type { MoveLook, RigMove } from './move';
import { HERE } from './parts';
import { moveCamera, seaRun, shotAt } from './plan';

const S = tuning.sea;
const DEG = Math.PI / 180;

/** An anchor-handling tug, 34 m long: its bow toward -z, the water at y 0. */
const TUG = { halfLong: 17, half: 5.6, winch: [0, 3.1, 4.5], stacks: [[-2.6, 9.4, 1.4], [2.6, 9.4, 1.4]] } as const;

function tugShape(small: boolean): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const bevel = small ? 0 : 0.04;
  /** A deck's outline seen from above, [x, z] with a rounded stern and a full bow, `in` metres inside the rail. */
  const plan = (inM: number, bow: number): [number, number][] => {
    const w = TUG.half - inM;
    const port: [number, number][] = [[w * 0.8, 17 - inM], [w, 14.5], [w, -6], [w * 0.86, -10.5], [w * 0.55, -14.5 - bow * 0.6], [w * 0.2, -17 - bow + inM]];
    return [...port, ...port.map(([x, z]): [number, number] => [-x, z]).reverse()];
  };
  /** A slab of that outline from y0 to y1. */
  const slab = (outline: [number, number][], y0: number, y1: number, s: Surface, shade = 0): void => void parts.push(place(plate(outline, y1 - y0), s, { at: [0, (y0 + y1) / 2, 0], turn: [Math.PI / 2, 0, 0], shade, worn: 0.1 }));
  const house = (w: number, h: number, d: number, x: number, y: number, z: number, s: Surface, worn = 0.05): void => void parts.push(place(box(w, h, d, bevel), s, { at: [x, y, z], worn }));
  slab(plan(0.7, 0), -2.5, 0.2, 'red');
  slab(plan(0.25, 0.3), 0.2, 1.2, 'blue');
  slab(plan(0.18, 0.35), 1.2, 1.5, 'white');
  slab(plan(0, 0.6), 1.5, 2.1, 'rubber');
  slab(plan(0.2, 0.6), 2.1, 2.3, 'steelDark');
  // The bow stands higher, with its own bulwark; bulwarks down the sides to the open stern.
  const fore = plan(0.05, 0.9).filter(([, z]) => z < -5);
  slab(fore, 2.3, 4.2, 'blue');
  slab(plan(0.35, 0.7).filter(([, z]) => z < -5), 4.2, 4.3, 'steelDark');
  for (const x of [-1, 1]) house(0.16, 1.1, 16, x * (TUG.half - 0.15), 2.7, 2.6, 'blue');
  // Deckhouse, bridge and its windows all round, the monkey island and the mast.
  house(8, 2.6, 9, 0, 5.4, -6.6, 'white');
  house(7, 2.4, 6.4, 0, 7.9, -6.9, 'white');
  house(6, 2.5, 5, 0, 10.3, -7.1, 'white');
  house(6.12, 1.05, 5.12, 0, 10.6, -7.1, 'dark', 0);
  if (!small) for (const x of [-3.02, -1, 1, 3.02]) for (const z of [-9.7, -4.5]) house(0.14, 1.1, 0.1, x, 10.6, z, 'white');
  house(6.8, 0.2, 5.8, 0, 11.65, -7.1, 'orange');
  parts.push(place(rod(0.13, 5, 8), 'white', { at: [0, 14.2, -6.4] }), place(rod(0.05, 2.6, 6), 'white', { at: [0, 14.6, -6.4], turn: [0, 0, Math.PI / 2] }));
  house(1.8, 0.16, 0.3, 0, 13.3, -6.9, 'white');
  // Stacks, the tow winch with its line on, the gob eye and the stern roller.
  for (const [x, , z] of TUG.stacks) {
    house(1.3, 5.4, 1.8, x, 6.4, z, 'orange');
    house(1.36, 0.8, 1.86, x, 8.7, z, 'dark');
  }
  parts.push(
    place(rod(0.95, 2.8, small ? 10 : 18), 'steelDark', { at: [0, 3.5, 4.5], turn: [0, 0, Math.PI / 2], worn: 0.5 }),
    ...[-1.5, 1.5].map((x) => place(rod(1.35, 0.14, small ? 10 : 18), 'yellow', { at: [x, 3.5, 4.5], turn: [0, 0, Math.PI / 2], worn: 0.3 })),
    place(box(4.2, 0.5, 2.4, bevel), 'steelDark', { at: [0, 2.5, 4.5] }),
    place(rod(0.45, 5.4, small ? 8 : 14), 'bright', { at: [0, 2.2, 16.6], turn: [0, 0, Math.PI / 2], worn: 0.8 }),
    ...[-2.2, 2.2].map((x) => place(rod(0.2, 1.3, 8), 'yellow', { at: [x, 2.9, 14], worn: 0.5 })),
  );
  // Fenders on the bow and down the sides.
  if (!small) for (const x of [-1, 1]) for (const z of [-4, 1, 6, 11]) parts.push(place(rod(0.55, 0.4, 12), 'rubber', { at: [x * (TUG.half + 0.15), 1.5, z], turn: [0, 0, Math.PI / 2] }));
  return merge(parts);
}

/** One wake: from its bow at x, z, `half` wide, aft for longM, opening by `opens` metres; `wash` its propellers' share. */
interface Wake {
  x: number;
  z: number;
  half: number;
  longM: number;
  opens: number;
  wash: number;
  turn: number;
}

const NOISE = /* glsl */ `
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
  }
`;

const WAKE_FRAGMENT = /* glsl */ `
  uniform vec3 uLit;
  uniform float uSailed;
  varying vec2 vAt;
  varying vec4 vWake;
  ${NOISE}
  void main() {
    // vWake: across (-1 to 1), metres aft of the bow, how long, and the wash's share.
    float across = abs(vWake.x);
    float aft = vWake.y / vWake.z;
    vec2 p = vec2(vAt.x, vAt.y - uSailed);
    float lace = noise(p * 0.55) * 0.6 + noise(p * 1.7) * 0.4;
    float edge = smoothstep(0.62, 0.93, across) * (1.0 - smoothstep(0.94, 1.0, across));
    float wash = (1.0 - smoothstep(0.1, 0.62, across)) * vWake.w;
    float foam = (edge * 1.1 + wash) * (1.0 - smoothstep(0.3, 1.0, aft)) * smoothstep(0.0, 0.02, aft);
    float a = foam * smoothstep(0.62 - 0.5 * foam, 0.95 - 0.3 * foam, lace + 0.25);
    if (a < 0.01) discard;
    gl_FragColor = vec4(uLit * 0.92, a * 0.85);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/** The water against a floating hull: its dark reflection, broken up by the ripples, and a lace of foam along the side. vOut: 0 at the hull to 1. */
const SKIRT_FRAGMENT = /* glsl */ `
  uniform vec3 uLit;
  uniform float uSailed;
  uniform float uTime;
  uniform float uShow;
  varying vec2 vAt;
  varying float vOut;
  ${NOISE}
  void main() {
    vec2 p = vec2(vAt.x, vAt.y - uSailed);
    float lace = noise(p * 0.9 + uTime * 0.12) * 0.6 + noise(p * 2.6 - uTime * 0.2) * 0.4;
    float shade = (1.0 - smoothstep(0.25, 1.0, vOut + (lace - 0.5) * 0.5)) * 0.5;
    float foam = smoothstep(0.42, 0.85, lace + 0.2 - vOut * 1.8);
    vec4 c = mix(vec4(uLit * 0.05, shade), vec4(uLit * 0.9, 0.75), foam);
    c.a *= uShow;
    if (c.a < 0.01) discard;
    gl_FragColor = c;
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/** A band on the water round hulls of these outlines ([x, z], +x to +z round), `reachM` wide with round corners. aOut runs 0 to 1 across it. */
function skirtShape(hulls: readonly [number, number][][], reachM: number): THREE.BufferGeometry {
  const at: number[] = [];
  const out: number[] = [];
  const index: number[] = [];
  const rows = [-0.06, 0.05, 0.2, 0.5, 1];
  for (const hull of hulls) {
    // Round the plan: where each spoke starts on the hull's side and which way it points.
    const spokes: [number, number, number, number][] = [];
    const turns = hull.map(([x, z], i) => {
      const [xb, zb] = hull[(i + 1) % hull.length]!;
      return Math.atan2(x - xb, zb - z);
    });
    hull.forEach(([xa, za], j) => {
      const next = (j + 1) % hull.length;
      const [xb, zb] = hull[next]!;
      const turn = turns[j]!;
      const round = (turns[next]! - turn + 4 * Math.PI) % (2 * Math.PI);
      const n = Math.max(2, Math.ceil(Math.hypot(xb - xa, zb - za) / 6));
      for (let i = 0; i <= n; i++) spokes.push([xa + ((xb - xa) * i) / n, za + ((zb - za) * i) / n, Math.cos(turn), Math.sin(turn)]);
      for (const k of [1, 2]) spokes.push([xb, zb, Math.cos(turn + (k * round) / 3), Math.sin(turn + (k * round) / 3)]);
    });
    const base = at.length / 3;
    const wide = rows.length;
    spokes.forEach(([x, z, dx, dz], i) => {
      for (const r of rows) {
        at.push(x + dx * r * reachM, 0, z + dz * r * reachM);
        out.push(Math.max(0, r));
      }
      const [a, b] = [base + i * wide, base + ((i + 1) % spokes.length) * wide];
      for (let k = 0; k < wide - 1; k++) index.push(a + k, a + k + 1, b + k, b + k, a + k + 1, b + k + 1);
    });
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  g.setAttribute('aOut', new THREE.Float32BufferAttribute(out, 1));
  g.setIndex(index);
  return g;
}

/** A box's outline, for skirtShape. */
const outline = (x0: number, x1: number, z0: number, z1: number): [number, number][] => [[x1, z0], [x1, z1], [x0, z1], [x0, z0]];

/** The tugs of a jackup's or a semi's tow, their lines and their exhaust, drawn in `tow`. */
function createTugs(kit: MachineKit, way: 'jackup' | 'semi', tow: THREE.Group, ground: number, small: boolean, owned: { dispose(): void }[]) {
  // --- The tugs, one shape drawn twice.
  const tugs = new THREE.InstancedMesh(kit.keep(tugShape(small)), kit.material, S.tugs.length);
  tugs.frustumCulled = false;
  tugs.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  tow.add(tugs);
  owned.push(tugs);
  const frames = S.tugs.map(() => new THREE.Matrix4());

  // --- The tow lines, sagging from each tug's winch over its stern to a corner of the rig.
  const [tx, ty, tz] = S.towTo[way] as [number, number, number];
  const LINKS = small ? 14 : 28;
  const lineGeometry = new THREE.BufferGeometry();
  const lineAt = new THREE.BufferAttribute(new Float32Array(S.tugs.length * (LINKS + 1) * 4 * 3), 3).setUsage(THREE.DynamicDrawUsage);
  lineGeometry.setAttribute('position', lineAt);
  const lineIndex: number[] = [];
  S.tugs.forEach((_, t) => {
    for (let i = 0; i < LINKS; i++)
      for (let k = 0; k < 4; k++) {
        const a = (t * (LINKS + 1) + i) * 4;
        const [p, q] = [a + k, a + ((k + 1) % 4)];
        lineIndex.push(p, p + 4, q, q, p + 4, q + 4);
      }
  });
  lineGeometry.setIndex(lineIndex);
  const linePaint = new THREE.MeshBasicMaterial({ color: '#15181b', side: THREE.DoubleSide });
  const lines = new THREE.Mesh(lineGeometry, linePaint);
  lines.frustumCulled = false;
  tow.add(lines);
  owned.push(lineGeometry, linePaint);

  // --- The tugs' exhaust, working hard.
  const smokes = S.tugs.map((_, i) => createPlume(TUG.stacks.map(([x, y, z]) => ({ x, y, z })), { ...(S.smoke as unknown as PlumeLook), puffs: small ? 8 : 16 }, 7401 + i));
  for (const p of smokes) {
    tow.add(p.mesh);
    owned.push(p);
  }

  const [bow, side, up, along, from, to, spot] = Array.from({ length: 7 }, () => new THREE.Vector3()) as [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3];

  return {
    update(sea: SeaView, lit: THREE.Color, time: number): void {
      S.tugs.forEach(({ x, z, headingDeg }, i) => {
        // She rides the waves bow, stern and beams, a little less than they do, squatting by the stern.
        const a = -headingDeg * DEG;
        const y = (dx: number, dz: number): number => sea.heightAt(x + dx * Math.cos(a) + dz * Math.sin(a), z - dx * Math.sin(a) + dz * Math.cos(a));
        const [b, st, l, r] = [y(0, -12), y(0, 12), y(-4, 0), y(4, 0)];
        along.set(-Math.sin(a) * 24, (b - st) * 0.8 + 0.7, -Math.cos(a) * 24).normalize();
        side.set(Math.cos(a) * 8, (r - l) * 0.5, -Math.sin(a) * 8).normalize();
        up.crossVectors(side, along).normalize();
        side.crossVectors(along, up);
        const m = frames[i]!.makeBasis(side, up, bow.copy(along).negate()).setPosition(x, (b + st + l + r) / 4, z);
        tugs.setMatrixAt(i, m);
        smokes[i]!.update({ time, strength: 1, wind: { x: 0.6, z: S.sailMps + 0.8 }, lit, origin: spot.setFromMatrixPosition(m) });
        // Her line, off the winch and over the stern roller.
        from.set(0, 2.8, 16.8).applyMatrix4(m);
        to.set(tx * Math.sign(x), ground + ty, tz);
        for (let k = 0; k <= LINKS; k++) {
          const u = k / LINKS;
          spot.lerpVectors(from, to, u);
          spot.y -= 4 * u * (1 - u) * (S.sagM + 0.5 * Math.sin(time * 0.9 + i));
          for (let c = 0; c < 4; c++) {
            const turn = (c * Math.PI) / 2;
            lineAt.setXYZ((i * (LINKS + 1) + k) * 4 + c, spot.x + Math.cos(turn) * S.lineM, spot.y + Math.sin(turn) * S.lineM, spot.z);
          }
        }
      });
      tugs.instanceMatrix.needsUpdate = true;
      lineAt.needsUpdate = true;
    },
  };
}

export function createSeaMove(kit: MachineKit, way: SeaSite, style: KitStyle, seaM: number, small: boolean): RigMove {
  const ground = -kitSizes(style).floorHeight;
  const group = new THREE.Group();
  group.name = 'sea-move';
  const owned: { dispose(): void }[] = [];
  /** What shows only while the rig is on its way: the wakes, and the tugs. */
  const tow = new THREE.Group();
  group.add(tow);
  // The ship goes under her own power.
  const tugs = way === 'ship' ? null : createTugs(kit, way, tow, ground, small, owned);

  // --- The wakes, lying on the water: one mesh for all of them.
  const H = render.site.hull;
  const P = render.site.semiPontoon;
  const hull = shipOutline(0);
  /** The middles of the semi's two pontoons. */
  const pontoons = [...new Set(render.site.semiColumns.map((c) => c.x))];
  const wakes: Wake[] = [
    ...(tugs ? S.tugs : []).map(({ x, z, headingDeg }) => {
      const a = -headingDeg * DEG;
      return { x: x - Math.sin(a) * TUG.halfLong, z: z - Math.cos(a) * TUG.halfLong, half: TUG.half, longM: 105, opens: 15, wash: 1, turn: a };
    }),
    ...(way === 'jackup'
      ? [{ x: 0, z: H.minZ - 2, half: H.maxX + 1, longM: 230, opens: 34, wash: 0.25, turn: 0 }]
      : way === 'ship'
        ? [{ x: 0, z: Math.min(...hull.map(([, z]) => z)) - 2, half: Math.max(...hull.map(([x]) => x)) - 6, longM: 330, opens: 38, wash: 0.55, turn: 0 }]
        : pontoons.map((x) => ({ x, z: P.fromZ - P.wideM / 2 - 2, half: P.wideM / 2 + 1.5, longM: 210, opens: 20, wash: 0.45, turn: 0 }))),
  ];
  const wakeGeometry = new THREE.BufferGeometry();
  {
    const at: number[] = [];
    const how: number[] = [];
    const index: number[] = [];
    const [rows, cols] = [30, 12];
    for (const w of wakes) {
      const base = at.length / 3;
      for (let i = 0; i <= rows; i++)
        for (let j = 0; j <= cols; j++) {
          const aft = (i / rows) ** 1.4 * w.longM;
          const u = (j / cols) * 2 - 1;
          // The bow shoulders the water aside, then it runs out behind in a V.
          const wide = (w.half + 0.8) * Math.min(1, Math.sqrt(aft / (w.half * 1.3)) * 0.9 + 0.12) + (aft / w.longM) * w.opens;
          at.push(w.x + u * wide * Math.cos(w.turn) + aft * Math.sin(w.turn), 0, w.z - u * wide * Math.sin(w.turn) + aft * Math.cos(w.turn));
          how.push(u, aft, w.longM, w.wash);
          if (i > 0 && j > 0) {
            const a = base + (i - 1) * (cols + 1) + j - 1;
            index.push(a, a + cols + 1, a + 1, a + 1, a + cols + 1, a + cols + 2);
          }
        }
    }
    wakeGeometry.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
    wakeGeometry.setAttribute('aWake', new THREE.Float32BufferAttribute(how, 4));
    wakeGeometry.setIndex(index);
  }
  owned.push(wakeGeometry);
  // --- The water round the hull, or the semi's pontoons, once they are afloat.
  const skirtGeometry = skirtShape(
    way === 'jackup'
      ? [outline(H.minX, H.maxX, H.minZ, H.maxZ)]
      : way === 'ship'
        ? [[...hull].reverse()]
        : pontoons.map((x) => outline(x - P.wideM / 2, x + P.wideM / 2, P.fromZ - P.wideM / 2, P.toZ + P.wideM / 2)),
    S.skirtM,
  );
  owned.push(skirtGeometry);
  /** The hull is in the water over this height of it, m up the rig (a semi's pontoons break it under it). */
  const afloatUp = way === 'jackup' ? ground - H.depthM - seaM : P.topM - seaM;
  const water = { uLit: { value: new THREE.Color() }, uShow: { value: 0 } };
  let wake: THREE.Mesh | null = null;
  let skirt: THREE.Mesh | null = null;
  /** Something drawn lying on the water, riding its waves `overM` clear of them; `glsl` hands its own numbers on. */
  function onWater(sea: SeaView, geometry: THREE.BufferGeometry, overM: number, pass: { declare: string; set: string }, fragmentShader: string): THREE.Mesh {
    const material = new THREE.ShaderMaterial({
      uniforms: { ...sea.surface.uniforms, ...water },
      vertexShader: `${sea.surface.glsl}
        varying vec2 vAt;
        ${pass.declare}
        void main() {
          float h; vec2 g;
          vec4 at = modelMatrix * vec4(position, 1.0);
          seaWaves(at.xz, h, g);
          at.y += h + ${overM.toFixed(2)};
          vAt = at.xz;
          ${pass.set}
          gl_Position = projectionMatrix * viewMatrix * at;
        }`,
      fragmentShader,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    owned.push(material);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.frustumCulled = false;
    mesh.renderOrder = 1;
    return mesh;
  }

  let time = 0;
  /** How far up the rig the water is now, m. */
  let nowUp = 0;

  return {
    group,
    update(kind, t, aspect): MoveLook {
      const { name, f, s, left } = shotAt(way, kind, t);
      time = t;
      const upM = (nowUp = seaRun(name, S.upM, s));
      const drifts = 'drifts' in tuning.shots[name];
      const sailedM = way === 'ship' ? seaRun(name, S.shipM, s) : drifts ? s * S.sailMps : 0;
      tow.visible = drifts;
      const shot = moveCamera(name, f, aspect, 1, ground);
      // The camera floats: its height is over the water, not the deck.
      shot.position.y += seaM + upM - ground;
      if (drifts) shot.position.z += sailedM;
      return {
        name,
        shot,
        mast: HERE,
        shows: { mast: true, floor: true, lease: true },
        towerGone: false,
        floods: !!shot.golden && left < tuning.floodsS,
        sea: { upM, legsM: seaRun(name, S.legsM, s), sailedM, calmM: S.calmM },
      };
    },
    float(sea, lit) {
      water.uLit.value.copy(lit);
      if (!skirt) {
        skirt = onWater(sea, skirtGeometry, 0.12, { declare: 'attribute float aOut; varying float vOut;', set: 'vOut = aOut;' }, SKIRT_FRAGMENT);
        group.add(skirt);
      }
      skirt.position.y = seaM + nowUp;
      water.uShow.value = way === 'ship' ? 1 : THREE.MathUtils.smoothstep(way === 'jackup' ? nowUp - afloatUp : afloatUp - nowUp, 0, 0.8);
      skirt.visible = water.uShow.value > 0;
      if (!tow.visible) return;
      if (!wake) {
        wake = onWater(sea, wakeGeometry, 0.25, { declare: 'attribute vec4 aWake; varying vec4 vWake;', set: 'vWake = aWake;' }, WAKE_FRAGMENT);
        tow.add(wake);
      }
      wake.position.y = seaM + nowUp;
      tugs?.update(sea, lit, time);
    },
    shadows() {
      // Nothing out here stands near enough to the deck to shade it.
    },
    dispose() {
      for (const o of owned) o.dispose();
    },
  };
}
