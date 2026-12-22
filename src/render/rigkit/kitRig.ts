// Rig v2: the rig kit bake (tools/blender/rigkit/build.py), shown in place
// of the first baked rig (bakedRig.ts). It has been the default since
// 19 Dec 2026 (Kelbo, after his phone test); ?rig=v1 brings back the first rig.
// It gives rig.ts the same BakedRig as the first rig, so the moving parts,
// weather and lights work on it unchanged.
//
// Based on bakedRig.ts in this repo. What is new:
//
//   - The pack lives on the studio's assets host (kit-packs.json says which
//     folder), not in the game's own files: it is several megabytes.
//   - Two kinds of mesh. rig_lm (decks, walls, the pad) takes its light from
//     the day and night lightmaps, as before. rig_vl (the thin steel: mast
//     lattice, handrails, pipe, hoses) has its light baked into each vertex
//     instead: day light in the colour's RGB and the floods' strength in its
//     alpha, each square-rooted to keep the darks smooth in 8 bits. Thin
//     steel would waste most of a lightmap.
//   - Grating has see-through holes (the texture's alpha).
//   - Grime: ground dirt creeps up anything standing on the pad.
//
// A lightmap holds light only, divided by its scale to fit 8 bits; three
// divides lightmaps by pi, so the scale goes back in with pi.

import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import materials from '../../data/rig/kit-materials.json';
import packs from '../../data/rig/kit-packs.json';
import render from '../../data/tuning/render.json';
import type { BakedRig, LeaveOut, RigManifest } from '../bakedRig';
import { hideBaked } from './hide';
import { derrickPath } from './kitCrew';
import { loadModel } from './pack';
import { kitSizes, type KitStyle } from './style';

export interface KitManifest extends RigManifest {
  rig: string;
  /** Scales of the vertex light on the thin steel (rig_vl). */
  vertexDayScale: number;
  vertexNightScale: number;
  triangles: number;
}

const seasonTuning = render.season;

type Spec = {
  colour: string;
  kind: string;
  texture?: string;
  colourTexture?: boolean;
  tile?: number;
  snow: number;
  grime: number;
};

/** True unless the address asks for the first rig (?rig=v1): rig v2 is the default. */
export function useKit(search: string = typeof location === 'undefined' ? '' : location.search): boolean {
  return new URLSearchParams(search).get('rig') !== 'v1';
}

/** Where a rig's pack lives (the folder ends in a slash). */
export function packUrl(rig: KitStyle = 'single'): string {
  const folder = (packs.packs as Partial<Record<KitStyle, string>>)[rig] ?? packs.packs.single;
  return `${packs.base}${folder}/`;
}

const FRAGMENT_HEAD = `uniform vec3 uDay;
uniform float uNight;
uniform vec3 uNightTint;
uniform vec3 uNightColour;
uniform sampler2D uNightMap;
uniform float uSnow;
uniform float uSnowable;
uniform vec3 uSnowColour;
uniform float uGrime;
uniform vec3 uGrimeColour;
uniform float uWet;
uniform float uDrift;
uniform vec2 uWind;
uniform vec3 uMudColour;
uniform vec3 uPuddle;
uniform vec3 uPuddleSky;
uniform float uWear;
uniform vec3 uRustColour;
varying float vUp;
varying float vHeight;
varying vec3 vWorld;
varying vec3 vNormalW;
float seasonHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float seasonNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(seasonHash(i), seasonHash(i + vec2(1.0, 0.0)), u.x), mix(seasonHash(i + vec2(0.0, 1.0)), seasonHash(i + vec2(1.0, 1.0)), u.x), u.y);
}
void main() {`;

/**
 * Snow on faces that look up, and ground dirt on the lowest metre. Then the
 * seasons (src/render/season.ts): in spring breakup the pad goes dark and
 * muddy with puddles in its low spots and mud splashes up everything
 * standing on it; in winter snow drifts up the faces into the wind. Only the
 * ground's own surfaces (pad and berm: snow 1 in kit-materials.json) take
 * puddles. Last, wear (the rig's wells since it was last fitted out, from
 * render.json `wear`): the ground dirt climbs higher and rust blooms in
 * patches and streaks on the steel; a new rig or new kit is clean. The
 * branches are on uniforms, so a dry summer day on a clean rig pays nothing.
 */
