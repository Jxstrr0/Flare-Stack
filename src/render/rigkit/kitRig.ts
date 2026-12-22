// The Blender-built rig and lease (tools/blender/rigkit/build.py), one bake
// for each rig style, with its light baked in twice: day (the sky and a low
// winter sun) and night (the sodium floods and the lease lights). The game
// mixes them by the hour, so dawn and dusk fade from one to the other.
//
// The glb carries geometry and material names only. Every material is rebuilt
// here from src/data/rig/kit-materials.json (the same file the bake used), as
// a MeshBasicMaterial whose light comes from the bake.
//
//   - The pack lives on the studio's assets host (kit-packs.json says which
//     folder), not in the game's own files: it is several megabytes.
//   - Two kinds of mesh. rig_lm (decks, walls, the pad) takes its light from
//     the day and night lightmaps. rig_vl (the thin steel: mast lattice,
//     handrails, pipe, hoses) has its light baked into each vertex instead: day light in the colour's RGB and the floods' strength in its
//     alpha, each square-rooted to keep the darks smooth in 8 bits. Thin
//     steel would waste most of a lightmap.
//   - Grating has see-through holes (the texture's alpha).
//   - Grime: ground dirt creeps up anything standing on the pad.
//
// A lightmap holds light only, divided by its scale to fit 8 bits; three
// divides lightmaps by pi, so the scale goes back in with pi.
//
// Adapted from Lombard src/render/bakedShop.ts (17 Dec 2026).

import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import materials from '../../data/rig/kit-materials.json';
import packs from '../../data/rig/kit-packs.json';
import render from '../../data/tuning/render.json';
import { loadModel } from './pack';
import { kitSizes, type KitStyle } from './style';
import { PARTS, sortCorners, type PieceBox } from '../move/parts';

interface KitManifest {
  version: number;
  quality: 'preview' | 'full';
  lightmapSize: number;
  dayScale: number;
  nightScale: number;
  inputHash: string;
  files: {
    glb: string;
    lightmaps: Record<'day' | 'night', Partial<Record<'1k' | '2k', string>>>;
    textures: Record<string, string>;
  };
  rig: string;
  /** Scales of the vertex light on the thin steel (rig_vl). */
  vertexDayScale: number;
  vertexNightScale: number;
  triangles: number;
}

