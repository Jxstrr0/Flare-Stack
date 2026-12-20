// Well control in the 3D window (Kelbo's pick, 20 Dec 2026): the signs of a
// kick you can see, and the BOP doing its job.
//
//   - Gas cut mud at the table. When the well gives back more than the pumps
//     put in (a flow check that keeps flowing, gas unloading near surface),
//     mud wells up the bell nipple into the master bushing's bore, boiling
//     with gas, and on a strong flow spills out across the bushing. That is
//     what a driller looks for on a flow check: the well should stand still.
//   - The BOP closing. A shut-in closes the top pipe ram (its tail rods slide
//     back into the bonnets, the hydraulic hoses shudder while the fluid
//     moves) and squeezes the annular. The stack is down in the cellar,
//     under the rig floor, so the shaker camera turns to a cellar camera for
//     a little while after a shut-in to show it (src/render/shakercam.ts).
//   - The choke line flaring needs nothing new: gas circulated out through
//     the choke and the gas buster already lights the flare stack
//     (src/render/flareburn.ts and night.ts).
//
// The mud is one mesh drawn by one shader; the cellar parts are a handful of
// game-built cylinders (rig v2 only: the first rig has no stack). The pure
// parts (boreLevel, cellarShowing, stackTop) are tested.
//
// Presentation only: it reads the tour and never changes it. Numbers are in
// src/data/tuning/render.json (wellControl, and rotary for the bushing).

import * as THREE from 'three';
import tuning from '../data/tuning/render.json';
import lease from '../data/tuning/lease.json';

const W = tuning.wellControl;
const T = tuning.rotary;

/**
 * How far the mud has come up, from what comes out of the well (bbl a
 * minute) against what the pumps put in (gpm): 0 not showing, up to 1 at
 * the top of the bushing's bore, up to 2 spread out across the bushing.
 */
export function boreLevel(flowOutBblMin: number, gpm: number): number {
  const over = flowOutBblMin - Math.max(0, gpm) / 42;
  if (over < W.startBblMin) return 0;
  if (over <= W.fullBblMin) return (over - W.startBblMin) / (W.fullBblMin - W.startBblMin);
  return 1 + Math.min(1, (over - W.fullBblMin) / (W.spillBblMin - W.fullBblMin));
}

/** True while the shaker camera should show the cellar: the first cellarSeconds (real) after a shut-in. */
export function cellarShowing(sinceShutInS: number | null): boolean {
  return sinceShutInS !== null && sinceShutInS < W.cellarSeconds;
}

/**
 * The BOP stack as the rig kit builds it (tools/blender/rigkit/land.py
 * bop_stack), heights over the cellar floor: the middle of each ram body,
 * and the stack's top.
 */
export function stackTop(rams: number): { ramY: number[]; top: number } {
  const base = 0.15 + 0.68 + 0.56; // wellhead, then the drilling spool
  const ramY = Array.from({ length: rams }, (_, k) => base + 0.3 + k * 0.6);
  return { ramY, top: base + 0.6 * rams + 0.85 };
}

/** What the well control parts show this frame, from the tour. */
export interface WellControlInput {
  /** What comes out of the well at the surface, bbl a minute (tour.live.flowOutBblMin). */
  flowOutBblMin: number;
  /** What the pumps put in, gpm (tour.live.gpm). */
  gpm: number;
  /** Gas at the shakers, units. */
  gasUnits: number;
  /** The well is shut in (the BOP is closed). */
  shutIn: boolean;
  /** The well is on oil-based mud (darker). */
  oilMud: boolean;
  /** What lights a surface out in the air this frame (the sky, plus the floods at night). */
  lit: THREE.Color;
  /** Real seconds, for the bubbles and the shudder (stands still with reduced motion). */
  time: number;
  /** Real seconds since the last drawn frame. */
  dt: number;
  /** Reduced motion: the rams go straight to where they're going. */
  still: boolean;
}

export interface WellControl {
  /** The mud at the table and the cellar parts: add to the scene. */
  readonly group: THREE.Group;
  /** Shows the cellar parts once rig v2's stack (with `rams` rams) is in the scene; null hides them. */
  setStack(rams: number | null): void;
  /** True while the cellar parts show (rig v2's stack, on land). */
  readonly hasStack: boolean;
  update(input: WellControlInput): void;
  /** Where the cellar camera stands and looks, for the shaker camera. */
  readonly cellarView: { at: THREE.Vector3; look: THREE.Vector3 };
  /** Real seconds since the well was shut in (null while open): when the shaker camera shows the cellar. */
  readonly sinceShutIn: number | null;
  /** For the tests: the mud's level now (boreLevel, eased) and how closed the ram is (0 open, 1 shut). */
  readonly level: number;
  readonly closed: number;
  dispose(): void;
}

