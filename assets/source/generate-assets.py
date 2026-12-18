import bpy as b,bmesh,math,random,os
from math import pi,sin,cos,atan2
from mathutils import Vector
ROOT=os.path.dirname(os.path.abspath(__file__))
def init():
 b.context.preferences.filepaths.save_version=0
 global S,M,cache
 b.ops.wm.read_factory_settings(use_empty=True)
 S=b.context.scene;M={};cache={}
 for k,h in zip('cherry ruby oak pine dark cut bark clay red rust blue sea sky moss leaf fern lime grass soil cream white rock gray iron black brass glow flame grain sack apple smoke'.split(),'ec2349 bb1236 a76236 cd8850 603622 f2b973 80432a df6036 bf4227 ef7948 445d80 54739a 6487ac 42613b 60813e 789544 a8b94b 96a64d b88958 f6d59e fff1ce b4a092 88766c 697079 3e3433 eab14e ffd56a ff7420 f0ae36 ebc68a cf4930 fff5ea'.split()):
  m=M[k]=b.data.materials.new(k);m.diffuse_color=tuple((int(h[i:i+2],16)/255)**2.2 for i in (0,2,4))+(1,)
  m.use_nodes=True;p=m.node_tree.nodes.get('Principled BSDF');p.inputs['Base Color'].default_value=m.diffuse_color;p.inputs['Roughness'].default_value=.68
  if k in ['glow','flame']:
   p.inputs['Emission Color'].default_value=m.diffuse_color;p.inputs['Emission Strength'].default_value=1.7
def obj(n,k,p,d,shape=0,r=.04,rot=(0,0,0)):
 key=(k,d,shape,r)
 if key not in cache:
  bm=bmesh.new()
  if shape==0:bmesh.ops.create_cube(bm,size=1)
  elif shape==1:bmesh.ops.create_uvsphere(bm,u_segments=16,v_segments=10,radius=.5)
  else:bmesh.ops.create_cone(bm,cap_ends=True,segments=24,radius1=.5,radius2=.5 if shape==2 else .065,depth=1)
  bmesh.ops.scale(bm,vec=d,verts=list(bm.verts))
  bm.normal_update()
  if shape!=1 and r:
   bmesh.ops.bevel(bm,geom=list(bm.edges)+list(bm.verts),offset=min(r,min(d)*.4),profile=.5,segments=3,affect='EDGES',clamp_overlap=True)
  bm.normal_update()
  for f in bm.faces:f.smooth=shape==1 or f.calc_area()<.0005
  me=cache[key]=b.data.meshes.new(n);bm.to_mesh(me);bm.free();me.materials.append(M[k])
 o=b.data.objects.new(n,cache[key]);C.objects.link(o);o.parent=R;o.location=p;o.rotation_euler=rot
 return o
def box(k,x,y,z,a,d,h,r=.045,rot=(0,0,0),n='Timber'):return obj(n,k,(x,y,z),(a,d,h),0,r,rot)
def ball(k,x,y,z,a,d,h,n='Foliage'):return obj(n,k,(x,y,z),(a,d,h),1)
def cyl(k,x,y,z,a,h,axis=2,n='Round'):return obj(n,k,(x,y,z),(a,a,h),2,.026,[(0,pi/2,0),(pi/2,0,0),(0,0,0)][axis])
def beam(k,a,d,w,n='Brace'):
 v=Vector(d)-Vector(a)
 o=box(k,*((Vector(d)+Vector(a))/2),w,w,v.length,n=n)
 o.rotation_euler=v.to_track_quat('Z','Y').to_euler();return o
def log(x,y,z,length=1.2,d=.32):
 cyl('bark',x,y,z,d,length,1,'Log')
 for s in [-1,1]:
  for j,k in enumerate(['cut','pine','cut']):cyl(k,x,y+s*(length/2+.004*j),z,d*(.88-.24*j),.016,1,'End grain')
