# /// script
# requires-python = ">=3.11"
# dependencies = ["pillow", "numpy", "rembg[cpu]"]
# ///
"""승인된 후보를 게임 자산으로 내보낸다 — 무엇을 어디서 가져왔는지 art/factory/approvals.jsonl 에 남긴다.

usage: uv run art/tools/export_art.py MODE SRC DEST [--w 1344] [--q 80] [--size 128] [--note "..."]

MODE
  photo  : 그대로 줄여 webp (무대 · 장면 · 타이틀 · 지도 · 질감)
  plate  : 흰 종이 위 먹 획 → 먹색 + 알파 (이름판 --brushplate)
  mask   : 흰 종이 위 먹 → 검정 + 알파 (초상 가장자리 --brushmask)
  cut    : 회색 바탕 물체 → 투명 배경, 경계상자로 잘라 정사각 --size (아이콘 · 부대 말)
DEST 는 저장소 기준 경로 (예: assets/art/stages/THRONE.webp). 확장자로 형식이 정해진다.
"""
import argparse, json, datetime
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parents[2]
ap = argparse.ArgumentParser()
ap.add_argument("mode", choices=["photo", "plate", "mask", "cut"])
ap.add_argument("src"); ap.add_argument("dest")
ap.add_argument("--w", type=int, default=0, help="photo: 이 너비로 줄인다")
ap.add_argument("--q", type=int, default=80)
ap.add_argument("--size", type=int, default=128)
ap.add_argument("--pad", type=float, default=0.04)
ap.add_argument("--keep", action="store_true", help="cut: 정사각으로 채우지 않고 경계상자 비율 그대로, 너비를 --size 로")
ap.add_argument("--ink", default="", help="plate: 먹 색 r,g,b (기본 16,12,9)")
ap.add_argument("--note", default="")
a = ap.parse_args()

src = Image.open(a.src)
dest = ROOT / a.dest
dest.parent.mkdir(parents=True, exist_ok=True)


def ink_alpha(im, lo=40, hi=215):
    """밝기 → 먹의 짙기. 종이(hi 이상)는 0, 짙은 먹(lo 이하)은 255."""
    g = np.asarray(im.convert("L"), dtype=np.float32)
    al = np.clip((hi - g) / (hi - lo), 0, 1) * 255
    return Image.fromarray(al.astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.6))


if a.mode == "photo":
    im = src.convert("RGB")
    if a.w and im.width > a.w:
        im = im.resize((a.w, round(im.height * a.w / im.width)), Image.LANCZOS)
elif a.mode in ("plate", "mask"):
    al = ink_alpha(src)
    col = (tuple(int(v) for v in a.ink.split(",")) if a.ink else (16, 12, 9)) if a.mode == "plate" else (0, 0, 0)
    im = Image.new("RGBA", src.size, col + (0,)); im.putalpha(al)
    bb = al.point(lambda v: 255 if v > 10 else 0).getbbox()
    if bb: im = im.crop(bb)
    if a.w and im.width > a.w:
        im = im.resize((a.w, round(im.height * a.w / im.width)), Image.LANCZOS)
else:  # cut
    from rembg import remove, new_session
    im = remove(src.convert("RGB"), session=new_session("isnet-general-use"), post_process_mask=True)
    bb = im.getchannel("A").point(lambda v: 255 if v > 24 else 0).getbbox()
    if bb: im = im.crop(bb)
if a.mode == "cut" and a.keep:
    im = im.resize((a.size, round(im.height * a.size / im.width)), Image.LANCZOS)
elif a.mode == "cut":
    side = int(max(im.size) * (1 + 2 * a.pad))
    c = Image.new("RGBA", (side, side), (0, 0, 0, 0))
    c.paste(im, ((side - im.width) // 2, (side - im.height) // 2), im)
    im = c.resize((a.size, a.size), Image.LANCZOS)

ext = dest.suffix.lower()
if ext == ".webp":
    im.save(dest, "WEBP", quality=a.q, method=6)
elif ext == ".png":
    im.save(dest, optimize=True)
else:
    im.convert("RGB").save(dest, quality=a.q)

rec = {"at": datetime.datetime.now().isoformat(timespec="seconds"), "mode": a.mode,
       "src": str(Path(a.src).resolve().relative_to(ROOT)) if Path(a.src).resolve().is_relative_to(ROOT) else a.src,
       "dest": a.dest, "size": list(im.size), "bytes": dest.stat().st_size, "note": a.note}
with open(ROOT / "art/factory/approvals.jsonl", "a", encoding="utf-8") as f:
    f.write(json.dumps(rec, ensure_ascii=False) + "\n")
print(a.dest, im.size, f"{dest.stat().st_size // 1024}KB")
