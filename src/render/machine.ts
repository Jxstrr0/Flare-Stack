// The one material every machine the game builds is made of (Kelbo, 21 Dec
// 2026: new textures on the machines): worn paint, bare steel at the edges and
// contact points, grease, rubber and grime, matching the baked rig's paint.
//
// It is one material on purpose, so a machine with yellow, steel and rubber
// parts is still one merged mesh and one draw call:
//
//   const kit = createMachineKit();                  // one per scene (rig.ts makes it)
//   const arm = kit.mesh([
//     place(box(1, 0.2, 0.3), 'blue', { at: [0, 1, 0] }),
//     place(rod(0.05, 0.6), 'bright', { at: [0, 1.3, 0] }),
//   ]);
//
// Each corner carries the surface it belongs to (SURFACES), how worn it is
// (0 to 1: box() wears its edges by itself), how shaded and how muddy it is. The colours
// come from kit-materials.json, the same ones the bake uses, and the paint
// follows the player's (paint.ts), the rig's wear and the snow.
//
// The wear pattern is one small picture made in code (nothing to download),
// laid on by each part's own shape before anything moves it, so it stays put
// on a part that turns, bends or is skinned (three's skinning is untouched).

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import kitMaterials from '../data/rig/kit-materials.json';
import render from '../data/tuning/render.json';

const M = render.machine;

/** The surfaces a part can have. Their colours and finish are in render.json `machine.surfaces`. */
export type Surface = keyof typeof M.surfaces;
export const SURFACES = Object.keys(M.surfaces) as Surface[];

type V3 = readonly [number, number, number];

export interface Placing {
  /** Where the part's middle goes, metres. */
  at?: V3;
  /** Turned by, radians about x, then y, then z. */
  turn?: V3;
  /** Wear over the whole part, 0 to 1, on top of its edges' (a handle, a jaw, a track). */
  worn?: number;
  /** Shade over the whole part, 0 (none) to 1 (black): a recess, the inside of a guard. */
  shade?: number;
  /** Dried drilling mud splashed on it, 0 to 1 (the mud system's gear). */
  mud?: number;
}

// --- Shapes ------------------------------------------------------------------
// Plain three geometries work too; these add worn edges or save triangles.

/** Gives a shape its own corners for every face, and somewhere to write its wear. */
function loose(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const out = g.index ? g.toNonIndexed() : g;
  if (out !== g) g.dispose();
  for (const name of Object.keys(out.attributes)) if (!['position', 'normal', 'aWorn'].includes(name)) out.deleteAttribute(name);
  if (!out.getAttribute('normal')) out.computeVertexNormals();
  return out;
}

/**
 * A box with its edges cut off (`bevel` metres), the cuts worn: what makes
 * plate steel read as steel. 44 triangles; use `bevel` 0 (12 triangles) for
 * anything too small or far off to tell.
 */
export function box(w: number, h: number, d: number, bevel = Math.min(0.02, Math.min(w, h, d) * 0.2)): THREE.BufferGeometry {
  if (bevel <= 0) return loose(new THREE.BoxGeometry(w, h, d));
  const half = [w / 2, h / 2, d / 2];
  const at: number[] = [];
  const worn: number[] = [];
  /** A corner of the box (signs sx, sy, sz) on the face across `axis`. */
  const p = (axis: number, s: readonly number[]): number[] => s.map((sign, i) => sign * (half[i]! - (i === axis ? 0 : bevel)));
  const out = new THREE.Vector3();
  const tri = (a: number[], b: number[], c: number[], wear: number): void => {
    // Wound so it faces away from the middle.
    const u = new THREE.Vector3(b[0]! - a[0]!, b[1]! - a[1]!, b[2]! - a[2]!);
    const v = new THREE.Vector3(c[0]! - a[0]!, c[1]! - a[1]!, c[2]! - a[2]!);
    const n = u.cross(v);
    out.set(a[0]! + b[0]! + c[0]!, a[1]! + b[1]! + c[1]!, a[2]! + b[2]! + c[2]!);
    at.push(...a, ...(n.dot(out) >= 0 ? [...b, ...c] : [...c, ...b]));
    worn.push(wear, wear, wear);
  };
  const quad = (a: number[], b: number[], c: number[], d2: number[], wear: number): void => {
    tri(a, b, c, wear);
    tri(a, c, d2, wear);
  };
  for (let axis = 0; axis < 3; axis++) {
    const [i, j] = [0, 1, 2].filter((k) => k !== axis) as [number, number];
    for (const side of [-1, 1]) {
      const s = (a: number, b: number): number[] => {
        const signs = [0, 0, 0];
        signs[axis] = side;
        signs[i] = a;
        signs[j] = b;
        return signs;
      };
      quad(p(axis, s(-1, -1)), p(axis, s(1, -1)), p(axis, s(1, 1)), p(axis, s(-1, 1)), 0);
    }
    // The four edges that run along this axis, between the other two faces.
    for (const a of [-1, 1])
      for (const b of [-1, 1]) {
        const s = (along: number): number[] => {
          const signs = [0, 0, 0];
          signs[axis] = along;
          signs[i] = a;
          signs[j] = b;
          return signs;
        };
        quad(p(i, s(-1)), p(i, s(1)), p(j, s(1)), p(j, s(-1)), 1);
      }
  }
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) tri(p(0, [x, y, z]), p(1, [x, y, z]), p(2, [x, y, z]), 1);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  g.setAttribute('aWorn', new THREE.Float32BufferAttribute(worn, 1));
  g.computeVertexNormals();
  return g;
}

