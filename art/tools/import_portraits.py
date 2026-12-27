"""ChatGPT 로 새로 그린 초상 원본을 게임에 들인다 — 명암 톤을 기존 컬렉션에 맞추고, 정본 자리에 두고, 구도를 맞춰 내보낸다.

1) 톤: 새 그림 묶음 전체의 밝기(L*) 분포를 기존 컬렉션(게임 초상 중 이번에 바꾸지 않는 것)의 분포에 분위 대응으로 맞춘다.
   어둠 · 중간톤만 내리고 밝히지는 않는다. 따뜻함(b*) · 색(a*)은 두 묶음 평균의 차만큼 옮기고,
   빛 받은 피부 · 금속일수록 금빛(바니시)을 조금 더한다. 묶음 전체에 같은 곡선 → 인물끼리 밝기 차이는 남는다.
   통계는 게임에 보이는 구도(맞춘 창) 안에서만 잰다.
2) 자리: assets/portraits/source/<이름>.png (정본). 있던 정본은 BACKUP 으로, 로컬 팩토리 승인본은 approved/portrait_retired 로 옮긴다.
3) 구도: measure_portraits.py → export_portraits.py 로 assets/art/portraits/<이름>.webp.

usage: python3 art/tools/import_portraits.py 원본폴더 [이름 ...]    (이름을 안 주면 폴더의 모든 <이름>.png)
"""
import json
import shutil
import subprocess
import sys
from pathlib import Path

import numpy as np
from PIL import Image

np.seterr(all="ignore")  # macOS Accelerate matmul 의 헛경고
ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "art/tools"))
from frame_normalize import RELAXED, apply as frame_apply, plan  # noqa: E402
import measure_portraits  # noqa: E402
import export_portraits  # noqa: E402

SOURCE = ROOT / "assets/portraits/source"
APPROVED = ROOT / "art/factory/approved/portrait"
RETIRED = ROOT / "art/factory/approved/portrait_retired"
BACKUP = ROOT / "art/chatgpt-archive/TK_PORTRAIT_DIRECTOR_20261226/replaced"
PORT = ROOT / "assets/art/portraits"
WARM_B, WARM_A, CHROMA_UP = 2.3, -0.9, 0.06
M = np.array([[0.4124, 0.3576, 0.1805], [0.2126, 0.7152, 0.0722], [0.0193, 0.1192, 0.9505]])
WP = np.array([0.95047, 1.0, 1.08883])


def to_lab(rgb):
    c = rgb / 255.0
    c = np.where(c > 0.04045, ((c + 0.055) / 1.055) ** 2.4, c / 12.92)
    xyz = c @ M.T / WP
    f = np.where(xyz > 0.008856, np.cbrt(xyz), 7.787 * xyz + 16 / 116)
    return np.stack([116 * f[..., 1] - 16, 500 * (f[..., 0] - f[..., 1]), 200 * (f[..., 1] - f[..., 2])], -1)


def to_rgb(lab):
    fy = (lab[..., 0] + 16) / 116
    f = np.stack([fy + lab[..., 1] / 500, fy, fy - lab[..., 2] / 200], -1)
    xyz = np.where(f ** 3 > 0.008856, f ** 3, (f - 16 / 116) / 7.787) * WP
    c = np.clip(xyz @ np.linalg.inv(M).T, 0, 1)
    c = np.where(c > 0.0031308, 1.055 * c ** (1 / 2.4) - 0.055, 12.92 * c)
    return np.clip(c * 255 + 0.5, 0, 255).astype(np.uint8)


def stats_region(im):
    """게임에 보이는 2:3 창을 400×600 으로 줄여, 모서리 · 가장자리를 조금 빼고."""
    im = im.convert("RGB").resize((400, 600), Image.LANCZOS)
    return np.asarray(im.crop((16, 16, 384, 584))).astype(np.float32)


