# blender -b --python decimate.py -- <in.json> : thins the finely sculpted meshes, keeping detail where the surface bends
import bpy, sys, json, struct, os
job = json.load(open(sys.argv[sys.argv.index('--') + 1]))
for it in job:
    raw = open(it['src'], 'rb').read()
    nv, nt = struct.unpack_from('<II', raw, 0)
    pos = struct.unpack_from('<%df' % (nv * 3), raw, 8)
    idx = struct.unpack_from('<%dI' % (nt * 3), raw, 8 + nv * 12)
    me = bpy.data.meshes.new('m')
    me.from_pydata([pos[i:i + 3] for i in range(0, nv * 3, 3)], [], [idx[i:i + 3] for i in range(0, nt * 3, 3)])
    for tri, out in it['out']:
        ob = bpy.data.objects.new('o', me.copy())
        bpy.context.collection.objects.link(ob)
        m = ob.modifiers.new('d', 'DECIMATE')
        m.ratio = min(1.0, tri / max(1, nt))
        dg = bpy.context.evaluated_depsgraph_get()
        ev = ob.evaluated_get(dg).to_mesh()
        ev.calc_loop_triangles()
        with open(out, 'wb') as f:
            f.write(struct.pack('<II', len(ev.vertices), len(ev.loop_triangles)))
            for v in ev.vertices: f.write(struct.pack('<3f', *v.co))
            for t in ev.loop_triangles: f.write(struct.pack('<3I', *t.vertices))
        bpy.data.objects.remove(ob)
    print('done', it['src'])
