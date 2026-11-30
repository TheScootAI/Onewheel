# HowLau's pullover and hard gear, modelled in Blender. Run it only to change those shapes:
#
#   blender -b --python tools/rider_howlau_blender.py -- <readyplayer.me.glb> tools/data/howlau_parts.json
#   (add a third argument, a file prefix, under xvfb-run for preview renders: <prefix>_front.png ...)
#
# The output is committed, so tools/build_riders.mjs needs no Blender; tools/rider_howlau.mjs reads it,
# paints the pullover and adds the gear. Everything made here is named howlau_* (docs/blender.md).
#
# Blender's axes: x his left, y his BACK (the front is -y), z up. The file is written in glTF's
# (x, z, -y), the space of the model's skinned vertices, in tenths of a millimetre.
#
#   top    a quarter-zip pullover with a stand collar: the base's blazer, waistcoat and shirt rebuilt
#          as one smooth shell (convex slabs of the torso and of each arm, voxel-remeshed into one
#          surface, smoothed, decimated), a little wider and deeper in the body than the base (he is
#          stockier), with skin weights taken from the blazer and UVs of its own (no mirrored halves,
#          so the step can paint a crest on one side)
#   gear   rigid parts, each on one joint, each with a colour: skate helmet (vent holes, liner, rim),
#          elbow guards and knee pads (pad, hard cap, straps), watch, ring
import bpy
import bmesh
import sys
import json
import math
from mathutils import Vector, Matrix
from mathutils.kdtree import KDTree
from mathutils.bvhtree import BVHTree

argv = sys.argv[sys.argv.index('--') + 1:]
SRC, OUT = argv[0], argv[1]
PREVIEW = argv[2] if len(argv) > 2 else None

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=SRC)
ARM = bpy.data.objects['Armature']
TOP = bpy.data.objects['Wolf3D_Outfit_Top']
HEAD = bpy.data.objects['Wolf3D_Head']
LEGS = bpy.data.objects['Wolf3D_Outfit_Bottom']
BODY = bpy.data.objects['Wolf3D_Body']


def joint(name):
    return (ARM.matrix_world @ ARM.data.bones[name].head_local).copy()


