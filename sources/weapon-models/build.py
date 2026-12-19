"""Source-led weapon refinement. Run with Blender; prior assets stay read-only."""
import bpy,bmesh,json,pathlib,math,sys,hashlib,random
from mathutils import Vector
ROOT=pathlib.Path(__file__).resolve().parents[3];APP=ROOT/'to-dream-is-to-drift';OUT=APP/'sources/weapon-models';REVIEW=APP/'review/weapon-models'
sys.path.insert(0,str(ROOT/'modeling'))
from common import box,cyl,rod,tube,ring,plate,mesh,sphere,grip,M
masters=json.loads((REVIEW/'masters.json').read_text());baseline={i['id']:i for i in json.loads((REVIEW/'baseline.json').read_text())['items']};bounds={i['id']:i for i in json.loads((APP/'review/weapon-fit/model-bounds.json').read_text())};presets=json.loads((APP/'review/weapon-fit/fit-presets.json').read_text())

def material(name,color,metal=.35):
 m=bpy.data.materials.new(name);m.use_nodes=True;m.diffuse_color=(*color,1);p=m.node_tree.nodes['Principled BSDF'];p.inputs['Base Color'].default_value=(*color,1);p.inputs['Metallic'].default_value=metal;p.inputs['Roughness'].default_value=.73;M[name]=m
 return m

def reset_materials():
 M.clear();M.update({m.name:m for m in bpy.data.materials})
 for n,c,metal in [('steel',(.20,.215,.18),.65),('rim',(.40,.415,.35),.5),('recess',(.025,.03,.024),.15),('enamel',(.19,.20,.165),.25),('rust',(.20,.085,.025),.05),('ivory',(.67,.64,.49),.05),('copper',(.47,.16,.035),.5),('canvas',(.09,.10,.07),0)]:material('TD '+n,c,metal)

def remove(parts):
 for o in list(bpy.context.scene.objects):
  if o.type=='MESH' and any(part.lower() in o.name.lower() for part in parts):bpy.data.objects.remove(o,do_unlink=True)

def clear():
 for o in list(bpy.context.scene.objects):
  if o.type=='MESH':bpy.data.objects.remove(o,do_unlink=True)

def curve(points,n=6):
 p=[Vector(points[0])]+[Vector(q)for q in points]+[Vector(points[-1])];out=[]
 for i in range(1,len(p)-2):
  a,b,c,d=p[i-1:i+3]
  for j in range(n):
   t=j/n;out.append(tuple(.5*((2*b)+(-a+c)*t+(2*a-5*b+4*c-d)*t*t+(-a+3*b-3*c+d)*t*t*t)))
 return out+[tuple(points[-1])]

def bevel(o,width=.0015,segments=2):
 bpy.context.view_layer.objects.active=o
 mod=o.modifiers.new('Manufactured edge radius','BEVEL');mod.width=width;mod.segments=segments;mod.limit_method='ANGLE';mod.angle_limit=.55
 bpy.ops.object.modifier_apply(modifier=mod.name)
 return o

def slab(name,outline,depth=.03,y=0,mat='TD steel'):
 return bevel(plate(name,outline,depth,y,mat),min(.0015,depth*.15),3)

def cut(obj,cutter):
 bpy.context.view_layer.objects.active=obj;m=obj.modifiers.new('Open source aperture','BOOLEAN');m.operation='DIFFERENCE';m.solver='EXACT';m.object=cutter;bpy.ops.object.modifier_apply(modifier=m.name);bpy.data.objects.remove(cutter,do_unlink=True)

def screw(x,y,z,r=.003):
 cyl('TD seated screw',(x,y,z),r,.0025,'TD recess','Y',16)
 rod('TD screw slot',(x-r*.55,y-.0016,z),(x+r*.55,y-.0016,z),r*.14,'TD rim',verts=6)

def shelf(name,x,z,w,depth=.07):
 o=box(name,(x,0,z),(w,depth,.011),'TD rim',.004);bevel(o,.001,2)
 for xx in [x-w*.32,x+w*.32]:
  cyl('TD shelf counterbore',(xx,-depth*.505,z),.0035,.002,'TD recess','Y',16)
 return o

