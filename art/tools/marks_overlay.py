# /// script
# requires-python = ">=3.11"
# dependencies = ["pillow"]
# ///
"""무대 그림 위에 배우 자리(발끝 타원) · 사람 키(세로 선) · 소품 자리를 찍는다 — 새 무대 검수용.

자리 좌표는 js/theater.js 의 THEATER.dress(무대) 를 node 로 그대로 뽑는다(식을 옮겨 적지 않는다).
붉은 것이 윗사람 자리(lead). 그림 속 가구 · 물 · 나무가 자리를 덮으면 SETS[무대].marks 로 비켜 준다 —
배우는 늘 무대 그림 «위» 에 그려지므로 그림 속 가구 뒤에 설 수 없다.
usage: uv run art/tools/marks_overlay.py STAGE IMG OUT
"""
import json, subprocess, sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[2]
st, src, out = sys.argv[1:4]
js = ("const fs=require('fs');const T=eval(fs.readFileSync('js/theater.js','utf8')+';THEATER');"
      f"process.stdout.write(JSON.stringify(T.dress({json.dumps(st)})))")
D = json.loads(subprocess.run(["node", "-e", js], cwd=ROOT, capture_output=True, text=True, check=True).stdout)
im = Image.open(src).convert("RGB"); W, H = im.size; d = ImageDraw.Draw(im, "RGBA")
try: f = ImageFont.truetype("/System/Library/Fonts/AppleSDGothicNeo.ttc", 22)
except OSError: f = ImageFont.load_default()
man = D["man"] * H
for k, p in D["pos"].items():
    x, y = p["x"] * W, p["y"] * H
    col = (255, 80, 80, 230) if k == D["lead"] else (80, 230, 255, 230)
    d.ellipse((x - 26, y - 9, x + 26, y + 9), outline=col, width=3)
    d.line((x, y, x, y - man), fill=col[:3] + (150,), width=2)
    d.text((x + 6, y - man - 4), k, font=f, fill=col)
for p in D["props"]:
    x, y = p["x"] * W, p["y"] * H
    d.rectangle((x - 30, y - 8, x + 30, y + 8), outline=(255, 210, 60, 230), width=3)
    d.text((x + 34, y - 12), p["k"], font=f, fill=(255, 210, 60, 230))
im.save(out, quality=85); print(out)