const VERTEX = /* glsl */ `
  uniform float uDome;
  varying vec2 vXZ;
  void main() {
    vXZ = position.xz;
    vec3 p = position;
    // A low dome over the bore as the mud pushes up.
    p.y += uDome * max(0.0, 1.0 - length(p.xz) / ${W.boreRadius.toFixed(3)});
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`;

// The mud, seen from above: in the bore it darkens in as it comes up (uLevel
// 0 to 1), then spreads out to the spill radius with a ragged edge (1 to 2).
// Gas breaks out as bubbles that swell and pop, more with more gas.
const FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uLevel;
  uniform float uFoam;
  uniform vec3 uMud;
  uniform vec3 uLit;
  varying vec2 vXZ;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
  }
  void main() {
    float r = length(vXZ);
    float bore = ${W.boreRadius.toFixed(3)};
    float spill = bore + (${W.spillRadius.toFixed(3)} - bore) * clamp(uLevel - 1.0, 0.0, 1.0);
    float a = 0.0;
    if (r < bore) a = clamp(uLevel * 1.4, 0.0, 1.0);
    else {
      float edge = spill * (0.85 + 0.3 * noise(vXZ * 9.0 + uTime * 0.3));
      a = (1.0 - smoothstep(edge - 0.04, edge, r)) * step(1.0, uLevel);
    }
    if (a < 0.01) discard;
    // Wet, moving mud, a sheen where it catches the light.
    float n = noise(vXZ * 22.0 + vec2(uTime * 0.4, -uTime * 0.3));
    vec3 c = uMud * (0.82 + 0.22 * n) + vec3(0.18) * pow(n, 8.0);
    // Bubbles: each cell of a small grid swells a bubble and pops it on its
    // own beat; more cells bubble the more gas there is.
    vec2 q = vXZ * 17.0;
    vec2 cell = floor(q);
    float pick = hash(cell);
    float beat = fract(uTime * (0.6 + 0.9 * hash(cell + 3.7)) + pick);
    float br = 0.15 + 0.3 * beat;
    float d = length(fract(q) - 0.5);
    float ring = (1.0 - smoothstep(br - 0.06, br, d)) * smoothstep(br - 0.16, br - 0.06, d);
    float cap = 1.0 - smoothstep(br - 0.1, br, d);
    float on = step(1.0 - 0.75 * uFoam, pick) * step(beat, 0.92) * step(0.01, uFoam);
    c = mix(c, vec3(0.86, 0.82, 0.74), on * max(ring, cap * 0.45));
    gl_FragColor = vec4(c * uLit, a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/** The well control parts for a rig whose floor stands `floorHeight` m over the pad. */
export function createWellControl(floorHeight: number): WellControl {
  const group = new THREE.Group();
  group.name = 'well-control';
  const owned: { dispose(): void }[] = [];
  const own = <X extends { dispose(): void }>(x: X): X => {
    owned.push(x);
    return x;
  };

  // --- The mud at the table: a flat disc on the master bushing, round the pipe.
  const mudColour = new THREE.Color(lease.shaker.mud);
  const oilColour = new THREE.Color(lease.shaker.oilMud);
  const uniforms = {
    uTime: { value: 0 },
    uLevel: { value: 0 },
    uFoam: { value: 0 },
    uDome: { value: 0 },
    uMud: { value: mudColour.clone() },
    uLit: { value: new THREE.Color(1, 1, 1) },
  };
  const discGeometry = own(new THREE.CircleGeometry(W.spillRadius, 40, 0, Math.PI * 2));
  discGeometry.rotateX(-Math.PI / 2);
  const mud = new THREE.Mesh(
    discGeometry,
    own(new THREE.ShaderMaterial({ uniforms, vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false })),
  );
  mud.name = 'gas-cut-mud';
  // A hair over the bushing's top, so it never fights it for the same depth.
  mud.position.y = T.tableTop + T.bushingHeight + 0.004;
  mud.renderOrder = 1;
  mud.visible = false;
  group.add(mud);

  // --- The cellar: tail rods on the top pipe ram's bonnets, and the hydraulic
  // hoses to them. Built when rig v2's stack shows (setStack).
  const ground = -floorHeight;
  const cellar = new THREE.Group();
  cellar.visible = false;
  group.add(cellar);
  const steel = own(new THREE.MeshLambertMaterial({ color: new THREE.Color(tuning.colours.steel) }));
  const hoseMaterial = own(new THREE.MeshLambertMaterial({ color: new THREE.Color('#1c1d20') }));
  const rodGeometry = own(new THREE.CylinderGeometry(W.rodRadius, W.rodRadius, W.rodM, 10));
  rodGeometry.rotateZ(Math.PI / 2);
  const hoseGeometry = own(new THREE.TorusGeometry(0.22, 0.022, 5, 12, Math.PI));
  const packingGeometry = own(new THREE.TorusGeometry(0.22, 0.05, 6, 20));
  const rods: { mesh: THREE.Mesh; side: number }[] = [];
  const hoses: THREE.Mesh[] = [];
  let ramY = 0;
  let annularY = 0;
  // The bonnet's outer end (land.py: the operator cylinder reaches x 1.27 + 0.125).
  const bonnetEnd = 1.395;
  let annular: THREE.Mesh | null = null;
  const cellarView = { at: new THREE.Vector3(), look: new THREE.Vector3() };

  function setStack(rams: number | null): void {
    cellar.clear();
    rods.length = 0;
    hoses.length = 0;
    cellar.visible = rams !== null;
    if (rams === null) return;
    const stack = stackTop(rams);
    ramY = ground + stack.ramY[rams - 1]!;
    annularY = ground + stack.top - 0.85;
    for (const side of [-1, 1]) {
      const rod = new THREE.Mesh(rodGeometry, steel);
      cellar.add(rod);
      rods.push({ mesh: rod, side });
      // A hose loop from the top of each bonnet back to the stack.
      const hose = new THREE.Mesh(hoseGeometry, hoseMaterial);
      hose.position.set(side * 0.95, ramY + 0.24, 0.18);
      hose.rotation.set(0, side < 0 ? Math.PI : 0, 0);
      cellar.add(hose);
      hoses.push(hose);
    }
    // The annular's packing seen at its top: a dark ring that squeezes in.
    const ring = new THREE.Mesh(packingGeometry, hoseMaterial);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = annularY + 0.86;
    cellar.add(ring);
    annular = ring;
    // The cellar camera: in the substructure, a little above the stack,
    // never up into the rig floor's beams.
    const [ax, ay, az] = W.cellarAt as [number, number, number];
    const [lx, ly, lz] = W.cellarLook as [number, number, number];
    cellarView.at.set(ax, Math.min(ground + stack.top * 0.5 + ay, -W.cellarCeiling), az);
    cellarView.look.set(lx, ground + ly * (stack.top / 4), lz);
  }

  let level = 0;
  let closed = 0;
  let annularClosed = 0;
  let first = true;
  let sinceShutIn: number | null = null;

  return {
    group,
    setStack,
    get hasStack() {
      return cellar.visible;
    },
    cellarView,
    get sinceShutIn() {
      return sinceShutIn;
    },
    get level() {
      return level;
    },
    get closed() {
      return closed;
    },
    update(input) {
      // The mud comes up and drains back over a second or so.
      const want = input.shutIn ? 0 : boreLevel(input.flowOutBblMin, input.gpm);
      const k = first || input.still ? 1 : Math.min(1, input.dt * W.easePerSecond);
      level += (want - level) * k;
      mud.visible = level > 0.02;
      if (mud.visible) {
        uniforms.uTime.value = input.time;
        uniforms.uLevel.value = level;
        uniforms.uFoam.value = Math.min(1, Math.max(0, input.gasUnits) / W.foamUnits);
        // The dome heaves with the gas breaking out.
        uniforms.uDome.value = Math.min(1, level) * 0.025 * (1 + uniforms.uFoam.value * Math.sin(input.time * 7));
        uniforms.uMud.value.copy(input.oilMud ? oilColour : mudColour);
        uniforms.uLit.value.copy(input.lit);
      }

      // The BOP: closes when the well is shut in, opens when it is opened up.
      // A tour loaded shut in starts with it already closed.
      if (input.shutIn) sinceShutIn = first ? W.cellarSeconds : (sinceShutIn ?? 0) + input.dt;
      else sinceShutIn = null;
      const target = input.shutIn ? 1 : 0;
      const move = (now: number, seconds: number): number =>
        first || input.still ? target : target > now ? Math.min(1, now + input.dt / seconds) : Math.max(0, now - input.dt / seconds);
      const wasClosed = closed;
      closed = move(closed, W.ramSeconds);
      annularClosed = move(annularClosed, W.annularSeconds);
      first = false;
      if (!cellar.visible) return;
      for (const r of rods) {
        // Open, the rod stands out of the bonnet; closing, it slides back in.
        const out = bonnetEnd + W.rodM / 2 - W.travelM * closed;
        r.mesh.position.set(r.side * out, ramY, 0);
      }
      // The hoses shudder while the fluid moves (the ram moving either way).
      const moving = closed !== wasClosed || (annularClosed > 0 && annularClosed < 1);
      const shake = moving && !input.still ? W.shakeM * Math.sin(input.time * 40) : 0;
      for (const h of hoses) h.position.z = 0.18 + shake;
      if (annular) annular.scale.setScalar(1 - 0.45 * annularClosed);
    },
    dispose() {
      for (const o of owned) o.dispose();
    },
  };
}