def penetrator():
 clear()
 # Grip is the established source anchor (.075, 0, -.052).
 cyl('TD Penetrator metal hand grip',(.075,0,-.052),.0205,.132,'TD steel','X',32)
 for x in [.006,.144]:cyl('TD grip end flange',(x,0,-.052),.025,.010,'TD rim','X',32)
 ring('TD grip end lanyard swivel',(.151,0,-.077),.009,r=.0018,m='TD steel',axis='Y',segments=20)
 tube('TD lower open safety bail',curve([(-.018,.008,.010),(-.026,.008,-.100),(.020,.008,-.123),(.142,.008,-.113),(.153,.008,-.070)]),.0035,'TD steel',sides=8)
 cyl('TD large left instrument cylinder',(-.015,0,.063),.026,.153,'TD steel',verts=40)
 cyl('TD secondary parallel instrument piston',(.065,0,.063),.017,.145,'TD rim',verts=32)
 for z in [.010,.139]:
  shelf('TD twin-cylinder rounded end shelf',.022,z,.154)
  for x,r in [(-.015,.028),(.065,.019)]:cyl('TD shelf seated cylinder collar',(x,0,z),r,.009,'TD rim',verts=32)
 cyl('TD main upper black collar',(-.015,0,.159),.031,.016,'TD recess',verts=40)
 cyl('TD blade ferrule',(-.015,0,.181),.013,.025,'TD steel',verts=24)
 bar=box('TD source flat blunt needle bar',(-.015,0,.306),(.012,.008,.224),'TD rim',.0005)
 rod('TD blade face groove',(-.017,-.0042,.203),(-.017,-.0042,.407),.00045,'TD steel',verts=6)
 cyl('TD offset lever lower spindle',(.065,0,.159),.011,.028,'TD steel',verts=24)
 slab('TD broad rounded offset control paddle',[(.054,.167),(.076,.167),(.080,.219),(.076,.234),(.066,.240),(.055,.235),(.052,.222)],.013,0,'TD rim')
 screw(.065,-.008,.207,.002)
 for y in [-.0263,.0263]:
  rod('TD main cylinder longitudinal service groove',(-.019,y,.025),(-.019,y,.118),.0007,'TD recess',verts=6)
 cyl('TD cable side socket',(.091,0,.073),.010,.048,'TD steel','X',24)
 cyl('TD knurled cable gland',(.117,0,.073),.018,.014,'TD rim','X',32)
 for i in range(16):
  a=i*math.tau/16;rod('TD gland knurl',(.110,.018*math.cos(a),.073+.018*math.sin(a)),(.124,.018*math.cos(a),.073+.018*math.sin(a)),.0011,'TD recess',verts=6)
 tube('TD smooth returning trigger cable',curve([(.126,0,.073),(.171,0,.040),(.185,0,-.032),(.177,0,-.091),(.147,0,-.108)]),.0023,'TD recess',sides=10)
 cyl('TD cable lower terminal',(.148,0,-.105),.005,.014,'TD steel',verts=16)
 return 'Rebuilt the flat needle bar, two parallel instrument cylinders, rounded perforated shelves, broad offset paddle, knurled side cable gland, continuous curved lead and metal cylindrical hand grip from NFT 878.'

