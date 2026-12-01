"""Rebuild game-ready art from art/_source (generated painterly sources).

  /home/box/venvs/art/bin/python tools/process_art.py

- terrain: 1024 sources -> 512px seamless (offset cross-fade) JPGs in art/terrain/
- units/props: background removed (rembg), cropped, padded, resized PNGs
Phone budget: terrain 512^2 (~11 textures), sprites 256^2.
"""
import os, sys
import numpy as np
from PIL import Image, ImageFilter

ROOT = os.path.join(os.path.dirname(__file__), "..", "art")
SRC = os.path.join(ROOT, "_source")

def make_seamless(img: Image.Image, size=512, blend=0.28) -> Image.Image:
    img = img.convert("RGB").resize((size, size), Image.LANCZOS)
    a = np.asarray(img).astype(np.float32)
    rolled = np.roll(np.roll(a, size // 2, axis=0), size // 2, axis=1)
    t = np.linspace(0, 1, size)
    d = np.minimum(t, 1 - t) / blend          # 0 at border -> >=1 inside
    d = np.clip(d, 0, 1)
    d = d * d * (3 - 2 * d)                    # smoothstep
    w = np.outer(d, d)[..., None]
    out = a * w + rolled * (1 - w)
    return Image.fromarray(out.clip(0, 255).astype(np.uint8))

def cutout(path: str, size: int, session) -> Image.Image:
    from rembg import remove
    img = Image.open(path).convert("RGB")
    rgba = remove(img, session=session, alpha_matting=True,
                  alpha_matting_foreground_threshold=240, alpha_matting_background_threshold=15)
    alpha = rgba.split()[-1].point(lambda v: 0 if v < 12 else v)
    rgba.putalpha(alpha)
    bbox = alpha.getbbox()
    rgba = rgba.crop(bbox)
    w, h = rgba.size
    side = int(max(w, h) * 1.06)
    canvas = Image.new("RGBA", (side, side), (0, 0, 0, 0))
    canvas.paste(rgba, ((side - w) // 2, (side - h) // 2))
    return canvas.resize((size, size), Image.LANCZOS)

def main():
    os.makedirs(os.path.join(ROOT, "terrain"), exist_ok=True)
    os.makedirs(os.path.join(ROOT, "units"), exist_ok=True)
    os.makedirs(os.path.join(ROOT, "props"), exist_ok=True)
    for f in sorted(os.listdir(SRC)):
        if f.startswith("tex_"):
            out = make_seamless(Image.open(os.path.join(SRC, f)))
            out.save(os.path.join(ROOT, "terrain", f.replace("tex_", "").replace(".jpg", ".jpg")), quality=88)
            print("terrain", f)
    from rembg import new_session
    session = new_session("isnet-general-use")
    for f in sorted(os.listdir(SRC)):
        name = f.rsplit(".", 1)[0]
        if f.startswith(("red_ants_", "leafcutters_")):
            cutout(os.path.join(SRC, f), 256, session).save(os.path.join(ROOT, "units", name + ".png"))
            print("unit", f)
        elif f.startswith(("node_", "nest_", "brood_")):
            cutout(os.path.join(SRC, f), 256, session).save(os.path.join(ROOT, "props", name + ".png"))
            print("prop", f)

if __name__ == "__main__":
    main()
