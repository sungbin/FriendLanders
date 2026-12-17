"""Export the prop blends the game actually uses. Does not save the blends.

Review grounds, cameras, and lights stay out. A felled tree is removed by the
game, so the stump blend is not exported.
"""

import json
from pathlib import Path

import addon_utils
import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[3]

# id, path under assets/source, root empty name
PROPS = (
    ("pine-sapling", "Nature/Trees/pine-sapling.blend", "pine-sapling"),
    ("pine", "Nature/Trees/pine.blend", "pine"),
    ("fruit-sapling", "Nature/Trees/fruit-sapling.blend", "fruit-sapling"),
    ("fruit", "Nature/Trees/fruit.blend", "fruit"),
    ("fruit-ripe", "Nature/Trees/fruit-ripe.blend", "fruit-ripe"),
    ("log-pile", "Nature/Trees/log-pile.blend", "log-pile"),
    ("timber", "Nature/Forests/timber.blend", "timber"),
    ("field-tilled", "Farming/Fields/field-tilled.blend", "field-tilled"),
    ("wheat-sprout", "Farming/Crops/Wheat/wheat-sprout.blend", "wheat-sprout"),
    ("wheat-growing", "Farming/Crops/Wheat/wheat-growing.blend", "wheat-growing"),
    ("wheat-mature", "Farming/Crops/Wheat/wheat-mature.blend", "wheat-mature"),
    ("wheat", "Resources/Food/wheat.blend", "wheat"),
    ("apple", "Resources/Food/apple.blend", "apple"),
    ("log", "Resources/Raw/log.blend", "log"),
    ("stone", "Resources/Raw/stone.blend", "stone"),
    ("plank", "Resources/Processed/plank.blend", "plank"),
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
        raise RuntimeError("Prop has no meshes.")

    return {
        "min": [round(value, 4) for value in lows],
        "max": [round(value, 4) for value in highs],
        "size": [round(highs[axis] - lows[axis], 4) for axis in range(3)],
    }


def export_glb(path: Path, objects: list[bpy.types.Object]) -> None:
    bpy.ops.object.select_all(action="DESELECT")

    for obj in objects:
        obj.select_set(True)

    kwargs = {"filepath": str(path), "export_format": "GLB", "use_selection": True}
    rna = bpy.ops.export_scene.gltf.get_rna_type().properties
    properties = set(rna.keys())

    if "export_yup" in properties:
        kwargs["export_yup"] = True

    if "export_apply" in properties:
        kwargs["export_apply"] = True

    if "export_cameras" in properties:
        kwargs["export_cameras"] = False

    if "export_lights" in properties:
        kwargs["export_lights"] = False

    path.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.export_scene.gltf(**kwargs)

    if not path.exists() or path.stat().st_size < 500:
        raise RuntimeError(f"GLB export did not write {path}")


def export_prop(prop_id: str, relative: str, root_name: str) -> dict[str, object]:
    source = ROOT / "assets" / "source" / relative
    target = ROOT / "assets" / "exported" / "props" / prop_id / f"{prop_id}.glb"
    bpy.ops.wm.open_mainfile(filepath=str(source))
    root = bpy.data.objects.get(root_name)

    if root is None:
        names = [obj.name for obj in bpy.context.scene.objects]
        raise RuntimeError(f"{source.name} has no {root_name} object. Found {names}")

    objects = hierarchy(root)
    measured = mesh_bounds(objects)
    export_glb(target, objects)
    return {"id": prop_id, "source": relative, "glb": str(target), "bounds": measured}


def main() -> None:
    enable_gltf()
    reports = [export_prop(*item) for item in PROPS]
    print(json.dumps(reports, indent=2))


if __name__ == "__main__":
    main()
