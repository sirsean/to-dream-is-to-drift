"""Inspect the approved wearable source without saving changes to it."""
import bpy, json, pathlib
from mathutils import Vector

root = pathlib.Path(__file__).resolve().parents[1]
report = {"source": bpy.data.filepath, "collections": []}
for collection in bpy.data.collections:
    objects = []
    for obj in collection.objects:
        if obj.type != 'MESH':
            continue
        vertices = [obj.matrix_world @ Vector(corner) for corner in obj.bound_box]
        obj.data.calc_loop_triangles()
        objects.append({"name": obj.name, "triangles": len(obj.data.loop_triangles),
                        "hide_render": obj.hide_render, "visible": obj.visible_get(),
                        "prototype": obj.get('prototype_only'),
                        "bounds": [[min(v[i] for v in vertices) for i in range(3)],
                                   [max(v[i] for v in vertices) for i in range(3)]],
                        "materials": [m.name for m in obj.data.materials if m]})
    report['collections'].append({"name": collection.name, "hide_render": collection.hide_render,
                                  "hide_viewport": collection.hide_viewport, "objects": objects})
(root / 'review/shutters/source-inspection.json').write_text(json.dumps(report, indent=2))
print('Printable source inspection saved.')
