// The land round the lease (Kelbo's pick, 21 Dec 2026): each region gets its
// own country past the pad, where there was one flat plain for all of them.
// Esker Plains has a coulee, an esker, farms behind their shelterbelts and
// pumpjacks; Coldspring has wooded foothills with the mountains behind;
// Fireweed is bush to the edge of the lease; Ossara is dunes; Frostbank is
// sea ice, with pressure ridges and open leads.
//
// All of it is built in code from numbers in src/data/tuning/landscape.json,
// so it adds nothing to the download:
//   - the terrain, one mesh of rings round the well, finer near the lease.
//     It takes the prairie's own colour (season, snow, hour) and shades
//     woods, rock and snowcaps from it;
//   - the trees, one instanced draw call of flat pictures that turn to face
//     the camera (two triangles each: a thousand cost less than one hand);
//   - what people have built (landprops.ts), one draw call for the lot, with
//     its lights on at night, and the pumpjacks' beams nodding.
//
// The same region always looks the same. Presentation only. The first half
// is plain maths, so the tests can run it.

import * as THREE from 'three';
import tuning from '../data/tuning/landscape.json';
import { BEAM_UP_M, elevator, farm, farRig, join, pumpBeam, pumpjack } from './landprops';
import { glowMaterial } from './lease';

const L = tuning;
const C = L.colours;

type Spot = number[];

/** A long feature: a ridge, a valley (highM under 0) or a lead in the ice. From and to the same: a round hill. */
export interface Line {
  from: Spot;
  to: Spot;
  highM: number;
  wideM: number;
  meanderM?: number;
  /** How wooded and how rocky (or, in ice, how open) it is along the middle, 0 to 1. */
  woods?: number;
  rock?: number;
}

export interface Country {
  clearFarM: number;
  /** How far under the lease the plain past the edge lies: deeper than any valley. */
  dropM: number;
  hills: { highM: number; wideM: number; fullM: number };
  dunes?: { highM: number; wideM: number; downwind: Spot };
  /** Broken ridges where sea ice has been pushed together. */
  iceRidges?: { highM: number; wideM: number };
  lines?: Line[];
  mountains?: { toward: Spot; fromM: number; highM: number; ridgeM: number; ridgeWideM: number; snowM: number };
  trees?: { ring: Spot; tallM: Spot; cover: number; leafy?: number; share?: number };
  /** How streaked wind has left the snow, 0 to 1. */
  windPacked?: number;
  /** Shelterbelts: trees planted in a row. */
  rows?: { from: Spot; to: Spot; gapM: number }[];
  /** Factors on the ground's colour that stand in for the usual rock. */
  rock?: number[];
  wells?: { at: Spot; tallM: number; flare?: boolean }[];
  farms?: { at: Spot; turnDeg: number }[];
  elevators?: { at: Spot; turnDeg: number }[];
  pumpjacks?: { at: Spot; turnDeg: number }[];
}

/** A region's country (regions.json id), or null where the plain is all there is yet. */
export function countryOf(region: string | null): Country | null {
  return (L.regions as Record<string, Country>)[region ?? ''] ?? null;
}