/** A round bar or drum standing up the y axis, its middle at 0; `r2` tapers its top. `open` leaves off the ends. */
export function rod(r: number, length: number, sides = 10, r2 = r, open = false): THREE.BufferGeometry {
  return loose(new THREE.CylinderGeometry(r2, r, length, sides, 1, open));
}

/** A shape turned round the y axis from its outline: [radius, height] pairs, bottom to top. */
export function turned(outline: readonly (readonly [number, number])[], sides = 16): THREE.BufferGeometry {
  // Each step of the outline is its own ring, so its edges stay sharp.
  const rings = outline.slice(1).map((to, i) => loose(new THREE.LatheGeometry([new THREE.Vector2(...outline[i]!), new THREE.Vector2(...to)], sides)));
  const g = mergeGeometries(rings);
  for (const r of rings) r.dispose();
  return g;
}

/** A pipe or hose along points, `r` thick. */
export function tube(points: readonly V3[], r: number, steps = points.length * 4, sides = 6): THREE.BufferGeometry {
  return loose(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))), steps, r, sides));
}

/** A flat plate cut to an outline of [x, y] points, `thick` deep, its middle at z 0. */
export function plate(outline: readonly (readonly [number, number])[], thick: number, holes: readonly { x: number; y: number; r: number }[] = []): THREE.BufferGeometry {
  const shape = new THREE.Shape(outline.map((p) => new THREE.Vector2(...p)));
  for (const h of holes) shape.holes.push(new THREE.Path().absarc(h.x, h.y, h.r, 0, Math.PI * 2, true));
  return loose(new THREE.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: false, curveSegments: 5 }).translate(0, 0, -thick / 2));
}

/**
 * Makes a shape into a part of a machine: gives it its surface and wear, and
 * puts it in its place. Uses the shape up (don't use it again afterwards).
 */
export function place(shape: THREE.BufferGeometry, surface: Surface, how: Placing = {}): THREE.BufferGeometry {
  const g = loose(shape);
  const n = g.getAttribute('position').count;
  const edges = g.getAttribute('aWorn');
  const look = new Float32Array(n * 4);
  const id = SURFACES.indexOf(surface);
  for (let i = 0; i < n; i++) {
    look[i * 4] = id;
    look[i * 4 + 1] = Math.min(1, (edges?.getX(i) ?? 0) + (how.worn ?? 0));
    look[i * 4 + 2] = how.shade ?? 0;
    look[i * 4 + 3] = how.mud ?? 0;
  }
  if (edges) g.deleteAttribute('aWorn');
  g.setAttribute('aLook', new THREE.BufferAttribute(look, 4));
  const uv = wrap(g);
  // Every part starts somewhere else in the picture, so two alike don't wear alike.
  const [x, y, z] = how.at ?? [0, 0, 0];
  const shift = [x * 0.71 + z * 0.37 + id * 0.19, y * 0.53 + z * 0.29 + id * 0.41];
  for (let i = 0; i < uv.length; i++) uv[i]! += shift[i % 2]!;
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  if (how.turn) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...how.turn, 'ZYX')));
  if (how.at) g.translate(...how.at);
  return g;
}

