"""일기토 필살기 — 붓 먹선 시험 일감 (2026-12-17 5차, 로컬 mflux Z-Image img2img)

  python3 art/factory/build_duel_brush.py OUT.json [--str=0.44] [--frames=1,2] [이름 …]
  바탕 판: uv run art/tools/duel_brush.py init KEY …  (→ candidates/duel5/brush/init/<KEY>_<n>.png)
  실행:    ~/.local/share/uv/tools/mflux/bin/python art/factory/run.py OUT.json

사용자 지시(2026-12-17): «얇은 펜, 강조된 눈 때문에 코믹스같이 나왔네. 붓칠한 것 같은 굵은 선의 연출.»
4차(build_duel_gekiga.py)와 같은 장수 · 무기 · 동작 글을 쓰되
  - 그림체 글(GEKIGA)을 BRUSH 로 바꾼다: G 펜 · 윤곽선 · «intense eyes» 를 빼고 큰 붓 · 갈필 · 번짐 · 먹 튀김.
  - 생김 글에서 눈을 꾸미는 말(phoenix eyes, glaring eyes …)을 뺀다 — 눈은 눈썹 밑 먹 그늘 속에 묻는다.
  - 근접 ① 의 «glaring fiercely» 도 뺀다(눈을 키웠다).
  - 서저 ① 시험(0.40 · 0.50, 2026-12-17): 0.40 은 수채화처럼 가볍고 눈이 남았다, 0.50 은 몸통이 흩어졌다
    → 0.44, 바탕 판 사람 안쪽을 먹물로 채우고(duel_brush.py), 눈썹과 눈을 «먹 한 획»으로 묶는다.
Z-Image 는 «없다»는 말을 거꾸로 그리기 쉽다 — 하지 말 것은 쓰지 않고, 할 것만 쓴다.
"""
import json, re, sys
from build_duel_gekiga import ROSTER, ROSTER2, WEAPON, F1, CLS, SHORT

BRUSH = (
    "Monochrome East Asian ink wash painting on paper, painted entirely with a large wet calligraphy brush: "
    "the whole figure is built from a few bold, thick, fast brush strokes of black ink, each stroke ending in "
    "dry-brush streaks where the bristles split and scrape the paper, soft grey ink wash bleeding into the paper "
    "for the middle tones, flecks and droplets of ink flung off in the direction of the strike. "
    "The face is reduced to a few large flat shapes: the brows and eyes painted together as one thick horizontal "
    "stroke of solid black ink, the beard and hair as heavy black brush masses, the lit side of the face left as bare paper. "
    "Wide areas of empty paper around the figure, black ink only, restrained, grave and powerful"
)
CLOSE = "close-up of his face and shoulders, facing toward the right"
EYES = re.compile(r"(,\s*)?(narrow fierce phoenix eyes|fierce wide-open glaring eyes under heavy knotted brows|"
                  r"calm resolute eyes|narrowed aiming eyes|thick slanted brows)", re.I)


def plain(look):
    """생김 글에서 눈을 꾸미는 말을 뺀다."""
    s = EYES.sub("", look).strip(" ,")
    return s.replace("handsome cold arrogant face", "cold arrogant face")


def jobs(names, st, frames):
    out = []
    for n in names:
        if n in ROSTER:
            key, look, wpn, f1, f2 = ROSTER[n]
            acts = {1: f1, 2: f2}
        else:
            key, look, wpn, horse, base = ROSTER2[n]
            c = CLS[wpn]
            from build_duel_gekiga import F2
            acts = {1: f"{CLOSE}, " + F1[c].format(w=SHORT[wpn]),
                    2: ("" if base or not horse else "on horseback, ") + F2[c].format(w=SHORT[wpn])}
            if base:
                print(f"{n}: ② 바탕은 {base} 판 — 이 시험은 제 판만 쓴다", file=sys.stderr)
        who = f"Ancient Chinese general of the Three Kingdoms period, {plain(look)}, wielding {WEAPON[wpn]}"
        for fr in frames:
            out.append({"id": f"TK_DUEL6_{key}_{fr}_b{int(round(st * 100))}", "prompt": f"{who}, {acts[fr]}. " + BRUSH,
                        "w": 1536, "h": 640, "seeds": [1],
                        "init": f"art/factory/candidates/duel5/brush/init/{key}_{fr}.png",
                        "strength": st, "out": "art/factory/candidates/duel5/brush"})
    return out


if __name__ == "__main__":
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    opts = dict(a[2:].split("=", 1) for a in sys.argv[1:] if a.startswith("--"))
    path, names = args[0], args[1:] or ['관우', '장비', '여포', '서저']
    fr = [int(x) for x in opts.get("frames", "1,2").split(",")]
    J = []
    for s in opts.get("str", "0.44").split(","):
        J += jobs(names, float(s), fr)
    json.dump(J, open(path, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(f"{path}: {len(J)} jobs")
