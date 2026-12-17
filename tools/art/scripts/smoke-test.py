"""Build a temporary cube-and-sphere scene, then prove the glTF axis conversion.

This file is a pipeline check. It is not a resident, and it only writes the
art-smoke files under tools/art/output/smoke.
"""

import addon_utils
import json
import struct
from pathlib import Path

import bpy
from mathutils import Vector

SMOKE_KEY = "friendlanders_art_smoke"
OUTPUT = Path(__file__).resolve().parents[1] / "output" / "smoke"
BLEND_PATH = OUTPUT / "art-smoke.blend"
GLB_PATH = OUTPUT / "art-smoke.glb"
REPORT_PATH = OUTPUT / "art-smoke-report.json"

CUBE_LOCATION = (0.0, 0.0, 0.5)
CUBE_SIZE = 1.0
SPHERE_LOCATION = (0.75, 0.0, 0.25)
SPHERE_RADIUS = 0.25
MARKER_LOCATION = (0.0, -1.0, 0.1)
MARKER_SIZE = 0.2
POSITION_TOLERANCE = 0.001
SIZE_TOLERANCE = 0.02


def enable_gltf() -> None:
    _default, loaded = addon_utils.check("io_scene_gltf2")

    if not loaded:
        addon_utils.enable("io_scene_gltf2", default_set=False, persistent=False)

    _default, loaded = addon_utils.check("io_scene_gltf2")

    if not loaded:
        raise RuntimeError("The built-in glTF addon io_scene_gltf2 could not be enabled.")


def refuse_unrelated_blend() -> None:
    if not BLEND_PATH.exists():
        return

    bpy.ops.wm.open_mainfile(filepath=str(BLEND_PATH))
    owned = bpy.context.scene.get(SMOKE_KEY) is True
    bpy.ops.wm.read_factory_settings(use_empty=True)

    if not owned:
        raise RuntimeError(f"Refusing to overwrite an existing Blender file: {BLEND_PATH}")


def principled_material(name: str, color: tuple[float, float, float]) -> bpy.types.Material:
    material = bpy.data.materials.new(name)

    if material.node_tree is None:
        material.use_nodes = True

    material.diffuse_color = (*color, 1.0)
    node = material.node_tree.nodes.get("Principled BSDF")

    if node is None:
        raise RuntimeError(f"{name} has no Principled BSDF node.")

    base = node.inputs.get("Base Color")
    roughness = node.inputs.get("Roughness")
    metallic = node.inputs.get("Metallic")

    if base is None or roughness is None or metallic is None:
        available = ", ".join(node.inputs.keys())
        raise RuntimeError(f"Principled BSDF sockets changed. Available: {available}")

    base.default_value = (*color, 1.0)
    roughness.default_value = 0.55
    metallic.default_value = 0.0
    return material


def assign(obj: bpy.types.Object, material: bpy.types.Material) -> None:
    obj.data.materials.append(material)


def look_at(camera: bpy.types.Object, target: tuple[float, float, float]) -> None:
    direction = Vector(target) - camera.location
    camera.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()


def add_camera(name: str, location: tuple[float, float, float], ortho_scale: float) -> bpy.types.Object:
    data = bpy.data.cameras.new(name)
    data.type = "ORTHO"
    data.ortho_scale = ortho_scale
    camera = bpy.data.objects.new(name, data)
    bpy.context.scene.collection.objects.link(camera)
    camera.location = location
    look_at(camera, (0.0, 0.0, 0.5))
    return camera


