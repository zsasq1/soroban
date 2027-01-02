"""Значок сайта: фрагмент соробана крупно, посчитанный в Blender. Около двух с половиной минут на обе картинки.
uv venv --python 3.13 v && uv pip install --python v/bin/python bpy==5.3.1 pillow
v/bin/python tools/icon.py public — пишет icon-180, icon-192, icon-512 и icon-mask"""
import math, sys, tempfile
import bpy
from PIL import Image
from mathutils import Vector

WOOD, DARK, PINE, ROD, WALL = '#7F523A', '#3A2013', '#1D6246', '#C9A070', '#F1F4F6'
lin = lambda h: tuple((c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4) for c in (int(h[i:i + 2], 16) / 255 for i in (1, 3, 5))) + (1,)

R, H, FLAT, GAP = 1.0, .76, .34, .02   # радиус косточки, половина толщины, радиус торца, зазор
BEAM, DEEP = .15, .62                  # половина толщины планки и её глубина

def material(name, base, dark=None, rough=.35, coat=0., grain=0., scale=1., axis='X', bump=.0, tilt=(0, 0, 0)):
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; n, l = t.nodes, t.links
    b = n['Principled BSDF']; b.inputs['Roughness'].default_value = rough; b.inputs['Coat Weight'].default_value = coat; b.inputs['Coat Roughness'].default_value = .08
    b.inputs['Base Color'].default_value = lin(base)
    if not dark: return m
    # годовые слои: тонкие тёмные линии вдоль волокна, чуть волнистые; поверх них мелкие поры
    co = n.new('ShaderNodeTexCoord'); long = {'X': (.16, 1, 1), 'Z': (1, 1, .10)}[axis]
    def mapped(stretch, turn=(0, 0, 0)):
        m1 = n.new('ShaderNodeMapping'); m1.inputs['Rotation'].default_value = turn; l.new(co.outputs['Object'], m1.inputs['Vector'])
        m2 = n.new('ShaderNodeMapping'); m2.inputs['Scale'].default_value = stretch; m2.inputs['Location'].default_value = (.7, .35, 1.9); l.new(m1.outputs['Vector'], m2.inputs['Vector']); return m2.outputs['Vector']
    w = n.new('ShaderNodeTexWave'); w.wave_type, w.bands_direction, w.wave_profile = 'BANDS', 'Y', 'SAW'
    for k, v in (('Scale', scale), ('Distortion', 2.6), ('Detail', 2), ('Detail Scale', .9), ('Detail Roughness', .45)): w.inputs[k].default_value = v
    l.new(mapped(long, tilt), w.inputs['Vector'])
    f = n.new('ShaderNodeTexNoise'); f.inputs['Scale'].default_value = 46; f.inputs['Detail'].default_value = 3; l.new(mapped(tuple(s if s == 1 else .05 for s in long)), f.inputs['Vector'])
    big = n.new('ShaderNodeTexNoise'); big.inputs['Scale'].default_value = .9; l.new(mapped(long), big.inputs['Vector'])
    pw = n.new('ShaderNodeMath'); pw.operation = 'POWER'; pw.inputs[1].default_value = 2.6; l.new(w.outputs['Fac'], pw.inputs[0])
    def add(a, b, k): m = n.new('ShaderNodeMath'); m.operation = 'MULTIPLY_ADD'; m.inputs[1].default_value = k; l.new(b, m.inputs[0]); l.new(a, m.inputs[2]); return m.outputs[0]
    sm = add(add(pw.outputs[0], f.outputs['Fac'], .55), big.outputs['Fac'], .35)
    r = n.new('ShaderNodeValToRGB'); e = r.color_ramp.elements
    lo, hi = lin(dark), lin(base); far = tuple(hi[i] + (lo[i] - hi[i]) * grain for i in range(4))
    e[0].position, e[0].color, e[1].position, e[1].color = .42, hi, 1.55 / 1.9, far
    l.new(sm, r.inputs['Fac']); l.new(r.outputs['Color'], b.inputs['Base Color'])
    if bump: bp = n.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = bump; bp.inputs['Distance'].default_value = .01; l.new(f.outputs['Fac'], bp.inputs['Height']); l.new(bp.outputs['Normal'], b.inputs['Normal'])
    return m

def rounded(points, r, k=10):
    """скруглить углы ломаной (радиус, высота)"""
    out = [points[0]]
    for a, b, c in zip(points, points[1:], points[2:]):
        a, b, c = Vector(a), Vector(b), Vector(c); u, v = (a - b).normalized(), (c - b).normalized(); d = min(r, (a - b).length * .48, (c - b).length * .48)
        p, q = b + u * d, b + v * d
        for i in range(k + 1): s = i / k; out.append(tuple(p * (1 - s) ** 2 + b * 2 * s * (1 - s) + q * s * s))
    return out + [points[-1]]

def smooth(o, mat):
    o.data.materials.append(mat); o.data.polygons.foreach_set('use_smooth', [True] * len(o.data.polygons))

def bead(z, mat, turn):
    """два усечённых конуса основаниями друг к другу, в середине отверстие для спицы"""
    hole = .135
    prof = rounded([(hole, -H + .10), (hole, -H), (FLAT, -H), (R, 0), (FLAT, H), (hole, H), (hole, H - .10)], .055)
    prof[0], prof[-1] = (hole, -H + .10), (hole, H - .10)
    N = 192; v = [(p * math.cos(a), p * math.sin(a), y) for p, y in prof for a in (2 * math.pi * i / N for i in range(N))]
    fs = [(j * N + i, j * N + (i + 1) % N, (j + 1) * N + (i + 1) % N, (j + 1) * N + i) for j in range(len(prof) - 1) for i in range(N)]
    me = bpy.data.meshes.new('bead'); me.from_pydata(v, [], fs); me.update(); me.polygons.foreach_set('use_smooth', [True] * len(fs))
    o = bpy.data.objects.new('bead', me); bpy.context.collection.objects.link(o); o.location = (0, 0, z); o.rotation_euler = (0, 0, turn); me.materials.append(mat)

