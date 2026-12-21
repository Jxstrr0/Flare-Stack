// The packed models (src/render/rigkit/pack.ts): the steps scripts/rigkit-pack.mjs
// stores must add back up to exactly the numbers that went in.

import { describe, expect, it } from 'vitest';
import { addSteps } from '../../src/render/rigkit/pack';

/** A tiny glb holding `values` as its one binary chunk. */
function glb(json: object, values: Uint8Array): ArrayBuffer {
  let text = JSON.stringify(json);
  while (text.length % 4) text += ' ';
  const out = new Uint8Array(20 + text.length + 8 + values.length);
  new DataView(out.buffer).setUint32(12, text.length, true);
  out.set(new TextEncoder().encode(text), 20);
  out.set(values, 20 + text.length + 8);
  return out.buffer;
}

describe('packed models', () => {
  it('adds the steps back up, wrapping round and skipping the padding', () => {
    // Corner numbers 65535, 0, 2 and two positions with a spare short after each.
    const corners = new Uint16Array([65535, 1, 2, 0]);
    const positions = new Int16Array([100, -200, 300, 7, -50, 50, 32767, 9]);
    const bytes = new Uint8Array(24);
    bytes.set(new Uint8Array(corners.buffer), 0);
    bytes.set(new Uint8Array(positions.buffer), 8);
    const json = {
      asset: { extras: { steps: [0, 1] } },
      accessors: [
        { bufferView: 0, componentType: 5123, count: 3, type: 'SCALAR' },
        { bufferView: 1, componentType: 5122, count: 2, type: 'VEC3' },
      ],
      bufferViews: [{ byteOffset: 0 }, { byteOffset: 8, byteStride: 8 }],
    };
    const out = addSteps(glb(json, bytes));
    const at = out.byteLength - 24;
    expect([...new Uint16Array(out.slice(at, at + 6))]).toEqual([65535, 0, 2]);
    expect([...new Int16Array(out.slice(at + 8))]).toEqual([100, -200, 300, 7, 50, -150, 300 + 32767 - 65536, 9]);
  });

  it('leaves a model with no steps alone', () => {
    const plain = glb({ asset: {}, accessors: [], bufferViews: [] }, new Uint8Array([1, 2, 3, 4]));
    expect(new Uint8Array(addSteps(plain.slice(0)))).toEqual(new Uint8Array(plain));
  });
});