def new_object(name, bm):
    me = bpy.data.meshes.new('howlau_' + name)
    bm.to_mesh(me)
    ob = bpy.data.objects.new('howlau_' + name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def bvh_of(ob):
    me = ob.data
    return BVHTree.FromPolygons([v.co for v in me.vertices], [tuple(p.vertices) for p in me.polygons])


def smooth(x):
    x = max(0.0, min(1.0, x))
    return x * x * (3 - 2 * x)


# --- the pullover -----------------------------------------------------------------------------
HEM = 0.915  # the hem, at the hips
WIDER = 0.06  # the body's extra width
DEEPER = 0.13  # and depth (chest and belly)
TOP_TRIS = 3600


def arm_weights(ob):
    """Per vertex: how much it follows the left arm, the right arm (0..1)."""
    gi = {g.index: g.name for g in ob.vertex_groups}
    out = []
    for v in ob.data.vertices:
        l = r = 0.0
        for g in v.groups:
            n = gi[g.group]
            if n.startswith(('LeftArm', 'LeftForeArm', 'LeftHand')):
                l += g.weight
            elif n.startswith(('RightArm', 'RightForeArm', 'RightHand')):
                r += g.weight
        out.append((l, r))
    return out


def stocky(co, aw):
    """The body's extra girth: none on the arms, none at the neck."""
    k = (1 - smooth(aw * 1.4)) * (1 - smooth((co.z - 1.44) / 0.1))
    y = -0.005 + (co.y + 0.005) * (1 + DEEPER * k)
    if y > 0:  # the blazer's tail flares at the back: a pullover hangs straight
        y *= 1 - 0.14 * smooth((1.2 - co.z) / 0.3)
    return Vector((co.x * (1 + WIDER * k), y, co.z))


def loose_parts(ob):
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    # the file splits vertices at UV seams: weld by position to find the real pieces
    tree = KDTree(len(bm.verts))
    for v in bm.verts:
        tree.insert(v.co, v.index)
    tree.balance()
    parent = list(range(len(bm.verts)))

    def find(a):
        while parent[a] != a:
            parent[a] = parent[parent[a]]
            a = parent[a]
        return a

    for v in bm.verts:
        for _, j, _ in tree.find_range(v.co, 1e-5):
            parent[find(j)] = find(v.index)
    for e in bm.edges:
        parent[find(e.verts[0].index)] = find(e.verts[1].index)
    parts = {}
    for v in bm.verts:
        parts.setdefault(find(v.index), []).append(v.index)
    bm.free()
    return list(parts.values())


def build_top():
    aw = arm_weights(TOP)
    src = [stocky(v.co, max(aw[v.index])) for v in TOP.data.vertices]
    # the pieces that make the garment's shape: jacket, shirt and collar, waistcoat, cuffs
    # (not the bow tie, buttons, pocket square, belt)
    keep = set()
    for part in loose_parts(TOP):
        lo = [min(src[i][k] for i in part) for k in range(3)]
        hi = [max(src[i][k] for i in part) for k in range(3)]
        big = len(part) > 300 or (hi[0] - lo[0] > 0.15 and hi[2] - lo[2] > 0.2) or (hi[2] - lo[2] > 0.4)
        cuff = abs(lo[0] + hi[0]) / 2 > 0.38 and hi[0] - lo[0] > 0.08
        if big or cuff:
            keep.update(part)
    # sample the kept surface densely (the blazer is a few big triangles): points and their arm weights
    pts_all = []
    for p in TOP.data.polygons:
        vs = list(p.vertices)
        if not all(i in keep for i in vs):
            continue
        for t in range(1, len(vs) - 1):
            tri = (vs[0], vs[t], vs[t + 1])
            A, B, C = (src[i] for i in tri)
            n = max(1, math.ceil(max((A - B).length, (B - C).length, (C - A).length) / 0.008))
            for i in range(n + 1):
                for j in range(n + 1 - i):
                    u, v = i / n, j / n
                    w = 1 - u - v
                    pts_all.append((A * u + B * v + C * w, aw[tri[0]][0] * u + aw[tri[1]][0] * v + aw[tri[2]][0] * w, aw[tri[0]][1] * u + aw[tri[1]][1] * v + aw[tri[2]][1] * w))
    # the shirt's and the blazer's collars go: the stand collar below takes their place
    nk = joint('Neck')
    ring = [v.co for v in HEAD.data.vertices if abs(v.co.z - (nk.z + 0.06)) < 0.012]
    c = sum(ring, Vector()) / len(ring)
    rn = sum((p - c).to_2d().length for p in ring) / len(ring)
    pts_all = [s for s in pts_all if not (s[0].z > nk.z + 0.015 and (s[0] - c).to_2d().length < rn + 0.075)]
    print('top: kept', len(keep), 'of', len(src), 'source vertices,', len(pts_all), 'samples; neck', round(nk.z, 3), 'radius', round(rn, 3))

    bm = bmesh.new()

    def slab(points):
        if len(points) < 6:
            return
        vs = [bm.verts.new(p) for p in points]
        r = bmesh.ops.convex_hull(bm, input=vs)
        junk = [g for g in r['geom_interior'] if isinstance(g, bmesh.types.BMVert)] + [g for g in r['geom_unused'] if isinstance(g, bmesh.types.BMVert)]
        if junk:
            bmesh.ops.delete(bm, geom=list(set(junk)), context='VERTS')

    # the torso in slabs of height, each a convex hull (which closes the open front)
    H, STEP = 0.04, 0.02
    z = HEM
    zmax = max(src[i].z for i in keep)
    while z < zmax:
        pts = [p for p, l, r in pts_all if max(l, r) < 0.6 and z <= p.z <= z + H]
        if z == HEM:  # a flat bottom at the hem
            ring = [p for p, l, r in pts_all if max(l, r) < 0.6 and z - 0.03 <= p.z <= z + H]
            pts += [Vector((p.x, p.y, HEM)) for p in ring]
        slab(pts)
        z += STEP
    # each arm in slabs along it
    arms = []
    for side, k in (('Left', 0), ('Right', 1)):
        a, e, w = joint(side + 'Arm'), joint(side + 'ForeArm'), joint(side + 'Hand')
        axis = (w - a).normalized()
        mine = [(p, (p - a).dot(axis)) for p, *lr in pts_all if lr[k] > 0.4]
        t1 = max(t for _, t in mine)
        arms.append((a, axis, t1))
        t = min(t for _, t in mine)
        while t < t1:
            slab([p for p, tp in mine if t <= tp <= t + H])
            t += STEP
    # the stand collar: a short tube round the neck (its top is cut below, lower in front)
    col = []
    for i in range(24):
        ang = i / 24 * math.tau
        dx, dy = math.sin(ang), -math.cos(ang)  # ang 0 = the front
        col.append(Vector((c.x + dx * (rn + 0.034), c.y + 0.014 + dy * (rn + 0.03), nk.z - 0.05)))
        col.append(Vector((c.x + dx * (rn + 0.02), c.y + 0.004 + dy * (rn + 0.018), nk.z + 0.11)))
    # and the base of the neck (part of the head mesh), which the collar must cover
    col += [v.co + (v.co - c).to_2d().normalized().to_3d() * 0.012 for v in HEAD.data.vertices if v.co.z < nk.z + 0.05]
    slab(col)
    col_co = Vector((c.x, c.y, nk.z + 0.078))  # the collar's top edge: a plane, lower in front
    col_no = Vector((0, -0.28, 1)).normalized()

    raw = new_object('top_slabs', bm)
    bm.free()
    m = raw.modifiers.new('remesh', 'REMESH')
    m.mode = 'VOXEL'
    m.voxel_size = 0.006
    m = raw.modifiers.new('smooth', 'SMOOTH')
    m.factor = 0.7
    m.iterations = 14
    dg = bpy.context.evaluated_depsgraph_get()
    bm = bmesh.new()
    bm.from_mesh(raw.evaluated_get(dg).data)
    bpy.data.objects.remove(raw)
    # open the hem, the cuffs and the neck with clean cuts
    def cut(co, no):
        bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=co, plane_no=no, clear_outer=True)

    cut(Vector((0, 0, HEM + 0.008)), Vector((0, 0, -1)))
    cut(col_co, col_no)
    for a, axis, t1 in arms:
        cut(a + axis * (t1 - 0.01), axis)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    ob = new_object('top', bm)
    bm.free()
    m = ob.modifiers.new('decimate', 'DECIMATE')
    m.ratio = TOP_TRIS / len(ob.data.polygons)
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
    ob.modifiers.clear()
    old = ob.data
    ob.data = me
    bpy.data.meshes.remove(old)
    me.name = 'howlau_top'
    for p in me.polygons:
        p.use_smooth = True

    # skin weights from the blazer: the four nearest source vertices, by inverse distance
    tree = KDTree(len(src))
    for i, p in enumerate(src):
        tree.insert(p, i)
    tree.balance()
    names = {g.index: g.name for g in TOP.vertex_groups}
    weights = []
    for v in me.vertices:
        acc = {}
        for _, i, d in tree.find_n(v.co, 4):
            k = 1 / (d + 0.004) ** 2
            for g in TOP.data.vertices[i].groups:
                acc[names[g.group]] = acc.get(names[g.group], 0) + g.weight * k
        best = sorted(acc.items(), key=lambda kv: -kv[1])[:4]
        s = sum(w for _, w in best)
        weights.append([(n, w / s) for n, w in best])

    # UVs of its own
    bpy.context.view_layer.objects.active = ob
    for o in bpy.context.selected_objects:
        o.select_set(False)
    ob.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(72), island_margin=0.006)
    bpy.ops.object.mode_set(mode='OBJECT')
    # nowhere inside the shorts: lift the cloth clear of the seat and the hips
    legs = bvh_of(LEGS)
    for v in me.vertices:
        if v.co.z > 1.12:
            continue
        p, n, _, d = legs.find_nearest(v.co)
        if p is not None and (v.co - p).dot(n) < 0.012 and d < 0.06:
            v.co = p + n * 0.012
    return ob, weights