const SURFACE = `
\tdiffuseColor.rgb = mix( diffuseColor.rgb, uGrimeColour, uGrime * ( 1.0 - smoothstep( 0.05, 1.1, vHeight ) ) );
\tdiffuseColor.rgb = mix( diffuseColor.rgb, uSnowColour, uSnow * uSnowable * smoothstep( 0.55, 0.85, vUp ) );
\tfloat puddle = 0.0;
\tfloat padSurface = step( 0.95, uSnowable );
\tif ( uWet > 0.0 ) {
\t\tfloat splash = ( 1.0 - padSurface ) * ( 1.0 - smoothstep( 0.0, 0.2 + 0.4 * uWet, vHeight ) );
\t\tdiffuseColor.rgb = mix( diffuseColor.rgb, uMudColour, uWet * max( splash * 0.75, padSurface * 0.8 ) );
\t\tfloat pn = seasonNoise( vWorld.xz * 0.16 ) * 0.65 + seasonNoise( vWorld.xz * 0.8 ) * 0.35;
\t\tpuddle = padSurface * smoothstep( 0.8, 0.95, vUp ) * smoothstep( 0.7, 0.73, pn + ( 1.0 - uWet ) * 0.4 );
\t\tdiffuseColor.rgb = mix( diffuseColor.rgb, uPuddle, puddle );
\t}
\tif ( uDrift > 0.0 ) {
\t\tvec2 across = vNormalW.xz / max( 1e-3, length( vNormalW.xz ) );
\t\tfloat facing = clamp( -dot( across, uWind ), 0.0, 1.0 );
\t\tfloat top = uDrift * ( 0.45 + 0.55 * facing ) * ( 0.6 + 0.8 * seasonNoise( vWorld.xz * 1.3 + vWorld.y ) );
\t\tfloat drift = ( 1.0 - smoothstep( top - 0.1, top, vHeight ) ) * ( 1.0 - smoothstep( 0.55, 0.85, vUp ) ) * step( 0.01, uSnowable );
\t\tdiffuseColor.rgb = mix( diffuseColor.rgb, uSnowColour, drift );
\t}
\tif ( uWear > 0.0 && uGrime > 0.0 ) {
\t\tfloat steel = 1.0 - padSurface;
\t\tdiffuseColor.rgb = mix( diffuseColor.rgb, uGrimeColour, uWear * uGrime * 0.7 * ( 1.0 - smoothstep( 0.05, 1.1 + uWear * 2.4, vHeight ) ) );
\t\tfloat blotch = seasonNoise( vWorld.xz * 2.2 + vWorld.y * 1.5 ) * 0.55 + seasonNoise( vWorld.xy * 6.0 + vWorld.z * 3.0 ) * 0.45;
\t\tfloat streak = seasonNoise( vec2( ( vWorld.x + vWorld.z ) * 6.0, vWorld.y * 0.25 ) );
\t\tfloat edge = 0.85 - uWear * 0.4;
\t\tfloat rust = steel * smoothstep( edge - 0.15, edge + 0.15, blotch * 0.65 + streak * 0.35 ) * ( 0.3 + 0.4 * uWear );
\t\tdiffuseColor.rgb = mix( diffuseColor.rgb, uRustColour, rust );
\t}`;

/** A puddle mirrors the sky a little, whatever light falls on the pad. */
const PUDDLE_SHINE = `#include <envmap_fragment>
\toutgoingLight = mix( outgoingLight, uPuddleSky, puddle * 0.35 );`;

/**
 * The triangles of a mesh whose middle passes `keep` (the middle in the rig's
 * frame): a new index over the same vertices, or the whole one if they all do.
 */
function sift(mesh: THREE.Mesh, index: THREE.BufferAttribute, keep: (x: number, y: number, z: number) => boolean): THREE.BufferAttribute {
  const at = mesh.geometry.getAttribute('position');
  const v = new THREE.Vector3();
  const mid = new THREE.Vector3();
  const kept = index.array.slice();
  let n = 0;
  for (let i = 0; i < index.count; i += 3) {
    mid.set(0, 0, 0);
    for (let k = 0; k < 3; k++) mid.add(v.fromBufferAttribute(at, index.getX(i + k)));
    mid.multiplyScalar(1 / 3).applyMatrix4(mesh.matrixWorld);
    if (keep(mid.x, mid.y, mid.z)) for (let k = 0; k < 3; k++) kept[n++] = index.getX(i + k);
  }
  return n === index.count ? index : new THREE.BufferAttribute(kept.slice(0, n), 1);
}

