"""
Lightmap baking for tools/blender/rigkit/build.py: the lamps, Cycles' settings,
the bake itself, its denoise, and the PNG the game reads.

The baking code is adapted from Lombard bake/bake.py (17 Dec 2026).
"""

from __future__ import annotations

import math
import time
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector


def log(msg: str) -> None:
    print(f"[rig] {msg}", flush=True)


def select_only(ob: bpy.types.Object) -> None:
    for o in bpy.context.scene.objects:
        o.select_set(False)
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob


def blackbody_light(name: str, kind: str, power: float, kelvin: float, pos: Vector, target: Vector | None, spot_deg: float = 110, radius: float = 0.25) -> bpy.types.Object:
    data = bpy.data.lights.new(name, kind)
    data.energy = power
    data.shadow_soft_size = radius
    data.use_nodes = True
    nt = data.node_tree
    bb = nt.nodes.new("ShaderNodeBlackbody")
    bb.inputs["Temperature"].default_value = kelvin
    nt.links.new(bb.outputs["Color"], nt.nodes["Emission"].inputs["Color"])
    if kind == "SPOT":
        data.spot_size = math.radians(spot_deg)
        data.spot_blend = 0.6
    ob = bpy.data.objects.new(name, data)
    ob.location = pos
    if target is not None:
        ob.rotation_euler = (target - pos).to_track_quat("-Z", "Y").to_euler()
    bpy.context.scene.collection.objects.link(ob)
    return ob


def configure_cycles(samples: int, threads: int) -> None:
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = samples
    scene.cycles.use_adaptive_sampling = False
    scene.cycles.max_bounces = 4
    scene.cycles.diffuse_bounces = 3
    scene.cycles.glossy_bounces = 1
    scene.cycles.seed = 1217
    if threads:
        scene.render.threads_mode = "FIXED"
        scene.render.threads = threads


# ---------------------------------------------------------------------------
# Baking (adapted from Lombard bake/bake.py)


def coverage_mask(ob: bpy.types.Object, size: int) -> np.ndarray:
    """Texels whose centre lies inside a lightmap triangle."""
    me = ob.data
    me.calc_loop_triangles()
    uv = me.uv_layers["lightmap"].data
    mask = np.zeros((size, size), dtype=bool)
    for t in me.loop_triangles:
        p = np.array([list(uv[li].uv) for li in t.loops]) * size
        x0, y0 = np.floor(p.min(axis=0)).astype(int).clip(0, size - 1)
        x1, y1 = np.ceil(p.max(axis=0)).astype(int).clip(0, size - 1)
        xs, ys = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5)
        (ax, ay), (bx, by), (cx, cy) = p
        den = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
        if abs(den) < 1e-12:
            continue
        l1 = ((by - cy) * (xs - cx) + (cx - bx) * (ys - cy)) / den
        l2 = ((cy - ay) * (xs - cx) + (ax - cx) * (ys - cy)) / den
        mask[y0 : y1 + 1, x0 : x1 + 1] |= (l1 >= 0) & (l2 >= 0) & (l1 + l2 <= 1)
    return mask


def dilate(rgb: np.ndarray, mask: np.ndarray, steps: int) -> np.ndarray:
    """Grow each island's own light outward so filtering never picks up a neighbour's."""
    rgb = rgb.copy()
    done = mask.copy()
    rgb[~done] = 0
    for _ in range(steps):
        acc = np.zeros_like(rgb)
        cnt = np.zeros(mask.shape, dtype=np.float32)
        for dy in (-1, 0, 1):
            for dx in (-1, 0, 1):
                if dx == 0 and dy == 0:
                    continue
                src = np.roll(np.roll(done, dy, axis=0), dx, axis=1)
                val = np.roll(np.roll(rgb, dy, axis=0), dx, axis=1)
                acc += val * src[..., None]
                cnt += src
        grow = ~done & (cnt > 0)
        if not grow.any():
            break
        rgb[grow] = acc[grow] / cnt[grow][:, None]
        done |= grow
    return rgb


