"""Adult male resident matched to the design sheet.

Large head, cream shirt, tan laced vest, brown belt with a gold buckle,
olive trousers, and brown boots. Soft clay surfaces. Height 1.02m.
The game placeholder is left unchanged.

The saved layout is a review view: overlays off, material preview, front ortho.
Character meshes stay in the Character collection. Cameras, lights, and the
review floor stay in Review and are not exported.
"""

import addon_utils
import json
import math
import struct
from pathlib import Path

import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[3]
SOURCE = ROOT / "assets" / "source" / "characters" / "adult-male"
EXPORT = ROOT / "assets" / "exported" / "characters" / "adult-male"
PREVIEW = Path(__file__).resolve().parents[1] / "output" / "adult-male"
BLEND_PATH = SOURCE / "adult-male.blend"
GLB_PATH = EXPORT / "adult-male.glb"
REPORT_PATH = PREVIEW / "adult-male-report.json"
MARKER = "friendlanders_adult_male"

# Facing -Y. Origin is on the ground between the feet.


def enable_gltf() -> None:
    _default, loaded = addon_utils.check("io_scene_gltf2")

    if not loaded:
        addon_utils.enable("io_scene_gltf2", default_set=False, persistent=False)


def refuse_unrelated_blend() -> None:
    if not BLEND_PATH.exists():
        return

    bpy.ops.wm.open_mainfile(filepath=str(BLEND_PATH))
    owned = bpy.context.scene.get(MARKER) is True
    bpy.ops.wm.read_factory_settings(use_empty=True)

    if not owned:
        raise RuntimeError(f"Refusing to overwrite an existing Blender file: {BLEND_PATH}")


def material(
    name: str,
    color: tuple[float, float, float],
    roughness: float,
    metallic: float = 0.0,
) -> bpy.types.Material:
    mat = bpy.data.materials.new(name)

    if mat.node_tree is None:
        mat.use_nodes = True

    mat.diffuse_color = (*color, 1.0)
    node = mat.node_tree.nodes.get("Principled BSDF")

    if node is None:
        raise RuntimeError(f"{name} has no Principled BSDF node.")

    node.inputs["Base Color"].default_value = (*color, 1.0)
    node.inputs["Roughness"].default_value = roughness
    node.inputs["Metallic"].default_value = metallic
    return mat


def activate(obj: bpy.types.Object) -> None:
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj


def sphere(name: str, location: tuple[float, float, float], scale: tuple[float, float, float], segments: int = 24) -> bpy.types.Object:
    bpy.ops.mesh.primitive_uv_sphere_add(
        segments=segments,
        ring_count=max(12, segments // 2),
        radius=1.0,
        location=location,
    )
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = scale
    activate(obj)
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    return obj


def rounded_box(name: str, location: tuple[float, float, float], size: tuple[float, float, float], bevel: float) -> bpy.types.Object:
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=location)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = size
    activate(obj)
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    modifier = obj.modifiers.new("Bevel", "BEVEL")
    modifier.width = bevel
    modifier.segments = 4
    modifier.affect = "EDGES"
    bpy.ops.object.modifier_apply(modifier=modifier.name)
    return obj


def join(name: str, objects: list[bpy.types.Object]) -> bpy.types.Object:
    bpy.ops.object.select_all(action="DESELECT")

    for obj in objects:
        obj.select_set(True)

    bpy.context.view_layer.objects.active = objects[0]
    bpy.ops.object.join()
    obj = bpy.context.active_object
    obj.name = name
    return obj


def finish_soft(obj: bpy.types.Object, voxel: float | None) -> None:
    activate(obj)

    if voxel is not None:
        remesh = obj.modifiers.new("Remesh", "REMESH")
        remesh.mode = "VOXEL"
        remesh.voxel_size = voxel
        remesh.use_smooth_shade = True
        bpy.ops.object.modifier_apply(modifier=remesh.name)

    smooth = obj.modifiers.new("Smooth", "SMOOTH")
    smooth.factor = 0.35
    smooth.iterations = 5
    bpy.ops.object.modifier_apply(modifier=smooth.name)
    subsurf = obj.modifiers.new("Subsurf", "SUBSURF")
    subsurf.levels = 1
    subsurf.render_levels = 1
    bpy.ops.object.modifier_apply(modifier=subsurf.name)
    bpy.ops.object.shade_smooth()