/** Lays the wear picture on a shape as if pressed on from its nearest side, each triangle on its own. */
function wrap(g: THREE.BufferGeometry): Float32Array {
  const at = g.getAttribute('position');
  const uv = new Float32Array(at.count * 2);
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  for (let i = 0; i < at.count; i += 3) {
    a.fromBufferAttribute(at, i);
    b.fromBufferAttribute(at, i + 1).sub(a);
    c.fromBufferAttribute(at, i + 2).sub(a);
    b.cross(c);
    const [x, y, z] = [Math.abs(b.x), Math.abs(b.y), Math.abs(b.z)];
    for (let k = i; k < i + 3; k++) {
      const [px, py, pz] = [at.getX(k), at.getY(k), at.getZ(k)];
      uv[k * 2] = (x >= y && x >= z ? pz : px) / M.tileM;
      uv[k * 2 + 1] = (y > x && y > z ? pz : py) / M.tileM;
    }
  }
  return uv;
}

/** Merges placed parts into one shape, freeing them. */
export function merge(parts: readonly THREE.BufferGeometry[]): THREE.BufferGeometry {
  const g = mergeGeometries([...parts]);
  for (const p of parts) p.dispose();
  return g;
}

// --- The wear picture ----------------------------------------------------------

/** Smooth repeating noise, 0 to 1: `cells` bumps across a picture `size` pixels wide. */
function noise(size: number, cellsX: number, cellsY: number, rand: () => number): Float32Array {
  const grid = Float32Array.from({ length: cellsX * cellsY }, rand);
  const out = new Float32Array(size * size);
  const soft = (t: number): number => t * t * (3 - 2 * t);
  for (let y = 0; y < size; y++) {
    const gy = (y / size) * cellsY;
    const y0 = Math.floor(gy);
    const fy = soft(gy - y0);
    for (let x = 0; x < size; x++) {
      const gx = (x / size) * cellsX;
      const x0 = Math.floor(gx);
      const fx = soft(gx - x0);
      const at = (i: number, j: number): number => grid[((j % cellsY) * cellsX + (i % cellsX)) as number]!;
      const top = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * fx;
      const low = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * fx;
      out[y * size + x] = top + (low - top) * fy;
    }
  }
  return out;
}

/**
 * The wear picture's bytes: red is soft blotches (grime, faded paint), green
 * where paint chips and scratches first, blue runs down (streaks of grease
 * and rust), alpha is fine grain. The same picture every visit.
 */
export function wearPicture(size: number): Uint8Array {
  let s = 20261221;
  const rand = (): number => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
  const [big, mid, small] = [noise(size, 4, 4, rand), noise(size, 11, 11, rand), noise(size, 37, 37, rand)];
  const [runs, thin] = [noise(size, 48, 3, rand), noise(size, 90, 5, rand)];
  const grain = noise(size, size / 2, size / 2, rand);
  const chip = new Float32Array(size * size);
  for (let i = 0; i < chip.length; i++) chip[i] = small[i]! * 0.55 + mid[i]! * 0.3 + grain[i]! * 0.15;
  // Scratches: short straight scuffs, mostly along one way.
  for (let k = 0; k < size / 3; k++) {
    let x = rand() * size;
    let y = rand() * size;
    const angle = (rand() < 0.7 ? 0 : Math.PI / 2) + (rand() - 0.5) * 0.7;
    const long = size * (0.03 + rand() * 0.12);
    const deep = 0.12 + rand() * 0.3;
    for (let j = 0; j < long; j++) {
      const i = (Math.floor(y + size) % size) * size + (Math.floor(x + size) % size);
      chip[i] = Math.min(1, chip[i]! + deep);
      x += Math.cos(angle);
      y += Math.sin(angle);
    }
  }
  const out = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    out[i * 4] = 255 * (big[i]! * 0.5 + mid[i]! * 0.3 + small[i]! * 0.2);
    out[i * 4 + 1] = 255 * chip[i]!;
    out[i * 4 + 2] = 255 * (runs[i]! * 0.6 + thin[i]! * 0.4);
    out[i * 4 + 3] = 255 * grain[i]!;
  }
  return out;
}

