// The rig's paint and name in the 3D window (rig names and paint, Kelbo's
// visual push, 19 Dec 2026). Looks only.
//
// Paint: the baked rigs rebuild every material by name (bakedRig.ts from
// materials.json, rig v2's kitRig.ts from kit-materials.json), so painting a
// part means re-colouring the materials src/data/rig/paint.json lists for
// it. Each keeps its own brightness (a textured material's colour is scaled
// up to undo its texture's grey), and takes the swatch's hue. The parts the
// game builds itself (the travelling block, the stand-in rig) follow too
// when they wear the part's stock colour from render.json.
//
// Name: a banner hung on the rig floor's front rail, facing the doghouse,
// with "Sundog Drilling Ltd." over the rig's name, drawn into a small
// canvas and redrawn only when the name changes. It is lit like the
// Supporter pennant: by the sky, plus the floods at night.
//
// Nothing here reaches into bakedRig.ts or kitRig.ts: rig.ts hands over the
// scene with adopt(), and the paint is applied to what it finds.

import * as THREE from 'three';
import paint from '../data/rig/paint.json';
import render from '../data/tuning/render.json';
import { t } from '../data/strings';
import { PAINT_PARTS, defaultRigName, paintShown, stockLook, swatchHex, type PaintPart, type RigLook } from '../game/rigLook';
import { isSupporter, onSupporter } from '../game/supporter';

/** One paintable material: what it looked like in Sundog's stock paint. */
interface Painted {
  /** The live colour to write: a material's, or one of the machines' (machine.ts). */
  colour: THREE.Color;
  part: PaintPart;
  /** Its stock colour, and how bright it is against the part's stock swatch. */
  stock: THREE.Color;
  gain: number;
}

export interface RigPaint {
  /** The name banner: add to the scene. */
  board: THREE.Mesh;
  /**
   * Finds the paintable materials under `root` (call again when the baked rig
   * arrives; materials already found are skipped) and paints them.
   */
  adopt(root: THREE.Object3D): void;
  /** Paints a colour of the machines' shared material (machine.ts colours) as a part. */
  adoptColour(colour: THREE.Color, part: PaintPart): void;
  /** Shows a look; null is Sundog's stock paint and the first rig's default name. */
  setLook(look: RigLook | null, uid?: number): void;
  /** What lights the banner this frame (the sky, plus the floods at night). */
  setLight(lit: THREE.Color): void;
  dispose(): void;
}

const MAST_STOCK = new THREE.Color(render.colours.derrick).getHex();
const MACHINERY_STOCK = new THREE.Color(render.colours.drawworks).getHex();

const luma = (c: THREE.Color): number => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;

/** Which part a material belongs to, by its baked name or the game's own stock colour. */
function partOf(material: THREE.Material): PaintPart | null {
  for (const part of PAINT_PARTS) {
    const spec = paint.parts[part];
    if (material.name && (spec.baked.includes(material.name) || spec.kit.includes(material.name))) return part;
  }
  // The game's own parts carry no name: match render.json's stock colours.
  if (!material.name && material instanceof THREE.MeshLambertMaterial) {
    const hex = material.color.getHex();
    if (paint.parts.mast.moving && hex === MAST_STOCK) return 'mast';
    if (paint.parts.machinery.moving && hex === MACHINERY_STOCK) return 'machinery';
  }
  return null;
}

