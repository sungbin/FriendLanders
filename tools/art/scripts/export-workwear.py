"""Export the village workwear, rig props and timed interaction scenes. Run with Blender in background."""
import json
import runpy
from pathlib import Path
import bpy as b
from mathutils import Matrix as M
from math import pi

api=runpy.run_path(str(Path(__file__).with_name('export-resident-blends.py')))
api['enable_gltf']()
assets=api['ROOT']/'assets'
src=assets/'source'
out=assets/'exported'
chars=src/'characters'
def load(path):
    b.ops.wm.open_mainfile(filepath=str(path))
def simplify(objs):
    for obj in objs:
        for mod in obj.modifiers:
            if mod.type=='SUBSURF':
                mod.levels=min(mod.levels,1)
                mod.render_levels=min(mod.render_levels,1)
def scene_glb(path,objs):
    path.parent.mkdir(parents=True,exist_ok=True)
    b.ops.object.select_all(action='DESELECT')
    for o in objs:o.select_set(True)
    simplify(objs)
    b.ops.export_scene.gltf(filepath=str(path),export_format='GLB',use_selection=True,use_active_scene=True,export_apply=True,export_animation_mode='SCENE',export_frame_range=True,export_force_sampling=True)
def read(path):
    data=path.read_bytes()
    return json.loads(data[20:20+int.from_bytes(data[12:16],'little')])
def add_prop(root,rig,prop):
    with b.data.libraries.load(str(chars/'props'/prop/(prop+'.blend'))) as (lib,dst):
        dst.objects=[n for n in lib.objects if n not in ('Sun','Camera')]
    item=next(o for o in dst.objects if not o.parent)
    for obj in dst.objects:b.context.scene.collection.objects.link(obj)
    item.name='carried-'+prop
    item.parent=rig
    item.parent_type='BONE'
    item.parent_bone='Arm.L' if prop=='seed-bag' else 'Arm.R'
    b.context.view_layer.update()
    pos=(0,-.6,25.9) if prop in ['log','plank'] else (21.6 if prop=='seed-bag' else -21.6,-.6,29)
    angle={'axe':154,'sickle':154,'pickaxe':154,'hammer':154,'seed-bag':61}.get(prop,0)
    item.matrix_world=root.matrix_world @ M.Translation(pos) @ M.Rotation(angle*pi/180,4,'X') @ M.Rotation(pi if angle==154 else 0,4,'Z') @ M.Scale(100,4)
def add_action(group,clip,kind,name=None):
    with b.data.libraries.load(str(chars/'animations'/group/(clip+'.blend'))) as (lib,dst):
        dst.actions=[clip+'-woman' if kind=='woman' and clip+'-woman' in lib.actions else clip]
    a=dst.actions[0]
    a.name=name or clip
    a.use_fake_user=True
def worker(job,kind):
    name=job+'-'+kind
    load(chars/'outfits'/job/(name+'.blend'))
    root=b.data.objects[kind.title()]
    rig=b.data.objects['Rig']
    rig.animation_data_clear()
    for p in rig.pose.bones:p.matrix_basis=M.Identity(4)
    for clip in ['carry-walk','pick-up','put-down','eat-berry']:add_action('common',clip,kind)
    for group,clip,alias in [('lumberjack','chop-tree',{'quarry-worker':'mine-rock','builder':'hammer'}.get(job)),('sawmill','sawmill-work',None),('farmer','sow-seeds',None),('farmer','harvest-with-sickle',None)]:
        add_action(group,clip,kind,alias)
    for prop in ['log','plank','berries','axe','hammer','sickle','seed-bag','pickaxe']:add_prop(root,rig,prop)
    objects=api['hierarchy'](root)
    api['convert_curves'](objects)
    simplify(objects)
    api['pose_motion'](objects)
    path=out/'characters/outfits'/(name+'.glb')
    api['export_glb'](path,objects)
    doc=read(path)
    clips={a['name'] for a in doc['animations']}
    print('CMP',name,clips,flush=True)
    assert len(clips)>=10 and {'walk','idle','pick-up','carry-walk','put-down'}<=clips
    assert len([o for o in doc['nodes'] if o.get('name','').startswith('carried-')])==8
for n in ['rock-small','rock-medium','rock-large','quarry','forestry-office']:
    folder='nature/rocks' if n.startswith('rock-') else 'buildings'
    load(src/folder/n/(n+'.blend'))
    path=out/folder/n/(n+'.glb')
    scene_glb(path,api['hierarchy'](b.data.objects[n]))
    assert any(o.get('name')==n for o in read(path)['nodes'])
for action in ['enter-building','exit-building']:
    load(chars/'animations/common'/(action+'.blend'))
    for kind in ['man','woman','child']:
        s=b.data.scenes[action+'-'+kind]
        b.context.window.scene=s
        s.frame_set(1)
        path=out/'characters/doors'/(s.name+'.glb')
        scene_glb(path,[o for o in s.objects if o.type in ['EMPTY','ARMATURE','MESH'] and o.name!='Plane'])
        assert len(read(path)['animations'])>=3
for job in ['builder','lumberjack','quarry-worker','farmer','sawmill']:
    for kind in ['man','woman']:worker(job,kind)
print('PASS export')