def assign(obj: bpy.types.Object, mat: bpy.types.Material) -> None:
    obj.data.materials.append(mat)


def look_at(camera: bpy.types.Object, target: tuple[float, float, float]) -> None:
    direction = Vector(target) - camera.location
    camera.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()


def add_camera(name: str, location: tuple[float, float, float], target: tuple[float, float, float], lens: float) -> None:
    data = bpy.data.cameras.new(name)
    data.lens = lens
    data.clip_start = 0.01
    camera = bpy.data.objects.new(name, data)
    bpy.context.scene.collection.objects.link(camera)
    camera.location = location
    look_at(camera, target)


def tube(name: str, points: list[tuple[float, float, float]], radius: float) -> bpy.types.Object:
    curve = bpy.data.curves.new(name, type="CURVE")
    curve.dimensions = "3D"
    curve.resolution_u = 10
    curve.bevel_depth = radius
    curve.bevel_resolution = 8
    curve.use_fill_caps = True
    spline = curve.splines.new("POLY")
    spline.points.add(len(points) - 1)

    for point, co in zip(spline.points, points):
        point.co = (co[0], co[1], co[2], 1.0)

    obj = bpy.data.objects.new(name, curve)
    bpy.context.scene.collection.objects.link(obj)
    activate(obj)
    bpy.ops.object.convert(target="MESH")
    return bpy.context.active_object


def soften(obj: bpy.types.Object) -> bpy.types.Object:
    activate(obj)
    bpy.ops.object.shade_smooth()
    return obj


def wear(name: str, objects: list[bpy.types.Object], mat: bpy.types.Material, voxel: float | None) -> bpy.types.Object:
    obj = join(name, objects) if len(objects) > 1 else objects[0]
    obj.name = name
    finish_soft(obj, voxel)
    assign(obj, mat)
    return obj


def fit_height(root: bpy.types.Object, height: float = 1.02) -> None:
    bpy.context.view_layer.update()
    lift = -bounds()["min"][2]

    for child in root.children:
        child.location.z += lift

    bpy.context.view_layer.update()
    root.scale = (height / bounds()["height"],) * 3
    bpy.context.view_layer.update()


