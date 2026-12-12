# /// script
# requires-python = ">=3.11"
# dependencies = ["pillow", "numpy"]
# ///
"""회화 지도 후보를 게임 지리에 '맞춰 붙인다'.

생성기가 해안선을 조금씩 제멋대로 고치므로, 붓질(색 · 결 · 산)은 후보에서 가져오고
해안 · 강 · 호수는 art/map/geo.json(= js/map.js 의 다각형)으로 다시 긋는다.
그래야 도시 좌표(nx, ny)와 강 건너기 판정이 그림과 어긋나지 않는다.

usage: uv run art/tools/map_compose.py PAINTED OUT [--w 1600 --h 944] [--sea 0.35] [--preview OUT_cities.png]
  --sea : 바다를 후보의 결로 얼마나 남길지 (0 = 평평한 바다색, 1 = 후보 그대로)
"""
import argparse, json
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[2]
ap = argparse.ArgumentParser()
ap.add_argument("painted"); ap.add_argument("out")
ap.add_argument("--w", type=int, default=1600); ap.add_argument("--h", type=int, default=944)
ap.add_argument("--sea", type=float, default=0.35)
ap.add_argument("--preview", default="")
a = ap.parse_args()
W, H = a.w, a.h
SS = 2                                   # 선은 2배로 그려 줄인다(부드러운 가장자리)
geo = json.loads((ROOT / "art/map/geo.json").read_text())
P = lambda pt, s=1: (pt[0] * W * s, pt[1] * H * s)

src = Image.open(a.painted).convert("RGB").resize((W, H), Image.LANCZOS)
pa = np.asarray(src, np.float32)

# 육지 마스크
m = Image.new("L", (W * SS, H * SS), 0)
d = ImageDraw.Draw(m)
for poly in (geo["MAINLAND"], geo["LIAODONG"]):
    d.polygon([P(p, SS) for p in poly], fill=255)
for x, y, rx, ry in geo["ISLES"]:
    d.ellipse([(x - rx) * W * SS, (y - ry) * H * SS, (x + rx) * W * SS, (y + ry) * H * SS], fill=255)
m = m.resize((W, H), Image.LANCZOS)
land = np.asarray(m.filter(ImageFilter.GaussianBlur(1.2)), np.float32)[..., None] / 255

# 바다: 회청 바탕에 후보의 명암 결만 얹고, 해안 가까이는 얕은 물빛
lum = pa.mean(axis=2, keepdims=True)
detail = (lum - lum.mean()) / 255
near = np.asarray(m.filter(ImageFilter.GaussianBlur(W * 0.018)), np.float32)[..., None] / 255
deep, shallow = np.array([62, 88, 96], np.float32), np.array([118, 142, 136], np.float32)
sea = deep + (shallow - deep) * np.clip(near * 2.0, 0, 1)
sea = sea * (1 + detail * 0.55)
sea = sea * (1 - a.sea) + pa * a.sea * (sea.mean() / max(1, pa.mean()))

# 육지: 후보 그대로, 해안 안쪽을 살짝 밝혀 땅이 떠 보이게
inner = 1 - np.asarray(m.filter(ImageFilter.GaussianBlur(W * 0.006)), np.float32)[..., None] / 255
landc = pa * (1 + 0.10 * np.clip(inner * 3, 0, 1) * (land > 0.5))
img = np.clip(landc * land + sea * (1 - land), 0, 255)
out = Image.fromarray(img.astype(np.uint8))

# 선 층 — 강 · 호수 · 해안 먹선
ov = Image.new("RGBA", (W * SS, H * SS), (0, 0, 0, 0))
od = ImageDraw.Draw(ov)
river, river_hi, ink = (60, 86, 98, 235), (118, 146, 150, 170), (52, 42, 30, 220)
for r in geo["RIVERS"]:
    pts = [P(p, SS) for p in r]
    n = max(1, len(pts) - 1)
    for i in range(len(pts) - 1):
        w = (W / 560 + (W / 260) * i / n) * SS
        od.line([pts[i], pts[i + 1]], fill=river, width=int(w), joint="curve")
        od.ellipse([pts[i + 1][0] - w / 2, pts[i + 1][1] - w / 2, pts[i + 1][0] + w / 2, pts[i + 1][1] + w / 2], fill=river)
    for i in range(len(pts) - 1):
        w = (W / 560 + (W / 260) * i / n) * SS * 0.35
        if w >= SS: od.line([pts[i], pts[i + 1]], fill=river_hi, width=int(w), joint="curve")
for x, y, rx, ry in geo["LAKES"]:
    od.ellipse([(x - rx) * W * SS, (y - ry) * H * SS, (x + rx) * W * SS, (y + ry) * H * SS], fill=river, outline=ink, width=SS)
for poly in (geo["MAINLAND"], geo["LIAODONG"]):
    pts = [P(p, SS) for p in poly]
    od.line(pts + [pts[0]], fill=ink, width=int(2.2 * SS), joint="curve")
ov = ov.resize((W, H), Image.LANCZOS).filter(ImageFilter.GaussianBlur(0.5))
out = out.convert("RGBA"); out.alpha_composite(ov); out = out.convert("RGB")

# 가장자리 그늘
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
v = np.clip(np.hypot((xx / W - .5) / .62, (yy / H - .5) / .6), 0, 1) ** 3
arr = np.asarray(out, np.float32) * (1 - 0.30 * v[..., None])
out = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))
out.save(a.out, quality=86) if a.out.endswith((".jpg", ".webp")) else out.save(a.out)
print(a.out, out.size)

if a.preview:
    pv = out.copy(); pd = ImageDraw.Draw(pv)
    for c in geo["CITIES"]:
        x, y = c["nx"] * W, c["ny"] * H
        r = 4 + 3 * c["size"]
        pd.ellipse([x - r, y - r, x + r, y + r], outline=(200, 30, 20), width=3)
    pv.save(a.preview)