def q(v):
    """A Blender point in the file's space and unit."""
    return [round(v.x * 1e4), round(v.z * 1e4), round(-v.y * 1e4)]


def export_top(ob, weights):
    me = ob.data
    uv = me.uv_layers.active.data
    index = {}
    pos, uvs, jn, jw, idx = [], [], [], [], []
    joints = []
    for p in me.polygons:
        assert len(p.loop_indices) == 3
        for li in p.loop_indices:
            vi = me.loops[li].vertex_index
            u = uv[li].uv
            key = (vi, round(u.x * 4096), round(u.y * 4096))
            if key not in index:
                index[key] = len(index)
                pos += q(me.vertices[vi].co)
                uvs += [key[1], 4096 - key[2]]
                ws = weights[vi] + [(weights[vi][0][0], 0.0)] * (4 - len(weights[vi]))
                for n, w in ws:
                    if n not in joints:
                        joints.append(n)
                    jn.append(joints.index(n))
                    jw.append(round(w * 255))
            idx.append(index[key])
    print('top:', len(index), 'vertices,', len(idx) // 3, 'triangles')
    return {'pos': pos, 'uv': uvs, 'joints': joints, 'j': jn, 'w': jw, 'idx': idx}


top, top_weights = build_top()

# --- the gear ---------------------------------------------------------------------------------

GEAR = []  # (object, joint, colour)
SHELL = (0.25, 0.258, 0.27)  # the helmet: matte charcoal
LINER = (0.03, 0.03, 0.035)
RED = (0.74, 0.1, 0.14)
PAD = (0.045, 0.045, 0.05)  # padded cloth
HARD = (0.1, 0.1, 0.108)  # hard plastic caps
STRAP = (0.02, 0.02, 0.023)
RIVET = (0.42, 0.42, 0.44)
GOLD = (0.83, 0.64, 0.22)
SCREEN = (0.62, 0.68, 0.7)


def gear(name, bm, joint_name, colour):
    bmesh.ops.triangulate(bm, faces=bm.faces)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    # the step smooths normals over shared vertices: split the creases so rims and holes stay crisp
    sharp = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > math.radians(50)]
    if sharp:
        bmesh.ops.split_edges(bm, edges=sharp)
    ob = new_object(name, bm)
    bm.free()
    ob.color = (*colour, 1)
    GEAR.append((ob, joint_name, colour))
    return ob


