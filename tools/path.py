"""Предметы вдоль дорожки уроков и косточка, которая по ней прыгает. Всё нарисовано кодом в Blender, приёмы лежат в kit.py.
uv venv --python 3.13 v && uv pip install --python v/bin/python bpy==5.3.1 pillow
v/bin/python tools/path.py src/assets/path [имя …] [--draft] — около десяти секунд на предмет"""
import os, sys
from PIL import ImageDraw
from kit import *
from kit import _new as kit_new

THINGS = {}
def thing(fn): THINGS[fn.__name__] = fn; return fn
V = lambda *a: np.array(a, float)

# ---------- Соробан ----------
def column(at=(0, 0, 0), up=False, low=0, on=None, off=None, rod=None, beam=.13, h=.285, r=.46, top=True):
    """столбик на спице: планка на нуле. up — верхняя косточка у планки, low — сколько нижних поднято"""
    def one(z, m): q = made(bead, (0, 0, 0), m); put(q, s=1); [setattr(o, 'scale', (1, 1, h / (.62 * r))) for o in q]; put(q, (at[0], at[1], at[2] + z), (0, 0, 40 * z), r)
    off = off or turned(); on = on or mint(); t = h * 2
    if top: one(beam + h + (0 if up else t * .95), on if up else off)
    for i in range(4): one(-beam - h - t * i - (0 if i < low else t * .95), on if i < low else off)

@thing
def soroban():
    def body():
        fr, rod, w, g = wood('X', 0), brass(), wood('Z', 0), mint(); W, top, bot = 5.2, 1.12, -2.36; k = .30; h = .218
        for i in range(5):
            x = i - 2; column((x, 0, 0), low=3 if i == 2 else 0, on=g, h=h, r=.475)
            tube([(x, 0, bot), (x, 0, top)], .055, rod)
        for z in (top, bot): box((W + k * 2, .82, k), (0, 0, z + (k / 2 if z > 0 else -k / 2)), fr, .07)
        for x in (-1, 1): box((k, .86, top - bot + k * 2 + .04), (x * (W / 2 + k / 2), 0, (top + bot) / 2), w, .07)
        box((W, .56, .2), (0, 0, 0), fr, .03)
    put(made(body), (0, 0, 2.78), (-17, 0, 0))
    f = wood('Y', 1)
    for x in (-1.9, 1.9): box((.42, 2.0, .34), (x, .1, .17), f, .06); box((.42, .34, .62), (x, -.72, .3), f, .06)
    put([o for o in bpy.data.objects], (0, 0, 0), (0, 0, 27))

@thing
def rod():
    """один столбик на подставке: урок о косточках от 1 до 4"""
    column((0, 0, 3.2), low=1, h=.285, r=.5, beam=.10)
    tube([(0, 0, .2), (0, 0, 4.72)], .06, brass()); ball(.13, (0, 0, 4.76), wood('Z', 1)); lathe([(0, 3.1), (.44, 3.1), (.44, 3.3), (0, 3.3)], wood('X', 1), r=.05)
    lathe([(0, 0), (1.05, 0), (1.05, .16), (.9, .32), (.16, .36), (0, .36)], wood('X', 1), r=.06)

# ---------- Мешочек ----------
@thing
def pouch():
    axis = Vector((-.80, -.52, -.16)).normalized(); side = axis.cross(Vector((0, 0, 1))).normalized(); up = side.cross(axis); org = Vector((1.35, .75, 1.42))
    knots = [(0, .02), (.05, .55), (.28, 1.08), (.75, 1.42), (1.3, 1.46), (1.8, 1.24), (2.2, .86), (2.45, .60), (2.62, .60), (2.85, .84), (3.15, 1.06), (3.38, 1.14)]
    prof = spline([(t, r) for t, r in knots], 10); rnd = random.Random(4); ph = [rnd.random() * TAU for _ in range(6)]
    def at(t, a, lift=0.):
        i = min(len(prof) - 2, max(0, int(np.searchsorted([p[0] for p in prof], t)) - 1)); p, q = prof[i], prof[i + 1]; e = 0 if q[0] == p[0] else (t - p[0]) / (q[0] - p[0]); r = p[1] + (q[1] - p[1]) * e
        d = math.exp(-((t - 2.5) / .62) ** 2); r *= 1 + d * (.11 * math.cos(13 * a + ph[0] + .5 * math.sin(3 * a)) + .05 * math.cos(7 * a + ph[1])) + (.034 * math.sin(3 * a + t * 2.2 + ph[2]) + .022 * math.sin(6 * a - t * 3 + ph[3]) + .05 * noise.noise(Vector((math.cos(a) * 1.5, math.sin(a) * 1.5, t * 1.4)))) * min(1, t)
        fold = math.cos(13 * a + ph[0] + .5 * math.sin(3 * a)); r += .05 * fold * max(0, min(1, (t - .9) / 1.2)) * (t < 2.5)
        w = org + axis * t + (side * math.cos(a) + up * math.sin(a)) * (r + lift)
        if w.z < .34: w.z = .34 * math.exp((w.z - .34) / .34) if w.z > -3 else 0  # лежит на полу
        return w
    n, rows = 180, 110; ts = [3.38 * (i / rows) ** .9 for i in range(rows + 1)]; vs = [at(t, TAU * j / n) for t in ts for j in range(n)]
    f = [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j) for i in range(rows) for j in range(n)]; f.append(tuple(range(n)))
    c = cloth(); o = mesh(vs, f, c, 0); m = o.modifiers.new('s', 'SOLIDIFY'); m.thickness = .05; m.offset = 1
    tube([at(3.38, TAU * j / 120, .02) for j in range(120)], .055, c, closed=True)
    # внутри темно
    lathe([(0, 0), (.9, 0), (0, .02)], plain('#120A06', 1.)); put(last(), tuple(org + axis * 2.35), (0, 0, 0))
    g = mint(); cord = cloth('#63B58E', '#3F9A74')
    for t in (2.48, 2.62): rope([at(t, TAU * j / 100, .07) for j in range(100)], .085, cord, closed=True)
    k0 = at(2.55, 1.15, .14); ball(.16, k0, cord, (1, 1, .85)); ball(.12, k0 + Vector((.13, -.10, -.05)), cord)
    for dx, end, s in ((0, (.75, -1.75, .12), 1), (.16, (1.28, -1.55, .12), 2)):
        pts = spline([tuple(k0), tuple(k0 + Vector((.34 + dx, -.30, .02))), tuple(k0 + Vector((.72 + dx * 1.6, -.78, -.62))), (end[0] - .18, end[1] + .30, .50), end], 16); rope(pts, .07, cord)
        e = Vector(end); ball(.14, e, cord)
        r2 = random.Random(s); d = Vector((.55, -.75, 0)).normalized(); w = Vector((-d.y, d.x, 0))
        for i in range(34): u, z = r2.uniform(-1, 1), r2.random(); tube([e, e + d * .2 + w * u * .10 + Vector((0, 0, z * .09)), e + d * (.52 + r2.random() * .07) + w * u * .20 + Vector((0, 0, -.10 + z * .10))], .022, cord, n=6)
    petal = plain('#E9CBA6', .9, name='petal')
    for t0, a0, r in ((1.18, 2.72, .46), (.62, 2.02, .30), (1.72, 1.98, .24)):
        flower(lambda x, y, l, t0=t0, a0=a0: at(t0 + x, a0 + y / 1.4, l), r, petal, .03, plain('#8B5A3C', .9))
    w = turned(); bead((-2.35, -1.55, .40), g, (24, -16, 0), .56); bead((-1.42, -1.05, .44), w, (-14, 12, 30), .56); bead((-1.25, -2.05, .40), w, (20, 14, 0), .56)

