# Rootbeer's knee pads and elbow guards, modelled in Blender and fitted to the rider's own limbs.
#
#   ROOTBEER_NO_PADS=1 node tools/build_riders.mjs <dir with readyplayer.me.glb> <tmp dir> rootbeer
#   blender -b --python tools/rootbeer_pads.py -- <tmp dir>/rootbeer.glb tools/data/rootbeer_pads.glb
#   node tools/build_riders.mjs <dir with readyplayer.me.glb> public/assets/rider rootbeer
#
# The reference is a build of Rootbeer WITHOUT pads (the limbs as the restyle step narrows and
# paints them). Every part is laid on the limb's real surface (rays cast onto the mesh, a BVH
# tree), so a strap follows the calf's own cross-section and a shell sits a set distance off the
# cloth. Only the LEFT side is made; tools/rider_rootbeer.mjs mirrors it, colours the parts and
# hangs each on its bone (PAD_PARTS there: a part made here needs an entry). Parts:
#   knee_body       the padded body over the front of the knee          (rigid on the shin)
#   knee_cap        the hard shield-shaped cap, a raised rim round it
#   knee_rivets     four rivets on the cap
#   knee_strap_low  the strap round the calf
#   knee_strap_top  the strap above the knee                            (rigid on the thigh)
#   knee_logo       a small red label on that strap
#   elbow_cap       the hard cup on the point of the elbow              (rigid on the forearm)
#   elbow_guard     the hard shell down the back of the forearm
#   elbow_strap_mid, elbow_strap_low   straps round the forearm
#   elbow_strap_up  the strap above the elbow                           (rigid on the upper arm)
#
# Blender is z up and faces -y; the glTF exporter writes y up, facing +z, which is the rider's
# own space, so the parts drop straight into the model. Works in the live Blender too (MCP):
# set PADS_ARGS = [reference, out] before exec-ing this file.
import sys
import math
import bpy
import bmesh
from mathutils import Vector
from mathutils.bvhtree import BVHTree

args = globals().get('PADS_ARGS') or sys.argv[sys.argv.index('--') + 1:]
REF, OUT = args[0], args[1]

bpy.ops.wm.read_homefile(use_empty=True)
win = bpy.context.window_manager.windows[0] if bpy.context.window_manager.windows else None
if win:  # (the live Blender runs scripts from a timer, where the importer finds no context)
    area = next((a for a in win.screen.areas if a.type == 'VIEW_3D'), win.screen.areas[0])
    with bpy.context.temp_override(window=win, area=area, scene=bpy.data.scenes[0], view_layer=bpy.data.scenes[0].view_layers[0]):
        bpy.ops.import_scene.gltf(filepath=REF)
else:
    bpy.ops.import_scene.gltf(filepath=REF)
for o in list(bpy.data.objects):
    if o.name.startswith('Icosphere'):
        bpy.data.objects.remove(o)

arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')


def joint(name):
    b = next(b for b in arm.data.bones if b.name.endswith(name))
    return arm.matrix_world @ b.head_local


def tree_of(name):
    o = bpy.data.objects[name]
    vs = [o.matrix_world @ v.co for v in o.data.vertices]
    o.data.calc_loop_triangles()
    return BVHTree.FromPolygons(vs, [tuple(t.vertices) for t in o.data.loop_triangles])


class Limb:
    """A frame on a limb: `o` on its axis, `a` along it (away from the body), `d` the way the
    pad faces (theta 0), `s` = a x d. surface(theta, h) is the limb's own surface there."""

    def __init__(self, o, toward, facing, tree):
        self.o = o
        self.a = (toward - o).normalized()
        d = facing - self.a * facing.dot(self.a)
        self.d = d.normalized()
        self.s = self.a.cross(self.d)
        self.tree = tree

    def dir(self, theta):
        return self.d * math.cos(theta) + self.s * math.sin(theta)

    def radius(self, theta, h, reach=0.11):
        p = self.o + self.a * h
        u = self.dir(theta)
        hit = self.tree.ray_cast(p + u * reach, -u, reach)
        return reach - hit[3] if hit[0] is not None else 0.05

    def at(self, theta, h, lift):
        return self.o + self.a * h + self.dir(theta) * (self.radius(theta, h) + lift)


def smooth(e0, e1, x):
    t = min(1.0, max(0.0, (x - e0) / (e1 - e0)))
    return t * t * (3 - 2 * t)


