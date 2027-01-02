"""Общие приёмы для картинок дорожки (tools/path.py): материалы, формы, свет, камера.
Форма задаётся числами, готовых моделей и текстур нет"""
import math, random, tempfile
import bpy, bmesh
import numpy as np
from mathutils import Matrix, Vector, noise
from PIL import Image

lin = lambda h: tuple((c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4) for c in (int(h[i:i + 2], 16) / 255 for i in (1, 3, 5))) + (1,)
TAU = math.tau
def mix(a, b, t): t = min(1, max(0, t)); a, b = (lin(x) if isinstance(x, str) else x for x in (a, b)); return tuple(p + (q - p) * t for p, q in zip(a, b))

# ---------- Материалы ----------
def _new(name, rough, coat=0., metal=0.):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Roughness'].default_value = rough; b.inputs['Coat Weight'].default_value = coat; b.inputs['Coat Roughness'].default_value = .12; b.inputs['Metallic'].default_value = metal
    return m, m.node_tree.nodes, m.node_tree.links, b

def _noise(n, l, src, scale, detail=4, stretch=(1, 1, 1), twist=0.):
    mp = n.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = stretch; l.new(src, mp.inputs['Vector'])
    t = n.new('ShaderNodeTexNoise'); t.inputs['Scale'].default_value = scale; t.inputs['Detail'].default_value = detail; t.inputs['Distortion'].default_value = twist
    l.new(mp.outputs['Vector'], t.inputs['Vector']); return t.outputs['Fac']

def _ramp(n, l, fac, stops):
    r = n.new('ShaderNodeValToRGB'); e = r.color_ramp.elements
    while len(e) < len(stops): e.new(.5)
    for x, (p, c) in zip(e, stops): x.position, x.color = p, lin(c) if isinstance(c, str) else c
    l.new(fac, r.inputs['Fac']); return r.outputs['Color']

def _bump(n, l, b, fac, strength, dist=.02):
    bp = n.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = strength; bp.inputs['Distance'].default_value = dist; l.new(fac, bp.inputs['Height']); l.new(bp.outputs['Normal'], b.inputs['Normal'])

def wood(axis='X', tone=0, scale=3.2, rough=.42, coat=.3, calm=False):
    """дерево с волокном вдоль оси; tone: 0 орех, 1 темнее, -1 светлее"""
    dark, mid, hi = {0: ('#4B2A1B', '#8F5D40', '#B98360'), 1: ('#2C170E', '#5C3926', '#7E5239'), -1: ('#8A5F3E', '#C4946A', '#DDB48A')}[tone]
    if calm: dark, hi = mix(dark, mid, .55), mix(mid, hi, .55)
    m, n, l, b = _new(f'wood{axis}{tone}', rough, coat); co = n.new('ShaderNodeTexCoord').outputs['Object']
    st = [1, 1, 1]; st['XYZ'.index(axis)] = .09
    a = _noise(n, l, co, scale, 3, st, 1.1); f = _noise(n, l, co, scale * 9, 2, [s if s == 1 else .03 for s in st])
    mx = n.new('ShaderNodeMath'); mx.operation = 'MULTIPLY_ADD'; mx.inputs[1].default_value = .4; l.new(f, mx.inputs[0]); l.new(a, mx.inputs[2])
    l.new(_ramp(n, l, mx.outputs[0], [(.50, dark), (.66, mid), (.84, hi)]), b.inputs['Base Color']); _bump(n, l, b, f, .18); return m

def plain(color, rough=.5, coat=0., metal=0., vary=None, scale=3., bump=0., fine=30., sheen=0., name='plain'):
    """ровный цвет; vary — второй цвет пятнами, bump — шероховатость"""
    m, n, l, b = _new(name, rough, coat, metal); b.inputs['Base Color'].default_value = lin(color); co = n.new('ShaderNodeTexCoord').outputs['Object']
    if vary: l.new(_ramp(n, l, _noise(n, l, co, scale), [(.36, vary), (.64, color)]), b.inputs['Base Color'])
    if bump: _bump(n, l, b, _noise(n, l, co, fine, 5), bump, .04)
    if sheen: b.inputs['Sheen Weight'].default_value = sheen; b.inputs['Sheen Roughness'].default_value = .4
    return m

