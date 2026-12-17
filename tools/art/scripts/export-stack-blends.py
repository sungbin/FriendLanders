"""Export resource stack blends. Does not save the blends.

Each tier empty stays a parent of that tier's mesh so the game can show stages.
"""

import json
from pathlib import Path

import addon_utils
import bpy

ROOT = Path(__file__).resolve().parents[3]
STACKS = (
    ("log-stack", "resources/stacks/log-stack/log-stack.blend", "log-stack"),
    ("plank-stack", "resources/stacks/plank-stack/plank-stack.blend", "plank-stack"),
    ("stone-stack", "resources/stacks/stone-stack/stone-stack.blend", "stone-stack"),
    ("wheat-stack", "resources/stacks/wheat-stack/wheat-stack.blend", "wheat-stack"),
    ("carrot-crate", "resources/stacks/carrot-crate/carrot-crate.blend", "carrot-crate"),
    ("apple-crate", "resources/stacks/apple-crate/apple-crate.blend", "apple-crate"),
)
TIERS = ("tier-01", "tier-02", "tier-03", "tier-04")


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


def glb_node_names(path: Path) -> set[str]:
    data = path.read_bytes()
    length = int.from_bytes(data[12:16], "little")
    document = json.loads(data[20 : 20 + length])
    return {node.get("name", "") for node in document.get("nodes", [])}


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
        kwargs["export_apply"] = False

    if "export_cameras" in properties:
        kwargs["export_cameras"] = False

    if "export_lights" in properties:
        kwargs["export_lights"] = False

    if "export_animations" in properties:
        kwargs["export_animations"] = False

    path.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.export_scene.gltf(**kwargs)

    if not path.exists() or path.stat().st_size < 200:
        raise RuntimeError(f"GLB export did not write {path}")


def export_stack(stack_id: str, relative: str, root_name: str) -> dict[str, object]:
    source = ROOT / "assets" / "source" / relative
    target = ROOT / "assets" / "exported" / "stacks" / stack_id / f"{stack_id}.glb"
    bpy.ops.wm.open_mainfile(filepath=str(source))
    root = bpy.data.objects.get(root_name)

    if root is None:
        raise RuntimeError(f"{source.name} has no {root_name} object.")

    missing = [name for name in TIERS if bpy.data.objects.get(name) is None]

    if missing:
        raise RuntimeError(f"{source.name} is missing {missing}")

    export_glb(target, hierarchy(root))
    names = glb_node_names(target)
    exported_missing = [name for name in (root_name, *TIERS) if name not in names]

    if exported_missing:
        raise RuntimeError(f"{stack_id} GLB is missing {exported_missing}")

    return {"id": stack_id, "glb": str(target)}


def main() -> None:
    enable_gltf()
    print(json.dumps([export_stack(*item) for item in STACKS], indent=2))


if __name__ == "__main__":
    main()
