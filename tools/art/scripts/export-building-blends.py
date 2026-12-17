"""Export building blends to glTF. Does not save the blends.

The game loads assets/exported/buildings/<id>/<id>.glb. The review ground,
cameras, and lights stay out. Curves become meshes in memory.
"""

import json
from pathlib import Path

import addon_utils
import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[3]
BUILDINGS = (
    ("simple-facility", "houses", "house.blend", "simple-facility"),
    (
        "simple-facility-construction",
        "houses",
        "house-construction.blend",
        "simple-facility-construction",
    ),
    ("builders-workshop", "builders-workshop", "builders-workshop.blend", "builders-workshop"),
    ("storage", "storage", "storage.blend", "storage"),
    ("test-gather", "lumbercamp", "lumbercamp.blend", "test-gather"),
    ("test-mill", "sawmill", "sawmill.blend", "test-mill"),
)


def glb_node_names(path: Path) -> set[str]:
    data = path.read_bytes()
    length = int.from_bytes(data[12:16], "little")
    document = json.loads(data[20 : 20 + length])
    return {node.get("name", "") for node in document.get("nodes", [])}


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
    found = False

    for obj in objects:
        if obj.type != "MESH":
            continue

        found = True

        for corner in obj.bound_box:
            world = obj.matrix_world @ Vector(corner)
            lows = Vector(tuple(min(lows[axis], world[axis]) for axis in range(3)))
            highs = Vector(tuple(max(highs[axis], world[axis]) for axis in range(3)))

    if not found:
        raise RuntimeError("Building has no meshes.")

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

    # Applying transforms drops childless empties and the door hinge animation.
    if "export_apply" in properties:
        kwargs["export_apply"] = False

    if "export_cameras" in properties:
        kwargs["export_cameras"] = False

    if "export_lights" in properties:
        kwargs["export_lights"] = False

    if "export_animations" in properties:
        kwargs["export_animations"] = True

    mode = rna.get("export_animation_mode")

    if mode is not None and "ACTIONS" in {item.identifier for item in mode.enum_items}:
        kwargs["export_animation_mode"] = "ACTIONS"

    types = rna.get("export_object_types")

    if types is not None:
        kwargs["export_object_types"] = {"MESH", "EMPTY", "ARMATURE"}

    path.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.export_scene.gltf(**kwargs)

    if not path.exists() or path.stat().st_size < 500:
        raise RuntimeError(f"GLB export did not write {path}")


def export_building(building_id: str, folder: str, filename: str, root_name: str) -> dict[str, object]:
    source = ROOT / "assets" / "source" / "buildings" / folder / filename
    target = ROOT / "assets" / "exported" / "buildings" / building_id / f"{building_id}.glb"
    bpy.ops.wm.open_mainfile(filepath=str(source))
    root = bpy.data.objects.get(root_name)

    if root is None:
        names = [obj.name for obj in bpy.context.scene.objects]
        raise RuntimeError(f"{source.name} has no {root_name} object. Found {names}")

    objects = hierarchy(root)
    curves = convert_curves(objects)
    objects = hierarchy(root)
    measured = mesh_bounds(objects)
    export_glb(target, objects)
    names = glb_node_names(target)
    required = {
        "simple-facility": ["door-hinge", "Entrance"],
        "test-gather": ["output-log", "pickup-point"],
        "test-mill": ["input-log", "output-plank", "pickup-point", "dropoff-point"],
        "storage": ["stored-log", "stored-plank", "stored-stone", "pickup-point", "dropoff-point"],
        "builders-workshop": ["input-plank", "input-stone", "dropoff-point"],
    }.get(building_id, [])
    missing = [name for name in required if name not in names]

    if missing:
        raise RuntimeError(f"{building_id} GLB is missing {missing}. Found {sorted(names)}")

    return {
        "id": building_id,
        "source": filename,
        "glb": str(target),
        "curvesConverted": curves,
        "bounds": measured,
    }


def main() -> None:
    enable_gltf()
    reports = [export_building(*item) for item in BUILDINGS]
    print(json.dumps(reports, indent=2))


if __name__ == "__main__":
    main()
