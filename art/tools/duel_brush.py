# /// script
# requires-python = ">=3.11"
# dependencies = ["rembg[cpu]", "opencv-python-headless", "numpy"]
# ///
"""일기토 필살기 — 붓 먹선 시험 (2026-12-17 5차) 바탕 판 · 뒷손질 · 보기 판

  uv run art/tools/duel_brush.py init KEY ...                 4차 먹 덩어리 판 → candidates/duel5/brush/init/<KEY>_<n>.png
  uv run art/tools/duel_brush.py post OUT.jpg PICKS.json ID … 4차 극화체(왼쪽) · 붓 먹선(오른쪽) 견줌 판
      --bold=1: 붓 먹선(왼쪽) · 굵게 뒷손질(오른쪽) 견줌 판

사용자 지시(2026-12-17): «얇은 펜, 강조된 눈 때문에 코믹스같이 나왔네. 붓칠한 것 같은 굵은 선의 연출이 낫지 않나.»
→ 4차와 같은 먹 덩어리 판(init/<KEY>_<n>.png)을 바탕으로 하되
  1. 가는 먹선 · 눈알 같은 작은 먹점(닫기 7 px)과 눈흰자 같은 작은 흰 점(열기 7 px)을 판에서 먼저 지운다 —
     바탕에 없는 것을 글이 덧그리지 않게.
  2. 사람 안쪽(4차 고른 그림을 rembg isnet 으로 오린 자리)의 빈 종이를 회색 먹물(WASH)로 채운다 — 0.40 시험에서
     몸이 종이색으로 비어 수채화처럼 가벼웠다(2026-12-17).
  3. 먹 덩어리 가장자리 10 px 안쪽을 치는 방향(가로)으로 긁힌 결로 깨뜨린다 — 마른 붓(갈필) 자국의 씨앗.
  4. 글은 G 펜 · 극화 대신 큰 붓 · 갈필 · 번짐 · 먹 튀김, 눈은 눈썹 밑 먹 그늘 속으로(build_duel_brush.py).
다른 게임 그림을 참조로 넣지 않는다 — 수준만 보고 수묵화의 붓질로 다시 푼다.
"""
import json, os, sys
import cv2
import numpy as np

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "../.."))
D5 = os.path.join(ROOT, "art/factory/candidates/duel5")
GREY = 150
WASH = 112                                             # 사람 안쪽 먹물 — 종이(150)보다 한 단 어둡게
sys.path.insert(0, os.path.dirname(__file__))
from duel_export import tone  # noqa: E402  먹 · 가라앉은 종이 · 빛 세 톤(게임에 들어가는 모습)


def disc(n):
    return cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (n, n))


def figure(path, sess):
    from rembg import remove
    img = cv2.cvtColor(cv2.imread(path), cv2.COLOR_BGR2RGB)
    a = remove(img, session=sess)[..., 3]
    a = cv2.morphologyEx((a > 128).astype(np.uint8), cv2.MORPH_CLOSE, disc(15))
    return a.astype(bool)


def plate(g, fig=None, seed=7):
    s = cv2.morphologyEx(g, cv2.MORPH_CLOSE, disc(7))      # 가는 먹선 · 작은 먹점 지우기
    s = cv2.morphologyEx(s, cv2.MORPH_OPEN, disc(7))       # 작은 흰 점 지우기
    s = cv2.medianBlur(s, 7)
    if fig is not None:                                    # 사람 안쪽 빈 종이 → 먹물
        s = np.where(fig & (s > 60) & (s < 200), WASH, s).astype(np.uint8)
    ink = (s < 60).astype(np.uint8)
    n = np.random.default_rng(seed).random(s.shape, dtype=np.float32)
    n = cv2.blur(n, (61, 1))                               # 가로로 긁힌 결
    n = (n - n.mean()) / (n.std() + 1e-6)
    dist = cv2.distanceTransform(ink, cv2.DIST_L2, 3)
    edge = (dist > 0) & (dist < 10)
    out = s.copy()
    out[edge & (n > .8)] = GREY                            # 붓털이 갈라진 자리
    return out


def init(keys, picks_path=os.path.join(ROOT, "art/factory/duel5_picks.json")):
    from rembg import new_session
    sess = new_session("isnet-general-use")
    picks = json.load(open(picks_path, encoding="utf-8"))
    dst = os.path.join(D5, "brush/init")
    os.makedirs(dst, exist_ok=True)
    for k in keys:
        for f in (1, 2):
            src = os.path.join(D5, f"init/{k}_{f}.png")
            g = cv2.imread(src, cv2.IMREAD_GRAYSCALE)
            if g is None:
                print("없음", src); continue
            fig = figure(os.path.join(D5, f"TK_DUEL5_{k}_{f}_{picks[k][str(f)]}.png"), sess)
            cv2.imwrite(os.path.join(dst, f"{k}_{f}.png"), cv2.cvtColor(plate(g, fig), cv2.COLOR_GRAY2BGR))
            print("판", k, f)


def bold(bgr):
    """굵게 뒷손질(시험, 2026-12-17): 잔 점무늬 · 가는 선을 닫기 5 px 로 지우고, 먹물 가운데 어두운 35 % 아래를
    먹으로 눌러 덩어리를 무겁게 한다. 먹이 무거워지지만 얼굴이 탁해지는 곳이 있다 — 획 자체가 굵어지지는 않는다."""
    g = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY)
    s = cv2.morphologyEx(g, cv2.MORPH_CLOSE, disc(5))
    bg = float(np.median(s))
    dark = s < bg - 12
    lo = np.percentile(s[dark], 35) if dark.any() else 40
    t = np.clip((s.astype(np.float32) - lo) / max(1, bg - lo), 0, None)
    out = np.where(s < bg, t ** 1.6 * bg, s).clip(0, 255).astype(np.uint8)
    return cv2.cvtColor(out, cv2.COLOR_GRAY2BGR)


def post(out, picks_path, ids, w=768, bolden=False):
    """ids: brush 결과 id(TK_DUEL6_<KEY>_<n>_bNN__sS) — 같은 KEY · n 의 4차 고른 그림을 왼쪽에."""
    picks = json.load(open(picks_path, encoding="utf-8"))
    rows = []
    for i in ids:
        key, fr = i.split("_")[2], i.split("_")[3]
        old = cv2.imread(os.path.join(D5, f"TK_DUEL5_{key}_{fr}_{picks[key][fr]}.png"))
        new = cv2.imread(os.path.join(D5, "brush", f"{i}.png"))
        if new is None:
            print("없음", i); continue
        h = int(new.shape[0] * w / new.shape[1])
        two = (new, bold(new)) if bolden else ((old if old is not None else new), new)
        pair = [cv2.resize(tone(x), (w, h), interpolation=cv2.INTER_AREA) for x in two]
        rows.append(np.hstack([pair[0], np.full((h, 6, 3), 255, np.uint8), pair[1]]))
    cv2.imwrite(out, np.vstack([np.vstack([r, np.full((6, r.shape[1], 3), 255, np.uint8)]) for r in rows]),
                [cv2.IMWRITE_JPEG_QUALITY, 85])
    print(out, len(rows))


if __name__ == "__main__":
    cmd, rest = sys.argv[1], sys.argv[2:]
    if cmd == "init":
        init(rest)
    elif cmd == "post":
        opts = dict(a[2:].split("=", 1) for a in rest if a.startswith("--"))
        rest = [a for a in rest if not a.startswith("--")]
        post(rest[0], rest[1], rest[2:], int(opts.get("w", 768)), opts.get("bold") == "1")