def painted(rough=.45, coat=.3, bump=0.):
    """цвет берётся из вершин сетки"""
    m, n, l, b = _new('painted', rough, coat); a = n.new('ShaderNodeVertexColor'); a.layer_name = 'c'; l.new(a.outputs['Color'], b.inputs['Base Color'])
    if bump: _bump(n, l, b, _noise(n, l, n.new('ShaderNodeTexCoord').outputs['Object'], 40), bump, .02)
    return m

def decal(img, rough=.4, coat=.4):
    """картинка PIL, положенная спереди: x и z предмета от −1 до 1"""
    path = tempfile.mkdtemp() + '/d.png'; img.save(path); m, n, l, b = _new('decal', rough, coat)
    co = n.new('ShaderNodeTexCoord').outputs['Object']; s = n.new('ShaderNodeSeparateXYZ'); l.new(co, s.inputs[0]); c = n.new('ShaderNodeCombineXYZ')
    for i, ax in enumerate('XZ'): k = n.new('ShaderNodeMath'); k.operation = 'MULTIPLY_ADD'; k.inputs[1].default_value = k.inputs[2].default_value = .5; l.new(s.outputs[ax], k.inputs[0]); l.new(k.outputs[0], c.inputs[i])
    t = n.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(path); t.extension = 'EXTEND'; l.new(c.outputs[0], t.inputs[0]); l.new(t.outputs['Color'], b.inputs['Base Color']); return m

def glow(color, power):
    m, n, l, b = _new('glow', .5); b.inputs['Base Color'].default_value = lin(color); b.inputs['Emission Color'].default_value = lin(color); b.inputs['Emission Strength'].default_value = power; return m

PINE, MINT, CREAM, ROD = '#1F6B4C', '#6FC29B', '#F0E4CF', '#C9A070'
lacquer = lambda c=PINE, **k: plain(c, .28, .8, name='lacquer', **k)
mint = lambda: plain('#63B58E', .34, .7, vary='#4FA27C', scale=1.6, name='mint')
turned = lambda tone=0: wood('X', tone, 1.9, .34, .6, True)  # точёные косточки: волокно крупнее и спокойнее
stone = lambda: plain('#7A7C7B', .85, vary='#4C4E4F', scale=2.2, bump=.7, fine=9, name='stone')
leaf = lambda: plain('#86D3AE', .55, vary='#3A8F69', scale=2.6, name='leaf')
moss = lambda: plain('#7F8B4E', .9, vary='#4C5B31', scale=4, name='moss')
paper = lambda c=CREAM: plain(c, .8, vary='#E3D3B6', scale=5, bump=.05, name='paper')
brass = lambda: plain('#C79A5B', .32, metal=.9, name='brass')
cloth = lambda c='#553629', d='#3B241B': plain(c, .95, vary=d, scale=16, bump=.55, fine=26, sheen=.5, name='cloth')
iron = lambda c='#2B5C49': plain(c, .48, .25, vary='#214A3A', scale=5, bump=.12, fine=50, name='iron')

# ---------- Формы ----------
LAST = []
def last(n=1):
    """последние созданные сетки"""
    return LAST[-n:]

def mesh(v, f, mat, sharp=35, colors=None):
    me = bpy.data.meshes.new('m'); me.from_pydata([tuple(map(float, p)) for p in v], [], [tuple(int(i) for i in q) for q in f]); me.validate(); me.update()
    me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    if sharp: me.set_sharp_from_angle(angle=math.radians(sharp))
    if colors is not None:
        a = me.color_attributes.new('c', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.array([lin(c) if isinstance(c, str) else (*c[:3], 1) for c in colors], dtype=np.float32).ravel())
    o = bpy.data.objects.new('m', me); bpy.context.collection.objects.link(o); me.materials.append(mat); LAST.append(o); return o