def studio(scale,target=(0,0,1.6),view=(5,-12,6),res=(720,720)):
 S.render.engine='CYCLES';S.cycles.samples=5;S.cycles.use_denoising=True
 S.render.resolution_x,S.render.resolution_y=res;S.render.resolution_percentage=100
 S.world=b.data.worlds.new('Day');S.world.use_nodes=True;S.world.node_tree.nodes['Background'].inputs[0].default_value=(.78,.73,.71,1)
 S.view_settings.view_transform='AgX';S.view_settings.look='AgX - Medium High Contrast'
 b.ops.mesh.primitive_plane_add(size=150,location=(0,0,-.003))
 b.context.object.data.materials.append(M['white'])
 for xyz,e in [((-8,-10,14),2.5),((8,4,10),1.3)]:
  b.ops.object.light_add(type='SUN',location=xyz);o=b.context.object;o.data.energy=e;o.data.angle=.38;o.rotation_euler=(-Vector(xyz)).to_track_quat('-Z','Y').to_euler()
 b.ops.object.camera_add(location=Vector(target)+Vector(view));o=S.camera=b.context.object;o.rotation_euler=(-Vector(view)).to_track_quat('-Z','Y').to_euler();o.data.type='ORTHO';o.data.ortho_scale=scale
 for a in b.context.screen.areas:
  if a.type=='VIEW_3D':a.spaces.active.overlay.show_overlays=False;a.spaces.active.shading.color_type='MATERIAL';a.spaces.active.region_3d.view_perspective='CAMERA'
def save(n,render=False):
 b.context.preferences.filepaths.save_version=0
 S.render.filepath='//'+n+'.png'
 b.ops.wm.save_as_mainfile(filepath=os.path.join(D,n+'.blend'),compress=True)
 if render:b.ops.render.render(write_still=True)

def group(n,x=0,y=0,z=0,size=1):
 o=b.data.objects.new(n,None);C.objects.link(o);o.parent=R;o.location=x,y,z;o.scale=(size,)*3;o.empty_display_size=.08
 return o
def leaf(k,x,y,z,w,h,a,side=0):
 o=ball(k,x,y,z,w,w*.62,h,'Leaf');o.rotation_euler=(side,a,0);return o
def apple(x,y,z):
 global R
 root=R;R=group('Apple',x,y,z)
 for s in [-1,1]:ball('apple',s*.037,0,.128,.22,.263,.258,'Fruit')
 beam('dark',(0,0,.22),(.025,0,.324),.029,'Stem')
 leaf('leaf',.075,0,.301,.07,.145,1.19)
 R=root
def trunk():
 cyl('bark',0,0,.74,.36,1.48,n='Trunk')
 for j in range(5):
  a=j*2*pi/5
  o=ball('bark',.163*cos(a),.163*sin(a),.132,.23,.155,.505,'Root')
  o.rotation_euler=(0,-.88,a)
def skirt(z,w,h,k,offset):
 v=[];faces=[];N=64
 rows=[(.02,.01),(.66,.015),(.96,.045),(1,.12),(.89,.23),(.59,.47),(.25,.83),(.11,.98),(.025,1)]
 for i,(r,t) in enumerate(rows):
  for j in range(N):
   a=2*pi*j/N;wave=cos(8*a+offset)
   rad=r*w*(1+.062*wave*r)
   v.append((rad*cos(a),rad*sin(a),z+h*(t-.043*wave*r*r)))
   if i:
    u=(i-1)*N+j;q=(i-1)*N+(j+1)%N;faces.append((u,q,q+N,u+N))
 faces.extend([tuple(reversed(range(N))),tuple(range(len(v)-N,len(v)))])
 d=b.data.meshes.new('Needles');d.from_pydata(v,[],faces);d.update();d.materials.append(M[k])
 o=b.data.objects.new('Boughs',d);C.objects.link(o);o.parent=R
 for p in d.polygons:p.use_smooth=True
 m=o.modifiers.new('Soft','SUBSURF');m.levels=m.render_levels=1
def pine(x=0,y=0,size=1):
 global R
 root=R;R=group('Pine',x,y,0,size)
 trunk()
 for j,(z,w,h,k) in enumerate([(.65,1.02,1.49,'moss'),(1.22,.89,1.43,'leaf'),(1.79,.709,1.27,'leaf'),(2.29,.535,1.13,'fern')]):skirt(z,w,h,k,j*pi)
 R=root
