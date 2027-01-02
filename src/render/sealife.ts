// Life round an offshore rig (Kelbo's pick, 20 Dec 2026), in the 3D window:
//
//   - Spray: white water bursting up the jackup's legs, the semi's columns
//     or the ship's side where the swell comes from, more and higher the bigger the sea.
//   - The supply boat standing off the rig through the working day, riding
//     the same waves the water draws; it heads for shelter when the sea gets
//     up past what it can work in. Its navigation lights burn after dark.
//   - The crew change helicopter: half an hour before each crew change it
//     flies in from the horizon and settles on the helideck, rotor turning,
//     and lifts off again after the change (as the land rigs' crews come and
//     go by pickup, src/render/lease.ts).
//   - Gulls wheeling round the derrick in daylight.
//
// Draw calls: the spray is one set of points, the gulls one mesh (flapped
// and flown in the vertex shader), the boat and the helicopter a mesh each
// (painted in vertex colours) plus their lights and rotor.
//
// Presentation only: it reads the tour and never changes it. The pure parts
// (sprayAmount, boatOnStation, heliTarget) are tested. Numbers are in
// src/data/tuning/render.json (seaLife, site for the legs and helideck).

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import tuning from '../data/tuning/render.json';
import safety from '../data/tuning/safety.json';
import { SWELL } from './sea';
import { shipOutline } from './site';
import type { SeaSite } from './siteKind';

const L = tuning.seaLife;
const S = tuning.site;
const DEG = Math.PI / 180;

/** How much spray the legs throw for a sea of `hsM` (significant wave height, m): 0 to 1. */
export function sprayAmount(hsM: number): number {
  return Math.min(1, Math.max(0, (hsM - L.spray.minHsM) / (L.spray.fullHsM - L.spray.minHsM)));
}

/** Whether the supply boat is standing off the rig at this hour of the day in a sea of `hsM`. */
export function boatOnStation(hourOfDay: number, hsM: number): boolean {
  const h = ((hourOfDay % 24) + 24) % 24;
  return h >= L.boat.hours[0]! && h < L.boat.hours[1]! && hsM < L.boat.maxHsM;
}

/** Whether the helicopter should be on the helideck at this hour (around each crew change). */
export function heliTarget(hourOfDay: number): boolean {
  const h = ((hourOfDay % 24) + 24) % 24;
  const changes = safety.crewChangeHours;
  const since = Math.min(...changes.map((c) => (h - c + 24) % 24));
  const until = Math.min(...changes.map((c) => (c - h + 24) % 24));
  return until <= L.heli.arriveH || since < L.heli.leaveH;
}

export interface SeaLifeInput {
  /** The tour's hour of the day (0 to 24). */
  hourOfDay: number;
  /** The sea the sim is drawing now, significant wave height (m). */
  hsM: number;
  /** The water, for its height at a point (src/render/sea.ts). */
  sea: { heightAt(x: number, z: number): number };
  /** How dark it is, 0 day to 1 night. */
  dark: number;
  /** What lights a surface out in the air this frame. */
  lit: THREE.Color;
  /** Real seconds (stands still with reduced motion). */
  time: number;
  /** Real seconds since the last drawn frame. */
  dt: number;
  /** Reduced motion: things go straight to where they're going and nothing flaps. */
  still: boolean;
}

export interface SeaLife {
  readonly group: THREE.Group;
  update(input: SeaLifeInput): void;
  /** Drawing-buffer pixels per metre at 1 m away, for the spray's drop size. */
  setScale(pxPerM: number): void;
  /** For the tests: is the boat showing, and how far in the helicopter is (0 away, 1 on the deck). */
  readonly boatShowing: boolean;
  readonly heliIn: number;
  dispose(): void;
}

