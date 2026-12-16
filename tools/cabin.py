"""Models the submarine cabin. Game axes: y up, the front window faces -z, the player sits at (0, 1.25, 0.15).
blender -b -P tools/cabin.py -- public/models/cabin.glb"""
import bpy, sys, math, random
from mathutils import Vector, Matrix, Quaternion
out = sys.argv[sys.argv.index('--')+1]; bpy.ops.wm.read_factory_settings(use_empty=True); random.seed(3)
OFF = 0
B = lambda v: Vector((v[0], -v[2], v[1]+OFF)); D = lambda v: Vector((v[0], -v[2], v[1])); R, CY, ZF, ZB = 1.35, 1.2, -1.75, 1.55
M = {n: bpy.data.materials.new(n) for n in ('paint', 'steel', 'floor', 'rust', 'leather', 'rubber', 'brass', 'dark', 'red', 'dial', 'glowgreen', 'glowamber', 'glowred', 'wireR', 'wireY')}
def fin(o, name, m, bevel=0, seg=2, parent=None):
    o.name = name; o.data.materials.clear(); o.data.materials.append(M[m])
    bpy.context.view_layer.objects.active = o; bpy.ops.object.select_all(action='DESELECT'); o.select_set(True)
    if bevel:
        b = o.modifiers.new('b', 'BEVEL'); b.width = bevel; b.segments = seg; b.limit_method = 'ANGLE'; b.harden_normals = False; bpy.ops.object.modifier_apply(modifier='b')
    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(38))
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.cube_project(cube_size=1.0); bpy.ops.object.mode_set(mode='OBJECT')
    if parent: o.parent = parent; o.matrix_parent_inverse = parent.matrix_world.inverted()
    return o
def rot(d): return D(d).to_track_quat('Z', 'Y').to_euler()
def cyl(name, p, axis, r, h, m, seg=40, bevel=.004, parent=None, r2=None):
    if r2 is None: bpy.ops.mesh.primitive_cylinder_add(vertices=seg, radius=r, depth=h, location=B(p), rotation=rot(axis))
    else: bpy.ops.mesh.primitive_cone_add(vertices=seg, radius1=r, radius2=r2, depth=h, location=B(p), rotation=rot(axis))
    return fin(bpy.context.object, name, m, bevel, parent=parent)
def box(name, p, s, m, bevel=.008, parent=None, rx=0, ry=0, rz=0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=B(p)); o = bpy.context.object
    o.scale = (s[0], s[2], s[1]); bpy.ops.object.transform_apply(location=False, rotation=False, scale=True); o.rotation_euler = (rx, -rz, ry)
    return fin(o, name, m, bevel, parent=parent)
def torus(name, p, axis, r, t, m, parent=None, seg=64):
    bpy.ops.mesh.primitive_torus_add(major_radius=r, minor_radius=t, major_segments=seg, minor_segments=14, location=B(p), rotation=rot(axis)); return fin(bpy.context.object, name, m, parent=parent)
def pipe(name, pts, r, m, bend=.12):
    c = bpy.data.curves.new(name, 'CURVE'); c.dimensions = '3D'; c.bevel_depth = r; c.bevel_resolution = 5; c.resolution_u = 8
    q = [Vector(p) for p in pts]; P = [q[0]]
    for i in range(1, len(q)-1):
        a = (q[i-1]-q[i]).normalized(); b = (q[i+1]-q[i]).normalized()
        for t in (0, .25, .5, .75, 1): P.append((q[i]+a*bend)*(1-t)**2+q[i]*2*t*(1-t)+(q[i]+b*bend)*t*t)
    P.append(q[-1]); s = c.splines.new('POLY'); s.points.add(len(P)-1)
    for i, p in enumerate(P): s.points[i].co = (*B(p), 1)
    o = bpy.data.objects.new(name, c); bpy.context.collection.objects.link(o); bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    bpy.ops.object.convert(target='MESH'); return fin(bpy.context.object, name, m)
