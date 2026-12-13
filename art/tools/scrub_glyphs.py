# /// script
# requires-python = ">=3.11"
# dependencies = ["opencv-python-headless", "numpy", "pillow"]
# ///
"""깃발 · 두루마리의 가짜 글자 지우기 — 명장면 그림에서 생성기가 남긴 한자 비슷한 획만 천 색으로 메운다.

생성기는 «글자 없는 깃발» 이라고 해도 깃발에 한자 비슷한 것을 그린다(art/factory/reviews/2026-12-12_stageframe.md).
상자는 **글자가 앉은 바탕 판에 꼭 맞게** 잡는다(깃발 테두리 · 깃대 · 하늘이 들어가면 그것까지 메운다).
상자 안 바탕 색 = 밝기 백분위(어두운 글자면 위쪽 75 %, 밝은 글자면 아래쪽 25 %), 그보다 t 이상 다른 획만 가면으로 메운다.

usage: uv run art/tools/scrub_glyphs.py SRC DST x0,y0,x1,y1[:d|:l][:T][@x,y/x,y/...] ... [--t 22] [--grow 3] [--show MASK.png]
  @...  상자를 다각형으로 더 깎는다 — 비스듬한 현판처럼 테두리가 상자에 걸릴 때(그림 좌표)
  :d  밝은 판 위 어두운 글자(기본)   :l  어두운 판 위 밝은 글자   :T  이 상자만의 밝기 차(흐린 글자는 낮게)
  --grow  가면을 넓히는 폭(px, 홀수) — 획 가장자리 번짐이 남으면 키운다
"""
import argparse
import cv2
import numpy as np

ap = argparse.ArgumentParser()
ap.add_argument("src"); ap.add_argument("dst"); ap.add_argument("boxes", nargs="+")
ap.add_argument("--t", type=int, default=22); ap.add_argument("--grow", type=int, default=3)
ap.add_argument("--show", default=None)
a = ap.parse_args()

img = cv2.imread(a.src, cv2.IMREAD_COLOR)
assert img is not None, a.src
lab = cv2.cvtColor(img, cv2.COLOR_BGR2LAB)
mask = np.zeros(img.shape[:2], np.uint8)
for b in a.boxes:
    b, _, poly = b.partition("@")
    box, *opt = b.split(":")
    mode = opt[0] if opt and opt[0] in ("d", "l") else "d"
    t = int(opt[-1]) if opt and opt[-1].isdigit() else a.t
    x0, y0, x1, y1 = map(int, box.split(","))
    L = lab[y0:y1, x0:x1, 0].astype(np.int16)
    R = np.ones(L.shape, bool)
    if poly:
        pm = np.zeros(L.shape, np.uint8)
        pts = np.array([[int(v) for v in q.split(",")] for q in poly.split("/")], np.int32) - [x0, y0]
        cv2.fillPoly(pm, [pts], 1); R = pm.astype(bool)
    if mode == "d": m = (L < np.percentile(L[R], 75) - t) & R
    else: m = (L > np.percentile(L[R], 25) + t) & R
    m = m.astype(np.uint8) * 255
    m = cv2.morphologyEx(m, cv2.MORPH_OPEN, np.ones((2, 2), np.uint8))   # 낱 점 잡티는 버린다
    m = cv2.dilate(m, np.ones((a.grow, a.grow), np.uint8))                       # 획 가장자리 번짐까지
    mask[y0:y1, x0:x1] = np.maximum(mask[y0:y1, x0:x1], m)
out = cv2.inpaint(img, mask, 7, cv2.INPAINT_TELEA)
soft = cv2.GaussianBlur(mask, (0, 0), 2).astype(np.float32)[..., None] / 255   # 가면 가장자리를 부드럽게 섞는다
out = (out * soft + img * (1 - soft)).astype(np.uint8)
cv2.imwrite(a.dst, out)
if a.show: cv2.imwrite(a.show, mask)
print(a.dst, int(mask.sum() / 255), "px 메움")