def made(fn, *a, **k):
    """что создала функция"""
    was = set(bpy.data.objects); fn(*a, **k); return [o for o in bpy.data.objects if o not in was]

def put(objs, at=(0, 0, 0), rot=(0, 0, 0), s=1.):
    """сдвинуть, повернуть (градусы) и увеличить всё вместе"""
    if not isinstance(objs, (list, tuple)): objs = [objs]
    bpy.context.view_layer.update(); r = Matrix.Rotation(math.radians(rot[2]), 4, 'Z') @ Matrix.Rotation(math.radians(rot[1]), 4, 'Y') @ Matrix.Rotation(math.radians(rot[0]), 4, 'X')
    m = Matrix.Translation(Vector(at)) @ r @ Matrix.Scale(s, 4)
    for o in objs: o.matrix_world = m @ o.matrix_world
    return objs

def soften(points, r, k=6):
    """скруглить углы ломаной"""
    out = [points[0]]
    for a, b, c in zip(points, points[1:], points[2:]):
        a, b, c = Vector(a), Vector(b), Vector(c); u, v = a - b, c - b
        if u.length < 1e-6 or v.length < 1e-6: out.append(tuple(b)); continue
        d = min(r, u.length * .48, v.length * .48); p, q = b + u.normalized() * d, b + v.normalized() * d
        for i in range(k + 1): s = i / k; out.append(tuple(p * (1 - s) ** 2 + b * 2 * s * (1 - s) + q * s * s))
    return out + [points[-1]]

def spline(points, k=14):
    """плавная кривая через точки"""
    p = [np.array(x, float) for x in points]; p = [2 * p[0] - p[1], *p, 2 * p[-1] - p[-2]]; out = []
    for a, b, c, d in zip(p, p[1:], p[2:], p[3:]):
        for i in range(k): t = i / k; out.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return out + [p[-2]]

def lathe(prof, mat, n=96, sharp=40, r=0., paint=None, wave=None):
    """тело вращения вокруг z: профиль — пары (радиус, высота). paint(i, угол) красит, wave(угол, i) множит радиус"""
    if r: prof = soften(prof, r)
    if paint: prof = [(a[0] + (b[0] - a[0]) * i / k, a[1] + (b[1] - a[1]) * i / k) for a, b in zip(prof, prof[1:]) for k in [max(1, int(math.hypot(b[0] - a[0], b[1] - a[1]) / .012))] for i in range(k)] + [prof[-1]]
    v, c = [], []
    for i, (p, z) in enumerate(prof):
        for j in range(n):
            a = TAU * j / n; q = p * (wave(a, i / (len(prof) - 1)) if wave else 1); v.append((q * math.cos(a), q * math.sin(a), z))
            if paint: c.append(paint(p, z, a))
    f = [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j) for i in range(len(prof) - 1) for j in range(n)]
    if prof[0][0] > 1e-4: f.append(tuple(reversed(range(n))))
    if prof[-1][0] > 1e-4: f.append(tuple((len(prof) - 1) * n + j for j in range(n)))
    return mesh(v, f, mat, sharp, c or None)

