# /// script
# requires-python = ">=3.11"
# dependencies = ["pillow", "numpy"]
# ///
"""정본 전신(눈높이)을 무대 카메라(위에서 35°)처럼 기울인 밑그림 — 위는 가깝게 넓고, 아래는 멀어 좁고 짧다.

usage: uv run art/tools/tilt_actor.py SRC DST [--squash .86] [--narrow .12] [--w 736 --h 1104]
  SRC 는 검은 바탕 정본(그대로 둔다). 기울인 뒤 같은 크기의 검은 판 가운데 아래에 앉힌다 → img2img 밑그림.
"""
import argparse
import numpy as np
from PIL import Image

ap = argparse.ArgumentParser()
ap.add_argument("src"); ap.add_argument("dst")
ap.add_argument("--squash", type=float, default=.86, help="전체 키를 이만큼으로")
ap.add_argument("--narrow", type=float, default=.12, help="발끝 폭이 머리 쪽보다 이만큼 좁다")
ap.add_argument("--w", type=int, default=736); ap.add_argument("--h", type=int, default=1104)
a = ap.parse_args()
im = Image.open(a.src).convert("RGB"); w, h = im.size
H2 = round(h * a.squash); d = w * a.narrow / 2
# 출력 (x, y) → 원본 (u, v). 출력 사각형 네 귀를 원본의 사다리꼴(아래가 넓다 → 출력에선 아래가 좁아 보인다)에 맞춘다
dst_pts = [(0, 0), (w, 0), (w, H2), (0, H2)]
src_pts = [(0, 0), (w, 0), (w + d, h), (-d, h)]
A = []; B = []
for (x, y), (u, v) in zip(dst_pts, src_pts):
    A.append([x, y, 1, 0, 0, 0, -u * x, -u * y]); B.append(u)
    A.append([0, 0, 0, x, y, 1, -v * x, -v * y]); B.append(v)
coef = np.linalg.solve(np.array(A, float), np.array(B, float))
t = im.transform((w, H2), Image.PERSPECTIVE, tuple(coef), Image.BICUBIC, fillcolor=(0, 0, 0))
out = Image.new("RGB", (a.w, a.h), (0, 0, 0))
s = min(a.w / w, a.h / H2) * .97
t = t.resize((round(w * s), round(H2 * s)), Image.LANCZOS)
out.paste(t, ((a.w - t.width) // 2, a.h - t.height - round(a.h * .015)))
out.save(a.dst); print(a.dst, out.size)