def denoise(raw: Path, size: int, out: Path) -> np.ndarray:
    """OpenImageDenoise through the compositor, in a throwaway scene."""
    src = bpy.data.images.load(str(raw))
    scene = bpy.data.scenes.new("denoise")
    cam = bpy.data.objects.new("denoise_cam", bpy.data.cameras.new("denoise_cam"))
    scene.collection.objects.link(cam)
    scene.camera = cam
    scene.render.resolution_x = size
    scene.render.resolution_y = size
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "OPEN_EXR"
    scene.render.image_settings.color_depth = "32"
    scene.view_settings.view_transform = "Standard"
    scene.view_settings.look = "None"
    scene.render.use_compositing = True
    scene.use_nodes = True
    nt = scene.node_tree
    for n in list(nt.nodes):
        nt.nodes.remove(n)
    image_node = nt.nodes.new("CompositorNodeImage")
    image_node.image = src
    dn = nt.nodes.new("CompositorNodeDenoise")
    dn.use_hdr = True
    dn.prefilter = "ACCURATE"
    comp = nt.nodes.new("CompositorNodeComposite")
    nt.links.new(image_node.outputs["Image"], dn.inputs["Image"])
    nt.links.new(dn.outputs["Image"], comp.inputs["Image"])
    target = out / f"{raw.stem}_denoised.exr"
    scene.render.filepath = str(target)
    bpy.ops.render.render(write_still=True, scene=scene.name)
    res = bpy.data.images.load(str(target))
    px = np.empty(size * size * 4, dtype=np.float32)
    res.pixels.foreach_get(px)
    bpy.data.scenes.remove(scene)
    bpy.data.images.remove(res)
    bpy.data.images.remove(src)
    target.unlink(missing_ok=True)
    return px.reshape(size, size, 4)[:, :, :3]


def encode_png(rgb: np.ndarray, path: Path, size: int) -> float:
    """Scale linear light into 0..1, sRGB-encode, save an 8-bit PNG. Returns the scale."""
    rgb = np.clip(rgb, 0, None)
    lum = rgb.max(axis=2)
    lit = lum[lum > 1e-4]
    peak = float(np.percentile(lit, 99.5)) if lit.size else 1.0
    scale = max(0.25, math.ceil(peak / 0.95 * 4) / 4)
    v = np.clip(rgb / scale, 0, 1)
    srgb = np.where(v <= 0.0031308, v * 12.92, 1.055 * np.power(v, 1 / 2.4) - 0.055)
    rgba = np.concatenate([srgb, np.ones((size, size, 1), dtype=np.float32)], axis=2)
    img = bpy.data.images.new(path.stem + "_png", size, size, alpha=False, float_buffer=False)
    img.colorspace_settings.name = "sRGB"
    img.pixels.foreach_set(rgba.astype(np.float32).ravel())
    img.filepath_raw = str(path)
    img.file_format = "PNG"
    img.save()
    log(f"{path.name}: peak {peak:.3f}, scale {scale}")
    return scale


def bake(ob: bpy.types.Object, name: str, q: dict, out: Path, mask: np.ndarray) -> float:
    size = q["size"]
    img = bpy.data.images.new(name, size, size, alpha=False, float_buffer=True)
    for mat in ob.data.materials:
        nt = mat.node_tree
        uv = nt.nodes.new("ShaderNodeUVMap")
        uv.uv_map = "lightmap"
        uv.name = "lm_uv"
        node = nt.nodes.new("ShaderNodeTexImage")
        node.image = img
        node.name = "lm_target"
        nt.links.new(uv.outputs["UV"], node.inputs["Vector"])
        nt.nodes.active = node
    scene = bpy.context.scene
    scene.render.bake.use_pass_direct = True
    scene.render.bake.use_pass_indirect = True
    scene.render.bake.use_pass_color = False
    scene.render.bake.margin = q["margin"] * 2
    scene.render.bake.margin_type = "EXTEND"
    scene.render.bake.target = "IMAGE_TEXTURES"
    select_only(ob)
    t0 = time.time()
    bpy.ops.object.bake(type="DIFFUSE", pass_filter={"DIRECT", "INDIRECT"}, use_clear=True)
    log(f"{name}: baked {size}px x {q['samples']} samples in {time.time() - t0:.0f}s")
    for mat in ob.data.materials:
        nt = mat.node_tree
        for n in [n for n in nt.nodes if n.name in ("lm_target", "lm_uv")]:
            nt.nodes.remove(n)
    steps = q["margin"] * 2
    px = np.empty(size * size * 4, dtype=np.float32)
    img.pixels.foreach_get(px)
    px = px.reshape(size, size, 4)
    px[..., :3] = dilate(px[..., :3], mask, steps)
    img.pixels.foreach_set(px.ravel())
    raw = out / f"{name}_raw.exr"
    img.filepath_raw = str(raw)
    img.file_format = "OPEN_EXR"
    img.save()
    lit = dilate(denoise(raw, size, out), mask, steps)
    raw.unlink(missing_ok=True)
    bpy.data.images.remove(img)
    return encode_png(lit, out / f"{name}.png", size)