def bar(size, at, mat, bevel):
    bpy.ops.mesh.primitive_cube_add(size=1, location=at); o = bpy.context.object; o.scale = size; bpy.ops.object.transform_apply(location=False, scale=True)
    m = o.modifiers.new('b', 'BEVEL'); m.width = bevel; m.segments = 8; smooth(o, mat)

def light(at, look, size, power, color=(1, 1, 1), sy=None):
    d = bpy.data.lights.new('l', 'AREA'); d.energy, d.color, d.size = power, color, size
    if sy: d.shape, d.size_y = 'RECTANGLE', sy
    o = bpy.data.objects.new('l', d); bpy.context.collection.objects.link(o); o.location = at; o.rotation_euler = (Vector(look) - Vector(at)).to_track_quat('-Z', 'Y').to_euler(); return o

def scene(width):
    """width — сколько радиусов косточки помещается в ширину значка"""
    bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene
    wood = material('орех', WOOD, DARK, .32, .6, .5, 3.8, 'X', .10, (1.08, .12, 0)); pine = material('лак', PINE, '#0E3A28', .24, 1., .22, 3.2, 'X', .02, (1.15, .12, 0))
    beam = material('планка', '#64402C', '#25130A', .34, .5, .55, 3.4, 'X', .10, (.9, 0, .02)); rod = material('спица', ROD, '#8A6238', .42, .2, .5, 2.2, 'Z', .1)
    wall = material('стена', WALL, rough=.9); wall.node_tree.nodes['Principled BSDF'].inputs['Specular IOR Level'].default_value = .2
    far = 30
    bpy.ops.mesh.primitive_cylinder_add(radius=.115, depth=far, vertices=96); smooth(bpy.context.object, rod)
    bar((far, DEEP, BEAM * 2), (0, 0, 0), beam, .045)
    # белая метка на планке, как на соробане сайта
    bpy.ops.mesh.primitive_uv_sphere_add(segments=64, ring_count=32, radius=.075, location=(0, -DEEP / 2, 0)); bpy.context.object.scale = (1, .25, 1); smooth(bpy.context.object, material('метка', '#F4E9D6', rough=.3, coat=.6))
    z = BEAM + H + GAP; bead(z, wood, .35); bead(-z, pine, .85)
    # стена не отражается в лаке, иначе низ косточек белеет
    bpy.ops.mesh.primitive_plane_add(size=80, location=(0, 1.9, 0), rotation=(math.pi / 2, 0, 0)); o = bpy.context.object; o.data.materials.append(wall); o.visible_glossy = False
    # свет: большое окно сверху слева, узкая полоса справа для блика по ребру, слабая подсветка снизу
    light((-5.5, -6.5, 8), (0, 0, 0), 5, 1000, (1, .97, .93)); light((7, -3.5, 2.5), (0, 0, 0), 1.2, 190, (.93, .97, 1), 6); light((0, -9, -6), (0, 0, 0), 7, 130, (.95, .98, 1)).visible_glossy = False
    w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = lin('#E6ECF0')
    nt = w.node_tree; lp = nt.nodes.new('ShaderNodeLightPath'); mr = nt.nodes.new('ShaderNodeMapRange'); mr.inputs['To Min'].default_value = .8; mr.inputs['To Max'].default_value = .22
    nt.links.new(lp.outputs['Is Glossy Ray'], mr.inputs['Value']); nt.links.new(mr.outputs['Result'], nt.nodes['Background'].inputs[1])
    yaw, tilt, dist = math.radians(-18), math.radians(18), 17
    cam = bpy.data.cameras.new('c'); o = bpy.data.objects.new('c', cam); bpy.context.collection.objects.link(o)
    o.location = Vector((math.sin(yaw) * math.cos(tilt), -math.cos(yaw) * math.cos(tilt), math.sin(tilt))) * dist; o.rotation_euler = (-o.location).to_track_quat('-Z', 'Y').to_euler()
    cam.sensor_width = 36; cam.lens = 36 * dist / width; s.camera = o
    return s

def render(width, px=1024, samples=160):
    path = tempfile.mkdtemp() + '/icon.png'; s = scene(width); s.render.engine = 'CYCLES'; s.cycles.device = 'CPU'; s.render.threads_mode = 'FIXED'; s.render.threads = 6
    s.cycles.samples = samples; s.cycles.use_denoising = True; s.cycles.max_bounces = 6; s.cycles.seed = 3
    s.view_settings.view_transform = 'Khronos PBR Neutral'; s.render.resolution_x = s.render.resolution_y = px; s.render.image_settings.file_format = 'PNG'; s.render.image_settings.color_mode = 'RGB'; s.render.filepath = path
    bpy.ops.render.render(write_still=True); return Image.open(path).convert('RGB')

if __name__ == '__main__':
    out, *fast = sys.argv[1:]; q = dict(px=512, samples=16) if fast else {}
    main = render(3.6, **q)
    for n in (180, 192, 512): main.resize((n, n), Image.LANCZOS).save(f'{out}/icon-{n}.png', optimize=True)
    # Android сам вырезает круг из середины: всё важное держим в нём
    render(4.6, **q).resize((512, 512), Image.LANCZOS).save(f'{out}/icon-mask.png', optimize=True)
