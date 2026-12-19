"""Export only the assembled v03 wearable; leave the source Blender file intact."""
import bpy, hashlib, json, math, pathlib, struct
from mathutils import Vector
from mathutils.bvhtree import BVHTree

root = pathlib.Path(__file__).resolve().parents[1]
out = root / 'sources/shutters'
out.mkdir(parents=True, exist_ok=True)
source = pathlib.Path(bpy.data.filepath)
assert source.name == 'shutters-wearable-v03-replacement-eyes.blend'
collections = ['01_WEARABLE_ASSEMBLY', '10_REPLACEMENT_GLUE_EYES']
objects = [obj for name in collections for obj in bpy.data.collections[name].objects if obj.type == 'MESH']
assert len(objects) == 64
assert len([o for o in objects if o.name.startswith('Replacement_')]) == 2
assert not any(o.name.startswith(('14_Dense_', 'PRINT_')) for o in objects)

# One voxel-repaired cosmetic panel contains most of the manufacturing triangles.
# Reduce only that panel in this unsaved export session, checking both surfaces.
reductions = []
for obj in objects:
    obj.data.calc_loop_triangles()
    if len(obj.data.loop_triangles) < 100000:
        continue
    # Work in millimeters, as the native print exports do, for stable reduction.
    for vertex in obj.data.vertices:
        vertex.co *= 1000
    obj.data.update()
    before_vertices = [v.co.copy() for v in obj.data.vertices]
    before_faces = [tuple(t.vertices) for t in obj.data.loop_triangles]
    before_surface = BVHTree.FromPolygons(before_vertices, before_faces, all_triangles=True)
    bpy.ops.object.select_all(action='DESELECT')
    obj.hide_set(False)
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    modifier = obj.modifiers.new('Web surface reduction', 'DECIMATE')
    modifier.ratio = .03
    modifier.use_collapse_triangulate = True
    bpy.ops.object.modifier_apply(modifier=modifier.name)
    obj.data.calc_loop_triangles()
    after_vertices = [v.co.copy() for v in obj.data.vertices]
    after_faces = [tuple(t.vertices) for t in obj.data.loop_triangles]
    after_surface = BVHTree.FromPolygons(after_vertices, after_faces, all_triangles=True)
    maximum = 0
    for vertices, surface in [(before_vertices, after_surface), (after_vertices, before_surface)]:
        for vertex in vertices[::max(1, len(vertices)//30000)]:
            hit = surface.find_nearest(vertex)
            assert hit and hit[0] is not None
            maximum = max(maximum, hit[3])
    assert maximum < .05, f'Web surface deviation {maximum} mm exceeds the export tolerance'
    reductions.append({'object': obj.name, 'trianglesBefore': len(before_faces),
                       'trianglesAfter': len(after_faces), 'sampledBidirectionalMaxDistanceMm': maximum,
                       'toleranceMm': .05})
    for vertex in obj.data.vertices:
        vertex.co *= .001
    obj.data.update()

# Never include fit jigs, print layouts, source references, or obsolete eye inserts.
bpy.ops.object.select_all(action='DESELECT')
for obj in bpy.context.scene.objects:
    obj.hide_render = obj not in objects
for collection in bpy.data.collections:
    if collection.name in collections:
        collection.hide_viewport = False
        collection.hide_render = False
for obj in objects:
    obj.hide_set(False)
    obj.select_set(True)
bpy.context.view_layer.objects.active = objects[0]
filename = 'shutters-printable-v03-lod0.glb'
bpy.ops.export_scene.gltf(filepath=str(out / filename), export_format='GLB', use_selection=True,
    export_yup=True, export_apply=True, export_materials='EXPORT', export_animations=False,
    export_cameras=False, export_lights=False, export_extras=False, export_texcoords=False,
    export_normals=True)
buffer = (out / filename).read_bytes()
gltf = json.loads(buffer[20:20 + struct.unpack_from('<I', buffer, 12)[0]])
triangles = sum(gltf['accessors'][p['indices']]['count'] // 3
                for mesh in gltf['meshes'] for p in mesh['primitives'])
positions = [obj.matrix_world @ Vector(v) for obj in objects for v in obj.bound_box]
points = [(v.x, v.z, -v.y) for v in positions]
bounds = {'min': [min(p[i] for p in points) for i in range(3)],
          'max': [max(p[i] for p in points) for i in range(3)]}
report = {'source': 'printing/shutters/' + source.name,
          'sourceSha256': hashlib.sha256(source.read_bytes()).hexdigest(),
          'model': filename, 'sha256': hashlib.sha256(buffer).hexdigest(), 'bytes': len(buffer),
          'triangles': triangles, 'materials': len(gltf.get('materials', [])),
          'collections': collections, 'objects': [o.name for o in objects], 'bounds': bounds,
          'geometry': 'Assembled printable v03 design; dense cosmetic panel reduced within 0.05 mm sampled surface tolerance. Printable files unchanged.',
          'webSurfaceReduction': reductions,
          'attachment': {'center': [0, 0, 0], 'position': [0, 1.69, .06],
                         'rotation': [0, 0, 0], 'scale': [1, 1, 1],
                         'anchor': [0, 0, 0], 'anchorTarget': [0, 1.69, .06],
                         'bounds': bounds, 'slot': 'helmet', 'compoundHeadwear': False},
          'views': []}

# Re-render the observation library from the same assembled geometry.
scene = bpy.context.scene
scene.render.engine = 'BLENDER_WORKBENCH'
scene.render.resolution_x = 800
scene.render.resolution_y = 1000
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = 'PNG'
scene.render.film_transparent = False
scene.display.shading.light = 'STUDIO'
scene.display.shading.color_type = 'MATERIAL'
scene.display.shading.background_type = 'WORLD'
scene.world.color = (.72, .70, .65)
scene.display.shading.show_shadows = True
scene.display.shading.show_cavity = True
center = Vector((0, -.03, -.044))
camera_data = bpy.data.cameras.new('Website_observation_camera')
camera = bpy.data.objects.new('Website_observation_camera', camera_data)
scene.collection.objects.link(camera)
camera_data.type = 'ORTHO'
camera_data.ortho_scale = .34
scene.camera = camera
for label, azimuth in [('front', 0), ('side', 90), ('back', 180), ('three-quarter', 30)]:
    angle = math.radians(azimuth)
    camera.location = center + Vector((math.sin(angle), -math.cos(angle), .03 if azimuth == 30 else 0))
    camera.rotation_euler = (center-camera.location).to_track_quat('-Z', 'Y').to_euler()
    scene.render.filepath = str(out / (label + '.png'))
    bpy.ops.render.render(write_still=True)
    report['views'].append({'label': label.replace('-', ' '), 'image': label + '.webp', 'kind': 'model-render'})
(out / 'export.json').write_text(json.dumps(report, indent=2))
(root / 'review/shutters/model-export.json').write_text(json.dumps(report, indent=2))
print(f'Exported assembled Shutters: {triangles} triangles, {len(buffer)} bytes.')