def grid(name, rows, cols, f, joint_name, colour, wrap=False):
    """A sheet of rows x cols quads from f(u, v), u across (wrapped round if `wrap`), v along."""
    bm = bmesh.new()
    n = cols if wrap else cols + 1
    vs = [[bm.verts.new(f(c / cols, r / rows)) for c in range(n)] for r in range(rows + 1)]
    for r in range(rows):
        for c in range(cols):
            bm.faces.new((vs[r][c], vs[r][(c + 1) % n], vs[r + 1][(c + 1) % n], vs[r + 1][c]))
    return gear(name, bm, joint_name, colour)


class Limb:
    """A frame on a limb: `o` on its axis, `axis` along it, `facing` the way the gear looks."""

    def __init__(self, bvh, o, axis, facing):
        self.bvh, self.o, self.axis = bvh, o, axis.normalized()
        self.facing = (facing - self.axis * facing.dot(self.axis)).normalized()
        self.side = self.axis.cross(self.facing)
        self.last = 0.05
        self.cap = None
        rs = sorted(self.radius(i / 12 * math.tau, 0) for i in range(12))
        self.cap = rs[6] * 1.3  # a ray past the limb can hit the body beside it

    def radius(self, ang, along):
        d = self.facing * math.cos(ang) + self.side * math.sin(ang)
        c = self.o + self.axis * along
        hit = self.bvh.ray_cast(c, d, 0.16)  # from the axis outwards: the limb's own skin, never the body beside it
        if hit[0] is not None:
            self.last = hit[3]
        return min(self.last, self.cap) if self.cap else self.last

    def at(self, ang, along, out, r=None):
        """The point `out` metres off the limb's surface (or off radius `r`), `ang` round from the facing direction."""
        d = self.facing * math.cos(ang) + self.side * math.sin(ang)
        return self.o + self.axis * along + d * ((r or self.radius(ang, along)) + out)

    def mean_radius(self, along):
        return sum(self.radius(i / 12 * math.tau, along) for i in range(12)) / 12


