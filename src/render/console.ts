// The driller's console inside the 3D doghouse (src/render/cabin.ts): the
// desk with its two monitors, the chair, and the two armrest pods with the
// brake lever, the rotary joystick, the knobs, the lit buttons and the emergency
// stop. Look down (drag the window) to see it.
//
// Everything here is built in code and shares one material: a small atlas of
// worn paint, vinyl, rubber and the pods' face plates, and a "matcap" (a
// picture of a lit ball) that gives paint, rubber and bare metal their shine
// without any real lights. Finish per part: gloss (how much of the window
// shows in it) and metal (bare steel).
//
// Lengths in metres in the cab's frame: the eyes at 0, -z ahead, +y up.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import tuning from '../data/tuning/render.json';

const T = tuning.cabin;
const D = T.desk;
const DEG = Math.PI / 180;

/** A place in the atlas: x, y, width, height as shares of it, y up. */
type Region = readonly [number, number, number, number];
const PAINT: Region = [0.004, 0.008, 0.49, 0.98];
const VINYL: Region = [0.504, 0.508, 0.242, 0.484];
const RUBBER: Region = [0.754, 0.508, 0.242, 0.484];
const LEFT_PLATE: Region = [0.502, 0.004, 0.246, 0.492];
const RIGHT_PLATE: Region = [0.752, 0.004, 0.246, 0.492];

export interface Finish {
  colour: string;
  gloss?: number;
  metal?: number;
  region?: Region;
}

/** Gives a shape its paint: a colour in every corner, its finish, and its patch of the atlas. */
export function finish(g: THREE.BufferGeometry, f: Finish): THREE.BufferGeometry {
  const out = g.index ? g.toNonIndexed() : g;
  const n = out.getAttribute('position').count;
  const c = new THREE.Color(f.colour);
  const colour = new Float32Array(n * 3);
  const shine = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    colour.set([c.r, c.g, c.b], i * 3);
    shine.set([f.gloss ?? 0.3, f.metal ?? 0], i * 2);
  }
  out.setAttribute('color', new THREE.BufferAttribute(colour, 3));
  out.setAttribute('aFinish', new THREE.BufferAttribute(shine, 2));
  const [x, y, w, h] = f.region ?? PAINT;
  const uv = out.getAttribute('uv');
  for (let i = 0; i < n; i++) uv.setXY(i, x + Math.min(1, Math.max(0, uv.getX(i))) * w, y + Math.min(1, Math.max(0, uv.getY(i))) * h);
  return out;
}

/** A box with softened edges, `w` x `h` x `d` about its middle. */
const soft = (w: number, h: number, d: number, r = 0.008): THREE.BufferGeometry => new RoundedBoxGeometry(w, h, d, 1, Math.min(r, w / 2.1, h / 2.1, d / 2.1));
const rod = (r: number, h: number, sides = 10): THREE.BufferGeometry => new THREE.CylinderGeometry(r, r, h, sides).translate(0, h / 2, 0);
/** A turned shape from [radius, height] pairs, bottom to top. */
const turned = (points: readonly (readonly [number, number])[], sides = 14): THREE.BufferGeometry =>
  new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), sides);
/** A folded rubber boot `h` tall round a lever's foot. */
const boot = (r0: number, r1: number, h: number): THREE.BufferGeometry => {
  const folds = 4;
  const pts: [number, number][] = [];
  for (let i = 0; i <= folds * 2; i++) pts.push([r0 + (r1 - r0) * (i / (folds * 2)) + (i % 2 ? 0.006 : 0), (h * i) / (folds * 2)]);
  return turned(pts, 14);
};

/** The words engraved on the pods' plates (from the string table). */
export interface PlateLabels {
  brake: string;
  set: string;
  off: string;
  auto: string;
  rotary: string;
  pumps: string;
  mud: string;
  choke: string;
  stop: string;
}