def make(name, verts, faces):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], faces)
    me.update()
    o = bpy.data.objects.new(name, me)
    bpy.data.scenes[0].collection.objects.link(o)
    for p in me.polygons:
        p.use_smooth = True
    return o


def finish(o, bevel=0.0, sharp=40):
    """Outward normals, an optional bevel of the hard edges, and the edges sharper than
    `sharp` degrees split (the restyle step works normals out from the positions: an edge
    stays hard only where its vertices are doubled)."""
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if bevel:
        edges = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > math.radians(50)]
        bmesh.ops.bevel(bm, geom=edges, offset=bevel, segments=1, affect='EDGES', profile=0.5)
    edges = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > math.radians(sharp)]
    bmesh.ops.split_edges(bm, edges=edges)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    bm.to_mesh(o.data)
    bm.free()
    return o


def disc(u, v, square):
    """The unit square [-1, 1]^2 mapped to a rounded square (square 0: a disc, 1: the square)."""
    dx = u * math.sqrt(1 - v * v / 2)
    dy = v * math.sqrt(1 - u * u / 2)
    return dx + (u - dx) * square, dy + (v - dy) * square


def shell(name, limb, th, hs, n, lift, dome, square=0.5, taper=0.0, wall=0.004, power=2.0, bevel=0.0, base=0.0, ridge=0.0):
    """A domed patch on the limb: theta in +-th, h in hs, an n x n grid. `lift` off the surface
    at the rim, `dome` more in the middle; `taper` narrows the far end; a skirt drops from the
    rim by `wall` + lift to `base` off the surface, so it reads as a solid pad, not a sheet;
    `ridge` raises a rim just inside the edge (a moulded cap)."""
    verts = []
    faces = []
    for j in range(n + 1):
        for i in range(n + 1):
            u, v = disc(i / n * 2 - 1, j / n * 2 - 1, square)
            r = max(abs(i / n * 2 - 1), abs(j / n * 2 - 1))
            t = lift + dome * (1 - r ** power)
            if ridge:
                t += ridge * math.exp(-(((r - 0.78) / 0.12) ** 2))
            theta = u * th * (1 - taper * (v * 0.5 + 0.5))
            h = hs[0] + (hs[1] - hs[0]) * (v * 0.5 + 0.5)
            verts.append(limb.at(theta, h, t))
    for j in range(n):
        for i in range(n):
            a = j * (n + 1) + i
            faces.append((a, a + 1, a + n + 2, a + n + 1))
    # the skirt: the boundary loop again, dropped onto the limb and a touch wider
    ring = [i for i in range(n + 1)] + [j * (n + 1) + n for j in range(1, n + 1)] + [n * (n + 1) + i for i in range(n - 1, -1, -1)] + [j * (n + 1) for j in range(n - 1, 0, -1)]
    k0 = len(verts)
    for k in ring:
        j, i = divmod(k, n + 1)
        u, v = disc(i / n * 2 - 1, j / n * 2 - 1, square)
        u *= 1.06
        v *= 1.04
        theta = u * th * (1 - taper * (v * 0.5 + 0.5))
        h = hs[0] + (hs[1] - hs[0]) * (v * 0.5 + 0.5)
        verts.append(limb.at(theta, h, base - 0.002))
    m = len(ring)
    for q in range(m):
        faces.append((ring[q], k0 + q, k0 + (q + 1) % m, ring[(q + 1) % m]))
    return finish(make(name, verts, faces), bevel=bevel)


def strap(name, limb, h, width, lift, thick=0.004, seg=18, span=(0, 2 * math.pi), front=0.0):
    """A band round the limb at h: an outer face and the two edges turned in to the surface.
    `front` lifts it further on the pad's side (theta 0), where it runs over the padded body."""
    verts = []
    faces = []
    full = span[1] - span[0] > 6.2
    cols = seg if full else seg + 1
    for q in range(cols):
        theta = span[0] + (span[1] - span[0]) * q / seg
        over = front * smooth(math.radians(135), math.radians(95), abs((theta + math.pi) % (2 * math.pi) - math.pi))
        for hh, tt in ((h - width / 2, lift - thick), (h - width / 2 + 0.002, lift), (h + width / 2 - 0.002, lift), (h + width / 2, lift - thick)):
            verts.append(limb.at(theta, hh, tt + over))
    for q in range(cols if full else cols - 1):
        a = q * 4
        b = ((q + 1) % cols) * 4
        for r in range(3):
            faces.append((a + r, b + r, b + r + 1, a + r + 1))
    return finish(make(name, verts, faces), sharp=50)


