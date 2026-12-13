# /// script
# requires-python = ">=3.11"
# dependencies = ["pillow", "numpy", "scipy"]
# ///
"""다시 칠하기 전에 빛을 설계한다 — 가장자리를 갈색 그늘로 가라앉히고, 불꽃(작고 밝은 노랑) 둘레에 따뜻한 빛 웅덩이를 두른다.

제공 무대(전략실 · 군막)는 짙은 갈색 그늘 속에 촛불 · 햇살이 고이는 명암 — 고르게 밝은 무대는 납작해 보인다.

usage: uv run art/tools/relight.py SRC DST [--vig .32] [--glow .5] [--radius 150]
"""
import argparse
import numpy as np
from PIL import Image
from scipy import ndimage as nd

ap = argparse.ArgumentParser(); ap.add_argument("src"); ap.add_argument("dst")
ap.add_argument("--vig", type=float, default=.32); ap.add_argument("--glow", type=float, default=.5)
ap.add_argument("--radius", type=float, default=150)
a = ap.parse_args()
im = np.asarray(Image.open(a.src).convert("RGB")).astype(np.float32) / 255
H, W = im.shape[:2]
hsv = np.asarray(Image.open(a.src).convert("RGB").convert("HSV")).astype(np.float32)
h, s, v = hsv[..., 0] * 360 / 255, hsv[..., 1] / 255, hsv[..., 2] / 255
flame = (v > .86) & (s > .25) & (h > 20) & (h < 65)
lab, n = nd.label(flame); sizes = nd.sum(flame, lab, range(1, n + 1))
keep = np.isin(lab, [i + 1 for i, z in enumerate(sizes) if 4 <= z <= 900])
print('flames', int(nd.label(keep)[1]))
glow = nd.gaussian_filter(keep.astype(np.float32), a.radius / 3)
glow = glow / (glow.max() + 1e-6)
yy, xx = np.mgrid[0:H, 0:W]
r = np.sqrt(((xx - W * .52) / (W * .62)) ** 2 + ((yy - H * .55) / (H * .62)) ** 2)
vig = 1 - a.vig * np.clip(r - .35, 0, 1) ** 1.3
umber = np.array([.16, .10, .06])
out = im * vig[..., None] + umber * (1 - vig[..., None]) * .35
warm = np.array([1.0, .74, .42])
out = 1 - (1 - out) * (1 - a.glow * glow[..., None] * warm)          # 화면 섞기 — 불빛 둘레만 따뜻하게
Image.fromarray((np.clip(out, 0, 1) * 255).round().astype(np.uint8)).save(a.dst); print(a.dst)