def strap(name, limb, along, width, joint_name, colour=STRAP, lift=0.004, n=16):
    """A band right round the limb: flat on top, its edges down on the surface."""
    prof = [(-0.5, -0.002), (-0.38, lift), (0.38, lift), (0.5, -0.002)]
    return grid(name, 3, n, lambda u, v: limb.at(u * math.tau, along + prof[round(v * 3)][0] * width, prof[round(v * 3)][1]), joint_name, colour, wrap=True)


def shield(name, limb, along, half_across, half_along, proud, joint_name, colour, base=0.0, square=2.6, rows=5, cols=14, flat=2.2, r=None):
    """A domed plate on the facing side: a superellipse outline, `proud` at its middle."""
    R = limb.mean_radius(along)
    # a rigid plate: one radius for all of it, the limb's largest under it, so no corner sinks in
    span = half_across / R
    Rm = r or max(limb.radius(a * span, along + b * half_along) for a in (-0.8, -0.4, 0, 0.4, 0.8) for b in (-0.7, 0, 0.7))

    def f(u, v):
        ang = u * math.tau
        k = (abs(math.cos(ang)) ** square + abs(math.sin(ang)) ** square) ** (-1 / square)
        r = v * k
        return limb.at(r * math.cos(ang) * half_across / R, along + r * math.sin(ang) * half_along, base + proud * (1 - v ** flat) - (0.004 if v == 1 else 0), Rm)

    grid(name, rows, cols, lambda u, v: f(u, 1 - v), joint_name, colour, wrap=True)
    return Rm


def build_helmet():
    lo = Vector((min(v.co[k] for v in HEAD.data.vertices) for k in range(3)))
    hi = Vector((max(v.co[k] for v in HEAD.data.vertices) for k in range(3)))
    eye = joint('LeftEye').z
    R = Vector(((hi.x - lo.x) / 2 + 0.024, 0.133, 0.118))
    C = Vector((0, hi.y - R.y + 0.036, hi.z + 0.03 - R.z))
    # the rim: just over the brows in front, over the tops of the ears, lower at the nape
    rim_no = Vector((0, 0.3, 1)).normalized()
    rim_co = Vector((0, C.y, eye - 0.004))
    E = Matrix.Translation(C) @ Matrix.Diagonal((*R, 1))

    def dome(scale, segs, rings, lift=0.0):
        bm = bmesh.new()
        bmesh.ops.create_uvsphere(bm, u_segments=segs, v_segments=rings, radius=1, matrix=E @ Matrix.Diagonal((scale, scale, scale, 1)))
        bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=rim_co + rim_no * lift, plane_no=rim_no, clear_inner=True)
        return bm

    def on(d):
        d = Vector(d).normalized()
        p = C + Vector((d.x * R.x, d.y * R.y, d.z * R.z))
        n = Vector((d.x / R.x, d.y / R.y, d.z / R.z)).normalized()
        return p, n

    shell = new_object('helmet_raw', dome(1, 32, 16))
    m = shell.modifiers.new('solid', 'SOLIDIFY')
    m.thickness = 0.013
    m.offset = -1
    # vent holes: two at the front beside the emblem, then pairs over the top and down the back
    cutters = bmesh.new()
    for d in ((0.36, -0.74, 0.5), (0.3, -0.25, 0.92), (0.33, 0.42, 0.84), (0.4, 0.86, 0.36)):
        for s in (1, -1):
            p, n = on((d[0] * s, d[1], d[2]))
            bmesh.ops.create_cone(cutters, cap_ends=True, segments=10, radius1=0.0095, radius2=0.0095, depth=0.07, matrix=Matrix.Translation(p) @ n.to_track_quat('Z', 'Y').to_matrix().to_4x4())
    cut = new_object('helmet_cut', cutters)
    cutters.free()
    m = shell.modifiers.new('vents', 'BOOLEAN')
    m.operation = 'DIFFERENCE'
    m.solver = 'EXACT'
    m.object = cut
    bm = bmesh.new()
    bm.from_mesh(shell.evaluated_get(bpy.context.evaluated_depsgraph_get()).data)
    bpy.data.objects.remove(shell)
    bpy.data.objects.remove(cut)
    # the inside wall goes (the liner stands there); the rim and the holes' walls stay
    inv = E.inverted()
    inner = [f for f in bm.faces if all((inv @ v.co).length < 0.955 for v in f.verts)]
    bmesh.ops.delete(bm, geom=inner, context='FACES')
    gear('helmet', bm, 'Head', SHELL)
    gear('helmet_liner', dome(0.9, 16, 8, 0.004), 'Head', LINER)
    # the emblem: three small red discs at the front
    p0, n0 = on((0, -0.8, 0.6))
    ex = Vector((1, 0, 0))
    ey = n0.cross(ex)
    bm = bmesh.new()
    for i in range(3):
        a = i / 3 * math.tau + math.pi / 2
        p, n = on(p0 + (ex * math.cos(a) + ey * math.sin(a)) * 0.0085 - C)
        p, n = on(((p.x - C.x) / R.x, (p.y - C.y) / R.y, (p.z - C.z) / R.z))
        bmesh.ops.create_circle(bm, cap_ends=True, segments=10, radius=0.0062, matrix=Matrix.Translation(p + n * 0.0012) @ n.to_track_quat('Z', 'Y').to_matrix().to_4x4())
    gear('helmet_emblem', bm, 'Head', RED)
    print('helmet: top', round(C.z + R.z, 3), 'head top', round(hi.z, 3), 'rim front', round(rim_co.z + rim_no.y / rim_no.z * R.y, 3), 'eye', round(eye, 3))


