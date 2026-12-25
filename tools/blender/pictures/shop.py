"""
Catalogue pictures for Flare Stack's career Shop (the rig kit you can buy),
rendered in Blender with Cycles. Our own models, built here from simple
shapes, CC0 like the rest of the rig kit (tools/blender/rigkit/).

Every item stands in the same little set, so the shop reads as one
catalogue: a steel deck under a sodium flood (the warm key light, as on the
rig at night), a cool rim light from the dusk sky behind, and that sky as
the background, matching the rig pictures on the Rigs tab
(docs/LOOK.md, "Card pictures").

    blender --background --factory-startup --python tools/blender/pictures/shop.py -- \
        --out /tmp/shop [--only pipeHandler,extraPump] [--size 512] [--samples 96]

Writes kit-<id>.png for each item; scripts/thumbs.mjs --png <dir> turns them into the
small WebP files the game loads (src/ui/pictures/).
"""

from __future__ import annotations

import argparse
import math
import sys
from pathlib import Path

import bpy
from mathutils import Euler, Vector

ROOT = Path(__file__).resolve().parents[3]
TEX = ROOT / "tools" / "blender" / "rigkit" / "textures"


# --- Colours (sRGB hex, the game's own paint where it has one) ----------------

PAINT = {
    "machine": "#d9852b",  # render.json colours.machine: the handler and roughneck orange
    "derrick": "#f2c230",  # safety yellow
    "red": "#9a3428",  # mud pump power end (kit-materials.json red)
    "blue": "#35566f",  # motors (kit-materials.json blue)
    "white": "#d8d4c8",
    "steel": "#8a8d90",
    "steelDark": "#3a3d40",
    "tank": "#7a7f76",
    "pipe": "#6d7072",
    "rubber": "#161616",
    "deck": "#3b3631",
    "screen": "#0d1a14",
}


def lin(h: str) -> tuple[float, float, float, float]:
    n = int(h.lstrip("#"), 16)
    out = []
    for c in ((n >> 16) & 255, (n >> 8) & 255, n & 255):
        v = c / 255
        out.append(v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4)
    return (out[0], out[1], out[2], 1.0)


_mats: dict[str, bpy.types.Material] = {}