/** Loads a style's bake (src/render/rigkit/style.ts picks the style for a rig). */
/**
 * Makes way for the derrickhand (kitCrew.ts), until the next bake does
 * (tools/blender/rigkit/): turns the ladder's safety cage round to go behind
 * them, opens the handrail beside their stand, and lays a plank of `grating`
 * outside the mast from the ladder to it.
 */
function openBoard(group: THREE.Group, style: KitStyle, grating: THREE.Material): THREE.BufferGeometry {
  const { points, ladder: foot, boardY, half } = derrickPath(style);
  const [ladderX, , ladderZ] = points[foot]!;
  const plankZ = points[foot + 2]![2];
  hideBaked(group, ['rail'], (_, x, y, z) => Math.abs(x + 0.38) < 0.06 && y > boardY && y < boardY + 1.3 && z < -half && z > -half - 0.85);
  // The bake drew each hoop from the rungs outward the wrong way: mirror it in its own depth (cageM), and end it at the board.
  const { cageM, reachM } = render.crew.derrickhand;
  const rungs = ladderX - reachM;
  const v = new THREE.Vector3();
  const back = new THREE.Matrix4();
  group.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || (mesh.material as THREE.Material).name !== 'rail') return;
    const at = mesh.geometry.getAttribute('position');
    back.copy(mesh.matrixWorld).invert();
    for (let i = 0; i < at.count; i++) {
      v.fromBufferAttribute(at, i).applyMatrix4(mesh.matrixWorld);
      const aside = Math.abs(v.z - ladderZ);
      const depth = v.x - rungs;
      const ladder = aside > 0.215 && depth < 0.035;
      if (ladder || aside > 0.4 || depth < -0.03 || depth > cageM / 2 + 0.05 || v.y < 2 || v.y > boardY + 1.25) continue;
      v.x = rungs + cageM - depth;
      v.y = Math.min(v.y, boardY);
      v.applyMatrix4(back);
      at.setXYZ(i, v.x, v.y, v.z);
    }
    at.needsUpdate = true;
  });
  const from = ladderX - reachM + cageM;
  const to = -0.36;
  const plank = new THREE.BoxGeometry(to - from, 0.04, 0.6);
  const uv = plank.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (to - from) * 2, uv.getY(i) * 1.2);
  // Lit like the thin steel round it: day in the colour, the floods in its alpha.
  plank.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(uv.count * 4).fill(0.6), 4));
  const mesh = new THREE.Mesh(plank, grating);
  mesh.position.set((from + to) / 2, boardY + 0.01, plankZ);
  group.add(mesh);
  mesh.updateMatrixWorld(true);
  return plank;
}

