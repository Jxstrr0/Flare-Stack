// The inside of the doghouse, around the driller's chair (milestone 9): the
// front glass in its frame, the roof window over it (look up and the derrick
// is there), the annunciator lamps along the top of the glass, the radio
// handset on the left post, which lights while someone talks, and the console
// below (src/render/console.ts): the brake lever, the rotary joystick, the
// knobs, the AUTO button and the two monitors (consolescreens.ts).
//
// The landscape cab shows all of it; the portrait window keeps its plain
// frame bars, with the console under them for when the driller looks down.
// Everything here is code-built and cheap. Presentation only: the handles
// mirror the controls, they never send anything to the sim.
//
// Lengths in metres, in the seat's own frame: the driller's eyes at the
// origin, -z straight ahead (toward the well), +y up, +x to the right.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import tuning from '../data/tuning/render.json';
import { consoleGeometry, createConsoleMaterial, finish, KNOBS, knobGeometry, leverGeometry, screenMatrix, stickGeometry, type PlateLabels } from './console';
import { createConsoleScreens, type CabinPanel } from './consolescreens';

const T = tuning.cabin;
const DEG = Math.PI / 180;

export type CabinLamp = 'off' | 'on' | 'warn' | 'danger';

/** What the cab's controls show this frame. */
export interface CabinInput {
  /** Brake handle lift, 0 (set) to 1 (fully off); with the fader in charge, the WOB fader's position. */
  brake: number;
  /** Rotary joystick, 0 (stopped) to 1 (full speed). */
  rotary: number;
  /** The knobs: pumps, mud and choke, 0 to 1. */
  knobs: readonly [number, number, number];
  /** How fast the bit is drilling, ft/hr, which the autodriller feeds the brake by. */
  ropFtHr: number;
  /** What the monitors and the AUTO button show. */
  panel: CabinPanel;
  /** The whole doghouse round the chair (the landscape cab), or only the console under the portrait window. */
  whole: boolean;
  /** The twelve lamps, in the panel's order. */
  lamps: readonly CabinLamp[];
  /** Per lamp: acknowledged by the driller, so it burns steady instead of flashing. */
  steady?: readonly boolean[];
  /** True while a call is on the radio. */
  talking: boolean;
}

export interface Cabin {
  /** Add to the scene; it follows the seat (position and turn, not tilt). */
  group: THREE.Group;
  /** The doghouse round the glass: hidden in the portrait window, which keeps its plain frame. */
  shell: THREE.Group;
  /**
   * Moves the handles and lights the lamps. `light` is how bright the sky
   * is, 0 (night) to 1 (full day), so the steel darkens at night while the
   * lamps and screens keep their glow. `t` is a clock in seconds for the
   * flashing lamps (it stands still with reduced motion) and `now` one that
   * always runs; with `still` (reduced motion) the levers go straight to
   * their places and the autodriller's lever doesn't nudge. `seen` is whether
   * the view reaches down to the console: it's only drawn while it does.
   */
  update(input: CabinInput, light: number, t: number, now: number, still: boolean, seen: boolean): void;
  dispose(): void;
}

/** A box from (x0, y0, z0) to (x1, y1, z1), as geometry ready to merge. */
function box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0));
  g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  return g;
}

const share = (x: number): number => Math.min(1, Math.max(0, x));

/** How many times a second the autodriller feeds off: more often the faster the bit drills. */
export function feedHz(ropFtHr: number): number {
  const D = T.desk;
  return D.nudgeHz[0]! + (D.nudgeHz[1]! - D.nudgeHz[0]!) * share(ropFtHr / D.fullFtHr);
}

/** The brake's small lift through one feed (`phase` 0 to 1): quick up, slower back, nothing at either end. */
export function nudgeAt(phase: number): number {
  return Math.exp(-phase * 5) * Math.min(1, phase * 14) * Math.min(1, (1 - phase) * 6);
}

/**
 * Where the brake lever stands, 0 (set) to 1 (fully off): on the driller's
 * own control, or, with an autodriller, wherever the machine has it: set
 * while it waits, and open enough to follow the bit down while it holds.
 */
