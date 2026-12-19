import bpy,json,pathlib,sys
ROOT=pathlib.Path(__file__).resolve().parents[3];APP=ROOT/'to-dream-is-to-drift';OUT=APP/'review/weapon-models'
integrated={a['asset_id']:a for a in json.loads((ROOT/'review/nft-remaining-refinement/integration.json').read_text())['assets'] if not a.get('variant')}
items=json.loads((APP/'public/data/runtime/collection.json').read_text());profiles=json.loads((APP/'public/data/runtime/attachment-profiles.json').read_text())['profiles'];sources=[]
for item in items:
 if item['category']!='tools-weapons':continue
 slug=item['id'].split('/')[-1];folder=ROOT/'assets/tools-weapons'/slug
 master=folder/(slug+'-refined-v3.blend')
 if slug.startswith('nft-'):
  name=slug[4:];folder=ROOT/'assets/nft-expansion/accessories/weapon'/name;master=folder/(name+'.blend')
 if item['id'] in integrated:master=ROOT/integrated[item['id']]['report']['blend']
 if not master.exists():print('MISSING',slug,master,flush=True);continue
 bpy.ops.wm.open_mainfile(filepath=str(master));objects=[]
 for o in bpy.context.scene.objects:
  if o.type=='MESH':objects.append({'name':o.name,'location':list(o.location),'dimensions':list(o.dimensions),'materials':[m.name for m in o.data.materials]})
 sources.append({'id':item['id'],'master':str(master.relative_to(ROOT)),'model':item['models'][0],'profile':profiles[item['id']],'objects':objects})
 print('INSPECT',slug,len(objects),flush=True)
(OUT/'masters.json').write_text(json.dumps(sources,indent=2))