def build() -> bpy.types.Object:
    skin = material("Skin", (0.95, 0.72, 0.58), 0.55)
    blush_mat = material("Blush", (0.93, 0.55, 0.48), 0.62)
    hair_mat = material("Hair", (0.45, 0.26, 0.16), 0.62)
    shirt_mat = material("Shirt", (0.94, 0.87, 0.75), 0.68)
    vest_mat = material("Vest", (0.74, 0.54, 0.33), 0.66)
    belt_mat = material("Belt", (0.32, 0.17, 0.1), 0.5)
    buckle_mat = material("Buckle", (0.82, 0.62, 0.24), 0.32, metallic=0.75)
    trouser_mat = material("Trousers", (0.36, 0.4, 0.22), 0.7)
    boot_mat = material("Boots", (0.3, 0.16, 0.1), 0.55)
    sclera = material("Sclera", (0.96, 0.95, 0.92), 0.25)
    iris = material("Iris", (0.28, 0.15, 0.08), 0.2)
    pupil = material("Pupil", (0.08, 0.04, 0.03), 0.15)
    mouth_mat = material("Mouth", (0.55, 0.24, 0.22), 0.4)
    lip_mat = material("Lip", (0.78, 0.42, 0.38), 0.45)
    brow_mat = material("Brow", (0.35, 0.2, 0.12), 0.55)
    catchlight = material("Catchlight", (0.97, 0.97, 0.94), 0.12)

    head = wear(
        "AdultMaleBody",
        [
            sphere("Head", (0.0, 0.0, 0.82), (0.162, 0.15, 0.158), 40),
            sphere("Jaw", (0.0, -0.02, 0.72), (0.125, 0.115, 0.08)),
            sphere("Cheek.L", (0.08, -0.04, 0.77), (0.055, 0.05, 0.05)),
            sphere("Cheek.R", (-0.08, -0.04, 0.77), (0.055, 0.05, 0.05)),
            sphere("Neck", (0.0, 0.0, 0.64), (0.07, 0.06, 0.055)),
            sphere("Ear.L", (0.15, 0.0, 0.79), (0.016, 0.01, 0.026), 16),
            sphere("Ear.R", (-0.15, 0.0, 0.79), (0.016, 0.01, 0.026), 16),
        ],
        skin,
        0.006,
    )
    nose = soften(sphere("AdultMaleNose", (0.0, -0.145, 0.785), (0.012, 0.012, 0.01), 24))
    assign(nose, skin)

    hair = wear(
        "AdultMaleHair",
        [
            sphere("Crown", (0.0, 0.01, 0.93), (0.175, 0.16, 0.07)),
            sphere("Back", (0.0, 0.06, 0.84), (0.16, 0.09, 0.12)),
            sphere("Side.L", (0.135, 0.03, 0.86), (0.05, 0.08, 0.07)),
            sphere("Side.R", (-0.12, 0.02, 0.87), (0.055, 0.08, 0.07)),
            sphere("Sweep", (-0.04, -0.07, 0.91), (0.09, 0.06, 0.045)),
            sphere("Bangs", (0.0, -0.11, 0.9), (0.11, 0.04, 0.03)),
        ],
        hair_mat,
        0.0065,
    )

    features = [nose]

    for side, sign in (("L", 1.0), ("R", -1.0)):
        white = soften(sphere(f"AdultMaleEye.{side}", (sign * 0.052, -0.132, 0.81), (0.03, 0.01, 0.034), 40))
        color = soften(sphere(f"AdultMaleIris.{side}", (sign * 0.052, -0.14, 0.808), (0.02, 0.007, 0.023), 32))
        dark = soften(sphere(f"AdultMalePupil.{side}", (sign * 0.052, -0.144, 0.808), (0.009, 0.004, 0.01), 24))
        light = soften(sphere(f"AdultMaleCatch.{side}", (sign * 0.045, -0.147, 0.818), (0.005, 0.003, 0.005), 12))
        brow = soften(sphere(f"AdultMaleBrow.{side}", (sign * 0.052, -0.135, 0.855), (0.03, 0.006, 0.007), 16))
        brow.rotation_euler.y = math.radians(-12 * sign)
        cheek = soften(sphere(f"AdultMaleBlush.{side}", (sign * 0.095, -0.125, 0.76), (0.026, 0.006, 0.016), 24))
        assign(white, sclera)
        assign(color, iris)
        assign(dark, pupil)
        assign(light, catchlight)
        assign(brow, brow_mat)
        assign(cheek, blush_mat)
        features.extend([white, color, dark, light, brow, cheek])

    mouth = soften(sphere("AdultMaleMouth", (0.0, -0.142, 0.735), (0.028, 0.008, 0.016), 28))
    assign(mouth, mouth_mat)
    lip_points = []

    for index in range(12):
        t = index / 11 * 2 - 1
        lip_points.append((t * 0.034, -0.15, 0.73 + t * t * 0.014))

    lip = tube("AdultMaleLip", lip_points, 0.004)
    activate(lip)
    bpy.ops.object.origin_set(type="ORIGIN_GEOMETRY", center="MEDIAN")
    lip.scale = (1.0, 0.35, 1.0)
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    soften(lip)
    assign(lip, lip_mat)
    features.extend([mouth, lip])

    sleeves = []

    for side, sign in (("L", 1.0), ("R", -1.0)):
        sleeve = wear(
            f"AdultMaleSleeve.{side}",
            [
                tube(
                    f"Sleeve.{side}",
                    [
                        (sign * 0.07, 0.0, 0.55),
                        (sign * 0.125, -0.01, 0.46),
                        (sign * 0.145, -0.02, 0.37),
                    ],
                    0.03,
                ),
                sphere(f"Cuff.{side}", (sign * 0.145, -0.02, 0.36), (0.042, 0.034, 0.026), 24),
            ],
            shirt_mat,
            0.006,
        )
        hand = soften(sphere(f"AdultMaleHand.{side}", (sign * 0.148, -0.035, 0.325), (0.034, 0.026, 0.04), 28))
        assign(hand, skin)
        sleeves.append(sleeve)
        features.append(hand)

    shirt = wear(
        "AdultMaleShirt",
        [sphere("Placket", (0.0, -0.04, 0.6), (0.055, 0.04, 0.035))],
        shirt_mat,
        None,
    )
    vest = wear(
        "AdultMaleVest",
        [
            sphere("VestChest", (0.0, -0.01, 0.52), (0.13, 0.1, 0.09)),
            sphere("VestBelly", (0.0, -0.005, 0.45), (0.135, 0.105, 0.08)),
            sphere("VestHem", (0.0, 0.0, 0.4), (0.125, 0.09, 0.05)),
        ],
        vest_mat,
        0.008,
    )
    lace_a = tube("LaceA", [(-0.016, -0.105, 0.55), (0.016, -0.105, 0.52)], 0.0045)
    lace_b = tube("LaceB", [(0.016, -0.107, 0.55), (-0.016, -0.107, 0.52)], 0.0045)
    laces = wear("AdultMaleLaces", [lace_a, lace_b], belt_mat, None)

    bpy.ops.mesh.primitive_torus_add(
        major_radius=0.1,
        minor_radius=0.01,
        location=(0.0, -0.01, 0.375),
        major_segments=40,
        minor_segments=12,
    )
    belt = soften(bpy.context.active_object)
    belt.name = "AdultMaleBelt"
    belt.scale = (1.05, 0.78, 0.85)
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    assign(belt, belt_mat)
    buckle = soften(rounded_box("AdultMaleBuckle", (0.0, -0.1, 0.375), (0.042, 0.014, 0.03), 0.004))
    assign(buckle, buckle_mat)

    trousers = wear(
        "AdultMaleTrousers",
        [
            sphere("Hips", (0.0, 0.0, 0.34), (0.11, 0.085, 0.045)),
            tube("Leg.L", [(0.05, 0.0, 0.33), (0.052, 0.0, 0.18), (0.05, 0.005, 0.07)], 0.048),
            tube("Leg.R", [(-0.05, 0.0, 0.33), (-0.052, 0.0, 0.18), (-0.05, 0.005, 0.07)], 0.048),
        ],
        trouser_mat,
        0.0065,
    )
    boots = [
        wear(
            f"AdultMaleBoot.{side}",
            [rounded_box(f"Boot.{side}", (sign * 0.052, -0.025, 0.05), (0.085, 0.155, 0.1), 0.03)],
            boot_mat,
            None,
        )
        for side, sign in (("L", 1.0), ("R", -1.0))
    ]

    root = bpy.data.objects.new("AdultMale", None)
    bpy.context.scene.collection.objects.link(root)
    parts = [head, hair, shirt, vest, laces, belt, buckle, trousers, mouth, lip, *sleeves, *boots, *features]
    bpy.ops.object.select_all(action="DESELECT")

    for part in parts:
        part.select_set(True)

    root.select_set(True)
    bpy.context.view_layer.objects.active = root
    bpy.ops.object.parent_set(type="OBJECT", keep_transform=True)
    fit_height(root, 1.02)
    return root