/** The atlas: worn paint, vinyl, ribbed rubber and the two face plates, painted once. */
function paintAtlas(labels: PlateLabels): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
  const g = c.getContext('2d');
  let s = 7;
  const rand = (): number => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  if (g) {
    /** Scuffs, scratches and hand grease over a rectangle. */
    const wear = (x: number, y: number, w: number, h: number, scratches: number, dark: number): void => {
      g.save();
      g.beginPath();
      g.rect(x, y, w, h);
      g.clip();
      for (let i = 0; i < 40; i++) {
        const px = x + rand() * w;
        const py = y + rand() * h;
        const r = 10 + rand() * 60;
        const grad = g.createRadialGradient(px, py, 0, px, py, r);
        const a = dark * (0.3 + rand() * 0.7);
        grad.addColorStop(0, rand() < 0.65 ? `rgba(30,24,16,${a})` : `rgba(255,250,240,${a * 0.6})`);
        grad.addColorStop(1, 'rgba(30,24,16,0)');
        g.fillStyle = grad;
        g.fillRect(px - r, py - r, r * 2, r * 2);
      }
      for (let i = 0; i < scratches; i++) {
        g.strokeStyle = rand() < 0.6 ? `rgba(255,255,250,${0.08 + rand() * 0.3})` : `rgba(10,8,6,${0.1 + rand() * 0.3})`;
        g.lineWidth = 0.5 + rand() * 1.2;
        const px = x + rand() * w;
        const py = y + rand() * h;
        const a = rand() * Math.PI;
        const l = 6 + rand() * 46;
        g.beginPath();
        g.moveTo(px, py);
        g.lineTo(px + Math.cos(a) * l, py + Math.sin(a) * l);
        g.stroke();
      }
      g.restore();
    };
    // Paint: near white, so each part's own colour shows.
    g.fillStyle = '#dcdcda';
    g.fillRect(0, 0, 512, 512);
    wear(0, 0, 512, 512, 150, 0.16);
    // Vinyl: a fine grain and a stitched seam.
    g.fillStyle = '#d2d0cc';
    g.fillRect(512, 0, 256, 256);
    for (let i = 0; i < 2600; i++) {
      g.fillStyle = rand() < 0.5 ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.12)';
      g.fillRect(512 + rand() * 256, rand() * 256, 2, 2);
    }
    g.strokeStyle = 'rgba(245,235,210,0.55)';
    g.setLineDash([7, 5]);
    g.lineWidth = 2;
    g.strokeRect(526, 14, 228, 228);
    g.setLineDash([]);
    wear(512, 0, 256, 256, 14, 0.14);
    // Ribbed rubber.
    for (let i = 0; i < 16; i++) {
      g.fillStyle = i % 2 ? '#a8a8a4' : '#e4e4e0';
      g.fillRect(768, i * 16, 256, 16);
    }
    wear(768, 0, 256, 256, 10, 0.2);

    /** A pod's face plate, drawn in millimetres from its far left corner: brushed dark steel, screws, engraved labels. */
    const wide = D.podW * 1000;
    const deep = D.podD * 1000;
    const plate = (x: number, y: number, draw: (word: (text: string, px: number, py: number, size?: number) => void) => void): void => {
      g.save();
      g.translate(x, y);
      g.scale(256 / wide, 256 / deep);
      g.fillStyle = '#3a4047';
      g.fillRect(0, 0, wide, deep);
      for (let i = 0; i < deep / 2; i++) {
        g.fillStyle = `rgba(255,255,255,${rand() * 0.05})`;
        g.fillRect(0, i * 2, wide, 1);
      }
      g.strokeStyle = 'rgba(210,220,228,0.55)';
      g.lineWidth = 2;
      g.strokeRect(5, 5, wide - 10, deep - 10);
      for (const [sx, sy] of [[13, 13], [wide - 13, 13], [13, deep - 13], [wide - 13, deep - 13]] as const) {
        g.fillStyle = '#9aa2a8';
        g.beginPath();
        g.arc(sx, sy, 4, 0, 7);
        g.fill();
        g.strokeStyle = '#22262a';
        g.lineWidth = 1.4;
        g.beginPath();
        g.moveTo(sx - 3, sy - 2);
        g.lineTo(sx + 3, sy + 2);
        g.stroke();
      }
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      draw((text, px, py, size = 11) => {
        g.fillStyle = '#e9ecec';
        g.font = `600 ${size}px 'IBM Plex Sans Condensed', sans-serif`;
        g.fillText(text.toUpperCase(), px, py, 74);
      });
      g.restore();
      wear(x, y, 256, 256, 40, 0.14);
    };
    const mm = (side: number, x: number, z: number): [number, number] => [(x - side * D.podX) * 1000 + wide / 2, (z - D.podZ) * 1000 + deep / 2];
    plate(512, 256, (word) => {
      // The brake lever's slot, its scale and the two ends.
      const [bx, bz] = mm(-1, D.brakeX, T.brake.z);
      g.fillStyle = '#101316';
      g.fillRect(bx - 11, bz - 82, 22, 164);
      g.fillStyle = '#e9ecec';
      for (let i = 0; i <= 8; i++) g.fillRect(bx + 15, bz - 76 + i * 19, i % 4 ? 7 : 13, 2);
      word(labels.brake, bx, 26, 15);
      word(labels.off, bx + 42, bz - 75);
      word(labels.set, bx + 42, bz + 77);
      const [ax, az] = mm(-1, D.autoX, D.autoZ);
      word(labels.auto, ax, az + 30, 13);
    });
    plate(768, 256, (word) => {
      g.strokeStyle = '#e9ecec';
      const [sx, sz] = mm(1, D.stickX, T.joystick.z);
      word(labels.rotary, sx, sz + 55, 13);
      // Dials round the knobs.
      const names = [labels.pumps, labels.mud, labels.choke];
      D.knobZ.forEach((z, k) => {
        const [kx, kz] = mm(1, D.knobX, z);
        g.lineWidth = 1.4;
        for (let i = 0; i <= 10; i++) {
          const a = (0.75 + (1.5 * i) / 10) * Math.PI;
          g.beginPath();
          g.moveTo(kx + Math.cos(a) * 18, kz + Math.sin(a) * 18);
          g.lineTo(kx + Math.cos(a) * (i % 5 ? 22 : 25), kz + Math.sin(a) * (i % 5 ? 22 : 25));
          g.stroke();
        }
        word(names[k]!, kx, kz + 27, 10);
      });
      // Hazard ring round the emergency stop.
      const [ex, ez] = mm(1, D.stopX, D.stopZ);
      g.fillStyle = '#e8c02a';
      g.beginPath();
      g.arc(ex, ez, 33, 0, 7);
      g.fill();
      word(labels.stop, ex, ez + 42, 10);
    });
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * The lit ball. Red is plain daylight from the front glass and the roof
 * window; green is the glass mirrored in a glossy surface, mullion and all;
 * blue is bare metal's bands of sky and dark.
 */