def cut(o, p, axis, r, h):
    bpy.ops.mesh.primitive_cylinder_add(vertices=72, radius=r, depth=h, location=B(p), rotation=rot(axis)); c = bpy.context.object
    m = o.modifiers.new('c', 'BOOLEAN'); m.object = c; m.solver = 'EXACT'; bpy.context.view_layer.objects.active = o; bpy.ops.object.modifier_apply(modifier='c'); bpy.data.objects.remove(c)
def empty(n, p, axis=None):
    e = bpy.data.objects.new(n, None); e.location = B(p); bpy.context.collection.objects.link(e)
    if axis: e.rotation_mode = 'QUATERNION'; e.rotation_quaternion = D(axis).to_track_quat('Z', 'Y')
    bpy.context.view_layer.update(); return e
def rivets(pts, axis_fn, r=.011, name='rivets', m='steel'):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=8, ring_count=5, radius=r, location=(0, 0, 0)); s = bpy.context.object.data; obs = []
    for p in pts: o = bpy.data.objects.new('r', s); o.location = B(p); bpy.context.collection.objects.link(o); obs.append(o)
    b = bpy.context.object; bpy.ops.object.select_all(action='DESELECT')
    for o in obs: o.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]; bpy.ops.object.make_single_user(object=True, obdata=True); bpy.ops.object.join(); j = bpy.context.object; bpy.data.objects.remove(b); return fin(j, name, m)
ring = lambda r, z, n, o=0: [(r*math.cos(a), CY+r*math.sin(a), z) for a in (2*math.pi*(i+o)/n for i in range(n))]

# hull
bpy.ops.mesh.primitive_cylinder_add(vertices=96, radius=R+.09, depth=ZB-ZF, location=B((0, CY, (ZF+ZB)/2)), rotation=rot((0, 0, 1))); hull = bpy.context.object
cut(hull, (0, CY, 0), (0, 0, 1), R, 6); SY, SZ = 1.5, -.35
cut(hull, (0, SY, SZ), (1, 0, 0), .24, 4); fin(hull, 'hull', 'paint')
fy, fr = 1.43, .6
bpy.ops.mesh.primitive_cylinder_add(vertices=96, radius=R+.09, depth=.1, location=B((0, CY, ZF)), rotation=rot((0, 0, 1))); fp = bpy.context.object; cut(fp, (0, fy, ZF), (0, 0, 1), fr, 1); fin(fp, 'front', 'paint')
cyl('back', (0, CY, ZB), (0, 0, 1), R+.09, .1, 'paint', 96)
for i, z in enumerate((-1.62, -1.0, .3, .92, 1.45)):
    bpy.ops.mesh.primitive_cylinder_add(vertices=96, radius=R+.01, depth=.07, location=B((0, CY, z)), rotation=rot((0, 0, 1))); o = bpy.context.object; cut(o, (0, CY, z), (0, 0, 1), R-.075, 1); fin(o, f'rib{i}', 'steel', .006)
    rivets(ring(R-.072, z-.018, 60)+ring(R-.072, z+.018, 60, .5), None, .009, f'rr{i}')
def port(n, p, axis, r, bolts):
    ax = Vector(axis); u = Vector((0, 1, 0)); w = ax.cross(u); P = Vector(p)
    torus(n+'ringA', P, axis, r+.035, .04, 'steel'); torus(n+'ringB', P+ax*.03, axis, r+.1, .022, 'brass')
    torus(n+'seal', P-ax*.03, axis, r, .018, 'rubber')
    for i in range(bolts):
        a = 2*math.pi*i/bolts; q = P+ax*.045+(u*math.sin(a)+w*math.cos(a))*(r+.065); cyl(f'{n}b{i}', q, axis, .019, .03, 'steel', 6, .003)
