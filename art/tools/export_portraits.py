# /// script
# requires-python = ">=3.11"
# dependencies = ["pillow"]
# ///
"""승인 초상 → assets/art/portraits/<이름>.webp (640×960, 2:3). 게임이 읽는 자리.

우선순위: art/factory/approved/portrait/<이름>.png (로컬 팩토리 승인) > assets/portraits/source (정본)
        > assets/portraits/candidates/<이름>/ 의 채택본 (PICK 에 번호가 있으면 그 번호, 없으면 첫 장)
REJECT 의 인물은 후보를 쓰지 않는다.
"""
from pathlib import Path
from PIL import Image
ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "assets/art/portraits"; OUT.mkdir(parents=True, exist_ok=True)
PICK = {"마등": 1}
REJECT = {"유선"}
def fit23(im):
    w, h = im.size; tw, th = w, int(w * 1.5)
    if th > h: th, tw = h, int(h / 1.5)
    top = int((h - th) * 0.25); left = (w - tw) // 2
    return im.crop((left, top, left + tw, top + th)).resize((640, 960), Image.LANCZOS)
names = sorted(p.stem for p in (ROOT / "assets/portraits/prompts/characters").glob("*.txt"))
made, missing = 0, []
for n in names:
    src = None
    ap = ROOT / f"art/factory/approved/portrait/{n}.png"
    if ap.exists(): src = ap
    elif (ROOT / f"assets/portraits/source/{n}.png").exists(): src = ROOT / f"assets/portraits/source/{n}.png"
    elif n not in REJECT:
        c = sorted((ROOT / f"assets/portraits/candidates/{n}").glob("*.png"))
        if c: src = c[PICK.get(n, 1) - 1]
    if not src: missing.append(n); continue
    fit23(Image.open(src).convert("RGB")).save(OUT / f"{n}.webp", quality=84, method=6)
    made += 1
print("exported", made, "missing", len(missing), missing)