/** Boxes painted in vertex colours, merged into one geometry (shading baked in: tops light, sides darker). */
function paintedBoxes(boxes: [number, number, number, number, number, number, string][]): THREE.BufferGeometry {
  const parts = boxes.map(([w, h, d, x, y, z, hex]) => {
    const g = new THREE.BoxGeometry(w, h, d).toNonIndexed();
    g.translate(x, y, z);
    g.deleteAttribute('uv');
    const c = new THREE.Color(hex);
    const n = g.getAttribute('normal');
    const colours: number[] = [];
    for (let i = 0; i < n.count; i++) {
      const shade = n.getY(i) > 0.5 ? 1 : n.getY(i) < -0.5 ? 0.4 : Math.abs(n.getX(i)) > 0.5 ? 0.75 : 0.85;
      colours.push(c.r * shade, c.g * shade, c.b * shade);
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
    return g;
  });
  const out = mergeGeometries(parts);
  for (const p of parts) p.dispose();
  return out;
}

const SPRAY_VERTEX = /* glsl */ `
  attribute vec3 aSeed;
  uniform float uTime;
  uniform float uAmount;
  uniform float uScale;
  uniform vec2 uSwell;
  varying float vAlpha;
  void main() {
    // aSeed: x the burst's phase, y where round the leg (-1 to 1), z how hard.
    float t = fract(uTime / ${L.spray.burstS.toFixed(2)} + aSeed.x);
    // Bursts only every so often per drop, and only as many as the sea gives.
    float on = step(aSeed.z, uAmount);
    vec2 side = vec2(-uSwell.y, uSwell.x);
    vec2 out2 = -uSwell * (0.6 + 0.5 * aSeed.z) + side * aSeed.y * 0.9;
    float rise = ${L.spray.riseM.toFixed(2)} * (0.5 + uAmount * 1.5) * (0.6 + 0.8 * aSeed.z);
    vec3 p = position;
    p.xz += out2 * t * 2.5;
    p.y += rise * 4.0 * t * (1.0 - t);
    vAlpha = on * (1.0 - t) * smoothstep(0.0, 0.08, t);
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = vAlpha > 0.0 ? min(64.0, ${L.spray.sizeM.toFixed(2)} * (0.6 + t) * uScale / max(0.5, -mv.z)) : 0.0;
  }
`;
const SPRAY_FRAGMENT = /* glsl */ `
  uniform vec3 uColour;
  varying float vAlpha;
  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    float a = vAlpha * (1.0 - smoothstep(0.3, 1.0, d)) * 0.7;
    if (a < 0.01) discard;
    gl_FragColor = vec4(uColour, a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

// The gulls: each is two wing triangles; aGull holds its lap's radius,
// height, speed and phase. They wheel round the derrick, banking a little,
// wings beating with a glide now and then.
const GULL_VERTEX = /* glsl */ `
  attribute vec4 aGull;
  attribute float aSide;
  uniform float uTime;
  uniform float uFlap;
  void main() {
    float ang = uTime * aGull.z + aGull.w * 6.2832;
    vec3 centre = vec3(cos(ang) * aGull.x, aGull.y + 2.0 * sin(ang * 2.3 + aGull.w * 9.0), sin(ang) * aGull.x - 10.0);
    // Heading along the lap (tangent), wings across it.
    vec3 fwd = normalize(vec3(-sin(ang), 0.0, cos(ang)));
    vec3 across = vec3(-fwd.z, 0.0, fwd.x);
    float glide = step(0.3, fract(uTime * 0.15 + aGull.w));
    float beat = sin(uTime * ${(L.gulls.flapHz * 2 * Math.PI).toFixed(3)} + aGull.w * 20.0) * glide * uFlap;
    // position: x along the wing (0 at the body), z along the body.
    float lift = abs(position.x) * (0.25 + 0.6 * beat);
    vec3 p = centre + across * position.x + fwd * position.z + vec3(0.0, lift, 0.0);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`;
const GULL_FRAGMENT = /* glsl */ `
  uniform vec3 uColour;
  void main() {
    gl_FragColor = vec4(uColour, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/**
 * Builds the life round an offshore rig of `kind` whose lease deck is
 * `deckY` and sea `seaY` (both m in the rig's frame, at rest).
 */
export function createSeaLife(kind: SeaSite, deckY: number, seaY: number): SeaLife {
  const group = new THREE.Group();
  group.name = 'sea-life';
  const owned: { dispose(): void }[] = [];
  const own = <X extends { dispose(): void }>(x: X): X => {
    owned.push(x);
    return x;
  };

  // --- Spray at each leg or column, on the swell's side.
  // A ship has none: the seas burst along her side where they come from, at a few places.
  const legs =
    kind === 'jackup'
      ? S.jackupLegs.map((p) => ({ ...p, r: S.legSideM * 0.6 }))
      : kind === 'semi'
        ? S.semiColumns.map((p) => ({ ...p, r: S.columnR }))
        : shipOutline(0).filter(([x, z], i) => i % 2 === 0 && x * SWELL.x + z * SWELL.z < 0).map(([x, z]) => ({ x, z, r: 3 }));
  const positions: number[] = [];
  const seeds: number[] = [];
  let n = 1;
  const rand = (): number => {
    n = (n * 16807) % 2147483647;
    return n / 2147483647;
  };
  for (const leg of legs) {
    for (let i = 0; i < L.spray.count; i++) {
      const across = rand() * 2 - 1;
      // On the leg's face toward the oncoming swell.
      const sx = -SWELL.x * leg.r + -SWELL.z * across * leg.r * 0.8;
      const sz = -SWELL.z * leg.r + SWELL.x * across * leg.r * 0.8;
      positions.push(leg.x + sx, 0, leg.z + sz);
      seeds.push(rand(), across, rand());
    }
  }
  const sprayGeometry = own(new THREE.BufferGeometry());
  sprayGeometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  sprayGeometry.setAttribute('aSeed', new THREE.Float32BufferAttribute(seeds, 3));
  const sprayUniforms = {
    uTime: { value: 0 },
    uAmount: { value: 0 },
    uScale: { value: 300 },
    uSwell: { value: new THREE.Vector2(SWELL.x, SWELL.z) },
    uColour: { value: new THREE.Color(L.spray.colour) },
  };
  const spray = new THREE.Points(
    sprayGeometry,
    own(new THREE.ShaderMaterial({ uniforms: sprayUniforms, vertexShader: SPRAY_VERTEX, fragmentShader: SPRAY_FRAGMENT, transparent: true, depthWrite: false })),
  );
  spray.frustumCulled = false;
  spray.position.y = seaY;
  group.add(spray);
  const sprayColour = new THREE.Color(L.spray.colour);

  // --- The supply boat: a red hull, the white house forward, the open
  // cargo deck aft with containers on it. Bow toward +z before turning.
  const B = L.boat;
  const len = B.lengthM;
  const beam = len * 0.25;
  const [c1, c2, c3] = B.cargo as [string, string, string];
  const boatGeometry = own(
    paintedBoxes([
      [beam, 4, len, 0, 0.5, 0, B.hull],
      [beam * 0.7, 3, len * 0.12, 0, 1.0, len * 0.53, B.hull], // the bow
      [beam * 0.98, 0.3, len * 0.62, 0, 2.6, -len * 0.17, B.deck],
      [beam * 0.9, 6, len * 0.2, 0, 5.5, len * 0.3, B.house],
      [beam * 0.7, 2.6, len * 0.14, 0, 9.8, len * 0.33, B.house], // the bridge
      [beam * 0.72, 0.9, len * 0.12, 0, 9.4, len * 0.34, '#1b232b'], // bridge windows
      [2.4, 2.6, 6, -beam * 0.25, 4.05, -len * 0.05, c1],
      [2.4, 2.6, 6, beam * 0.2, 4.05, -len * 0.12, c2],
      [2.4, 2.6, 12, 0, 4.05, -len * 0.33, c3],
      [0.4, 6, 0.4, 0, 14, len * 0.33, B.house], // the mast
    ]),
  );
  const vertexLit = own(new THREE.MeshLambertMaterial({ vertexColors: true }));
  const boat = new THREE.Group();
  boat.add(new THREE.Mesh(boatGeometry, vertexLit));
  // Navigation lights: red to port, green to starboard, white at the masthead.
  const navGeometry = own(new THREE.SphereGeometry(0.5, 6, 4));
  const nav = (hex: string, x: number, y: number, z: number): THREE.MeshBasicMaterial => {
    const m = own(new THREE.MeshBasicMaterial({ color: new THREE.Color(hex), fog: false }));
    const mesh = new THREE.Mesh(navGeometry, m);
    mesh.position.set(x, y, z);
    boat.add(mesh);
    return m;
  };
  const navs = [nav('#ff3020', -beam * 0.45, 10, len * 0.33), nav('#30ff60', beam * 0.45, 10, len * 0.33), nav('#ffffff', 0, 17, len * 0.33)];
  const navOn = navs.map((m) => m.color.clone());
  const berth = kind === 'ship' ? S.ship.boat : B;
  boat.rotation.y = berth.headingDeg * DEG;
  boat.visible = false;
  group.add(boat);

  // --- The crew change helicopter: a cabin, tail boom and fin, skids, the
  // rotor as a see-through disc and two blades, and a red beacon.
  const H = L.heli;
  const heli = new THREE.Group();
  const heliGeometry = own(
    paintedBoxes([
      [3, 3.2, 8, 0, 2.4, 1.5, H.body],
      [2.6, 1.2, 2, 0, 2.9, 5.8, '#1b232b'], // the windscreen
      [3.05, 0.5, 8.05, 0, 1.4, 1.5, H.trim],
      [0.8, 0.9, 8, 0, 3.2, -5.5, H.body],
      [0.3, 2.6, 1.6, 0, 4.4, -9.2, H.trim],
      [0.2, 0.2, 7, -1.3, 0.3, 1.5, '#2a2d30'],
      [0.2, 0.2, 7, 1.3, 0.3, 1.5, '#2a2d30'],
      [0.5, 0.8, 0.5, 0, 4.4, 1.5, '#2a2d30'], // the rotor mast
    ]),
  );
  heli.add(new THREE.Mesh(heliGeometry, vertexLit));
  const rotor = new THREE.Group();
  rotor.position.set(0, 4.9, 1.5);
  const bladeGeometry = own(new THREE.BoxGeometry(17, 0.08, 0.5));
  const bladeMaterial = own(new THREE.MeshLambertMaterial({ color: new THREE.Color('#25282b') }));
  rotor.add(new THREE.Mesh(bladeGeometry, bladeMaterial), new THREE.Mesh(bladeGeometry, bladeMaterial));
  rotor.children[1]!.rotation.y = Math.PI / 2;
  const discMaterial = own(new THREE.MeshBasicMaterial({ color: new THREE.Color('#30353a'), transparent: true, opacity: 0.18, depthWrite: false, side: THREE.DoubleSide }));
  const disc = new THREE.Mesh(own(new THREE.CircleGeometry(8.5, 24).rotateX(-Math.PI / 2)), discMaterial);
  rotor.add(disc);
  heli.add(rotor);
  const beaconMaterial = own(new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff2a1a'), fog: false }));
  const beacon = new THREE.Mesh(navGeometry, beaconMaterial);
  beacon.scale.setScalar(0.5);
  beacon.position.set(0, 4.1, -2);
  heli.add(beacon);
  heli.visible = false;
  group.add(heli);
  const deckHeli = kind === 'ship' ? S.ship.heli : S.heli;
  const pad = new THREE.Vector3(deckHeli.x, deckY + deckHeli.upM, deckHeli.z);
  const far = new THREE.Vector3(H.far[0]!, deckY + H.far[1]!, H.far[2]!);
  const over = pad.clone().add(new THREE.Vector3(0, 25, 0));
  const heliAt = new THREE.Vector3();
  /** Where the helicopter is `p` of the way in (0 far off, 1 on the deck), and which way it faces. */
  function placeHeli(p: number): void {
    if (p < 0.8) {
      const t = p / 0.8;
      const e = t * t * (3 - 2 * t);
      heliAt.lerpVectors(far, over, e);
    } else {
      const t = (p - 0.8) / 0.2;
      heliAt.lerpVectors(over, pad, t * t * (3 - 2 * t));
    }
    heli.position.copy(heliAt);
    heli.rotation.y = Math.atan2(over.x - far.x, over.z - far.z);
    // Nose down a little in forward flight.
    heli.rotation.x = p < 0.75 ? 0.08 : 0;
  }

  // --- Gulls.
  const G = L.gulls;
  const span = G.spanM / 2;
  const gullPos: number[] = [];
  const gullAttr: number[] = [];
  const gullSide: number[] = [];
  for (let i = 0; i < G.count; i++) {
    const g = [
      G.radiusM[0]! + rand() * (G.radiusM[1]! - G.radiusM[0]!),
      G.heightM[0]! + rand() * (G.heightM[1]! - G.heightM[0]!),
      ((rand() < 0.5 ? -1 : 1) * 2 * Math.PI) / (G.lapS[0]! + rand() * (G.lapS[1]! - G.lapS[0]!)),
      rand(),
    ];
    // Two wings: body point front and back, tip out to the side.
    for (const side of [-1, 1]) {
      gullPos.push(0, 0, 0.25, side * span, 0, -0.1, 0, 0, -0.25);
      for (let k = 0; k < 3; k++) {
        gullAttr.push(...g);
        gullSide.push(side);
      }
    }
  }
  const gullGeometry = own(new THREE.BufferGeometry());
  gullGeometry.setAttribute('position', new THREE.Float32BufferAttribute(gullPos, 3));
  gullGeometry.setAttribute('aGull', new THREE.Float32BufferAttribute(gullAttr, 4));
  gullGeometry.setAttribute('aSide', new THREE.Float32BufferAttribute(gullSide, 1));
  const gullUniforms = { uTime: { value: 0 }, uFlap: { value: 1 }, uColour: { value: new THREE.Color(G.colour) } };
  const gulls = new THREE.Mesh(
    gullGeometry,
    own(new THREE.ShaderMaterial({ uniforms: gullUniforms, vertexShader: GULL_VERTEX, fragmentShader: GULL_FRAGMENT, side: THREE.DoubleSide })),
  );
  gulls.frustumCulled = false;
  group.add(gulls);
  const gullColour = new THREE.Color(G.colour);

  let heliIn = 0;
  let first = true;

  return {
    group,
    get boatShowing() {
      return boat.visible;
    },
    get heliIn() {
      return heliIn;
    },
    setScale(px) {
      sprayUniforms.uScale.value = px;
    },
    update(input) {
      const amount = sprayAmount(input.hsM);
      spray.visible = amount > 0;
      sprayUniforms.uAmount.value = amount;
      sprayUniforms.uTime.value = input.time;
      sprayUniforms.uColour.value.copy(sprayColour).multiply(input.lit);
      spray.position.y = input.sea.heightAt(0, 0);

      // The boat rides the waves at its spot, rolling and pitching with them.
      boat.visible = boatOnStation(input.hourOfDay, input.hsM);
      if (boat.visible) {
        const y = input.sea.heightAt(berth.x, berth.z);
        const roll = (input.sea.heightAt(berth.x, berth.z + beam / 2) - input.sea.heightAt(berth.x, berth.z - beam / 2)) / beam;
        const pitch = (input.sea.heightAt(berth.x + len / 2, berth.z) - input.sea.heightAt(berth.x - len / 2, berth.z)) / len;
        boat.position.set(berth.x, y - 1, berth.z);
        boat.rotation.set(-pitch, berth.headingDeg * DEG, roll * B.rollDeg, 'YXZ');
        const on = Math.min(1, input.dark * 1.5);
        navs.forEach((m, i) => m.color.copy(navOn[i]!).multiplyScalar(0.15 + 0.85 * on));
      }

      // The helicopter flies in before a crew change and out after it.
      const want = heliTarget(input.hourOfDay) ? 1 : 0;
      if (first || input.still) heliIn = want;
      else heliIn = want > heliIn ? Math.min(1, heliIn + input.dt / H.flyS) : Math.max(0, heliIn - input.dt / H.flyS);
      heli.visible = heliIn > 0;
      if (heli.visible) {
        placeHeli(heliIn);
        // The rotor turns while it flies, and idles on the deck after landing.
        rotor.rotation.y = input.still ? 0 : input.time * H.rotorRps * 2 * Math.PI * (heliIn < 1 ? 1 : 0.6);
        beacon.visible = Math.floor(input.time * 1.2) % 2 === 0 || input.still;
      }

      // Gulls by day only.
      gulls.visible = input.dark < 0.6;
      gullUniforms.uTime.value = input.time;
      gullUniforms.uFlap.value = input.still ? 0 : 1;
      gullUniforms.uColour.value.copy(gullColour).multiply(input.lit);
      first = false;
    },
    dispose() {
      for (const o of owned) o.dispose();
    },
  };
}
