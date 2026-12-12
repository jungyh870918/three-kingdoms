# /// script
# requires-python = ">=3.11"
# dependencies = ["pillow"]
# ///
"""작업 파일 하나의 산출물을 검수 시트로 — 한 줄에 한 ID, 씨앗을 옆으로.

usage: uv run art/tools/batch_sheets.py JOBS.json OUT_PREFIX [--rows 3] [--cell 420]
OUT_PREFIX_1.jpg, _2.jpg … 를 쓴다. 칸 이름은 «ID 꼬리 · s씨앗» (빠진 파일은 빈 칸).
"""
import argparse, json
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[2]
ap = argparse.ArgumentParser()
ap.add_argument("jobs"); ap.add_argument("out")
ap.add_argument("--rows", type=int, default=3); ap.add_argument("--cell", type=int, default=420)
a = ap.parse_args()
jobs = json.loads(Path(a.jobs).read_text(encoding="utf-8"))
try:
    font = ImageFont.truetype("/System/Library/Fonts/AppleSDGothicNeo.ttc", 22)
except Exception:
    font = ImageFont.load_default()

def tail(i):
    for p in ("TK_STAGE_", "TK_SCENE_", "TK_FIG_", "TK_ICON_CMD_", "TK_BATTLE_", "TK_UI_", "TK_MAP_", "TK_TITLE_", "TK_PORTRAIT_"):
        if i.startswith(p): return i[len(p):]
    return i

cols = max(len(j["seeds"]) for j in jobs)
for page in range(0, len(jobs), a.rows):
    chunk = jobs[page:page + a.rows]
    ims = []
    for j in chunk:
        row = []
        for sd in j["seeds"]:
            f = ROOT / j["out"] / f"{j['id']}__s{sd}.png"
            row.append((f, f"{tail(j['id'])} · s{sd}"))
        ims.append(row)
    # 칸 높이는 첫 그림의 비율로
    ar = 1.0
    for row in ims:
        for f, _ in row:
            if f.exists():
                w, h = Image.open(f).size; ar = h / w; break
        else: continue
        break
    cw, ch = a.cell, int(a.cell * ar)
    sheet = Image.new("RGB", (cols * (cw + 8) + 8, len(ims) * (ch + 36) + 8), (28, 28, 28))
    d = ImageDraw.Draw(sheet)
    for r, row in enumerate(ims):
        for c, (f, lab) in enumerate(row):
            x, y = 8 + c * (cw + 8), 8 + r * (ch + 36)
            d.text((x, y), lab, fill=(230, 210, 160), font=font)
            if f.exists():
                im = Image.open(f).convert("RGBA")
                bg = Image.new("RGBA", im.size, (90, 90, 90, 255)); bg.alpha_composite(im)
                sheet.paste(bg.convert("RGB").resize((cw, ch), Image.LANCZOS), (x, y + 28))
            else:
                d.rectangle([x, y + 28, x + cw, y + 28 + ch], outline=(80, 80, 80))
    out = f"{a.out}_{page // a.rows + 1}.jpg"
    sheet.save(out, quality=86)
    print(out, sheet.size)
