"""Adds teeth, fins and tendrils to the sculpt, exports monster.glb and renders a preview.
blender -b -P tools/finish.py -- art/raw public/models/monster.glb art/preview"""
import bpy, sys, math, random, numpy as np
from mathutils import Vector, Matrix
raw, glb, prev = sys.argv[sys.argv.index('--')+1:]
bpy.ops.wm.read_factory_settings(use_empty=True)
B = lambda v: (v[0], -v[2], v[1])          # game axes (y up) to Blender axes (z up)
random.seed(4)

def mat(name, rough, **k):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
    a = m.node_tree.nodes.new('ShaderNodeVertexColor'); a.layer_name = 'Color'
    m.node_tree.links.new(a.outputs[0], b.inputs['Base Color']); b.inputs['Roughness'].default_value = rough
    for n, v in k.items(): b.inputs[n.replace('_', ' ')].default_value = v
    return m
SKIN = mat('skin', .38, Coat_Weight=.35, Coat_Roughness=.15); TOOTH = mat('tooth', .16, Coat_Weight=.6); FIN = mat('fin', .45)

def obj(name, v, f, c, m, smooth=True):
    me = bpy.data.meshes.new(name); me.from_pydata([B(p) for p in v], [], [tuple(map(int, t)) for t in f]); me.update()
    a = me.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT'); cc = np.ones((len(v), 4), 'f4'); cc[:, :3] = np.asarray(c)[:, :3]
    if np.asarray(c).shape[1] > 3: cc[:, 3] = np.asarray(c)[:, 3]
    a.data.foreach_set('color', cc.ravel()); me.materials.append(m)
    if smooth: me.polygons.foreach_set('use_smooth', [True]*len(me.polygons))
    o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o); return o
def tube(pts, rad, seg, c0, c1):
    v, f, c = [], [], []; P = [Vector(p) for p in pts]; up = Vector((.3, .9, .2))
    for i, p in enumerate(P):
        t = (P[min(i+1, len(P)-1)]-P[max(i-1, 0)]).normalized(); a = t.cross(up).normalized(); b = t.cross(a)
        k = i/(len(P)-1)
        for j in range(seg):
            q = 2*math.pi*j/seg; v.append(p+(a*math.cos(q)+b*math.sin(q))*rad[i]); c.append([c0[n]*(1-k)+c1[n]*k for n in range(3)])
        if i:
            for j in range(seg):
                A, Bq = (i-1)*seg+j, (i-1)*seg+(j+1) % seg; f += [(A, A+seg, Bq+seg), (A, Bq+seg, Bq)]
    return v, f, c
def merge(parts):
    v, f, c = [], [], []
    for a, b, d in parts: o = len(v); v += list(a); f += [tuple(i+o for i in t) for t in b]; c += list(d)
    return v, f, c