def build_scene() -> None:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene[SMOKE_KEY] = True
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.scale_length = 1.0
    scene.unit_settings.length_unit = "METERS"

    world = bpy.data.worlds.new("SmokeWorld")
    scene.world = world

    if world.node_tree is None:
        world.use_nodes = True

    background = world.node_tree.nodes.get("Background")

    if background is not None:
        background.inputs["Color"].default_value = (0.78, 0.8, 0.78, 1.0)

    sun_data = bpy.data.lights.new("SmokeSun", type="SUN")
    sun_data.energy = 3.0
    sun = bpy.data.objects.new("SmokeSun", sun_data)
    scene.collection.objects.link(sun)
    sun.rotation_euler = (0.8, 0.15, 0.6)

    bpy.ops.mesh.primitive_cube_add(size=CUBE_SIZE, location=CUBE_LOCATION)
    cube = bpy.context.active_object
    cube.name = "SmokeCube"
    assign(cube, principled_material("SmokeCubeMaterial", (0.86, 0.48, 0.22)))

    bpy.ops.mesh.primitive_uv_sphere_add(
        radius=SPHERE_RADIUS,
        location=SPHERE_LOCATION,
        segments=24,
        ring_count=12,
    )
    sphere = bpy.context.active_object
    sphere.name = "SmokeSphere"
    assign(sphere, principled_material("SmokeSphereMaterial", (0.22, 0.46, 0.82)))

    bpy.ops.mesh.primitive_cube_add(size=MARKER_SIZE, location=MARKER_LOCATION)
    marker = bpy.context.active_object
    marker.name = "FrontMarker"
    assign(marker, principled_material("FrontMarkerMaterial", (0.86, 0.16, 0.16)))

    add_camera("FrontCamera", (0.0, -4.0, 0.5), 3.4)
    add_camera("SideCamera", (4.0, 0.0, 0.5), 3.4)
    add_camera("ObliqueCamera", (3.0, -3.0, 2.4), 4.2)
    bpy.context.view_layer.update()


def render_views() -> dict[str, str]:
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_WORKBENCH"
    scene.render.resolution_x = 640
    scene.render.resolution_y = 480
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = False
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGB"
    scene.display.shading.light = "STUDIO"
    scene.display.shading.color_type = "MATERIAL"
    scene.display.shading.show_object_outline = False

    written: dict[str, str] = {}

    for name, filename in (
        ("FrontCamera", "art-smoke-front.png"),
        ("SideCamera", "art-smoke-side.png"),
        ("ObliqueCamera", "art-smoke-oblique.png"),
    ):
        camera = bpy.data.objects[name]
        scene.camera = camera
        path = OUTPUT / filename
        scene.render.filepath = str(path)
        bpy.ops.render.render(write_still=True)

        if not path.exists() or path.stat().st_size < 1000:
            raise RuntimeError(f"Preview render did not write {path}")

        written[name] = str(path)

    return written


def export_glb() -> None:
    kwargs = {"filepath": str(GLB_PATH), "export_format": "GLB"}
    properties = set(bpy.ops.export_scene.gltf.get_rna_type().properties.keys())

    if "export_yup" in properties:
        kwargs["export_yup"] = True

    if "export_apply" in properties:
        kwargs["export_apply"] = True

    if "export_cameras" in properties:
        kwargs["export_cameras"] = False

    if "export_lights" in properties:
        kwargs["export_lights"] = False

    if "export_extras" in properties:
        kwargs["export_extras"] = False

    bpy.ops.export_scene.gltf(**kwargs)

    if not GLB_PATH.exists() or GLB_PATH.stat().st_size < 100:
        raise RuntimeError(f"GLB export did not write {GLB_PATH}")


def read_glb_json(path: Path) -> dict:
    data = path.read_bytes()

    if len(data) < 20:
        raise RuntimeError("GLB file is too small to contain a JSON chunk.")

    magic, version, length = struct.unpack_from("<4sII", data, 0)

    if magic != b"glTF":
        raise RuntimeError(f"GLB magic is {magic!r}, expected glTF.")

    if version != 2:
        raise RuntimeError(f"GLB container version is {version}, expected 2.")

    if length != len(data):
        raise RuntimeError(f"GLB length header is {length}, file is {len(data)} bytes.")

    chunk_length, chunk_type = struct.unpack_from("<I4s", data, 12)

    if chunk_type != b"JSON":
        raise RuntimeError(f"First GLB chunk is {chunk_type!r}, expected JSON.")

    document = json.loads(data[20 : 20 + chunk_length])

    if document.get("asset", {}).get("version") != "2.0":
        raise RuntimeError("glTF asset.version is not 2.0.")

    return document


def identity() -> list[list[float]]:
    return [
        [1.0, 0.0, 0.0, 0.0],
        [0.0, 1.0, 0.0, 0.0],
        [0.0, 0.0, 1.0, 0.0],
        [0.0, 0.0, 0.0, 1.0],
    ]


