# /// script
# requires-python = ">=3.11"
# dependencies = ["pillow", "numpy"]
# ///
"""정본 전신을 «다른 옷 색» 으로 물들인 밑그림 — img2img 가 정본의 색에 끌려가지 않게.

조조(029)의 붉은 옷을 밑그림으로 유비를 그리면 유비도 붉어진다. 그래서 옷의 색만 그 인물의 초상 색으로 돌려 둔다.
머리(그림 위쪽 14%)는 건드리지 않는다 — 얼굴빛이 물들지 않게.
usage: uv run art/tools/recolor_ref.py SRC OUT HUE_LO HUE_HI SAT_MIN  TO_HUE|-  SAT_MUL VAL_MUL [SAT_FLOOR]
  HUE_* 는 도(0~360, LO>HI 면 0 을 넘어 감싼다). TO_HUE '-' 면 색상은 두고 채도 · 명도만 바꾼다.
"""
import sys
import numpy as np
from PIL import Image

src, out, lo, hi, smin, to, smul, vmul = sys.argv[1:9]
floor = float(sys.argv[9]) if len(sys.argv) > 9 else 0   # 채도 바닥 — 잿빛 옷도 색이 들게
lo, hi, smin, smul, vmul = float(lo), float(hi), float(smin), float(smul), float(vmul)
im = Image.open(src).convert("RGB")
hsv = np.asarray(im.convert("HSV")).astype(np.float32)
h, s, v = hsv[..., 0] * 360 / 255, hsv[..., 1] / 255, hsv[..., 2] / 255
inwin = (h >= lo) & (h <= hi) if lo <= hi else (h >= lo) | (h <= hi)
bg = (np.abs(np.asarray(im).astype(np.int16) - np.array([184, 181, 174])).sum(-1) < 18)
H = im.height
rows = np.where((~bg).any(1))[0]; top, bot = rows.min(), rows.max()
head = np.zeros_like(bg); head[: int(top + (bot - top) * .14)] = True
skin = (h >= 5) & (h <= 40) & (v > .42) & (s > .18) & (s < .62)   # 손 · 목의 살빛은 그대로
m = inwin & (s >= smin) & ~bg & ~head & ~skin
if to != "-":
    h = np.where(m, float(to), h)
s = np.where(m, np.clip(np.maximum(s * smul, floor), 0, 1), s); v = np.where(m, np.clip(v * vmul, 0, 1), v)
o = np.dstack([h / 360 * 255, s * 255, v * 255]).astype(np.uint8)
Image.fromarray(o, "HSV").convert("RGB").save(out)
print(out, f"{m.mean() * 100:.1f}% recoloured")
