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
import type { BakedRig, RigManifest } from '../bakedRig';
import { kitSizes, type KitStyle } from './style';

export interface KitManifest extends RigManifest {
  rig: string;
  /** Scales of the vertex light on the thin steel (rig_vl). */
  vertexDayScale: number;
  vertexNightScale: number;
  triangles: number;
}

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
varying float vUp;
varying float vHeight;
void main() {`;

/** Snow on faces that look up, and ground dirt on the lowest metre. */
const SURFACE = `
\tdiffuseColor.rgb = mix( diffuseColor.rgb, uGrimeColour, uGrime * ( 1.0 - smoothstep( 0.05, 1.1, vHeight ) ) );
\tdiffuseColor.rgb = mix( diffuseColor.rgb, uSnowColour, uSnow * uSnowable * smoothstep( 0.55, 0.85, vUp ) );`;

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
    gltfLoader.loadAsync(`${pack}${manifest.files.glb}`),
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
        .replace('void main() {', `varying float vUp;\nvarying float vHeight;\nvoid main() {`)
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>\n\tvUp = normalize( mat3( modelMatrix ) * normal ).y;\n\tvHeight = ( modelMatrix * vec4( position, 1.0 ) ).y - (${ground.toFixed(3)});`,
        );
      let frag = shader.fragmentShader.replace('void main() {', FRAGMENT_HEAD);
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
    dispose: () => {
      for (const d of owned) d.dispose();
    },
  };
}
