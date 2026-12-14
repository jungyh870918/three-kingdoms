# /// script
# requires-python = ">=3.11"
# dependencies = ["rembg[cpu]", "pillow", "numpy", "scipy"]
# ///
"""무대 배우(전신) 내보내기 — 투명 PNG/원본 → assets/art/cast/KEY.webp

모든 배우는 «오른쪽을 향한 3/4» 으로 저장한다(정본 MASTER 029~039 대부분이 그렇다).
왼쪽을 보는 그림은 --flip 으로 뒤집어 맞춘다. 게임(js/ui.js)은 상대 쪽을 보도록 다시 뒤집는다.

usage:
  uv run art/tools/cast_export.py KEY SRC [--flip] [--cut] [--bg dark|grey] [--h 960] [--top F] [--keytop .3]
    SRC  : 알파가 있는 PNG(이미 오려 둔 것) 또는 --cut 과 함께 회색 바탕 원본
    --bg : 오리기 전 바탕 — 가장자리에 묻은 바탕색을 걷어 낸다(dark=정본의 검은 바탕, grey=팩토리의 회색 바탕)
"""
import argparse
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parents[2]
ap = argparse.ArgumentParser()
ap.add_argument("key"); ap.add_argument("src")
ap.add_argument("--flip", action="store_true"); ap.add_argument("--cut", action="store_true")
ap.add_argument("--bg", default="dark"); ap.add_argument("--h", type=int, default=960)
ap.add_argument("--top", type=float, default=None)
ap.add_argument("--keytop", type=float, default=0, help="검은 바탕 원본에서 위에서부터 이만큼(몸 키의 몫, 1=전부)은 밝기로도 오린다 — 검은 관이 잘리거나 옷에 구멍이 날 때")
ap.add_argument("--out", default=str(ROOT / "assets/art/cast"))
ap.add_argument("--bbjson", default=None, help="잘라 낸 범위(원본 화소)와 줄인 배율을 적어 둘 JSON — 몸짓 그림을 바탕 몸과 같은 축척으로 맞출 때(art/tools/gesture_export.py)")
a = ap.parse_args()

im = Image.open(a.src)
src_rgb = np.asarray(im.convert("RGB")).astype(np.float32)
if a.cut or im.mode != "RGBA":
    from rembg import remove, new_session
    im = remove(im.convert("RGB"), session=new_session("isnet-general-use"), post_process_mask=True)
im = im.convert("RGBA")
arr = np.asarray(im).astype(np.float32)
al = arr[..., 3] / 255.0
if a.keytop > 0:
    # 검은 옻칠 관(면류관 · 관모)은 검은 바탕과 붙어 rembg 가 바탕으로 잘라 내고, 무늬 많은 옷에 구멍을 내기도 한다 →
    # 위에서부터 keytop 만큼에서 «바탕(밝기 0~6)보다 밝은 것» 중 몸에 닿은 덩어리를 되살린다
    from scipy import ndimage as ndi
    L = src_rgb.max(2)
    body = al > .5; ys = np.where(body.any(1))[0]
    t0, t1 = ys.min(), ys.min() + int((ys.max() - ys.min()) * a.keytop)
    m = ndi.binary_closing(L > 14, iterations=2)
    # 작은 구멍(옻칠 관의 어두운 판 · 무늬 사이)만 메운다 — 팔과 몸 사이 · 구슬 발 사이 같은 큰 틈은 바탕으로 둔다
    hl, hn = ndi.label(~m & ndi.binary_fill_holes(m))
    if hn:
        hs = ndi.sum(np.ones_like(L), hl, range(1, hn + 1)); small = np.zeros(hn + 1, bool); small[1:] = hs < m.sum() * .002
        m |= small[hl]
    lab_, _ = ndi.label(m); touch = np.unique(lab_[ndi.binary_dilation(body, iterations=3) & m])
    m &= np.isin(lab_, touch[touch > 0])
    reg = np.zeros_like(m); reg[max(0, t0 - int(.12 * (ys.max() - ys.min()))): t1] = True
    soft = np.clip((L - 8) / 22, 0, 1); soft = np.maximum(soft, ndi.binary_erosion(m, iterations=1))
    al = np.maximum(al, np.where(m & reg, soft, 0))
    arr[..., :3] = np.where((m & reg)[..., None], src_rgb, arr[..., :3])