def poly(prof, n, mat, curl=0., k=8, turn=0., sharp=25):
    """гранёное тело: n граней, curl поднимает углы у широких мест (крыши)"""
    top = max(p for p, _ in prof); v = []; m = n * k
    for p, z in prof:
        for j in range(m):
            e = (j % k) / k; a0, a1 = TAU * (j // k) / n + turn, TAU * (j // k + 1) / n + turn; x, y = (math.cos(a0) * (1 - e) + math.cos(a1) * e) * p, (math.sin(a0) * (1 - e) + math.sin(a1) * e) * p
            v.append((x, y, z + curl * (abs(2 * e - 1) ** 2.6) * (p / top) ** 4))
    f = [(i * m + j, i * m + (j + 1) % m, (i + 1) * m + (j + 1) % m, (i + 1) * m + j) for i in range(len(prof) - 1) for j in range(m)]
    f += [tuple(reversed(range(m))), tuple((len(prof) - 1) * m + j for j in range(m))]
    return mesh(v, f, mat, sharp)

def sweep(points, section, mat, size=None, up=None, closed=False, sharp=40):
    """протянуть сечение вдоль кривой. size(t) — толщина, up — куда смотрит верх сечения"""
    p = [Vector(map(float, x)) for x in points]; n, m = len(p), len(section); v = []; side = None
    for i, q in enumerate(p):
        t = ((p[(i + 1) % n] - p[i - 1]) if closed else (p[min(i + 1, n - 1)] - p[max(i - 1, 0)])).normalized()
        if up: s = t.cross(Vector(up)).normalized(); w = s.cross(t)
        else:
            if side is None: side = t.orthogonal().normalized()
            s = (side - t * side.dot(t)).normalized(); w = s.cross(t); side = s
        k = size(i / (n - 1)) if size else 1
        v += [q + (s * x + w * y) * k for x, y in section]
    f = [(i * m + j, i * m + (j + 1) % m, ((i + 1) % n) * m + (j + 1) % m, ((i + 1) % n) * m + j) for i in range(n if closed else n - 1) for j in range(m)]
    if not closed: f += [tuple(reversed(range(m))), tuple((n - 1) * m + j for j in range(m))]
    return mesh(v, f, mat, sharp)

ring = lambda r, n=14: [(r * math.cos(TAU * i / n), r * math.sin(TAU * i / n)) for i in range(n)]
def tube(points, r, mat, size=None, closed=False, n=14): return sweep(points, ring(r, n), mat, size, closed=closed, sharp=60)
def rect(w, h, r=.04):
    c = [(w / 2, h / 2), (-w / 2, h / 2), (-w / 2, -h / 2), (w / 2, -h / 2)]; out = []
    for i, (x, y) in enumerate(c):
        for k in range(5): a = math.pi / 2 * (i + k / 4); out.append((x - math.copysign(r, x) + r * math.cos(a), y - math.copysign(r, y) + r * math.sin(a)))
    return out

def rope(points, r, mat, strands=3, twist=5.5, closed=False):
    """кручёный шнур"""
    p = [Vector(map(float, x)) for x in points]; n = len(p); out = []; side = None; run = 0; frames = []
    for i, q in enumerate(p):
        t = ((p[(i + 1) % n] - p[i - 1]) if closed else (p[min(i + 1, n - 1)] - p[max(i - 1, 0)])).normalized()
        if side is None: side = t.orthogonal().normalized()
        side = (side - t * side.dot(t)).normalized(); run += (q - p[i - 1]).length if i else 0; frames.append((q, side, side.cross(t), run))
    k = round(run * twist / (r * 20)) * TAU / run if closed else twist / (r * 3.2)
    for s in range(strands): a0 = TAU * s / strands; out.append(tube([q + (u * math.cos(a0 + d * k) + w * math.sin(a0 + d * k)) * r * .52 for q, u, w, d in frames], r * .58, mat, closed=closed, n=9))
    return out

def box(size, at, mat, bevel=.04, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1); o = bpy.context.object; o.scale = size; bpy.ops.object.transform_apply(location=False, scale=True)
    o.data.materials.append(mat); o.data.polygons.foreach_set('use_smooth', [True] * len(o.data.polygons))
    m = o.modifiers.new('b', 'BEVEL'); m.width = bevel; m.segments = 4; m.harden_normals = True; put(o, at, rot); return o

def ball(r, at, mat, squash=(1, 1, 1), sub=4):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=sub, radius=r); o = bpy.context.object; o.scale = squash; bpy.ops.object.transform_apply(location=False, scale=True)
    o.data.materials.append(mat); o.data.polygons.foreach_set('use_smooth', [True] * len(o.data.polygons)); o.location = at; return o