def review_ground() -> None:
    bpy.ops.mesh.primitive_plane_add(size=1.6, location=(0.0, 0.0, 0.0))
    ground = bpy.context.active_object
    ground.name = "ReviewGround"
    assign(ground, material("ReviewGround", (0.62, 0.66, 0.58), 0.9))


def bounds() -> dict[str, float]:
    lows = Vector((math.inf, math.inf, math.inf))
    highs = Vector((-math.inf, -math.inf, -math.inf))

    for obj in bpy.context.scene.objects:
        if obj.type != "MESH" or obj.name == "ReviewGround":
            continue

        for corner in obj.bound_box:
            world = obj.matrix_world @ Vector(corner)
            lows = Vector(tuple(min(lows[axis], world[axis]) for axis in range(3)))
            highs = Vector(tuple(max(highs[axis], world[axis]) for axis in range(3)))

    return {
        "min": [round(value, 4) for value in lows],
        "max": [round(value, 4) for value in highs],
        "size": [round(highs[axis] - lows[axis], 4) for axis in range(3)],
        "height": round(highs.z - lows.z, 4),
    }


def choose_engine(scene: bpy.types.Scene) -> str:
    identifiers = {item.identifier for item in scene.render.bl_rna.properties["engine"].enum_items}

    for candidate in ("BLENDER_EEVEE", "BLENDER_EEVEE_NEXT", "CYCLES"):
        if candidate in identifiers:
            scene.render.engine = candidate
            return candidate

    raise RuntimeError("No Eevee or Cycles render engine is available.")


