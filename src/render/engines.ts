// The gen sets at work, on the baked engine houses to the left of the floor
// (rig v2). A diesel-electric rig makes its own power, so everything the
// driller does lands on these engines:
//
//   - The power asked for comes from the tour by the textbook formulas: the
//     pumps, the top drive and the drawworks lifting the string.
//   - Another engine starts when the ones running are near their limit, and
//     the last one shuts down again once they can do without it.
//   - Each has two radiator fans behind guards, facing the driller, and two
//     exhaust stacks whose rain caps are blown open by the exhaust and flap.
//   - A jump in load leaves the turbo behind for a second or two: until it
//     catches up the smoke is black (src/render/exhaust.ts draws it).
//
// Everything here moves on real seconds, eased, so it reads the same at every
// game speed. Four draw calls however many engines.
//
// Presentation only: it reads the tour and never changes it. Numbers are in
// src/data/tuning/lease.json (engines).

import * as THREE from 'three';
import tuning from '../data/tuning/lease.json';
import type { TourState } from '../sim/tour';
import { box, place, rod, turned, type MachineKit } from './machine';
import { approach } from './pose';

const G = tuning.engines;
const X = tuning.exhaust;
const KW_PER_HP = 0.7457;
const FT_MIN_PER_MPS = 196.85;

/** What the rig draws from its engines, kW, with the block going up at `hoistMps`. */
export function powerKw(live: Pick<TourState['live'], 'gpm' | 'sppPsi' | 'torqueKftLb' | 'rpm' | 'hookLoadKlb'>, hoistMps: number): number {
  // Hydraulic horsepower = gpm x psi / 1714.
  const pumps = (Math.max(0, live.gpm) * Math.max(0, live.sppPsi)) / 1714 / G.pumpEff;
  // Rotary horsepower = torque (ft-lb) x rpm / 5252.
  const rotary = (Math.max(0, live.torqueKftLb) * 1000 * Math.max(0, live.rpm)) / 5252 / G.driveEff;
  // Hoisting horsepower = load (lb) x speed (ft/min) / 33,000.
  const hoist = (Math.max(0, live.hookLoadKlb) * 1000 * Math.max(0, hoistMps) * FT_MIN_PER_MPS) / 33000 / G.hoistEff;
  return G.houseKw + (pumps + rotary + hoist) * KW_PER_HP;
}

/** One gen set now. */
export interface GenSet {
  /** How fast it turns, 0 (stopped) to 1 (its steady governed speed). */
  turning: number;
  /** The share of its full load it carries. */
  load: number;
  /** How far its turbo has caught up with the load. */
  boost: number;
  /** How black its smoke is, 0 to 1. */
  soot: number;
}

/** The gen sets sharing the rig's load. */
export interface PowerPlant {
  readonly sets: readonly GenSet[];
  /** How many are running (or starting). */
  readonly running: number;
  /** Takes `dt` real seconds of the rig asking for `kw`; `settle` goes straight to where it would end up. */
  step(kw: number, dt: number, settle?: boolean): void;
}

export function createPowerPlant(count: number): PowerPlant {
  const sets: GenSet[] = Array.from({ length: count }, () => ({ turning: 0, load: 0, boost: 0, soot: 0 }));
  const least = Math.min(count, G.minRunning);
  let running = least;
  let shortFor = 0;
  let spareFor = 0;
  let first = true;
  return {
    sets,
    get running() {
      return running;
    },
    step(kw, dt, settle = false) {
      const now = settle || first;
      first = false;
      if (now) running = Math.min(count, Math.max(least, Math.ceil(kw / (G.eachKw * G.startShare))));
      shortFor = running < count && kw > running * G.eachKw * G.startShare ? shortFor + dt : 0;
      spareFor = running > least && kw < (running - 1) * G.eachKw * G.stopShare ? spareFor + dt : 0;
      if (shortFor > G.startAfterS) {
        running++;
        shortFor = 0;
      } else if (spareFor > G.stopAfterS) {
        running--;
        spareFor = 0;
      }
      // Only engines up to speed take load.
      sets.forEach((s, i) => (s.turning = now ? Number(i < running) : approach(s.turning, i < running ? 1 : 0, dt / G.spoolS)));
      const online = sets.reduce((sum, s) => sum + s.turning, 0);
      const share = Math.min(1.1, kw / (Math.max(0.5, online) * G.eachKw));
      for (const s of sets) {
        s.load = now ? share * s.turning : approach(s.load, share * s.turning, dt);
        s.boost = now ? s.load : s.boost + (s.load - s.boost) * Math.min(1, dt / G.turboS);
        // A cold engine smokes as it catches, too.
        const starting = s.turning > 0.05 && s.turning < 0.95 && sets.indexOf(s) < running ? 0.5 : 0;
        s.soot = Math.min(1, Math.max(starting, Math.max(0, s.load - s.boost - 0.03) * G.sootGain));
      }
    },
  };
}