def holemaker():
 remove(['Heavy vertical motor block','Long central auger','Continuous raised auger','Separate broad pointed auger','Shroud short transverse','Rust colored shroud'])
 cyl('TD broad cast auger motor',(0,0,.032),.081,.135,'TD steel',verts=40)
 cyl('TD motor upper bearing plate',(0,0,.105),.087,.015,'TD rim',verts=40)
 cyl('TD continuous auger shaft',(0,0,.299),.020,.386,'TD steel',verts=32)
 # A helical blade has a flat cutting face, rather than the old round wire.
 vertices=[];faces=[];N=240
 for i in range(N+1):
  t=i/N;a=t*math.tau*6.4;z=.119+t*.352
  for radius,dz in [(.019,-.0015),(.034,-.0015),(.034,.0015),(.019,.0015)]:vertices.append((radius*math.cos(a),radius*math.sin(a),z+dz))
 for i in range(N):
  a=i*4;b=a+4
  for j in range(4):faces.append((a+j,a+(j+1)%4,b+(j+1)%4,b+j))
 faces.extend([(3,2,1,0),(N*4,N*4+1,N*4+2,N*4+3)]);mesh('TD flat continuous helical cutting flight',vertices,faces,'TD rim')
 slab('TD auger angular crown',[(-.021,.455),(-.023,.480),(0,.493),(.023,.480),(.021,.455)],.030,0,'TD rim')
 for s in [-1,1]:
  outline=[(s*x,z)for x,z in [(.031,.111),(.088,.112),(.118,.181),(.103,.363),(.086,.333),(.073,.389),(.043,.287)]]
  ob=slab('TD tall double-point cast protective shroud',outline,.026,.006)
  slab('TD shroud recessed face',[(s*x,z)for x,z in [(.044,.132),(.078,.133),(.103,.186),(.092,.331),(.080,.307),(.071,.346),(.054,.273)]],.002,-.009,'TD rim')
  slab('TD source rusted shroud tip',[(s*x,z)for x,z in [(.073,.389),(.086,.333),(.103,.363),(.098,.320),(.086,.308),(.075,.335),(.067,.318)]],.002,-.0105,'TD rust')
  rod('TD shroud internal raised stiffener',(s*.055,-.013,.14),(s*.052,-.013,.268),.0025,'TD steel',verts=8)
  # Source side module and two curved external hydraulic feeds.
  box('TD wrist side hydraulic module',(s*.109,-.009,-.025),(.045,.07,.083),'TD steel',.004)
  for z in [-.045,-.01]:screw(s*.109,-.046,z,.0028)
  tube('TD formed hydraulic elbow',curve([(s*.114,-.025,-.045),(s*.124,-.033,-.064),(s*.104,-.046,-.082),(s*.084,-.046,-.091)]),.008,'TD rim',sides=12)
 for x in [-.043,0,.043]:
  slab('TD raised source diamond on wrist bridge',[(x-.014,-.101),(x,-.091),(x+.014,-.101),(x,-.113)],.003,-.043,'TD rim')
 return 'Rebuilt the Holemaker with a flat helical auger, pointed crown, wide double-point shrouds and inset faces, cylindrical motor, raised wrist-bridge diamonds and attached hydraulic elbows, following NFT 1166.'

def surgeon():
 clear()
 slab('TD broad asymmetric cleaver receiver',[(-.395,-.12),(-.395,.10),(-.355,.128),(.155,.145),(.205,.107),(.205,-.075),(.13,-.125)],.084,0,'TD enamel')
 slab('TD deep steel service inset',[(-.339,-.086),(-.339,.075),(.11,.105),(.151,.073),(.151,-.079)],.005,-.044,'TD steel')
 for x,z in [(-.32,.057),(-.32,-.066),(.128,.063),(.128,-.063)]:screw(x,-.049,z)
 # Open rear stock keeps the established grip at (.26,0,-.08).
 tube('TD open squared rear hand frame',[(.13,0,.11),(.422,0,.11),(.433,0,-.144),(.18,0,-.17),(.13,0,-.12)],.012,'TD steel',True,8)
 cyl('TD metal rear hand hold',(.26,0,-.08),.022,.14,'TD steel','X',32)
 for x in [.195,.325]:cyl('TD orange grip end collar',(x,0,-.08),.027,.022,'TD rust','X',24)
 cyl('TD receiver round rotary control',(.061,-.053,.048),.018,.009,'TD steel','Y',24)
 rod('TD offset rotary lever',(.061,-.060,.048),(.094,-.060,.072),.003,'TD rim',verts=8)
 rod('TD raised upper barrel channel',(-.33,.0,.119),(.13,0,.132),.013,'TD steel',verts=12)
 # Small irregular ivory teeth, seated in individual dark metal staples.
 for i in range(8):
  x=-.371+i*.052;z=-.126
  tooth=slab('TD separate irregular ivory edge tooth',[(x-.008,z+.012),(x+.008,z+.012),(x+.010,z-.005),(x+.002,z-.021),(x-.006,z-.026),(x-.009,z-.012)],.016,0,'TD ivory')
  tube('TD individual dark tooth staple',[(x-.012,-.011,z+.006),(x-.012,-.014,z-.002),(x+.012,-.014,z-.002),(x+.012,-.011,z+.006)],.002,'TD recess',sides=6)
 for z in [-.08,-.03,.02,.07]:
  slab('TD small forward ivory tooth',[(-.392,z-.006),(-.416,z-.010),(-.428,z+.002),(-.419,z+.009),(-.392,z+.006)],.016,0,'TD ivory')
 return 'Rebuilt the Surgeon as a broad asymmetric cleaver housing with recessed service face, open rear hand frame, orange grip collars, round control, raised channel and individually retained irregular ivory teeth visible in NFT 1084.'