export function leverAt(auto: CabinPanel['auto'], control: number, ropFtHr: number, nudge: number): number {
  const D = T.desk;
  if (auto === 'none') return share(control);
  if (auto === 'ready') return 0;
  return D.servoAt + D.servoRate * share(ropFtHr / D.fullFtHr) + D.nudge * nudge;
}

/** The radio handset on its hook, its coiled cord hanging down and back up to the post. */
function handsetGeometry(): THREE.BufferGeometry {
  const black = { colour: T.colours.stick, gloss: 0.55 };
  const coil = new THREE.CatmullRomCurve3(
    Array.from({ length: 97 }, (_, i) => {
      const u = i / 96;
      const a = u * 24 * Math.PI;
      return new THREE.Vector3(0.05 * u + 0.008 * Math.cos(a), -0.09 - 0.22 * Math.sin(u * Math.PI) - 0.05 * u, 0.025 + 0.008 * Math.sin(a));
    }),
  );
  return mergeGeometries([
    finish(new RoundedBoxGeometry(0.045, 0.17, 0.03, 2, 0.012).translate(0, 0, 0.03), black),
    finish(new RoundedBoxGeometry(0.06, 0.05, 0.045, 2, 0.014).translate(0, 0.075, 0.03), black),
    finish(new RoundedBoxGeometry(0.06, 0.05, 0.045, 2, 0.014).translate(0, -0.075, 0.03), black),
    finish(new THREE.BoxGeometry(0.08, 0.1, 0.012).translate(0, 0, 0.004), { colour: '#8a9299', gloss: 0.5, metal: 0.7 }),
    finish(new THREE.TubeGeometry(coil, 120, 0.0028, 3), black),
  ]);
}

