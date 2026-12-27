# /// script
# requires-python = ">=3.11"
# dependencies = ["pillow", "numpy"]
# ///
"""승인 초상 → assets/art/portraits/<이름>.webp (640×960, 2:3). 게임이 읽는 자리.

우선순위: art/factory/approved/portrait/<이름>.png (로컬 팩토리 승인) > assets/portraits/source (정본)
        > assets/portraits/candidates/<이름>/ 의 채택본 (PICK 에 번호가 있으면 그 번호, 없으면 첫 장)
REJECT 의 인물은 후보를 쓰지 않는다.

구도(2026-12-26): 모든 초상의 얼굴 크기 · 눈높이 · 좌우 위치를 한 기준(눈높이 37.5% · 눈~입 13% · 가운데)에 맞춘다.
깃털 장수(frame_normalize.PLUME)만 깃털이 다 보이게 조금 멀리서(눈높이 45% · 눈~입 11.2%).
얼굴 위치는 assets/portraits/framing.jsonl(art/tools/measure_portraits.py 가 잰 것)에서 읽는다.
원본이 바뀌었는데 다시 재지 않았거나, 띠 안에서 맞출 수 없으면 예전처럼 가운데를 자른다(fit23) — 끝에 이름을 알린다.
usage: python3 art/tools/export_portraits.py [이름 ...]
"""
import json
import sys
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "art/tools"))
from frame_normalize import BAND, PLUME, PLUME_BAND, PLUME_STD, RELAXED, apply, plan  # noqa: E402

OUT = ROOT / "assets/art/portraits"
FRAMING = ROOT / "assets/portraits/framing.jsonl"
PICK = {"마등": 1}
REJECT = {"유선"}


def source_of(n):
    ap = ROOT / f"art/factory/approved/portrait/{n}.png"
    if ap.exists():
        return ap
    sp = ROOT / f"assets/portraits/source/{n}.png"
    if sp.exists():
        return sp
    if n not in REJECT:
        c = sorted((ROOT / f"assets/portraits/candidates/{n}").glob("*.png"))
        if c:
            return c[PICK.get(n, 1) - 1]
    return None


def fit23(im):
    w, h = im.size; tw, th = w, int(w * 1.5)
    if th > h: th, tw = h, int(h / 1.5)
    top = int((h - th) * 0.25); left = (w - tw) // 2
    return im.crop((left, top, left + tw, top + th)).resize((640, 960), Image.LANCZOS)


def framed(n, src, im, meas):
    r = meas.get(n)
    if not r or r.get("file") != str(src.relative_to(ROOT)) or "eyeY" not in r or tuple(im.size) != (r["w"], r["h"]):
        return None, "재지 않음"
    if n in PLUME:  # 깃털 장수는 조금 멀리서
        # 원본이 이미 깃털 구도(2:3, 눈높이 · 눈입거리가 띠 안)로 그려졌으면 통째로 — 다시 자르면 깃털 끝이 잘린다
        em, ey = r["mouthY"] - r["eyeY"], r["eyeY"]
        if abs(im.size[0] / im.size[1] - 2 / 3) < 0.005 and PLUME_BAND["EM"][0] <= em <= PLUME_BAND["EM"][1] \
                and PLUME_BAND["EY"][0] <= ey <= PLUME_BAND["EY"][1]:
            return im.resize((640, 960), Image.LANCZOS), "깃털"
        p = plan(r, PLUME_BAND, PLUME_STD)
        return (apply(im, p), "깃털") if p else (None, "띠 밖")
    p = plan(r) or plan(r, RELAXED)
    if not p:
        return None, "띠 밖"
    return apply(im, p), ("기준" if plan(r) else "넓은 띠")


def main(only):
    OUT.mkdir(parents=True, exist_ok=True)
    meas = {}
    if FRAMING.exists():
        for line in FRAMING.read_text(encoding="utf-8").splitlines():
            r = json.loads(line)
            meas[r["name"]] = r
    names = sorted(p.stem for p in (ROOT / "assets/portraits/prompts/characters").glob("*.txt"))
    if only:
        names = [n for n in names if n in only]
    made, missing, loose, unframed = 0, [], [], []
    for n in names:
        src = source_of(n)
        if not src:
            missing.append(n); continue
        im = Image.open(src).convert("RGB")
        out, how = framed(n, src, im, meas)
        if out is None:
            out = fit23(im); unframed.append(f"{n}({how})")
        elif how == "넓은 띠":
            loose.append(n)
        out.save(OUT / f"{n}.webp", quality=84, method=6)
        made += 1
    print("exported", made, "missing", len(missing), missing)
    print("구도 넓은 띠", len(loose), loose)
    print("구도 못 맞춤(가운데 자름)", len(unframed), unframed)


if __name__ == "__main__":
    main(set(sys.argv[1:]))