def build_gear():
    top_bvh, legs_bvh, body_bvh = bvh_of(top), bvh_of(LEGS), bvh_of(BODY)
    build_helmet()
    back = Vector((0, 1, 0))
    for side in ('Left', 'Right'):
        s, e, w = joint(side + 'Arm'), joint(side + 'ForeArm'), joint(side + 'Hand')
        # elbow guard: a padded sleeve (painted by the step), a pad and a hard cap over the point of
        # the elbow (it faces back), a strap above and one below
        arm = Limb(top_bvh, e, w - e, back)
        shield(f'elbow_pad_{side}', arm, 0.012, 0.062, 0.082, 0.009, side + 'ForeArm', PAD, square=3.2, rows=3, cols=12, flat=4)
        shield(f'elbow_cap_{side}', arm, 0.014, 0.043, 0.06, 0.017, side + 'ForeArm', HARD, base=0.006)
        strap(f'elbow_strap_a_{side}', Limb(top_bvh, e, s - e, back), 0.082, 0.03, side + 'Arm')
        strap(f'elbow_strap_b_{side}', arm, 0.088, 0.03, side + 'ForeArm')
        # knee pad: the same, bigger, on the front of the knee, three rivets down the outer edge
        k, a = joint(side + 'Leg'), joint(side + 'Foot')
        leg = Limb(legs_bvh, k, a - k, Vector((0, -1, 0)))
        shield(f'knee_pad_{side}', leg, 0.012, 0.074, 0.092, 0.011, side + 'Leg', PAD, square=3.2, rows=3, cols=12, flat=4)
        shield(f'knee_cap_{side}', leg, 0.016, 0.052, 0.07, 0.026, side + 'Leg', HARD, base=0.008)
        strap(f'knee_strap_a_{side}', leg, -0.058, 0.034, side + 'UpLeg')
        strap(f'knee_strap_b_{side}', leg, 0.094, 0.034, side + 'Leg')
        out = 1 if side == 'Left' else -1
        R = leg.mean_radius(0.016)
        for i in (-1, 0, 1):
            spot = Limb(legs_bvh, k, a - k, leg.at(out * leg.side.x / abs(leg.side.x) * 0.028 / R, 0.016, 0) - k)
            shield(f'knee_rivet_{side}_{i}', spot, 0.016 + i * 0.03, 0.0045, 0.0045, 0.0012, side + 'Leg', RIVET, base=0.0265, square=2, rows=1, cols=6)
    # a black sports watch on the left wrist, over the end of the sleeve; its face on the back of the wrist
    e, w = joint('LeftForeArm'), joint('LeftHand')
    wrist = Limb(top_bvh, w, w - e, Vector((1, 0, 0)))
    al = max((v.co - w).dot(wrist.axis) for v in top.data.vertices if v.co.x > 0.3) - 0.02  # 2 cm up from the cuff's edge
    strap('watch_band', wrist, al, 0.02, 'LeftForeArm', STRAP, lift=0.0035, n=14)
    rw = shield('watch', wrist, al, 0.02, 0.021, 0.006, 'LeftForeArm', HARD, base=0.002, square=4, rows=3, cols=12, flat=6)
    shield('watch_face', wrist, al, 0.013, 0.014, 0.0004, 'LeftForeArm', SCREEN, base=0.0084, square=5, rows=1, cols=8, r=rw)
    # a ring on the left ring finger
    a, b = joint('LeftHandRing1'), joint('LeftHandRing2')
    finger = Limb(body_bvh, a, b - a, Vector((1, 0, 0)))
    finger.last = finger.cap = 0.0095
    strap('ring', finger, (b - a).length * 0.45, 0.0045, 'LeftHandRing1', GOLD, lift=0.0016, n=10)