export interface BakedRig {
  group: THREE.Group;
  /**
   * The light on every baked surface this frame: `day` tints the day
   * lightmap (the sky's colour times its strength), `night` is the floods
   * (1 on, 0 off), `snow` how white the upward faces are (0 to 1), and
   * `nightTint` colours the night map (white for the floods, orange when the
   * rig burns).
   */
  setLight(day: THREE.Color, night: number, snow: number, nightTint?: THREE.Color): void;
  /** How worn the rig looks, 0 (clean) to 1 (rust and grime). */
  setWear(share: number): void;
  /**
   * The ground's season on the rig's own surfaces (src/render/season.ts):
   * `wet` breakup's mud and puddles (0 to 1), `driftM` how high snow drifts
   * against things on the pad, the wind's way across the pad (a unit x, z),
   * and `sky` the sky's colour a puddle mirrors.
   */
  setSeason(look: { wet: number; driftM: number; windX: number; windZ: number; sky: THREE.Color }): void;
  /**
   * Rig move day (src/render/move/): takes the bake apart so its parts
   * can be moved, `which` part each piece is and a matrix for each part in the
   * rig's frame; null puts it back together. A part with a `keep` shows only
   * what stands between those two heights (a section of a tall mast). Cheap to
   * call every frame.
   */
  takeApart(which: ((paint: string, box: PieceBox) => number) | null, matrices?: readonly THREE.Matrix4[], keep?: readonly (THREE.Vector2 | undefined)[]): void;
  dispose(): void;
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
uniform vec3 uOpen;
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
 * While the rig is taken apart (takeApart), every corner moves with its part.
 * Only where it is drawn changes: the light, the dirt and the snow stay as
 * they lie on it standing, so a mast on a truck looks like the same mast.
 */
const PART_HEAD = `#ifdef USE_PARTS
attribute float aPart;
uniform mat4 uParts[ ${PARTS.length} ];
uniform vec2 uKeep[ ${PARTS.length} ];
varying vec2 vKeep;
#endif
void main() {`;
const PART_MOVE = `#ifdef USE_PARTS
\tvec4 atRest = modelMatrix * vec4( transformed, 1.0 );
\tvec2 keep = uKeep[ int( aPart + 0.5 ) ];
\tvKeep = vec2( atRest.y - keep.x, keep.y - atRest.y );
\tvec4 mvPosition = viewMatrix * ( uParts[ int( aPart + 0.5 ) ] * atRest );
\tgl_Position = projectionMatrix * mvPosition;
#else
\t#include <project_vertex>
#endif`;
/** All of a part, from its lowest to its highest in the rig's frame, metres. */
const WHOLE = new THREE.Vector2(-1e3, 1e3);

/** Makes a shader's rig movable in parts, each cut off above and below what is kept of it (a tall mast rides in sections). */
function movable(shader: { vertexShader: string; fragmentShader: string }): void {
  shader.vertexShader = shader.vertexShader.replace('void main() {', PART_HEAD).replace('#include <project_vertex>', PART_MOVE);
  shader.fragmentShader = shader.fragmentShader.replace('void main() {', '#ifdef USE_PARTS\nvarying vec2 vKeep;\n#endif\nvoid main() {\n#ifdef USE_PARTS\n\tif ( min( vKeep.x, vKeep.y ) < 0.0 ) discard;\n#endif');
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
    uParts: { value: PARTS.map(() => new THREE.Matrix4()) },
    uKeep: { value: PARTS.map(() => WHOLE.clone()) },
    uOpen: { value: new THREE.Color(0, 0, 0) },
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
      m.onBeforeCompile = (shader) => {
        shader.uniforms.uParts = shared.uParts;
        shader.uniforms.uKeep = shared.uKeep;
        movable(shader);
      };
      m.customProgramCacheKey = () => 'flarestack-kit-lamp';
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
      movable(shader);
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
          `vec3 lmDay = texture2D( lightMap, vLightMapUv ).rgb;
\t\t#ifdef USE_PARTS
\t\t\t// Ground that something stood on till the rig moved was baked in the dark: light it like the open pad.
\t\t\tlmDay = mix( lmDay, max( lmDay, uOpen * 0.85 ), padSurface * ( 1.0 - smoothstep( 0.02, 0.4, lmDay.g / max( 0.01, uOpen.g ) ) ) );
\t\t#endif
\t\tlmDay *= uDay;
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

  /** The day light on open pad, well clear of everything: what the ground under a part takes once it has gone. */
  function openLight(): void {
    const pad = meshes.find((m) => (m.material as THREE.Material).name === 'pad');
    const g = pad?.geometry;
    const uv = g?.getAttribute('uv1');
    if (!pad || !g?.index || !uv) return;
    const at = g.getAttribute('position');
    const want = new THREE.Vector3(kitSizes(style).padHalf * 0.25, ground, kitSizes(style).padHalf * 0.9);
    const [mid, v] = [new THREE.Vector3(), new THREE.Vector3()];
    let near = Infinity;
    let spot: [number, number] = [0, 0];
    for (let i = 0; i < g.index.count; i += 3) {
      const three = [0, 1, 2].map((k) => g.index!.getX(i + k));
      mid.set(0, 0, 0);
      for (const c of three) mid.add(v.fromBufferAttribute(at, c));
      const far = mid.divideScalar(3).applyMatrix4(pad.matrixWorld).distanceTo(want);
      if (far >= near) continue;
      near = far;
      spot = [three.reduce((s, c) => s + uv.getX(c) / 3, 0), three.reduce((s, c) => s + uv.getY(c) / 3, 0)];
    }
    const one = document.createElement('canvas');
    one.width = one.height = 1;
    const draw = one.getContext('2d');
    const image = day.image as HTMLImageElement;
    draw?.drawImage(image, -Math.floor(spot[0] * image.width), -Math.floor(spot[1] * image.height));
    const [r = 0, gr = 0, b = 0] = draw?.getImageData(0, 0, 1, 1).data ?? [];
    shared.uOpen.value.setRGB(r / 255, gr / 255, b / 255, THREE.SRGBColorSpace);
  }

  /** Sorts every corner into its part, once, the first time the rig moves. */
  let sorted = false;
  function takeApart(which: ((paint: string, box: PieceBox) => number) | null, matrices: readonly THREE.Matrix4[] = [], keep: readonly (THREE.Vector2 | undefined)[] = []): void {
    if (which && !sorted) {
      sorted = true;
      openLight();
      for (const mesh of meshes) {
        const g = mesh.geometry;
        const paint = (mesh.material as THREE.Material).name;
        const index = g.index!;
        g.setAttribute('aPart', new THREE.BufferAttribute(sortCorners(g.getAttribute('position'), index.array, mesh.matrixWorld, (box) => which(paint, box)), 1));
      }
    }
    matrices.forEach((m, i) => {
      shared.uParts.value[i]?.copy(m);
      shared.uKeep.value[i]?.copy(keep[i] ?? WHOLE);
    });
    if (apart === !!which) return;
    apart = !!which;
    // In pieces it can be anywhere: no leaving out what stands out of view (inview.ts).
    group.userData.drawAll = apart;
    for (const mesh of meshes) mesh.frustumCulled = !apart;
    for (const m of made.values()) {
      m.defines = apart ? { ...m.defines, USE_PARTS: '' } : {};
      m.needsUpdate = true;
    }
  }
  let apart = false;

  return {
    group,
    takeApart,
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
