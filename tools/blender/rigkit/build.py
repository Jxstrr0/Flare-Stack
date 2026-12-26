"""
Rig kit (rig v2): builds a rig and its lease by script, bakes its light, and
writes the files scripts/rigkit-pack.mjs packs for the game. Nobody opens the
Blender interface.

    blender --background --factory-startup --python tools/blender/rigkit/build.py -- \
        --rig single --quality preview|full [--out DIR] [--no-bake] [--look shot.png]

Reads
  src/data/rig/kit.json             each rig style's sizes
  src/data/rig/kit-materials.json   paint, textures, kinds (shared with the game)
  tools/blender/rigkit/textures/, tools/blender/textures/   grey detail maps
Writes into DIR (default tools/blender/rigkit/out/<rig>/):
  rig_raw.glb    lm: uv0 tiling + uv1 lightmap; vl: uv0 + vertex light ("light")
  day.png, night.png   the lightmaps (light only, divided by their scale)
  rig_bake.json  sizes, scales, samples, Blender version, input hash, triangles

Light is baked two ways (see geo.py): broad surfaces into the lightmaps,
thin steel into its vertices (day light in RGB, the floods in alpha, both
square-rooted so 8 bits hold the darks). The game mixes day and night by the
hour (src/render/rigkit/kitRig.ts).

--look renders a quick picture from the driller's seat (no bake), to check
the build by eye.

The lightmap bake, denoise and PNG steps come from tools/blender/lightmap.py.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import math
import os
import sys
import time
from pathlib import Path

import bpy
import numpy as np

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent.parent
sys.path.insert(0, str(HERE))
sys.path.insert(0, str(HERE.parent))

import afloat  # noqa: E402
import geo  # noqa: E402
import land  # noqa: E402
import ship  # noqa: E402
from geo import Builder, P  # noqa: E402
import lightmap  # noqa: E402  (tools/blender/lightmap.py: the lightmap bake, denoise and PNG steps)

KIT = json.loads((ROOT / "src/data/rig/kit.json").read_text())
MATS = json.loads((ROOT / "src/data/rig/kit-materials.json").read_text())
MAT_NAMES = list(MATS["materials"].keys())

QUALITY = {
    # lightmap px, bake samples, island margin px, vertex-bake samples
    "preview": {"size": 1024, "samples": 48, "margin": 3, "vsamples": 64},
    "full": {"size": 2048, "samples": 384, "margin": 5, "vsamples": 512},
}


def log(msg: str) -> None:
    print(f"[rigkit] {msg}", flush=True)


def parse_args() -> argparse.Namespace:
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    p = argparse.ArgumentParser()
    p.add_argument("--rig", default="single", choices=list(KIT["rigs"].keys()))
    p.add_argument("--quality", choices=QUALITY, default="preview")
    p.add_argument("--out", default="")
    p.add_argument("--no-bake", action="store_true")
    p.add_argument("--look", default="", help="render a picture from the driller's seat to this PNG and stop")
    p.add_argument("--look-at", default="seat", help="seat | view | lease | left | floor | bow | aft (where --look stands)")
    p.add_argument("--threads", type=int, default=0)
    return p.parse_args(argv)


def hex_linear(h: str) -> tuple[float, float, float]:
    n = int(h.lstrip("#"), 16)
    out = []
    for c in ((n >> 16) & 255, (n >> 8) & 255, n & 255):
        v = c / 255
        out.append(v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4)
    return out[0], out[1], out[2]


def make_materials() -> None:
    """One Blender material per kit material: paint times its detail map, so
    the bake sees the same surface the game shows."""
    grey_lin = hex_linear("#%02x%02x%02x" % ((round(MATS["textureGrey"] * 255),) * 3))[0]
    for name, spec in MATS["materials"].items():
        mat = bpy.data.materials.new(name)
        mat.use_nodes = True
        nt = mat.node_tree
        bsdf = nt.nodes["Principled BSDF"]
        bsdf.inputs["Roughness"].default_value = 0.75
        r, g, b = hex_linear(spec["colour"])
        tex_path = MATS["textures"].get(spec.get("texture", ""))
        if tex_path:
            img = bpy.data.images.load(str(ROOT / tex_path), check_existing=True)
            img.colorspace_settings.name = "sRGB"
            tex = nt.nodes.new("ShaderNodeTexImage")
            tex.image = img
            uv = nt.nodes.new("ShaderNodeUVMap")
            uv.uv_map = "uv0"
            nt.links.new(uv.outputs["UV"], tex.inputs["Vector"])
            if spec.get("colourTexture"):
                nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
            else:
                mix = nt.nodes.new("ShaderNodeMix")
                mix.data_type = "RGBA"
                mix.blend_type = "MULTIPLY"
                mix.inputs["Factor"].default_value = 1.0
                nt.links.new(tex.outputs["Color"], mix.inputs[6])
                mix.inputs[7].default_value = (min(1, r / grey_lin), min(1, g / grey_lin), min(1, b / grey_lin), 1)
                nt.links.new(mix.outputs[2], bsdf.inputs["Base Color"])
            if spec["kind"] == "grating":
                nt.links.new(tex.outputs["Alpha"], bsdf.inputs["Alpha"])
                mat.blend_method = "CLIP" if hasattr(mat, "blend_method") else mat.blend_method
        else:
            bsdf.inputs["Base Color"].default_value = (r, g, b, 1)
        if spec["kind"] == "lamp":
            bsdf.inputs["Emission Color"].default_value = (r, g, b, 1)
            bsdf.inputs["Emission Strength"].default_value = 0.0
        mat["kind"] = spec["kind"]


def box_project_uv(ob: bpy.types.Object) -> None:
    """uv0 from each face's main axis: world metres divided by the material's tile."""
    me = ob.data
    layer = me.uv_layers.new(name="uv0")
    tiles = [MATS["materials"][n].get("tile", 2.0) for n in MAT_NAMES]
    for poly in me.polygons:
        k = 1.0 / tiles[poly.material_index]
        n = poly.normal
        ax = max(range(3), key=lambda i: abs(n[i]))
        for li in poly.loop_indices:
            co = me.vertices[me.loops[li].vertex_index].co
            if ax == 2:
                uv = (co.x, co.y)
            elif ax == 0:
                uv = (-co.y if n.x > 0 else co.y, co.z)
            else:
                uv = (co.x if n.y > 0 else -co.x, co.z)
            layer.data[li].uv = (uv[0] * k, uv[1] * k)


def hull_of(r: land.Rig):
    """What an offshore rig's deck is: the drillship's, or the platform the jackup and the semi share."""
    return ship if r.s.get("ship") else afloat


def build(rig_name: str) -> tuple[bpy.types.Object, bpy.types.Object, bpy.types.Object, land.Rig]:
    r = land.Rig(KIT["rigs"][rig_name])
    lm = Builder("lm", MAT_NAMES)
    # Thin steel is cut every vertexSegment m for its vertex light; the tall
    # rigs use longer cuts to stay inside the phone triangle budget.
    vl = Builder("vl", MAT_NAMES, seg_len=r.s.get("vertexSegment", 0.8))
    lm.afloat = r.afloat
    if r.afloat:
        hull_of(r).build(r, lm, vl)
    else:
        land.pad(r, lm, vl)
    land.mats(lm, -r.floor_half - 0.6, r.floor_half + 0.6, -r.floor_half - 1.0, r.floor_half + 1.0, r.ground, along="z")
    land.substructure(r, lm, vl)
    land.floor(r, lm, vl)
    land.mast(r, lm, vl)
    land.catwalk(r, lm, vl)
    land.mud_system(r, lm, vl)
    land.power(r, lm, vl)
    land.lease_kit(r, lm, vl)
    lamps = Builder("lamp", MAT_NAMES)
    for p in r.s["floods"]:
        lamps.box(0.42, 0.28, 0.05, p["x"], p["y"], p["z"] + (0.16 if p["z"] > 0 else -0.16), "lamp")
    for (x, z) in ((-14.0, 14.5), (14.0, -14.5)):
        for sx in (-0.7, -0.25, 0.25, 0.7):
            lamps.box(0.34, 0.28, 0.04, x + sx, r.ground + 9.25, z + (0.11 if z < 0 else -0.11), "lamp")
    for (x, z, w, d) in ((17.0, 8.0, 3.4, 11.0), (17.0, 22.0, 3.4, 11.0), (-20.0, 14.0, 3.2, 9.0)):
        facing = -1 if x > 0 else 1
        for (wx, wy, wz) in land.shack_windows(x, r.ground + 0.2, z, w, d, facing):
            lamps.box(0.03, 0.8, 1.1, wx, wy, wz, "window")
    fx, fz = r.s["flare"]
    lamps.cylinder(0.25, 0.3, fx, r.ground + 10.75, fz, "flare")  # the pilot flame
    if r.afloat:
        hull_of(r).lamps(r, lamps)
    log(f"lm {lm.tris()} tris, vl {vl.tris()} tris, lamps {lamps.tris()} tris")
    return lm.to_object("rig_lm"), vl.to_object("rig_vl"), lamps.to_object("rig_lamps"), r


def set_world(colour: str, strength: float) -> None:
    world = bpy.context.scene.world or bpy.data.worlds.new("sky")
    world.use_nodes = True
    bg = world.node_tree.nodes["Background"]
    bg.inputs["Color"].default_value = (*hex_linear(colour), 1)
    bg.inputs["Strength"].default_value = strength
    bpy.context.scene.world = world


def look(path: str, r: land.Rig, where: str) -> None:
    """A quick Cycles picture (sky + sun) from the driller's seat, a phone's shape."""
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 24
    scene.cycles.use_denoising = True
    scene.render.resolution_x, scene.render.resolution_y = (720, 1120) if where == "seat" else (1280, 800)
    scene.view_settings.view_transform = "AgX"
    set_world("#a9c0dc", 1.0)
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.data.energy = 3.2
    d = P(0.35, 0.42, 0.84).normalized()
    sun.rotation_euler = (-d).to_track_quat("-Z", "Y").to_euler()
    scene.collection.objects.link(sun)
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    scene.collection.objects.link(cam)
    scene.camera = cam
    if where == "seat":
        eye, at, fov = P(1.0, 1.7, 12.5), P(-0.2, 3.6, 0.0), 62
    elif where == "floor":
        eye, at, fov = P(4.0, 1.7, 4.0), P(0.0, 2.0, -3.0), 75
    elif where == "view":
        # From the driller's seat, over the floor's edge: what stands ahead.
        eye, at, fov = P(1.0, 1.7, 12.5), P(0.0, 5.0, -30.0), 84
    elif where in ("bow", "aft"):
        # High off the port bow or quarter: the whole of a ship's deck.
        sz = -1.0 if where == "bow" else 1.0
        eye, at, fov = P(-75.0, 38.0, sz * 165.0), P(0.0, 6.0, sz * 25.0), 48
    else:
        # Stand further back for the taller rigs, so the whole mast fits.
        k = max(1.0, r.mast_h / 24.0)
        sx = -1.0 if where == "left" else 1.0  # "left": the stair and mud tank side
        eye, at, fov = P(sx * 38.0 * k, 14.0 * k, 34.0 * k), P(-2.0 * sx, r.mast_h * 0.42 - 4.0, -4.0), 58
    cam.location = eye
    cam.rotation_euler = (at - eye).to_track_quat("-Z", "Y").to_euler()
    cam.data.angle = math.radians(fov)
    cam.data.clip_end = 400
    scene.render.filepath = path
    t0 = time.time()
    bpy.ops.render.render(write_still=True)
    log(f"look: {path} in {time.time() - t0:.0f}s")


# ---------------------------------------------------------------------------
# Baking


def lightmap_unwrap(ob: bpy.types.Object, size: int, margin_px: int) -> None:
    """uv1 for the broad surfaces: the pad, berms and rig mats get fewer
    texels per metre than the rig (they are big, plain and far from most light)."""
    me = ob.data
    lm = me.uv_layers.new(name="lightmap")
    me.uv_layers.active = lm
    lightmap.select_only(ob)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.0, area_weight=0.0, correct_aspect=True, scale_to_bounds=False)
    bpy.ops.uv.select_all(action="SELECT")
    bpy.ops.uv.average_islands_scale()
    bpy.ops.object.mode_set(mode="OBJECT")
    lm = me.uv_layers["lightmap"]
    shrink = {MAT_NAMES.index("pad"): 0.35, MAT_NAMES.index("berm"): 0.3, MAT_NAMES.index("mats"): 0.6, MAT_NAMES.index("hullDeck"): 0.35}
    for poly in me.polygons:
        f = shrink.get(poly.material_index)
        if not f:
            continue
        idx = list(poly.loop_indices)
        uvs = [lm.data[i].uv.copy() for i in idx]
        c = sum(uvs, uvs[0] * 0) / len(uvs)
        for i, uv in zip(idx, uvs):
            lm.data[i].uv = c + (uv - c) * f
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.uv.select_all(action="SELECT")
    bpy.ops.uv.pack_islands(rotate=True, scale=True, margin_method="FRACTION", margin=margin_px / size)
    bpy.ops.object.mode_set(mode="OBJECT")


def day_lights() -> list[bpy.types.Object]:
    """A low winter sun from the south-south-east, 24 degrees up."""
    data = bpy.data.lights.new("sun", "SUN")
    data.energy = 3.2
    data.angle = math.radians(1.5)
    ob = bpy.data.objects.new("sun", data)
    d = P(0.35, 0.42, 0.84).normalized()
    ob.rotation_euler = (-d).to_track_quat("-Z", "Y").to_euler()
    bpy.context.scene.collection.objects.link(ob)
    return [ob]


def night_lights(r: land.Rig) -> list[bpy.types.Object]:
    """Sodium floods on the mast aimed at the floor, the two light towers over
    the pad, lights over the tanks, porch lights at the shacks, a work light."""
    L = []
    for i, p in enumerate(r.s["floods"]):
        pos = P(p["x"], p["y"], p["z"])
        aim = P(p["x"] * 0.2, 0.0, p["z"] * 0.2)
        L.append(lightmap.blackbody_light(f"flood{i}", "SPOT", 9000, 2100, pos, aim, spot_deg=120))
    for (x, z) in ((-14.0, 14.5), (14.0, -14.5)):
        L.append(lightmap.blackbody_light(f"tower{x}", "SPOT", 26000, 2100, P(x, r.ground + 9.3, z), P(x * 0.3, r.ground, z * 0.3), spot_deg=100))
    L.append(lightmap.blackbody_light("tanks", "POINT", 1600, 2300, P(-12.0, r.ground + 6.5, 0.0), None))
    L.append(lightmap.blackbody_light("pumps", "POINT", 900, 2300, P(-20.5, r.ground + 5.0, -1.0), None))
    for (x, z, f) in ((17.0, 8.0, -1), (17.0, 22.0, -1), (-20.0, 14.0, 1)):
        L.append(lightmap.blackbody_light(f"porch{z}", "POINT", 180, 3000, P(x + f * 2.6, r.ground + 2.9, z), None))
    L.append(lightmap.blackbody_light("floorwork", "POINT", 2000, 2100, P(0.0, 3.2, 3.6), None, radius=0.5))
    L.append(lightmap.blackbody_light("board", "POINT", 500, 2100, P(0.0, r.board_y + 2.2, -r.half_at(r.board_y) - 1.2), None))
    if r.afloat:
        L += hull_of(r).night_lights(r, lightmap.blackbody_light, P)
    return L


def bake_vertex_light(ob: bpy.types.Object, samples: int) -> np.ndarray:
    """Bakes the light falling on each vertex (direct + bounced, no paint)
    into a colour attribute and returns it as an (n, 3) array."""
    me = ob.data
    attr = me.color_attributes.get("bake") or me.color_attributes.new("bake", "FLOAT_COLOR", "POINT")
    me.color_attributes.active_color = attr
    scene = bpy.context.scene
    scene.cycles.samples = samples
    scene.render.bake.target = "VERTEX_COLORS"
    scene.render.bake.use_pass_direct = True
    scene.render.bake.use_pass_indirect = True
    scene.render.bake.use_pass_color = False
    lightmap.select_only(ob)
    t0 = time.time()
    bpy.ops.object.bake(type="DIFFUSE", pass_filter={"DIRECT", "INDIRECT"}, target="VERTEX_COLORS", use_clear=True)
    log(f"{ob.name}: vertex light, {len(me.vertices)} vertices x {samples} samples in {time.time() - t0:.0f}s")
    px = np.empty(len(me.vertices) * 4, dtype=np.float32)
    attr.data.foreach_get("color", px)
    scene.render.bake.target = "IMAGE_TEXTURES"
    return px.reshape(-1, 4)[:, :3].copy()


def vertex_scale(v: np.ndarray) -> float:
    lit = v.max(axis=1)
    lit = lit[lit > 1e-4]
    peak = float(np.percentile(lit, 99.5)) if lit.size else 1.0
    return max(0.25, math.ceil(peak / 0.95 * 4) / 4)


def bake_and_export(args, lm: bpy.types.Object, vl: bpy.types.Object, lamps: bpy.types.Object, r: land.Rig) -> None:
    q = QUALITY[args.quality]
    out = Path(args.out or (HERE / "out" / args.rig))
    out.mkdir(parents=True, exist_ok=True)
    lightmap.configure_cycles(q["samples"], args.threads)
    lightmap_unwrap(lm, q["size"], q["margin"])
    scales = {"day": 1.0, "night": 1.0, "vertexDay": 1.0, "vertexNight": 1.0}
    if not args.no_bake:
        lamps.hide_render = True
        mask = lightmap.coverage_mask(lm, q["size"])
        set_world("#a9c0dc", 1.0)
        sun = day_lights()
        scales["day"] = lightmap.bake(lm, "day", q, out, mask)
        v_day = bake_vertex_light(vl, q["vsamples"])
        for o in sun:
            o.hide_render = True
        set_world("#000000", 0.0)
        night_lights(r)
        scales["night"] = lightmap.bake(lm, "night", q, out, mask)
        v_night = bake_vertex_light(vl, q["vsamples"])
        lamps.hide_render = False
        # Vertex light: day RGB in the colour, the floods' strength in alpha,
        # each over its scale and square-rooted (8 bits keep the darks).
        scales["vertexDay"] = vertex_scale(v_day)
        night_lum = v_night @ np.array([0.2126, 0.7152, 0.0722], np.float32)
        scales["vertexNight"] = vertex_scale(night_lum[:, None])
        rgba = np.concatenate(
            [np.sqrt(np.clip(v_day / scales["vertexDay"], 0, 1)), np.sqrt(np.clip(night_lum / scales["vertexNight"], 0, 1))[:, None]],
            axis=1,
        ).astype(np.float32)
        me = vl.data
        light = me.color_attributes.new("light", "FLOAT_COLOR", "POINT")
        light.data.foreach_set("color", rgba.ravel())
        me.color_attributes.remove(me.color_attributes["bake"])
        me.color_attributes.active_color = me.color_attributes["light"]
        log(f"vertex scales: day {scales['vertexDay']}, night {scales['vertexNight']}")
    for ob in (lm, vl, lamps):
        ob.data.uv_layers.active_index = 0
        ob.data.uv_layers["uv0"].active_render = True
    bpy.ops.export_scene.gltf(
        filepath=str(out / "rig_raw.glb"),
        export_format="GLB",
        use_selection=False,
        export_extras=True,
        export_texcoords=True,
        export_normals=True,
        export_tangents=False,
        export_materials="EXPORT",
        export_image_format="NONE",
        export_vertex_color="NAME",
        export_vertex_color_name="light",
        export_all_vertex_colors=False,
        export_cameras=False,
        export_lights=False,
        export_yup=True,
        export_apply=False,
    )
    tris = {o.name: sum(len(p.vertices) - 2 for p in o.data.polygons) for o in (lm, vl, lamps)}
    manifest = {
        "version": 2,
        "rig": args.rig,
        "quality": args.quality,
        "lightmapSize": q["size"],
        "dayScale": scales["day"],
        "nightScale": scales["night"],
        "vertexDayScale": scales["vertexDay"],
        "vertexNightScale": scales["vertexNight"],
        "samples": q["samples"],
        "vertexSamples": q["vsamples"],
        "blender": bpy.app.version_string,
        "inputHash": os.environ.get("RIG_INPUT_HASH") or input_hash(),
        "baked": not args.no_bake,
        "triangles": sum(tris.values()),
        "trianglesBy": tris,
    }
    (out / "rig_bake.json").write_text(json.dumps(manifest, indent=2) + "\n")
    log(f"done: {json.dumps(manifest)}")


def input_files() -> list[Path]:
    """Everything a bake depends on, in a fixed order."""
    files = [ROOT / "src/data/rig/kit.json", ROOT / "src/data/rig/kit-materials.json", ROOT / "scripts/rigkit-pack.mjs", HERE.parent / "lightmap.py"]
    files += sorted(HERE.glob("*.py"))
    files += [ROOT / p for p in sorted(set(MATS["textures"].values()))]
    return files


def input_hash() -> str:
    h = hashlib.sha256()
    for p in input_files():
        h.update(p.read_bytes())
    # Of render.json, only the part a deck is built from.
    h.update(json.dumps(ship.SHIP, sort_keys=True).encode())
    return h.hexdigest()[:16]


def main() -> None:
    args = parse_args()
    bpy.ops.wm.read_factory_settings(use_empty=True)
    make_materials()
    lm, vl, lamps, r = build(args.rig)
    for ob in (lm, vl, lamps):
        box_project_uv(ob)
    if args.look:
        look(args.look, r, args.look_at)
        return
    bake_and_export(args, lm, vl, lamps, r)


if __name__ == "__main__":
    try:
        main()
    except SystemExit:
        raise
    except Exception:
        import traceback

        traceback.print_exc()
        sys.exit(1)
