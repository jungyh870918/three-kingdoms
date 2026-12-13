# /// script
# requires-python = ">=3.11"
# dependencies = ["rembg[cpu]", "pillow", "numpy"]
# ///
"""무대 소품 내보내기 — 회색 바탕 소품 그림 → assets/art/props/KEY.webp

소품 그림은 art/tools/stage_blockout.py 의 소품 카메라(같은 각도 · 가로 3.4 m · 1024²)로 세운 밑그림을 따라 그렸다.
바닥 원점이 그림의 (0.5, 0.6445) 에 오므로 «자르지 않고» 캔버스 그대로 둔다 — 게임은 그 점을 바닥 자리에 맞춘다(js/theater.js PROP).
usage: uv run art/tools/prop_export.py KEY SRC [--size 768] [--key 45,85] [--fade-top .08]
  --key  rembg 가 놓친 얇은 천(깃발 등)을 바탕색과의 거리로 되살린다 (lo,hi)
  --fade-top  위가 화면 밖으로 나간 소품(깃대)의 윗가장자리를 부드럽게
"""
import argparse
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter
from rembg import remove, new_session

ROOT = Path(__file__).resolve().parents[2]
ap = argparse.ArgumentParser()
ap.add_argument("key"); ap.add_argument("src"); ap.add_argument("--size", type=int, default=768)
ap.add_argument("--key", dest="chroma", default=""); ap.add_argument("--fade-top", type=float, default=0)
a = ap.parse_args()
im = remove(Image.open(a.src).convert("RGB"), session=new_session("isnet-general-use"), post_process_mask=True).convert("RGBA")
arr = np.asarray(im).astype(np.float32); al = arr[..., 3] / 255
bg = np.array([184, 181, 174], np.float32)
if a.chroma:                                   # 바탕과 먼 색은 살린다 — rembg 와 합집합
    lo, hi = map(float, a.chroma.split(","))
    src = np.asarray(Image.open(a.src).convert("RGB")).astype(np.float32)
    d = np.sqrt(((src - bg) ** 2).sum(-1)); kal = np.clip((d - lo) / (hi - lo), 0, 1)
    arr[..., :3] = np.where((kal > al)[..., None], src, arr[..., :3])
    al = np.maximum(al, kal); arr[..., 3] = al * 255
m = Image.fromarray((al * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(.6))
al = np.minimum(al, np.asarray(m).astype(np.float32) / 255)
k = np.clip(arr[..., 3:4] / 255, .12, 1)
rgb = np.clip((arr[..., :3] - bg * (1 - k)) / k, 0, 255)
if a.fade_top:
    n = int(al.shape[0] * a.fade_top); al[:n] *= (np.linspace(0, 1, n) ** 1.4)[:, None]
out = Image.fromarray(np.dstack([rgb, al * 255]).astype(np.uint8), "RGBA").resize((a.size, a.size), Image.LANCZOS)
dst = ROOT / "assets/art/props" / f"{a.key}.webp"; dst.parent.mkdir(parents=True, exist_ok=True)
out.save(dst, "WEBP", quality=90, method=6); print(dst)