def export_gear():
    out = []
    tris = 0
    for ob, joint_name, colour in GEAR:
        me = ob.data
        pos = []
        for v in me.vertices:
            pos += q(v.co)
        idx = [i for p in me.polygons for i in p.vertices]
        tris += len(idx) // 3
        out.append({'name': ob.name[7:], 'joint': joint_name, 'color': list(colour), 'pos': pos, 'idx': idx})
    print('gear:', len(out), 'parts,', tris, 'triangles')
    return out


build_gear()
data = {'unit': 1e-4, 'uvUnit': 4096, 'top': export_top(top, top_weights), 'gear': export_gear()}

with open(OUT, 'w') as f:
    json.dump(data, f, separators=(',', ':'))
print('wrote', OUT)

if PREVIEW:
    TOP.hide_render = True
    for n in ('Wolf3D_Headwear', 'Wolf3D_Beard', 'Icosphere'):
        if n in bpy.data.objects:
            bpy.data.objects[n].hide_render = True
    sc = bpy.context.scene
    sc.render.engine = 'BLENDER_WORKBENCH'
    sc.display.shading.light = 'STUDIO'
    sc.display.shading.color_type = 'OBJECT'
    sc.display.shading.show_cavity = True
    sc.world = bpy.data.worlds.new('howlau_w')
    sc.world.color = (0.5, 0.55, 0.6)
    cam = bpy.data.objects.new('howlau_cam', bpy.data.cameras.new('howlau_cam'))
    sc.collection.objects.link(cam)
    sc.camera = cam
    cam.data.lens = 60
    sc.render.resolution_x, sc.render.resolution_y = 700, 900
    for name, az, el, dist, t in (('front', 0, 5, 3.2, (0, 0, 0.95)), ('back', 180, 5, 3.2, (0, 0, 0.95)), ('left', 90, 5, 3.2, (0, 0, 0.95)), ('q', 35, 12, 1.6, (0, 0, 1.4)), ('qb', 215, 12, 1.6, (0, 0, 1.4)), ('knee', 30, 5, 1.3, (0, 0, 0.5)), ('head', 40, 8, 0.8, (0, 0, 1.72)), ('headb', 150, 20, 0.8, (0, 0, 1.72)), ('arm', 140, 10, 0.9, (0.38, 0, 1.2))):
        az, el = math.radians(az), math.radians(el)
        t = Vector(t)
        cam.location = t + Vector((math.sin(az) * math.cos(el) * dist, -math.cos(az) * math.cos(el) * dist, math.sin(el) * dist))
        cam.rotation_euler = (t - cam.location).to_track_quat('-Z', 'Y').to_euler()
        sc.render.filepath = f'{PREVIEW}_{name}.png'
        bpy.ops.render.render(write_still=True)