port('pf', (0, fy, ZF+.05), (0, 0, 1), fr, 20); port('pl', (-1.29, SY, SZ), (1, 0, 0), .24, 10); port('pr', (1.29, SY, SZ), (-1, 0, 0), .24, 10)
# floor, seat and clutter
box('floor', (0, .33, -.1), (2.0, .03, 3.2), 'floor', .004)
for s in (-1, 1): box(f'beam{s}', (s*.72, .29, -.1), (.07, .09, 3.2), 'steel'); box(f'skirt{s}', (s*1.0, .4, -.1), (.04, .16, 3.2), 'rust')
box('seatBase', (0, .56, .62), (.5, .1, .5), 'steel', .03); box('seatCush', (0, .66, .62), (.52, .13, .5), 'leather', .055); box('seatBack', (0, 1.0, .9), (.5, .66, .13), 'leather', .055, rx=.12); cyl('seatPost', (0, .43, .62), (0, 1, 0), .07, .2, 'steel')
# control desk under the window
OFF = -.14
box('desk', (0, .6, -1.36), (1.75, .5, .42), 'paint', .03); box('deskTop', (0, .875, -1.33), (1.8, .035, .52), 'steel', .012, rx=-.16)
box('panel', (0, .99, -1.56), (1.25, .18, .05), 'dark', .01, rx=.35)
def dial(n, p, axis, r, m='dial'):
    cyl(n+'rim', p, axis, r+.012, .035, 'brass', 40, .005); q = Vector(p)+Vector(axis).normalized()*.016; cyl(n, q, axis, r, .006, m, 40, 0)
    e = empty(n+'N', q+Vector(axis).normalized()*.006, axis); box(n+'needle', q+Vector(axis).normalized()*.006+Vector((0, r*.3, 0)), (.005, r*.95, .003), 'red', 0, parent=e)
f = Vector((0, .36, .94))
for i, x in enumerate((-.5, -.3, .3, .5)): dial(f'dial{i}', (x, .99, -1.525), f, .07)
t = Vector((0, .98, .16)).normalized(); top = lambda x, z: (x, .893+(-1.33-z)*.16, z)
for i in range(14): x = -.8+.1*i+(.28 if i > 6 else 0); cyl(f'sw{i}', Vector(top(x, -1.4))+t*.018, t+Vector((0, 0, random.choice((-.5, .5)))), .007, .05, 'steel', 12, .002); cyl(f'swb{i}', top(x, -1.4), t, .016, .012, 'dark', 16, .002)
for i in range(10): x = -.82+.085*i+(.8 if i > 4 else 0); cyl(f'bt{i}', Vector(top(x, -1.25))+t*.008, t, .017, .022, ('glowamber', 'glowred', 'dark', 'glowgreen', 'red')[i % 5], 20, .004)
# 5 engine start: guarded lever in the middle of the desk
e = empty('engineLever', (0, .9, -1.28)); cyl('engB', (0, .905, -1.28), t, .075, .03, 'dark'); cyl('engS', (0, 1.0, -1.28), (0, 1, 0), .014, .2, 'steel', parent=e); cyl('engK', (0, 1.11, -1.28), (0, 1, 0), .034, .07, 'red', 32, .014, parent=e)
OFF = 0
# 1 breakers (left wall, front): the scanned power box sits behind these
for i in range(6):
    z = -.96+.052*i; e = empty(f'breaker{i}', (-1.135, 1.3, z)); box(f'brk{i}', (-1.12, 1.3, z), (.05, .075, .034), ('dark', 'red')[i == 5], .006, parent=e)