def multiply(left: list[list[float]], right: list[list[float]]) -> list[list[float]]:
    return [
        [sum(left[row][k] * right[k][column] for k in range(4)) for column in range(4)]
        for row in range(4)
    ]


def transform_point(matrix: list[list[float]], point: tuple[float, float, float]) -> tuple[float, float, float]:
    x, y, z = point
    return (
        matrix[0][0] * x + matrix[0][1] * y + matrix[0][2] * z + matrix[0][3],
        matrix[1][0] * x + matrix[1][1] * y + matrix[1][2] * z + matrix[1][3],
        matrix[2][0] * x + matrix[2][1] * y + matrix[2][2] * z + matrix[2][3],
    )


def translation(offset: list[float]) -> list[list[float]]:
    matrix = identity()
    matrix[0][3], matrix[1][3], matrix[2][3] = offset
    return matrix


def scale_matrix(scale: list[float]) -> list[list[float]]:
    matrix = identity()
    matrix[0][0], matrix[1][1], matrix[2][2] = scale
    return matrix


def quaternion_matrix(quaternion: list[float]) -> list[list[float]]:
    x, y, z, w = quaternion
    return [
        [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w), 0.0],
        [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w), 0.0],
        [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y), 0.0],
        [0.0, 0.0, 0.0, 1.0],
    ]


def node_matrix(node: dict) -> list[list[float]]:
    if "matrix" in node:
        raw = node["matrix"]
        return [[raw[column * 4 + row] for column in range(4)] for row in range(4)]

    return multiply(
        multiply(
            translation(node.get("translation", [0.0, 0.0, 0.0])),
            quaternion_matrix(node.get("rotation", [0.0, 0.0, 0.0, 1.0])),
        ),
        scale_matrix(node.get("scale", [1.0, 1.0, 1.0])),
    )


def gltf_centers(document: dict) -> dict[str, dict[str, list[float]]]:
    nodes = document.get("nodes", [])
    meshes = document.get("meshes", [])
    accessors = document.get("accessors", [])
    world: dict[int, list[list[float]]] = {}

    def visit(index: int, parent: list[list[float]]) -> None:
        matrix = multiply(parent, node_matrix(nodes[index]))
        world[index] = matrix

        for child in nodes[index].get("children", []):
            visit(child, matrix)

    for scene in document.get("scenes", []):
        for root in scene.get("nodes", []):
            visit(root, identity())

    found: dict[str, dict[str, list[float]]] = {}

    for index, node in enumerate(nodes):
        mesh_index = node.get("mesh")

        if mesh_index is None or index not in world:
            continue

        primitives = meshes[mesh_index].get("primitives", [])

        if not primitives:
            continue

        position = primitives[0].get("attributes", {}).get("POSITION")

        if position is None:
            continue

        accessor = accessors[position]
        minimum = accessor.get("min")
        maximum = accessor.get("max")

        if minimum is None or maximum is None:
            continue

        local_center = tuple((minimum[axis] + maximum[axis]) / 2 for axis in range(3))
        center = transform_point(world[index], local_center)
        corners = [
            transform_point(
                world[index],
                (minimum[0] if x == 0 else maximum[0], minimum[1] if y == 0 else maximum[1], minimum[2] if z == 0 else maximum[2]),
            )
            for x in (0, 1)
            for y in (0, 1)
            for z in (0, 1)
        ]
        size = [
            max(corner[axis] for corner in corners) - min(corner[axis] for corner in corners)
            for axis in range(3)
        ]
        found[node.get("name", f"node-{index}")] = {
            "center": [round(value, 6) for value in center],
            "size": [round(value, 6) for value in size],
        }

    return found


def close(actual: float, expected: float, tolerance: float) -> bool:
    return abs(actual - expected) <= tolerance


def require_center(centers: dict, name: str, expected: tuple[float, float, float]) -> list[float]:
    match = centers.get(name)

    if match is None:
        known = ", ".join(sorted(centers))
        raise RuntimeError(f"GLB is missing {name}. Found: {known}")

    center = match["center"]

    if not all(close(center[axis], expected[axis], POSITION_TOLERANCE) for axis in range(3)):
        raise RuntimeError(f"{name} glTF center is {center}, expected {list(expected)}.")

    return center