def rock(r, at, mat, squash=(1, .8, .75), seed=1, points=26, edge=.07):
    """камень: выпуклая оболочка случайных точек со сбитыми рёбрами, низ утоплен в землю"""
    rnd = random.Random(seed); bm = bmesh.new()
    for i in range(points): z = 1 - 2 * (i + .5) / points; a = i * 2.39996 + rnd.random() * .9; q = math.sqrt(1 - z * z); k = r * (.86 + rnd.random() * .28); bm.verts.new((q * math.cos(a) * k * squash[0], q * math.sin(a) * k * squash[1], z * k * squash[2]))
    h = bmesh.ops.convex_hull(bm, input=bm.verts); bmesh.ops.delete(bm, geom=[g for g in h['geom_interior'] if isinstance(g, bmesh.types.BMVert)], context='VERTS')
    bmesh.ops.bevel(bm, geom=[*bm.edges, *bm.verts], offset=edge * r, segments=3, profile=.6, affect='EDGES')
    bmesh.ops.triangulate(bm, faces=bm.faces); bmesh.ops.subdivide_edges(bm, edges=bm.edges, cuts=2, use_grid_fill=True)
    for v in bm.verts: v.co += v.co.normalized() * r * .07 * noise.noise(v.co * 2.6 / r + Vector((seed * 3.1, 0, 0)))
    me = bpy.data.meshes.new('rock'); bm.to_mesh(me); bm.free(); me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); o = bpy.data.objects.new('rock', me); bpy.context.collection.objects.link(o); me.materials.append(mat); o.location = at; return o

def crumbs(spots, mat, size=(.05, .09), seed=1, squash=.75):
    """много мелких комочков одной сеткой: листва, мох"""
    rnd = random.Random(seed); bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=1, radius=1); bv = np.array([v.co[:] for v in bm.verts]); bf = np.array([[v.index for v in f.verts] for f in bm.faces]); bm.free(); V, F = [], []
    for i, p in enumerate(spots):
        k = rnd.uniform(*size); q = np.array([rnd.uniform(.7, 1.25), rnd.uniform(.7, 1.25), squash * rnd.uniform(.8, 1.2)]); a = rnd.random() * TAU; c, s = math.cos(a), math.sin(a)
        w = bv * q * k; V.append(np.stack([w[:, 0] * c - w[:, 1] * s, w[:, 0] * s + w[:, 1] * c, w[:, 2]], 1) + np.array(p)); F.append(bf + i * len(bv))
    return mesh(np.concatenate(V), np.concatenate(F), mat, 0)

def pad(at, rx, rz, mat, seed=1, ry=None, n=420, size=(.045, .085)):
    """облачко листвы: приплюснутое сверху вниз"""
    rnd = random.Random(seed); ry = ry or rx * .8; out = []
    for i in range(n):
        z = 1 - 1.45 * (i + .5) / n; a = i * 2.39996; q = math.sqrt(max(0, 1 - z * z)); k = 1 + .16 * noise.noise(Vector((math.cos(a) * q * 2.2 + seed * 5, math.sin(a) * q * 2.2, z * 2))) + rnd.uniform(-.05, .05)
        out.append((at[0] + math.cos(a) * q * rx * k, at[1] + math.sin(a) * q * ry * k, at[2] + (z if z > 0 else z * .45) * rz * k))
    ball(1, at, mat, (rx * .9, ry * .9, rz * .72), 3); return crumbs(out, mat, size, seed)

def mossy(at, r, mat, seed=1, n=150, size=(.02, .05)):
    rnd = random.Random(seed); out = []
    for _ in range(n): a = rnd.random() * TAU; q = r * math.sqrt(rnd.random()); out.append((at[0] + math.cos(a) * q * 1.3, at[1] + math.sin(a) * q * .7, at[2] + .02 + .10 * max(0, 1 - q / r) * rnd.random()))
    return crumbs(out, mat, size, seed)

