# /// script
# requires-python = ">=3.11"
# dependencies = ["pillow"]
# ///
"""기존 후보(assets/portraits/candidates)를 «기대 관모 · 나이» 라벨과 함께 20명씩 시트로 — 디렉터 검수용."""
import re, subprocess, sys
from pathlib import Path
ROOT = Path(__file__).resolve().parents[2]
CH = ROOT / "assets/portraits/prompts/characters"
CA = ROOT / "assets/portraits/candidates"
OUT = Path(sys.argv[1]); OUT.mkdir(parents=True, exist_ok=True)
HW = [("pheasant", "깃투"), ("face-guard", "면갑"), ("war helmet", "투구"), ("frontier", "털모"), ("jinxian", "진현관"),
      ("mianguan", "면류"), ("emperor", "면류"), ("lunjin", "윤건"), ("war-turban", "두건"), ("head cloth", "포건"),
      ("Daoist", "도관"), ("bare-headed", "맨머리"), ("tribal", "깃장식")]
AGE = {"teens": "10", "twenties": "20", "thirties to forties": "35", "fifties": "50", "sixties": "60", "seventies": "70"}
src = {p.stem for p in (ROOT / "assets/portraits/source").glob("*.png")}
rows = []
for d in sorted(CA.iterdir()):
    if not d.is_dir() or d.name in src: continue
    imgs = sorted(d.glob("*.png"))
    if not imgs: continue
    body = (CH / f"{d.name}.txt").read_text(encoding="utf-8")
    w = (re.search(r"^wearing (.+)$", body, re.M) or [None, ""])[1]
    hw = next((k for s, k in HW if s in w), "?")
    a = re.search(r"in his (teens|twenties|thirties to forties|fifties|sixties|seventies)", body)
    role = "문" if "civil officer" in body else "무" if re.search(r"general|warrior|commander|officer of", body) else ""
    for i, im in enumerate(imgs):
        rows.append((im, f"{d.name}{'' if len(imgs)==1 else '#'+str(i+1)} {hw}/{AGE.get(a.group(1),'?') if a else '?'}{role}"))
for k in range(0, len(rows), 20):
    chunk = rows[k:k+20]
    out = OUT / f"cand_{k//20+1:02d}.jpg"
    subprocess.run(["uv", "run", "-q", str(ROOT / "art/tools/contact_sheet.py"), str(out), *[str(r[0]) for r in chunk],
                    "--cols", "10", "--cell", "230", "--labels", "|".join(r[1] for r in chunk)], check=True)
print(len(rows), "images")
