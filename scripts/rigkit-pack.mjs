// Packs a rig kit bake (tools/blender/rigkit/build.py, rig v2) for the
// studio's assets host:
//
//   <in>/rig_raw.glb    -> rig.glbz (quantized meshes, zipped; the thin steel
//                          keeps its baked vertex light as an 8-bit colour)
//   <in>/day.png        -> day-2k.jpg and day-1k.jpg
//   <in>/night.png      -> night-2k.jpg and night-1k.jpg
//   kit-materials.json  -> its textures (512 px detail maps), copied as they are
//                          into textures-<hash>/, one folder every rig shares
//   <in>/rig_bake.json  -> rig.json, the manifest the game reads
//
// Unlike the first rig (scripts/rig-pack.mjs), this pack is too big for the
// game's own folder, so it goes to the assets host
// (https://assets.longlight.games/flarestack/, already in the page security
// policy). Files there are never replaced, so each folder is named after a
// hash of what's in it: a new pack is a new folder, and the game's
// src/data/rig/kit-packs.json says which folders to load (packs, textures
// and crew; list the textures folder too, so it is kept for offline play).
//
// Same formats as the first rig, for the same reason: the page security
// policy blocks decoders that build code at run time (Draco, KTX2), so the
// meshes are quantized (KHR_mesh_quantization, read by three.js itself) and
// the lightmaps are JPEG. The host doesn't zip a glb on its way out, so the
// models are zipped here (writeModel) and unpacked by src/render/rigkit/pack.ts.
//
//   node scripts/rigkit-pack.mjs [--in tools/blender/rigkit/out/single] [--out <folder>]
//
// With no --out, it writes to tools/blender/rigkit/packs/<rig>-<hash>/,
// ready to copy (with the textures folder beside it) into
// Jxstrr0/longlight-assets files/flarestack/rigkit/.
//
//   node scripts/rigkit-pack.mjs --repack <old pack folder>
//
// writes an older pack (a rig's or the crew's) again in today's format,
// without its bake. Nothing in it changes to look at.
//
//   node scripts/rigkit-pack.mjs --crew [--in tools/blender/rigkit/out/crew] [--out <folder>]
//
// packs the crew (tools/blender/rigkit/crew.py, Rocketbox people): each
// hand's glb quantized with its moves thinned (keys that a straight line
// between their neighbours already gives are dropped), its colour maps
// copied, and crew.json.

import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { copyFile, mkdir, readFile, readdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { Logger, NodeIO, VertexLayout } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, quantize, resample } from '@gltf-transform/functions';
import jpeg from 'jpeg-js';
import { PNG } from 'pngjs';

const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : fallback;
};
const crew = args.includes('--crew');
const inDir = opt('--in', crew ? 'tools/blender/rigkit/out/crew' : 'tools/blender/rigkit/out/single');
/** JPEG quality for the lightmaps: smooth light needs little to look clean. */
const LIGHTMAP_QUALITY = 90;

function readPng(buffer) {
  const png = PNG.sync.read(buffer);
  return { data: new Uint8Array(png.data), width: png.width, height: png.height };
}

/** Halves an RGBA image (2 x 2 box average). */
function half(img) {
  const w = img.width >> 1;
  const h = img.height >> 1;
  const out = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      for (let c = 0; c < 4; c++) {
        const at = (yy, xx) => img.data[(yy * img.width + xx) * 4 + c];
        out[(y * w + x) * 4 + c] = (at(2 * y, 2 * x) + at(2 * y, 2 * x + 1) + at(2 * y + 1, 2 * x) + at(2 * y + 1, 2 * x + 1) + 2) >> 2;
      }
    }
  }
  return { data: out, width: w, height: h };
}

const PACKS = 'tools/blender/rigkit/packs';
const INTS = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array };
const PARTS = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
const zip = (bytes) => gzipSync(bytes, { level: 9 });

/**
 * Turns the whole-number lists in a glb (corner numbers, positions) into
 * steps from the value before, wherever that zips smaller, and lists them in
 * asset.extras.steps. src/render/rigkit/pack.ts (addSteps) adds them back up.
 */