def grabber(slug):
 remove(['Articulated open claw','Claw exposed inner','Claw inner gripping','Broad left jaw','Right jaw upper','Upper jaw pad','Source asymmetric jaw','Source jaw','Source broad jaw','Source large jaw','Source upper jaw','Source lower jaw','Source squared opposing jaw','Source broad upper claw'])
 before=set(bpy.context.scene.objects)
 gold=slug!='nft-crystal-catcher';mat='TD ivory'
 if not gold:material('TD red actuator',(.48,.035,.018),.3)
 if gold:material('TD jaw enamel',(.44,.34,.12)if slug=='nft-freight-flinger'else(.62,.46,.07),.55);mat='TD jaw enamel'
 # Four broad articulated bars and flat contact pads, not curved talons.
 for s in [-1,1]:
  for back in [-1,1]:
   y=back*.030;x=s*.054
   slab('TD broad hydraulic gripper linkage',[(x-s*.014,.036),(x+s*.015,.036),(x+s*.026,.17),(x+s*.014,.205),(x-s*.008,.198)],.014,y,mat)
   cyl('TD gripper lower pivot',(x,y-back*.009,.060),.012,.006,'TD steel','Y',24)
   cyl('TD gripper upper pivot',(x+s*.014,y-back*.009,.190),.011,.006,'TD rim','Y',24)
   cyl('TD exposed gripper actuator',(x-s*.010,y,.117),.006,.102,'TD rim',verts=16)
  cap=slab('TD flat rounded upper gripping paddle',[(x-s*.033,.181),(x+s*.042,.192),(x+s*.048,.205),(x+s*.039,.219),(x-s*.033,.212)],.057,-.003,mat)
  if not gold:rod('TD exposed red jaw actuator',(x-s*.018,-.041,.077),(x-s*.009,-.041,.172),.003,'TD red actuator',verts=12)
  for k in range(5):box('TD dark contact pad groove',(x-s*.006+k*s*.008,-.032,.208),(.003,.004,.016),'TD recess',0)
 bpy.context.view_layer.update()
 for ob in set(bpy.context.scene.objects)-before:
  if ob.type!='MESH':continue
  inverse=ob.matrix_world.inverted()
  for vertex in ob.data.vertices:
   v=ob.matrix_world@vertex.co
   if v.z>.035:v.z=.035+(v.z-.035)*(1.12 if v.x>0 else .88)
   vertex.co=inverse@v
 for x in [-.060,-.020,.020,.060]:slab('TD raised diamond on gripper palm',[(x-.009,.026),(x,.034),(x+.009,.026),(x,.018)],.003,-.060,'TD rim')
 return 'Replaced curved claw silhouettes with the source broad pivoted linkage plates, separated flat gripping paddles, exposed piston rods, contact-pad grooves and raised palm diamonds; retained the open hand cage and grip.'

