# /// script
# requires-python = ">=3.11"
# dependencies = ["pillow", "numpy"]
# ///
"""전장(육각 회화 지형) 그림을 내보낸다 — js/battle_field.js 가 쓴다.

  산 : art/map/relief/ 의 산 그림(천하 지도와 같은 붓)을 받침 땅을 녹여(feather) assets/art/field/m_<종류>_<n>.webp 로
  땅 : art/map/ground/ 의 풀밭 · 황토 질감을 f_<이름>.webp 로

usage: uv run art/tools/field_sprites.py
"""
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parents[2]
SRC, GROUND, OUT = ROOT / "art/map/relief", ROOT / "art/map/ground", ROOT / "assets/art/field"
MOUNTS = ["snow", "ridge", "red", "hillg", "hillo", "karst"]


def feather(im):
    """산 밑에 붙은 받침 땅을 아래쪽만 서서히 투명하게 (봉우리 윤곽은 또렷하게) — map_relief.py 와 같은 법"""
    a_ = im.getchannel("A")
    r = max(2, int(im.width * .07))
    core = a_.point(lambda v: 255 if v > 128 else 0).filter(ImageFilter.MinFilter(2 * (r // 2) + 1)).filter(ImageFilter.GaussianBlur(r * .9))
    A0 = np.asarray(a_, np.float32) / 255
    Ac = np.asarray(core, np.float32) / 255
    yy = np.linspace(0, 1, im.height, dtype=np.float32)[:, None]
    w = np.clip((yy - .38) / .34, 0, 1); w = w * w * (3 - 2 * w)
    A1 = A0 * (1 - w + w * np.clip(Ac * 1.25, 0, 1))
    rgb = np.asarray(im, np.float32)[..., :3] * (1 - w[..., None] * .12)
    return Image.fromarray(np.dstack([np.clip(rgb, 0, 255), A1 * 255]).astype(np.uint8), "RGBA")


OUT.mkdir(parents=True, exist_ok=True)
for kind in MOUNTS:
    for p in sorted(SRC.glob(f"{kind}_*.png")):
        im = Image.open(p).convert("RGBA")
        im = im.crop(im.getchannel("A").getbbox())
        im = im.resize((480, round(im.height * 480 / im.width)), Image.LANCZOS)
        out = OUT / f"m_{p.stem}.webp"
        feather(im).save(out, "WEBP", quality=86, method=6)
        print(out.relative_to(ROOT), im.size, f"{out.stat().st_size // 1024}KB")
for name in ["meadow", "loess"]:
    im = Image.open(GROUND / f"{name}.png").convert("RGB")
    im = im.resize((768, 768), Image.LANCZOS)
    out = OUT / f"f_{name}.webp"
    im.save(out, "WEBP", quality=84, method=6)
    print(out.relative_to(ROOT), im.size, f"{out.stat().st_size // 1024}KB")
