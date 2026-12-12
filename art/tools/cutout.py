# /// script
# requires-python = ">=3.11"
# dependencies = ["rembg[cpu]", "pillow"]
# ///
"""회색 바탕 위에 그린 물체를 투명 PNG 로 — rembg(isnet-general-use) + 여백 정리.

usage: uv run art/tools/cutout.py OUT_DIR IMG [IMG ...] [--size 256] [--pad 0.06]
경계상자로 잘라 정사각 캔버스 가운데 놓고 --size 로 줄인다(아이콘 · 부대 말).
"""
import argparse
from pathlib import Path
from PIL import Image
from rembg import remove, new_session
ap = argparse.ArgumentParser()
ap.add_argument("out"); ap.add_argument("imgs", nargs="+")
ap.add_argument("--size", type=int, default=0); ap.add_argument("--pad", type=float, default=0.06)
ap.add_argument("--model", default="isnet-general-use")
a = ap.parse_args()
s = new_session(a.model)
Path(a.out).mkdir(parents=True, exist_ok=True)
for p in a.imgs:
    im = remove(Image.open(p).convert("RGB"), session=s, post_process_mask=True)
    bb = im.getchannel("A").point(lambda v: 255 if v > 24 else 0).getbbox()
    if bb: im = im.crop(bb)
    if a.size:
        side = int(max(im.size) * (1 + 2 * a.pad))
        c = Image.new("RGBA", (side, side), (0, 0, 0, 0))
        c.paste(im, ((side - im.width) // 2, (side - im.height) // 2), im)
        im = c.resize((a.size, a.size), Image.LANCZOS)
    out = Path(a.out) / (Path(p).stem + ".png")
    im.save(out)
    print(out, im.size)
