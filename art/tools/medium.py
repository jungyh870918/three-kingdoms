# /// script
# requires-python = ">=3.11"
# dependencies = ["pillow", "numpy", "scipy"]
# ///
"""정본 화법 입히기 — 먹 윤곽 · 거친 종이 결 · 과슈 얼룩을 그림 위에 한 번 더 얹는다.

정본 전신(029–039) · 제공 무대의 가장 잔 결(반경 1px 고주파 표준편차)은 7.5–9.6, 생성기 출력은 0.2–1.7 —
같은 손으로 그린 것처럼 보이려면 결이 같아야 한다.

usage: uv run art/tools/medium.py SRC DST [--ink .35] [--grain 7] [--mottle 4] [--lift 0] [--seed 1]
  --ink    : 먹 윤곽 짙기 (0 이면 끔)
  --grain  : 종이 결 세기 (밝기 단위)
  --mottle : 과슈 얼룩 세기 (%)
  --lift   : 어두운 그림을 이만큼(평균 밝기 목표) 들어 올린다. 0 이면 그대로
"""
import argparse
import numpy as np
from PIL import Image
from scipy import ndimage as nd

ap = argparse.ArgumentParser()
ap.add_argument("src"); ap.add_argument("dst")
ap.add_argument("--ink", type=float, default=.35); ap.add_argument("--grain", type=float, default=7)
ap.add_argument("--mottle", type=float, default=4); ap.add_argument("--lift", type=float, default=0)
ap.add_argument("--seed", type=int, default=1)
a = ap.parse_args()
rng = np.random.default_rng(a.seed)
im = np.asarray(Image.open(a.src).convert("RGB")).astype(np.float32)
H, W = im.shape[:2]
L = im.mean(-1)

if a.lift:                                   # 어두운 무대를 정본 밝기로 — 감마로 중간톤만
    m = L.mean(); g = np.log(a.lift / 255) / np.log(max(m, 1) / 255)
    im = 255 * (im / 255) ** g; L = im.mean(-1)

# 먹 윤곽 — XDoG: 가는 가우스와 굵은 가우스의 차가 음수로 깊은 곳(어두운 쪽 경계)에 먹을 얹는다
if a.ink:
    g1 = nd.gaussian_filter(L, .9); g2 = nd.gaussian_filter(L, 1.6)
    d = g1 - 1.02 * g2
    line = np.clip((-d - 1.5) / 7, 0, 1) ** 1.2
    ink = np.array([34, 24, 18], np.float32)
    im = im * (1 - a.ink * line[..., None]) + ink * (a.ink * line[..., None])

# 종이 결 — 고운 알갱이 + 섬유처럼 한쪽으로 늘어진 결 + 중간 얼룩
fine = nd.gaussian_filter(rng.standard_normal((H, W)), .6)
fib = nd.gaussian_filter(rng.standard_normal((H, W)), (0.5, 2.2))
mid = nd.gaussian_filter(rng.standard_normal((H, W)), 2.5)
n = fine / fine.std() * .55 + fib / fib.std() * .3 + mid / mid.std() * .35
mt = np.clip(1 - np.abs(L - 128) / 150, .25, 1)            # 가장 어둡고 밝은 곳은 덜
im = im + (a.grain * n * mt)[..., None]

# 과슈 얼룩 — 큰 반점이 칠의 두께처럼 밝기를 조금씩 흔든다
if a.mottle:
    lo = nd.gaussian_filter(rng.standard_normal((H, W)), 9); lo /= lo.std()
    im = im * (1 + a.mottle / 100 * lo)[..., None]

Image.fromarray(np.clip(im, 0, 255).round().astype(np.uint8)).save(a.dst)
print(a.dst)
