"""Confirm this Blender can run bpy and the built-in glTF importer/exporter."""

import addon_utils
import bpy
import sys


def enable_gltf() -> None:
    loaded_default, loaded = addon_utils.check("io_scene_gltf2")

    if loaded:
        print(f"gltf addon: enabled (default={loaded_default})")
        return

    addon_utils.enable("io_scene_gltf2", default_set=False, persistent=False)
    _loaded_default, loaded = addon_utils.check("io_scene_gltf2")

    if not loaded:
        raise RuntimeError("The built-in glTF addon io_scene_gltf2 could not be enabled.")

    print("gltf addon: enabled for this session")


def main() -> None:
    print(f"python: {sys.version.split()[0]}")
    print(f"bpy: {bpy.app.version_string}")
    enable_gltf()

    if not hasattr(bpy.ops.export_scene, "gltf"):
        raise RuntimeError("bpy.ops.export_scene.gltf is not available.")

    if not hasattr(bpy.ops.import_scene, "gltf"):
        raise RuntimeError("bpy.ops.import_scene.gltf is not available.")

    print("gltf export: available")
    print("gltf import: available")


if __name__ == "__main__":
    main()