def details(slug):
 notes=[]
 if slug=='nft-the-penetrator':return penetrator()
 if slug=='nft-the-holemaker':return holemaker()
 if slug=='nft-the-surgeon':return surgeon()
 if slug in ['nft-crystal-catcher','nft-gold-plated-grappler','nft-freight-flinger']:notes.append(grabber(slug))
 if slug in ['nft-tone-sceptre','nft-ultrarange-sniper']:
  for s in [-1,1]:
   for x in [-.40,.40]:
    for z in [.015,.12]:screw(x,s*.053,z,.003)
   for x in [-.29,-.24,-.19,-.14,-.09]:
    cyl('TD inset instrument dial',(x,s*.059,-.072),.005,.004,'TD recess','Y',16)
    rod('TD dial index',(x,s*.062,-.072),(x+.002,s*.062,-.069),.0007,'TD rim',verts=6)
  notes.append('Added seated end-cap fasteners, inset oscillator controls and dial indices to the existing separated receiver and keyboard structure.')
 if slug=='nft-the-purifier':
  for s in [-1,1]:
   for z in [-.04,.06,.15,.25,.33]:screw(s*.048,-.048,z,.003)
  for z in [-.003,.12,.28]:ring('TD cartridge end sealing rim',(0,0,z),.034,r=.0016,m='TD steel',segments=32)
  tube('TD guard lower lanyard',[(.225,0,-.147),(.241,0,-.167),(.230,0,-.177),(.218,0,-.162)],.0015,'TD steel',sides=6)
  notes.append('Defined the three cartridge seals, drilled retaining hardware and terminal lanyard on the open cage and broad rear guard.')
 if slug=='nft-stampy':
  remove(['Open finger loop'])
  for x in [-.045,-.015,.015,.045]:ring('TD four separate finger apertures',(x,0,.049),.013,.017,.003,'TD recess','Y',24)
  for x in [-.067,.067]:
   for z in [-.025,.012]:screw(x,-.038,z,.002)
  notes.append('Replaced the three generic loops with four compact finger apertures and added the source end-plate fasteners while retaining the raised geometric stamp marks.')
 if slug in ['nft-coil-gun','nft-grand-entrance']:
  for z in ([.03,.18,.31]if slug=='nft-coil-gun'else[-.02,.10,.22]):
   ring('TD cylindrical casing machined seam',(0,0,z),.040 if slug=='nft-coil-gun'else.061,r=.0012,m='TD steel',segments=40)
  for x in [-.021,.021]:
   for z in [-.09,.01]:screw(x,-.041,z,.0023)
  notes.append('Added machined cylindrical seams, seated service-plate screws and sharper cast rim transitions to the long barrel housing.')
 if slug=='nft-hair-trigger':
  for x in [-.063,-.025,.013]:box('TD controller small raised readout key',(x,-.046,.025),(.020,.005,.005),'TD recess',.0008)
  for x in [-.075,.075]:
   for z in [.025,.09]:screw(x,-.041,z,.002)
  notes.append('Added the original small readout keys and case fasteners around the stepped controller and amber displays.')
 if slug in ['nft-bottle-juice','nft-mystery-bottle']:
  for z in [-.072,.055]:
   cyl('TD flask inset round status disc',(.015,-.035,z),.008,.0018,'TD rim','Y',24)
   cyl('TD status disc central recess',(.015,-.0365,z),.004,.0015,'TD recess','Y',20)
  notes.append('Added the source raised circular reservoir badges and recessed status centers while preserving the lobed bottle and cap.')
 if slug=='nft-the-amputator':
  for z in [.15,.19,.23,.27,.31]:
   for x in [.012,.029]:screw(x,-.069,z,.0018)
  notes.append('Refined the long service-spine perforations into seated slotted hardware around the irregular blade and clamped motor.')
 if slug=='nft-scout':
  for x in [-.077,-.024,.029]:ring('TD Scout port machined inner bevel',(x,-.052,.027),.014,r=.001,m='TD steel',axis='Y',segments=24)
  notes.append('Added machined inner port rims to the source three-well receiver while retaining the compact barrel, endcap and wraparound guards.')
 return ' '.join(notes)

def surface_refinement(slug):
 count=0
 # Existing broad face plates get a narrow physical bevel; it catches light at
 # the silhouette without painting fake cavities or changing the attachment.
 for o in list(bpy.context.scene.objects):
  if o.type!='MESH':continue
  name=o.name.lower();dims=o.dimensions
  if any(k in name for k in ['plate','casing','receiver','housing','shelf','panel','guard','blade','bridge','frame','cap','chassis','stock']) and min(dims)>.003 and max(dims)>.025 and len(o.data.polygons)<1600:
   bevel(o,min(.0012,min(dims)*.06),2);count+=1
  # Slotted screw heads and dark recesses are already modeled independently;
  # contrasting source metal values keep them visible in the bright viewer.
 for m in list(bpy.data.materials):
  if not m.use_nodes or m.name.startswith('TD '):continue
  p=m.node_tree.nodes.get('Principled BSDF')
  if not p or p.inputs['Base Color'].is_linked:continue
  name=m.name.lower();color=list(p.inputs['Base Color'].default_value)
  if any(k in name for k in ['paint','edge','steel','gray','grey','dark','rubber','cloth','bone','ivory','pale']):
   factor=.66 if any(k in name for k in ['edge','bone','ivory','pale'])else .47
   if any(k in name for k in ['dark','rubber','cloth']):factor=.55
   color[:3]=[v*factor for v in color[:3]];p.inputs['Base Color'].default_value=color;m.diffuse_color=color
   p.inputs['Roughness'].default_value=.75
   if any(k in name for k in ['edge','steel']):p.inputs['Metallic'].default_value=.6
 return count