def bead(at=(0, 0, 0), mat=None, rot=(0, 0, 0), s=1., line=None):
    """косточка соробана: радиус 1, половина толщины .62, сквозное отверстие"""
    h, e, q = .62, .17, .36; prof = soften([(e, -h + .12), (e, -h), (q, -h), (1, 0), (q, h), (e, h), (e, h - .12)], .07); v = []; n = 128
    for p, z in prof: v += [(p * math.cos(TAU * j / n), p * math.sin(TAU * j / n), z) for j in range(n)]
    m = len(prof); o = [mesh(v, [(i * n + j, i * n + (j + 1) % n, ((i + 1) % m) * n + (j + 1) % n, ((i + 1) % m) * n + j) for i in range(m) for j in range(n)], mat or turned(), 0)]
    if line: o.append(tube([(.975 * math.cos(TAU * i / 96), .975 * math.sin(TAU * i / 96), 0) for i in range(96)], .034, line, closed=True, n=8))
    return put(o, at, rot, s)

def flower(fn, r, mat, lift=.02, heart=None):
    """цветок сакуры на поверхности fn(u, v, подъём) → точка: пять лепестков с вырезом"""
    V, F = [], []
    for p in range(5):
        a = TAU * p / 5 + math.pi / 2; b = len(V); rows = 7
        for i in range(rows + 1):
            t = i / rows; w = .36 * math.sin(math.pi * min(1, t * .9 + .06)) ** .7
            for j in range(9): s = j / 4 - 1; q = r * (.10 + t * .9 - (.16 * max(0, 1 - abs(s) * 2.2) * t ** 6)); x, y = q, s * w * r; V.append(fn(x * math.cos(a) - y * math.sin(a), x * math.sin(a) + y * math.cos(a), lift + .010 * (1 - s * s)))
        F += [(b + i * 9 + j, b + i * 9 + j + 1, b + (i + 1) * 9 + j + 1, b + (i + 1) * 9 + j) for i in range(rows) for j in range(8)]
    o = mesh(V, F, mat, 0); m = o.modifiers.new('s', 'SOLIDIFY'); m.thickness = .02; m.offset = 0
    if heart: crumbs([fn(r * .14 * math.cos(TAU * i / 7), r * .14 * math.sin(TAU * i / 7), lift + .02) for i in range(7)], heart, (r * .05, r * .07))

# ---------- Свет, камера, снимок ----------
def _light(at, size, power, color=(1, 1, 1), sy=None, shiny=True):
    d = bpy.data.lights.new('l', 'AREA'); d.energy, d.color, d.size = power, color, size
    if sy: d.shape, d.size_y = 'RECTANGLE', sy
    o = bpy.data.objects.new('l', d); bpy.context.collection.objects.link(o); o.location = at; o.rotation_euler = (-Vector(at)).to_track_quat('-Z', 'Y').to_euler(); o.visible_glossy = shiny; return o

def clear():
    bpy.ops.wm.read_factory_settings(use_empty=True); LAST.clear()

