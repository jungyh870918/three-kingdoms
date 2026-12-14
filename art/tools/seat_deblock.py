"""앉은 군주 — 엉덩이 밑 회색 돌받침 걷기 (BFL 이 «보이지 않는 검은 받침» 을 회색 돌로 그렸다).
usage: uv run --with scipy --with numpy --with pillow python art/tools/seat_deblock.py SRC_PNG CUT_WEBP BBJSON OUT_PNG
  CUT_WEBP · BBJSON 은 cast_export.py --bbjson 결과. OUT_PNG 는 검은 판(832×1248)에 되돌려 깐 깨끗한 원본 — gesture_export.py 로 내보낸다"""
import sys, json
import numpy as np
from PIL import Image
from scipy import ndimage as ndi
src = np.asarray(Image.open(sys.argv[1]).convert('RGB')).astype(np.float32)
cut = Image.open(sys.argv[2]).convert('RGBA'); bb = json.load(open(sys.argv[3]))['bb']
x0, y0, x1, y1 = bb; s = src[y0:y1, x0:x1]
s = np.asarray(Image.fromarray(s.astype(np.uint8)).resize(cut.size, Image.LANCZOS)).astype(np.float32)
mx, mn = s.max(2), s.min(2); sat = (mx - mn) / np.maximum(mx, 1)
H, W = mx.shape
grey = (sat < .32) & (mx < 170)
box = np.zeros_like(grey); box[int(H * .55):, :int(W * .42)] = True      # 돌은 왼쪽 아래
cand = ndi.binary_opening(grey & box, iterations=3)
lab, n = ndi.label(cand)
sizes = ndi.sum(np.ones_like(mx), lab, range(1, n + 1)) if n else []
keep = [i + 1 for i, z in enumerate(sizes) if z > H * W * .004]
block = np.isin(lab, keep)
block = ndi.binary_fill_holes(ndi.binary_closing(block, iterations=6))
block = ndi.binary_dilation(block, iterations=2)
a = np.asarray(cut).copy(); al = a[..., 3].astype(np.float32)
al[block] = 0
a[..., 3] = al.astype(np.uint8)
from scipy import ndimage as nd2
lab2, n2 = nd2.label(a[..., 3] > 20)
if n2 > 1:
    sz = nd2.sum(np.ones_like(mx), lab2, range(1, n2 + 1)); kp = np.zeros(n2 + 1, bool); kp[1:] = sz >= sz.max() * .003
    a[..., 3] = np.where(kp[lab2], a[..., 3], 0)
im = Image.fromarray(a, "RGBA"); bbx = im.getchannel("A").point(lambda v: 255 if v > 20 else 0).getbbox(); im = im.crop(bbx)
# 원본 판(검은 바탕 832×1248)의 같은 자리에 되돌려 깐다 — gesture_export 가 다시 오려 쓰도록
full = Image.new("RGB", (832, 1248), (0, 0, 0)); sc = (y1 - y0) / cut.height
im2 = Image.fromarray(a, "RGBA").resize((round(cut.width * sc), y1 - y0), Image.LANCZOS)
full.paste(im2, (x0, y0), im2); full.save(sys.argv[4]); print("block px", int(block.sum()))