# 정본 몇 장(제갈량 030 · 034 · 039)은 원본 테두리에 노랑 · 빨강 점선이 묻어 있다 →
# 가장자리 띠(안쪽 6px) 안의 «채도 높은 노랑~빨강» 만 지운다. 안쪽 그림은 건드리지 않는다
inner = Image.fromarray((al > .1).astype(np.uint8) * 255)
for _ in range(4): inner = inner.filter(ImageFilter.MinFilter(5))
band = (al > .02) & (np.asarray(inner) < 128)
r, g, b = arr[..., 0], arr[..., 1], arr[..., 2]
mx, mn = np.maximum(np.maximum(r, g), b), np.minimum(np.minimum(r, g), b)
sat = (mx - mn) / np.maximum(mx, 1)
fringe = band & (sat > .45) & (mx > 100) & (r >= mx - 1) & (b <= mn + 1)      # 색상 0~60° (빨강~노랑)
al = np.where(fringe, 0, al)
# 몸에서 떨어진 작은 조각(점 · 티끌)은 버린다 — 가장 큰 덩어리의 0.3% 보다 작은 것
from scipy import ndimage
lab, n = ndimage.label(al > .08)
if n > 1:
    size = ndimage.sum(np.ones_like(al), lab, range(1, n + 1))
    keep = np.zeros(n + 1, bool); keep[1:] = size >= size.max() * .003
    al = np.where(keep[lab], al, 0)
arr[..., 3] = al * 255
# 가장자리 한 겹을 걷고(바탕이 묻은 테두리) 반 픽셀 부드럽게
m = Image.fromarray((al * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(.6))
al2 = np.minimum(al, np.asarray(m).astype(np.float32) / 255.0)
# 바탕색 걷어 내기: 반투명 가장자리 색 = 전경·α + 바탕·(1−α) 였다 → 전경만 되살린다
bg = np.array([10, 8, 6], np.float32) if a.bg == "dark" else np.array([184, 181, 174], np.float32)
rgb = arr[..., :3]
k = np.clip(al, .12, 1)[..., None]
rgb = np.clip((rgb - bg * (1 - k)) / k, 0, 255)
out = np.dstack([rgb, al2 * 255]).astype(np.uint8)
im = Image.fromarray(out, "RGBA")
bb = im.getchannel("A").point(lambda v: 255 if v > 20 else 0).getbbox()
im = im.crop(bb)
if a.flip: im = im.transpose(Image.FLIP_LEFT_RIGHT)
if im.height > a.h: im = im.resize((round(im.width * a.h / im.height), a.h), Image.LANCZOS)
if a.bbjson: Path(a.bbjson).write_text(__import__("json").dumps({"bb": list(bb), "out": list(im.size), "flip": a.flip}))
Path(a.out).mkdir(parents=True, exist_ok=True)
dst = Path(a.out) / f"{a.key}.webp"
im.save(dst, "WEBP", quality=90, method=6)
# 키 재기 — 머리 위로 가늘게 솟은 것(창날 · 깃 · 깃대)은 키에 넣지 않는다.
# 위에서부터 «불투명한 폭이 가장 넓은 줄의 16%» 를 넘는 첫 줄이 몸(머리 · 관)의 시작
A = np.asarray(im.getchannel("A")) > 128
wid = A.sum(1); top = int(np.argmax(wid > wid.max() * .16))
if a.top is not None: top = int(a.top * im.height)      # 깃털 · 관 장식이 넓게 퍼진 그림 — 정수리를 손으로 준다
import json
mp = Path(a.out) / "_meta.json"
meta = json.loads(mp.read_text()) if mp.exists() else {}
base = a.key.split("@")[0]
# 손으로 맞춘 키(k — 여인 · 아이 · 노인)는 다시 내보내도 지킨다. 뒷모습(@back)은 정수리 자리가 앞모습과 달라 따로 잰다
old = meta.get(base, {})
if "@" not in a.key or base not in meta:
    meta[base] = {**old, "top": round(top / im.height, 4), **({"k": .64} if base.startswith("KNEEL_") and "k" not in old else {})}
if a.key.endswith("@back"):
    meta[a.key] = {**({"k": old["k"]} if "k" in old else {}), "top": round(top / im.height, 4)}
mp.write_text(json.dumps(meta, indent=1, sort_keys=True))
print(dst, im.size, "top", round(top / im.height, 3))