# ---------- Деревья и камни ----------
def tree(at=(0, 0, 0), s=1., seed=1, kind=0):
    """бонсай: изогнутый ствол и облачка листвы"""
    bark, lf = plain('#6B4A35', .9, vary='#3A2418', scale=5, bump=.9, fine=14, name='bark'), leaf()
    def body():
        if kind == 0: trunk, pads = [(0, 0, -.1), (.10, 0, .35), (-.16, .02, .8), (.18, .04, 1.25), (.05, 0, 1.75), (.22, 0, 2.05)], [((.20, 0, 2.2), .78, .40), ((-.72, -.08, 1.52), .62, .30), ((.98, -.06, 1.40), .70, .32), ((.15, -.38, 1.72), .55, .28)]
        else: trunk, pads = [(0, 0, -.1), (-.18, 0, .3), (-.1, .02, .72), (.35, .04, 1.05), (.85, 0, 1.25), (1.15, 0, 1.55)], [((1.22, 0, 1.68), .72, .34), ((.30, -.05, 1.62), .62, .32), ((-.62, -.05, 1.22), .60, .28), ((1.72, -.1, 1.12), .52, .24)]
        t = spline(trunk, 14); tube(t, .17, bark, lambda e: 1.15 - .82 * e ** .8)
        for i, (p, rx, rz) in enumerate(pads):
            b = min(t[len(t) // 4:], key=lambda q: np.linalg.norm(q + V(0, 0, .25) - V(*p))); tube(spline([b, (b + V(*p)) / 2 + V(0, 0, -.10), V(*p) - V(0, 0, .04)], 8), .07, bark, lambda e: 1 - .5 * e); pad(p, rx, rz, lf, seed * 7 + i)
        for i in range(5): a = TAU * i / 5 + .3; tube(spline([(0, 0, .2), (math.cos(a) * .22, math.sin(a) * .18, .04), (math.cos(a) * .42, math.sin(a) * .34, -.06)], 6), .07, bark, lambda e: 1 - .6 * e)
    return put(made(body), at, (0, 0, 0), s)

@thing
def torii():
    w, z, d, st, ms = wood('X', 0), wood('Z', 0), wood('X', 1), stone(), moss()
    for x in (-1, 1):
        tube([(x * 1.52, 0, 0), (x * 1.36, 0, 3.75)], .215, z, lambda e: 1.06 - .12 * e, n=40); lathe([(0, 0), (.36, 0), (.33, .34), (.25, .40), (0, .40)], st, r=.04); put(last(), (x * 1.52, 0, 0))
    arch = lambda a, b, z0, up: [(x, 0, z0 + up * abs(x / b) ** 2.5) for x in np.linspace(a, b, 60)]
    sweep(arch(-2.45, 2.45, 3.86, .34), rect(.46, .24, .03), d, up=(0, 0, 1)); sweep(arch(-2.72, 2.72, 4.10, .46), rect(.66, .20, .03), w, up=(0, 0, 1)); sweep(arch(-2.80, 2.80, 4.25, .50), rect(.82, .09, .03), d, up=(0, 0, 1))
    box((4.1, .26, .30), (0, 0, 2.86), w, .03); box((.30, .22, .78), (0, 0, 3.38), z, .03)
    for x in (-1, 1): box((.16, .34, .12), (x * 1.76, 0, 3.06), d, .02)
    put(list(bpy.data.objects), rot=(0, 0, -16))
    rock(.72, (.35, -.95, .36), st, (1.15, .8, .95), 3); rock(.62, (1.55, -1.25, .22), st, (1.3, .8, .7), 5); rock(.42, (-.55, -1.1, .15), st, (1.3, .8, .75), 8); rock(.36, (2.35, -.9, .12), st, (1.1, .8, .8), 9); rock(.34, (-1.75, -.55, .12), st, (1.2, .8, .8), 12); rock(.24, (-2.2, -.5, .08), st, (1.2, .8, .8), 14)
    for i, (x, y, r) in enumerate([(-1.3, -.6, .5), (.1, -1.45, .35), (1.0, -1.6, .4), (2.2, -1.3, .4), (-.7, -1.3, .3)]): mossy((x, y, 0), r, ms, i + 1, 420, (.02, .045))
    tree((1.55, -1.15, .52), .92, 2)

@thing
def stones():
    """равновесие: камни один на другом"""
    a, b = plain('#8A8C8A', .7, vary='#6A6C6C', scale=1.6, bump=.25, fine=24, name='s1'), plain('#55585A', .7, vary='#3F4244', scale=1.8, bump=.25, fine=24, name='s2'); z = 0
    for i, (r, h, m, dx) in enumerate([(1.45, .44, b, 0), (1.05, .36, a, .10), (.74, .30, b, -.07), (.46, .24, a, .05)]): z += h; o = ball(r, (dx, 0, z), m, (1, .82, h / r), 5); o.rotation_euler = (0, math.radians((-2, 3, -4, 5)[i]), i * 1.3); z += h * .95
    ms = moss(); mossy((-1.2, -.7, 0), .5, ms, 2, 520, (.02, .045)); mossy((1.35, -.5, 0), .38, ms, 3, 330, (.02, .04)); lf = leaf()
    for a0, l in ((-58, 1.1), (-38, 1.55), (-18, 1.9), (4, 1.4)):  # росток рядом
        t = math.radians(a0); p = spline([(-1.45, -.35, 0), (-1.45 + math.sin(t) * l * .35, -.35, l * .55), (-1.45 + math.sin(t) * l, -.4, l * math.cos(t) * 1.05)], 12); sweep(p, [(x, y * .25) for x, y in ring(.10, 10)], lf, lambda e: max(.03, math.sin(math.pi * min(1, e * .93 + .07)) ** .8), up=(0, -1, 0))

# ---------- Чай ----------
@thing
def tea():
    i, w = iron(), wood('X', 0)
    def pot():
        body = [(0, 0), (.72, 0), (1.18, .28), (1.36, .78), (1.22, 1.25), (.80, 1.50), (.50, 1.55), (0, 1.55)]; lathe(body, i, r=.35)
        rnd = random.Random(1); dots = []
        prof = soften(body, .35)
        for k, z in enumerate((.62, .78, .94, 1.10)):
            r = next(a[0] + (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) for a, b in zip(prof[2:], prof[3:]) if a[1] <= z <= b[1] and b[1] > a[1]); dots += [(math.cos(TAU * (j + k % 2 / 2) / 34) * r, math.sin(TAU * (j + k % 2 / 2) / 34) * r, z) for j in range(34)]
        crumbs(dots, i, (.048, .05), squash=1); lathe([(0, 1.5), (.56, 1.5), (.56, 1.58), (.38, 1.70), (0, 1.74)], i, r=.05); ball(.13, (0, 0, 1.84), w)
        tube(spline([(1.1, 0, .72), (1.55, 0, .95), (1.78, 0, 1.35), (2.02, 0, 1.52)], 12), .2, i, lambda e: 1.25 - .72 * e, n=28)
        for x in (-1, 1): ball(.13, (x * .86, 0, 1.42), i)
        tube(spline([(-.88, 0, 1.45), (-.98, 0, 2.1), (-.55, 0, 2.62), (0, 0, 2.76), (.55, 0, 2.62), (.98, 0, 2.1), (.88, 0, 1.45)], 12), .062, i); sweep(spline([(-.55, 0, 2.62), (0, 0, 2.76), (.55, 0, 2.62)], 12), ring(.115, 20), w)
    put(made(pot), (.35, .5, .16), (0, 0, -158))
    lathe([(0, 0), (.36, 0), (.40, .10), (.56, .42), (.60, .84), (.55, .84), (.50, .40), (.3, .16), (0, .14)], plain('#E9DCC4', .35, .6, vary='#CDB491', scale=2.4, name='clay'), r=.05); lathe([(0, .68), (.56, .68), (0, .69)], plain('#7FA650', .1, .9, name='tea')); put(last(2), (1.72, -1.12, .16))
    box((4.9, 3.3, .16), (.15, -.25, .08), wood('X', 1), .05)

# ---------- Дарума ----------
def brush(d, pts, w0, w1, fill):
    """мазок: круглая кисть, к концу тоньше"""
    p = spline([V(x, y) for x, y in pts], 40)
    for i, (x, y) in enumerate(p): w = (w0 + (w1 - w0) * i / len(p)) / 2; d.ellipse((x - w, y - w, x + w, y + w), fill=fill)

def face(two):
    """лицо дарумы; второй глаз рисуют, когда цель достигнута"""
    n = 1024; im = Image.new('RGB', (n, n), '#1F6B4C'); d = ImageDraw.Draw(im); X = lambda x: (x + 1) / 2 * n; Y = lambda y: (1 - y) / 2 * n; gold, ink = '#D9B36F', '#1C1410'
    E = lambda x, y, rx, ry, c: d.ellipse((X(x - rx), Y(y + ry), X(x + rx), Y(y - ry)), fill=c); B = lambda pts, a, b, c: brush(d, [(X(x), Y(y)) for x, y in pts], a, b, c)
    E(0, .28, .60, .45, gold); E(0, .28, .565, .415, '#F2DFC2')
    for s in (-1, 1):
        for k in range(4): B([(s * (.10 + k * .075), .50 + k * .015), (s * (.17 + k * .085), .60 - k * .008), (s * (.28 + k * .085), .615 - k * .035)], 46, 12, ink)
        E(s * .245, .31, .150, .140, ink); E(s * .245, .31, .130, .120, '#FFFDF8')
        if two or s < 0: E(s * .232, .31, .066, .070, ink); E(s * .232 - .02, .335, .016, .016, '#FFFDF8')
        for k in range(3): B([(s * (.12 + k * .11), .085 - k * .02), (s * (.18 + k * .11), .015 - k * .01), (s * (.29 + k * .10), .005 + k * .02)], 34, 8, ink)
        for k in range(3): B([(s * (.44 + k * .03), -.22 - k * .13), (s * (.66 + k * .02), -.15 - k * .11), (s * (.92), -.26 - k * .09)], 22, 12, gold)
    E(0, .165, .052, .034, '#DDB88F'); B([(-.085, .005), (0, -.012), (.085, .005)], 20, 20, '#A5533D')
    for k in range(4): x = (k - 1.5) * .12; B([(x, -.28), (x * 1.1, -.5), (x * 1.3, -.74)], 24, 12, gold)
    return im
def daruma_(two):
    b = lathe([(0, -.90), (.45, -.90), (.80, -.72), (.985, -.25), (.93, .25), (.72, .66), (.42, .88), (.15, .96), (0, .97)], decal(face(two), .34, .7), 160, 0, .5); put(b, (0, 0, 1.3), (-4, 0, 0), 1.4)
    lathe([(0, 0), (1.15, 0), (1.2, .1), (1.1, .2), (0, .2)], wood('X', 1), r=.05); put(last(), (0, 0, -.13)); put(list(bpy.data.objects), rot=(0, 0, -14))
@thing
def daruma(): daruma_(False)
@thing
def wish(): daruma_(True)

# ---------- Фонари, домики ----------
@thing
def lantern():
    """каменный фонарь, внутри огонь"""
    s, t = stone(), math.pi / 6; lathe([(0, 0), (.3, 0), (0, .01)], s)
    poly([(1.15, 0), (1.15, .22), (.95, .40)], 6, s, turn=t); lathe([(.42, .38), (.36, .7), (.33, 1.15), (.40, 1.25), (.40, 1.37), (.33, 1.47), (.36, 1.9), (.44, 2.08)], s, r=.05); poly([(.5, 2.02), (.98, 2.36), (.98, 2.56)], 6, s, turn=t)
    poly([(.56, 2.56), (.56, 3.32)], 6, glow('#FFB95A', 2.6), turn=t)
    for i in range(6): a = TAU * i / 6 + t; box((.20, .20, .80), (math.cos(a) * .62, math.sin(a) * .62, 2.96), s, .03, (0, 0, math.degrees(a)))
    for z in (2.62, 3.30): poly([(.72, z - .07), (.72, z + .07)], 6, s, turn=t)
    for i in range(6): a = TAU * (i + .5) / 6 + t; box((.05, .05, .7), (math.cos(a) * .58, math.sin(a) * .58, 2.96), s, .01)
    poly([(.70, 3.30), (1.42, 3.36), (1.42, 3.46), (.95, 3.72), (.50, 3.96), (.26, 4.10)], 6, s, .26, turn=t); lathe([(0, 4.05), (.24, 4.08), (.16, 4.2), (.27, 4.42), (.2, 4.62), (.04, 4.82), (0, 4.84)], s, r=.06)
    ms = moss(); mossy((-.9, -.75, 0), .55, ms, 2, 520, (.02, .045)); mossy((1.0, -.7, 0), .4, ms, 5, 330, (.02, .04)); rock(.36, (1.35, -.35, .1), s, (1.2, .9, .8), 6); rock(.24, (-1.35, -.3, .08), s, (1.2, .9, .8), 7)

@thing
def andon():
    """бумажный светильник в деревянной раме"""
    w, z, p = wood('X', 1), wood('Z', 1), glow('#FFE0A6', 1.05); box((1.72, 1.72, 2.7), (0, 0, 1.95), p, .02)
    for x in (-1, 1):
        for y in (-1, 1): box((.16, .16, 3.5), (x * .92, y * .92, 1.75), z, .02)
        for h in (.56, 3.36): box((1.96, .14, .16), (0, x * .92, h), w, .02); box((.14, 1.96, .16), (x * .92, 0, h), w, .02)
        for h in (1.3, 2.0, 2.7): box((1.8, .05, .06), (0, x * .90, h), w, .01); box((.05, 1.8, .06), (x * .90, 0, h), w, .01)
        box((.05, .05, 2.7), (.0, x * .90, 1.95), z, .01); box((.05, .05, 2.7), (x * .90, .0, 1.95), z, .01)
    box((2.3, 2.3, .14), (0, 0, 3.52), w, .03); box((2.5, 2.5, .16), (0, 0, .2), w, .03); tube(spline([(-.8, 0, 3.55), (-.72, 0, 4.15), (0, 0, 4.42), (.72, 0, 4.15), (.8, 0, 3.55)], 12), .055, z); put(list(bpy.data.objects), rot=(0, 0, 32))

@thing
def pagoda():
    w, r, c = wood('Z', 0), lacquer('#24795A'), plain('#E8D8BC', .8); z = .34; box((3.5, 3.5, .2), (0, 0, .1), stone(), .04); box((3.1, 3.1, .16), (0, 0, .27), stone(), .04)
    for i in range(3):
        k = 1 - i * .17; a = 1.02 * k; h = .92 - i * .06; box((a * 2 - .1, a * 2 - .1, h), (0, 0, z + h / 2), c, .01)
        for x in (-1, -.33, .33, 1):
            for s in (-1, 1): box((.11, .11, h), (x * a, s * a, z + h / 2), w, .01); box((.11, .11, h), (s * a, x * a, z + h / 2), w, .01)
        for s in (-1, 1): box((a * .6, .04, h * .8), (0, s * a, z + h * .42), wood('Z', 1), .01); box((.04, a * .6, h * .8), (s * a, 0, z + h * .42), wood('Z', 1), .01)
        z += h; box((a * 2.5, a * 2.5, .1), (0, 0, z), w, .02); q = math.sqrt(2)
        poly([(a * 1.5 * q, z + .04), (1.78 * k * q, z + .07), (1.78 * k * q, z + .17), (1.25 * k * q, z + .36), (.80 * k * q, z + .62)] + ([(.10, z + 1.12)] if i == 2 else []), 4, r, .24, 12, math.pi / 4)
        for t in range(4): a4 = TAU * t / 4 + math.pi / 4; tube([(math.cos(a4) * p * k * q, math.sin(a4) * p * k * q, z + y + .24 * (p / 1.78) ** 4) for p, y in ((1.78, .165), (1.62, .205), (1.45, .27), (1.25, .355), (1.0, .48), (.80, .615))], .04, r)
        z += .56
    z += .5; g = brass(); tube([(0, 0, z), (0, 0, z + 1.3)], .035, g)
    for i in range(6): lathe([(0, -.03), (.17 - i * .016, -.03), (.17 - i * .016, .03), (0, .03)], g, 40, r=.02); put(last(), (0, 0, z + .28 + i * .15))
    ball(.075, (0, 0, z + 1.32), g); put(list(bpy.data.objects), rot=(0, 0, 28))

@thing
def bridge():
    w, d, st = wood('X', 0), wood('Y', 1), stone(); R, a1 = 3.1, .74; arc = lambda a, r, y: (math.sin(a) * r, y, math.cos(a) * r - R * math.cos(a1) + .12)
    for i in range(23): a = -a1 + 2 * a1 * i / 22; b = box((.19, 1.7, .09), (0, 0, 0), d, .02); b.rotation_euler = (0, a, 0); b.location = arc(a, R + .1, 0)
    L = np.linspace(-a1, a1, 50)
    for y in (-.86, .86):
        sweep([arc(a, R, y) for a in L], rect(.14, .30, .02), w, up=(0, 0, 1)); sweep([arc(a, R + .92, y) for a in L], rect(.12, .11, .02), w, up=(0, 0, 1)); sweep([arc(a, R + .56, y) for a in L], rect(.07, .07, .01), w, up=(0, 0, 1))
        for i in range(5):
            a = -a1 + 2 * a1 * i / 4; p, q = arc(a, R, y), arc(a, R + .92, y); tall = i in (0, 4); x = (p[0] + q[0]) / 2 if not tall else math.copysign(R * math.sin(a1) + .06, p[0]); top = q[2] + (.16 if tall else 0)
            tube([(x, y, p[2] - .2), (x, y, top)], .085 if tall else .055, wood('Z', 0), n=24)
            if tall: lathe([(0, 0), (.10, 0), (.10, .05), (.06, .08), (.12, .18), (.10, .28), (.02, .38), (0, .39)], lacquer(), 32, r=.03); put(last(), (x, y, top))
    put(list(bpy.data.objects), rot=(0, 0, -24)); ms = moss()
    for i, (x, y, r) in enumerate([(-2.35, -.35, .46), (2.3, -1.75, .5), (-1.55, -.55, .28), (1.55, -1.95, .3), (2.85, -1.1, .3)]): rock(r, (x, y, .1), st, (1.25, .9, .8), i + 21); mossy((x + .1, y - .3, 0), r * .9, ms, i, 300, (.02, .045))

@thing
def tansu():
    """комодик с ящиками, сверху косточка"""
    w, d, l, g = wood('X', 0), wood('Z', 1), wood('X', -1), brass(); box((3.0, 1.5, 2.7), (0, 0, 1.52), d, .05); box((3.2, 1.7, .16), (0, 0, 2.94), w, .04); box((3.1, 1.6, .2), (0, 0, .1), w, .04)
    for x, z, a, b in ((-.72, 2.42, 1.32, .68), (.72, 2.42, 1.32, .68), (0, 1.66, 2.76, .68), (-.94, .80, .88, .86), (.0, .80, .88, .86), (.94, .80, .88, .86)):
        box((a, .1, b), (x, -.76, z), l, .035); lathe([(0, 0), (.10, 0), (.10, .03), (0, .05)], g, 32); put(last(), (x, -.81, z + .05), (90, 0, 0)); tube([(x + math.cos(t) * .13, -.90, z + .03 + math.sin(t) * .13) for t in np.linspace(math.pi, TAU, 20)], .024, g, n=8)
    for x in (-1.42, 1.42):
        for z in (.36, 2.70): box((.22, .03, .22), (x * .985, -.775, z), g, .01)
    bead((-.55, -.1, 3.30), mint(), (0, 0, 0), .46); bead((.35, -.15, 3.33), None, (0, 24, 0), .46); put(list(bpy.data.objects), rot=(0, 0, -26))

# ---------- Растения ----------
@thing
def bonsai():
    p = lacquer('#215F47'); box((2.5, 1.55, .58), (0, 0, .47), p, .12); box((2.72, 1.76, .14), (0, 0, .80), p, .05)
    for x in (-.95, .95):
        for y in (-.5, .5): box((.3, .3, .2), (x, y, .1), p, .05)
    mossy((0, 0, .84), .92, moss(), 3, 900, (.03, .06)); rock(.26, (.78, -.2, .92), stone(), (1.2, .9, .8), 4); tree((-.45, 0, .9), 1.35, 5, 1)
    box((3.3, 2.1, .12), (0, 0, -.0), wood('X', 1), .04); put(list(bpy.data.objects), (0, 0, .06), (0, 0, -8))

@thing
def bamboo():
    g, lf, rnd = plain('#5FAE82', .4, .5, vary='#3E8A63', scale=1.4, name='bam'), leaf(), random.Random(3)
    for x, y, h, t in ((-.62, .1, 3.9, -3), (-.1, -.15, 4.7, 1), (.42, .15, 3.3, 5), (.85, -.05, 2.3, 9)):
        d = Vector((math.sin(math.radians(t)), 0, math.cos(math.radians(t)))); b = Vector((x, y, .5)); q, z = [], 0; r = .145
        while z < h: q += [(r, z), (r * .93, z + .05), (r * .93, z + .60), (r, z + .655)]; z += .66
        o = lathe([(0, 0), *q, (0, z)], g, 32, r=.012); put(o, tuple(b), (0, t, 0))
        for k in range(5 if h > 3 else 3):
            s = b + d * (h * (.52 + .48 * k / 4)); sd = -1 if k % 2 else 1; tip = s + Vector((sd * .5, rnd.uniform(-.3, .1), .22)); tube(spline([s, (s + tip) / 2 + Vector((0, 0, .06)), tip], 6), .022, g, n=8)
            for j in range(4): a = sd * (.35 + j * .42) + rnd.uniform(-.1, .1); e = Vector((math.sin(a) * .85, rnd.uniform(-.3, .2), math.cos(a) * .5 - .30)); u = s + (tip - s) * (.45 + j * .18); sweep(spline([u, u + e * .5 + Vector((0, 0, .07)), u + e], 7), [(c * .11, v * .012) for c, v in ring(1, 8)], lf, lambda t: max(.04, math.sin(math.pi * (t * .9 + .09)) ** .7), up=(0, -1, .4))
    box((2.7, 1.25, .62), (0, 0, .36), wood('X', 0), .05); box((2.5, 1.05, .1), (0, 0, .66), plain('#3A2A20', .95), .02); mossy((0, 0, .69), .85, moss(), 4, 700, (.025, .05)); box((2.86, 1.4, .1), (0, 0, .05), wood('X', 1), .03); put(list(bpy.data.objects), rot=(0, 0, 14))

@thing
def sakura():
    """ветка сакуры в вазе"""
    lathe([(0, 0), (.48, 0), (.82, .40), (.92, .95), (.66, 1.5), (.30, 1.82), (.28, 2.02), (.40, 2.18), (.33, 2.18), (.2, 2.0), (0, 1.9)], lacquer(), r=.14); bark = plain('#5A3C2C', .9, vary='#2F1D14', scale=5, bump=.8, fine=14); pk, hr, rnd = plain('#F3D9CC', .7, sheen=.3, name='pet'), plain('#C98A5B', .8), random.Random(2)
    main = spline([(0, 0, 1.8), (-.10, 0, 2.5), (.22, 0, 3.05), (.95, -.05, 3.5), (1.75, -.1, 3.72)], 14); tube(main, .075, bark, lambda e: 1.1 - .8 * e); b2 = spline([tuple(main[20]), (-.25, 0, 3.45), (-.85, -.1, 3.85), (-1.25, -.1, 4.35)], 12); tube(b2, .05, bark, lambda e: 1 - .7 * e); b3 = spline([tuple(main[34]), (.95, -.1, 4.0), (1.15, -.1, 4.5)], 10); tube(b3, .04, bark, lambda e: 1 - .6 * e)
    for line, n in ((main[24:], 8), (b2[8:], 7), (b3[6:], 4)):
        for i in range(n):
            p = Vector(line[int((i + .6) / n * (len(line) - 1))]) + Vector((rnd.uniform(-.12, .12), -.12, rnd.uniform(-.16, .18))); nrm = Vector((rnd.uniform(-.6, .6), -1, rnd.uniform(-.2, .7))).normalized(); u = nrm.cross(Vector((0, 0, 1))).normalized(); w = u.cross(nrm); t = rnd.random() * 2
            flower(lambda x, y, l: p + (u * math.cos(t) + w * math.sin(t)) * x + (w * math.cos(t) - u * math.sin(t)) * y + nrm * (l + (x * x + y * y) * .9), rnd.uniform(.22, .30), pk, .0, hr)
        ball(.07, tuple(Vector(line[-1]) + Vector((0, -.02, .03))), pk)
    lathe([(0, 0), (1.15, 0), (1.15, .12), (0, .12)], wood('X', 1), r=.04); put(last(), (0, 0, 0))

# ---------- Игры и игрушки ----------
@thing
def goban():
    """доска го: линии, чёрные и белые камни"""
    t, g = wood('X', -1, 2.2, .4, .3), plain('#3A2618', .8); box((3.8, 3.8, .62), (0, 0, .95), t, .05)
    for x in (-1, 1):
        for y in (-1, 1): lathe([(0, 0), (.16, 0), (.34, .30), (.38, .5), (.25, .66), (0, .66)], wood('Z', 0), 48, r=.08); put(last(), (x * 1.45, y * 1.45, 0))
    for i in range(9): c = (i - 4) * .42; box((3.38, .022, .008), (0, c, 1.262), g, .001); box((.022, 3.38, .008), (c, 0, 1.262), g, .001)
    a, b = lacquer('#1B5B42'), plain('#F4EBDA', .25, .7, name='shell')
    for m, cells in ((a, [(0, 0), (1, 0), (2, 1), (-1, -1), (-2, -3), (3, -2), (1, 3), (-3, 1)]), (b, [(0, 1), (1, 1), (0, -1), (1, -1), (-2, -1), (-1, 2), (3, 0), (2, -3)])):
        for x, y in cells: ball(.195, (x * .42, y * .42, 1.34), m, (1, 1, .42), 4)
    put(list(bpy.data.objects), rot=(0, 0, 33))

@thing
def kendama():
    w, g = turned(-1), lacquer('#24805D'); lathe([(0, 0), (.50, 0), (.56, .07), (.42, .28), (.24, .62), (.21, 1.3), (.27, 1.7), (.27, 2.02), (.20, 2.10), (.17, 2.5), (.10, 2.85), (.02, 3.12), (0, 3.13)], w, r=.05)
    def cross(): lathe([(0, -.78), (.28, -.78), (.50, -.82), (.53, -.74), (.34, -.50), (.22, -.28), (.24, 0), (.22, .24), (.30, .46), (.44, .66), (.42, .74), (.22, .70), (0, .68)], w, r=.05)
    put(made(cross), (0, 0, 1.86), (0, 90, 0)); ball(.74, (0, 0, 3.34), g, sub=5)
    for z in (3.34,): tube([(math.cos(TAU * i / 90) * .742, math.sin(TAU * i / 90) * .742, z) for i in range(90)], .035, plain('#F0E4CF', .4, .6), closed=True, n=8)
    rope(spline([(0, -.25, 1.72), (.5, -.55, 1.15), (1.15, -.5, .8), (1.35, -.1, 1.7), (1.15, 0, 2.6), (.74, 0, 3.2)], 14), .045, plain('#F0E4CF', .9)); put(list(bpy.data.objects), rot=(0, 0, 24))

@thing
def koma():
    """волчки: один стоит на ноже, другой лежит"""
    ring_ = ['#C4946A', '#24805D', '#C4946A', '#F0E4CF', '#24805D', '#7A4C33']
    def top(k): lathe([(0, -.95), (.05, -.92), (.16, -.60), (.42, -.44), (.95, -.12), (1.08, .06), (1.0, .20), (.55, .30), (.18, .36), (.11, .46), (.10, 1.05), (.13, 1.12), (0, 1.16)], painted(.3, .7), 128, r=.05, paint=lambda p, z, a: ring_[(min(5, int(p * 5.4)) + k) % 6] if z > -.1 else ('#A87650' if z > -.7 else '#5C3926'))
    put(made(top, 0), (-.75, .1, 1.08), (6, -9, 0), 1.15); put(made(top, 2), (1.35, -.75, .62), (66, 0, -38), .78)
    rope(spline([(-1.9, -1.1, .05), (-1.2, -1.45, .05), (-.4, -1.25, .05), (.1, -1.65, .05), (.8, -1.75, .05), (1.1, -1.45, .05)], 14), .05, cloth('#63B58E', '#3F9A74'))

def doll(hair, robe):
    """кокэси: лицо и узор кистью"""
    n = 1024; im = Image.new('RGB', (n, n), robe); d = ImageDraw.Draw(im); X = lambda x: (x + 1) / 2 * n; Y = lambda y: (1 - y) / 2 * n; B = lambda pts, a, b, c: brush(d, [(X(x), Y(y)) for x, y in pts], a, b, c)
    d.rectangle((0, 0, n, Y(.16)), fill='#EBCBA4'); d.rectangle((0, 0, n, Y(.80)), fill=hair); d.ellipse((X(-.31), Y(1.06), X(.31), Y(.60)), fill=hair)
    for s in (-1, 1): d.polygon([(X(s * .30), Y(.9)), (X(s * .55), Y(.9)), (X(s * .55), Y(.36)), (X(s * .34), Y(.44))], fill=hair); B([(s * .22, .475), (s * .145, .505), (s * .07, .475)], 11, 11, '#1C1410'); B([(s * .20, .565), (s * .14, .585), (s * .08, .575)], 8, 6, '#3A2418'); d.ellipse((X(s * .25 - .035), Y(.43), X(s * .25 + .035), Y(.385)), fill='#DDA585')
    B([(-.03, .385), (0, .375), (.03, .385)], 11, 11, '#A5533D')
    for z, c in ((.13, '#F0E4CF'), (-.90, '#F0E4CF'), (-.96, '#D9B36F')): d.rectangle((0, Y(z), n, Y(z - .035)), fill=c)
    for cx, cy, r in ((0, -.34, .15), (-.24, -.62, .085), (.25, -.66, .07), (.2, -.10, .06)):
        for p in range(5): a = TAU * p / 5 + math.pi / 2; x, y = cx + math.cos(a) * r * .6, cy + math.sin(a) * r * .6; d.ellipse((X(x - r * .42), Y(y + r * .42), X(x + r * .42), Y(y - r * .42)), fill='#F6E3D0')
        d.ellipse((X(cx - r * .2), Y(cy + r * .2), X(cx + r * .2), Y(cy - r * .2)), fill='#D9B36F')
    return im
@thing
def kokeshi():
    def one(img, h, s, x, y, a): put([lathe([(0, -1), (.36, -1), (.385, -.95), (.33, -.4), (.30, 0), (.27, .13), (.20, .17)] + [(.465 * math.cos(t), .565 + .42 * math.sin(t)) for t in np.linspace(-1.12, math.pi / 2, 40)], decal(img, .32, .7), 128, 60)], (x, y, h * s), (0, 0, a), s)
    one(doll('#1C1410', '#24795A'), 1, 1.9, -.62, .1, 8); one(doll('#2A1A12', '#8F5D40'), 1, 1.42, .78, -.35, -14)

@thing
def crane():
    """бумажный журавль"""
    def bird(c, d):
        m = painted(.75, 0, .03); q = {'n': (-.15, 0, .62), 's': (.0, 0, .0), 'L': (.05, -.34, .28), 'R': (.05, .34, .28), 'wl': (.35, -1.75, 1.30), 'wr': (.35, 1.75, 1.30), 'f': (-.45, 0, .30), 'b': (.5, 0, .30), 'h': (-1.15, 0, 1.45), 'k': (-1.52, 0, 1.16), 't': (1.45, 0, 1.55), 'hb': (-.98, 0, 1.30), 'nl': (-.38, -.10, .42), 'nr': (-.38, .10, .42), 'tl': (.45, -.10, .42), 'tr': (.45, .10, .42)}
        for i, (tri, k) in enumerate([('L wl f', 1), ('L b wl', .55), ('n f wl', .9), ('n wl b', .7), ('R f wr', .5), ('R wr b', .35), ('n wr f', 1), ('n b wr', .8), ('s L f', .6), ('s b L', .4), ('s f R', .5), ('s R b', .3), ('f nl h', .8), ('nl n h', 1), ('f h nr', .6), ('n nr h', .9), ('h k hb', .7), ('b t tl', .8), ('tl t n', 1), ('b tr t', .5), ('tr n t', .9)]):
            a = [q[x] for x in tri.split()]; o = mesh(a, [(0, 1, 2)], m, 0, [mix(d, c, k)] * 3); s = o.modifiers.new('s', 'SOLIDIFY'); s.thickness = .022; s.offset = 0
    put(made(bird, '#F4EADA', '#D9C6A6'), (-.55, .35, .05), (0, 0, 38), 1.25); put(made(bird, '#7CCBA3', '#2F8661'), (1.35, -1.0, .03), (0, 0, -32), .78)

# ---------- Вещи ----------
@thing
def fan():
    """веер на подставке: волны сэйгайха"""
    n, rows = 20, 34; a0, a1 = math.radians(12), math.radians(168); m = n * 2; vs, cs = [], []
    def col(a, r):
        k = (r - 1.05) / 1.75
        if k > .955 or k < .03: return lin('#D9B36F')
        if k < .30: return mix('#F0E4CF', '#F7EFE0', k * 3)
        row = (k - .30) / .218; i = math.floor(row); u = a * 7.0 + (i % 2) * .5; best = None
        for j in (i + 1, i, i - 1):
            uu = a * 7.0 + (j % 2) * .5; x = (uu - math.floor(uu) - .5) * 1.0; y = (row - j) * .5; d = math.hypot(x, y * .95)
            if y >= 0 and d < .56: best = d; break
        return lin('#1F6B4C') if best is None else (lin('#F0E4CF') if .44 < best < .56 or .20 < best < .30 else lin('#24795A'))
    sub = 7
    for i in range(rows * 6 + 1):
        r = 1.05 + 1.75 * i / (rows * 6)
        for j in range(m * sub + 1): a = a0 + (a1 - a0) * j / (m * sub); tri = abs((j / sub) % 2 - 1); vs.append((-math.cos(a) * r, (tri - .5) * .16 * r / 2.4, math.sin(a) * r)); cs.append(col(a, r))
    w = m * sub + 1; o = mesh(vs, [(i * w + j, i * w + j + 1, (i + 1) * w + j + 1, (i + 1) * w + j) for i in range(rows * 6) for j in range(w - 1)], painted(.75, 0), 20, cs); s = o.modifiers.new('s', 'SOLIDIFY'); s.thickness = .02
    for j in range(n + 1): a = a0 + (a1 - a0) * j / n; g = j in (0, n); L = 2.8 if g else 1.3; b = box((L + .35, .05 if g else .03, .15 if g else .09), (0, 0, 0), wood('X', 1 if g else -1), .012); put(b, (-math.cos(a) * (L - .35) / 2, -.05 if g else .02 * ((j % 2) * 2 - 1), math.sin(a) * (L - .35) / 2), (0, math.degrees(a) - 180, 0))
    ball(.10, (0, -.08, 0), brass()); put(list(bpy.data.objects), (0, .1, .62), (-10, 0, 0))
    d = wood('X', 1); box((2.5, .9, .18), (0, -.05, .09), d, .05)
    for x in (-.85, .85): box((.2, .7, .55), (x, 0, .40), d, .05); box((.2, .14, .35), (x, -.32, .75), d, .04)
    put(list(bpy.data.objects), rot=(0, 0, -16))

@thing
def wagasa():
    """зонт из бумаги: лежит раскрытый"""
    n = 36; vs, cs = [], []; rows = 60; sub = 6; w = n * sub
    for i in range(rows + 1):
        k = i / rows; r = .10 + 2.4 * k; z = -.95 * k ** 1.25
        for j in range(w): a = TAU * j / w; t = abs((j / sub) % 1 - .5) * 2; vs.append((math.cos(a) * r, math.sin(a) * r, z - .055 * (1 - t ** 2) * k)); cs.append(lin('#F0E4CF') if .52 < k < .70 else (lin('#1B5B42') if k > .97 or k < .1 else mix('#24805D', '#2F9068', (j // sub) % 2)))
    def body():
        o = mesh(vs, [(i * w + j, i * w + (j + 1) % w, (i + 1) * w + (j + 1) % w, (i + 1) * w + j) for i in range(rows) for j in range(w)], painted(.5, .35), 20, cs); s = o.modifiers.new('s', 'SOLIDIFY'); s.thickness = .025
        rb = wood('X', -1)
        for j in range(n): a = TAU * j / n; tube([(math.cos(a) * (.1 + 2.4 * k), math.sin(a) * (.1 + 2.4 * k), -.95 * k ** 1.25 - .05) for k in np.linspace(0, .99, 14)], .022, rb, n=6); tube([(math.cos(a) * 1.25, math.sin(a) * 1.25, -.47), (math.cos(a) * .12, math.sin(a) * .12, -1.15)], .016, rb, n=6)
        h = wood('Z', 0); tube([(0, 0, .18), (0, 0, -3.2)], .07, h); lathe([(0, .02), (.17, -.02), (.12, .16), (.05, .30), (0, .31)], wood('X', 1), 40, r=.03); tube([(0, 0, -2.5), (0, 0, -3.25)], .10, cloth('#63B58E', '#3F9A74')); lathe([(0, -1.28), (.16, -1.28), (.16, -1.06), (0, -1.06)], h, 40, r=.02)
    put(made(body), (-.4, 0, 1.92), (0, 0, 0)); o = list(bpy.data.objects); put(o, (.4, 0, -1.92)); put(o, (0, 0, 0), (52, 0, 0)); put(o, (0, 0, 0), (0, 0, -34)); bpy.context.view_layer.update(); low = min((x.matrix_world @ Vector(v.co)).z for x in o for v in x.data.vertices); put(o, (0, 0, -low))

@thing
def drum():
    """барабан тайко"""
    w, d = wood('X', 0), wood('X', 1)
    def body():
        lathe([(0, -1.25), (1.18, -1.25), (1.42, -.7), (1.50, 0), (1.42, .7), (1.18, 1.25), (0, 1.25)], wood('Z', 0), r=.25)
        for s in (-1, 1):
            lathe([(0, s * 1.27), (1.12, s * 1.27), (1.205, s * 1.22), (1.27, s * 1.02), (1.25, s * 1.0)], plain('#EFE1C6', .6, vary='#DCC7A2', scale=1.2), r=.04); crumbs([(math.cos(TAU * j / 30) * 1.285, math.sin(TAU * j / 30) * 1.285, s * 1.06) for j in range(30)], brass(), (.055, .056), squash=1)
            for r in (.42, .36): tube([(math.cos(TAU * j / 80) * r, math.sin(TAU * j / 80) * r, s * 1.275) for j in range(80)], .016, lacquer(), closed=True, n=6)
        for s in (-1, 1): tube([(math.cos(TAU * j / 30 ) * .2 + s * 1.5, math.sin(TAU * j / 30) * .2, 0) for j in range(30)], .035, brass(), closed=True)
    put(made(body), (0, 0, 2.02), (90, 0, 0))
    for y in (-.75, .75):
        for x in (-1, 1): o = box((.24, .22, 1.35), (x * 1.12, y, .62), wood('Z', 1), .04, (0, x * 22, 0))
        box((2.9, .26, .24), (0, y, .12), d, .05); box((1.9, .2, .2), (0, y, .52), d, .04)
    box((.24, 1.7, .2), (-1.1, 0, .30), wood('Y', 1), .04); box((.24, 1.7, .2), (1.1, 0, .30), wood('Y', 1), .04); put(list(bpy.data.objects), rot=(0, 0, 30)); s = wood('X', -1)
    for a, y in ((-14, -1.95), (4, -2.25)): put([tube([(-.95, 0, 0), (.95, 0, 0)], .085, s)], (.35, y, .09), (0, 0, a))

@thing
def ink():
    """тушь, кисть и круг энсо"""
    n = 1024; im = Image.new('RGB', (n, n), '#F3E9D6'); d = ImageDraw.Draw(im); rnd = random.Random(5)
    for k in range(46): r = 250 + rnd.uniform(-34, 34); a0 = math.radians(-60 + rnd.uniform(-6, 6)); L = math.radians(rnd.uniform(285, 328)); brush(d, [(n / 2 + math.cos(a0 + L * i / 24) * (r + i * .9), n / 2 + math.sin(a0 + L * i / 24) * (r - i * .6)) for i in range(25)], 15, 2, '#1E2A25')
    path = tempfile.mkdtemp() + '/e.png'; im.save(path); m, nn, l, b = kit_new('enso', .85); t = nn.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(path); uv = nn.new('ShaderNodeVertexColor'); uv.layer_name = 'c'; l.new(uv.outputs['Color'], t.inputs[0]); t.interpolation = 'Linear'; l.new(t.outputs['Color'], b.inputs['Base Color'])
    vs, cs = [], []; k = 40
    for i in range(k + 1):
        for j in range(k + 1): u, v = j / k, i / k; c = max(0, abs(v - .5) * 2 - .86) / .14; vs.append(((u - .5) * 2.9, (v - .5) * 3.4, .03 + .22 * c * c)); cs.append((u, v, 0))
    o = mesh(vs, [(i * (k + 1) + j, i * (k + 1) + j + 1, (i + 1) * (k + 1) + j + 1, (i + 1) * (k + 1) + j) for i in range(k) for j in range(k)], m, 0, cs); s = o.modifiers.new('s', 'SOLIDIFY'); s.thickness = .02
    for y in (-1, 1): tube([(-1.62, y * 1.72, .16), (1.62, y * 1.72, .16)], .13, wood('X', 1))
    put(list(bpy.data.objects), (-.35, .1, 0), (0, 0, 14)); st = plain('#3A4441', .5, .3, vary='#242B29', scale=3); box((1.25, 1.85, .34), (2.05, .25, .17), st, .09, (0, 0, -12)); lathe([(0, 0), (.42, 0), (.42, .02), (0, .02)], plain('#0B0F0D', .05, 1.), r=.008); put(last(), (2.10, .30, .335))
    def br(): tube([(0, 0, .55), (0, 0, 3.0)], .085, plain('#C79A62', .4, .5, vary='#A87650', scale=3)); lathe([(0, .0), (.03, .05), (.105, .28), (.10, .50), (.085, .58), (0, .58)], plain('#1A1512', .6), 40, r=.05); tube([(0, 0, .55), (0, 0, .72)], .10, lacquer()); ball(.09, (0, 0, 3.0), lacquer())
    o = made(br); put(o, rot=(0, 90, 0)); put(o, (-1.0, -2.25, .12), (0, 0, 10))

@thing
def matcha():
    """чаша и бамбуковый венчик"""
    def glaze(p, z, a): return mix('#1F6B4C', '#C9A878', (.50 + .10 * math.sin(a * 5) + .06 * math.sin(a * 11 + 1) - z) * 22 + .5)
    lathe([(0, 0), (.55, 0), (.55, .14), (.80, .22), (1.22, .62), (1.34, 1.18), (1.30, 1.42), (1.22, 1.42), (1.24, 1.15), (1.10, .66), (.6, .34), (0, .30)], painted(.3, .7), 160, r=.07, paint=glaze); lathe([(0, .9), (1.17, .9), (0, .905)], plain('#8FB25A', .5, name='tea')); rnd = random.Random(4); crumbs([(math.cos(a) * r, math.sin(a) * r, .905) for a, r in ((rnd.random() * TAU, rnd.random() ** .5 * 1.05) for _ in range(260))], plain('#A9C877', .5), (.015, .05), squash=.5); put(list(bpy.data.objects), (-.75, .25, 0))
    b = plain('#D9B483', .5, .3, vary='#C0935F', scale=2, name='bamb')
    def whisk():
        lathe([(0, 0), (.27, 0), (.27, .78), (0, .78)], b, 48, r=.03); tube([(math.cos(TAU * i / 50) * .285, math.sin(TAU * i / 50) * .285, .76) for i in range(50)], .035, cloth('#2F8661', '#1F6B4C'), closed=True, n=8)
        for j in range(54): a = TAU * j / 54; c, s = math.cos(a), math.sin(a); tube(spline([(c * .25, s * .25, .72), (c * .40, s * .40, 1.15), (c * .47, s * .47, 1.52), (c * .40, s * .40, 1.74), (c * .30, s * .30, 1.70)], 5), .014, b, n=5)
        for j in range(26): a = TAU * j / 26; c, s = math.cos(a), math.sin(a); tube([(c * .14, s * .14, .7), (c * .12, s * .12, 1.5)], .014, b, n=5)
    put(made(whisk), (1.35, -.35, 0))
    def scoop(): sweep(spline([(0, 0, 0), (1.2, 0, .02), (2.0, 0, .08), (2.35, 0, .26)], 10), rect(.13, .04, .015), b, lambda e: 1 + .7 * max(0, e - .8) * 5, up=(0, 0, 1))
    put(made(scoop), (-.75, -1.65, .03), (0, 0, 8))

@thing
def furin():
    """колокольчик на ветру"""
    w, z = wood('X', 1), wood('Z', 1); box((2.3, 1.2, .16), (0, 0, .08), w, .05); tube(spline([(-.85, 0, .1), (-.85, 0, 2.6), (-.70, 0, 3.55), (-.05, 0, 3.95), (.45, 0, 3.72)], 14), .085, z)
    tube([(.42, 0, 3.72), (.42, 0, 3.30)], .018, plain('#F0E4CF', .9), n=8); i = iron('#2E6650'); g = [(0, 3.36), (.16, 3.34), (.50, 3.12), (.62, 2.72), (.76, 2.34), (.69, 2.34), (.55, 2.7), (.42, 3.05), (0, 3.2)]; lathe(g, i, r=.07); put(last(), (.42, 0, 0)); tube([(.42 + math.cos(TAU * k / 30) * .09, 0, 3.42 + math.sin(TAU * k / 30) * .09) for k in range(30)], .028, i, closed=True, n=8)
    for zz in (2.48, 2.56): tube([(.42 + math.cos(TAU * k / 70) * (.735 if zz < 2.5 else .715), math.sin(TAU * k / 70) * (.735 if zz < 2.5 else .715), zz) for k in range(70)], .017, brass(), closed=True, n=6)
    tube([(.42, 0, 3.2), (.42, 0, 2.0)], .014, plain('#F0E4CF', .9), n=6); ball(.10, (.42, 0, 2.28), brass())
    vs = []; n = 24
    for k in range(n + 1): t = k / n; y = -.16 * math.sin(t * 2.6); vs += [(.10 + t * .10, y, 2.0 - t * 1.32), (.74 + t * .10, y, 2.0 - t * 1.32)]
    o = mesh(vs, [(2 * k, 2 * k + 1, 2 * k + 3, 2 * k + 2) for k in range(n)], paper(), 0); s = o.modifiers.new('s', 'SOLIDIFY'); s.thickness = .018; flower(lambda x, y, l: Vector((.50 + x, -.185 - l, 1.22 + y)), .25, plain('#6FC29B', .8), .01, brass()); put(list(bpy.data.objects), rot=(0, 0, 18))

@thing
def geta():
    """деревянные сандалии"""
    def one():
        v = [(math.copysign(abs(math.cos(a)) ** .62, math.cos(a)) * 1.5, math.copysign(abs(math.sin(a)) ** .62, math.sin(a)) * .68) for a in (TAU * i / 72 for i in range(72))]; vs = [(x * k, y * k, z) for z, k in ((.55, .96), (.58, 1), (.78, 1), (.82, .965)) for x, y in v]; m = 72
        mesh(vs, [(i * m + j, i * m + (j + 1) % m, (i + 1) * m + (j + 1) % m, (i + 1) * m + j) for i in range(3) for j in range(m)] + [tuple(reversed(range(m))), tuple(3 * m + j for j in range(m))], wood('X', -1, 2.4), 30)
        for x in (-.72, .62): box((.24, 1.28, .58), (x, 0, .29), wood('Y', -1), .03)
        c = cloth('#3C9A72', '#24795A')
        for s in (-1, 1): tube(spline([(.92, 0, .80), (.80, s * .10, 1.05), (.25, s * .46, 1.20), (-.35, s * .60, 1.02), (-.52, s * .58, .80)], 12), .085, c, lambda e: .8 + .5 * math.sin(math.pi * e))
        ball(.10, (.92, 0, .86), c)
    put(made(one), (-.25, .72, 0), (0, 0, 208)); put(made(one), (.25, -.85, 0), (0, 0, 196))

@thing
def scroll():
    """свиток с лентой: первый дан"""
    p, d, g = paper('#F3E9D6'), wood('X', 1), mint()
    def roll():
        vs, N = [], 150
        for k in range(N + 1): a = TAU * 3.2 * k / N; r = .20 + .36 * k / N; vs += [(-1.7, math.cos(a) * r, math.sin(a) * r), (1.7, math.cos(a) * r, math.sin(a) * r)]
        o = mesh(vs, [(2 * k, 2 * k + 1, 2 * k + 3, 2 * k + 2) for k in range(N)], p, 0); s = o.modifiers.new('s', 'SOLIDIFY'); s.thickness = .03
        for x in (-1, 1): put([lathe([(0, 0), (.12, 0), (.12, .22), (.19, .28), (.19, .42), (.08, .50), (0, .5)], d, 48, r=.03)], (x * 1.66, 0, 0), (0, x * 90, 0))
        for x in (-.16, .16): tube([(x, math.cos(TAU * k / 70) * .60, math.sin(TAU * k / 70) * .60) for k in range(70)], .05, g, closed=True, n=10)
        k0 = Vector((0, -.42, .46)); ball(.13, k0, g)
        for s in (-1, 1): tube(spline([k0, k0 + Vector((s * .42, -.10, .30)), k0 + Vector((s * .68, -.16, .02)), k0 + Vector((s * .34, -.10, -.14)), k0], 10), .055, g); tube(spline([k0, k0 + Vector((s * .18, -.22, -.28)), k0 + Vector((s * .34, -.30, -.66)), k0 + Vector((s * .50, -.52, -.90))], 10), .05, g)
    put(made(roll), (0, -.1, 1.02), (0, 0, 0))
    for x in (-1.15, 1.15): box((.24, 1.5, .26), (x, 0, .27), wood('Y', 1), .05); [box((.24, .24, .34), (x, y * .62, .50), wood('Y', 1), .05) for y in (-1, 1)]
    box((3.4, 1.7, .16), (0, 0, .08), wood('X', 0), .05); put(list(bpy.data.objects), rot=(0, 0, 24))

@thing
def fuji():
    """гора, к которой вела дорожка"""
    n, R = 190, 2.9; vs, cs = [], []; cols = [(.0, '#2A6B50'), (.16, '#3C6E5A'), (.34, '#5B6A6C'), (.62, '#6E7B80')]
    for i in range(n + 1):
        for j in range(n + 1):
            x, y = (j / n * 2 - 1) * R, (i / n * 2 - 1) * R; r = math.hypot(x, y) / R; a = math.atan2(y, x); h = 0
            if r < 1: t = max(r, .10); h = 2.9 * (1 - t) ** 1.85 / (.9 ** 1.85); rg = math.sin(a * 15 + 2.2 * noise.noise(Vector((math.cos(a) * 2, math.sin(a) * 2, r * 3)))) ; h += .055 * rg * math.sin(math.pi * min(1, r * 1.15)) + .06 * noise.noise(Vector((x * 2, y * 2, 3))) * (1 - r) * r * 4; h -= .10 * max(0, 1 - r / .09)
            k = h / 2.9; line = .56 + .10 * math.sin(a * 15 + 1) + .07 * noise.noise(Vector((x * 4, y * 4, 1))); c = mix(cols[0][1], cols[0][1], 0)
            for (p, u), (q, v) in zip(cols, cols[1:]):
                if k >= p: c = mix(u, v, (k - p) / (q - p))
            vs.append((x, y, .3 + h)); cs.append(mix(c, '#FBFAF6', (k - line) * 22 + .5))
    keep = [(i * (n + 1) + j, i * (n + 1) + j + 1, (i + 1) * (n + 1) + j + 1, (i + 1) * (n + 1) + j) for i in range(n) for j in range(n) if all(math.hypot(*vs[q][:2]) < R * .99 for q in (i * (n + 1) + j, (i + 1) * (n + 1) + j + 1))]
    mesh(vs, keep, painted(.85, 0, .15), 0, cs); lathe([(0, 0), (R + .12, 0), (R + .22, .10), (R + .22, .24), (R + .12, .32), (0, .32)], wood('X', 0, 2.2), 160, r=.05)
    cl, lf, rnd = plain('#F5F3EC', .9, sheen=.3, name='cloud'), leaf(), random.Random(7); put(lathe([(0, -.05), (.84, -.05), (.90, 0), (.84, .05), (0, .05)], plain('#E0A95C', .35, .6, name='sun'), 128, r=.02), (1.22, 1.0, 2.42), (90, 0, 0)); tube([(1.22, 1.0, .3), (1.22, 1.0, 1.7)], .05, brass(), n=10)
    for cx, cz, k in ((-1.45, 1.75, 1), (1.05, 1.35, .8)):
        for dx, dz, r in ((-.5, 0, .22), (-.16, .10, .32), (.22, .06, .28), (.56, -.02, .19)): ball(r * k, (cx + dx * k, -1.15 + abs(cx) * .25, cz + dz * k), cl, (1.15, .7, .82), 4)
    for _ in range(46):
        a = rnd.uniform(math.pi * 1.02, math.pi * 1.98); q = rnd.uniform(.80, .95) * R; h = rnd.uniform(.26, .46); z = .34
        for t in range(3): lathe([(0, 0), (.13 - t * .03, 0), (0, h * .55)], lf, 10, r=0); put(last(), (math.cos(a) * q, math.sin(a) * q, z + t * h * .24))

def jumper(out, draft):
    """косточка-фишка: один кувырок, 24 кадра в ряд; первый кадр — она стоит"""
    n, px = 24, 144; strip = Image.new('RGBA', (n * px, px))
    for i in range(n):
        clear(); bead((0, 0, 0), wood('X', 0, 1.9, .34, .6, True), (0, 0, 20), 1, plain('#7FD6AE', .35, .6, name='line')); a = math.radians(-9); axis = Vector((math.cos(.5), 0, math.sin(.5))); m = Matrix.Rotation(-TAU * i / n, 4, axis) @ Matrix.Rotation(-a, 4, 'Y'); bpy.context.view_layer.update()
        for o in bpy.data.objects: o.matrix_world = m @ o.matrix_world
        im = shoot(px=px if draft else px * 2, samples=16 if draft else 64, pitch=27, ground=False, threads=3, frame=2.3); strip.paste(im.convert('RGBa').resize((px, px), Image.LANCZOS).convert('RGBA'), (i * px, 0))
    strip.save(f'{out}/bead.png') if draft else strip.save(f'{out}/bead.avif', quality=66, speed=2)

if __name__ == '__main__':
    out, *rest = sys.argv[1:]; draft = '--draft' in rest; names = [r for r in rest if r in THINGS or r == 'bead'] or [*THINGS, 'bead']; os.makedirs(out, exist_ok=True)
    for n in names:
        if n == 'bead': jumper(out, draft); continue
        clear(); THINGS[n](); im = shoot(**(dict(px=360, samples=20, threads=3) if draft else dict(threads=3)))
        if draft: finish(im, 360).save(f'{out}/{n}.png')
        else: finish(im, 360).save(f'{out}/{n}.avif', quality=62, speed=2)
