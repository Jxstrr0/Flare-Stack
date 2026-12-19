"""Crew v2: the floor crew from Microsoft Rocketbox (MIT), packed for the game.

    blender -b --factory-startup --python crew.py -- --rocketbox DIR [--out DIR] [--look PNG]

Kelbo picked Rocketbox people for the crew (19 Dec 2026). DIR is a checkout
of github.com/microsoft/Microsoft-Rocketbox with at least the files named
in CAST and CLIPS below (a sparse checkout is plenty). The Rocketbox files
themselves never enter this repo: this script writes one glb per hand into
--out (default tools/blender/rigkit/out/crew/), each with its skinned mesh,
its small colour textures and its moves, ready for scripts/rigkit-pack.mjs
--crew to pack for the assets host.

For each hand it:

  - imports the character, sized in metres, standing at the origin facing +z
    (the game's frame),
  - keeps the colour maps only, shrunk to phone sizes (the figures are small
    in the window), with the hard hat turned grey so the game can paint it
    (Longlight colours for a Supporter),
  - adds the moves from Rocketbox's own animation set, which uses the same
    skeleton: idle, look about, work at waist height, walk and run, all
    played on the spot (the game moves the figure itself).

Nothing here makes anyone fall or get hurt: the moves are standing, working,
walking and running (Kelbo, 17 Dec 2026).
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

import bpy
import numpy as np

HERE = Path(__file__).resolve().parent

# The three hands on the floor, in the order of render.json crew.members
# (two floorhands, then the motorhand). sex picks the animation set.
CAST = [
    {"id": "floorhand1", "avatar": "Construction_Male_03", "sex": "m"},
    {"id": "floorhand2", "avatar": "Construction_Female_01", "sex": "f"},
    {"id": "motorhand", "avatar": "Construction_Male_07", "sex": "m"},
]

# Clip name in the game -> Rocketbox file (in place: static, or xy for the
# walk and run, which keep their up-and-down bob).
CLIPS = {
    "idle": "all_animations_max_motextr_static/{s}_idle_neutral_01.max.fbx",
    "look": "all_animations_max_motextr_static/m_idle_look_around_01.max.fbx",
    "work": "all_animations_max_motextr_static/{s}_work_mid.max.fbx",
    "walk": "all_animations_max_motextr_xy/{s}_walk_neutral_01.max.fbx",
    "run": "all_animations_max_motextr_xy/{s}_run_neutral_01.max.fbx",
}

# Longest side of each colour map, by the material's last word.
TEXTURE_PX = {"body": 512, "head": 256, "helmet": 128, "tools": 128}
FPS = 30
# The eyes keep still: Rocketbox's face bones are not in the body moves.
FACE_BONES = {"Bip01 REye", "Bip01 LEye"}


def select_only(ob: bpy.types.Object) -> None:
    for o in bpy.context.scene.objects:
        o.select_set(False)
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob


def log(msg: str) -> None:
    print(f"[crew] {msg}", flush=True)


def parse_args() -> argparse.Namespace:
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    p = argparse.ArgumentParser()
    p.add_argument("--rocketbox", required=True)
    p.add_argument("--out", default=str(HERE / "out" / "crew"))
    p.add_argument("--look", default=None, help="render a quick picture of the three, no export")
    return p.parse_args(argv)


def import_fbx(path: Path) -> list[bpy.types.Object]:
    before = set(bpy.data.objects)
    bpy.ops.import_scene.fbx(filepath=str(path), use_anim=True, automatic_bone_orientation=False)
    return [o for o in bpy.data.objects if o not in before]


def colour_map(textures: Path, prefix: str, part: str, out: Path) -> Path:
    """The part's colour map shrunk to TEXTURE_PX; the hard hat goes grey."""
    img = bpy.data.images.load(str(textures / f"{prefix}_{part}_color.tga"))
    px = TEXTURE_PX.get(part, 256)
    img.scale(px, px)
    if part == "helmet":
        a = np.empty(px * px * 4, dtype=np.float32)
        img.pixels.foreach_get(a)
        a = a.reshape(-1, 4)
        grey = a[:, :3].max(axis=1)  # keep the shading, lose the colour
        grey = np.clip(grey / max(1e-3, float(np.percentile(grey, 95))), 0, 1) * 0.92
        a[:, :3] = grey[:, None]
        img.pixels.foreach_set(a.ravel())
    settings = bpy.context.scene.render.image_settings
    settings.file_format = "JPEG"
    settings.quality = 88
    settings.color_mode = "RGB"
    bpy.context.scene.view_settings.view_transform = "Standard"
    dst = out / f"{who_prefix(prefix)}_{part}.jpg"
    img.save_render(str(dst))
    bpy.data.images.remove(img)
    return dst


