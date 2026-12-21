// The rig and crew models, unpacked from the small files they travel in.
//
// The assets host sends a .glb as it is, about 4 MB for a rig, and the page
// security policy blocks the usual model compressors (they build code at run
// time). So scripts/rigkit-pack.mjs writes a .glbz: an ordinary glb, gzipped,
// with its corner numbers and positions stored as the step from the one before
// (small repeating steps squeeze far better than big changing numbers). The
// steps are added back up here, which gives the same glb bit for bit at about
// a sixth of the download.
//
// Older packs are plain .glb files and load as they are.

import type { GLTF, GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

/** The whole-number types a glb can hold, by glTF's own type codes. */
const INTS = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array } as const;
const PARTS: Record<string, number> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };

interface GltfJson {
  asset: { extras?: { steps?: number[] } };
  accessors: { bufferView: number; byteOffset?: number; componentType: number; count: number; type: string }[];
  bufferViews: { byteOffset?: number; byteStride?: number }[];
}

/** Adds the stored steps back up, in place: `asset.extras.steps` lists the accessors kept that way. */
export function addSteps(glb: ArrayBuffer): ArrayBuffer {
  // A glb is a 12-byte header, then the JSON chunk and the binary chunk, each
  // with an 8-byte header of its own.
  const jsonLength = new DataView(glb).getUint32(12, true);
  const json = JSON.parse(new TextDecoder().decode(new Uint8Array(glb, 20, jsonLength))) as GltfJson;
  const binary = 20 + jsonLength + 8;
  for (const i of json.asset.extras?.steps ?? []) {
    const a = json.accessors[i]!;
    const view = json.bufferViews[a.bufferView]!;
    const Ints = INTS[a.componentType as keyof typeof INTS];
    const parts = PARTS[a.type]!;
    const from = binary + (view.byteOffset ?? 0) + (a.byteOffset ?? 0);
    const stride = (view.byteStride ?? parts * Ints.BYTES_PER_ELEMENT) / Ints.BYTES_PER_ELEMENT;
    const values = new Ints(glb, from, (a.count - 1) * stride + parts);
    for (let n = stride; n < values.length; n += stride) {
      // Whole-number arrays wrap round by themselves, as the packer's did.
      for (let p = 0; p < parts; p++) values[n + p]! += values[n + p - stride]!;
    }
  }
  return glb;
}

/** Unzips with the browser's own unzipper, or fflate on a phone too old to have one. */
async function gunzip(res: Response): Promise<ArrayBuffer> {
  if ('DecompressionStream' in window && res.body) {
    return new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  }
  const { gunzipSync } = await import('fflate');
  return gunzipSync(new Uint8Array(await res.arrayBuffer())).buffer as ArrayBuffer;
}

/** Loads a model from a rig v2 pack: a packed .glbz, or an older plain .glb. */
export async function loadModel(loader: GLTFLoader, url: string): Promise<GLTF> {
  if (!url.endsWith('.glbz')) return loader.loadAsync(url);
  const res = await fetch(url, { mode: 'cors' });
  if (!res.ok) throw new Error(`no model at ${url} (${res.status})`);
  return loader.parseAsync(addSteps(await gunzip(res)), '');
}