def export(a,notes):
 slug=a['id'].split('/')[-1];directory=OUT/slug;directory.mkdir(exist_ok=True)
 obs=[o for o in bpy.context.scene.objects if o.type=='MESH']
 bpy.ops.object.select_all(action='DESELECT')
 for o in obs:o.select_set(True)
 bpy.context.view_layer.objects.active=obs[0];bpy.ops.object.join();o=bpy.context.object;o.name=slug+' source-refined LOD0'
 bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
 # Keep exactly the established longitudinal extents and grip coordinate.
 # Only non-longitudinal shape and thickness are newly modeled.
 axis=presets[slug]['axis'][-1];i={'x':0,'y':2,'z':1}[axis];old=bounds[a['id']]['bounds'];lo=old['min']['xyz'.index(axis)];hi=old['max']['xyz'.index(axis)];profile=a['profile'];anchor=profile.get('grip_anchor_gltf',profile.get('anchor',[0,0,0]));pivot=anchor['xyz'.index(axis)]
 coords=[v.co[i]for v in o.data.vertices];mn,mx=min(coords),max(coords)
 assert mn<pivot<mx,(slug,pivot,mn,mx)
 for v in o.data.vertices:
  q=v.co[i];v.co[i]=pivot+(q-pivot)*((hi-pivot)/(mx-pivot)if q>=pivot else(pivot-lo)/(pivot-mn))
 bm=bmesh.new();bm.from_mesh(o.data);bmesh.ops.remove_doubles(bm,verts=list(bm.verts),dist=1e-7);bmesh.ops.dissolve_degenerate(bm,edges=list(bm.edges),dist=1e-9);bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces));bm.to_mesh(o.data);bm.free();o.data.update()
 o.data.calc_loop_triangles();triangles=len(o.data.loop_triangles)
 target=directory/'lod0.glb';bpy.ops.export_scene.gltf(filepath=str(target),export_format='GLB',use_selection=True,export_apply=True,export_extras=False,export_yup=True)
 master=directory/'model.blend';bpy.ops.wm.save_as_mainfile(filepath=str(master),compress=True)
 return {'id':a['id'],'model':str(target.relative_to(OUT)).replace('\\','/'),'master':str(master.relative_to(OUT)).replace('\\','/'),'sourceMaster':a['master'],'sourceMasterSha256':hashlib.sha256((ROOT/a['master']).read_bytes()).hexdigest(),'sourceModel':baseline[a['id']]['models'][0],'sha256':hashlib.sha256(target.read_bytes()).hexdigest(),'bytes':target.stat().st_size,'triangles':triangles,'materials':len(o.data.materials),'notes':notes,'fitAxis':axis,'longitudinalBounds':[lo,hi],'gripAnchor':anchor,'views':[]}

only=sys.argv[sys.argv.index('--')+1:]if '--'in sys.argv else[];results=[]
manifest=OUT/'exports.json'
previous={r['id']:r for r in json.loads(manifest.read_text())['items']}if manifest.exists()else{}
if only and manifest.exists():results=[r for r in json.loads(manifest.read_text())['items']if r['id'].split('/')[-1]not in only]
for a in masters:
 slug=a['id'].split('/')[-1]
 if presets[slug]['style']=='authored':continue
 if only and slug not in only:continue
 bpy.ops.wm.open_mainfile(filepath=str(ROOT/a['master']))
 for ob in list(bpy.context.scene.objects):
  if ob.type!='MESH':bpy.data.objects.remove(ob,do_unlink=True)
 for ob in bpy.context.scene.objects:w=ob.matrix_world.copy();ob.parent=None;ob.matrix_world=w
 reset_materials();notes=details(slug);count=surface_refinement(slug)
 if not notes:notes='Retained the source-specific silhouette and existing mechanical structures; refined '+str(count)+' cast/plate edge transitions and source metal contrast so recessed seams, open frames, fittings and wrapping read in the viewer.'
 else:notes+=' Refined '+str(count)+' cast/plate edge transitions and material separation.'
 record=export(a,notes)
 for key in ['views','thumb']:
  if key in previous.get(a['id'],{}):record[key]=previous[a['id']][key]
 results.append(record);manifest.write_text(json.dumps({'schemaVersion':1,'revision':'source-geometry-2026-10','items':results},indent=2));print('WEAPON_REFINED',slug,record['triangles'],flush=True)
print('COMPLETE',len(results),flush=True)
