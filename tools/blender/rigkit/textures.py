#!/usr/bin/env python3
"""Makes the rig kit's surface textures, by hand, once.

    python3 tools/blender/rigkit/textures.py SOURCE_DIR

SOURCE_DIR holds unzipped ambientCG 1K-JPG downloads (CC0), one folder per
asset (SOURCE_DIR/Planks012/Planks012_1K-JPG_Color.jpg ...). Writes into
tools/blender/rigkit/textures/:

  planks.jpg       rig mats (timber), grey detail map  <- ambientCG Planks012
  siding.jpg       ribbed steel siding on the shacks   <- ambientCG CorrugatedSteel007A (its normal map)
  grime.jpg        rust and dirt for low steel         <- ambientCG Rust004
  grating.png      bar grating with see-through holes, drawn here (no outside file)
  hazard.jpg       yellow and black safety stripes, drawn here (no outside file)

Grey detail maps average to textureGrey (src/data/rig/kit-materials.json), as
the first rig's do (tools/blender/prepare_textures.py): the paint colour
tints them, so they add grain and wear without moving the colour. The
existing paint, floor and pad maps in tools/blender/textures/ are reused.
Every outside source has a row in credits/ledger.json. Needs Pillow + numpy.
"""
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent.parent
SIZE = 512
GREY = json.loads((ROOT / "src/data/rig/kit-materials.json").read_text())["textureGrey"]


def to_grey(d: np.ndarray) -> Image.Image:
    """A detail field around 1.0 to an 8-bit map that averages to GREY."""
    d = d / d.mean()
    g = np.clip(d * GREY, 0, 1)
    g = np.clip(g * (GREY / g.mean()), 0, 1)
    return Image.fromarray((g * 255 + 0.5).astype(np.uint8), "L")


def lum(img: Image.Image) -> np.ndarray:
    rgb = np.asarray(img.convert("RGB"), np.float32) / 255
    return rgb @ np.array([0.2126, 0.7152, 0.0722], np.float32)


def load(src: Path, asset: str, kind: str = "Color") -> Image.Image:
    return Image.open(src / asset / f"{asset}_1K-JPG_{kind}.jpg").resize((SIZE, SIZE), Image.LANCZOS)


def planks(src: Path) -> Image.Image:
    l = lum(load(src, "Planks012"))
    # Keep the boards and their gaps, soften the photo's contrast a little.
    return to_grey(1.0 + 0.8 * (l / l.mean() - 1.0))


def siding(src: Path) -> Image.Image:
    # The normal map's sideways slope gives the ribs' light and shade under a
    # light from the left; faint, because the lightmap does the real shading.
    n = np.asarray(load(src, "CorrugatedSteel007A", "NormalGL").convert("RGB"), np.float32) / 255
    slope = n[..., 0] - 0.5
    col = lum(load(src, "CorrugatedSteel007A"))
    return to_grey(1.0 + 0.45 * slope + 0.25 * (col / col.mean() - 1.0))


def grime(src: Path) -> Image.Image:
    l = lum(load(src, "Rust004"))
    l = np.asarray(Image.fromarray((l * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.0)), np.float32) / 255
    return to_grey(1.0 + 0.9 * (l / l.mean() - 1.0))


def grating() -> Image.Image:
    """Bar grating: bearing bars every 1/16 of the tile, cross bars every 1/4,
    holes see-through (alpha 0). One tile = 0.5 m in the game (tile 0.5)."""
    y, x = np.mgrid[0:SIZE, 0:SIZE]
    bearing = (x % (SIZE // 16)) < 5
    cross = (y % (SIZE // 4)) < 4
    solid = bearing | cross
    shade = np.where(bearing, 1.0, 0.82)
    noise = np.random.default_rng(7).normal(1.0, 0.05, (SIZE, SIZE))
    g = np.clip(shade * noise * GREY, 0, 1)
    a = np.where(solid, 255, 0).astype(np.uint8)
    rgba = np.dstack([(g * 255).astype(np.uint8)] * 3 + [a])
    return Image.fromarray(rgba, "RGBA")


def hazard() -> Image.Image:
    """Yellow and black stripes at 45 degrees, full colour (the material is white)."""
    y, x = np.mgrid[0:256, 0:256]
    band = ((x + y) // 64) % 2 == 0
    yellow = np.array([232, 185, 35], np.float32)
    black = np.array([28, 28, 30], np.float32)
    img = np.where(band[..., None], yellow, black)
    img *= np.random.default_rng(3).normal(1.0, 0.04, (256, 256, 1))
    return Image.fromarray(np.clip(img, 0, 255).astype(np.uint8), "RGB")


def main() -> None:
    src = Path(sys.argv[1])
    out = HERE / "textures"
    out.mkdir(exist_ok=True)
    planks(src).save(out / "planks.jpg", quality=90)
    siding(src).save(out / "siding.jpg", quality=90)
    grime(src).save(out / "grime.jpg", quality=90)
    bars = grating()
    bars.save(out / "grating.png")
    # The one the game downloads. The colour under the holes never shows on its
    # own, only blended in at the edges far away, so it is evened out to the
    # bars' average: the same look at an eighth of the size.
    flat = np.array(bars)
    holes = flat[..., 3] == 0
    flat[holes, :3] = flat[~holes, :3].mean(axis=0)
    Image.fromarray(flat, "RGBA").save(out / "grating.webp", lossless=True, quality=100, method=6, exact=True)
    hazard().save(out / "hazard.jpg", quality=90)
    for f in sorted(out.iterdir()):
        print(f.name, f.stat().st_size)


if __name__ == "__main__":
    main()
