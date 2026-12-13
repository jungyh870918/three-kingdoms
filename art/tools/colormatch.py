# /// script
# requires-python = ">=3.11"
# dependencies = ["pillow", "numpy", "scikit-image"]
# ///
"""다시 칠한 그림의 색을 기준(정본)의 색 분포로 — Lab 평균 · 표준편차 맞춤. 검은 바탕은 셈에서 뺀다.

usage: uv run art/tools/colormatch.py SRC REF DST [--amount 1.0]
"""
import argparse
import numpy as np
from PIL import Image
from skimage import color

ap = argparse.ArgumentParser(); ap.add_argument("src"); ap.add_argument("ref"); ap.add_argument("dst")
ap.add_argument("--amount", type=float, default=1.0)
a = ap.parse_args()
s = np.asarray(Image.open(a.src).convert("RGB")) / 255.; r = np.asarray(Image.open(a.ref).convert("RGB")) / 255.
ls, lr = color.rgb2lab(s), color.rgb2lab(r)
ms, mr = ls[..., 0] > 8, lr[..., 0] > 8                 # 바탕(검정) 빼고
out = ls.copy()
for c in range(3):
    mu_s, sd_s = ls[..., c][ms].mean(), ls[..., c][ms].std() + 1e-6
    mu_r, sd_r = lr[..., c][mr].mean(), lr[..., c][mr].std()
    t = (ls[..., c] - mu_s) / sd_s * sd_r + mu_r
    out[..., c] = np.where(ms, ls[..., c] + a.amount * (t - ls[..., c]), ls[..., c])
rgb = np.clip(color.lab2rgb(out), 0, 1)
Image.fromarray((rgb * 255).round().astype(np.uint8)).save(a.dst); print(a.dst)