def render_views() -> dict[str, str]:
    scene = bpy.context.scene
    engine = choose_engine(scene)
    scene.render.resolution_x = 720
    scene.render.resolution_y = 960
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = False
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGB"

    if engine == "CYCLES":
        scene.cycles.device = "CPU"
        scene.cycles.samples = 48
        scene.cycles.use_denoising = True
    elif hasattr(scene, "eevee"):
        scene.eevee.taa_render_samples = 32

    written = {}

    for name, filename in (
        ("Front", "adult-male-front.png"),
        ("Side", "adult-male-side.png"),
        ("Oblique", "adult-male-oblique.png"),
        ("Portrait", "adult-male-portrait.png"),
    ):
        scene.camera = bpy.data.objects[name]
        path = PREVIEW / filename
        scene.render.filepath = str(path)
        bpy.ops.render.render(write_still=True)

        if not path.exists() or path.stat().st_size < 1000:
            raise RuntimeError(f"Preview render did not write {path}")

        written[name] = str(path)

    return written


def hierarchy(root: bpy.types.Object) -> list[bpy.types.Object]:
    objects = [root]

    def walk(obj: bpy.types.Object) -> None:
        for child in obj.children:
            objects.append(child)
            walk(child)

    walk(root)
    return objects


def place(obj: bpy.types.Object, collection: bpy.types.Collection) -> None:
    for owner in list(obj.users_collection):
        owner.objects.unlink(obj)

    collection.objects.link(obj)


def organize_collections(root: bpy.types.Object) -> bpy.types.Collection:
    character_objects = hierarchy(root)
    character_ids = {obj.as_pointer() for obj in character_objects}
    review_objects = [obj for obj in bpy.context.scene.objects if obj.as_pointer() not in character_ids]

    for obj in review_objects:
        if obj.type in {"CAMERA", "LIGHT"} or obj.name == "ReviewGround":
            continue

        raise RuntimeError(f"Unexpected object would be filed under Review: {obj.name} ({obj.type}).")

    character = bpy.data.collections.new("Character")
    review = bpy.data.collections.new("Review")
    scene_root = bpy.context.scene.collection
    scene_root.children.link(character)
    scene_root.children.link(review)

    for obj in character_objects:
        place(obj, character)

    for obj in review_objects:
        place(obj, review)

    for child in list(scene_root.children):
        if child in {character, review}:
            continue

        if child.objects or child.children:
            raise RuntimeError(f"Unexpected objects remain in collection {child.name}.")

        scene_root.children.unlink(child)
        bpy.data.collections.remove(child)

    return character