// The spinning blades smeared into a disc: faint streaks running round it,
// a darker rim, and more of it the faster the fan turns.
const DISC_VERTEX = /* glsl */ `
  attribute vec2 aSpin;
  varying vec2 vAt;
  varying vec2 vSpin;
  void main() {
    vAt = position.xy;
    vSpin = aSpin;
    gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  }
`;
const DISC_FRAGMENT = /* glsl */ `
  uniform vec3 uColour;
  uniform float uOpacity;
  varying vec2 vAt;
  varying vec2 vSpin;
  void main() {
    float r = length(vAt);
    float a = atan(vAt.y, vAt.x) + vSpin.y;
    float streak = 0.72 + 0.28 * sin(a * 6.0) * smoothstep(0.1, 0.7, r);
    float rings = 0.9 + 0.1 * sin(r * 60.0);
    float alpha = uOpacity * vSpin.x * streak * smoothstep(0.12, 0.3, r);
    gl_FragColor = vec4(uColour * rings * (0.8 + 0.5 * r), alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export interface EnginesInput {
  /** What the rig draws, kW (powerKw). */
  kw: number;
  /** What lights a surface out in the air this frame. */
  lit: THREE.Color;
  /** The floods' light on the lease now, colour times level (black by day). */
  floods: THREE.Color;
  /** Real seconds (stands still with reduced motion). */
  time: number;
  /** Real seconds since the last drawn frame. */
  dt: number;
  /** Reduced motion: the fans, caps and shudder hold still. */
  still: boolean;
}

export interface Engines {
  group: THREE.Group;
  readonly state: PowerPlant;
  update(input: EnginesInput): void;
  dispose(): void;
}

/** The `count` gen sets of a rig whose floor stands `floorHeight` m over the pad; `small` draws them lighter (the Lite tier). */
export function createEngines(kit: MachineKit, floorHeight: number, count: number, small: boolean): Engines {
  const group = new THREE.Group();
  group.name = 'engines';
  const plant = createPowerPlant(count);
  const sides = small ? 12 : 24;
  const at = X.genSetX.slice(0, count).map((x) => new THREE.Vector3(x, -floorHeight + G.padUpM, G.frontZ));
  const FANS = [-G.fanX, G.fanX];
  const STACKS = [-X.stackDx, X.stackDx];
  const stackZ = X.stackZ - G.frontZ;
  /** The top of a stack's straight end, over the bake's bent tip. */
  const lipY = X.stackUpM - G.padUpM - 0.1;
  const tipX = (side: number): number => side - 0.3;
  const facing = [Math.PI / 2, 0, 0] as const;

  // --- What stands still: the radiator's frame, shrouds and guards, the silencers and stack ends.
  const parts: THREE.BufferGeometry[] = [
    place(new THREE.PlaneGeometry(4.3, 2.5), 'steelDark', { at: [0, G.fanUpM, 0.05], shade: 0.45 }),
    place(box(4.5, 0.14, 0.34, small ? 0 : undefined), 'yellow', { at: [0, G.fanUpM + 1.25, 0.17] }),
    place(box(4.5, 0.14, 0.34, small ? 0 : undefined), 'yellow', { at: [0, G.fanUpM - 1.25, 0.17], worn: 0.3 }),
  ];
  for (const x of [-2.18, 0, 2.18]) parts.push(place(box(0.12, 2.4, 0.3, small ? 0 : undefined), 'yellow', { at: [x, G.fanUpM, 0.17] }));
  const R = G.fanR;
  for (const x of FANS) {
    const front = [x, G.fanUpM, 0.05] as const;
    parts.push(place(turned([[R - 0.02, 0.24], [R - 0.02, 0]], sides), 'steelDark', { at: front, turn: facing, shade: 0.3 }));
    parts.push(place(turned([[R + 0.06, 0.24], [R - 0.02, 0.24]], sides), 'steel', { at: front, turn: facing, worn: 0.4 }));
    // The guard: rings and spokes of flat bar.
    for (const r of small ? [0.55] : [0.28, 0.52, 0.76]) {
      parts.push(place(new THREE.RingGeometry(r - 0.016, r + 0.016, sides), 'bright', { at: [x, G.fanUpM, 0.31] }));
    }
    for (let k = 0; k < (small ? 2 : 4); k++) {
      parts.push(place(new THREE.PlaneGeometry(R * 2, 0.03), 'bright', { at: [x, G.fanUpM, 0.315], turn: [0, 0, (k * Math.PI) / (small ? 2 : 4) + 0.4] }));
    }
  }
  for (const x of STACKS) {
    parts.push(place(turned([[0.17, 3.45], [0.33, 3.65], [0.33, 4.75], [0.17, 4.95]], small ? 8 : 14), 'steel', { at: [x, 0, stackZ], worn: 0.2 }));
    parts.push(place(rod(0.19, 0.55, small ? 7 : 12, 0.19, true), 'steelDark', { at: [tipX(x), lipY - 0.275, stackZ], shade: 0.35 }));
  }
  const body = kit.mesh(parts);
  const houses = new THREE.InstancedMesh(body.geometry, kit.material, count);

  // --- The fans: six pitched blades on a hub.
  const blades: THREE.BufferGeometry[] = [place(rod(0.17, 0.14, small ? 6 : 10), 'steelDark', { turn: facing })];
  for (let k = 0; k < 6; k++) {
    const a = (k * Math.PI) / 3;
    const mid = (R + 0.12) / 2;
    const blade = new THREE.PlaneGeometry(R - 0.2, 0.3).rotateX(-0.45).translate(mid, 0, 0);
    blades.push(place(blade, 'steel', { turn: [0, 0, a], shade: 0.15 }));
  }
  const fans = new THREE.InstancedMesh(kit.mesh(blades).geometry, kit.material, count * 2);

  // --- Their blur, over the blades and under the guard.
  const discGeometry = new THREE.CircleGeometry(R - 0.04, sides);
  const spin = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 2);
  discGeometry.setAttribute('aSpin', spin);
  const discMaterial = new THREE.ShaderMaterial({
    uniforms: { uColour: { value: new THREE.Color() }, uOpacity: { value: G.discOpacity } },
    vertexShader: DISC_VERTEX,
    fragmentShader: DISC_FRAGMENT,
    transparent: true,
    depthWrite: false,
  });
  const discs = new THREE.InstancedMesh(discGeometry, discMaterial, count * 2);

  // --- The rain caps, each hinged on the edge of its stack with a counterweight behind.
  const cap = kit.mesh([
    place(rod(0.21, 0.025, small ? 7 : 12), 'steel', { at: [0.2, 0.01, 0], worn: 0.5 }),
    place(box(0.14, 0.07, 0.1, 0), 'steelDark', { at: [-0.1, 0, 0] }),
  ]);
  const caps = new THREE.InstancedMesh(cap.geometry, kit.material, count * 2);

  const all = [houses, fans, discs, caps];
  const painted = [houses, fans, caps];
  for (const m of all) {
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    // Spread along the pad: three would cull them by the first one's place.
    m.frustumCulled = false;
    group.add(m);
  }

  const angle = at.map((_, i) => i * 0.7);
  const m4 = new THREE.Matrix4();
  const turn = new THREE.Matrix4();
  const where = new THREE.Vector3();
  const colour = new THREE.Color('#c9cdd0');
  const flooded = new THREE.Color();
  const gain = new THREE.Color();

  return {
    group,
    state: plant,
    update({ kw, lit, floods, time, dt, still }) {
      plant.step(kw, dt, still);
      discMaterial.uniforms.uColour!.value.copy(colour).multiply(lit).multiplyScalar(0.55);
      // The bake's night light reaches the engine houses; three's floods, aimed
      // at the rig floor, don't: the parts take it as a stronger colour.
      flooded.setScalar(1).add(gain.copy(floods).multiplyScalar(G.floodGain));
      for (const m of painted) {
        for (let k = 0; k < m.count; k++) m.setColorAt(k, flooded);
        m.instanceColor!.needsUpdate = true;
      }
      at.forEach((base, i) => {
        const s = plant.sets[i]!;
        const shake = still ? 0 : G.shakeM * s.turning * (0.25 + 0.75 * s.load);
        where.copy(base);
        where.x += shake * Math.sin(time * 41 + i * 2);
        where.y += shake * 0.6 * Math.sin(time * 53 + i);
        houses.setMatrixAt(i, m4.makeTranslation(where));
        if (!still) angle[i] = (angle[i]! + Math.min(G.shownRps, s.turning * G.fanRps) * Math.PI * 2 * dt) % (Math.PI * 2);
        FANS.forEach((x, k) => {
          const n = i * 2 + k;
          const a = angle[i]! + k * 0.5;
          fans.setMatrixAt(n, m4.makeRotationZ(-a).setPosition(where.x + x, where.y + G.fanUpM, where.z + 0.16));
          discs.setMatrixAt(n, m4.makeTranslation(where.x + x, where.y + G.fanUpM, where.z + 0.27));
          // No blur until the blades turn faster than they are drawn.
          spin.setXY(n, Math.max(0, (s.turning * G.fanRps - G.shownRps) / (G.fanRps - G.shownRps)), a);
        });
        STACKS.forEach((x, k) => {
          const flutter = still ? 0 : Math.sin(time * 19 + n2(i, k)) * 0.6 + Math.sin(time * 31.3 + n2(i, k) * 2) * 0.4;
          const [idle, full] = G.capDeg as [number, number];
          const open = s.turning * (idle + (full - idle) * Math.min(1, s.load) + G.flapDeg * flutter * (0.4 + 0.6 * s.load));
          turn.makeRotationZ((open * Math.PI) / 180);
          caps.setMatrixAt(i * 2 + k, turn.setPosition(where.x + tipX(x) - 0.2, where.y + lipY + 0.01, where.z + stackZ));
        });
      });
      for (const m of all) m.instanceMatrix.needsUpdate = true;
      spin.needsUpdate = true;
    },
    dispose() {
      for (const m of all) m.dispose();
      discGeometry.dispose();
      discMaterial.dispose();
    },
  };
}

/** A phase of its own for each stack's flutter. */
function n2(i: number, k: number): number {
  return i * 2.1 + k * 1.3;
}