def orchard(ripe):
 trunk()
 for s in [-1,1]:beam('bark',(0,0,.68),(s*.61,0,1.58),.196,'Branch')
 ball('leaf',0,.08,1.83,1.87,1.82,1.68)
 for j in range(7):
  a=j*2*pi/7
  ball(['fern','leaf','fern','lime','fern','leaf','fern'][j],.607*sin(a),-.576*cos(a),1.695+.119*sin(3*a),1.05,1.01,1.09)
 ball('fern',-.36,-.194,2.27,1.22,1.22,1.18)
 ball('lime',.302,-.19,2.354,1.21,1.13,1.18)
 for j,(a,r,z) in enumerate([(0,1.081,1.54),(-.89,1.082,1.57),(.9,1.082,1.78),(1.8,1.082,1.45),(2.7,1.082,1.72),(-2.69,1.082,1.5),(-1.81,1.082,1.8),(.39,.8,2.39)]):
  x,y=r*sin(a),-r*cos(a)
  group('FruitSlot_%02d'%(j+1),x,y,z)
  if ripe:
   tip=(x-.085*sin(a),y+.085*cos(a),z+.27)
   for side in [-1,1]:
    p=(x+side*.111*cos(a),y+side*.111*sin(a),z+side*.034)
    beam('dark',p,tip,.026,'Cherry stem')
    ball('cherry' if side==1 else 'ruby',*p,.224,.22,.218,'Cherry')
   leaf('moss',tip[0]+.086*cos(a),tip[1]+.086*sin(a),tip[2],.108,.262,1.28).rotation_euler.z=a
