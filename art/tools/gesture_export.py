# /// script
# requires-python = ">=3.11"
# dependencies = ["pillow", "numpy"]
# ///
"""몸짓 그림 내보내기 — BFL 몸짓 후보(검은 바탕 832×1248) → assets/art/cast/KEY@g2.webp + _meta.json 의 s

후보는 바탕 몸 그림을 같은 판(키 1080 px, art/factory/build_gesture_jobs.py)에 깔고 그렸다 →
  s   = 몸짓 그림 키 / 바탕 그림 키 (js/ui.js castH). 정수리~발이 바탕 몸과 같게(무릎은 0.72) 잰다. 손으로 줄 때는 --s.
  발  = 바탕 그림에서 «발 가운데가 그림 가운데에서 얼마나 비켜 있는가» 를 몸짓 그림에도 똑같이 맞춰 좌우를 덧댄다 —
        게임은 그림 가운데를 자리에 세우므로(translateX(-50%)) 몸짓으로 바뀌어도 발이 제자리에 있다.
  방향 = 무대 규약(js/ui.js facing): 앞모습은 화면 오른쪽 아래(+x)를, 뒷모습은 왼쪽 위(−x)를 본다.
        모델이 반대로 그렸으면 --flip 으로 뒤집어 맞춘다(LIUBEI@seat — 옥좌는 오른쪽 아래를 향한다).
  --base-src = 바탕 그림의 원본(몸짓이 그 그림을 고쳐 그린 것일 때, ChatGPT 35° 판). 원본 축척이 같으니
        s = 몸짓 자른 높이 / 바탕 자른 높이(원본 px) — 고개 숙임 · 읍 · 무릎으로 정수리가 내려가도 몸이 커지지 않는다.
        (정수리 규칙은 고개를 숙이면 3~8 % 크게 잡는다 — 2026-12-28 back.look · look 에서 확인)
usage: uv run art/tools/gesture_export.py KEY SRC [--s S | --base-src BSRC] [--keytop F] [--flip]
  KEY : GUANYU@order2 · GUANYU@back.kneel2 · LIUBEI@seat …  (바탕 = GUANYU · GUANYU@back)
"""
import argparse, json, subprocess, sys, tempfile
from pathlib import Path
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
CAST = ROOT / "assets/art/cast"
FIG = 1080                                   # 판 위 바탕 몸의 키(px)
KNEEL = .72                                  # 한쪽 무릎을 꿇은 키 / 선 키
SEAT = .74                                   # 의자(옥좌)에 앉은 키 / 선 키 — 발받침에 발을 올린 채
BOW = .94                                    # 읍(揖) — 허리를 스무 도쯤 굽혀 고개 숙인 키 / 선 키
ap = argparse.ArgumentParser(); ap.add_argument("key"); ap.add_argument("src")
ap.add_argument("--s", type=float, default=None); ap.add_argument("--keytop", type=float, default=0)
ap.add_argument("--base-src", default=None, help="바탕 그림의 원본 — 원본 축척으로 s 를 잰다")
ap.add_argument("--flip", action="store_true", help="좌우로 뒤집어 무대 규약 방향에 맞춘다")
ap.add_argument("--out", default=None, help="시험용 — 다른 폴더에 쓰고 _meta.json 은 건드리지 않는다")
a = ap.parse_args()
name, g = a.key.split("@", 1)
base = f"{name}@back" if g.startswith("back.") else name


def feet_cx(alpha):
    """맨 아래 5% 줄에서 불투명한 화소들의 가운데(x)."""
    A = alpha > 128; ys = np.where(A.any(1))[0]; y1 = ys.max(); y0 = y1 - max(3, int((y1 - ys.min()) * .05))
    xs = np.where(A[y0:y1 + 1])[1]
    return float(xs.mean())


b = Image.open(CAST / f"{base}.webp").convert("RGBA")
ps = FIG / b.height
d = (feet_cx(np.asarray(b.getchannel("A"))) - b.width / 2) * ps          # 바탕: 발이 가운데에서 비킨 만큼(판 px)

with tempfile.TemporaryDirectory() as t:
    bbj = Path(t) / "bb.json"
    cmd = ["uv", "run", str(ROOT / "art/tools/cast_export.py"), a.key, a.src, "--cut", "--bg", "dark", "--out", t, "--bbjson", str(bbj)]
    if a.keytop: cmd += ["--keytop", str(a.keytop)]
    if a.flip: cmd += ["--flip"]                                          # 판 bbox 안에서 뒤집으므로 아래 셈(x0 · x1)은 그대로 맞다
    subprocess.run(cmd, check=True, capture_output=True)
    info = json.loads(bbj.read_text()); im = Image.open(Path(t) / f"{a.key}.webp").convert("RGBA")
    if a.base_src:                                                        # 바탕 원본을 같은 방식으로 잘라 bbox 만 얻는다
        bbb = Path(t) / "bbb.json"; cmd2 = ["uv", "run", str(ROOT / "art/tools/cast_export.py"), base, a.base_src, "--cut", "--bg", "dark", "--out", t, "--bbjson", str(bbb)]
        if a.keytop: cmd2 += ["--keytop", str(a.keytop)]
        subprocess.run(cmd2, check=True, capture_output=True); bb0 = json.loads(bbb.read_text())["bb"]
x0, y0, x1, y1 = info["bb"]; f = im.height / (y1 - y0)
fg = x0 + feet_cx(np.asarray(im.getchannel("A"))) / f                    # 몸짓: 발 가운데(판 px)
c = fg - d if g != "seat" else (x0 + x1) / 2                              # 그림 가운데가 와야 할 곳 — 앉은 그림은 몸 가운데(좌우로 뒤집혀도 방석 위에)
hw = max(c - x0, x1 - c)
W = round(2 * hw * f); left = round((x0 - (c - hw)) * f)
out = Image.new("RGBA", (W, im.height), (0, 0, 0, 0)); out.alpha_composite(im, (left, 0))
dst = Path(a.out or CAST) / f"{a.key}.webp"; out.save(dst, "WEBP", quality=90, method=6)
mp = CAST / "_meta.json"; meta = json.loads(mp.read_text())
# 키 — 모델이 축척을 조금씩 바꾸므로 판의 bbox 를 믿지 않고 «정수리부터 발까지» 로 맞춘다(cast_export 와 같은 정수리 규칙):
#   선 몸짓은 바탕 몸과 같은 키, 무릎(한쪽 무릎을 꿇은 사람)은 선 키의 0.72, 읍하는 사람은 0.94
A = np.asarray(out.getchannel("A")) > 128; wid = A.sum(1); tg = int(np.argmax(wid > wid.max() * .16)) / out.height
s = (1 - meta.get(base, {}).get("top", 0)) / (1 - tg) * (KNEEL if "kneel" in g else SEAT if g == "seat" else BOW if "bow" in g else 1)
if a.base_src: s = (info["bb"][3] - info["bb"][1]) / (bb0[3] - bb0[1])
s = round(a.s if a.s is not None else s, 4)
if not a.out: meta[a.key] = {"s": s}; mp.write_text(json.dumps(meta, indent=1, sort_keys=True))
print(dst, out.size, "s", s, "발 비킴(판 px)", round(d, 1))