def view3d_spaces() -> list[tuple]:
    windows = list(bpy.context.window_manager.windows)

    if not windows:
        raise RuntimeError("Blender has no window to store the review viewport.")

    found = []

    for window in windows:
        for area in window.screen.areas:
            if area.type != "VIEW_3D":
                continue

            region = next((item for item in area.regions if item.type == "WINDOW"), None)

            if region is None:
                continue

            found.append((window, area, region, area.spaces.active))

    if not found:
        raise RuntimeError("The Blender layout has no 3D Viewport.")

    return found


def hide_review_guides(space: bpy.types.SpaceView3D) -> None:
    space.shading.type = "MATERIAL"
    overlay = space.overlay
    overlay.show_overlays = False

    for name in (
        "show_floor",
        "show_ortho_grid",
        "show_axis_x",
        "show_axis_y",
        "show_axis_z",
        "show_cursor",
        "show_extras",
        "show_relationship_lines",
        "show_outline_selected",
        "show_bones",
        "show_annotation",
    ):
        if hasattr(overlay, name):
            setattr(overlay, name, False)


def configure_review_viewport(character_meshes: list[bpy.types.Object]) -> None:
    if not character_meshes:
        raise RuntimeError("There is no character mesh to frame.")

    bpy.ops.object.select_all(action="DESELECT")

    for obj in character_meshes:
        obj.select_set(True)

    bpy.context.view_layer.objects.active = character_meshes[0]
    views = view3d_spaces()
    window, area, region, space = views[0]

    with bpy.context.temp_override(window=window, area=area, region=region):
        axis_result = bpy.ops.view3d.view_axis(type="FRONT")
        frame_result = bpy.ops.view3d.view_selected()

    if "FINISHED" not in axis_result or "FINISHED" not in frame_result:
        raise RuntimeError(f"Could not frame the front view: axis {axis_result}, frame {frame_result}.")

    space.region_3d.view_perspective = "ORTHO"
    space.region_3d.view_distance *= 0.9
    space.clip_start = 0.01
    space.clip_end = 200.0
    hide_review_guides(space)

    for _window, _area, _region, other in views[1:]:
        other.region_3d.view_perspective = "ORTHO"
        other.region_3d.view_location = space.region_3d.view_location.copy()
        other.region_3d.view_rotation = space.region_3d.view_rotation.copy()
        other.region_3d.view_distance = space.region_3d.view_distance
        other.clip_start = 0.01
        other.clip_end = 200.0
        hide_review_guides(other)

    forward = space.region_3d.view_rotation @ Vector((0.0, 0.0, -1.0))
    location = space.region_3d.view_location
    distance = space.region_3d.view_distance

    if forward.y < 0.9:
        raise RuntimeError(f"Viewport is not the front view. Forward is {tuple(round(value, 3) for value in forward)}.")

    if abs(location.x) > 0.08 or not 0.3 <= location.z <= 0.75:
        raise RuntimeError(f"Character is not centered. Location is {tuple(round(value, 3) for value in location)}.")

    if not 0.5 <= distance <= 3.0:
        raise RuntimeError(f"Character framing distance {distance:.3f} is outside the review range.")

    bpy.ops.object.select_all(action="DESELECT")
    bpy.context.view_layer.objects.active = None


def export_glb(character_objects: list[bpy.types.Object]) -> None:
    bpy.ops.object.select_all(action="DESELECT")

    for obj in character_objects:
        if obj.name == "ReviewGround" or obj.type in {"CAMERA", "LIGHT"}:
            raise RuntimeError(f"{obj.name} is in the character export set.")

        obj.select_set(True)

    kwargs = {"filepath": str(GLB_PATH), "export_format": "GLB"}
    properties = set(bpy.ops.export_scene.gltf.get_rna_type().properties.keys())

    if "use_selection" not in properties:
        raise RuntimeError("glTF exporter cannot export a selection, so review objects would be included.")

    kwargs["use_selection"] = True

    if "export_yup" in properties:
        kwargs["export_yup"] = True

    if "export_apply" in properties:
        kwargs["export_apply"] = True

    if "export_cameras" in properties:
        kwargs["export_cameras"] = False

    if "export_lights" in properties:
        kwargs["export_lights"] = False

    bpy.ops.export_scene.gltf(**kwargs)

    if not GLB_PATH.exists() or GLB_PATH.stat().st_size < 500:
        raise RuntimeError(f"GLB export did not write {GLB_PATH}")