def studs(name, limb, spots, size, lift):
    """Low four-sided studs (rivets) at (theta, h) spots."""
    verts = []
    faces = []
    for theta, h in spots:
        c = limb.at(theta, h, lift)
        n = (c - (limb.o + limb.a * h)).normalized()
        t1 = limb.a
        t2 = n.cross(t1).normalized()
        k = len(verts)
        verts.append(c + n * size * 0.45)
        for q in range(6):
            ang = q * math.pi / 3
            verts.append(c + (t1 * math.cos(ang) + t2 * math.sin(ang)) * size - n * 0.002)
        for q in range(6):
            faces.append((k, k + 1 + q, k + 1 + (q + 1) % 6))
    return finish(make(name, verts, faces), sharp=25)


FWD = Vector((0, -1, 0))
BACK = Vector((0, 1, 0))

# the knee: h runs down the shin from the knee joint, theta 0 is straight ahead
leg = tree_of('Wolf3D_Outfit_Bottom')
knee = Limb(joint('LeftLeg'), joint('LeftFoot'), FWD, leg)
D = math.radians
shell('knee_body', knee, D(112), (-0.086, 0.1), 8, 0.006, 0.018, square=0.72, taper=0.12, power=3.0)
shell('knee_cap', knee, D(56), (-0.03, 0.088), 8, 0.024, 0.014, square=0.45, taper=0.22, wall=0.006, power=2.4, base=0.016, ridge=0.004)
studs('knee_rivets', knee, [(D(-33), -0.002), (D(33), -0.002), (D(-25), 0.062), (D(25), 0.062)], 0.0055, 0.0345)
strap('knee_strap_low', knee, 0.07, 0.036, 0.006)
# the strap above the knee is the thigh's: fitted square to the thigh's own axis (the knee is a
# little bent even standing, and a ring square to the shin sat askew on the thigh)
thigh = Limb(joint('LeftLeg'), joint('LeftLeg') * 2 - joint('LeftUpLeg'), FWD, leg)
strap('knee_strap_top', thigh, -0.06, 0.03, 0.007, front=0.012)
# the label: a short piece of band on top of the strap, front and a little to the outside
strap('knee_logo', thigh, -0.06, 0.017, 0.0215, thick=0.002, seg=3, span=(D(-44), D(-12)))

# the elbow: h runs down the forearm from the elbow joint, theta 0 is the back of the arm
top = tree_of('Wolf3D_Outfit_Top')
elbow = Limb(joint('LeftForeArm'), joint('LeftHand'), BACK, top)
shell('elbow_cap', elbow, D(80), (-0.058, 0.06), 7, 0.008, 0.02, square=0.4, wall=0.006, power=2.2, ridge=0.003)
shell('elbow_guard', elbow, D(66), (0.066, 0.168), 6, 0.007, 0.01, square=0.75, taper=0.18, wall=0.005, power=3.0)
upper = Limb(joint('LeftForeArm'), joint('LeftForeArm') * 2 - joint('LeftArm'), BACK, top)  # the upper arm's own axis
strap('elbow_strap_up', upper, -0.045, 0.03, 0.005, seg=14)
strap('elbow_strap_mid', elbow, 0.08, 0.026, 0.005, seg=14)
strap('elbow_strap_low', elbow, 0.152, 0.026, 0.005, seg=14)

parts = [o for o in bpy.data.objects if o.type == 'MESH' and (o.name.startswith('knee_') or o.name.startswith('elbow_'))]
tris = {o.name: len(o.data.polygons) for o in parts}
print('pads:', sum(tris.values()), 'triangles (one side)', tris)

if OUT:
    for o in bpy.data.objects:
        o.select_set(o in parts)
    kw = dict(filepath=OUT, export_format='GLB', use_selection=True, export_yup=True, export_apply=True, export_materials='NONE',
              export_normals=False, export_texcoords=False, export_animations=False, export_skins=False)
    if win:
        with bpy.context.temp_override(window=win, area=area, scene=bpy.data.scenes[0], view_layer=bpy.data.scenes[0].view_layers[0]):
            bpy.ops.export_scene.gltf(**kw)
    else:
        bpy.ops.export_scene.gltf(**kw)
    print('wrote', OUT)
