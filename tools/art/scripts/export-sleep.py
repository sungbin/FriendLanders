"""Blender background exporter for the three outdoor sleep scenes."""
from pathlib import Path
import bpy
import json

assets = Path(__file__).resolve().parents[3] / 'assets'
bpy.ops.wm.open_mainfile(filepath=str(assets / 'source/characters/animations/sleep/outdoor-sleep.blend'))
for kind in ('man', 'woman', 'child'):
    scene = bpy.data.scenes['outdoor-sleep-' + kind]
    bpy.context.window.scene = scene
    scene.frame_set(1)
    bpy.ops.object.select_all(action='DESELECT')
    for obj in scene.objects:
        if obj.name == 'Plane' or obj.type not in {'ARMATURE', 'EMPTY', 'MESH'}:
            continue
        for mod in obj.modifiers:
            if mod.type == 'SUBSURF':
                mod.levels = min(mod.levels, 1)
                mod.render_levels = min(mod.render_levels, 1)
        obj.select_set(True)
    path = assets / 'exported/characters' / kind / f'sleep-{kind}.glb'
    bpy.ops.export_scene.gltf(
        filepath=str(path), export_format='GLB', use_selection=True, use_active_scene=True,
        export_apply=True, export_animation_mode='SCENE', export_frame_range=True,
        export_force_sampling=True, export_anim_single_armature=True,
    )
    data = path.read_bytes()
    doc = json.loads(data[20:20 + int.from_bytes(data[12:16], 'little')])
    names = {clip['name'] for clip in doc['animations']}
    assert names == {'Rig-' + kind, *(f'sleep-z-{kind}-{i}' for i in range(3))}, names
    print('PASS', kind, len(data))