def who_prefix(prefix: str) -> str:
    return prefix


def build_hand(rb: Path, who: dict, out: Path) -> bpy.types.Object:
    avatar = rb / "Assets/Avatars/Professions" / who["avatar"]
    objs = import_fbx(avatar / "Export" / f"{who['avatar']}.fbx")
    arm = next(o for o in objs if o.type == "ARMATURE")
    mesh = next(o for o in objs if o.type == "MESH")
    for o in objs:
        o.animation_data_clear()
        if o.type == "EMPTY":
            bpy.data.objects.remove(o)
    arm.name = who["id"]
    mesh.name = f"{who['id']}_body"
    # Materials: colour map only, named <id>_<part> so the game can find the hat.
    prefix = mesh.data.materials[0].name.split("_")[0]
    arm["textures"] = []
    for i, mat in enumerate(mesh.data.materials):
        part = mat.name.split("_")[-1]
        img_path = colour_map(avatar / "Textures", prefix, part, out)
        arm["textures"] = list(arm["textures"]) + [f"{who['id']}_{part}={img_path.name}"]
        m = bpy.data.materials.new(f"{who['id']}_{part}")
        m.use_nodes = True
        nt = m.node_tree
        bsdf = nt.nodes["Principled BSDF"]
        tex = nt.nodes.new("ShaderNodeTexImage")
        tex.image = bpy.data.images.load(str(img_path))
        nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
        bsdf.inputs["Roughness"].default_value = 0.8
        mesh.data.materials[i] = m
    # Metres, with a plain root: FBX comes in at centimetres (scale 0.01).
    select_only(arm)
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    # The moves: Rocketbox's animation files use the same Biped skeleton,
    # but their bones rest at slightly different angles, so copying the
    # numbers across would twist the figure. Instead each bone follows its
    # twin in the world (a constraint), and the result is baked to keys.
    arm.animation_data_create()
    for clip, rel in CLIPS.items():
        path = rb / "Assets/Animations" / rel.format(s=who["sex"])
        if not path.exists():
            path = rb / "Assets/Animations" / rel.format(s="m")
        before_actions = set(bpy.data.actions)
        src = import_fbx(path)
        src_arm = next(o for o in src if o.type == "ARMATURE")
        first, last = (int(v) for v in src_arm.animation_data.action.frame_range)
        for pb in arm.pose.bones:
            if pb.name not in src_arm.pose.bones or pb.name in FACE_BONES or pb.name.startswith("Bip01 M"):
                continue
            c = pb.constraints.new("COPY_ROTATION")
            c.target, c.subtarget = src_arm, pb.name
            if pb.name == "Bip01 Pelvis":
                c = pb.constraints.new("COPY_LOCATION")
                c.target, c.subtarget = src_arm, pb.name
        select_only(arm)
        bpy.ops.object.mode_set(mode="POSE")
        bpy.ops.pose.select_all(action="SELECT")
        bpy.ops.nla.bake(frame_start=first, frame_end=last, step=1, only_selected=False, visual_keying=True, clear_constraints=True, use_current_action=False, bake_types={"POSE"})
        bpy.ops.object.mode_set(mode="OBJECT")
        action = arm.animation_data.action
        arm.animation_data.action = None
        action.name = clip
        track = arm.animation_data.nla_tracks.new()
        track.name = clip
        track.strips.new(clip, first, action).name = clip
        for o in src:
            bpy.data.objects.remove(o)
        for a in set(bpy.data.actions) - before_actions - {action}:
            bpy.data.actions.remove(a)
        # Reset the pose so the next clip starts from rest.
        for pb in arm.pose.bones:
            pb.location = (0, 0, 0)
            pb.rotation_quaternion = (1, 0, 0, 0)
            pb.rotation_euler = (0, 0, 0)
        log(f"{who['id']}: {clip} from {path.name}, {last - first} frames")
    tris = sum(len(p.vertices) - 2 for p in mesh.data.polygons)
    log(f"{who['id']}: {who['avatar']}, {tris} triangles, {len(arm.data.bones)} bones")
    return arm


