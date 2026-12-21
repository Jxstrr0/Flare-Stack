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
const SITE = render.site;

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
 * Keeps the triangles of a mesh that `keep` says yes to (by their middle, in
 * the rig's frame): a new index over the same vertices, so it costs no memory
 * to speak of and can be swapped back.
 */
function sift(mesh: THREE.Mesh, keep: (x: number, y: number, z: number) => boolean): THREE.BufferAttribute {
  const index = mesh.geometry.index!;
  const at = mesh.geometry.getAttribute('position');
  const v = new THREE.Vector3();
  const mid = new THREE.Vector3();
  const kept: number[] = [];
  for (let i = 0; i < index.count; i += 3) {
    mid.set(0, 0, 0);
    for (let k = 0; k < 3; k++) mid.add(v.fromBufferAttribute(at, index.getX(i + k)));
    mid.multiplyScalar(1 / 3).applyMatrix4(mesh.matrixWorld);
    if (keep(mid.x, mid.y, mid.z)) kept.push(index.getX(i), index.getX(i + 1), index.getX(i + 2));
  }
  return new THREE.BufferAttribute(new (index.array.constructor as Uint32ArrayConstructor)(kept), 1);
}

/** Loads a style's bake (src/render/rigkit/style.ts picks the style for a rig). */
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
      ...(spec.kind === 'grating' ? { alphaTest: 0.5 } : {}),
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
  const meshes: THREE.Mesh[] = [];
  group.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) meshes.push(o as THREE.Mesh);
  });

  // Baked parts the game leaves out for now, by who asked: each test says
  // which triangles go (by material name and middle). Every mesh keeps its
  // whole index, so a part comes back when nobody leaves it out any more.
  const whole = new Map<THREE.Mesh, THREE.BufferAttribute>();
  const leftOut = new Map<string, LeaveOut>();
  function leaveOut(who: string, out: LeaveOut | null): void {
    if (out) leftOut.set(who, out);
    else if (!leftOut.delete(who)) return;
    const tests = [...leftOut.values()];
    for (const mesh of meshes) {
      const index = whole.get(mesh) ?? mesh.geometry.index;
      if (!index) continue;
      whole.set(mesh, index);
      mesh.geometry.setIndex(index);
      const name = (mesh.material as THREE.Material).name;
      let thin = false;
      for (let node: THREE.Object3D | null = mesh; node; node = node.parent) if (node.name.startsWith('rig_vl')) thin = true;
      if (tests.length > 0) mesh.geometry.setIndex(sift(mesh, (x, y, z) => !tests.some((t) => t(name, x, y, z, thin))));
    }
  }

  // Offshore the lease's own things go (setSite): the berm, the road and
  // power poles out past the pad, and the mast's guy wires, which run out
  // along the pad's diagonals to anchors at guyM. The pad and the timber
  // mats take steel deck paint, keeping their baked light.
  const landPaint = new Map<THREE.MeshBasicMaterial, { colour: THREE.Color; map: THREE.Texture | null }>();
  const deckMap = detail.get('floor')?.clone() ?? null;
  if (deckMap) {
    deckMap.repeat.setScalar(specs.pad!.tile! / specs.deck!.tile!);
    owned.push(deckMap);
  }
  const mastLeg = kitSizes(style).mastBaseHalf + 0.6;
  const ashore: LeaveOut = (name, x, y, z, thin) => {
    if (name === 'berm') return true;
    const half = kitSizes(style).padHalf;
    if (Math.abs(x) > half || z > half) return true;
    const guy = Math.abs(Math.abs(x) - Math.abs(z));
    if (thin && name === 'dark' && guy < 0.12 && Math.abs(x) > 1.5 && Math.abs(x) < SITE.guyM + 0.5 && y < kitSizes(style).mastHeight) return true;
    if (name === 'steelDark' && guy < 0.5 && Math.abs(Math.abs(x) - SITE.guyM) < 0.5 && Math.abs(x) > mastLeg) return true;
    return false;
  };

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
    setSite(offshore) {
      leaveOut('site', offshore ? ashore : null);
      for (const m of made.values()) {
        if (!(m instanceof THREE.MeshBasicMaterial) || (m.name !== 'pad' && m.name !== 'mats')) continue;
        const land = landPaint.get(m) ?? { colour: m.color.clone(), map: m.map };
        landPaint.set(m, land);
        m.map = offshore ? deckMap : land.map;
        if (offshore) m.color.set(m.name === 'pad' ? SITE.deckColour : SITE.skidColour).multiplyScalar(1 / grey);
        else m.color.copy(land.colour);
        m.needsUpdate = true;
      }
    },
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