function toSteps(glb) {
  const jsonLength = glb.readUInt32LE(12);
  const json = JSON.parse(glb.subarray(20, 20 + jsonLength).toString('utf8'));
  // A copy, so it starts on an 8-byte boundary for the typed arrays below.
  const binary = new Uint8Array(glb.subarray(20 + jsonLength + 8));
  const steps = [];
  json.accessors.forEach((a, i) => {
    const Ints = INTS[a.componentType];
    const parts = PARTS[a.type];
    if (!Ints || !parts || a.bufferView === undefined || a.sparse) return;
    const view = json.bufferViews[a.bufferView];
    const stride = (view.byteStride ?? parts * Ints.BYTES_PER_ELEMENT) / Ints.BYTES_PER_ELEMENT;
    const values = new Ints(binary.buffer, (view.byteOffset ?? 0) + (a.byteOffset ?? 0), (a.count - 1) * stride + parts);
    const stepped = values.slice();
    for (let n = stride; n < values.length; n += stride) {
      for (let p = 0; p < parts; p++) stepped[n + p] = values[n + p] - values[n + p - stride];
    }
    const bytes = (v) => new Uint8Array(v.buffer, v.byteOffset, v.byteLength);
    if (zip(bytes(stepped)).length >= zip(bytes(values)).length) return;
    values.set(stepped);
    steps.push(i);
  });
  json.asset.extras = { ...json.asset.extras, steps };
  let text = JSON.stringify(json);
  while (Buffer.byteLength(text) % 4) text += ' '; // glTF wants the JSON padded with spaces
  const jsonBytes = Buffer.from(text);
  const head = Buffer.alloc(20);
  glb.copy(head, 0, 0, 20);
  head.writeUInt32LE(20 + jsonBytes.length + 8 + binary.length, 8);
  head.writeUInt32LE(jsonBytes.length, 12);
  return Buffer.concat([head, jsonBytes, glb.subarray(20 + jsonLength, 20 + jsonLength + 8), binary]);
}

/** Writes a model as a .glbz (each kind of number kept together, stepped, zipped) and returns its path. */
async function writeModel(doc, file) {
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).setVertexLayout(VertexLayout.SEPARATE);
  const glb = Buffer.from(await io.writeBinary(doc));
  await writeFile(file, zip(toSteps(glb)));
  return file;
}

/** A short hash of some files' contents, for a folder's name. */
async function hashOf(files) {
  const hash = createHash('sha256');
  for (const f of files) hash.update(path.basename(f)).update(await readFile(f));
  return hash.digest('hex').slice(0, 16);
}

/** Empties and makes a folder. */
async function freshDir(dir) {
  await rm(dir, { recursive: true, force: true });
  await mkdir(dir, { recursive: true });
  return dir;
}

/** Copies the kit's textures into their shared folder beside `outDir`; returns its name and the files. */
async function packTextures(outDir) {
  // Only the textures the kit's materials use, under their own names. One with
  // a smaller .webp beside it (textures.py writes the grating's) sends that.
  const kit = JSON.parse(await readFile('src/data/rig/kit-materials.json', 'utf8'));
  const used = new Set(Object.values(kit.materials).map((m) => m.texture).filter(Boolean));
  const sources = {};
  for (const name of [...used].sort()) {
    const src = kit.textures[name];
    if (!src) throw new Error(`kit-materials.json: no file for texture "${name}"`);
    const webp = src.replace(/\.\w+$/, '.webp');
    sources[name] = existsSync(webp) ? webp : src;
  }
  const folder = `textures-${await hashOf(Object.values(sources))}`;
  const dir = await freshDir(path.join(path.dirname(outDir), folder));
  const textures = {};
  const written = [];
  for (const [name, src] of Object.entries(sources)) {
    const file = path.join(dir, path.basename(src));
    await copyFile(src, file);
    textures[name] = `../${folder}/${path.basename(src)}`;
    written.push(file);
  }
  return { textures, written };
}

