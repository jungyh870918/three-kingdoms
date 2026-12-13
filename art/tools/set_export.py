# /// script
# requires-python = ">=3.11"
# dependencies = ["pillow"]
# ///
"""무대 그림 내보내기 — 팩토리 후보 PNG(1664×1040) → assets/art/sets/KEY.webp

무대 그림은 art/tools/stage_blockout.py 의 한 카메라로 세운 밑그림 위에 그렸으므로 자르거나 늘리지 않는다
(바닥 좌표 → 화면 식이 그림 전체를 기준으로 한다, js/theater.js).
usage: uv run art/tools/set_export.py [--gamma G] KEY SRC [KEY SRC ...]
  --gamma G  어두운 그림을 밝힌다 (G>1 이면 중간톤을 올리고 검정 · 흰색은 그대로). 뒤따르는 KEY SRC 모두에
"""
import sys
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
args = sys.argv[1:]
gamma = 1.0
if args[:1] == ["--gamma"]: gamma = float(args[1]); args = args[2:]
assert args and len(args) % 2 == 0, __doc__
lut = [round(255 * (i / 255) ** (1 / gamma)) for i in range(256)] * 3
for key, src in zip(args[::2], args[1::2]):
    im = Image.open(src).convert("RGB")
    if gamma != 1.0: im = im.point(lut)
    assert im.size == (1664, 1040), f"{src}: {im.size} — 무대 틀은 1664×1040"
    dst = ROOT / "assets/art/sets" / f"{key}.webp"
    dst.parent.mkdir(parents=True, exist_ok=True)
    im.save(dst, "WEBP", quality=88, method=6)
    print(dst.relative_to(ROOT), dst.stat().st_size // 1024, "KB")
