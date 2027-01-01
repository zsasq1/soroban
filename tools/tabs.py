"""Значки вкладок: трёхмерный столбик соробана, посчитанный трассировкой. Нужны numpy и Pillow.
python tools/tabs.py src/assets — пишет tabs-light.webp и tabs-dark.webp. В каждой части одного столбика, чтобы косточки могли ездить:
планка с верхней косточкой 90×132, справа четыре косточки 66×33 (свободная, в стопке, прижатая, зелёная) и спица 6×132.
Между частями пустые 3 точки: при уменьшении соседняя часть не проступает у края"""
import sys
from multiprocessing import Pool
import numpy as np
from PIL import Image

W, H, SS = 90, 132, 4                       # размер значка в точках экрана ×3 и сглаживание
YAW, TILT = np.radians(-22), np.radians(11)  # поворот и взгляд чуть сверху
R, T, GAP = 1.0, .52, .52                    # радиус и толщина косточки, свободный ход
BEAM, TAIL = .12, .10                        # половина толщины планки, хвостик спицы
norm = lambda v: v / np.linalg.norm(v, axis=-1, keepdims=True)
hexc = lambda h: (np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)]) / 255) ** 2.2
smooth = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))

def box(p, c, b, r):
    q = np.abs(p - c) - (np.array(b) - r)
    return np.linalg.norm(np.maximum(q, 0), axis=-1) + np.minimum(q.max(-1), 0) - r

def bead(p, y):
    """два усечённых конуса основаниями друг к другу, как у косточки на сайте"""
    r, h, rd = np.hypot(p[..., 0], p[..., 2]), np.abs(p[..., 1] - y), .05
    top, half = .44, T / 2 - rd
    n = np.array([half, R - rd - top]); n = n / np.linalg.norm(n)
    side = (r - (R - rd)) * n[0] + h * n[1]
    return np.maximum(side, h - half) * .96 - rd

def layout(v):
    """середины косточек снизу вверх; планка на нуле"""
    earth = [-(BEAM + T * (i + .5) + (0 if i < v else GAP)) for i in range(4)]
    return earth + [BEAM + GAP + T / 2], [i < v for i in range(4)] + [False]

LOW, HIGH = -(BEAM + 4 * T + GAP + TAIL), BEAM + T + GAP + TAIL
def scene(p, ys, rod=(LOW, HIGH)):
    d = [bead(p, y) for y in ys]
    d.append(np.maximum(np.hypot(p[..., 0], p[..., 2]) - .085, np.abs(p[..., 1] - sum(rod) / 2) - (rod[1] - rod[0]) / 2))
    d.append(box(p, np.zeros(3), (1.14, BEAM, .34), .045))
    return np.stack(d, -1)