def shoot(px=480, samples=96, pitch=17, fill=.9, ground=True, threads=6, frame=None, lift=0.):
    """снимок на прозрачном фоне; предмет сам встаёт в кадр, тень уходит в прозрачность. frame — свой размер кадра вместо подбора"""
    s = bpy.context.scene; bpy.context.view_layer.update()
    if ground:
        for o in [o for o in bpy.data.objects if o.type == 'MESH']:
            w = np.array(o.matrix_world); a = np.empty(len(o.data.vertices) * 3, np.float32); o.data.vertices.foreach_get('co', a); q = a.reshape(-1, 3) @ w[:3, :3].T + w[:3, 3]
            if (q[:, 2] < 0).any(): q[:, 2] = np.maximum(q[:, 2], 0); i = np.linalg.inv(w); o.data.vertices.foreach_set('co', (q @ i[:3, :3].T + i[:3, 3]).astype(np.float32).ravel()); o.data.update()
    dg = bpy.context.evaluated_depsgraph_get(); pts = []
    for o in [o for o in bpy.data.objects if o.type == 'MESH']:
        e = o.evaluated_get(dg); me = e.to_mesh(); a = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', a); a = a.reshape(-1, 3); w = np.array(o.matrix_world); pts.append(a @ w[:3, :3].T + w[:3, 3]); e.to_mesh_clear()
    P = np.concatenate(pts); mid = (P.min(0) + P.max(0)) / 2; rad = float(np.linalg.norm(P - mid, axis=1).max())
    if ground:
        bpy.ops.mesh.primitive_plane_add(size=rad * 30, location=(0, 0, 0)); g = bpy.context.object; g.is_shadow_catcher = True; g.data.materials.append(plain('#808080', 1.))
    a = math.radians(pitch); back = np.array([0, -math.cos(a), math.sin(a)]); right = np.array([1., 0, 0]); up = np.cross(back, right); dist = rad * 9
    c = np.zeros(3) if frame else mid; D = P - c; depth = dist - D @ back; x, y = D @ right / depth, D @ up / depth
    lo, hi = np.array([x.min(), y.min()]), np.array([x.max(), y.max()]); span = frame / dist if frame else float((hi - lo).max()) / fill; m = np.zeros(2) if frame else (lo + hi) / 2
    cam = bpy.data.cameras.new('c'); o = bpy.data.objects.new('c', cam); bpy.context.collection.objects.link(o); o.location = c + back * dist; o.rotation_euler = Vector(back).to_track_quat('Z', 'Y').to_euler()
    cam.sensor_width = 36; cam.lens = 36 / span; cam.shift_x, cam.shift_y = m[0] / span, m[1] / span - lift; cam.clip_end = dist * 4; s.camera = o
    k = rad / 2.5
    for at, size, power, col, sy, shiny in [((-4.2, -5.2, 6.6), 3.2, 620, (1, .965, .92), None, True), ((5.6, 3.4, 4.2), 1.6, 560, (.92, .97, 1), 5, True), ((-5.5, 3.5, 2.4), 1.2, 210, (1, .95, .9), 5, True), ((3.5, -7, 1.6), 5, 120, (.96, .98, 1), None, False)]:
        l = _light(tuple(v * k for v in at), size * k, power * k * k, col, sy and sy * k, shiny); l.location = Vector(l.location) + Vector(mid)
    w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; bg = w.node_tree.nodes['Background']; bg.inputs[0].default_value = lin('#DDE6EA'); bg.inputs[1].default_value = .42
    s.render.engine = 'CYCLES'; s.cycles.device = 'CPU'; s.render.threads_mode = 'FIXED'; s.render.threads = threads; s.cycles.samples = samples; s.cycles.use_denoising = True; s.cycles.max_bounces = 6; s.cycles.seed = 3
    s.render.film_transparent = True; s.view_settings.view_transform = 'Khronos PBR Neutral'; s.render.resolution_x = s.render.resolution_y = px; s.render.image_settings.file_format = 'PNG'; s.render.image_settings.color_mode = 'RGBA'
    s.render.filepath = tempfile.mkdtemp() + '/a.png'; bpy.ops.render.render(write_still=True); return Image.open(s.render.filepath).convert('RGBA')

def finish(im, px, shade=.62):
    """уменьшить без каймы; тень слабее и растворяется задолго до края кадра"""
    a = np.asarray(im.convert('RGBa').resize((px, px), Image.LANCZOS).convert('RGBA'), np.float32).copy(); t = np.linspace(-1, 1, px); e = np.clip((1 - np.hypot(t[None, :], t[:, None] * .92)) / .42, 0, 1); e = e * e * (3 - 2 * e)
    body = np.clip((a[..., :3].max(-1) - 3) / 12, 0, 1); body = np.maximum(body, np.clip((a[..., 3] - 235) / 15, 0, 1)); a[..., 3] *= body + (1 - body) * e * shade
    return Image.fromarray(a.round().astype(np.uint8), 'RGBA')
