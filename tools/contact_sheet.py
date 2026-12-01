"""Contact sheet of unit sprites + props on a checker/terrain backdrop."""
import os
from PIL import Image, ImageDraw, ImageFont
ROOT = os.path.join(os.path.dirname(__file__), "..", "art")
OUT = "/workspace/colony-shots/unit_sprites_contact.png"
rows = [("Red Ants", "red_ants"), ("Leafcutters", "leafcutters")]
castes = ["worker", "soldier", "scout", "queen"]
props = ["node_sugar", "node_protein", "node_material", "nest_mound", "brood_pile"]
cell = 240
W = cell * 5 + 40
H = 60 + 3 * (cell + 40)
grass = Image.open(os.path.join(ROOT, "terrain", "grass.jpg")).resize((W, H))
soil = Image.open(os.path.join(ROOT, "terrain", "soil.jpg")).resize((W, H))
sheet = grass.copy()
sheet.paste(soil.crop((0, H // 2, W, H)), (0, H // 2))
d = ImageDraw.Draw(sheet)
try:
    font = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 22)
except Exception:
    font = ImageFont.load_default()
d.text((20, 16), "Colony - unit sprites & props (art/units, art/props)", fill="white", font=font)
y = 60
for label, fid in rows:
    d.text((20, y), label, fill="white", font=font)
    for i, c in enumerate(castes):
        im = Image.open(os.path.join(ROOT, "units", f"{fid}_{c}.png")).resize((cell - 20, cell - 20))
        sheet.alpha_composite(im, (20 + i * cell, y + 30)) if sheet.mode == "RGBA" else sheet.paste(im, (20 + i * cell, y + 30), im)
        d.text((20 + i * cell + 8, y + cell + 6), c, fill="white", font=font)
    y += cell + 40
d.text((20, y), "Props", fill="white", font=font)
for i, p in enumerate(props):
    im = Image.open(os.path.join(ROOT, "props", p + ".png")).resize((cell - 40, cell - 40))
    sheet.paste(im, (20 + i * cell, y + 30), im)
    d.text((20 + i * cell + 8, y + cell - 4), p, fill="white", font=font)
sheet.save(OUT)
print(OUT)