export async function loadKitRig(renderer: THREE.WebGLRenderer, small: boolean, style: KitStyle = 'single'): Promise<BakedRig> {
  const pack = packUrl(style);
  const res = await fetch(`${pack}rig.json`, { mode: 'cors' });
  if (!res.ok) throw new Error(`no rig v2 pack (${res.status})`);
  const manifest = (await res.json()) as KitManifest;
  const pick = (m: Partial<Record<'1k' | '2k', string>>): string => (small ? (m['1k'] ?? m['2k']) : (m['2k'] ?? m['1k'])) ?? '';
  const ground = -kitSizes(style).floorHeight;

  const gltfLoader = new GLTFLoader();
  const images = new THREE.TextureLoader();
  images.setCrossOrigin('anonymous');
  const owned: { dispose(): void }[] = [];
  const textureNames = Object.keys(manifest.files.textures);
  const [gltf, day, night, ...surfaces] = await Promise.all([
    loadModel(gltfLoader, `${pack}${manifest.files.glb}`),
    images.loadAsync(`${pack}${pick(manifest.files.lightmaps.day)}`),
    images.loadAsync(`${pack}${pick(manifest.files.lightmaps.night)}`),
    ...textureNames.map((n) => images.loadAsync(`${pack}${manifest.files.textures[n]}`)),
  ]);
  for (const lm of [day, night]) {
    lm.channel = 1;
    lm.flipY = false;
    lm.colorSpace = THREE.SRGBColorSpace;
    owned.push(lm);
  }
  const detail = new Map<string, THREE.Texture>();
  textureNames.forEach((n, i) => {
    const t = surfaces[i]!;
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
    detail.set(n, t);
    owned.push(t);
  });

  // Uniforms shared by every material, so one update relights the lot.
  const shared = {
    uDay: { value: new THREE.Color(1, 1, 1) },
    uNight: { value: 0 },
    uNightTint: { value: new THREE.Color(1, 1, 1) },
    uNightColour: { value: new THREE.Color(materials.vertexNightColour) },
    uNightMap: { value: night },
    uSnow: { value: 0 },
    uSnowColour: { value: new THREE.Color('#eef3f8') },
    uGrimeColour: { value: new THREE.Color(materials.grimeColour) },
    uWet: { value: 0 },
    uDrift: { value: 0 },
    uWind: { value: new THREE.Vector2(1, 0) },
    uMudColour: { value: new THREE.Color(seasonTuning.mudColour) },
    uPuddle: { value: new THREE.Color(seasonTuning.puddle) },
    uPuddleSky: { value: new THREE.Color() },
    uWear: { value: 0 },
    uRustColour: { value: new THREE.Color(render.wear.rustColour) },
  };
  const grey = new THREE.Color().setScalar(materials.textureGrey).convertSRGBToLinear().r;
  const specs = materials.materials as Record<string, Spec>;
  const made = new Map<string, THREE.Material>();
  const lampMaterials: THREE.MeshBasicMaterial[] = [];
  const nightOverDay = manifest.nightScale / manifest.dayScale;

  const build = (name: string, vertexLight: boolean): THREE.Material => {
    const spec = specs[name];
    if (!spec) return new THREE.MeshBasicMaterial({ color: 0xff00ff });
    if (spec.kind === 'lamp') {
      const m = new THREE.MeshBasicMaterial({ name, color: new THREE.Color(spec.colour), fog: false });
      m.userData.on = new THREE.Color(spec.colour);
      // The flare's pilot burns day and night; the rest follow the floods.
      m.userData.always = name === 'flare';
      lampMaterials.push(m);
      return m;
    }
    const map = spec.texture ? detail.get(spec.texture) : undefined;
    const colour = new THREE.Color(spec.colour);
    if (map && !spec.colourTexture) colour.multiplyScalar(1 / grey);
    const m = new THREE.MeshBasicMaterial({
      name,
      color: colour,
      ...(map ? { map } : {}),
      ...(spec.kind === 'grating' ? { alphaTest: 0.25 } : {}),
      ...(vertexLight ? { vertexColors: true } : { lightMap: day, lightMapIntensity: Math.PI * manifest.dayScale }),
    });
    const perMaterial = { uSnowable: { value: spec.snow }, uGrime: { value: spec.grime } };
    m.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, shared, perMaterial);
      shader.vertexShader = shader.vertexShader
        .replace('void main() {', `varying float vUp;\nvarying float vHeight;\nvarying vec3 vWorld;\nvarying vec3 vNormalW;\nvoid main() {`)
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>\n\tvNormalW = normalize( mat3( modelMatrix ) * normal );\n\tvUp = vNormalW.y;\n\tvWorld = ( modelMatrix * vec4( position, 1.0 ) ).xyz;\n\tvHeight = vWorld.y - (${ground.toFixed(3)});`,
        );
      let frag = shader.fragmentShader.replace('void main() {', FRAGMENT_HEAD).replace('#include <envmap_fragment>', PUDDLE_SHINE);
      if (vertexLight) {
        // The vertex colour is light, not paint: keep it out of the colour.
        frag = frag
          .replace('#include <color_fragment>', SURFACE)
          .replace(
            'reflectedLight.indirectDiffuse += vec3( 1.0 );',
            `reflectedLight.indirectDiffuse += vColor.rgb * vColor.rgb * uDay * ${manifest.vertexDayScale.toFixed(4)}
\t\t\t+ uNightColour * uNightTint * ( vColor.a * vColor.a * uNight * ${manifest.vertexNightScale.toFixed(4)} );`,
          );
      } else {
        frag = frag.replace('#include <color_fragment>', `#include <color_fragment>${SURFACE}`).replace(
          'vec4 lightMapTexel = texture2D( lightMap, vLightMapUv );\n\t\treflectedLight.indirectDiffuse += lightMapTexel.rgb * lightMapIntensity * RECIPROCAL_PI;',
          `vec3 lmDay = texture2D( lightMap, vLightMapUv ).rgb * uDay;
\t\tvec3 lmNight = texture2D( uNightMap, vLightMapUv ).rgb * uNightTint * uNight * ${nightOverDay.toFixed(4)};
\t\treflectedLight.indirectDiffuse += ( lmDay + lmNight ) * lightMapIntensity * RECIPROCAL_PI;`,
        );
      }
      shader.fragmentShader = frag;
    };
    m.customProgramCacheKey = () => (vertexLight ? 'flarestack-kit-vl' : 'flarestack-kit-lm');
    return m;
  };

  const group = gltf.scene;
  group.name = 'kit-rig';
  group.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    // Primitives of one glTF mesh come in as children of its node.
    let vertexLight = false;
    for (let node: THREE.Object3D | null = mesh; node; node = node.parent) if (node.name.startsWith('rig_vl')) vertexLight = true;
    const src = mesh.material as THREE.Material;
    const key = `${src.name}|${vertexLight ? 'vl' : 'lm'}`;
    let mat = made.get(key);
    if (!mat) {
      mat = build(src.name, vertexLight);
      made.set(key, mat);
      owned.push(mat);
    }
    src.dispose();
    mesh.material = mat;
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    owned.push(mesh.geometry);
  });
  group.updateMatrixWorld(true);
  const plankPaint = made.get('grating|vl') ?? build('grating', true);
  owned.push(plankPaint, openBoard(group, style, plankPaint));
  const meshes: THREE.Mesh[] = [];
  group.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) meshes.push(o as THREE.Mesh);
  });

  // Baked parts the game leaves out for now, by who asked: each test says
  // which triangles go. Every mesh keeps its whole index, so a part comes
  // back when nobody leaves it out any more.
  const whole = new Map<THREE.Mesh, THREE.BufferAttribute>();
  const leftOut = new Map<string, LeaveOut>();
  function leaveOut(who: string, out: LeaveOut | null): void {
    if (out) leftOut.set(who, out);
    else if (!leftOut.delete(who)) return;
    const tests = [...leftOut.values()];
    for (const mesh of meshes) {
      // Thin steel only: the legs, the floor and the rest are most of the triangles.
      let thin = false;
      for (let node: THREE.Object3D | null = mesh; node; node = node.parent) if (node.name.startsWith('rig_vl')) thin = true;
      const index = whole.get(mesh) ?? mesh.geometry.index;
      if (!index || !thin) continue;
      whole.set(mesh, index);
      const name = (mesh.material as THREE.Material).name;
      mesh.geometry.setIndex(tests.length > 0 ? sift(mesh, index, (x, y, z) => !tests.some((t) => t(name, x, y, z))) : index);
    }
  }

  return {
    group,
    manifest,
    setLight(dayColour, nightLevel, snow, nightTint) {
      shared.uDay.value.copy(dayColour);
      if (nightTint) shared.uNightTint.value.copy(nightTint);
      else shared.uNightTint.value.setRGB(1, 1, 1);
      shared.uNight.value = nightLevel;
      shared.uSnow.value = snow;
      // The lenses and windows glow with the floods on and go dark with them off.
      for (const m of lampMaterials) {
        const level = m.userData.always ? 1 : 0.12 + 0.88 * Math.min(1, nightLevel);
        m.color.copy(m.userData.on as THREE.Color).multiplyScalar(level);
      }
    },
    leaveOut,
    setWear(share) {
      shared.uWear.value = Math.min(1, Math.max(0, share));
    },
    setSeason(look) {
      shared.uWet.value = look.wet;
      shared.uDrift.value = look.driftM;
      shared.uWind.value.set(look.windX, look.windZ);
      shared.uPuddleSky.value.copy(look.sky).multiplyScalar(seasonTuning.puddleSky);
    },
    dispose: () => {
      for (const d of owned) d.dispose();
    },
  };
}