def render(v, active, pal, size=(W, H), ss=SS, at=0.0, show=range(7), rod=(LOW, HIGH), bare=False):
    """at — на сколько сдвинуть взгляд вверх; show и rod — какие части и какой кусок спицы рисовать (тени падают от всех); bare — без косточек"""
    show = list(show); part = lambda p: scene(p, ys, rod)[..., show]
    (W, H), SS = size, ss
    ys, on = layout(v)
    if bare: ys = [99] * 5
    f = np.array([np.sin(YAW) * np.cos(TILT), -np.sin(TILT), -np.cos(YAW) * np.cos(TILT)])
    right = norm(np.cross(f, [0, 1, 0])); up = np.cross(right, f)
    scale = pal['unit'] * SS
    x, y = np.meshgrid((np.arange(W * SS) + .5 - W * SS / 2) / scale, (H * SS / 2 - np.arange(H * SS) - .5) / scale)
    mid = np.array([0, (LOW + HIGH) / 2, 0]) + up * at
    o = (mid - f * 6 + x[..., None] * right + y[..., None] * up).reshape(-1, 3)
    t, live = np.zeros(len(o)), np.arange(len(o)); hit = np.zeros(len(o), bool)
    for _ in range(150):
        d = part(o[live] + f * t[live, None]).min(-1); t[live] += d
        done = d < .003; hit[live[done]] = True; live = live[~done & (t[live] < 12)]
        if not len(live): break
    p = o[hit] + f * t[hit, None]; what = np.array(show)[part(p).argmin(-1)]
    e = .004; n = norm(np.stack([part(p + e * a).min(-1) - part(p - e * a).min(-1) for a in np.eye(3)], -1))
    def shadow(l, k):
        s, q = np.ones(len(p)), np.full(len(p), .04)
        for _ in range(26):
            d = scene(p + n * .01 + l * q[:, None], ys).min(-1); s = np.minimum(s, np.clip(k * d / q, 0, 1)); q += np.clip(d, .02, .25)
        return s
    ao = np.clip(1 - sum(.62 ** i * np.maximum(0, .09 * (i + 1) - scene(p + n * .09 * (i + 1), ys).min(-1)) for i in range(4)) * 2.3, 0, 1)
    # дерево: тонкие волокна вдоль бруска и кольца на косточках
    a = np.arctan2(p[:, 2], p[:, 0]); rr = np.hypot(p[:, 0], p[:, 2])
    isb = what < 5
    grain = np.where(isb, np.sin(rr * 26 + np.sin(a * 2 + what * 2) * 1.6 + p[:, 1] * 9), np.sin(p[:, 2] * 34 + p[:, 1] * 30 + np.sin(p[:, 0] * 3) * 1.5))
    base = np.empty((len(p), 3)); base[:] = hexc(pal['wood'])
    counted = np.isin(what, [i for i, x in enumerate(on) if x])
    base[isb & ~counted] *= .62                 # не прижатые к планке темнее: число видно сразу
    if active: base[counted] = hexc(pal['pine'])
    lip = pal.get('lip', .05); edge = smooth(R - lip, R - lip * .3, rr) * isb; rimc = base * 1.25 + hexc(pal['edge']) * .22; base = base + (rimc - base) * edge[:, None]
    base[what == 5] = hexc(pal['rod']); base[what >= 6] = hexc(pal['frame'])
    base *= (1 + np.where(counted & active, .04, .13) * grain)[:, None]
    key, fill = norm(np.array([-.55, .95, .75])), norm(np.array([.9, .25, .5]))
    view = -f; half = norm(key + view)
    dif = np.clip(n @ key, 0, 1) * (.25 + .75 * shadow(key, 9)); sky = .5 + .5 * n[:, 1]
    spec = (np.clip(n @ half, 0, 1) ** 60 + .22 * np.clip(n @ half, 0, 1) ** 12) * shadow(key, 9) * np.where(what == 5, .2, .55)
    # лаковый блик от окна сзади сверху; виден только вблизи, вкладкам не нужен
    window = norm(norm(np.array([-.50, .72, -.46])) + view); gloss = np.clip(n @ window, 0, 1) ** 26 * ao * np.where(what == 5, 0, pal.get('sheen', 0))
    rim = (1 - np.clip(n @ view, 0, 1)) ** 3
    c = base * (pal['key'] * dif[:, None] * np.array([1, .975, .94]) + (pal['sky'] * sky + .32 * np.clip(n @ fill, 0, 1))[:, None] * ao[:, None] * np.array([.94, .98, 1.05]))
    c += (spec * pal['gloss'] + gloss)[:, None] + base * (rim * ao * pal['rim'] + .30 * np.clip(-n[:, 1], 0, 1))[:, None]
    out = np.zeros((len(o), 4)); out[hit, :3] = c; out[hit, 3] = 1
    out = out.reshape(H, SS, W, SS, 4).mean((1, 3)); al = out[..., 3:]
    rgb = np.clip(out[..., :3] / np.maximum(al, 1e-6), 0, None); rgb = rgb / (1 + .12 * rgb)
    return Image.fromarray((np.clip(np.concatenate([np.clip(rgb, 0, 1) ** (1 / 2.2), al], -1), 0, 1) * 255 + .5).astype('uint8'), 'RGBA')

UNIT = 15 / (T * np.cos(TILT))  # толщина косточки ровно 5 точек экрана: ход без дробных пикселей
PAL = {
    'light': dict(unit=UNIT, wood='#714A35', frame='#54362A', rod='#B08C66', edge='#C0906B', pine='#1F6B4C', key=1.3, sky=.42, gloss=.75, rim=.5),
    'dark': dict(unit=UNIT, wood='#936547', frame='#73503C', rod='#B8946E', edge='#E0B18A', pine='#45A67B', key=1.25, sky=.40, gloss=.7, rim=.6),
}
def cell(v, active, pal, i):
    """косточка i столбика v с коротким кусочком спицы сверху"""
    y = layout(v)[0][i]; im = render(v, active, pal, show=(i, 5), rod=(y, y + T / 2 + .14))
    top = 39 + 15 * (i + (i >= v)); return im.crop((12, top, 78, top + 33))

if __name__ == '__main__':
    for name, pal in PAL.items():
        sheet = Image.new('RGBA', (168, H))
        with Pool(6) as pool:
            frame = pool.apply_async(render, (2, False, pal), dict(show=(4, 5, 6), rod=(0, HIGH)))
            rod = pool.apply_async(render, (2, False, pal), dict(show=(5,), bare=True))
            beads = pool.starmap(cell, [(1, False, pal, 1), (1, False, pal, 2), (3, False, pal, 1), (3, True, pal, 1)])
            sheet.paste(frame.get(), (0, 0)); sheet.paste(rod.get().crop((42, 0, 48, H)), (162, 0))
        for i, im in enumerate(beads): sheet.paste(im, (93, 33 * i))
        sheet.save(f'{sys.argv[1]}/tabs-{name}.webp', quality=80, method=6, alpha_quality=80)