# 2 burst pipe with a valve wheel (right wall, front)
pipe('pipeA', [(1.12, .42, -.95), (1.12, 2.0, -.95), (.75, 2.36, -.95), (.75, 2.36, 1.4)], .055, 'rust'); pipe('pipeB', [(1.0, .42, -1.15), (1.0, 1.95, -1.15), (.55, 2.38, -1.15), (.55, 2.38, 1.4)], .035, 'steel')
for y in (.7, 1.02, 1.5): torus(f'fl{y}', (1.12, y, -.95), (0, 1, 0), .062, .018, 'steel', seg=32)
vx = Vector((.93, 1.25, -.95)); ax = Vector((-1, 0, .25)).normalized(); cyl('vstem', Vector((1.02, 1.25, -.97)), ax, .022, .2, 'steel'); cyl('vbody', (1.12, 1.25, -.95), (0, 1, 0), .085, .17, 'rust', 32, .02)
e = empty('valveWheel', vx, ax); torus('vw', vx, ax, .13, .016, 'red', parent=e); cyl('vhub', vx, ax, .032, .04, 'red', parent=e)
u = Vector((0, 1, 0)); w = ax.cross(u).normalized()
for i in range(5): a = 2*math.pi*i/5; d = u*math.sin(a)+w*math.cos(a); cyl(f'vsp{i}', vx+d*.065, d, .01, .13, 'red', 10, 0, parent=e)
# 3 oxygen scrubber rack (left wall, back): scanned tank drops into this
box('rack', (-1.0, .78, .62), (.34, .03, .9), 'steel'); box('rackB', (-1.0, .4, .62), (.34, .03, .9), 'steel')
for z in (.2, 1.04): box(f'rackp{z}', (-.86, .8, z), (.03, .9, .03), 'steel', .004)
pipe('hose', [(-.98, 1.5, .4), (-.85, 1.75, .45), (-1.0, 1.95, .7), (-.95, 2.1, 1.0)], .022, 'rubber'); dial('o2dial', (-1.13, 1.72, .62), (1, 0, -.15), .075)
# 4 ballast pump (right wall, back)
cyl('pump', (1.0, .72, .62), (0, 0, 1), .2, .6, 'paint', 48, .02); 
for z in (.36, .5, .62, .74, .88): torus(f'pf{z}', (1.0, .72, z), (0, 0, 1), .2, .016, 'steel', seg=48)
cyl('pumpcap', (1.0, .72, .28), (0, 0, 1), .12, .08, 'steel'); e = empty('pumpLever', (.82, .86, .62)); cyl('plr', (.74, 1.04, .62), (-.35, 1, 0), .016, .42, 'steel', parent=e); cyl('plg', (.665, 1.25, .62), (-.35, 1, 0), .027, .13, 'rubber', 24, .008, parent=e)
pipe('pumpPipe', [(1.0, .9, .8), (1.1, 1.5, .8), (1.02, 2.0, .8), (.75, 2.36, .8)], .04, 'steel'); dial('pdial', (1.13, 1.5, .5), (-1, 0, -.15), .085)
# overhead runs, hatch and loose wiring
for i, (x, y, r, m) in enumerate(((-.35, 2.42, .04, 'rust'), (-.2, 2.45, .025, 'steel'), (-.1, 2.46, .02, 'wireY'), (-.62, 2.33, .05, 'paint'))): pipe(f'run{i}', [(x, y, -1.7), (x, y, 1.5)], r, m)
for i in range(7):
    x = -1.0+random.uniform(0, .35); z = random.uniform(-1.4, 1.2); y = CY+math.sqrt(max(.05, (R-.06)**2-x*x)); pipe(f'wire{i}', [(x, y, z), (x+.02, y-.25-random.random()*.3, z+.12), (x+.1, y-.1, z+.35), (x+.05, y, z+.5)], .006, random.choice(('wireR', 'wireY', 'rubber')), .06)
cyl('hatch', (0, 1.25, ZB-.07), (0, 0, 1), .5, .07, 'paint', 64, .02); torus('hatchR', (0, 1.25, ZB-.06), (0, 0, 1), .52, .035, 'steel'); torus('hatchW', (0, 1.25, ZB-.2), (0, 0, 1), .16, .014, 'brass')
for a in (0, math.pi/3, 2*math.pi/3): cyl(f'hs{a:.1f}', (0, 1.25, ZB-.2), (math.cos(a), math.sin(a), 0), .01, .32, 'brass', 10, 0)
# join the static pieces per material so the game draws few objects
bpy.context.view_layer.update()
for m in M:
    obs = [o for o in bpy.context.scene.objects if o.type == 'MESH' and not o.parent and o.data.materials and o.data.materials[0] == M[m] and not o.name.startswith('dial')]
    if len(obs) > 1:
        bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in obs]; bpy.context.view_layer.objects.active = obs[0]; bpy.ops.object.join(); bpy.context.object.name = 'static_'+m
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_yup=True, export_apply=True); print('OBJECTS', len(bpy.context.scene.objects), 'TRIS', sum(len(o.data.polygons) for o in bpy.context.scene.objects if o.type == 'MESH'))