def birch(small):
 h,d=(.76,.083) if small else (2.32,.254)
 cyl('white',0,0,h/2,d,h,n='Birch trunk')
 for j in range(4 if small else 11):
  a=j*2.37
  ball('black',.458*d*sin(a),-.458*d*cos(a),h*(.09+.056*j),d*(.86 if j%2 else .6),d*.21,d*.22,'Bark mark').rotation_euler.z=a
 if small:
  for j in range(5):
   leaf(['leaf','fern','lime'][j//2],(-1)**j*.112,0,.48+j*.099,.213,.397,(-1)**j*(1.1-.18*j))
  return
 for j in range(5):
  a=j*2*pi/5-.5
  x,y=.495*sin(a),-.495*cos(a)
  z=1.86+.15*sin(2*a)
  beam('white',(0,0,z-.86),(x,y,z),.104,'Bough')
  ball(['fern','leaf','fern','leaf','fern'][j],x,y,z,.865,.86,1.19)
 for j in range(3):
  a=j*2*pi/3+.62
  ball(['lime','fern','fern'][j],.32*sin(a),-.32*cos(a),2.46+.12*j,.99,.96,1.34)
 ball('lime',-.083,.012,3.035,.964,.94,1.16)
def stump():
 cyl('bark',0,0,.17,.61,.34,n='Stump')
 for j,k in enumerate(['cut','pine','cut','pine','cut']):cyl(k,0,0,.34+j*.003,.534-j*.095,.016)
def nature(n):
 global R
 if n=='pine':pine()
 elif n=='pine-sapling':
  cyl('bark',0,0,.22,.104,.44);skirt(.22,.361,.567,'leaf',0);skirt(.473,.258,.541,'fern',pi)
 elif n.startswith('birch'):birch(n.endswith('sapling'))
 elif n=='fruit-sapling':
  cyl('bark',0,0,.354,.082,.708)
  for j in range(3):
   for s in [-1,1]:leaf(['leaf','fern','lime'][j],s*(.17-j*.024),0,.424+.173*j,.197,.421-j*.04,s*(1.09-.24*j),s*.26)
 elif n.startswith('fruit'):orchard(n.endswith('ripe'))
 elif n=='stump':stump()
 elif n=='log-pile':
  root=R;R=group('Cut',-.663,.49);stump();R=root
  for j,(x,y,z) in enumerate([(-.11,-.19,.162),(.218,-.19,.162),(.054,-.19,.445)]):
   R=group('Log_0'+str(j+1),x,y,z);R.rotation_euler.z=-.85;log(0,0,0);R=root
 elif n=='timber':
  pine(-1.19,.47,1.04);pine(.395,1.13,1.17);pine(.971,-.743,.89)
  root=R;R=group('Remaining log',-.889,-1.21,.161);R.rotation_euler.z=-.96;log(0,0,0);R=root

def grain(x,y,z,s=1):
 for j in range(4):
  for sign in [-1,1]:
   leaf('grain' if j%2==0 else 'cut',x+sign*.042*s,y,z+j*.067*s,.084*s,.153*s,sign*.55)
 leaf('grain',x,y,z+.298*s,.089*s,.171*s,0)
def carrot(x,y,z,s=1):
 o=obj('carrot','rust',(x,y,z+.21*s),(.206*s,.206*s,.42*s),3,.028);o.rotation_euler.x=pi
 ball('rust',x,y,z+.398*s,.205*s,.204*s,.115*s,'Shoulder')
 for j in [-1,0,1]:leaf('leaf' if j else 'fern',x+.069*j*s,y,z+.526*s,.086*s,.25*s,j*.53)
def farm(n):
 if n.startswith('field'):
  box('soil',0,0,.073,2.365,2.365,.146,.06,n='Bed')
  if n!='field-empty':
   for j in range(4):
    box('bark' if n=='field-watered' else 'oak',-.855+.57*j,0,.151,.493,2.203,.166,.071,n='Furrow')
    if n=='field-watered':
     for y in [-.59,.31]:ball('soil',-.855+.57*j,y,.232,.154,.31,.021,'Damp')
  else:
   for j in range(16):ball('oak',random.uniform(-1,1),random.uniform(-1,1),.15,.095,.122,.041,'Clod')
  return
 stage=n.split('-')[1];w=n.startswith('wheat')
 if stage=='sprout':
  for j in [-1,1]:leaf('fern',j*.061,0,.116,.062 if w else .092,.236,j*.69)
  if w:leaf('leaf',0,0,.147,.05,.29,0)
 elif w:
  for i in [-1,0,1]:
   h=(.49 if stage=='growing' else .778)-abs(i)*.117
   x=i*.145;y=.065*i*i
   beam('leaf' if stage=='growing' else 'grain',(x*.52,y,0),(x,y,h),.036,'Stalk')
   for a in [-1,1]:leaf('fern' if stage=='growing' else 'lime',x+a*.053,y,.235,.067,.312,a*.54)
   if stage=='mature':grain(x,y,h,.82)
 else:
  if stage=='mature':ball('rust',0,0,.058,.258,.252,.206,'Carrot top')
  for j in range(-2,3):
   a=1 if stage=='mature' else .69
   leaf('fern' if j%2 else 'leaf',j*.085*a,0,.244*a,.124*a,.47*a,j*.427,j*.16)
def resource(n):
 if n=='log':log(0,0,.16)
 if n=='apple':apple(0,0,0)
 if n=='carrot':carrot(0,0,0)
 if n=='wheat':
  for i in [-1,0,1]:
   beam('pine',(.02*i,0,0),(.103*i,0,.365-.063*abs(i)),.029,'Straw')
   grain(i*.103,0,.365-.063*abs(i),.7)
  cyl('bark',0,0,.147,.137,.068)
 if n in ['iron-ore','stone']:
  box('gray' if n=='iron-ore' else 'rock',0,0,.155,.459,.389,.31,.125,n='Stone')
  if n=='iron-ore':
   for x,z in [(-.09,.275),(.071,.296),(.145,.217)]:box('iron',x,-.071,z,.164,.187,.161,.046,(.3,.16,.411),n='Ore')
 if n=='plank':box('cut',0,0,.069,.288,1.251,.138,.023,n='Plank')
 if n=='brick':box('clay',0,0,.087,.451,.238,.174,.023,n='Brick')
 if n=='flour':
  ball('sack',0,0,.208,.391,.39,.434,'Flour');cyl('bark',0,0,.406,.142,.055)
  ball('cream',0,0,.467,.221,.197,.122,'Tie')
  for s in [-1,1]:leaf('white',.035*s,-.196,.226,.064,.143,s*.52)

sets={
'nature':{'trees':'pine-sapling pine fruit-sapling fruit fruit-ripe birch-sapling birch stump log-pile','forests':'timber'},
'farming':{'fields':'field-empty field-tilled field-watered','crops/wheat':'wheat-sprout wheat-growing wheat-mature','crops/carrot':'carrot-sprout carrot-growing carrot-mature'},
'resources':{'raw':'log stone iron-ore','food':'apple wheat carrot','processed':'plank brick flour'}}
import zipfile
out=[]
for category,folders in sets.items():
 files=[]
 for sub,ns in folders.items():
  D=os.path.join(ROOT,category,sub);os.makedirs(D,exist_ok=True)
  for n in ns.split():
   init()
   C=b.data.collections.new(n);S.collection.children.link(C);R=None;R=group(n)
   {'nature':nature,'farming':farm,'resources':resource}[category](n)
   b.context.view_layer.update()
   vv=[o.matrix_world@v.co for o in C.objects if o.type=='MESH' for v in o.data.vertices]
   bottom=min(v.z for v in vv)
   for o in R.children:o.location.z-=bottom
   H=max(v.z for v in vv)-bottom;W=max(max(abs(v.x),abs(v.y)) for v in vv)*2
   if category!='resources':
    R['tiles']=[2,2] if n=='timber' else [1,1]
    assert W< (4.801 if n=='timber' else 2.401),(n,W)
   R['asset_id']=n
   studio(max(W*1.63,H*1.38),(0,0,H*.47))
   save(n)
   path=os.path.join(D,n+'.blend');files.append((n,path,H,W));out.append(path)
 init()
 D=os.path.join(ROOT,category)
 cols=4 if category=='nature' else 3
 rows=math.ceil(len(files)/cols)
 angle=.59
 span=3.36*cols
 studio(span,(0,0,.8),(0,-16*cos(angle),16*sin(angle)),(cols*365,rows*370))
 S.cycles.samples=7
 for index,(n,path,H,W) in enumerate(files):
  with b.data.libraries.load(path,link=False) as (src,dst):dst.collections=[n]
  c=dst.collections[0];assert c and c.objects.get(n)
  o=b.data.objects.new(n+' display',None);S.collection.objects.link(o);o.instance_type='COLLECTION';o.instance_collection=c
  scale=min(2.02/W,2.29/H)
  if category=='nature' and n!='timber':scale=min(scale,.73 if n!='stump' and n!='log-pile' else 1.38)
  if category=='farming' and not n.startswith('field'):scale=min(scale,2.45)
  if n in ['plank','log']:o.rotation_euler.z=.88
  elif n not in ['fruit','fruit-ripe']:o.rotation_euler.z=.285
  o.scale=(scale,)*3
  x=(index%cols-(cols-1)/2)*3.36
  screen=((rows-1)/2-index//cols)*3.36
  y=(screen+.84-H*.5*scale*cos(angle))/sin(angle)
  o.location=(x,y,0)
  d=b.data.curves.new('Label','FONT');d.body=n;d.align_x='CENTER';d.align_y='CENTER';d.size=.228;d.offset=.003;d.materials.append(M['dark'])
  lab=b.data.objects.new('Caption',d);S.collection.objects.link(lab);lab.rotation_euler=S.camera.rotation_euler;lab.visible_shadow=False
  lab.location=Vector((0,0,.8))+S.camera.rotation_euler.to_matrix()@Vector((x,screen-1.33,5))
 S.render.filepath=os.path.join(D,'catalog.png');b.ops.render.render(write_still=True)
 out.append(S.render.filepath)
with zipfile.ZipFile(os.path.join(ROOT,'nature-farming-resources.zip'),'w',zipfile.ZIP_DEFLATED) as z:
 for f in out:z.write(f,os.path.relpath(f,ROOT))
 z.write(__file__,'generate-assets.py')
print('Checked',len(out)-3,'models')