def read_glb_json(path: Path) -> dict:
    data = path.read_bytes()

    if len(data) < 20:
        raise RuntimeError("GLB file is too small to contain a JSON chunk.")

    magic, version, _length = struct.unpack_from("<4sII", data, 0)

    if magic != b"glTF" or version != 2:
        raise RuntimeError(f"Unexpected GLB header: {magic!r} version {version}.")

    chunk_length, chunk_type = struct.unpack_from("<I4s", data, 12)

    if chunk_type != b"JSON":
        raise RuntimeError("GLB JSON chunk is missing.")

    return json.loads(data[20 : 20 + chunk_length])


def assert_glb_excludes_review(path: Path) -> list[str]:
    document = read_glb_json(path)

    if document.get("cameras"):
        raise RuntimeError("GLB contains cameras.")

    extensions = document.get("extensions", {})
    used = document.get("extensionsUsed", [])

    if "KHR_lights_punctual" in extensions or "KHR_lights_punctual" in used:
        raise RuntimeError("GLB contains lights.")

    names = [node.get("name", "") for node in document.get("nodes", [])]
    mesh_names = [mesh.get("name", "") for mesh in document.get("meshes", [])]
    banned = {"ReviewGround", "Key", "Fill", "Front", "Side", "Oblique", "Portrait"}
    present = sorted(name for name in (*names, *mesh_names) if name in banned)

    if present:
        raise RuntimeError(f"GLB contains review objects: {present}")

    if not any(name.startswith("AdultMale") for name in names):
        raise RuntimeError(f"GLB is missing the character. Nodes: {names}")

    return names


def viewport_report(space: bpy.types.SpaceView3D) -> dict[str, object]:
    location = space.region_3d.view_location
    forward = space.region_3d.view_rotation @ Vector((0.0, 0.0, -1.0))
    return {
        "shading": space.shading.type,
        "projection": space.region_3d.view_perspective,
        "overlays": space.overlay.show_overlays,
        "extras": space.overlay.show_extras,
        "grid": space.overlay.show_floor or space.overlay.show_ortho_grid,
        "axes": space.overlay.show_axis_x or space.overlay.show_axis_y or space.overlay.show_axis_z,
        "viewLocation": [round(value, 4) for value in location],
        "viewDistance": round(space.region_3d.view_distance, 4),
        "forwardY": round(forward.y, 4),
    }


def assert_saved_review_state() -> dict[str, object]:
    bpy.ops.wm.open_mainfile(filepath=str(BLEND_PATH))
    scene = bpy.context.scene
    names = [child.name for child in scene.collection.children]

    if names != ["Character", "Review"]:
        raise RuntimeError(f"Saved collections are {names}.")

    character = bpy.data.collections["Character"]
    review = bpy.data.collections["Review"]
    required = {"Front", "Side", "Oblique", "Portrait", "Key", "Fill", "ReviewGround"}
    review_names = {obj.name for obj in review.objects}
    missing = required - review_names

    if missing:
        raise RuntimeError(f"Review collection is missing {sorted(missing)}.")

    if any(obj.type in {"CAMERA", "LIGHT"} or obj.name == "ReviewGround" for obj in character.objects):
        raise RuntimeError("Character collection contains a review object.")

    if not any(obj.type == "MESH" for obj in character.objects):
        raise RuntimeError("Character collection has no mesh.")

    selected = [obj.name for obj in scene.objects if obj.select_get()]

    if selected or bpy.context.view_layer.objects.active is not None:
        active = bpy.context.view_layer.objects.active
        active_name = active.name if active is not None else None
        raise RuntimeError(f"Saved file still has a selection. Selected {selected}, active {active_name}.")

    if scene.camera is None or scene.camera.name != "Front":
        camera_name = None if scene.camera is None else scene.camera.name
        raise RuntimeError(f"Render camera is {camera_name}, expected Front.")

    _window, _area, _region, space = view3d_spaces()[0]
    state = viewport_report(space)

    if state["shading"] != "MATERIAL" or state["projection"] != "ORTHO" or state["overlays"] or state["forwardY"] < 0.9:
        raise RuntimeError(f"Saved viewport is not the front material-preview review: {state}")

    if state["extras"] or state["grid"] or state["axes"]:
        raise RuntimeError(f"Saved viewport still shows review guides: {state}")

    state["selected"] = selected
    state["renderCamera"] = scene.camera.name
    state["collections"] = {
        "Character": sorted(obj.name for obj in character.objects),
        "Review": sorted(review_names),
    }
    return state


