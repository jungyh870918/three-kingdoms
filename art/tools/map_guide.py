# /// script
# requires-python = ">=3.11"
# dependencies = ["pillow", "numpy"]
# ///
"""js/map.js 와 같은 지리(art/map/geo.json)로 회화 지도의 '밑그림'을 그린다.

이 밑그림을 Z-Image img2img 에 넣으면 해안선·강·산맥 자리는 지키고 붓질만 새로 입힌다.
그래서 게임의 도시 좌표(nx, ny)가 그대로 맞는다.

usage: uv run art/tools/map_guide.py OUT.png [--w 1600 --h 944] [--mask OUT_mask.png] [--cities OUT_overlay.png]
"""
import argparse, json, math
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[2]
ap = argparse.ArgumentParser()
ap.add_argument("out")
ap.add_argument("--w", type=int, default=1600)
ap.add_argument("--h", type=int, default=944)
ap.add_argument("--mask", default="")
ap.add_argument("--cities", default="")
a = ap.parse_args()
W, H = a.w, a.h
geo = json.loads((ROOT / "art/map/geo.json").read_text())

def P(pt):
    return (pt[0] * W, pt[1] * H)

# 육지 마스크
m = Image.new("L", (W, H), 0)
d = ImageDraw.Draw(m)
for poly in (geo["MAINLAND"], geo["LIAODONG"]):
    d.polygon([P(p) for p in poly], fill=255)
for x, y, rx, ry in geo["ISLES"]:
    d.ellipse([(x - rx) * W, (y - ry) * H, (x + rx) * W, (y + ry) * H], fill=255)
land = np.asarray(m, dtype=np.float32) / 255.0

# 고도: 서고동저 + 산맥 + 잔잡음 (map.js 와 같은 생각)
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
nx, ny = xx / W, yy / H
rng = np.random.default_rng(7)
def smooth_noise(scale):
    g = rng.random((int(H / scale) + 2, int(W / scale) + 2)).astype(np.float32)
    im = Image.fromarray((g * 255).astype(np.uint8)).resize((W, H), Image.BICUBIC)
    return np.asarray(im, dtype=np.float32) / 255.0
noise = smooth_noise(90) * 0.5 + smooth_noise(40) * 0.3 + smooth_noise(16) * 0.2
mtn = np.zeros((H, W), np.float32)
for mx, my in geo["MOUNTAINS"]:
    r = 0.045 * W
    t = 1 - np.hypot(xx - mx * W, (yy - my * H) * 1.3) / r
    mtn = np.maximum(mtn, np.clip(t, 0, 1) ** 2)
west = np.clip(0.44 - nx, 0, None) * 0.9
elev = np.clip(noise * 0.45 + west * 0.8 + mtn * 0.25, 0, 1)   # 산은 기호로 그리고 고도는 색만 약하게

# 색: 저지 세이지 → 황토 → 고지 엄버. 바다 회청.
low = np.array([150, 160, 118], np.float32)
mid = np.array([188, 168, 120], np.float32)
high = np.array([128, 104, 76], np.float32)
sea_deep = np.array([84, 112, 118], np.float32)
sea_shallow = np.array([132, 156, 150], np.float32)
e = elev[..., None]
landc = np.where(e < 0.5, low + (mid - low) * (e / 0.5), mid + (high - mid) * ((e - 0.5) / 0.5))
# 해안까지 거리로 얕은 바다
blur = np.asarray(m.filter(ImageFilter.GaussianBlur(W * 0.02)), np.float32) / 255.0
seac = sea_deep + (sea_shallow - sea_deep) * np.clip(blur * 2.2, 0, 1)[..., None]
img = landc * land[..., None] + seac * (1 - land[..., None])
img = np.clip(img + (smooth_noise(8)[..., None] - 0.5) * 10, 0, 255)
out = Image.fromarray(img.astype(np.uint8), "RGB")
blur = blur  # 바다 물결이 해안에서 떨어지도록 쓴다
od = ImageDraw.Draw(out)

# 산 — 옛 지도의 봉우리 기호. 점마다 3~5 봉우리, 왼쪽 사면 밝고 오른쪽 그늘, 먹 윤곽
def peak(cx, cy, h, w):
    pts_l = [(cx - w, cy), (cx, cy - h), (cx, cy)]
    pts_r = [(cx, cy - h), (cx + w, cy), (cx, cy)]
    od.polygon(pts_l, fill=(176, 150, 112))
    od.polygon(pts_r, fill=(112, 92, 68))
    od.line([(cx - w, cy), (cx, cy - h), (cx + w, cy)], fill=(58, 46, 34), width=max(1, W // 900))
if getattr(a, "peaks", True):
    for k, (mx, my) in enumerate(geo["MOUNTAINS"]):
        bx, by = mx * W, my * H
        n = 3 + (k % 3)
        for i in range(n):
            ox = bx + (i - n / 2) * W * 0.0075 + ((k * 7 + i * 13) % 5 - 2) * W * 0.0015
            oy = by + ((k * 3 + i * 5) % 5 - 2) * H * 0.006
            h = H * (0.011 + 0.006 * ((k + i) % 3)) * (1.3 if mx < 0.35 else 1.0)
            peak(ox, oy, h, h * 0.9)

# 바다 물결 — 가는 호를 띄엄띄엄
rng2 = np.random.default_rng(3)
for _ in range(int(W * H / 9000)):
    x, y = rng2.random() * W, rng2.random() * H
    if land[int(y) % H, int(x) % W] > 0.5 or blur[int(y) % H, int(x) % W] > 0.4:
        continue
    r = W * 0.006
    od.arc([x - r, y - r * 0.5, x + r, y + r * 0.5], 200, 340, fill=(104, 132, 136), width=1)

# 강·호수 — 하구로 갈수록 굵어진다
for r in geo["RIVERS"]:
    pts = [P(p) for p in r]
    for i in range(len(pts) - 1):
        wdt = max(2, int(W / 520 + (W / 300) * i / max(1, len(pts) - 1)))
        od.line([pts[i], pts[i + 1]], fill=(78, 104, 118), width=wdt)
for x, y, rx, ry in geo["LAKES"]:
    od.ellipse([(x - rx) * W, (y - ry) * H, (x + rx) * W, (y + ry) * H], fill=(84, 110, 122))
# 해안선 먹선
od.line([P(p) for p in geo["MAINLAND"][1:-1]], fill=(70, 62, 50), width=max(2, W // 640))
out = out.filter(ImageFilter.GaussianBlur(0.8))
out.save(a.out)
print(a.out, out.size)
if a.mask:
    m.save(a.mask)
if a.cities:
    ov = out.copy()
    od2 = ImageDraw.Draw(ov)
    for c in geo["CITIES"]:
        x, y = c["nx"] * W, c["ny"] * H
        r = 4 + 3 * c["size"]
        od2.ellipse([x - r, y - r, x + r, y + r], outline=(180, 30, 20), width=3)
    ov.save(a.cities)