def export(arm: bpy.types.Object, path: Path) -> None:
    for o in bpy.context.scene.objects:
        o.select_set(False)
    arm.select_set(True)
    for c in arm.children:
        c.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=str(path),
        export_format="GLB",
        use_selection=True,
        export_texcoords=True,
        export_normals=True,
        export_materials="EXPORT",
        export_image_format="NONE",
        export_skins=True,
        export_animations=True,
        export_animation_mode="NLA_TRACKS",
        export_force_sampling=True,
        export_frame_step=2,
        export_optimize_animation_size=True,
        export_def_bones=False,
        export_yup=True,
        export_cameras=False,
        export_lights=False,
    )


def look(path: str, hands: list[bpy.types.Object]) -> None:
    from mathutils import Vector

    scene = bpy.context.scene
    for i, arm in enumerate(hands):
        arm.location = Vector(((i - 1) * 1.0, 0, 0))
        mesh = arm.children[0]
        log(f"{arm.name}: feet at {min((mesh.matrix_world @ v.co).z for v in mesh.data.vertices):.3f} m")
        track = arm.animation_data.nla_tracks
        for t in track:
            t.mute = t.name != ("work" if i == 0 else "idle" if i == 1 else "walk")
    scene.frame_set(20)
    cam_data = bpy.data.cameras.new("cam")
    cam = bpy.data.objects.new("cam", cam_data)
    scene.collection.objects.link(cam)
    cam.location = Vector((0, -4.2, 1.2))
    cam.rotation_euler = (Vector((0, 0, 0.95)) - cam.location).to_track_quat("-Z", "Y").to_euler()
    scene.camera = cam
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.data.energy = 3
    sun.rotation_euler = (0.8, 0.2, 0.6)
    scene.collection.objects.link(sun)
    world = bpy.data.worlds.new("w")
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs["Color"].default_value = (0.6, 0.7, 0.85, 1)
    scene.world = world
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 16
    scene.render.resolution_x, scene.render.resolution_y = 720, 480
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    log(f"look: {path}")


def main() -> None:
    args = parse_args()
    rb = Path(args.rocketbox)
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.render.fps = FPS
    hands = [build_hand(rb, who, out) for who in CAST]
    if args.look:
        look(args.look, hands)
        return
    manifest = {"version": 1, "fps": FPS, "hands": []}
    for who, arm in zip(CAST, hands):
        file = out / f"{who['id']}.glb"
        export(arm, file)
        mesh = arm.children[0]
        manifest["hands"].append(
            {
                "id": who["id"],
                "avatar": who["avatar"],
                "glb": file.name,
                "triangles": sum(len(p.vertices) - 2 for p in mesh.data.polygons),
                # Material name -> its colour map (the glb carries no pictures).
                "materials": dict(t.split("=") for t in arm["textures"]),
                "clips": list(CLIPS),
            }
        )
    (out / "crew.json").write_text(json.dumps(manifest, indent=2) + "\n")
    log(f"done: {json.dumps(manifest)}")


if __name__ == "__main__":
    try:
        main()
    except SystemExit:
        raise
    except Exception:
        import traceback

        traceback.print_exc()
        sys.exit(1)
