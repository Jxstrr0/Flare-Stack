"""
Portraits of Sundog's named hands for the career's Crew tab (src/ui/pictures.ts),
rendered in Blender with Cycles from Microsoft Rocketbox people (MIT, the same
set the crew on the rig comes from, tools/blender/rigkit/crew.py). Kelbo chose
a face of their own for every hand (21 Dec 2026).

    blender -b --factory-startup --python tools/blender/pictures/hands.py -- \
        --rocketbox DIR --out /tmp/hands [--only gord,noor] [--size 384] [--samples 96]

DIR is a checkout of github.com/microsoft/Microsoft-Rocketbox with each
avatar in CAST (its Export/<name>.fbx and Textures/*_color.tga; a sparse
checkout is plenty). The Rocketbox files never enter this repo: only the
finished portraits do, through scripts/thumbs.mjs --png.

Each portrait is head and shoulders in the same light as the shop's
catalogue (tools/blender/pictures/shop.py): a warm sodium flood from the
front left, the cold dusk behind, two floods out of focus over the
shoulder. The arms come down from Rocketbox's T-pose to the sides.
"""

from __future__ import annotations

import argparse
import math
import sys
from pathlib import Path

import bpy
from mathutils import Euler, Vector

# Hand (src/game/hands.ts names) -> Rocketbox avatar. The rig hands wear the
# construction people's coveralls and hard hats; the mud loggers work in the
# logging unit in their own jackets. Two of the women on the floor wear
# Construction_Female_01's kit with another woman's face (`face`): that
# avatar's head colour map on the same head, under the hard hat.
CAST = {
    "gord": {"avatar": "Professions/Construction_Male_02"},
    "mitch": {"avatar": "Professions/Construction_Male_03"},
    "kurt": {"avatar": "Professions/Construction_Male_06"},
    "amos": {"avatar": "Professions/Construction_Male_08"},
    "tomas": {"avatar": "Professions/Construction_Male_04"},
    "wade": {"avatar": "Professions/Construction_Male_05"},
    "shay": {"avatar": "Professions/Construction_Female_01"},
    "lena": {"avatar": "Professions/Construction_Female_01", "face": "Adults/Female_Adult_12"},
    "jess": {"avatar": "Professions/Construction_Female_01", "face": "Adults/Female_Adult_14"},
    "noor": {"avatar": "Adults/Female_Adult_08"},
    "priya": {"avatar": "Adults/Female_Adult_05"},
    "farah": {"avatar": "Adults/Female_Adult_07"},
    "rowan": {"avatar": "Adults/Male_Adult_05"},
}


def lin(h: str) -> tuple[float, float, float, float]:
    n = int(h.lstrip("#"), 16)
    out = []
    for c in ((n >> 16) & 255, (n >> 8) & 255, n & 255):
        v = c / 255
        out.append(v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4)
    return (out[0], out[1], out[2], 1.0)


def colour_file(folder: Path, part: str) -> Path | None:
    hits = sorted((folder / "Textures").glob(f"*_{part}_color.tga"))
    return hits[0] if hits else None


def person(rb: Path, who: dict) -> tuple[bpy.types.Object, bpy.types.Object]:
    folder = rb / "Assets/Avatars" / who["avatar"]
    name = folder.name
    bpy.ops.import_scene.fbx(filepath=str(folder / "Export" / f"{name}.fbx"), use_anim=False, automatic_bone_orientation=False)
    objs = list(bpy.context.selected_objects)
    arm = next(o for o in objs if o.type == "ARMATURE")
    meshes = [o for o in objs if o.type == "MESH"]
    face_folder = rb / "Assets/Avatars" / who["face"] if "face" in who else None
    for mesh in meshes:
        for i, old in enumerate(mesh.data.materials):
            part = old.name.split("_")[-1]
            src = folder
            if part == "head" and face_folder is not None:
                src = face_folder
            tex_path = colour_file(src, part)
            m = bpy.data.materials.new(f"{name}_{part}")
            m.use_nodes = True
            nt = m.node_tree
            b = nt.nodes["Principled BSDF"]
            b.inputs["Roughness"].default_value = 0.55 if part == "helmet" else 0.75
            if part == "head":
                # A little skin sheen and light through the skin.
                b.inputs["Subsurface Weight"].default_value = 0.08
                b.inputs["Roughness"].default_value = 0.55
            if tex_path is not None:
                tex = nt.nodes.new("ShaderNodeTexImage")
                tex.image = bpy.data.images.load(str(tex_path), check_existing=True)
                nt.links.new(tex.outputs["Color"], b.inputs["Base Color"])
                if part == "opacity":
                    # Eyelashes and hair cards: cut out by the map's alpha.
                    nt.links.new(tex.outputs["Alpha"], b.inputs["Alpha"])
            mesh.data.materials[i] = m
    return arm, meshes[0]


def relax(arm: bpy.types.Object, facing: Vector, turn_deg: float) -> None:
    """Arms down from the T-pose, the head turned a little toward the light."""
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="POSE")
    pb = arm.pose.bones
    for side, sign in (("L", -1), ("R", 1)):
        b = pb.get(f"Bip01 {side} UpperArm")
        if b is not None:
            b.rotation_mode = "XYZ"
            b.rotation_euler = Euler((0, 0, 0))
            # Swing the arm down about the way the person faces, whatever the bone's own axes.
            world = arm.matrix_world.to_3x3() @ b.bone.matrix_local.to_3x3()
            axis = world.inverted() @ facing
            b.rotation_mode = "AXIS_ANGLE"
            b.rotation_axis_angle = (math.radians(76) * sign, axis.x, axis.y, axis.z)
    head = pb.get("Bip01 Head")
    if head is not None:
        world = arm.matrix_world.to_3x3() @ head.bone.matrix_local.to_3x3()
        axis = world.inverted() @ Vector((0, 0, 1))
        head.rotation_mode = "AXIS_ANGLE"
        head.rotation_axis_angle = (math.radians(turn_deg), axis.x, axis.y, axis.z)
    bpy.ops.object.mode_set(mode="OBJECT")
    bpy.context.view_layer.update()