// --- The material ----------------------------------------------------------------

const VERTEX_HEAD = `attribute vec4 aLook;
flat varying vec3 vPaint;
flat varying vec4 vFinish;
varying vec3 vWear;
varying vec3 vNormalW;
varying vec3 vAtW;
uniform vec3 uPaint[ ${SURFACES.length} ];
uniform vec4 uFinish[ ${SURFACES.length} ];
void main() {
\tint surface = int( aLook.x + 0.5 );
\tvPaint = uPaint[ surface ];
\tvFinish = uFinish[ surface ];
\tvWear = aLook.yzw;`;

// World position and normal, after three has skinned and instanced them.
const VERTEX_TAIL = `#include <project_vertex>
\tvec4 atW = vec4( transformed, 1.0 );
\t#ifdef USE_INSTANCING
\t\tatW = instanceMatrix * atW;
\t#endif
\tvAtW = ( modelMatrix * atW ).xyz;
\tvNormalW = inverseTransformDirection( transformedNormal, viewMatrix );`;

const FRAGMENT_HEAD = `flat varying vec3 vPaint;
flat varying vec4 vFinish;
varying vec3 vWear;
varying vec3 vNormalW;
varying vec3 vAtW;
uniform float uWear;
uniform float uSnow;
uniform vec3 uSteel;
uniform vec3 uGrime;
uniform vec3 uRust;
uniform vec3 uSnowColour;
uniform vec3 uSky;
uniform vec3 uGround;
uniform vec3 uSunDir;
uniform vec3 uSunColour;
uniform vec3 uFloods;
uniform float uFloorHalf;
uniform vec3 uMud;
void main() {`;

/**
 * vFinish: how glossy, how easily the paint chips to steel (0: it isn't
 * painted), how much grime it holds, how much it rusts.
 */
const SURFACE = `#include <map_fragment>
\tfloat gloss = vFinish.x;
\t{
\t\tvec4 wear = texture2D( uWearMap, vMachineUv );
\t\tvec4 broad = texture2D( uWearMap, vMachineUv * 0.23 );
\t\tvec3 paint = vPaint * ( 0.86 + 0.2 * broad.r + 0.1 * ( wear.a - 0.5 ) );
\t\t// Paint chips on the worn edges first, then anywhere as the rig wears.
\t\tfloat chipAt = 0.9 - vFinish.y * ( 0.42 * vWear.x + 0.2 * uWear );
\t\tfloat chip = step( 0.001, vFinish.y ) * smoothstep( chipAt, chipAt + 0.05, wear.g );
\t\t// Round each chip the primer shows as a darker rim.
\t\tpaint *= 1.0 - 0.35 * step( 0.001, vFinish.y ) * smoothstep( chipAt - 0.09, chipAt, wear.g );
\t\tvec3 surface = mix( paint, uSteel * ( 0.8 + 0.4 * wear.a ), chip );
\t\tgloss = mix( gloss, 0.55, chip );
\t\t// Bare steel polishes where it rubs.
\t\tfloat rub = ( 1.0 - step( 0.001, vFinish.y ) ) * vWear.x;
\t\tsurface *= 1.0 + 0.35 * rub;
\t\tgloss = min( 1.0, gloss + 0.3 * rub * wear.g );
\t\t// Rust starts in the chips and runs down from them.
\t\tfloat rust = vFinish.w * ( 0.25 + 0.75 * uWear ) * smoothstep( 0.55, 0.85, broad.b * 0.55 + wear.g * 0.45 + 0.12 * uWear );
\t\tsurface = mix( surface, uRust * ( 0.7 + 0.6 * wear.r ), rust );
\t\t// Grime: in the broad blotches, in runs down the sides, and on whatever faces down.
\t\tfloat side = 1.0 - abs( vNormalW.y );
\t\tfloat grime = vFinish.z * ( 0.4 + 0.6 * uWear ) * clamp( smoothstep( 0.45, 0.8, broad.r ) * 0.7 + side * smoothstep( 0.55, 0.8, wear.b ) * 0.6 + max( 0.0, -vNormalW.y ) * 0.4, 0.0, 1.0 );
\t\tsurface = mix( surface, uGrime, grime );
\t\tgloss *= 1.0 - 0.7 * max( grime, rust );
\t\t// Dried mud: spatter and runs, heaviest where the part gets splashed.
\t\tfloat mudAt = 0.95 - 0.8 * vWear.z;
\t\tfloat mud = step( 0.001, vWear.z ) * smoothstep( mudAt, mudAt + 0.1, wear.b * 0.35 + wear.r * 0.35 + wear.g * 0.3 );
\t\tsurface = mix( surface, uMud * ( 0.7 + 0.6 * wear.a ), mud * 0.8 );
\t\tgloss *= 1.0 - 0.85 * mud;
\t\tsurface *= 1.0 - vWear.y;
\t\tfloat snow = uSnow * smoothstep( 0.55, 0.85, vNormalW.y ) * step( 0.25, wear.r );
\t\t// The material's own colour is a gain on the lot (rig.ts brightens the lease's machines with it at night).
\t\tdiffuseColor.rgb = diffuse * mix( surface, uSnowColour, snow );
\t\tgloss *= ( 1.0 - snow ) * ( 1.0 - vWear.y );
\t}`;

