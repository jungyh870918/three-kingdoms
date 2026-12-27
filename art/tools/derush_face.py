"""관우 배우 그림의 붉은 얼굴을 보통 사람의 불그레한 살빛으로 — 얼굴 둘레의 붉은 살빛만 주황 쪽으로 돌리고 채도를 조금 뺀다.
그림의 다른 곳(갑옷 · 옷 · 무기)은 건드리지 않는다: 머리 상자 안, 붉은 기 도는 밝은 화소에만, 붉을수록 세게.
usage: python3 art/tools/derush_face.py SRC DST --box x0,y0,x1,y1 (그림 비 0~1) [--to 27] [--k .85] [--sat .25]
"""
import argparse
import numpy as np
from PIL import Image
ap = argparse.ArgumentParser(); ap.add_argument('src'); ap.add_argument('dst')
ap.add_argument('--box', required=True); ap.add_argument('--to', type=float, default=27)
ap.add_argument('--k', type=float, default=.85); ap.add_argument('--sat', type=float, default=.25)
a = ap.parse_args()
im = Image.open(a.src).convert('RGBA'); W, H = im.size
x0, y0, x1, y1 = [float(v) for v in a.box.split(',')]
bx = (int(x0 * W), int(y0 * H), int(x1 * W), int(y1 * H))
rgb = np.asarray(im.convert('RGB')).astype(np.float32) / 255
hsv = np.asarray(im.convert('RGB').convert('HSV')).astype(np.float32) / 255   # PIL HSV: H 0~255
h = hsv[..., 0] * 360; h = np.where(h > 300, h - 360, h)                       # -60 ~ 300
s, v = hsv[..., 1], hsv[..., 2]
w = np.clip((a.to - h) / 14, 0, 1) * (h > -25) * np.clip((s - .18) / .15, 0, 1) * np.clip((v - .22) / .15, 0, 1)
m = np.zeros((H, W), np.float32); m[bx[1]:bx[3], bx[0]:bx[2]] = 1
# 상자 가장자리는 부드럽게
from PIL import ImageFilter
m = np.asarray(Image.fromarray((m * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(max(2, (bx[2] - bx[0]) // 20)))).astype(np.float32) / 255
w = w * m
h2 = h + (a.to - h) * w * a.k
s2 = s * (1 - a.sat * w)
h2 = np.mod(h2, 360) / 360
out = np.stack([h2, s2, v], -1)
out = Image.fromarray((out * 255).round().clip(0, 255).astype(np.uint8), 'HSV').convert('RGB')
res = Image.merge('RGBA', (*out.split(), im.getchannel('A')))
res.save(a.dst, 'WEBP', quality=92, method=6) if a.dst.endswith('.webp') else res.save(a.dst)
print(a.dst, 'changed px', int((w > .05).sum()))