def head_point(arm: bpy.types.Object) -> Vector:
    b = arm.pose.bones["Bip01 Head"]
    return arm.matrix_world @ b.head


def stage(face: Vector, facing: Vector) -> None:
    scene = bpy.context.scene
    world = bpy.data.worlds.new("dusk")
    scene.world = world
    world.use_nodes = True
    nt = world.node_tree
    bg = nt.nodes["Background"]
    coord = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    nt.links.new(coord.outputs["Generated"], sep.inputs["Vector"])
    nt.links.new(sep.outputs["Z"], ramp.inputs["Fac"])
    els = ramp.color_ramp.elements
    els[0].position = 0.0
    els[0].color = lin("#6d4c4a")
    els[1].position = 0.35
    els[1].color = lin("#0a1026")
    mid = els.new(0.08)
    mid.color = lin("#2e2f52")
    nt.links.new(ramp.outputs["Color"], bg.inputs["Color"])
    bg.inputs["Strength"].default_value = 0.5

    side = facing.cross(Vector((0, 0, 1))).normalized()
    cam_at = face + facing * 1.6 + side * 0.34 + Vector((0, 0, 0.02))
    # Out-of-focus floods behind the shoulder, and a dark lease below the horizon.
    for k, (s, h, d) in enumerate(((-2.2, -0.35, 9.0), (-5.5, 0.4, 16.0), (4.5, -0.2, 22.0))):
        p = face - facing * d + side * s + Vector((0, 0, h))
        bpy.ops.mesh.primitive_uv_sphere_add(radius=0.12 + 0.04 * k, location=p)
        lamp = bpy.context.object
        m = bpy.data.materials.new(f"flood{k}")
        m.use_nodes = True
        b = m.node_tree.nodes["Principled BSDF"]
        b.inputs["Emission Color"].default_value = lin("#ffb060")
        b.inputs["Emission Strength"].default_value = 40.0
        lamp.data.materials.append(m)
    bpy.ops.mesh.primitive_plane_add(size=400, location=(face.x, face.y, 0))
    ground = bpy.context.object
    gm = bpy.data.materials.new("ground")
    gm.use_nodes = True
    gm.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = lin("#14110f")
    ground.data.materials.append(gm)

    def aim(ob, at):
        ob.rotation_euler = (at - ob.location).to_track_quat("-Z", "Y").to_euler()

    # Key: the sodium flood, high to the front left.
    bpy.ops.object.light_add(type="AREA", location=face + facing * 2.0 - side * 1.6 + Vector((0, 0, 1.4)))
    key = bpy.context.object
    key.data.energy = 160
    key.data.size = 1.2
    key.data.color = (1.0, 0.66, 0.36)
    aim(key, face)
    # Rim: cold dusk light from behind the other shoulder.
    bpy.ops.object.light_add(type="AREA", location=face - facing * 1.5 + side * 1.4 + Vector((0, 0, 0.8)))
    rim = bpy.context.object
    rim.data.energy = 120
    rim.data.size = 1.0
    rim.data.color = (0.5, 0.65, 1.0)
    aim(rim, face)
    # Fill: a dim warm bounce from the front right so the shadow side reads.
    bpy.ops.object.light_add(type="AREA", location=face + facing * 2.0 + side * 1.8 + Vector((0, 0, 0.2)))
    fill = bpy.context.object
    fill.data.energy = 25
    fill.data.size = 1.5
    fill.data.color = (1.0, 0.85, 0.7)
    aim(fill, face)

    bpy.ops.object.camera_add(location=cam_at)
    cam = bpy.context.object
    cam.data.lens = 85
    cam.data.sensor_width = 36
    target = face + Vector((0, 0, -0.04))
    aim(cam, target)
    cam.data.dof.use_dof = True
    cam.data.dof.focus_distance = (face - cam_at).length
    cam.data.dof.aperture_fstop = 2.0
    scene.camera = cam


def render(name: str, rb: Path, out: Path, size: int, samples: int) -> None:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    who = CAST[name]
    arm, _mesh = person(rb, who)
    # Rocketbox people come in facing the armature's local +x turned by its
    # import rotation: worked out from its -y axis, a quarter turn round.
    back = (arm.matrix_world.to_3x3() @ Vector((0, -1, 0))).normalized()
    facing = Vector((0, 0, 1)).cross(back)
    facing.z = 0
    facing.normalize()
    relax(arm, facing, 12)
    face = head_point(arm) + Vector((0, 0, 0.06))
    stage(face, facing)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = samples
    scene.cycles.use_denoising = True
    scene.render.resolution_x = size
    scene.render.resolution_y = size
    scene.render.image_settings.file_format = "PNG"
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "AgX - Medium High Contrast"
    scene.render.filepath = str(out / f"hand-{name}.png")
    bpy.ops.render.render(write_still=True)
    print(f"hands: hand-{name}.png", flush=True)


def main() -> None:
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    p = argparse.ArgumentParser()
    p.add_argument("--rocketbox", required=True)
    p.add_argument("--out", required=True)
    p.add_argument("--only", default="")
    p.add_argument("--size", type=int, default=384)
    p.add_argument("--samples", type=int, default=96)
    a = p.parse_args(argv)
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    for n in [n for n in a.only.split(",") if n] or list(CAST):
        render(n, Path(a.rocketbox), out, a.size, a.samples)


main()