function matcap(): THREE.DataTexture {
  const size = 128;
  const data = new Uint8Array(size * size * 4);
  const step = (a: number, b: number, x: number): number => {
    const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const x = ((i + 0.5) / size) * 2 - 1;
      const y = ((j + 0.5) / size) * 2 - 1;
      const z = Math.sqrt(Math.max(0, 1 - x * x - y * y));
      const day = 0.3 + 0.7 * Math.pow(Math.max(0, y * 0.8 + z * 0.45 + 0.15 * x) / 1.0, 0.9);
      const pane = step(0.28, 0.42, y) * (1 - step(0.72, 0.84, y)) * step(-0.62, -0.5, x) * (1 - step(0.5, 0.62, x));
      const bar = step(0.0, 0.03, Math.abs(x + 0.16) - 0.02);
      const window = pane * (0.35 + 0.65 * bar);
      const metal = 0.12 + 0.75 * step(0.05, 0.5, y) + 0.3 * step(-0.75, -0.9, y) + 0.25 * window - 0.25 * step(0.75, 1, Math.abs(x));
      const k = (j * size + i) * 4;
      data[k] = Math.min(255, day * 230);
      data[k + 1] = window * 255;
      data[k + 2] = Math.min(255, Math.max(0, metal) * 230);
      data[k + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, size, size);
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

export interface ConsoleMaterial {
  material: THREE.MeshMatcapMaterial;
  /** Daylight in the cab (0 to 1), and the monitors' glow on what's near them. */
  setLight(day: number, glow: number): void;
  /** The cab's place this frame, for the light that falls off with distance inside it. */
  follow(cab: THREE.Object3D): void;
  dispose(): void;
}

export function createConsoleMaterial(labels: PlateLabels): ConsoleMaterial {
  const map = paintAtlas(labels);
  const cap = matcap();
  const uniforms = {
    uDay: { value: 1 },
    uGlow: { value: 0 },
    uCab: { value: new THREE.Matrix4() },
    uScreen: { value: new THREE.Vector3(0, D.screenY, D.screenZ + 0.05) },
  };
  const material = new THREE.MeshMatcapMaterial({ map, matcap: cap, vertexColors: true, fog: false });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 aFinish;\nuniform mat4 uCab;\nvarying vec2 vFinish;\nvarying vec3 vCab;')
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        vFinish = aFinish;
        vec4 inCab = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          inCab = instanceMatrix * inCab;
        #endif
        vCab = (uCab * modelMatrix * inCab).xyz;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uDay;\nuniform float uGlow;\nuniform vec3 uScreen;\nvarying vec2 vFinish;\nvarying vec3 vCab;')
      .replace(
        'vec3 outgoingLight = diffuseColor.rgb * matcapColor.rgb;',
        `// Darker toward the floor, where the window's light doesn't reach.
        float reach = mix(0.6, 1.0, smoothstep(-1.2, -0.4, vCab.y)) * uDay;
        vec3 paint = diffuseColor.rgb * mix(matcapColor.r, matcapColor.b * 1.5, vFinish.y);
        float shine = matcapColor.g * vFinish.x * 0.55;
        vec3 outgoingLight = (paint + shine * vec3(0.82, 0.92, 1.0)) * reach;
        // The monitors light what's near them, which shows after dark.
        float near = 1.0 / (1.0 + 14.0 * dot(vCab - uScreen, vCab - uScreen));
        outgoingLight += (diffuseColor.rgb * 0.8 + 0.06 * vFinish.x) * vec3(0.45, 0.72, 1.0) * near * uGlow;`,
      );
  };
  return {
    material,
    setLight(day, glow) {
      uniforms.uDay.value = day;
      uniforms.uGlow.value = glow;
    },
    follow(cab) {
      cab.updateMatrixWorld();
      uniforms.uCab.value.copy(cab.matrixWorld).invert();
    },
    dispose() {
      map.dispose();
      cap.dispose();
      material.dispose();
    },
  };
}

/** The parts that never move: the desk, the monitors' housings, the chair, the pods and what lies about. */
export function consoleGeometry(): THREE.BufferGeometry[] {
  const parts: THREE.BufferGeometry[] = [];
  const add = (g: THREE.BufferGeometry, f: Finish): void => void parts.push(finish(g, f));
  const black: Finish = { colour: '#23272b', gloss: 0.35 };
  const grey: Finish = { colour: '#5d666e', gloss: 0.3 };
  const cushion: Finish = { colour: '#5a4a3c', gloss: 0.22, region: VINYL };
  const rubber: Finish = { colour: '#34373a', gloss: 0.2, region: RUBBER };

  // The desk under the glass, its padded lip and the kick panel below.
  add(soft(1.9, 0.03, 0.23, 0.01).translate(0, D.top, -0.735), grey);
  add(soft(1.9, 0.04, 0.03, 0.014).translate(0, D.top - 0.004, -0.622), { colour: '#1d1f22', gloss: 0.25, region: VINYL });
  add(new THREE.BoxGeometry(1.86, 0.66, 0.02).translate(0, D.top - 0.345, -0.65), { colour: '#7c8790', gloss: 0.15 });
  // The two monitors: housing, bezel, a stubby arm.
  for (const side of [-1, 1]) {
    const place = screenMatrix(side);
    add(soft(D.screenW + 0.035, D.screenH + 0.035, 0.03, 0.008).translate(0, 0, -0.018).applyMatrix4(place), black);
    add(soft(0.07, 0.12, 0.05).translate(side * D.screenX, D.top + 0.05, D.screenZ - 0.05), black);
  }
  // The floor mat, the chair and its armrest posts.
  add(new THREE.PlaneGeometry(1.9, 1.3).rotateX(-Math.PI / 2).translate(0, T.floorY + 0.004, -0.1), rubber);
  add(soft(0.42, 0.1, 0.46, 0.035).translate(0, -0.72, 0.03), cushion);
  add(soft(0.07, 0.07, 0.42, 0.03).translate(-0.2, -0.68, 0.03), cushion);
  add(soft(0.07, 0.07, 0.42, 0.03).translate(0.2, -0.68, 0.03), cushion);
  add(rod(0.05, 0.4, 12).translate(0, T.floorY, 0.05), { colour: '#8a9299', gloss: 0.6, metal: 0.8 });

  for (const side of [-1, 1]) {
    const x = side * D.podX;
    // The pod: a housing, its face plate, an elbow pad behind and the arm down to the chair.
    add(soft(D.podW, 0.09, D.podD, 0.02).translate(x, D.podY - 0.047, D.podZ), { colour: '#4b5761', gloss: 0.45 });
    add(new THREE.PlaneGeometry(D.podW - 0.016, D.podD - 0.02).rotateX(-Math.PI / 2).translate(x, D.podY + 0.0005, D.podZ), { colour: '#ffffff', gloss: 0.35, metal: 0.15, region: side < 0 ? LEFT_PLATE : RIGHT_PLATE });
    add(soft(0.1, 0.045, 0.26, 0.02).translate(x, D.podY - 0.018, D.podZ + D.podD / 2 + 0.14), cushion);
    add(soft(0.05, 0.24, 0.09, 0.01).translate(x, D.podY - 0.2, D.podZ + 0.1), grey);
  }
  // Left: the lever's boot. Right: the joystick's boot, and the emergency stop.
  add(boot(0.03, 0.012, 0.045).translate(D.brakeX, D.podY, T.brake.z), rubber);
  add(boot(0.034, 0.013, 0.04).translate(D.stickX, D.podY, T.joystick.z), rubber);
  add(turned([[0.017, 0], [0.017, 0.012], [0.012, 0.014], [0.012, 0.022], [0.026, 0.023], [0.027, 0.03], [0.02, 0.037], [0, 0.039]], 16).translate(D.stopX, D.podY, D.stopZ), { colour: '#c9261c', gloss: 0.8 });
  // A row of toggle switches on the left pod, and the guard rail round them.
  for (let i = 0; i < 3; i++) {
    const at = [D.toggleX + i * 0.024, D.podY, D.toggleZ] as const;
    add(rod(0.006, 0.004, 6).translate(...at), { colour: '#b8bec2', gloss: 0.6, metal: 0.9 });
    add(new THREE.CylinderGeometry(0.0032, 0.002, 0.018, 6).translate(0, 0.012, 0).rotateX(i === 1 ? 0.5 : -0.5).translate(...at), { colour: '#d4d8da', gloss: 0.8, metal: 0.9 });
  }
  // On the desk: the driller's coffee and the tally book.
  add(turned([[0, 0], [0.032, 0], [0.036, 0.006], [0.038, 0.075], [0.035, 0.078], [0.033, 0.07], [0.0, 0.066]], 16).translate(-0.5, D.top + 0.015, -0.68), { colour: '#a53a24', gloss: 0.7 });
  add(new THREE.TorusGeometry(0.02, 0.005, 5, 10, Math.PI).rotateZ(-Math.PI / 2).translate(-0.463, D.top + 0.055, -0.68), { colour: '#a53a24', gloss: 0.7 });
  add(soft(0.13, 0.012, 0.17, 0.004).rotateY(0.22).translate(0.52, D.top + 0.021, -0.69), { colour: '#d8b23a', gloss: 0.2 });
  add(new THREE.BoxGeometry(0.12, 0.004, 0.16).rotateY(0.22).translate(0.52, D.top + 0.028, -0.69), { colour: '#e8e4d6', gloss: 0.05 });
  return parts;
}

/** Where a monitor's glass sits: side -1 left, 1 right, turned to face the driller. */
export function screenMatrix(side: number): THREE.Matrix4 {
  const turn = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(-D.screenTiltDeg * DEG, -side * D.screenTurnDeg * DEG, 0, 'YXZ'));
  return turn.setPosition(side * D.screenX, D.screenY, D.screenZ);
}