export function createCabin(labels: PlateLabels): Cabin {
  const owned: { dispose(): void }[] = [];
  const own = <X extends { dispose(): void }>(x: X): X => {
    owned.push(x);
    return x;
  };
  const group = new THREE.Group();
  group.name = 'cabin';

  const g = T.glass; // the front glass opening
  const z = g.z;
  const wall = T.wallThick;

  // --- The steel: posts, sill, header, mullion, ceiling round the roof window,
  // side walls, the console and the chair's armrests. One mesh.
  const r = T.roofWindow;
  const ceilingY = T.ceilingY;
  const back = T.backZ;
  const paint = own(createConsoleMaterial(labels));
  const wallPaint = { colour: T.colours.steel, gloss: 0.2 };
  const shell = new THREE.Group();
  group.add(shell);
  const steel = mergeGeometries(
    [
      // Front wall round the glass.
      box(-T.halfWidth, T.floorY, z - wall, g.left, ceilingY, z), // left post and wall
      box(g.right, T.floorY, z - wall, T.halfWidth, ceilingY, z), // right post and wall
      box(g.left, T.desk.wallTop, z - wall, g.right, g.bottom, z), // below the sill
      box(g.left, g.top, z - wall, g.right, ceilingY, z), // above the header
      box(g.mullionX - 0.02, g.bottom, z - wall * 0.6, g.mullionX + 0.02, g.top, z), // mullion
      box(g.left, g.bottom - 0.03, z, g.right, g.bottom, z + 0.04), // sill ledge
      // Ceiling, with the roof window's opening.
      box(-T.halfWidth, ceilingY, z - wall, r.left, ceilingY + wall, back),
      box(r.right, ceilingY, z - wall, T.halfWidth, ceilingY + wall, back),
      box(r.left, ceilingY, z - wall, r.right, ceilingY + wall, r.front),
      box(r.left, ceilingY, r.back, r.right, ceilingY + wall, back),
      // Side walls.
      box(-T.halfWidth - wall, T.floorY, z - wall, -T.halfWidth, ceilingY + wall, back),
      box(T.halfWidth, T.floorY, z - wall, T.halfWidth + wall, ceilingY + wall, back),
    ].map((part) => finish(part, wallPaint)),
  );
  shell.add(new THREE.Mesh(own(steel), paint.material));
  // The console, with the wall behind it up to where the portrait window's view ends.
  const desk = mergeGeometries([
    ...consoleGeometry(),
    finish(box(-T.halfWidth, T.floorY, z - wall, T.halfWidth, T.desk.wallTop, z), wallPaint),
  ]);
  const low = new THREE.Group();
  group.add(low);
  low.add(new THREE.Mesh(own(desk), paint.material));

  // --- The monitors: two panes sharing one picture (consolescreens.ts).
  const monitors = own(createConsoleScreens());
  const screenMaterial = own(new THREE.MeshBasicMaterial({ map: monitors.texture, fog: false, toneMapped: false }));
  const pane = (side: number): THREE.BufferGeometry => {
    const p = new THREE.PlaneGeometry(T.desk.screenW, T.desk.screenH);
    const uv = p.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) / 2 + (side < 0 ? 0 : 0.5));
    return p.applyMatrix4(screenMatrix(side));
  };
  low.add(new THREE.Mesh(own(mergeGeometries([pane(-1), pane(1)])), screenMaterial));

  // --- The annunciator: twelve lamps along the top of the glass.
  const lampCount = T.annunciator.count;
  const lampMaterial = own(new THREE.MeshBasicMaterial({ fog: false, toneMapped: false }));
  const lamps = new THREE.InstancedMesh(own(new THREE.BoxGeometry(T.annunciator.size, T.annunciator.size * 0.6, 0.01)), lampMaterial, lampCount);
  const place = new THREE.Matrix4();
  for (let i = 0; i < lampCount; i++) {
    const x = T.annunciator.left + ((T.annunciator.right - T.annunciator.left) * (i + 0.5)) / lampCount;
    place.makeTranslation(x, T.annunciator.y, z + 0.02);
    lamps.setMatrixAt(i, place);
    lamps.setColorAt(i, new THREE.Color(T.colours.lampOff));
  }
  shell.add(lamps);

  // --- The brake lever on the left pod, the rotary joystick and the knobs on the right.
  const lever = new THREE.Mesh(own(leverGeometry()), paint.material);
  lever.position.set(T.desk.brakeX, T.desk.podY, T.brake.z);
  const stick = new THREE.Mesh(own(stickGeometry()), paint.material);
  stick.position.set(T.desk.stickX, T.desk.podY, T.joystick.z);
  const knobs = new THREE.InstancedMesh(own(knobGeometry()), paint.material, KNOBS.length);
  low.add(lever, stick, knobs);

  // --- The AUTO button, and its three small lamps: off, ready, holding.
  const buttonMaterial = own(new THREE.MeshBasicMaterial({ fog: false, toneMapped: false }));
  const buttons = new THREE.InstancedMesh(own(new THREE.BoxGeometry(1, 1, 1)), buttonMaterial, 4);
  buttons.setMatrixAt(0, new THREE.Matrix4().makeScale(0.03, 0.008, 0.03).setPosition(T.desk.autoX, T.desk.podY + 0.004, T.desk.autoZ));
  for (let i = 0; i < 3; i++) buttons.setMatrixAt(i + 1, new THREE.Matrix4().makeScale(0.008, 0.004, 0.005).setPosition(T.desk.autoX - 0.013 + i * 0.013, T.desk.podY + 0.002, T.desk.autoZ - 0.028));
  low.add(buttons);

  // --- The radio handset on the left post, with a light that comes on with a call.
  const handset = new THREE.Mesh(own(handsetGeometry()), paint.material);
  handset.position.set(T.handset.x, T.handset.y, z + 0.005);
  const radioLightMaterial = own(new THREE.MeshBasicMaterial({ color: new THREE.Color(T.colours.lampOff), fog: false, toneMapped: false }));
  const radioLight = new THREE.Mesh(own(new THREE.BoxGeometry(0.03, 0.02, 0.01)), radioLightMaterial);
  radioLight.position.set(T.handset.x, T.handset.y + 0.12, z + 0.01);
  shell.add(handset, radioLight);

  // The cab sits close to the eye: draw it last, over the rig, and keep it
  // out of the snow and fog.
  group.traverse((o) => {
    o.renderOrder = 2;
    o.frustumCulled = false;
  });

  const colours: Record<CabinLamp, THREE.Color> = {
    off: new THREE.Color(T.colours.lampOff),
    on: new THREE.Color(T.colours.lampOn),
    warn: new THREE.Color(T.colours.lampWarn),
    danger: new THREE.Color(T.colours.lampDanger),
  };
  const radioOn = new THREE.Color(T.colours.radio);
  const shown: CabinLamp[] = [];
  const shownSteady: boolean[] = [];
  let shownFlash = false;
  /** The levers and knobs as drawn: they follow their controls with a hand's weight. */
  const at = { brake: 0, rotary: 0, knobs: [0, 0, 0] };
  let placed = false;
  let lastT: number | null = null;
  /** The autodriller's feed, in nudges (each a small lift of the brake). */
  let feed = 0;
  const buttonColours = { off: new THREE.Color(T.colours.lampOff), ready: new THREE.Color(T.colours.lampWarn), holding: new THREE.Color(T.colours.autoOn) };
  const tint = new THREE.Color();

  return {
    group,
    shell,
    update(input, light, t, now, still, seen) {
      const dt = lastT === null ? 0 : Math.min(0.25, Math.max(0, now - lastT));
      lastT = now;
      // The steel by daylight, never quite black: the instrument glow.
      const k = T.nightLight + (1 - T.nightLight) * share(light);
      paint.setLight(k, 0.5 * (1 - share(light)) + 0.12);
      paint.follow(group);
      shell.visible = input.whole;
      low.visible = seen;

      // The brake lever: where the driller's control is, or, with the
      // autodriller holding the weight, moving by itself. It opens further
      // the faster the bit drills off, and lifts a little for each feed.
      const D = T.desk;
      const auto = input.panel.auto;
      feed = (feed + dt * feedHz(input.ropFtHr)) % 1;
      const nudge = still ? 0 : nudgeAt(feed);
      const brake = leverAt(auto, input.brake, input.ropFtHr, nudge);
      const follow = !placed || still ? 1 : 1 - Math.exp(-dt * D.leverPerSecond * (auto === 'none' ? 1 : 0.6));
      placed = true;
      at.brake += (brake - at.brake) * follow;
      at.rotary += (share(input.rotary) - at.rotary) * follow;
      lever.rotation.x = (T.brake.setDeg + (T.brake.offDeg - T.brake.setDeg) * at.brake) * DEG;
      stick.rotation.x = -T.joystick.maxDeg * at.rotary * DEG;
      input.knobs.forEach((want, i) => {
        at.knobs[i]! += (share(want) - at.knobs[i]!) * follow;
        place.makeRotationY((135 - 270 * at.knobs[i]!) * DEG).setPosition(KNOBS[i]!);
        knobs.setMatrixAt(i, place);
      });
      knobs.instanceMatrix.needsUpdate = true;

      // The AUTO button: dark without the kit, amber waiting, green holding (and brighter on each feed).
      const pulse = auto === 'holding' ? 0.75 + 0.25 * nudge : 1;
      buttons.setColorAt(0, auto === 'none' ? buttonColours.off : tint.copy(buttonColours[auto]).multiplyScalar(pulse));
      buttons.setColorAt(1, auto === 'none' ? tint.setScalar(0.5) : buttonColours.off);
      buttons.setColorAt(2, auto === 'ready' ? buttonColours.ready : buttonColours.off);
      buttons.setColorAt(3, auto === 'holding' ? buttonColours.holding : buttonColours.off);
      if (buttons.instanceColor) buttons.instanceColor.needsUpdate = true;
      monitors.update(input.panel, dt, seen);

      // Lamps: amber and red flash, as on the panel (src/style.css).
      const flash = Math.floor(t * 2) % 2 === 0;
      let changed = flash !== shownFlash;
      for (let i = 0; i < lampCount; i++) {
        const level = input.lamps[i] ?? 'off';
        const still = input.steady?.[i] ?? false;
        if (shown[i] !== level || shownSteady[i] !== still) changed = true;
        shown[i] = level;
        shownSteady[i] = still;
      }
      if (changed) {
        shownFlash = flash;
        for (let i = 0; i < lampCount; i++) {
          const level = shown[i] ?? 'off';
          const dark = (level === 'warn' || level === 'danger') && !flash && !shownSteady[i];
          lamps.setColorAt(i, dark ? colours.off : colours[level]);
        }
        if (lamps.instanceColor) lamps.instanceColor.needsUpdate = true;
      }
      radioLightMaterial.color.copy(input.talking ? radioOn : colours.off);
    },
    dispose() {
      for (const o of owned) o.dispose();
      lamps.dispose();
      knobs.dispose();
      buttons.dispose();
    },
  };
}