def main() -> None:
    enable_gltf()
    SOURCE.mkdir(parents=True, exist_ok=True)
    EXPORT.mkdir(parents=True, exist_ok=True)
    PREVIEW.mkdir(parents=True, exist_ok=True)
    refuse_unrelated_blend()
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene[MARKER] = True
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.scale_length = 1.0
    scene.unit_settings.length_unit = "METERS"

    world = bpy.data.worlds.new("ReviewWorld")
    scene.world = world

    if world.node_tree is None:
        world.use_nodes = True

    background = world.node_tree.nodes.get("Background")

    if background is not None:
        background.inputs["Color"].default_value = (0.8, 0.78, 0.72, 1.0)
        background.inputs["Strength"].default_value = 0.55

    key = bpy.data.lights.new("Key", type="SUN")
    key.energy = 3.2
    key_obj = bpy.data.objects.new("Key", key)
    scene.collection.objects.link(key_obj)
    key_obj.rotation_euler = (math.radians(48), math.radians(-8), math.radians(-28))
    fill = bpy.data.lights.new("Fill", type="SUN")
    fill.energy = 1.3
    fill_obj = bpy.data.objects.new("Fill", fill)
    scene.collection.objects.link(fill_obj)
    fill_obj.rotation_euler = (math.radians(62), math.radians(18), math.radians(40))

    root = build()
    review_ground()
    measured = bounds()

    if measured["min"][2] > 0.01 or measured["min"][2] < -0.01:
        raise RuntimeError(f"Feet are not on the ground: {measured}")

    if not 1.0 <= measured["height"] <= 1.04:
        raise RuntimeError(f"Height {measured['height']} is outside the 1.02m design.")

    add_camera("Front", (0.0, -1.55, 0.55), (0.0, 0.0, 0.5), 50)
    add_camera("Side", (1.55, 0.0, 0.55), (0.0, 0.0, 0.5), 50)
    add_camera("Oblique", (1.05, -1.25, 0.72), (0.0, 0.0, 0.5), 48)
    add_camera("Portrait", (0.06, -0.9, 0.84), (0.0, -0.04, 0.8), 65)
    character = organize_collections(root)
    scene.camera = bpy.data.objects["Front"]
    configure_review_viewport([obj for obj in character.objects if obj.type == "MESH"])
    bpy.ops.wm.save_as_mainfile(filepath=str(BLEND_PATH))
    previews = render_views()
    export_glb(list(character.objects))
    glb_nodes = assert_glb_excludes_review(GLB_PATH)
    review = assert_saved_review_state()
    report = {
        "id": "adult-male",
        "style": "design sheet adult male: cream shirt, tan laced vest, gold buckle, olive trousers, brown boots, height 1.02m",
        "not": "game replacement or a rig",
        "blend": str(BLEND_PATH),
        "glb": str(GLB_PATH),
        "previews": previews,
        "boundsMeters": measured,
        "forward": "Blender -Y, glTF +Z",
        "origin": "ground between the feet",
        "glbNodeCount": len(glb_nodes),
        "glbExcludesReview": True,
        "review": review,
    }
    REPORT_PATH.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