/** Steel and wet paint mirror the sky above and the ground below, more at a glancing angle, and glint in the sun. */
const SHINE = `{
\t\tvec3 look = normalize( vAtW - cameraPosition );
\t\tvec3 up = normalize( vNormalW ) * ( gl_FrontFacing ? 1.0 : -1.0 );
\t\tvec3 mirrored = reflect( look, up );
\t\tvec3 seen = mix( uGround, uSky, smoothstep( -0.25, 0.35, mirrored.y ) );
\t\tfloat rim = pow( 1.0 - max( 0.0, -dot( look, up ) ), 4.0 );
\t\tvec3 tint = mix( vec3( 1.0 ), diffuseColor.rgb, 0.35 );
\t\toutgoingLight += seen * tint * gloss * gloss * ( 0.45 + 0.55 * rim );
\t\t// Off the rig floor the lease floods light it, mostly from above.
\t\tfloat lease = max( smoothstep( 0.0, 0.4, max( abs( vAtW.x ), abs( vAtW.z ) ) - uFloorHalf ), step( vAtW.y, -0.3 ) );
\t\toutgoingLight += diffuseColor.rgb * uFloods * lease * ( 0.55 + 0.45 * up.y );
\t\toutgoingLight += uSunColour * tint * gloss * pow( max( 0.0, dot( mirrored, uSunDir ) ), mix( 12.0, 90.0, gloss ) );
\t}
\t#include <opaque_fragment>`;

/** What lights the machines this frame, besides the scene's own lamps. */
export interface MachineLight {
  /** The sky overhead and the ground, as bright as they are now. */
  sky: THREE.Color;
  ground: THREE.Color;
  sunDir: THREE.Vector3;
  /** The sun's colour times its strength (black at night). */
  sun: THREE.Color;
  /** Snow lying, 0 to 1. */
  snow: number;
  /** The lease floods' light on what stands off the rig floor (black by day). */
  floods: THREE.Color;
  /** The mud in the system: dried splashes take its colour. */
  mud: THREE.Color;
}

export interface MachineKit {
  /**
   * The material, for plain meshes. `skinned`, `instanced` and `tinted`
   * (instanced, each with a colour) are the same one for the other kinds of
   * mesh: three.js sets a material up again each time it moves from one kind
   * to another, many times a frame when they all shared this one.
   */
  readonly material: THREE.MeshLambertMaterial;
  readonly skinned: THREE.MeshLambertMaterial;
  readonly instanced: THREE.MeshLambertMaterial;
  readonly tinted: THREE.MeshLambertMaterial;
  /** Each surface's colour, live: the rig's paint writes these (paint.ts adoptColour). */
  readonly colours: Record<Surface, THREE.Color>;
  /** Placed parts merged into one mesh (one draw call). The kit frees it. */
  mesh(parts: readonly THREE.BufferGeometry[]): THREE.Mesh;
  /** Hands the kit a shape made some other way (skinned, instanced) to free with the rest. */
  keep(shape: THREE.BufferGeometry): THREE.BufferGeometry;
  /** The rig's wear, 0 (new) to 1. */
  setWear(share: number): void;
  setLight(light: MachineLight): void;
  dispose(): void;
}