def tooth(base, d, L, r, bend):
    base, d, bend = Vector(base), Vector(d).normalized(), Vector(bend); n = 9
    pts = [base+d*L*(i/n)+bend*L*(i/n)**2 for i in range(n+1)]
    rad = [r*(1-(i/n))**.72+.002 for i in range(n+1)]
    v, f, c = tube(pts, rad, 8, (.2, .05, .03), (.62, .57, .42))
    c = [[a*(.6+.4*min(1, (i//8)/3)) for a in q] for i, q in enumerate(c)]; return v, f, c

objs = {}
for k, target in (('head', 150000), ('body', 40000), ('jaw', 60000), ('lidU', 22000), ('lidL', 22000)):
    d = np.load(f'{raw}/{k}.npz'); o = obj(k, d['v'], d['f'], np.c_[d['c'], d['wet']], SKIN)
    m = o.modifiers.new('d', 'DECIMATE'); m.ratio = min(1, target/len(d['f'])); bpy.context.view_layer.objects.active = o
    bpy.ops.object.modifier_apply(modifier='d'); objs[k] = o; print(k, len(o.data.polygons))
# ray test, so every tooth grows out of real gum
def root(o, x, z, down):
    hit, p, n, _ = o.ray_cast(Vector((x, -z, -1.6 if down else 1.0)), Vector((0, 0, 1 if down else -1)))
    return p.z if hit else None
up, lo = [], []
for row, (rx, rz, z0) in enumerate(((.97, 1.27, .42), (.8, 1.05, .42))):
    n = 21-5*row
    for i in range(n):
        a = -1.45+2.9*i/(n-1)+random.uniform(-.05, .05); x, z = rx*math.sin(a), z0+rz*math.cos(a); y = root(objs['head'], x, z, True)
        if y is None or y < -.95 or y > .1: continue
        L = random.uniform(.32, .6)*(1.5 if random.random() < .28 else 1)*(1-.3*row)
        up.append(tooth((x, y+.05, z), (x*.1+random.uniform(-.13, .13), -1, .12*math.cos(a)+random.uniform(-.1, .1)), L, random.uniform(.028, .045), (-x*.25, 0, -.22*math.cos(a))))
for row, (rx, rz, z0) in enumerate(((.93, 1.62, .2), (.8, 1.4, .18))):
    n = 23-6*row
    for i in range(n):
        a = -1.35+2.7*i/(n-1)+random.uniform(-.05, .05); x, z = rx*math.sin(a)*(1-.12*math.cos(a)), z0+rz*math.cos(a); y = root(objs['jaw'], x, z, False)
        if y is None or y < -.6: continue
        L = random.uniform(.4, .75)*(1.45 if random.random() < .3 else 1)*(1-.35*row)
        lo.append(tooth((x, y-.05, z), (x*.12+random.uniform(-.13, .13), 1, .16*math.cos(a)+random.uniform(-.1, .1)), L, random.uniform(.03, .05), (-x*.2, 0, -.25*math.cos(a))))
print('teeth', len(up), len(lo))
objs['teethU'] = obj('teethU', *merge(up), TOOTH); objs['teethL'] = obj('teethL', *merge(lo), TOOTH)

ten = []
for i in range(34):                                   # flesh hanging from the chin and cheeks
    s = random.choice((-1, 1)); a = random.uniform(0, 1.5); x, z = s*.9*math.sin(a), .2+1.45*math.cos(a); _, hp, _, _ = objs['jaw'].ray_cast(Vector((x, -z, -2)), Vector((0, 0, 1)))
    L = random.uniform(.35, 1.5); p = [(x+.05*math.sin(j*.9+i), hp.z+.05-L*j/9, z-.12*L*(j/9)**2+.04*math.cos(j*1.1+i)) for j in range(10)]
    r0 = random.uniform(.012, .04); ten.append(tube(p, [r0*(1-j/9)**.6+.003 for j in range(10)], 7, (.2, .13, .12), (.42, .1, .09)))
objs['tendrils'] = obj('tendrils', *merge(ten), SKIN)

fins = []
def fin(base, ray, n, spread, L):                     # torn membrane stretched between bony rays
    v, f, c = [], [], []; K = 12; bx = []
    for i in range(n*4+1):
        t = i/(n*4); d = Vector(ray(t)).normalized(); b = Vector(base(t)); on = i % 4 == 0
        l = L(t)*(1 if on else random.uniform(.5, .88))
        for j in range(K+1):
            u = j/K; w = .03*math.sin(u*9+i*.8)
            v.append(b+d*l*u+Vector((w, w*.5, -.35*l*u*u))); s = .5+.5*on; c.append((.16*s+.04, .07*s+.03, .07*s+.035))
        if on: bx.append(tube([b+d*l*u/6+Vector((0, 0, -.35*l*(u/6)**2)) for u in range(7)], [.028*(1-u/6)+.004 for u in range(7)], 6, (.25, .2, .16), (.45, .4, .3)))
    for i in range(n*4):
        for j in range(K):
            if j > 5 and random.random() < .1*(j-5): continue
            a = i*(K+1)+j; f += [(a, a+1, a+K+2), (a, a+K+2, a+K+1)]
    fins.append((v, f, c)); fins.extend(bx)
for s in (-1, 1): fin(lambda t: (s*1.02, -.15+.3*t, -2.3-.7*t), lambda t: (s, .9-1.5*t, -.7), 7, 1, lambda t: 1.5*(1-.35*t))
fin(lambda t: (0, 1.35-.75*t, -.9-4.6*t), lambda t: (0, 1, -.55), 15, 1, lambda t: .95*math.sin(math.pi*min(1, t+.12))**.6+.15)
objs['fins'] = obj('fins', *merge(fins), FIN)

def empty(n, p): e = bpy.data.objects.new(n, None); e.location = B(p); bpy.context.collection.objects.link(e); return e
root_ = empty('monster', (0, 0, 0)); J = empty('jawPivot', (0, .1, -.35)); E = empty('eyePivot', (0, .62, .93)); U = empty('lidUPivot', (0, 0, 0)); Lo = empty('lidLPivot', (0, 0, 0))
J.parent = E.parent = root_; U.parent = Lo.parent = E; bpy.context.view_layer.update()
for k, o in objs.items():
    p = {'jaw': J, 'teethL': J, 'tendrils': J, 'lidU': U, 'lidL': Lo}.get(k, root_); o.parent = p
    if p is J: o.matrix_parent_inverse = J.matrix_world.inverted()
bpy.ops.export_scene.gltf(filepath=glb, export_format='GLB', export_vertex_color='ACTIVE', export_all_vertex_colors=True, export_yup=True, export_normals=True)

# ---- preview ----------------------------------------------------------------
J.rotation_euler.x = math.radians(34); U.rotation_euler.x = math.radians(-38); Lo.rotation_euler.x = math.radians(30)
bpy.ops.mesh.primitive_uv_sphere_add(segments=96, ring_count=64, radius=.78, location=B((0, .62, .93))); eye = bpy.context.object; bpy.ops.object.shade_smooth()
m = bpy.data.materials.new('eye'); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (.6, .52, .4, 1); b.inputs['Roughness'].default_value = .06; eye.data.materials.append(m)
bpy.ops.mesh.primitive_uv_sphere_add(segments=64, ring_count=32, radius=.4, location=B((0, .62, 1.33))); p = bpy.context.object; p.scale.y = .95; bpy.ops.object.shade_smooth()
m2 = bpy.data.materials.new('pupil'); m2.use_nodes = True; m2.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.01, .01, .01, 1); p.data.materials.append(m2)
sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = 48; sc.cycles.use_denoising = True
pr = bpy.context.preferences.addons['cycles'].preferences; pr.compute_device_type = 'OPTIX'; pr.get_devices()
for d in pr.devices: d.use = True
sc.cycles.device = 'GPU'; w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.02, .03, .035, 1)
def light(p, e, s, c):
    l = bpy.data.lights.new('l', 'AREA'); l.energy = e; l.size = s; l.color = c; o = bpy.data.objects.new('l', l); o.location = B(p); o.rotation_euler = (Vector(B((0, .2, .3)))-o.location).to_track_quat('-Z', 'Y').to_euler(); bpy.context.collection.objects.link(o)
light((2.5, 3.5, 5), 420, 1.2, (1, .93, .8)); light((-4, .5, 1), 260, 1.5, (.4, .7, .8)); light((0, -3, 4), 60, 2, (.8, .3, .2))
sc.view_settings.view_transform = 'AgX'; sc.render.resolution_x = 900; sc.render.resolution_y = 900
cam = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', cam); bpy.context.collection.objects.link(co); sc.camera = co
for n, pos, tgt, lens in (('front', (1.3, .5, 6.2), (0, .2, .6), 50), ('side', (8.5, 2.2, 5), (0, 0, -2.2), 38)):
    co.location = B(pos); co.rotation_euler = (Vector(B(tgt))-co.location).to_track_quat('-Z', 'Y').to_euler(); cam.lens = lens
    sc.render.filepath = f'{prev}_{n}.png'; bpy.ops.render.render(write_still=True)