/** Renames a finished folder to <name>-<hash of its files>, unless --out named it. */
async function nameFolder(dir, name, written) {
  if (opt('--out', null)) return { outDir: dir, written };
  const outDir = path.join(PACKS, `${name}-${await hashOf(written)}`);
  await rm(outDir, { recursive: true, force: true });
  await rename(dir, outDir);
  return { outDir, written: written.map((f) => path.join(outDir, path.basename(f))) };
}

async function packGlb(outDir) {
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
  const doc = await io.read(path.join(inDir, 'rig_raw.glb'));
  // uv0 tiles past 0..1 on purpose and stays unquantized; no need to say so each time.
  doc.setLogger(new Logger(Logger.Verbosity.ERROR));
  await doc.transform(
    // Materials look the same to glTF (the game paints them by name), so
    // keep each name or they would all merge into one.
    dedup({ keepUniqueNames: true }),
    // No glTF texture points at uv0 or uv1 (the game adds the textures), so keep them.
    prune({ keepExtras: true, keepAttributes: true }),
    // 14-bit positions are 4 mm steps over the 60 m lease; 8-bit normals
    // only decide where snow settles; the vertex light is square-rooted
    // in the bake, so 8 bits keep the darks smooth.
    quantize({ quantizePosition: 14, quantizeNormal: 8, quantizeTexcoord: 14, quantizeColor: 8 }),
  );
  return writeModel(doc, path.join(outDir, 'rig.glbz'));
}

const ROCKETBOX_LICENCE = `The people in this folder are from Microsoft Rocketbox
(https://github.com/microsoft/Microsoft-Rocketbox), shrunk and repacked for
Flare Stack by tools/blender/rigkit/crew.py and scripts/rigkit-pack.mjs.

MIT License

Copyright (c) 2020 Microsoft

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
`;

/** One hand: quantized, moves thinned, pictures left out (the game adds them). */
async function packHand(src, dst) {
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
  const doc = await io.read(src);
  doc.setLogger(new Logger(Logger.Verbosity.ERROR));
  // A Biped's bones only turn: keep each bone's rotation, and position only
  // for the pelvis (the body's bob and sway). Scale never changes.
  for (const anim of doc.getRoot().listAnimations()) {
    for (const ch of anim.listChannels()) {
      const keep = ch.getTargetPath() === 'rotation' || (ch.getTargetPath() === 'translation' && /Pelvis$/.test(ch.getTargetNode()?.getName() ?? ''));
      if (!keep) {
        const sampler = ch.getSampler();
        ch.dispose();
        sampler?.dispose();
      }
    }
  }
  await doc.transform(
    dedup({ keepUniqueNames: true }),
    prune({ keepAttributes: true }),
    // Drop keys a straight line between their neighbours already gives.
    resample({ tolerance: 2e-4 }),
    quantize({ quantizePosition: 14, quantizeNormal: 8, quantizeTexcoord: 12, quantizeWeight: 8 }),
  );
  // Rotations as 16-bit numbers instead of 32-bit floats: glTF allows it for
  // rotations, and three.js reads them as they are. Half the size, no visible change.
  const done = new Set();
  for (const anim of doc.getRoot().listAnimations()) {
    for (const ch of anim.listChannels()) {
      const out = ch.getSampler()?.getOutput();
      if (ch.getTargetPath() !== 'rotation' || !out || done.has(out) || out.getComponentType() !== 5126) continue;
      const src = out.getArray();
      const q = new Int16Array(src.length);
      for (let i = 0; i < src.length; i++) q[i] = Math.round(Math.max(-1, Math.min(1, src[i])) * 32767);
      out.setArray(q).setNormalized(true);
      done.add(out);
    }
  }
  await writeModel(doc, dst);
}

async function packCrew() {
  const manifest = JSON.parse(await readFile(path.join(inDir, 'crew.json'), 'utf8'));
  const work = await freshDir(opt('--out', path.join(PACKS, 'crew-new')));
  const written = [];
  for (const hand of manifest.hands) {
    const src = path.join(inDir, hand.glb);
    hand.glb = hand.glb.replace(/\.glb$/, '.glbz');
    const dst = path.join(work, hand.glb);
    await packHand(src, dst);
    written.push(dst);
  }
  for (const f of [...new Set(manifest.hands.flatMap((h) => Object.values(h.materials)))].sort()) {
    await copyFile(path.join(inDir, f), path.join(work, f));
    written.push(path.join(work, f));
  }
  await writeFile(path.join(work, 'crew.json'), JSON.stringify(manifest, null, 2) + '\n');
  // MIT asks for its notice to travel with the files.
  await writeFile(path.join(work, 'LICENSE-rocketbox.txt'), ROCKETBOX_LICENCE);
  return nameFolder(work, 'crew', [...written, path.join(work, 'crew.json'), path.join(work, 'LICENSE-rocketbox.txt')]);
}