export function createMachineKit(small = false, floorHalf = render.rig.floorHalf): MachineKit {
  const size = small ? M.textureSmall : M.texture;
  const picture = new THREE.DataTexture(wearPicture(size), size, size);
  picture.wrapS = picture.wrapT = THREE.RepeatWrapping;
  picture.magFilter = THREE.LinearFilter;
  picture.minFilter = THREE.LinearMipmapLinearFilter;
  picture.generateMipmaps = true;
  picture.anisotropy = 4;
  picture.needsUpdate = true;

  const baked = kitMaterials.materials as Record<string, { colour: string }>;
  const colours = Object.fromEntries(
    // A surface wears the baked material of the same name, or a colour of its own.
    SURFACES.map((s) => {
      const spec = M.surfaces[s] as { baked?: string; colour?: string };
      return [s, new THREE.Color(spec.baked ? baked[spec.baked]!.colour : spec.colour)];
    }),
  ) as Record<Surface, THREE.Color>;
  const uniforms = {
    uPaint: { value: SURFACES.map((s) => colours[s]) },
    uFinish: { value: SURFACES.map((s) => new THREE.Vector4(M.surfaces[s].gloss, M.surfaces[s].chips, M.surfaces[s].grime, M.surfaces[s].rust)) },
    uWearMap: { value: picture },
    uWear: { value: 0 },
    uSnow: { value: 0 },
    uSteel: { value: new THREE.Color(M.bareSteel) },
    uGrime: { value: new THREE.Color(kitMaterials.grimeColour).multiplyScalar(0.5) },
    uRust: { value: new THREE.Color(render.wear.rustColour) },
    uSnowColour: { value: new THREE.Color('#eef3f8') },
    uSky: { value: new THREE.Color() },
    uGround: { value: new THREE.Color() },
    uSunDir: { value: new THREE.Vector3(0, 1, 0) },
    uSunColour: { value: new THREE.Color() },
    uFloods: { value: new THREE.Color(0, 0, 0) },
    uFloorHalf: { value: floorHalf },
    uMud: { value: new THREE.Color() },
  };
  const compile: THREE.Material['onBeforeCompile'] = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('void main() {', `varying vec2 vMachineUv;\n${VERTEX_HEAD}\n\tvMachineUv = uv;`)
      .replace('#include <project_vertex>', VERTEX_TAIL);
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', `varying vec2 vMachineUv;\nuniform sampler2D uWearMap;\n${FRAGMENT_HEAD}`)
      .replace('#include <map_fragment>', SURFACE)
      .replace('#include <opaque_fragment>', SHINE);
  };
  const material = new THREE.MeshLambertMaterial({ name: 'machine' });
  const [skinned, instanced, tinted] = [0, 1, 2].map(() => {
    const twin = new THREE.MeshLambertMaterial({ name: 'machine' });
    twin.color = material.color; // the one colour object, so a change shows on all four
    return twin;
  }) as [THREE.MeshLambertMaterial, THREE.MeshLambertMaterial, THREE.MeshLambertMaterial];
  const all = [material, skinned, instanced, tinted];
  for (const one of all) one.onBeforeCompile = compile;
  const made: THREE.BufferGeometry[] = [];

  return {
    material,
    skinned,
    instanced,
    tinted,
    colours,
    mesh(parts) {
      return new THREE.Mesh(this.keep(merge(parts)), material);
    },
    keep(shape) {
      made.push(shape);
      return shape;
    },
    setWear(share) {
      uniforms.uWear.value = Math.min(1, Math.max(0, share));
    },
    setLight(light) {
      uniforms.uSky.value.copy(light.sky);
      uniforms.uGround.value.copy(light.ground);
      uniforms.uSunDir.value.copy(light.sunDir);
      uniforms.uSunColour.value.copy(light.sun);
      uniforms.uSnow.value = light.snow;
      uniforms.uFloods.value.copy(light.floods);
      uniforms.uMud.value.copy(light.mud).multiplyScalar(1.9);
    },
    dispose() {
      for (const g of made) g.dispose();
      for (const one of all) one.dispose();
      picture.dispose();
    },
  };
}
