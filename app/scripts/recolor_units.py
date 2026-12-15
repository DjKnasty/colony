"""Make faction sprites by recoloring the Red Ant sprites (keeps the painted style).
Run: python3 scripts/recolor_units.py  (writes assets/art/units/<faction>_<sprite>.png)"""
import colorsys, os
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
UNITS = os.path.join(HERE, '..', 'assets', 'art', 'units')

# faction -> (hue shift in turns, saturation mult, value mult, value gamma)
RECIPES = {
    'sugar_ants': (0.085, 0.85, 1.0, 1.0),   # honey gold
    'army_ants': (-0.2, 0.55, 0.72, 1.1),     # dusky violet
    'bullet_ants': (0.52, 0.30, 0.55, 1.35),   # near-black with a teal sheen
}

def recolor(src, dst, shift, smul, vmul, gamma):
    im = Image.open(src).convert('RGBA')
    px = im.load()
    w, h = im.size
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a == 0:
                continue
            hh, s, v = colorsys.rgb_to_hsv(r / 255, g / 255, b / 255)
            # only push the warm (red/orange) body colours; leave greys/blacks mostly alone
            warm = s > 0.25 and (hh < 0.12 or hh > 0.9)
            if warm:
                hh = (hh + shift) % 1.0
                s = min(1.0, s * smul)
                v = min(1.0, (v ** gamma) * vmul)
            elif shift > 0.4:  # bullet: tint the dark parts slightly teal
                hh, s = 0.5, min(1.0, s * 0.5 + 0.08)
            nr, ng, nb = colorsys.hsv_to_rgb(hh, s, v)
            px[x, y] = (int(nr * 255), int(ng * 255), int(nb * 255), a)
    im.save(dst, optimize=True)

for fac, (shift, smul, vmul, gamma) in RECIPES.items():
    for sprite in ('queen', 'worker', 'soldier', 'scout'):
        recolor(os.path.join(UNITS, f'red_ants_{sprite}.png'), os.path.join(UNITS, f'{fac}_{sprite}.png'), shift, smul, vmul, gamma)
        print('wrote', fac, sprite)