def mat(name: str) -> bpy.types.Material:
    """The set's materials: paint (a little worn), steel, chrome, rubber, glass, lamps."""
    if name in _mats:
        return _mats[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes["Principled BSDF"]
    spec = {
        "machine": dict(colour="machine", rough=0.42, worn=True),
        "derrick": dict(colour="derrick", rough=0.45, worn=True),
        "red": dict(colour="red", rough=0.4, worn=True),
        "blue": dict(colour="blue", rough=0.45, worn=True),
        "white": dict(colour="white", rough=0.5, worn=True),
        "steel": dict(colour="steel", rough=0.38, metal=0.9),
        "steelDark": dict(colour="steelDark", rough=0.55, metal=0.6, worn=True),
        "chrome": dict(colour="#e8e8e8", rough=0.08, metal=1.0),
        "pipe": dict(colour="pipe", rough=0.35, metal=0.85),
        "rubber": dict(colour="rubber", rough=0.85),
        "screen": dict(colour="screen", rough=0.2),
        "tank": dict(colour="tank", rough=0.6, worn=True),
        "deckGrit": dict(colour="#5a4c3c", rough=0.95),
        "planks": dict(colour="#6b5a44", rough=0.85, worn=True),
    }.get(name, dict(colour=name, rough=0.5))
    col = lin(PAINT.get(spec["colour"], spec["colour"]))
    b.inputs["Roughness"].default_value = spec["rough"]
    b.inputs["Metallic"].default_value = spec.get("metal", 0.0)
    if spec.get("worn"):
        # Paint times the kit's grime map, so the steel looks used, not new.
        tex = nt.nodes.new("ShaderNodeTexImage")
        tex.image = bpy.data.images.load(str(TEX / "grime.jpg"), check_existing=True)
        tex.projection = "BOX"
        tex.projection_blend = 0.3
        coord = nt.nodes.new("ShaderNodeTexCoord")
        mapping = nt.nodes.new("ShaderNodeMapping")
        mapping.inputs["Scale"].default_value = (0.6, 0.6, 0.6)
        nt.links.new(coord.outputs["Object"], mapping.inputs["Vector"])
        nt.links.new(mapping.outputs["Vector"], tex.inputs["Vector"])
        mix = nt.nodes.new("ShaderNodeMix")
        mix.data_type = "RGBA"
        mix.blend_type = "MULTIPLY"
        mix.inputs["Factor"].default_value = 0.55
        mix.inputs[6].default_value = col
        nt.links.new(tex.outputs["Color"], mix.inputs[7])
        nt.links.new(mix.outputs[2], b.inputs["Base Color"])
    else:
        b.inputs["Base Color"].default_value = col
    if name.startswith("lamp"):
        b.inputs["Emission Color"].default_value = col
        b.inputs["Emission Strength"].default_value = 6.0
    _mats[name] = m
    return m


def lamp_mat(name: str, colour: str, strength: float) -> bpy.types.Material:
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = lin(colour)
    b.inputs["Emission Color"].default_value = lin(colour)
    b.inputs["Emission Strength"].default_value = strength
    _mats[name] = m
    return m


def hazard_mat() -> bpy.types.Material:
    """Yellow and black stripes (the kit's hazard texture)."""
    if "hazard" in _mats:
        return _mats["hazard"]
    m = bpy.data.materials.new("hazard")
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes["Principled BSDF"]
    b.inputs["Roughness"].default_value = 0.5
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = bpy.data.images.load(str(TEX / "hazard.jpg"), check_existing=True)
    tex.projection = "BOX"
    coord = nt.nodes.new("ShaderNodeTexCoord")
    mapping = nt.nodes.new("ShaderNodeMapping")
    mapping.inputs["Scale"].default_value = (1.5, 1.5, 1.5)
    nt.links.new(coord.outputs["Object"], mapping.inputs["Vector"])
    nt.links.new(mapping.outputs["Vector"], tex.inputs["Vector"])
    nt.links.new(tex.outputs["Color"], b.inputs["Base Color"])
    _mats["hazard"] = m
    return m


# --- Shapes (Blender coordinates: metres, z up, the item centred on 0, 0) ----


def _finish(ob: bpy.types.Object, material, bevel: float, smooth: bool = False) -> bpy.types.Object:
    ob.data.materials.append(material if isinstance(material, bpy.types.Material) else mat(material))
    if bevel > 0:
        mod = ob.modifiers.new("bevel", "BEVEL")
        mod.width = bevel
        mod.segments = 2
        mod.limit_method = "ANGLE"
    if smooth:
        bpy.ops.object.shade_smooth()
    return ob


def box(size, at, material, bevel: float = 0.02, rot=(0, 0, 0)) -> bpy.types.Object:
    bpy.ops.mesh.primitive_cube_add(size=1, location=at, rotation=rot)
    ob = bpy.context.object
    ob.scale = size
    bpy.ops.object.transform_apply(scale=True)
    return _finish(ob, material, bevel)


def cyl(r: float, length: float, at, material, axis: str = "z", rot=None, n: int = 32, bevel: float = 0.01, r2: float | None = None) -> bpy.types.Object:
    turn = {"x": (0, math.pi / 2, 0), "y": (math.pi / 2, 0, 0), "z": (0, 0, 0)}[axis]
    if r2 is None:
        bpy.ops.mesh.primitive_cylinder_add(vertices=n, radius=r, depth=length, location=at, rotation=rot or turn)
    else:
        bpy.ops.mesh.primitive_cone_add(vertices=n, radius1=r, radius2=r2, depth=length, location=at, rotation=rot or turn)
    ob = bpy.context.object
    return _finish(ob, material, bevel, smooth=True)


def sphere(r: float, at, material, n: int = 32) -> bpy.types.Object:
    bpy.ops.mesh.primitive_uv_sphere_add(segments=n, ring_count=n // 2, radius=r, location=at)
    ob = bpy.context.object
    return _finish(ob, material, 0, smooth=True)


def rod(a, b, r: float, material, n: int = 20) -> bpy.types.Object:
    """A round bar from point a to point b."""
    a, b = Vector(a), Vector(b)
    d = b - a
    ob = cyl(r, d.length, (a + b) / 2, material, n=n, bevel=0)
    ob.rotation_mode = "QUATERNION"
    ob.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(d.normalized())
    return ob


def beam(a, b, w: float, h: float, material) -> bpy.types.Object:
    """A square-section member from a to b (h is its depth across)."""
    a, b = Vector(a), Vector(b)
    d = b - a
    bpy.ops.mesh.primitive_cube_add(size=1, location=(a + b) / 2)
    ob = bpy.context.object
    ob.scale = (w, h, d.length)
    bpy.ops.object.transform_apply(scale=True)
    ob.rotation_mode = "QUATERNION"
    ob.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(d.normalized())
    return _finish(ob, material, 0.01)


class Frame:
    """Builds parts in a tilted frame: shapes made inside `with Frame(...)` are
    parented to an empty at `at`, turned by `rot` (radians, x y z), so their
    coordinates are local to it."""

    def __init__(self, at, rot) -> None:
        bpy.ops.object.empty_add(location=at, rotation=rot)
        self.empty = bpy.context.object
        self.before: set[str] = set()

    def __enter__(self) -> "Frame":
        self.before = {o.name for o in bpy.data.objects}
        return self

    def __exit__(self, *exc) -> None:
        for o in bpy.data.objects:
            if o.name not in self.before and o.parent is None and o is not self.empty:
                o.parent = self.empty


def torus(R: float, r: float, at, material, axis: str = "z") -> bpy.types.Object:
    turn = {"x": (0, math.pi / 2, 0), "y": (math.pi / 2, 0, 0), "z": (0, 0, 0)}[axis]
    bpy.ops.mesh.primitive_torus_add(major_radius=R, minor_radius=r, major_segments=40, minor_segments=12, location=at, rotation=turn)
    ob = bpy.context.object
    return _finish(ob, material, 0, smooth=True)


def handwheel(at, axis: str = "x", R: float = 0.22, material: str = "red") -> None:
    """A valve's handwheel: a rim, a hub and three spokes."""
    torus(R, 0.022, at, material, axis)
    a = Vector(at)
    for k in range(3):
        t = k * 2 * math.pi / 3
        off = {"x": Vector((0, math.cos(t), math.sin(t))), "y": Vector((math.cos(t), 0, math.sin(t))), "z": Vector((math.cos(t), math.sin(t), 0))}[axis]
        rod(tuple(a), tuple(a + off * R), 0.015, material, 8)


def gate_valve(at, axis: str = "x", size: float = 1.0, wheel: str = "red") -> None:
    """A flanged gate valve: body, bonnet and handwheel on top."""
    x, y, z = at
    cyl(0.16 * size, 0.42 * size, at, "steelDark", axis=axis, n=24)
    box((0.26 * size, 0.26 * size, 0.3 * size), (x, y, z + 0.08 * size), "steelDark", 0.02)
    rod((x, y, z + 0.2 * size), (x, y, z + 0.55 * size), 0.025 * size, "chrome", 10)
    handwheel((x, y, z + 0.55 * size), "z", 0.2 * size, wheel)


def screen_mat(name: str, draw) -> bpy.types.Material:
    """A lit screen: draw(px) paints an RGB numpy array (rows from the bottom), shown as emission."""
    import numpy as np

    w, h = 256, 160
    px = np.zeros((h, w, 3), dtype=np.float32)
    px[:] = (0.02, 0.03, 0.03)
    draw(px)
    img = bpy.data.images.new(name, w, h)
    rgba = np.ones((h, w, 4), dtype=np.float32)
    rgba[:, :, :3] = px
    img.pixels.foreach_set(rgba.ravel())
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (0, 0, 0, 1)
    b.inputs["Roughness"].default_value = 0.15
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = img
    nt.links.new(tex.outputs["Color"], b.inputs["Emission Color"])
    b.inputs["Emission Strength"].default_value = 2.5
    return m


def plane(w: float, h: float, at, rot, material) -> bpy.types.Object:
    """A flat rectangle (for screens and labels), w x h, facing +z before `rot`."""
    bpy.ops.mesh.primitive_plane_add(size=1, location=at, rotation=rot)
    ob = bpy.context.object
    ob.scale = (w, h, 1)
    bpy.ops.object.transform_apply(scale=True)
    ob.data.materials.append(material)
    return ob


def trend(px, colour, seed: float, base: float = 0.5, wiggle: float = 0.18, thick: int = 2) -> None:
    """A trend line across a screen (deterministic wiggle from `seed`)."""
    h, w, _ = px.shape
    for x in range(8, w - 8):
        v = base + wiggle * (math.sin(x * 0.05 + seed) * 0.6 + math.sin(x * 0.13 + seed * 2.1) * 0.3 + math.sin(x * 0.31 + seed * 3.7) * 0.1)
        y = int(v * h)
        px[max(0, y - thick) : y + thick, x] = colour


def grid(px, colour=(0.05, 0.08, 0.08), step: int = 32) -> None:
    px[::step, :] = colour
    px[:, ::step] = colour


def hydraulic(a, b, r: float = 0.07) -> None:
    """A hydraulic ram: a painted barrel from a, a chrome rod out to b."""
    a, b = Vector(a), Vector(b)
    mid = a + (b - a) * 0.55
    rod(a, mid, r, "steelDark")
    rod(mid - (b - a) * 0.05, b, r * 0.55, "chrome")
    sphere(r * 0.9, a, "steelDark", 16)
    sphere(r * 0.7, b, "steelDark", 16)


def drill_pipe(a, b, r: float = 0.064) -> None:
    """A joint of drill pipe: the tube, a tool joint (fatter) at each end."""
    a, b = Vector(a), Vector(b)
    d = (b - a).normalized()
    rod(a + d * 0.4, b - d * 0.4, r, "pipe", 24)
    rod(a, a + d * 0.45, r * 1.45, "steel", 24)
    rod(b - d * 0.45, b, r * 1.45, "steel", 24)


def rail(points, h: float = 1.05, material: str = "derrick") -> None:
    """A handrail along points on the deck: posts, a top rail and a knee rail."""
    for p in points:
        rod((p[0], p[1], p[2]), (p[0], p[1], p[2] + h), 0.025, material, 12)
    for a, b in zip(points, points[1:]):
        for z in (h, h * 0.5):
            rod((a[0], a[1], a[2] + z), (b[0], b[1], b[2] + z), 0.022, material, 12)


# --- The set --------------------------------------------------------------------


def clear() -> None:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    _mats.clear()


def stage(view: dict) -> None:
    """The deck, the lights and the sky around an item; view places the camera."""
    scene = bpy.context.scene
    # Sky: deep blue overhead, a dusk glow low behind the item (the rig pictures' blue hour).
    world = bpy.data.worlds.new("dusk")
    scene.world = world
    world.use_nodes = True
    nt = world.node_tree
    bg = nt.nodes["Background"]
    grad = nt.nodes.new("ShaderNodeTexGradient")
    coord = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    nt.links.new(coord.outputs["Generated"], sep.inputs["Vector"])
    nt.links.new(sep.outputs["Z"], ramp.inputs["Fac"])
    els = ramp.color_ramp.elements
    els[0].position = 0.0
    els[0].color = lin("#c98a6e")
    els[1].position = 0.5
    els[1].color = lin("#070d22")
    mid = els.new(0.06)
    mid.color = lin("#5a5278")
    mid2 = els.new(0.2)
    mid2.color = lin("#18213f")
    nt.links.new(ramp.outputs["Color"], bg.inputs["Color"])
    bg.inputs["Strength"].default_value = 0.6
    del grad

    # The deck: a big plate of dark steel, its far edge lost in the dusk.
    bpy.ops.mesh.primitive_plane_add(size=4000, location=(0, 0, 0))
    deck = bpy.context.object
    m = bpy.data.materials.new("deck")
    m.use_nodes = True
    dn = m.node_tree
    b = dn.nodes["Principled BSDF"]
    b.inputs["Roughness"].default_value = 0.8
    tex = dn.nodes.new("ShaderNodeTexImage")
    tex.image = bpy.data.images.load(str(TEX / "grime.jpg"), check_existing=True)
    tc = dn.nodes.new("ShaderNodeTexCoord")
    mp = dn.nodes.new("ShaderNodeMapping")
    mp.inputs["Scale"].default_value = (0.35, 0.35, 0.35)
    dn.links.new(tc.outputs["Object"], mp.inputs["Vector"])
    dn.links.new(mp.outputs["Vector"], tex.inputs["Vector"])
    mix = dn.nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    mix.blend_type = "MULTIPLY"
    mix.inputs["Factor"].default_value = 0.7
    mix.inputs[6].default_value = lin(PAINT["deck"])
    dn.links.new(tex.outputs["Color"], mix.inputs[7])
    # Away from the flood the deck falls off into the dusk, so the far edge never shows.
    s = view.get("scale", 1.0)
    dist = dn.nodes.new("ShaderNodeVectorMath")
    dist.operation = "LENGTH"
    dn.links.new(tc.outputs["Object"], dist.inputs[0])
    fall = dn.nodes.new("ShaderNodeMapRange")
    fall.inputs["From Min"].default_value = 10 * s
    fall.inputs["From Max"].default_value = 45 * s
    dn.links.new(dist.outputs["Value"], fall.inputs["Value"])
    far = dn.nodes.new("ShaderNodeMix")
    far.data_type = "RGBA"
    dn.links.new(fall.outputs["Result"], far.inputs["Factor"])
    dn.links.new(mix.outputs[2], far.inputs[6])
    far.inputs[7].default_value = lin("#0a0a0e")
    dn.links.new(far.outputs[2], b.inputs["Base Color"])
    deck.data.materials.append(m)

    # Key: the sodium flood, high and to the front left, a warm pool on the deck.
    bpy.ops.object.light_add(type="SPOT", location=(-3 * s, -7 * s, 11 * s))
    key = bpy.context.object
    key.data.energy = 9000 * s * s
    key.data.color = (1.0, 0.62, 0.3)
    key.data.spot_size = math.radians(70)
    key.data.spot_blend = 0.6
    key.data.shadow_soft_size = 0.4 * s
    key.rotation_euler = (Vector(view["target"]) - key.location).to_track_quat("-Z", "Y").to_euler()
    # Rim: the cold sky behind, edging the item in blue.
    bpy.ops.object.light_add(type="AREA", location=(5 * s, 9 * s, 5 * s))
    rim = bpy.context.object
    rim.data.energy = 2500 * s * s
    rim.data.color = (0.45, 0.6, 1.0)
    rim.data.size = 6 * s
    rim.rotation_euler = (Vector(view["target"]) - rim.location).to_track_quat("-Z", "Y").to_euler()
    # Fill: a second, dimmer flood from the right so shadows aren't black.
    bpy.ops.object.light_add(type="AREA", location=(9 * s, -5 * s, 4 * s))
    fill = bpy.context.object
    fill.data.energy = 500 * s * s
    fill.data.color = (1.0, 0.8, 0.6)
    fill.data.size = 5 * s
    fill.rotation_euler = (Vector(view["target"]) - fill.location).to_track_quat("-Z", "Y").to_euler()

    bpy.ops.object.camera_add(location=view["camera"])
    cam = bpy.context.object
    cam.data.lens = view.get("lens", 50)
    cam.data.sensor_width = 36
    cam.rotation_euler = (Vector(view["target"]) - cam.location).to_track_quat("-Z", "Y").to_euler()
    scene.camera = cam


# --- The items ------------------------------------------------------------------


def pipe_handler() -> dict:
    """The catwalk machine of the automatic pipe handler: its trough has
    lifted a joint of drill pipe up the V-door ramp toward the rig floor,
    a skate pushing it from behind (src/render/rigkit/handler.ts)."""
    L = 9.0
    # The catwalk: a raised deck with yellow edges, the machine's skid on it.
    box((L + 1.6, 2.4, 1.0), (0, 0, 0.5), "steelDark", 0.03)
    for y in (-1.2, 1.2):
        box((L + 1.6, 0.08, 0.1), (0, y, 1.0), "derrick", 0.01)
    for y in (-0.45, 0.45):
        box((L, 0.18, 0.3), (0, y, 1.15), "machine", 0.02)
    # The rig floor ahead: its edge, the yellow handrail and a leg of the substructure.
    fx = L / 2 + 3.2
    box((4.0, 6.0, 0.4), (fx + 2.0, 0, 4.6), "steelDark", 0.03)
    box((4.0, 6.0, 0.06), (fx + 2.0, 0, 4.83), "steel", 0.01)
    rail([(fx + 0.1, -3.0, 4.86), (fx + 0.1, -1.0, 4.86)], 1.05)
    rail([(fx + 0.1, 1.0, 4.86), (fx + 0.1, 3.0, 4.86)], 1.05)
    for y in (-2.6, 2.6):
        box((0.35, 0.35, 4.4), (fx + 0.3, y, 2.2), "steelDark", 0.02)
        beam((fx + 0.3, y, 0.2), (fx + 3.6, y, 4.2), 0.18, 0.18, "steelDark")
    # The V-door ramp from the catwalk's end up to the floor.
    ramp_len = math.hypot(fx - L / 2, 4.8 - 1.05)
    ramp_rise = math.atan2(4.8 - 1.05, fx - L / 2)
    with Frame((L / 2, 0, 1.05), (0, -ramp_rise, 0)):
        box((ramp_len, 1.5, 0.08), (ramp_len / 2, 0, 0), "steel", 0.01)
        for side in (-1, 1):
            box((ramp_len, 0.08, 0.3), (ramp_len / 2, side * 0.75, 0.12), "derrick", 0.01)
    # The trough: hinged at the back of the skid, its front end up the ramp.
    tilt = math.radians(17)
    with Frame((-L / 2 + 0.4, 0, 1.35), (0, -tilt, 0)):
        box((L, 0.8, 0.14), (L / 2, 0, 0), "machine", 0.03)
        for side in (-1, 1):
            box((L, 0.06, 0.24), (L / 2, side * 0.42, 0.1), "machine", 0.015, (side * math.radians(35), 0, 0))
        box((0.45, 0.84, 0.16), (L - 0.22, 0, 0.01), hazard_mat(), 0.02)
        cyl(0.09, 0.7, (L - 0.02, 0, 0.16), "chrome", axis="y")
        # The joint riding up, its pin end out past the roller; the skate behind.
        drill_pipe((1.2, 0, 0.17), (L + 1.4, 0, 0.17), 0.075)
        box((0.5, 0.6, 0.46), (0.7, 0, 0.28), "machine", 0.04)
    # Rams lifting the trough.
    for y in (-0.3, 0.3):
        hydraulic((-0.6, y, 1.3), (2.9, y, 2.4), 0.08)
    # Pipe waiting on the rack beside the catwalk.
    for x in (-2.5, 2.5):
        box((0.25, 2.6, 0.9), (x, -2.8, 0.45), "steelDark", 0.02)
    for i in range(6):
        drill_pipe((-4.2, -1.9 - i * 0.17, 0.97), (4.2, -1.9 - i * 0.17, 0.97), 0.075)
    return {"camera": (1.0, -12.5, 5.6), "target": (2.2, 0, 2.3), "lens": 30, "scale": 1.1}


def mud_pump() -> dict:
    """A triplex mud pump on its skid: the red power end, three fluid-end
    modules with their caps, chrome pony rods between, the pulsation dampener
    on the discharge, the suction manifold below, and the AC motor on top
    driving through the belt guard (the extraPump upgrade)."""
    # Skid: deep side rails, cross members and a chequer-plate deck.
    for y in (-1.1, 1.1):
        box((6.6, 0.22, 0.42), (0.2, y, 0.21), "steelDark")
    for x in (-2.8, -1.0, 0.8, 2.6):
        box((0.18, 2.2, 0.3), (x, 0, 0.2), "steelDark")
    box((6.4, 2.2, 0.05), (0.2, 0, 0.44), "steelDark", 0.01)
    # Power end: a long box with a rounded top, bearing housings on its sides.
    box((2.8, 1.9, 1.3), (-1.0, 0, 1.12), "red", 0.06)
    cyl(0.95, 2.8, (-1.0, 0, 1.75), "red", axis="x", n=48, bevel=0.04)
    for y in (-1.0, 1.0):
        cyl(0.55, 0.22, (-1.5, y, 1.2), "red", axis="y", n=40, bevel=0.03)
        cyl(0.3, 0.1, (-1.5, y * 1.14, 1.2), "steelDark", axis="y", n=32)
    # Crosshead frame and the three pony rods out to the fluid end.
    box((0.5, 1.8, 1.1), (0.6, 0, 1.0), "red", 0.04)
    for i, y in enumerate((-0.55, 0.0, 0.55)):
        rod((0.85, y, 1.0), (1.75, y, 1.0), 0.07, "chrome", 24)
        cyl(0.17, 0.25, (1.62, y, 1.0), "steelDark", axis="x", n=24)
    # Spray guards over the rods (open at the sides).
    box((0.95, 1.8, 0.05), (1.3, 0, 1.55), "steelDark", 0.01)
    # Fluid end: three forged modules side by side, each with a suction and
    # discharge valve cover on top and a big cylinder cap on the front.
    for y in (-0.6, 0.0, 0.6):
        box((0.9, 0.56, 1.05), (2.25, y, 1.05), "steel", 0.04)
        cyl(0.2, 0.16, (2.78, y, 1.05), "steel", axis="x", n=32, bevel=0.02)
        cyl(0.14, 0.1, (2.9, y, 1.05), "steelDark", axis="x", n=8, bevel=0.01)
        cyl(0.17, 0.18, (2.25, y, 1.65), "steel", n=32, bevel=0.02)
        for k in range(6):
            a = k * math.pi / 3
            cyl(0.03, 0.06, (2.25 + 0.13 * math.cos(a), y + 0.13 * math.sin(a), 1.76), "steelDark", n=8, bevel=0)
    # Discharge: a manifold along the top to the dampener (a red sphere on a
    # neck, its gauge on top) and the strainer cross going off the side.
    rod((2.25, -0.95, 1.95), (2.25, 1.15, 1.95), 0.12, "steelDark", 24)
    for y in (-0.6, 0.0, 0.6):
        rod((2.25, y, 1.72), (2.25, y, 1.95), 0.08, "steelDark", 16)
    cyl(0.14, 0.4, (2.25, 0.0, 2.15), "steelDark", n=24)
    sphere(0.48, (2.25, 0.0, 2.68), "red", 48)
    cyl(0.12, 0.12, (2.25, 0.0, 3.18), "steelDark", n=24)
    cyl(0.09, 0.03, (2.25, 0.0, 3.26), "white", n=24)
    rod((2.25, 1.15, 1.95), (2.25, 1.6, 1.95), 0.14, "steelDark", 24)
    cyl(0.22, 0.08, (2.25, 1.6, 1.95), "steelDark", axis="y", n=32)
    # Suction: a fat manifold under the modules, a flanged inlet off the side.
    rod((2.4, -1.0, 0.68), (2.4, 1.0, 0.68), 0.18, "steelDark", 32)
    cyl(0.28, 0.08, (2.4, -1.05, 0.68), "steelDark", axis="y", n=32)
    rod((2.4, -1.05, 0.68), (2.4, -1.6, 0.68), 0.2, "blue", 32)
    # The motor on top of the power end, its blower box, and the belt guard.
    cyl(0.55, 2.0, (-1.3, -0.15, 3.15), "blue", axis="x", n=48, bevel=0.03)
    for k in range(9):
        cyl(0.58, 0.04, (-2.15 + k * 0.21, -0.15, 3.15), "blue", axis="x", n=48, bevel=0)
    box((0.7, 0.6, 0.45), (-1.3, -0.15, 3.85), "blue", 0.04)
    box((0.9, 0.9, 0.5), (-1.3, -0.15, 2.45), "steelDark", 0.03)
    box((0.9, 0.24, 2.3), (-1.7, 1.12, 2.1), "machine", 0.08)
    box((0.9, 0.24, 0.5), (-1.7, 1.12, 3.2), hazard_mat(), 0.05)
    # Handrail along the walkway side of the skid.
    rail([(-2.8, -1.1, 0.46), (-0.4, -1.1, 0.46), (0.8, -1.1, 0.46)], 1.0)
    return {"camera": (9.6, -7.4, 3.9), "target": (0.2, 0.1, 1.55), "lens": 38, "scale": 0.75}


def iron_roughneck() -> dict:
    """The iron roughneck on the rig floor: a column on its track, an arm
    reaching to the well centre carrying the spinner (two pairs of rollers)
    over the torque wrench's two jaws, a tool joint in its bite."""
    # The rig floor around it: steel plate, the rotary's master bushing, a yellow line.
    cyl(0.75, 0.06, (2.2, 0, 0.03), "steel", n=48)
    cyl(0.35, 0.07, (2.2, 0, 0.05), "steelDark", n=32)
    box((7.0, 0.08, 0.01), (0.5, -1.4, 0.005), "derrick", 0)
    # Track rails and the carriage.
    for y in (-0.45, 0.45):
        box((3.2, 0.14, 0.14), (-1.4, y, 0.07), "steel", 0.01)
    box((1.3, 1.2, 0.5), (-1.3, 0, 0.35), "machine", 0.05)
    # The column, its hydraulic lines, and the arm out to the well.
    box((0.6, 0.6, 2.6), (-1.3, 0, 1.9), "machine", 0.05)
    box((0.7, 0.7, 0.2), (-1.3, 0, 3.25), "machine", 0.04)
    for y in (-0.2, 0.0, 0.2):
        rod((-1.62, y, 0.7), (-1.62, y, 3.0), 0.025, "rubber", 10)
    beam((-1.0, 0, 1.6), (1.4, 0, 1.25), 0.32, 0.42, "machine")
    beam((-1.0, 0, 2.5), (1.4, 0, 1.95), 0.26, 0.3, "machine")
    hydraulic((-1.0, 0.28, 1.0), (0.6, 0.28, 1.4), 0.06)
    hydraulic((-1.0, -0.28, 1.0), (0.6, -0.28, 1.4), 0.06)
    # The tool head: a frame holding the spinner above the wrench.
    box((0.25, 1.5, 1.7), (1.35, 0, 1.25), "machine", 0.04)
    # Torque wrench: two thick jaws, one over the other, open toward the well.
    for z in (0.55, 0.9):
        box((1.0, 1.3, 0.28), (1.95, 0, z), "machine", 0.05)
        cyl(0.32, 0.3, (2.2, 0, z), "steelDark", n=32)
        box((0.4, 0.1, 0.18), (2.45, -0.5, z), "steel", 0.02)
        box((0.4, 0.1, 0.18), (2.45, 0.5, z), "steel", 0.02)
    # Spinner: two pairs of grey rollers that spin the pipe in.
    box((0.9, 1.3, 0.4), (1.9, 0, 1.55), "machine", 0.05)
    for y in (-0.38, 0.38):
        cyl(0.16, 0.5, (2.15, y, 1.55), "steel", n=24)
    box((0.3, 1.6, 0.06), (1.9, 0, 1.79), hazard_mat(), 0.01)
    # The tool joint in its bite: pipe above and below, the fat joint at the jaws.
    drill_pipe((2.2, 0, 0.0), (2.2, 0, 3.6), 0.07)
    cyl(0.1, 0.55, (2.2, 0, 0.75), "steel", n=24)
    lamp = lamp_mat("beacon", "#ff9a2e", 25)
    cyl(0.07, 0.14, (-1.3, 0.25, 3.42), lamp, n=16)
    return {"camera": (5.6, -4.8, 2.9), "target": (0.7, 0, 1.5), "lens": 32, "scale": 0.6}


def pvt() -> dict:
    """Electronic pit sensors: the mud tanks with a float sensor in each pit,
    their cables running to a readout on the handrail (the PVT upgrade)."""
    H = 2.4
    box((7.0, 3.0, H), (0, 0, H / 2), "tank", 0.03)
    for x in [-3.0 + i * 1.0 for i in range(7)]:
        box((0.08, 0.1, H - 0.2), (x, -1.53, H / 2), "tank", 0.01)
    # Grating deck with the pits open under it: three openings of brown mud.
    box((7.2, 3.2, 0.06), (0, 0, H + 0.03), "steel", 0.01)
    mud = bpy.data.materials.new("mud")
    mud.use_nodes = True
    mb = mud.node_tree.nodes["Principled BSDF"]
    mb.inputs["Base Color"].default_value = lin("#4a3a2a")
    mb.inputs["Roughness"].default_value = 0.15
    for x in (-2.3, 0.0, 2.3):
        box((1.6, 2.0, 0.07), (x, 0, H + 0.035), "steelDark", 0.01)
        plane(1.4, 1.8, (x, 0, H + 0.075), (0, 0, 0), mud)
        # The float sensor: a mast over the pit, its float on the mud.
        rod((x + 0.55, -0.7, H + 0.07), (x + 0.55, -0.7, H + 1.4), 0.04, "steel", 12)
        box((0.22, 0.18, 0.28), (x + 0.55, -0.7, H + 1.5), "white", 0.02)
        rod((x + 0.55, -0.7, H + 1.36), (x + 0.2, -0.3, H + 0.12), 0.015, "steel", 8)
        sphere(0.12, (x + 0.2, -0.3, H + 0.12), "machine", 20)
        rod((x + 0.55, -0.81, H + 1.5), (x + 0.55, -1.45, H + 1.15), 0.012, "rubber", 8)
    # Agitator motors between the pits.
    for x in (-1.15, 1.15):
        cyl(0.22, 0.45, (x, 0.6, H + 0.3), "blue", n=24)
        box((0.4, 0.3, 0.3), (x, 0.6, H + 0.68), "blue", 0.03)
    rail([(-3.5, -1.55, H + 0.06), (0.0, -1.55, H + 0.06), (3.5, -1.55, H + 0.06)], 1.05)
    # The readout on the rail: total pit volume and its trend.
    cable = [(-2.0, -1.45, H + 1.15), (2.6, -1.45, H + 1.15)]
    rod(cable[0], cable[1], 0.015, "rubber", 8)
    box((0.7, 0.14, 0.5), (2.9, -1.62, H + 1.25), "white", 0.03)

    def draw(px):
        grid(px)
        trend(px, (0.1, 0.9, 0.5), 1.3, 0.45, 0.12)
        trend(px, (0.9, 0.85, 0.7), 4.0, 0.7, 0.06, 1)

    plane(0.6, 0.38, (2.9, -1.70, H + 1.27), (math.pi / 2, 0, 0), screen_mat("pvtScreen", draw))
    return {"camera": (5.6, -6.6, 4.9), "target": (0.9, -0.5, 2.9), "lens": 32, "scale": 0.8}


def gas_detector() -> dict:
    """The gas detector and mud logger: a gas trap churning the returns in
    the possum belly, its line to a detector cabinet with a live gas trace
    and a warning beacon (the gasDetector upgrade)."""
    # The flowline box (possum belly) at the shaker's back, mud in it.
    box((2.6, 1.8, 1.2), (0, 0, 0.6), "blue", 0.04)
    mud = bpy.data.materials.new("mud")
    mud.use_nodes = True
    mb = mud.node_tree.nodes["Principled BSDF"]
    mb.inputs["Base Color"].default_value = lin("#4a3a2a")
    mb.inputs["Roughness"].default_value = 0.12
    plane(2.4, 1.6, (0, 0, 1.15), (0, 0, 0), mud)
    rod((-2.6, 0, 1.0), (-1.3, 0, 1.0), 0.2, "steelDark", 32)
    cyl(0.28, 0.08, (-1.3, 0, 1.0), "steelDark", axis="x", n=32)
    # The gas trap: a motor on a bracket over the mud, its pot dipping in.
    box((0.12, 1.9, 0.12), (0.3, 0, 1.3), "steel", 0.01)
    cyl(0.22, 0.6, (0.3, 0, 1.0), "steel", n=32)
    cyl(0.2, 0.42, (0.3, 0, 1.6), "machine", n=32)
    box((0.3, 0.3, 0.18), (0.3, 0, 1.9), "machine", 0.02)
    # Sample line off the trap to the cabinet.
    rod((0.3, 0.15, 1.85), (0.3, 1.6, 1.85), 0.025, "white", 10)
    rod((0.3, 1.6, 1.85), (1.6, 1.6, 1.85), 0.025, "white", 10)
    # The detector cabinet on its stand: door with a screen, a beacon on top.
    box((0.15, 0.15, 1.4), (1.9, 1.6, 0.7), "steelDark", 0.01)
    box((0.9, 0.5, 1.0), (1.9, 1.6, 1.8), "white", 0.04)

    def draw(px):
        grid(px)
        trend(px, (1.0, 0.7, 0.2), 2.2, 0.35, 0.2)
        h, w, _ = px.shape
        px[int(h * 0.75) : int(h * 0.75) + 2, 10 : w - 10] = (0.6, 0.15, 0.1)

    plane(0.62, 0.42, (1.9, 1.34, 1.9), (math.pi / 2, 0, 0), screen_mat("gasScreen", draw))
    box((0.2, 0.06, 0.08), (1.75, 1.34, 1.5), "screen", 0.01)
    lamp = lamp_mat("amberBeacon", "#ffab3a", 40)
    cyl(0.1, 0.22, (1.9, 1.6, 2.42), lamp, n=24)
    cyl(0.12, 0.06, (1.9, 1.6, 2.33), "steelDark", n=24)
    return {"camera": (5.6, -4.2, 3.2), "target": (0.7, 0.5, 1.35), "lens": 36, "scale": 0.55}


def flow_sensor() -> dict:
    """The return flow sensor: a run of flowline on its supports with a
    twin-tube (Coriolis) meter in it, a transmitter on top reading flow in
    against flow out (the flowSensor upgrade)."""
    Z = 1.5
    # The flowline either side of the meter, flanged, on two pipe stands.
    for s in (-1, 1):
        rod((s * 1.25, 0, Z), (s * 4.2, 0, Z), 0.24, "steelDark", 40)
        for x in (1.2, 1.32):
            cyl(0.4, 0.09, (s * x, 0, Z), "steel", axis="x", n=40)
        for k in range(8):
            a = k * math.pi / 4 + math.pi / 8
            cyl(0.03, 0.34, (s * 1.26, 0.33 * math.cos(a), Z + 0.33 * math.sin(a)), "chrome", axis="x", n=10, bevel=0)
        box((0.9, 0.9, 0.08), (s * 2.5, 0, 0.04), "steelDark", 0.01)
        rod((s * 2.5, 0, 0.08), (s * 2.5, 0, Z - 0.24), 0.08, "derrick", 20)
        torus(0.26, 0.05, (s * 2.5, 0, Z), "derrick", axis="x")
    # The meter's body, and its two curved tubes hanging below.
    box((2.2, 0.62, 0.56), (0, 0, Z), "blue", 0.08)
    for y in (-0.17, 0.17):
        torus(0.66, 0.1, (0, y, Z - 0.5), "steel", axis="y")
    # The brace between the tubes, with the pick-up coils.
    for x in (-0.55, 0.0, 0.55):
        box((0.12, 0.5, 0.14), (x, 0, Z - 0.5 - (0.66 if x == 0.0 else 0.4)), "machine", 0.02)
    # The transmitter on its neck: flow in and flow out drawing apart.
    cyl(0.09, 0.5, (0, 0, Z + 0.5), "steel", n=24)
    box((1.15, 0.34, 0.8), (0, 0, Z + 1.12), "white", 0.05)

    def draw(px):
        grid(px)
        h, w, _ = px.shape
        px[int(h * 0.38) : int(h * 0.38) + 4, 8 : w - 8] = (0.7, 0.75, 0.75)
        for i in range(8, w - 8):
            u = i / w
            y = int(h * (0.38 + 0.4 * max(0.0, u - 0.5) ** 1.4 * 2.2))
            px[y : y + 5, i] = (1.0, 0.68, 0.15)

    plane(0.96, 0.6, (0, -0.176, Z + 1.13), (math.pi / 2, 0, 0), screen_mat("flowScreen", draw))
    lamp = lamp_mat("flowBeacon", "#ffab3a", 40)
    cyl(0.08, 0.16, (0.42, 0, Z + 1.62), lamp, n=24)
    cyl(0.1, 0.05, (0.42, 0, Z + 1.54), "steelDark", n=24)
    rod((-0.45, 0.1, Z + 0.75), (-2.5, 0.12, Z + 0.3), 0.02, "rubber", 8)
    return {"camera": (3.4, -5.4, 2.9), "target": (0.05, 0, 1.55), "lens": 38, "scale": 0.5}


def shakers() -> dict:
    """Better shakers and centrifuge: a shale shaker with its screens tilted
    up toward the discharge and vibrator motors on its sides, and a
    decanting centrifuge on its stand behind (the shakers upgrade)."""
    # Shaker: the tank it sits on, the basket on springs, screens, motors.
    box((3.6, 2.2, 1.2), (0, 0, 0.6), "steelDark", 0.03)
    with Frame((0, 0, 1.6), (0, math.radians(-5), 0)):
        box((3.0, 1.8, 0.12), (0, 0, -0.2), "blue", 0.03)
        for y in (-0.93, 0.93):
            box((3.0, 0.1, 0.8), (0, y, 0.15), "blue", 0.03)
        for x in (-1.0, 0.0, 1.0):
            box((0.95, 1.7, 0.03), (x, 0, -0.1), "steel", 0.005)
            for k in range(8):
                box((0.95, 0.02, 0.035), (x, -0.75 + k * 0.215, -0.09), "steelDark", 0)
        for y in (-1.1, 1.1):
            cyl(0.22, 0.5, (0.2, y, 0.25), "blue", axis="y", n=32)
            cyl(0.18, 0.08, (0.2, y * 1.32, 0.25), "steelDark", axis="y", n=24)
    for x in (-1.3, 1.3):
        for y in (-0.95, 0.95):
            cyl(0.1, 0.35, (x, y, 1.35), "steel", n=16)
    # Back box (the possum belly) and the cuttings chute at the front.
    box((0.8, 2.0, 0.9), (-1.9, 0, 1.6), "blue", 0.03)
    with Frame((1.6, 0, 1.25), (0, math.radians(35), 0)):
        box((1.0, 1.6, 0.06), (0.5, 0, 0), "steel", 0.01)
    # Cuttings piled off the chute.
    pile = sphere(0.7, (2.5, 0, 0.0), "deckGrit", 24)
    pile.scale = (1.0, 1.3, 0.45)
    # Centrifuge behind: a long bowl on a stand, its motor at one end.
    for x in (-1.4, 1.4):
        box((0.12, 0.12, 1.6), (x, 3.0, 0.8), "steelDark", 0.01)
    box((3.4, 1.0, 0.12), (0, 3.0, 1.6), "steelDark", 0.01)
    cyl(0.42, 2.6, (0.1, 3.0, 2.15), "white", axis="x", n=48, bevel=0.03)
    cyl(0.32, 0.8, (-1.6, 3.0, 2.1), "blue", axis="x", n=32)
    box((0.4, 0.8, 0.5), (1.55, 3.0, 2.1), "white", 0.03)
    return {"camera": (6.6, -6.2, 4.4), "target": (0.1, 1.0, 1.4), "lens": 34, "scale": 0.7}


def autodriller() -> dict:
    """The autodriller: the driller's chair console in the doghouse, its
    screen holding weight on bit to a steady line, the brake handle and
    joystick at hand (the autodriller upgrade)."""
    # The doghouse floor and the console desk under the window.
    box((5.0, 4.0, 0.1), (0, 0, -0.05), "steelDark", 0.01)
    box((2.6, 0.9, 0.9), (0, 0.9, 0.45), "steelDark", 0.04)

    def top(px):
        grid(px)
        trend(px, (0.2, 0.8, 0.5), 1.1, 0.35, 0.08)
        trend(px, (0.95, 0.9, 0.75), 3.1, 0.65, 0.06)

    with Frame((0, 0.75, 0.92), (math.radians(25), 0, 0)):
        box((2.4, 0.7, 0.06), (0, 0, 0), "steelDark", 0.02)

        def wob(px):
            grid(px)
            h, w, _ = px.shape
            # Before the autodriller: weight bouncing; after: held on the line.
            for x in range(8, w - 8):
                v = 0.55 + (0.16 * math.sin(x * 0.25) if x < w * 0.45 else 0.012 * math.sin(x * 0.4))
                y = int(v * h)
                px[y - 2 : y + 2, x] = (0.95, 0.9, 0.75)
            px[int(0.55 * h) - 1 : int(0.55 * h) + 1, int(w * 0.45) :] = (0.2, 0.8, 0.5)
            px[10:h - 10, int(w * 0.45) : int(w * 0.45) + 2] = (0.3, 0.3, 0.3)

        def gauges(px):
            grid(px)
            trend(px, (0.5, 0.75, 1.0), 0.4, 0.3, 0.08)
            trend(px, (0.95, 0.9, 0.75), 2.5, 0.65, 0.05)

        plane(1.05, 0.62, (-0.58, 0.02, 0.04), (0, 0, 0), screen_mat("wobScreen", top))
        plane(1.05, 0.62, (0.58, 0.02, 0.04), (0, 0, 0), screen_mat("gaugeScreen", gauges))
    # The upper screen panel on a stand behind.
    box((2.4, 0.12, 0.8), (0, 1.35, 1.65), "steelDark", 0.03)

    plane(2.2, 0.7, (0, 1.28, 1.65), (math.pi / 2, 0, 0), screen_mat("topScreen", wob))
    # The chair's arm with the brake handle and the joystick.
    box((0.5, 1.1, 0.12), (-1.0, -0.4, 0.75), "rubber", 0.04)
    box((0.5, 1.1, 0.12), (1.0, -0.4, 0.75), "rubber", 0.04)
    rod((-1.0, -0.2, 0.8), (-1.05, 0.05, 1.3), 0.03, "steel", 12)
    sphere(0.06, (-1.05, 0.05, 1.32), "red", 16)
    rod((1.0, -0.3, 0.8), (1.0, -0.3, 1.0), 0.025, "steel", 12)
    sphere(0.07, (1.0, -0.3, 1.04), "rubber", 16)
    for i in range(4):
        cyl(0.03, 0.02, (0.85 + i * 0.1, -0.7, 0.82), lamp_mat(f"button{i}", ("#3ad17a", "#e8e2d0", "#ff9a2e", "#e8e2d0")[i], 4), n=12)
    # The window: the rig floor glowing under the floods beyond the glass.
    glow = lamp_mat("window", "#2a3352", 0.6)
    plane(3.2, 1.2, (0, 1.9, 2.0), (math.pi / 2, 0, 0), glow)
    return {"camera": (0.8, -1.9, 2.3), "target": (0.0, 0.7, 0.95), "lens": 26, "scale": 0.35}


def heated_floor() -> dict:
    """The heated, winterized floor: a corner of rig floor wrapped in
    insulated wind walls, a heater blowing warm air through its duct while
    frost sits on the steel outside (the heatedFloor upgrade)."""
    # Wind walls: corrugated panels on a frame, two sides.
    sid = bpy.data.materials.new("siding")
    sid.use_nodes = True
    sn = sid.node_tree
    sb = sn.nodes["Principled BSDF"]
    tex = sn.nodes.new("ShaderNodeTexImage")
    tex.image = bpy.data.images.load(str(TEX / "siding.jpg"), check_existing=True)
    tex.projection = "BOX"
    tc = sn.nodes.new("ShaderNodeTexCoord")
    mp = sn.nodes.new("ShaderNodeMapping")
    mp.inputs["Scale"].default_value = (0.5, 0.5, 0.5)
    sn.links.new(tc.outputs["Object"], mp.inputs["Vector"])
    sn.links.new(mp.outputs["Vector"], tex.inputs["Vector"])
    mix = sn.nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    mix.blend_type = "MULTIPLY"
    mix.inputs["Factor"].default_value = 1.0
    mix.inputs[6].default_value = lin("#c9c3b4")
    sn.links.new(tex.outputs["Color"], mix.inputs[7])
    sn.links.new(mix.outputs[2], sb.inputs["Base Color"])
    box((6.0, 0.15, 3.6), (0, 2.6, 1.8), sid, 0.02)
    box((0.15, 5.2, 3.6), (-3.0, 0.0, 1.8), sid, 0.02)
    for x in (-2.9, -1.0, 1.0, 2.9):
        box((0.15, 0.2, 3.7), (x, 2.5, 1.85), "derrick", 0.01)
    # Frost: white rime along the walls' feet and on the floor's open edge.
    frost = bpy.data.materials.new("frost")
    frost.use_nodes = True
    fb = frost.node_tree.nodes["Principled BSDF"]
    fb.inputs["Base Color"].default_value = lin("#e8eef5")
    fb.inputs["Roughness"].default_value = 0.6
    for k in range(9):
        sphere(0.25 + 0.08 * (k % 3), (-2.6 + k * 0.32, 2.35 - 0.05 * (k % 2), 0.0), frost, 16)
    for k in range(9):
        sphere(0.22 + 0.07 * (k % 3), (-2.75 + 0.05 * (k % 2), -2.0 + k * 0.45, 0.0), frost, 16)
    # The heater: a red box on skids, its grille glowing, a duct snaking off.
    box((1.6, 1.0, 1.0), (0.4, 1.6, 0.6), "red", 0.05)
    for x in (-0.3, 1.1):
        box((0.12, 1.1, 0.1), (x, 1.6, 0.05), "steelDark", 0.01)
    glow = lamp_mat("heaterGlow", "#ff6a1e", 14)
    plane(0.7, 0.5, (0.4, 1.09, 0.65), (math.pi / 2, 0, 0), glow)
    for k in range(5):
        box((0.72, 0.02, 0.03), (0.4, 1.085, 0.45 + k * 0.1), "steelDark", 0)
    cyl(0.28, 0.3, (1.3, 1.6, 0.6), "steelDark", axis="x", n=24)
    duct = bpy.data.materials.new("duct")
    duct.use_nodes = True
    duct.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = lin("#d6cdb0")
    pts = [(1.45, 1.6, 0.6), (2.1, 1.2, 0.35), (2.2, 0.2, 0.3), (1.6, -0.6, 0.3)]
    for a, b in zip(pts, pts[1:]):
        rod(a, b, 0.22, duct, 24)
    for p in pts[1:-1]:
        sphere(0.22, p, duct, 24)
    # Warm light pooling from the heater's grille.
    bpy.ops.object.light_add(type="POINT", location=(0.4, 0.8, 0.7))
    bpy.context.object.data.energy = 120
    bpy.context.object.data.color = (1.0, 0.45, 0.15)
    # The rotary and a stand of pipe for scale.
    cyl(0.75, 0.06, (-0.8, -0.6, 0.03), "steel", n=48)
    cyl(0.32, 0.07, (-0.8, -0.6, 0.05), "steelDark", n=32)
    return {"camera": (5.8, -6.4, 3.6), "target": (-0.2, 0.6, 1.3), "lens": 30, "scale": 0.7}


def hi_temp_mwd() -> dict:
    """High-temperature MWD: the measuring tool laid out on pipe-rack
    timbers, its collar's sections (pulser, sensors, batteries) and
    centralizer fins, with its heat-rated tag (the hiTempMwd upgrade)."""
    for x in (-2.6, 0.0, 2.6):
        box((0.3, 2.4, 0.3), (x, 0, 0.15), "planks", 0.02)
    y = 0.0
    z = 0.48
    # The collar: steel, its upsets at the ends.
    rod((-3.4, y, z), (3.4, y, z), 0.17, "steel", 40)
    rod((-3.8, y, z), (-3.3, y, z), 0.2, "steelDark", 40)
    rod((3.3, y, z), (3.8, y, z), 0.2, "steelDark", 40)
    # Sections painted on: the pulser (orange), sensor sub (white), batteries (red bands).
    rod((-2.6, y, z), (-1.6, y, z), 0.175, "machine", 40)
    rod((-0.6, y, z), (0.9, y, z), 0.175, "white", 40)
    for k in range(4):
        rod((1.4 + k * 0.35, y, z), (1.55 + k * 0.35, y, z), 0.176, "red", 40)
    # Centralizer fins round the sensor sub.
    for k in range(4):
        a = k * math.pi / 2 + math.pi / 4
        box((0.9, 0.05, 0.1), (0.15, y + 0.2 * math.cos(a), z + 0.2 * math.sin(a)), "steelDark", 0.01, (a, 0, 0))
    # A thread protector cap on the box end, and the hot-rated tag.
    cyl(0.21, 0.2, (3.9, y, z), "machine", axis="x", n=32)
    tag = bpy.data.materials.new("tag")
    tag.use_nodes = True
    tag.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = lin("#d9852b")
    box((0.3, 0.02, 0.18), (-2.0, -0.2, z + 0.05), tag, 0.005)
    # Another collar in the rack behind for depth.
    rod((-3.6, 0.8, z), (3.6, 0.8, z), 0.17, "pipe", 40)
    return {"camera": (4.6, -4.4, 2.0), "target": (0.2, 0.0, 0.45), "lens": 30, "scale": 0.5}


def mpd() -> dict:
    """Managed pressure drilling: a rotating control device sealed on top of
    the blowout preventer stack, its flow line to an automatic choke
    manifold on a skid (the mpd upgrade)."""
    # The BOP stack: two ram bodies and the annular, red, bolted on the wellhead.
    cyl(0.35, 0.6, (0, 0, 0.3), "steelDark", n=32)
    for k, z in enumerate((0.9, 1.6)):
        box((2.0, 0.8, 0.6), (0, 0, z), "red", 0.05)
        for x in (-1.15, 1.15):
            cyl(0.28, 0.4, (x, 0, z), "red", axis="x", n=32)
            cyl(0.18, 0.06, (x * 1.2, 0, z), "steelDark", axis="x", n=24)
    cyl(0.7, 0.8, (0, 0, 2.35), "red", n=48, bevel=0.04)
    cyl(0.5, 0.3, (0, 0, 2.85), "red", n=48, r2=0.42)
    # The rotating control device on top: its body, bearing assembly and clamp.
    cyl(0.48, 0.6, (0, 0, 3.3), "machine", n=48, bevel=0.03)
    cyl(0.56, 0.12, (0, 0, 3.62), "steelDark", n=48)
    cyl(0.4, 0.45, (0, 0, 3.9), "steel", n=48)
    for k in range(10):
        a = k * math.pi / 5
        cyl(0.03, 0.08, (0.5 * math.cos(a), 0.5 * math.sin(a), 3.7), "steelDark", n=8, bevel=0)
    drill_pipe((0, 0, 3.6), (0, 0, 6.0), 0.07)
    # The flow line off its side to the choke manifold.
    rod((0.45, 0, 3.25), (2.4, 0, 3.25), 0.12, "steelDark", 24)
    rod((2.4, 0, 3.25), (2.4, 0, 1.2), 0.12, "steelDark", 24)
    sphere(0.12, (2.4, 0, 3.25), "steelDark", 16)
    # Choke manifold skid: pipework, gate valves with red wheels, two chokes.
    box((2.4, 1.8, 0.2), (3.6, -0.4, 0.1), "steelDark", 0.02)
    for y in (-1.0, 0.2):
        rod((2.4, y, 1.2), (4.8, y, 1.2), 0.1, "steelDark", 24)
    rod((2.4, -1.0, 1.2), (2.4, 0.2, 1.2), 0.1, "steelDark", 24)
    for x in (2.4, 4.8):
        for y in (-1.0, 0.2):
            rod((x, y, 0.2), (x, y, 1.2), 0.06, "steelDark", 12)
    for x in (3.0, 4.2):
        gate_valve((x, -1.0, 1.2), "x", 0.9)
        gate_valve((x, 0.2, 1.2), "x", 0.9)
    # The automatic choke: an actuator box on the line, a yellow position readout.
    box((0.5, 0.5, 0.45), (3.6, 0.2, 1.62), "machine", 0.04)
    cyl(0.18, 0.4, (3.6, 0.2, 2.05), "steelDark", n=24)
    box((0.5, 0.5, 0.45), (3.6, -1.0, 1.62), "steel", 0.04)
    return {"camera": (8.8, -7.0, 4.6), "target": (1.8, -0.2, 2.2), "lens": 34, "scale": 0.75}


def mud_chiller() -> dict:
    """The mud chiller: a skid of plate coolers and a refrigeration unit,
    three big fans on top blowing the heat off, the mud lines in and out
    (the mudChiller upgrade, built into the Arctic rig)."""
    for y in (-1.2, 1.2):
        box((6.0, 0.2, 0.35), (0, y, 0.18), "steelDark", 0.02)
    box((5.8, 2.4, 0.06), (0, 0, 0.38), "steelDark", 0.01)
    # The condenser: a tall box with three fans in its roof.
    box((3.6, 2.2, 1.8), (-0.9, 0, 1.31), "white", 0.05)
    for x in (-2.0, -0.9, 0.2):
        cyl(0.48, 0.1, (x, 0, 2.25), "steelDark", n=48)
        torus(0.48, 0.04, (x, 0, 2.3), "steelDark")
        for k in range(5):
            a = k * 2 * math.pi / 5
            box((0.4, 0.12, 0.02), (x + 0.2 * math.cos(a), 0.2 * math.sin(a), 2.31), "steel", 0.005, (0.3, 0, a))
        cyl(0.08, 0.06, (x, 0, 2.33), "steelDark", n=16)
        for k in range(5):
            box((0.98, 0.025, 0.03), (x, -0.4 + k * 0.2, 2.36), "steelDark", 0)
    # Side louvres on the condenser.
    for k in range(8):
        box((3.2, 0.03, 0.06), (-0.9, -1.11, 0.6 + k * 0.16), "steelDark", 0)
    # Plate heat exchanger: a stack of plates in a frame, the mud lines in and out.
    box((0.25, 1.2, 1.4), (1.5, 0, 1.1), "steelDark", 0.02)
    box((0.25, 1.2, 1.4), (2.6, 0, 1.1), "steelDark", 0.02)
    for k in range(14):
        box((0.05, 1.05, 1.25), (1.7 + k * 0.064, 0, 1.1), "steel", 0.005)
    rod((1.5, 0, 1.9), (2.6, 0, 1.9), 0.04, "steel", 12)
    for y, col in ((-0.35, "blue"), (0.35, "red")):
        rod((2.6, y, 1.5), (3.4, y, 1.5), 0.1, col, 24)
        rod((3.4, y, 1.5), (3.4, y, 0.4), 0.1, col, 24)
        sphere(0.1, (3.4, y, 1.5), col, 16)
    # The compressor and its receiver at the side.
    cyl(0.3, 1.2, (1.0, 1.0, 0.75), "steelDark", axis="x", n=32)
    box((0.6, 0.5, 0.5), (2.1, 0.9, 0.65), "blue", 0.04)
    return {"camera": (7.6, -6.6, 4.6), "target": (0.2, 0, 1.3), "lens": 34, "scale": 0.7}


ITEMS = {
    "pvt": pvt,
    "gasDetector": gas_detector,
    "flowSensor": flow_sensor,
    "ironRoughneck": iron_roughneck,
    "pipeHandler": pipe_handler,
    "heatedFloor": heated_floor,
    "extraPump": mud_pump,
    "shakers": shakers,
    "autodriller": autodriller,
    "hiTempMwd": hi_temp_mwd,
    "mpd": mpd,
    "mudChiller": mud_chiller,
}


def render(name: str, out: Path, size: int, samples: int) -> None:
    clear()
    view = ITEMS[name]()
    stage(view)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = samples
    scene.cycles.use_denoising = True
    scene.render.resolution_x = size
    scene.render.resolution_y = round(size * 9 / 16)
    scene.render.image_settings.file_format = "PNG"
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "AgX - Medium High Contrast"
    scene.render.filepath = str(out / f"kit-{name}.png")
    bpy.ops.render.render(write_still=True)
    print(f"shop: kit-{name}.png", flush=True)


def main() -> None:
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    p = argparse.ArgumentParser()
    p.add_argument("--out", required=True)
    p.add_argument("--only", default="")
    p.add_argument("--size", type=int, default=960)
    p.add_argument("--samples", type=int, default=96)
    a = p.parse_args(argv)
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    names = [n for n in a.only.split(",") if n] or list(ITEMS)
    for n in names:
        render(n, out, a.size, a.samples)


main()