def reimport_centers() -> dict[str, list[float]]:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(GLB_PATH))
    bpy.context.view_layer.update()
    centers: dict[str, list[float]] = {}

    for name in ("SmokeCube", "SmokeSphere", "FrontMarker"):
        obj = bpy.data.objects.get(name)

        if obj is None:
            known = ", ".join(sorted(item.name for item in bpy.data.objects))
            raise RuntimeError(f"Reimport is missing {name}. Found: {known}")

        corners = [obj.matrix_world @ Vector(corner) for corner in obj.bound_box]
        center = sum(corners, Vector()) / 8
        size = Vector(
            (
                max(corner.x for corner in corners) - min(corner.x for corner in corners),
                max(corner.y for corner in corners) - min(corner.y for corner in corners),
                max(corner.z for corner in corners) - min(corner.z for corner in corners),
            )
        )
        centers[name] = {
            "center": [round(center.x, 6), round(center.y, 6), round(center.z, 6)],
            "size": [round(size.x, 6), round(size.y, 6), round(size.z, 6)],
        }

        expected_location = {
            "SmokeCube": CUBE_LOCATION,
            "SmokeSphere": SPHERE_LOCATION,
            "FrontMarker": MARKER_LOCATION,
        }[name]

        if not all(close(centers[name]["center"][axis], expected_location[axis], POSITION_TOLERANCE) for axis in range(3)):
            raise RuntimeError(
                f"Reimported {name} center is {centers[name]['center']}, expected {list(expected_location)}."
            )

    cube_size = centers["SmokeCube"]["size"]

    if not all(close(axis, CUBE_SIZE, SIZE_TOLERANCE) for axis in cube_size):
        raise RuntimeError(f"Reimported cube size is {cube_size}, expected about 1 meter.")

    sphere_size = centers["SmokeSphere"]["size"]
    expected_diameter = SPHERE_RADIUS * 2

    if not all(close(axis, expected_diameter, SIZE_TOLERANCE) for axis in sphere_size):
        raise RuntimeError(f"Reimported sphere size is {sphere_size}, expected diameter {expected_diameter}.")

    return centers


def main() -> None:
    enable_gltf()
    OUTPUT.mkdir(parents=True, exist_ok=True)
    refuse_unrelated_blend()
    build_scene()
    previews = render_views()
    bpy.ops.wm.save_as_mainfile(filepath=str(BLEND_PATH))
    export_glb()
    document = read_glb_json(GLB_PATH)
    delivered = gltf_centers(document)
    require_center(delivered, "SmokeCube", (CUBE_LOCATION[0], CUBE_LOCATION[2], -CUBE_LOCATION[1]))
    require_center(delivered, "SmokeSphere", (SPHERE_LOCATION[0], SPHERE_LOCATION[2], -SPHERE_LOCATION[1]))
    require_center(delivered, "FrontMarker", (MARKER_LOCATION[0], MARKER_LOCATION[2], -MARKER_LOCATION[1]))
    cube_size = delivered["SmokeCube"]["size"]

    if not all(close(axis, CUBE_SIZE, SIZE_TOLERANCE) for axis in cube_size):
        raise RuntimeError(f"GLB cube size is {cube_size}, expected about 1 meter.")

    restored = reimport_centers()
    report = {
        "purpose": "temporary art-pipeline smoke model, not a resident",
        "blend": str(BLEND_PATH),
        "glb": str(GLB_PATH),
        "previews": previews,
        "gltfAssetVersion": document["asset"]["version"],
        "authoring": {
            "up": "+Z",
            "forward": "-Y",
            "cube": list(CUBE_LOCATION),
            "sphere": list(SPHERE_LOCATION),
            "frontMarker": list(MARKER_LOCATION),
        },
        "glbWorld": delivered,
        "reimportedBlenderWorld": restored,
        "axisCheck": "passed",
    }
    REPORT_PATH.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    print(f"smoke blend: {BLEND_PATH}")
    print(f"smoke glb: {GLB_PATH}")
    print(f"smoke report: {REPORT_PATH}")


if __name__ == "__main__":
    main()
