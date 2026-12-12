# /// script
# requires-python = ">=3.11"
# dependencies = ["pillow"]
# ///
"""여러 이미지를 번호 붙은 썸네일 격자 한 장으로 — 디렉터(Claude)가 한 번에 검수하기 위한 시트.

usage: uv run art/tools/contact_sheet.py OUT.jpg IMG [IMG ...] [--cols 4] [--cell 384] [--labels a,b,...]
"""
import argparse
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ap = argparse.ArgumentParser()
ap.add_argument("out")
ap.add_argument("imgs", nargs="+")
ap.add_argument("--cols", type=int, default=4)
ap.add_argument("--cell", type=int, default=384)
ap.add_argument("--labels", default="")
ap.add_argument("--bg", default="#202020")
a = ap.parse_args()

labels = a.labels.split("|") if a.labels else [Path(p).name for p in a.imgs]
font = None
for f in ["/System/Library/Fonts/AppleSDGothicNeo.ttc", "/System/Library/Fonts/Supplemental/Arial Unicode.ttf"]:
    try:
        font = ImageFont.truetype(f, 18)
        break
    except Exception:
        pass
font = font or ImageFont.load_default()

c = a.cell
rows = (len(a.imgs) + a.cols - 1) // a.cols
pad = 26
sheet = Image.new("RGB", (a.cols * c, rows * (c + pad)), a.bg)
d = ImageDraw.Draw(sheet)
for i, p in enumerate(a.imgs):
    im = Image.open(p)
    if im.mode in ("RGBA", "LA", "P"):
        im = im.convert("RGBA")
        chk = Image.new("RGBA", im.size, (120, 120, 120, 255))
        # 투명 영역을 체커로 보여 알파를 검수할 수 있게
        cd = ImageDraw.Draw(chk)
        s = max(8, im.size[0] // 32)
        for y in range(0, im.size[1], s):
            for x in range((y // s % 2) * s, im.size[0], 2 * s):
                cd.rectangle([x, y, x + s - 1, y + s - 1], fill=(170, 170, 170, 255))
        chk.alpha_composite(im)
        im = chk
    im = im.convert("RGB")
    im.thumbnail((c - 6, c - 6))
    x, y = (i % a.cols) * c, (i // a.cols) * (c + pad)
    sheet.paste(im, (x + (c - im.width) // 2, y + pad + (c - im.height) // 2))
    d.text((x + 4, y + 3), f"{i+1}. {labels[i] if i < len(labels) else ''}"[:48], fill="#f0e0b0", font=font)
sheet.save(a.out, quality=85)
print(a.out, sheet.size)