/** Writes an older pack again in today's format (see the top of the file). */
async function repack(old) {
  const manifestName = existsSync(path.join(old, 'crew.json')) ? 'crew.json' : 'rig.json';
  const manifest = JSON.parse(await readFile(path.join(old, manifestName), 'utf8'));
  const name = manifest.rig ?? 'crew';
  const work = await freshDir(opt('--out', path.join(PACKS, `${name}-new`)));
  // The rig's textures move to the shared folder; everything else comes along.
  const left = new Set(Object.values(manifest.files?.textures ?? {}));
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
  const written = [];
  for (const f of (await readdir(old)).sort()) {
    if (left.has(f) || f === manifestName) continue;
    const dst = path.join(work, f.replace(/\.glb$/, '.glbz'));
    if (f.endsWith('.glb')) await writeModel(await io.read(path.join(old, f)), dst);
    else await copyFile(path.join(old, f), dst);
    written.push(dst);
  }
  let shared = [];
  if (manifest.files) {
    const packed = await packTextures(work);
    manifest.files = { ...manifest.files, glb: 'rig.glbz', textures: packed.textures };
    shared = packed.written;
  } else {
    for (const hand of manifest.hands) hand.glb = hand.glb.replace(/\.glb$/, '.glbz');
  }
  await writeFile(path.join(work, manifestName), JSON.stringify(manifest, null, 2) + '\n');
  const named = await nameFolder(work, name, [...written, path.join(work, manifestName)]);
  return { outDir: named.outDir, written: [...named.written, ...shared] };
}

async function report(outDir, written) {
  let total = 0;
  for (const f of written) {
    const kb = (await stat(f)).size / 1024;
    total += kb;
    console.log(`[pack] ${f}: ${kb.toFixed(0)} KB`);
  }
  console.log(`[pack] total ${(total / 1024).toFixed(2)} MB in ${outDir}`);
}

async function packRig() {
  const bake = JSON.parse(await readFile(path.join(inDir, 'rig_bake.json'), 'utf8'));
  if (!bake.baked) throw new Error('rig_bake.json says nothing was baked (a --no-bake run?)');
  const work = await freshDir(opt('--out', path.join(PACKS, `${bake.rig}-new`)));
  const written = [await packGlb(work)];

  const lightmaps = {};
  for (const name of ['day', 'night']) {
    const full = readPng(await readFile(path.join(inDir, `${name}.png`)));
    const sizes = full.width >= 2048 ? { '2k': full, '1k': half(full) } : { '1k': full };
    lightmaps[name] = {};
    for (const [label, img] of Object.entries(sizes)) {
      const file = path.join(work, `${name}-${label}.jpg`);
      await writeFile(file, jpeg.encode(img, LIGHTMAP_QUALITY).data);
      lightmaps[name][label] = path.basename(file);
      written.push(file);
    }
  }

  const shared = await packTextures(work);
  const manifest = {
    ...bake,
    commit: process.env.GITHUB_SHA?.slice(0, 7) ?? null,
    files: { glb: 'rig.glbz', lightmaps, textures: shared.textures },
  };
  const manifestFile = path.join(work, 'rig.json');
  await writeFile(manifestFile, JSON.stringify(manifest, null, 2) + '\n');
  const named = await nameFolder(work, bake.rig, [...written, manifestFile]);
  return { outDir: named.outDir, written: [...named.written, ...shared.written] };
}

async function main() {
  const old = opt('--repack', null);
  const { outDir, written } = await (old ? repack(old) : crew ? packCrew() : packRig());
  await report(outDir, written);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
