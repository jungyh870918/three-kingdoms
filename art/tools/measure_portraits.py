"""초상 원본마다 얼굴 위치(눈 · 입 · 얼굴 상자)를 재어 assets/portraits/framing.jsonl 에 적는다 — export_portraits.py 가 구도를 맞출 때 읽는다.

원본은 export_portraits.py 와 같은 우선순위로 고른다. 재는 것은 macOS Vision(art/tools/face_measure.swift)이라 macOS 에서만 돈다.
usage: python3 art/tools/measure_portraits.py [이름 ...]   (이름을 주면 그 인물만 다시 잰다)
"""
import json
import os
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "art/tools"))
from export_portraits import source_of  # noqa: E402

OUT = ROOT / "assets/portraits/framing.jsonl"
BIN = Path.home() / ".cache/three-kingdoms/face_measure"
SWIFT = ROOT / "art/tools/face_measure.swift"


def ensure_bin():
    if not BIN.exists() or BIN.stat().st_mtime < SWIFT.stat().st_mtime:
        BIN.parent.mkdir(parents=True, exist_ok=True)
        subprocess.run(["swiftc", "-O", str(SWIFT), "-o", str(BIN)], check=True)


def main(only):
    ensure_bin()
    names = sorted(p.stem for p in (ROOT / "assets/portraits/prompts/characters").glob("*.txt"))
    if only:
        names = [n for n in names if n in only]
    have = {}
    if OUT.exists():
        for line in OUT.read_text(encoding="utf-8").splitlines():
            r = json.loads(line)
            have[r["name"]] = r
    jobs = [(n, source_of(n)) for n in names]
    jobs = [(n, s) for n, s in jobs if s]
    res = subprocess.run([str(BIN)] + [str(s) for _, s in jobs], capture_output=True, text=True, check=True)
    for (n, s), line in zip(jobs, res.stdout.splitlines()):
        r = json.loads(line)
        if "eyeY" not in r:
            # 큰 그림에서 얼굴을 못 찾으면 작게 줄여 한 번 더 — 좌표는 0~1 이라 그대로 쓴다
            import tempfile
            from PIL import Image
            with tempfile.TemporaryDirectory() as td:
                im = Image.open(s).convert("RGB")
                small = Path(td) / "small.png"
                im.resize((640, round(640 * im.size[1] / im.size[0])), Image.LANCZOS).save(small)
                r2 = json.loads(subprocess.run([str(BIN), str(small)], capture_output=True, text=True, check=True).stdout)
            if "eyeY" in r2:
                r = {**r2, "w": im.size[0], "h": im.size[1], "small": True}
        r["name"], r["file"] = n, str(s.relative_to(ROOT))
        have[n] = r
    OUT.write_text("".join(json.dumps(have[k], ensure_ascii=False) + "\n" for k in sorted(have)), encoding="utf-8")
    bad = [k for k in sorted(have) if "eyeY" not in have[k]]
    print("measured", len(jobs), "total", len(have), "no face", bad)


if __name__ == "__main__":
    main(set(sys.argv[1:]))
