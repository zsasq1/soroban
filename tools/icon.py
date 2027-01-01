"""Значок сайта: тот же столбик, что на вкладках, крупно на светлой стене. Нужны numpy и Pillow.
python tools/icon.py public — пишет icon-180, icon-192, icon-512 и icon-mask"""
import sys
import numpy as np
from PIL import Image, ImageFilter
import tabs

BIG, EDGE = 640, 112                       # значок и запас вокруг: тень падает и от того, что обрезано
CLOSE = dict(wood='#7C5038', pine='#1D6A4A', edge='#B98560', lip=.03, sheen=.11, key=1.45)  # вблизи кромка тоньше, дерево блестит
TOP, BOTTOM = (250, 251, 252), (222, 228, 231)

def icon(unit, at, big=BIG, ss=2):
    """unit — радиус косточки в долях значка, at — на сколько сдвинуть взгляд вверх"""
    edge = big * EDGE // BIG; full = big + 2 * edge
    tabs.YAW, tabs.TILT = np.radians(-28), np.radians(16)
    body = tabs.render(2, True, {**tabs.PAL['light'], **CLOSE, 'unit': unit * big}, (full, full), ss, at)
    ramp = np.linspace(0, 1, full)[:, None, None]
    wall = Image.fromarray(np.broadcast_to(np.array(TOP) * (1 - ramp) + np.array(BOTTOM) * ramp + .5, (full, full, 3)).astype('uint8'))
    # стена параллельна экрану, поэтому тень — тот же силуэт, сдвинутый от света: широкая мягкая и узкая рядом
    for dx, dy, blur, power in ((.050, .085, .050, .26), (.018, .030, .014, .20)):
        a = body.getchannel('A').filter(ImageFilter.GaussianBlur(blur * big)).point(lambda x, k=power: int(x * k))
        wall.paste((38, 28, 22), (round(dx * big), round(dy * big)), a)
    wall.paste(body, (0, 0), body)
    return wall.crop((edge, edge, edge + big, edge + big))

if __name__ == '__main__':
    out = sys.argv[1]; main = icon(.29, .43)
    for n in (180, 192, 512): main.resize((n, n), Image.LANCZOS).save(f'{out}/icon-{n}.png', optimize=True)
    # Android сам вырезает круг из середины: всё важное держим в нём
    icon(.235, .30).resize((512, 512), Image.LANCZOS).save(f'{out}/icon-mask.png', optimize=True)