const smooth = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** 0 to 1 for a whole-number spot, always the same. */
function speck(i: number, j: number): number {
  let h = Math.imul(i, 0x27d4eb2d) ^ Math.imul(j, 0x165667b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
}

/** Smooth noise, 0 to 1, with bumps one unit across. */
export function noise(x: number, z: number): number {
  const i = Math.floor(x);
  const j = Math.floor(z);
  const u = smooth(0, 1, x - i);
  const v = smooth(0, 1, z - j);
  const a = speck(i, j) + (speck(i + 1, j) - speck(i, j)) * u;
  const b = speck(i, j + 1) + (speck(i + 1, j + 1) - speck(i, j + 1)) * u;
  return a + (b - a) * v;
}

/** Layers of noise, each half the size and strength of the last, 0 to 1. `sharp` folds it into crests. */
function layers(x: number, z: number, n: number, sharp = false): number {
  let sum = 0;
  let amp = 0.5;
  let all = 0;
  for (let k = 0; k < n; k++) {
    const v = noise(x + k * 17.3, z - k * 9.1);
    sum += amp * (sharp ? 1 - Math.abs(2 * v - 1) : v);
    all += amp;
    amp *= 0.5;
    x *= 2.03;
    z *= 2.03;
  }
  return sum / all;
}

/** 0 to 1 for how near (x, z) is to a line's middle, wandering either side of straight. */
function onLine(l: Line, x: number, z: number): number {
  const [ax, az, bx, bz] = [l.from[0]!, l.from[1]!, l.to[0]!, l.to[1]!];
  const long = Math.hypot(bx - ax, bz - az);
  const [ux, uz] = long > 0 ? [(bx - ax) / long, (bz - az) / long] : [0, 0];
  const t = (x - ax) * ux + (z - az) * uz;
  const near = Math.min(long, Math.max(0, t));
  const side = long > 0 && l.meanderM ? (noise(t / 70 + ax, 3) + 0.4 * noise(t / 26 + ax, 8) - 0.7) * 2 * l.meanderM : 0;
  const d = Math.hypot(x - ax - ux * near + uz * side, z - az - uz * near - ux * side);
  return 1 - smooth(0, l.wideM / 2, d);
}

/** How high the land stands over the lease's own level at (x, z), m. Flat to flatM. */
export function heightAt(c: Country, x: number, z: number): number {
  const r = Math.hypot(x, z);
  if (r <= L.flatM) return 0;
  const H = c.hills;
  let h = H.highM * smooth(L.flatM, H.fullM, r) * layers(x / H.wideM + 5, z / H.wideM + 5, 3);
  if (c.dunes) {
    // Long backs on the windward side and steep faces downwind, broken into
    // crescents and bigger the farther out.
    const D = c.dunes;
    const [wx, wz] = D.downwind as [number, number];
    const wander = (layers(x / 150 + 9, z / 150 - 4, 2) - 0.5) * 2.4;
    const p = (x * wx + z * wz) / D.wideM + wander;
    const f = p - Math.floor(p);
    const shape = f < 0.72 ? (f / 0.72) ** 1.5 : ((1 - f) / 0.28) ** 1.2;
    h += D.highM * smooth(L.flatM, H.fullM, r) * shape * (0.35 + 0.95 * noise((x * wz - z * wx) / 95 + 2, Math.floor(p + 0.14) * 3.7));
  }
  if (c.iceRidges) {
    const crest = layers(x / c.iceRidges.wideM + 1, z / c.iceRidges.wideM + 6, 2, true);
    h += c.iceRidges.highM * smooth(L.flatM, L.flatM + 50, r) * smooth(0.84, 0.96, crest) * (0.2 + 1.2 * noise(x / 7, z / 7));
  }
  for (const l of c.lines ?? []) h += l.highM * smooth(L.flatM, L.flatM + 25, r) * onLine(l, x, z);
  const M = c.mountains;
  if (M) {
    const [ux, uz] = M.toward as [number, number];
    // Toward the mountains, and across the way they run.
    const out = x * ux + z * uz;
    const across = x * uz - z * ux;
    const facing = smooth(0.05, 0.6, out / r);
    // Foothills: long ridges that run alongside the front.
    h += M.ridgeM * facing * smooth(L.flatM + 10, M.fromM, out) * layers(out / M.ridgeWideM, across / (M.ridgeWideM * 3), 2, true);
    const peaks = layers(x / 120 + 3, z / 120 - 7, 5, true);
    h += M.highM * facing * smooth(M.fromM, L.edgeM * 0.93, r) * (0.25 + 0.95 * peaks * peaks);
  }
  return h;
}

/** How wooded it is at (x, z), 0 to 1: in stands, thinning up toward the rock. */
export function woodsAt(c: Country, x: number, z: number): number {
  if (!c.trees) return 0;
  const along = (c.lines ?? []).reduce((most, l) => Math.max(most, l.woods ? l.woods * onLine(l, x, z) : 0), 0);
  const r = Math.hypot(x, z);
  const [near, far] = c.trees.ring as [number, number];
  if (r < near || r > far) return 0;
  const stand = smooth(c.trees.cover - 0.08, c.trees.cover + 0.08, layers(x / 60 - 11, z / 60 + 4, 3));
  const snow = c.mountains?.snowM ?? Infinity;
  return Math.max(along, stand) * (1 - smooth(snow * 0.65, snow * 0.95, heightAt(c, x, z)));
}

export interface Tree {
  x: number;
  y: number;
  z: number;
  tall: number;
  /** Which of the four pictures: 0 and 1 are spruces, 2 and 3 leafy trees. */
  kind: number;
}

/** Up to `most` trees, scattered where the woods are, the same every time. */
export function plant(c: Country, most: number): Tree[] {
  const out: Tree[] = [];
  if (!c.trees) return out;
  const [near, far] = c.trees.ring as [number, number];
  const [short, tall] = c.trees.tallM as [number, number];
  const leafy = c.trees.leafy ?? 0;
  most = Math.round(most * (c.trees.share ?? 1));
  const inClearing = (x: number, z: number, r: number): boolean =>
    L.clearings.some((k) => r < k.toM && (x * k.toward[0]! + z * k.toward[1]!) / r > Math.cos((k.halfDeg * Math.PI) / 180));
  for (const row of c.rows ?? []) {
    const n = Math.floor(Math.hypot(row.to[0]! - row.from[0]!, row.to[1]! - row.from[1]!) / row.gapM);
    for (let i = 0; i <= n; i++) {
      const x = row.from[0]! + ((row.to[0]! - row.from[0]!) * i) / n + speck(i, 21) * 1.5;
      const z = row.from[1]! + ((row.to[1]! - row.from[1]!) * i) / n + speck(i, 22) * 1.5;
      out.push({ x, y: heightAt(c, x, z), z, tall: tall * (0.8 + 0.3 * speck(i, 23)), kind: 2 + (i % 2) });
    }
  }
  for (let k = 0; out.length < most && k < most * 8; k++) {
    // More of them close in, where they can be told apart.
    const r = near + (far - near) * speck(k, 1) ** 1.3;
    const a = speck(k, 2) * Math.PI * 2;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    if (inClearing(x, z, r)) continue;
    if (speck(k, 3) > woodsAt(c, x, z)) continue;
    out.push({ x, y: heightAt(c, x, z), z, tall: short + (tall - short) * speck(k, 4), kind: (speck(k, 5) < leafy ? 2 : 0) + (speck(k, 6) < 0.5 ? 0 : 1) });
  }
  return out;
}

// ------------------------------------------------------------ the scene

/** What lights the land this frame (rig.ts light()). */
export interface LandLight {
  /** The prairie's colour now: season, snow and the sky's light in it. */
  ground: THREE.Color;
  /** How much of it glows by itself when the sun is low (rig.ts). */
  glow: number;
  /** Snow's colour in this light. */
  snow: THREE.Color;
  /** How much snow lies, 0 to 1. */
  cover: number;
  /** What a tree gets from the sky, and what its sunny side gets on top. */
  sky: THREE.Color;
  sun: THREE.Color;
  /** Toward the sun. */
  sunDir: THREE.Vector3;
  /** 0 by day, 1 at night. */
  dark: number;
  /** The leaves: how green and how gold, 0 to 1 each (neither: bare). */
  green: number;
  gold: number;
  /** Seconds, for what moves (standing still under reduced motion). */
  time: number;
  /** A blowout's fire at the well: its colour, as strong as it burns (black for none). */
  fire: THREE.Color;
}

export interface Landscape {
  group: THREE.Group;
  update(light: LandLight): void;
  /** Drawing-buffer pixels per metre at 1 m away, for the far lights' size. */
  setScale(pxPerM: number): void;
  dispose(): void;
}

const LAND_VERTEX = /* glsl */ `#include <begin_vertex>
  vLand = aLand;
  vSpot = ( modelMatrix * vec4( position, 1.0 ) ).xyz;`;

// aLand: woods, rock, snowcap. The factors keep to the ground's own colour,
// so snow, season and the hour need nothing of their own here.
const LAND_COLOUR = /* glsl */ `#include <color_fragment>
  float coarse = landNoise( vSpot.xz * 0.045 ) * 0.6 + landNoise( vSpot.xz * 0.21 ) * 0.4;
  float fine = landNoise( vSpot.xz * 1.1 + vSpot.y );
  float woods = smoothstep( 0.25, 0.75, vLand.x + ( fine - 0.5 ) * 0.5 );
  float rock = smoothstep( 0.35, 0.65, vLand.y + ( coarse - 0.5 ) * 0.6 );
  // Snow lies high up all year, in the gullies first, and comes down with winter.
  float gully = landNoise( vec2( ( vSpot.x + vSpot.z ) * 0.11, vSpot.y * 0.05 ) ) * 0.6 + landNoise( vec2( ( vSpot.x - vSpot.z ) * 0.23, vSpot.y * 0.09 ) ) * 0.4;
  float cap = smoothstep( 0.42, 0.62, vLand.z * ( 0.55 + 0.75 * uCover ) + ( gully - 0.5 ) * 1.1 );
  float grey = dot( diffuseColor.rgb, vec3( 0.3, 0.55, 0.15 ) );
  vec3 land = diffuseColor.rgb * mix( ( 0.72 + 0.5 * coarse ) * ( 0.88 + 0.24 * fine ), 0.95 + 0.1 * coarse, uCover );
  // Wind-packed snow: long low drifts, blue in their hollows.
  float drift = landNoise( vec2( vSpot.x * 0.05 + vSpot.z * 0.02, vSpot.z * 0.32 - vSpot.x * 0.12 ) ) * 0.65 + landNoise( vec2( vSpot.x * 0.16, vSpot.z * 0.9 - vSpot.x * 0.3 ) ) * 0.35;
  land *= mix( vec3( 1.0 ), mix( vec3( 0.62, 0.74, 0.88 ), vec3( 1.06 ), smoothstep( 0.25, 0.7, drift ) ), uDrift );
  land = mix( land, diffuseColor.rgb * uForest * ( 0.7 + 0.5 * fine ), woods );
  land = mix( land, vec3( grey ) * uRock * ( 0.45 + 0.45 * coarse + 0.4 * gully + 0.14 * sin( vSpot.y * 0.9 + coarse * 9.0 ) ), rock );
  diffuseColor.rgb = mix( land, uSnowCap, cap );`;

/** How much of a fire at the well reaches a spot, 0 to 1. */
const FIRE_REACH = `float fireReach( vec3 at ) { float d = length( at.xz ) / ${L.fireM.toFixed(1)}; return 1.0 / ( 1.0 + d * d ); }`;

const TREE_VERTEX = /* glsl */ `
attribute vec4 aTree; // where it stands, and how tall
attribute float aKind; // which picture, and in its fraction what sets this tree apart
uniform vec3 uSunDir;
varying vec2 vUv;
varying float vSide;
varying float vTint;
varying float vFire;
varying float vLeafy;
varying float vOwn;
${FIRE_REACH}
#include <fog_pars_vertex>
void main() {
  // Stand it up facing the camera, turning about its trunk only.
  vec4 root = modelMatrix * vec4(aTree.xyz, 1.0);
  vec2 to = normalize(cameraPosition.xz - root.xz);
  vec3 across = vec3(to.y, 0.0, -to.x);
  float w = aTree.w * (aKind < 2.0 ? 0.42 : 0.8);
  root.xyz += across * position.x * w + vec3(0.0, (position.y + 0.5) * aTree.w - 0.3, 0.0);
  // Four pictures of trees side by side, either way round.
  float flip = fract(aKind * 7.0) < 0.5 ? uv.x : 1.0 - uv.x;
  vUv = vec2((flip + floor(aKind)) * 0.25, uv.y);
  vLeafy = step(2.0, aKind);
  vOwn = fract(aKind * 5.3);
  // The side toward the sun catches it: -1 the far side to 1 the near.
  vSide = position.x * 2.0 * dot(across.xz, uSunDir.xz) + 0.45 * dot(to, uSunDir.xz);
  // A fire at the well lights the side that faces it.
  vFire = fireReach(root.xyz) * (0.35 + 0.65 * max(0.0, dot(to, -normalize(root.xz))));
  vTint = 0.65 + 0.6 * fract(aKind * 13.7);
  vec4 mvPosition = viewMatrix * root;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;

const TREE_FRAGMENT = /* glsl */ `
uniform sampler2D uTree;
uniform vec3 uDark;
uniform vec3 uLit;
uniform vec3 uSky;
uniform vec3 uSun;
uniform vec3 uSnow;
uniform float uCover;
uniform vec3 uFire;
uniform vec3 uLeaf;
uniform vec3 uGold;
uniform vec3 uBark;
uniform float uGreen;
uniform float uTurned;
varying float vFire;
varying float vLeafy;
varying float vOwn;
varying vec2 vUv;
varying float vSide;
varying float vTint;
#include <fog_pars_fragment>
void main() {
  vec4 t = texture2D(uTree, vUv);
  // A leafy tree turns and drops its leaves in its own week, and the snow takes the last of them; green is its bare branches.
  float gold = vLeafy * smoothstep(vOwn - 0.15, vOwn + 0.15, uTurned * 1.3 - 0.15);
  float bare = vLeafy * step(max(uGreen, uTurned) * (1.0 - 0.7 * uCover), 0.35 + 0.6 * vOwn);
  if (mix(t.a, t.g, bare) < 0.42) discard;
  vec3 leaf = mix(uLeaf, uGold, gold) * (0.35 + 0.9 * t.r);
  vec3 paint = mix(mix(uDark, uLit, t.r), mix(leaf, uBark, bare), vLeafy) * vTint;
  vec3 c = paint * (uSky + uSun * smoothstep(-0.5, 0.9, vSide));
  // Snow sits on the boughs, where the picture is light.
  c = mix(c, uSnow, uCover * smoothstep(0.18, 0.6, t.r) * mix(0.75, 0.3, bare));
  c += uFire * vFire * mix(paint * 3.0, vec3(0.8), uCover * 0.5);
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

/** One leafy tree in the picture's k-th place: branches, then clumps of leaves over them. */
function leafyPicture(g: CanvasRenderingContext2D, W: number, H: number, k: number): void {
  const mid = W * (k + 0.5);
  const tips: [number, number][] = [];
  const limb = (x: number, y: number, a: number, long: number, wide: number, n: number): void => {
    const [x2, y2] = [x + Math.sin(a) * long, y - Math.cos(a) * long];
    g.lineWidth = wide;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x2, y2);
    g.stroke();
    if (n < 4) tips.push([x2, y2]);
    if (n === 0) return;
    // The leader carries on up while the side limbs lean out.
    for (const turn of [-0.62, 0, 0.62]) limb(x2, y2, a * 0.75 + turn * (0.7 + 0.6 * speck(n * 7 + turn * 10, k + tips.length)), long * (turn ? 0.62 : 0.82), wide * 0.6, n - 1);
  };
  const branches = (): void => limb(mid, H, 0, H * 0.21, 8, 4);
  // Leaves first, then the branches again in green only, added over them.
  g.save();
  g.beginPath();
  g.rect(W * k + 2, 0, W - 4, H);
  g.clip();
  g.translate(mid * 0.22, 0);
  g.scale(0.78, 1);
  g.lineCap = 'round';
  g.strokeStyle = 'rgb(60,0,0)';
  branches();
  // Low, shaded clumps first and the sunlit top ones last.
  tips.sort((a, b) => b[1] - a[1]);
  for (const [i, [x, y]] of tips.entries()) {
    const big = 8 + 9 * speck(i, 3);
    for (const [shade, up] of [[0.45, 0], [1, 0.45]] as const) {
      g.fillStyle = `rgb(${Math.round((50 + 150 * (1 - y / H) + 55 * speck(i, k)) * shade)},0,0)`;
      g.beginPath();
      g.ellipse(x, y - big * up, big * (1 - up * 0.5), big * 0.8 * (1 - up * 0.5), 0, 0, Math.PI * 2);
      g.fill();
    }
  }
  g.globalCompositeOperation = 'lighter';
  g.strokeStyle = 'rgb(0,255,0)';
  branches();
  g.restore();
}

/** Two spruces and two leafy trees, drawn once: red is how much light a bough catches, green a leafy tree's bare branches, alpha the tree's shape. */
function treePicture(): THREE.Texture {
  const c = document.createElement('canvas');
  const W = 128;
  const H = 256;
  c.width = W * 4;
  c.height = H;
  const g = c.getContext('2d');
  if (g) {
    for (let k = 0; k < 2; k++) {
      const mid = W * (k + 0.5);
      g.fillStyle = 'rgb(20,0,0)';
      g.fillRect(mid - 3, H * 0.86, 6, H * 0.14);
      const tiers = k === 0 ? 13 : 10;
      // From the bottom boughs up, so each tier hangs over the one below.
      for (let i = 0; i < tiers; i++) {
        const f = i / tiers;
        const y = H * (0.94 - 0.9 * f);
        const half = W * (k === 0 ? 0.4 : 0.46) * (1 - f) ** 0.85 + 3;
        const drop = (H / tiers) * 1.5;
        const teeth = 9;
        for (const [shade, inset] of [[30, 0], [95, 0.3], [165, 0.62]] as const) {
          g.fillStyle = `rgb(${Math.round(shade * (0.75 + 0.25 * speck(i, k)))},0,0)`;
          g.beginPath();
          g.moveTo(mid, y - drop * 1.1);
          for (let j = 0; j <= teeth; j++) {
            const x = mid + (half * (1 - inset * 0.45) * (j / teeth - 0.5) * 2) * (0.86 + 0.28 * speck(i * 31 + j, k + 5));
            const sag = 1 - Math.abs(j / teeth - 0.5) * 0.9;
            g.lineTo(x, y - drop * inset * 0.75 - (j % 2 ? drop * 0.34 : 0) + sag * 4 * speck(j, i));
          }
          g.closePath();
          g.fill();
        }
      }
    }
  }
  if (g) for (const k of [2, 3]) leafyPicture(g, W, H, k);
  const t = new THREE.CanvasTexture(c);
  t.anisotropy = 4;
  return t;
}

/** Builds a region's country round a well whose lease lies at height `groundY`. */
export function createLandscape(country: Country, groundY: number, small: boolean): Landscape {
  const detail = small ? L.detailSmall : L.detail;
  const group = new THREE.Group();
  group.name = 'landscape';
  group.position.y = groundY;
  const owned: { dispose(): void }[] = [];
  const own = <T extends { dispose(): void }>(x: T): T => {
    owned.push(x);
    return x;
  };

  // --- The terrain: rings that widen as they go out.
  const { rings, spokes } = detail;
  const position = new Float32Array((rings + 1) * spokes * 3);
  const land = new Float32Array((rings + 1) * spokes * 3);
  const index: number[] = [];
  for (let i = 0; i <= rings; i++) {
    const r = L.innerM * (L.edgeM / L.innerM) ** (i / rings);
    for (let j = 0; j < spokes; j++) {
      const a = ((j + (i % 2) * 0.5) / spokes) * Math.PI * 2;
      const k = i * spokes + j;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      position.set([x, heightAt(country, x, z), z], k * 3);
      if (i === rings) continue;
      const next = i * spokes + ((j + 1) % spokes);
      const [up, upNext] = [k + spokes, next + spokes];
      // Odd rings sit half a step round, so the squares split the other way.
      if (i % 2) index.push(k, next, upNext, k, upNext, up);
      else index.push(k, next, up, next, upNext, up);
    }
  }
  const terrain = own(new THREE.BufferGeometry());
  terrain.setAttribute('position', new THREE.BufferAttribute(position, 3));
  terrain.setIndex(index);
  terrain.computeVertexNormals();
  const normal = terrain.getAttribute('normal');
  const M = country.mountains;
  for (let k = 0; k < normal.count; k++) {
    const [x, y, z] = [position[k * 3]!, position[k * 3 + 1]!, position[k * 3 + 2]!];
    const steep = 1 - normal.getY(k);
    const rock = M ? Math.min(1, smooth(M.snowM * 0.45, M.snowM * 0.9, y) + smooth(0.22, 0.4, steep)) : 0;
    const cap = M ? smooth(M.snowM * 0.85, M.snowM * 1.35, y) * (1 - 0.75 * smooth(0.3, 0.55, steep)) : 0;
    const open = (country.lines ?? []).reduce((most, l) => Math.max(most, (l.rock ?? 0) * onLine(l, x, z)), 0);
    land.set([woodsAt(country, x, z), Math.max(rock, open), cap], k * 3);
  }
  terrain.setAttribute('aLand', new THREE.BufferAttribute(land, 3));
  const landUniforms = { uForest: { value: new THREE.Vector3(...(C.forest as [number, number, number])) }, uRock: { value: new THREE.Vector3(...((country.rock ?? C.rock) as [number, number, number])) }, uSnowCap: { value: new THREE.Color() }, uGlow: { value: 0 }, uCover: { value: 0 }, uDrift: { value: country.windPacked ?? 0 }, uFire: { value: new THREE.Color() } };
  const landMaterial = own(new THREE.MeshLambertMaterial());
  landMaterial.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, landUniforms);
    shader.vertexShader = shader.vertexShader.replace('void main() {', 'attribute vec3 aLand;\nvarying vec3 vLand;\nvarying vec3 vSpot;\nvoid main() {').replace('#include <begin_vertex>', LAND_VERTEX);
    shader.fragmentShader = shader.fragmentShader
      .replace(
        'void main() {',
        `uniform vec3 uForest;
uniform vec3 uRock;
uniform vec3 uSnowCap;
uniform float uGlow;
uniform float uCover;
uniform float uDrift;
uniform vec3 uFire;
varying vec3 vLand;
varying vec3 vSpot;
float landHash( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
float landNoise( vec2 p ) {
  vec2 i = floor( p );
  vec2 f = fract( p );
  vec2 u = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( landHash( i ), landHash( i + vec2( 1.0, 0.0 ) ), u.x ), mix( landHash( i + vec2( 0.0, 1.0 ) ), landHash( i + vec2( 1.0, 1.0 ) ), u.x ), u.y );
}
${FIRE_REACH}
void main() {`,
      )
      .replace('#include <color_fragment>', LAND_COLOUR)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = diffuseColor.rgb * uGlow + uFire * mix( vec3( 0.3, 0.26, 0.16 ) * ( 0.5 + coarse ), vec3( 0.8 ), max( uCover, cap ) ) * fireReach( vSpot );');
  };
  const ground = new THREE.Mesh(terrain, landMaterial);
  ground.name = 'land';
  group.add(ground);

  // --- The trees.
  const trees = plant(country, detail.trees);
  const treeUniforms = {
    ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
    uTree: { value: null as THREE.Texture | null },
    uDark: { value: new THREE.Color(C.spruce) },
    uLit: { value: new THREE.Color(C.spruceLit) },
    uSky: { value: new THREE.Color() },
    uSun: { value: new THREE.Color() },
    uSnow: { value: new THREE.Color() },
    uSunDir: { value: new THREE.Vector3(0, 1, 0) },
    uCover: { value: 0 },
    uFire: { value: new THREE.Color() },
    uLeaf: { value: new THREE.Color(C.leaf) },
    uGold: { value: new THREE.Color(C.leafGold) },
    uBark: { value: new THREE.Color(C.bark) },
    uGreen: { value: 0 },
    uTurned: { value: 0 },
  };
  if (trees.length) {
    treeUniforms.uTree.value = own(treePicture());
    const one = new THREE.PlaneGeometry(1, 1);
    const wood = own(new THREE.InstancedBufferGeometry());
    wood.index = one.index;
    wood.setAttribute('position', one.getAttribute('position'));
    wood.setAttribute('uv', one.getAttribute('uv'));
    wood.setAttribute('aTree', new THREE.InstancedBufferAttribute(new Float32Array(trees.flatMap((t) => [t.x, t.y, t.z, t.tall])), 4));
    wood.setAttribute('aKind', new THREE.InstancedBufferAttribute(new Float32Array(trees.map((t, i) => t.kind + 0.98 * speck(i, 9))), 1));
    wood.instanceCount = trees.length;
    const material = own(new THREE.ShaderMaterial({ uniforms: treeUniforms, vertexShader: TREE_VERTEX, fragmentShader: TREE_FRAGMENT, fog: true, side: THREE.DoubleSide }));
    const mesh = new THREE.Mesh(wood, material);
    mesh.name = 'trees';
    mesh.frustumCulled = false;
    group.add(mesh);
  }

  // --- What people have built, and its lights.
  const paint = own(new THREE.MeshLambertMaterial({ vertexColors: true }));
  const lampAt: number[] = [];
  const lampColour: number[] = [];
  const lampSize: number[] = [];
  const lamp = (x: number, y: number, z: number, hexText: string, size: number): void => {
    const c = new THREE.Color(hexText);
    lampAt.push(x, y, z);
    lampColour.push(c.r, c.g, c.b);
    lampSize.push(size * L.lampScale);
  };
  const built: THREE.BufferGeometry[] = [];
  /** Stands a shape on the land at a spot, and says how high that is. */
  const stand = (shape: THREE.BufferGeometry, at: Spot, turnDeg: number): number => {
    const y = heightAt(country, at[0]!, at[1]!);
    built.push(shape.rotateY((turnDeg * Math.PI) / 180).translate(at[0]!, y - 0.4, at[1]!));
    return y;
  };
  for (const w of country.wells ?? []) {
    const [x, z] = w.at as [number, number];
    const y = stand(farRig(w.tallM), w.at, x * 0.6);
    lamp(x, y + w.tallM + 1, z, C.wellRed, 5);
    for (let k = 0; k < 5; k++) lamp(x + (k % 2 ? 1.5 : -1.5), y + 9 + ((w.tallM - 12) * k) / 4, z, C.wellLight, 6);
    for (const [dx, dz] of [[14, 4], [-14, -4], [7, 12]] as const) lamp(x + dx, y + 5, z + dz, C.wellLight, 8);
    if (w.flare) lamp(x - 34, y + 13, z, C.wellFlare, 26);
  }
  for (const f of country.farms ?? []) {
    const y = stand(farm(), f.at, f.turnDeg);
    // The yard light and two windows.
    lamp(f.at[0]! + 14, y + 8, f.at[1]! + 8, C.yardLight, 10);
    for (const dx of [-3, 3]) lamp(f.at[0]! + dx, y + 2.5, f.at[1]! + 7, C.wellLight, 3);
  }
  for (const e of country.elevators ?? []) lamp(e.at[0]!, stand(elevator(), e.at, e.turnDeg) + 12, e.at[1]! + 8, C.yardLight, 8);
  // The pumpjacks' beams: one draw call, each turned on its own stand.
  const jacks = (country.pumpjacks ?? []).map((p) => {
    const o = new THREE.Object3D();
    o.position.set(p.at[0]!, stand(pumpjack(), p.at, p.turnDeg) - 0.4 + BEAM_UP_M, p.at[1]!);
    o.rotation.y = (p.turnDeg * Math.PI) / 180;
    return o;
  });
  const beams = jacks.length ? own(new THREE.InstancedMesh(own(pumpBeam()), paint, jacks.length)) : null;
  if (beams) {
    beams.frustumCulled = false;
    group.add(beams);
  }
  if (built.length) group.add(new THREE.Mesh(own(join(built)), paint));
  const glows = own(glowMaterial());
  const lights = new THREE.Points(own(new THREE.BufferGeometry()), glows);
  lights.geometry.setAttribute('position', new THREE.Float32BufferAttribute(lampAt, 3));
  lights.geometry.setAttribute('aColour', new THREE.Float32BufferAttribute(lampColour, 3));
  lights.geometry.setAttribute('aSize', new THREE.Float32BufferAttribute(lampSize, 1));
  lights.frustumCulled = false;
  lights.renderOrder = 2;
  if (lampAt.length) group.add(lights);

  return {
    group,
    update(light) {
      landMaterial.color.copy(light.ground);
      landUniforms.uGlow.value = light.glow;
      landUniforms.uCover.value = light.cover;
      landUniforms.uSnowCap.value.copy(light.snow);
      treeUniforms.uSky.value.copy(light.sky);
      treeUniforms.uSun.value.copy(light.sun);
      treeUniforms.uSnow.value.copy(light.snow);
      treeUniforms.uSunDir.value.copy(light.sunDir);
      treeUniforms.uCover.value = light.cover;
      treeUniforms.uFire.value.copy(light.fire);
      landUniforms.uFire.value.copy(light.fire);
      treeUniforms.uGreen.value = light.green;
      treeUniforms.uTurned.value = light.gold;
      // About eight strokes a minute, each jack in its own time.
      jacks.forEach((o, i) => {
        o.rotation.z = L.nod.swing * Math.sin((light.time * Math.PI * 2 * L.nod.perMinute) / 60 + i * 2.1);
        o.updateMatrix();
        beams!.setMatrixAt(i, o.matrix);
      });
      if (beams) beams.instanceMatrix.needsUpdate = true;
      lights.visible = light.dark > 0.2;
    },
    setScale(pxPerM) {
      glows.uniforms.uPixels!.value = pxPerM;
    },
    dispose() {
      group.removeFromParent();
      for (const o of owned) o.dispose();
    },
  };
}