def measure(paths):
    measure_portraits.ensure_bin()
    out = subprocess.run([str(measure_portraits.BIN)] + [str(p) for p in paths], capture_output=True, text=True, check=True)
    return [json.loads(x) for x in out.stdout.splitlines()]


def framed_preview(path, r):
    im = Image.open(path).convert("RGB")
    p = plan(r) or plan(r, RELAXED) if "eyeY" in r else None
    return frame_apply(im, p, 400, 600) if p else export_portraits.fit23(im).resize((400, 600))


def main(src_dir, names):
    src_dir = Path(src_dir)
    if not names:
        names = sorted(p.stem for p in src_dir.glob("*.png"))
    paths = [src_dir / f"{n}.png" for n in names]
    for p in paths:
        assert p.exists(), p
    # 1) 톤 곡선 — 기존: 이번에 바꾸지 않는 게임 초상(로컬 승인본 제외)
    replacing = set(names) | {p.stem for p in APPROVED.glob("*.png")}
    old_L, old_ab = [], []
    for p in sorted(PORT.glob("*.webp")):
        if p.stem in replacing:
            continue
        lab = to_lab(stats_region(Image.open(p)))
        old_L.append(lab[..., 0].ravel()[::7]); old_ab.append(lab[..., 1:].reshape(-1, 2).mean(0))
    meas = measure(paths)
    new_L, new_ab = [], []
    for p, r in zip(paths, meas):
        lab = to_lab(stats_region(framed_preview(p, {**r})))
        new_L.append(lab[..., 0].ravel()[::7]); new_ab.append(lab[..., 1:].reshape(-1, 2).mean(0))
    q = np.linspace(0, 100, 201)
    src = np.percentile(np.concatenate(new_L), q)
    dst = np.percentile(np.concatenate(old_L), q)
    src[0], dst[0], src[-1], dst[-1] = 0, 0, 100, 100
    src = np.maximum.accumulate(src + np.arange(len(src)) * 1e-6)
    dst = np.minimum(dst, src)  # 밝히지는 않는다
    d_ab = np.mean(old_ab, 0) - np.mean(new_ab, 0)
    print(f"기존 {len(old_L)}장 · 새 {len(new_L)}장 · 곡선(새→기존)", [(round(float(s), 1), round(float(d), 1)) for s, d in zip(src[::25], dst[::25])], "ab", d_ab.round(2))
    # 2) 보정해서 정본 자리에
    SOURCE.mkdir(parents=True, exist_ok=True); BACKUP.mkdir(parents=True, exist_ok=True)
    for n, p in zip(names, paths):
        lab = to_lab(np.asarray(Image.open(p).convert("RGB")).astype(np.float32))
        L = lab[..., 0]
        lab[..., 0] = np.interp(L, src, dst)
        lab[..., 1] += d_ab[0]; lab[..., 2] += d_ab[1]
        t = np.clip((lab[..., 0] - 8) / 24, 0, 1); t = t * t * (3 - 2 * t)
        lab[..., 2] += WARM_B * t; lab[..., 1] += WARM_A * t
        lab[..., 1:] *= (1 + CHROMA_UP * t)[..., None]
        dst_path = SOURCE / f"{n}.png"
        if dst_path.exists() and not (BACKUP / f"{n}.png").exists():
            shutil.copy2(dst_path, BACKUP / f"{n}.png")
        Image.fromarray(to_rgb(lab)).save(dst_path, optimize=True)
        ap = APPROVED / f"{n}.png"
        if ap.exists():
            RETIRED.mkdir(parents=True, exist_ok=True)
            shutil.move(str(ap), RETIRED / f"{n}.png")
    json.dump({"src": src.tolist(), "dst": dst.tolist(), "d_ab": d_ab.tolist(), "names": names},
              open(BACKUP / "tone_curve.json", "w"), ensure_ascii=False)
    # 3) 구도 — 재고 내보낸다
    measure_portraits.main(set(names))
    export_portraits.main(set(names))


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2:])