export function createRigPaint(): RigPaint {
  const found = new Map<THREE.Material | THREE.Color, Painted>();
  let look: RigLook = stockLook();
  let uid = 1;

  // --- The banner.
  const B = paint.board;
  const canvas = typeof document === 'undefined' ? null : document.createElement('canvas');
  if (canvas) {
    canvas.width = 512;
    canvas.height = Math.round((512 * B.height) / B.width);
  }
  const texture = canvas ? new THREE.CanvasTexture(canvas) : null;
  if (texture) {
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
  }
  const boardMaterial = new THREE.MeshBasicMaterial({ map: texture, color: 0xffffff });
  const board = new THREE.Mesh(new THREE.PlaneGeometry(B.width, B.height), boardMaterial);
  board.position.set(B.x, B.y, B.z);
  board.name = 'rig-name-board';

  function drawBoard(name: string): void {
    if (!canvas || !texture) return;
    const g = canvas.getContext('2d');
    if (!g) return;
    const w = canvas.width;
    const h = canvas.height;
    g.fillStyle = B.background;
    g.fillRect(0, 0, w, h);
    // A stripe in the mast's colour along the top and bottom.
    g.fillStyle = swatchHex(paintShown(look.paint, isSupporter()).mast);
    g.fillRect(0, 0, w, h * 0.08);
    g.fillRect(0, h * 0.92, w, h * 0.08);
    const font = '"IBM Plex Sans Condensed", "Arial Narrow", sans-serif';
    g.fillStyle = B.text;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = `600 ${Math.round(h * 0.16)}px ${font}`;
    g.fillText(t('rig.company').toUpperCase(), w / 2, h * 0.27);
    // The name as big as fits.
    let size = Math.round(h * 0.42);
    g.font = `700 ${size}px ${font}`;
    while (size > 12 && g.measureText(name).width > w * 0.92) {
      size -= 2;
      g.font = `700 ${size}px ${font}`;
    }
    g.fillText(name, w / 2, h * 0.63);
    texture.needsUpdate = true;
  }

  function find(key: THREE.Material | THREE.Color, colour: THREE.Color, part: PaintPart): void {
    const stockSwatch = new THREE.Color(swatchHex(paint.parts[part].default as keyof typeof paint.swatches));
    found.set(key, { colour, part, stock: colour.clone(), gain: luma(colour) / Math.max(1e-4, luma(stockSwatch)) });
  }

  function apply(): void {
    const shown = paintShown(look.paint, isSupporter());
    for (const p of found.values()) {
      const target = new THREE.Color(swatchHex(shown[p.part]));
      // Keep the material's own brightness against the part's stock swatch.
      p.colour.copy(target).multiplyScalar(p.gain);
    }
    // Redrawn every time: its stripe wears the mast's colour.
    drawBoard(look.name || defaultRigName(uid));
  }

  // A Supporter-only colour comes and goes with the Supporter check.
  const stopSupporter = onSupporter(() => apply());

  // Redraw once the page's font has loaded, so the banner uses it.
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    void document.fonts.ready.then(() => drawBoard(look.name || defaultRigName(uid)));
  }

  return {
    board,
    adopt(root) {
      // Rig v2's stairs cross the right-hand rail: its banner hangs on the left.
      if (root.name === 'kit-rig') board.position.x = B.kitX;
      root.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (!mesh.isMesh || mesh === board) return;
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const m of mats) {
          if (found.has(m)) continue;
          if (!(m instanceof THREE.MeshBasicMaterial || m instanceof THREE.MeshLambertMaterial)) continue;
          const part = partOf(m);
          if (!part) continue;
          find(m, m.color, part);
        }
      });
      apply();
    },
    adoptColour(colour, part) {
      if (!found.has(colour)) find(colour, colour, part);
      apply();
    },
    setLook(next, rigUid = 1) {
      look = next ? { name: next.name, paint: { ...stockLook().paint, ...next.paint } } : stockLook();
      uid = rigUid;
      apply();
    },
    setLight(lit) {
      boardMaterial.color.copy(lit).multiplyScalar(B.litGain);
    },
    dispose() {
      stopSupporter();
      // Put the stock colours back (materials may outlive this, e.g. a cached rig).
      for (const p of found.values()) p.colour.copy(p.stock);
      found.clear();
      board.geometry.dispose();
      boardMaterial.dispose();
      texture?.dispose();
    },
  };
}
