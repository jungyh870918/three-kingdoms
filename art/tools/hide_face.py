# /// script
# requires-python = ">=3.11"
# dependencies = ["pillow", "numpy"]
# ///
"""뒷모습 밑그림 — 앞모습 전신(검은 바탕)의 얼굴 · 수염을 뒷머리 색으로 덮는다.

img2img 가 «앞모습» 을 붙잡는 가장 큰 단서는 얼굴이다. 머리 쪽(위 22 %)에서 살색을 찾아 그 둘레를
(수염이 있으면 그만큼 아래로) 머리카락 색 타원으로 덮는다. 모자 꼭대기와 몸은 그대로 둔다.
usage: uv run art/tools/hide_face.py SRC DST [--hair 34,28,24] [--beard 0.5] [--box x0,y0,x1,y1]
  --box  살색 찾기가 흰 옷 · 붉은 얼굴에서 빗나가면 얼굴(+수염) 타원을 손으로 준다
"""
import argparse
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ap = argparse.ArgumentParser(); ap.add_argument("src"); ap.add_argument("dst")
ap.add_argument("--hair", default="34,28,24"); ap.add_argument("--beard", type=float, default=.5, help="얼굴 높이의 몇 배만큼 아래로 더 덮나")
ap.add_argument("--box", default="")
a = ap.parse_args()
im = Image.open(a.src).convert("RGB"); A = np.asarray(im).astype(int)
ys, _ = np.where(A.sum(2) > 40); top, bot = ys.min(), ys.max(); H = bot - top
# 살색 = 주황 빛깔(색상 0~35°) · 중간 채도. 흰 옷 · 흰 모자(채도 낮음)와 금빛 관(밝고 채도 높음)을 빼려고 채도 · 밝기로 거른다
hsv = np.asarray(im.convert("HSV")).astype(int)
hh, ss, vv = hsv[..., 0] * 360 / 255, hsv[..., 1] / 255, hsv[..., 2] / 255
skin = ((hh < 35) | (hh > 345)) & (ss > .22) & (ss < .78) & (vv > .28) & (vv < .97)
skin[: top] = False; skin[top + int(H * .2):] = False
# 머리는 하나 — 살색이 가장 많이 모인 세로 띠(가로 폭 H*.12) 둘레만 남긴다(손 · 소매 끝을 뺀다)
cols = skin.sum(0); wb = max(4, int(H * .12))
cs = np.convolve(cols, np.ones(wb), "same"); cxk = int(cs.argmax())
skin[:, : max(0, cxk - wb)] = False; skin[:, cxk + wb:] = False
hair = tuple(int(v) for v in a.hair.split(","))
m = Image.new("L", im.size, 0); d = ImageDraw.Draw(m)
if a.box:
    x0, y0, x1, y1 = (float(v) for v in a.box.split(","))
    d.ellipse((x0, y0, x1, y1), fill=255)
else:
    yy, xx = np.where(skin)
    assert len(yy) > 50, "얼굴(살색)을 못 찾았다"
    y0, y1 = np.percentile(yy, 3), np.percentile(yy, 97); x0, x1 = np.percentile(xx, 3), np.percentile(xx, 97)
    fh = y1 - y0; pad = (x1 - x0) * .12
    d.ellipse((x0 - pad, y0 - fh * .05, x1 + pad, y1 + fh * a.beard), fill=255)
m = m.filter(ImageFilter.GaussianBlur(3))
out = Image.composite(Image.new("RGB", im.size, hair), im, m)
out.save(a.dst); print(a.dst, "face", int(x0), int(y0), int(x1), int(y1))
