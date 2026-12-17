"""Export the animated resident blends to glTF. Does not save the blends.

The game loads assets/exported/characters/<id>/<id>.glb. idle and walk are both
exported. Curves become meshes in memory. The ground, cameras, and lights stay out.
"""

import json
from pathlib import Path

import addon_utils
import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[3]
CHARACTERS = (
    ("man", "man-animated", "Man"),
    ("woman", "woman-animated", "Woman"),
    ("child", "child-animated", "Child"),
)


def enable_gltf() -> None:
    _default, loaded = addon_utils.check("io_scene_gltf2")

    if not loaded:
        addon_utils.enable("io_scene_gltf2", default_set=False, persistent=False)


def hierarchy(root: bpy.types.Object) -> list[bpy.types.Object]:
    objects = [root]

    def walk(obj: bpy.types.Object) -> None:
        for child in obj.children:
            objects.append(child)
            walk(child)

    walk(root)
    return objects


def mesh_bounds(objects: list[bpy.types.Object]) -> dict[str, list[float]]:
    lows = Vector((1e9, 1e9, 1e9))
    highs = Vector((-1e9, -1e9, -1e9))

    for obj in objects:
        if obj.type != "MESH":
            continue

        for corner in obj.bound_box:
            world = obj.matrix_world @ Vector(corner)
            lows = Vector(tuple(min(lows[axis], world[axis]) for axis in range(3)))
            highs = Vector(tuple(max(highs[axis], world[axis]) for axis in range(3)))

    return {
        "min": [round(value, 4) for value in lows],
        "max": [round(value, 4) for value in highs],
        "size": [round(highs[axis] - lows[axis], 4) for axis in range(3)],
    }


def convert_curves(objects: list[bpy.types.Object]) -> int:
    curves = [obj for obj in objects if obj.type == "CURVE"]

    if not curves:
        return 0

    bpy.ops.object.select_all(action="DESELECT")

    for obj in curves:
        obj.select_set(True)

    bpy.context.view_layer.objects.active = curves[0]
    bpy.ops.object.convert(target="MESH")
    return len(curves)


def pose_motion(objects: list[bpy.types.Object]) -> None:
    """Keep the pose visible so the exporter samples the action instead of the bind pose."""
    armatures = [obj for obj in objects if obj.type == "ARMATURE"]

    for armature in armatures:
        armature.data.pose_position = "POSE"
        walk = bpy.data.actions["walk"]
        if armature.animation_data is None:
            armature.animation_data_create()
        armature.animation_data.action = walk
        slot = next((item for item in walk.slots if item.identifier.startswith("OB")), None)
        if slot is not None:
            armature.animation_data.action_slot = slot

        bone = armature.pose.bones.get("Thigh.L") or armature.pose.bones[0]
        bpy.context.scene.frame_set(int(walk.frame_range[0]))
        bpy.context.view_layer.update()
        start = [value for row in bone.matrix for value in row]
        bpy.context.scene.frame_set(max(int(walk.frame_range[0]) + 1, int(walk.frame_range[1]) // 2))
        bpy.context.view_layer.update()
        later = [value for row in bone.matrix for value in row]

        if max(abs(left - right) for left, right in zip(start, later, strict=True)) < 1e-4:
            raise RuntimeError(f"{armature.name} walk does not move {bone.name}.")

    bpy.context.view_layer.update()


def glb_animation_names(path: Path) -> list[str]:
    data = path.read_bytes()
    length = int.from_bytes(data[12:16], "little")
    document = json.loads(data[20 : 20 + length])
    return [animation.get("name", "") for animation in document.get("animations", [])]


def export_glb(path: Path, objects: list[bpy.types.Object]) -> None:
    bpy.ops.object.select_all(action="DESELECT")

    for obj in objects:
        obj.select_set(True)

    kwargs = {"filepath": str(path), "export_format": "GLB"}
    rna = bpy.ops.export_scene.gltf.get_rna_type().properties
    properties = set(rna.keys())

    if "use_selection" not in properties:
        raise RuntimeError("glTF exporter cannot export a selection.")

    kwargs["use_selection"] = True

    if "export_yup" in properties:
        kwargs["export_yup"] = True

    if "export_apply" in properties:
        kwargs["export_apply"] = True

    if "export_cameras" in properties:
        kwargs["export_cameras"] = False

    if "export_lights" in properties:
        kwargs["export_lights"] = False

    if "export_skins" in properties:
        kwargs["export_skins"] = True

    if "export_animations" in properties:
        kwargs["export_animations"] = True

    mode = rna.get("export_animation_mode")

    if mode is not None and "ACTIONS" in {item.identifier for item in mode.enum_items}:
        kwargs["export_animation_mode"] = "ACTIONS"

    if "export_nla_strips" in properties:
        kwargs["export_nla_strips"] = False

    path.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.export_scene.gltf(**kwargs)

    if not path.exists() or path.stat().st_size < 500:
        raise RuntimeError(f"GLB export did not write {path}")


def face_y(objects: list[bpy.types.Object]) -> float | None:
    noses = [obj for obj in objects if obj.type == "MESH" and "Nose" in obj.name]

    if not noses:
        return None

    return sum(obj.matrix_world.translation.y for obj in noses) / len(noses)


def export_character(figure: str, folder: str, root_name: str) -> dict[str, object]:
    source = ROOT / "assets" / "source" / "characters" / "base" / figure / f"{folder}.blend"
    target = ROOT / "assets" / "exported" / "characters" / figure / f"{figure}.glb"
    bpy.ops.wm.open_mainfile(filepath=str(source))
    root = bpy.data.objects.get(root_name)

    if root is None:
        names = [obj.name for obj in bpy.context.scene.objects]
        raise RuntimeError(f"{source.name} has no {root_name} object. Found {names}")

    actions = {action.name for action in bpy.data.actions}

    if not {"idle", "walk"} <= actions:
        raise RuntimeError(f"{folder} is missing idle or walk. Found {sorted(actions)}")

    objects = hierarchy(root)
    curves = convert_curves(objects)
    objects = hierarchy(root)
    pose_motion(objects)
    measured = mesh_bounds(objects)
    height = measured["size"][2]
    nose = face_y(objects)

    if not 0.4 <= height <= 1.4:
        raise RuntimeError(f"{folder} height {height} is outside the resident range.")

    if measured["min"][2] < -0.02 or measured["min"][2] > 0.02:
        raise RuntimeError(f"{folder} feet are not on the ground: {measured}")

    export_glb(target, objects)
    exported = glb_animation_names(target)

    if not any("idle" in name.lower() for name in exported) or not any(
        "walk" in name.lower() for name in exported
    ):
        raise RuntimeError(f"{folder} GLB animations are {exported}")

    return {
        "id": figure,
        "source": folder,
        "animations": exported,
        "glb": str(target),
        "curvesConverted": curves,
        "bounds": measured,
        "noseY": None if nose is None else round(nose, 4),
        "faces": "Blender -Y" if nose is not None and nose < 0 else "check",
    }


def main() -> None:
    enable_gltf()
    reports = [export_character(figure, folder, root_name) for figure, folder, root_name in CHARACTERS]
    print(json.dumps(reports, indent=2))


if __name__ == "__main__":
    main()