/** The brake lever, its foot at 0: a steel shaft, a guard collar and a worn yellow grip. */
export function leverGeometry(): THREE.BufferGeometry {
  const L = T.brake.length;
  return mergeGeometries([
    finish(rod(0.0075, L - 0.06, 10), { colour: '#c8ced2', gloss: 0.8, metal: 1 }),
    finish(turned([[0.0075, 0], [0.017, 0.004], [0.017, 0.012], [0.0075, 0.016]], 14).translate(0, L - 0.078, 0), { colour: '#2a2d30', gloss: 0.5 }),
    finish(turned([[0, 0], [0.013, 0], [0.017, 0.008], [0.0155, 0.022], [0.018, 0.034], [0.0155, 0.046], [0.018, 0.058], [0.0165, 0.072], [0.012, 0.08], [0, 0.083]], 16).translate(0, L - 0.062, 0), { colour: T.colours.brake, gloss: 0.6 }),
    // Paint worn through to the metal where the palm sits.
    finish(turned([[0.0121, 0.0802], [0.006, 0.0826], [0, 0.0834]], 16).translate(0, L - 0.062, 0), { colour: '#b9b4a4', gloss: 0.7, metal: 0.7 }),
  ]);
}

/** The rotary joystick, its foot at 0: a shaped grip with a trigger, a thumb button and a hat switch. */
export function stickGeometry(): THREE.BufferGeometry {
  const H = T.joystick.length;
  const grip = turned([[0, 0], [0.012, 0], [0.019, 0.01], [0.0185, 0.03], [0.021, 0.05], [0.0185, 0.07], [0.022, 0.088], [0.019, 0.102], [0, 0.106]], 14).scale(0.9, 1, 1.15).translate(0, H - 0.09, 0);
  return mergeGeometries([
    finish(rod(0.008, H - 0.08, 8), { colour: '#c8ced2', gloss: 0.8, metal: 1 }),
    finish(grip, { colour: T.colours.stick, gloss: 0.55 }),
    finish(soft(0.012, 0.03, 0.012, 0.004).translate(0, H - 0.03, -0.024), { colour: '#54595e', gloss: 0.6 }),
    finish(rod(0.0055, 0.005, 10).translate(-0.007, H + 0.013, 0.004), { colour: '#c9261c', gloss: 0.8 }),
    finish(rod(0.0045, 0.008, 8).translate(0.008, H + 0.012, -0.002), { colour: '#9aa2a8', gloss: 0.5 }),
  ]);
}

/** One control knob, its foot at 0, its pointer toward -z. */
export function knobGeometry(): THREE.BufferGeometry {
  return mergeGeometries([
    finish(turned([[0.0145, 0], [0.0145, 0.004], [0.0125, 0.006], [0.0118, 0.017], [0.01, 0.0195], [0, 0.0195]], 14), { colour: '#26292c', gloss: 0.6 }),
    finish(new THREE.BoxGeometry(0.0025, 0.0025, 0.012).translate(0, 0.0195, -0.006), { colour: '#f2f2ee', gloss: 0.2 }),
  ]);
}

/** The knobs' places on the right pod: pumps, mud, choke. */
export const KNOBS = D.knobZ.map((z) => new THREE.Vector3(D.knobX, D.podY, z));
