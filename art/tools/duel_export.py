# /// script
# requires-python = ">=3.11"
# dependencies = ["opencv-python-headless", "numpy"]
# ///
"""일기토 필살기 키 프레임 내보내기 — 장수마다 세 장: 준비 · 일격 · 잔상.

  uv run art/tools/duel_export.py [KEY ...]          (없으면 고른 것 전부)
  고른 것: art/factory/duel_picks.json
    { "GUANYU": { "f1": "s1", "f2": "s2", "flip2": true, "smear": 22 }, ... }
      f1 · f2   후보 art/factory/candidates/duel4/TK_DUEL4_<KEY>_<1|2>__<seed>.png
      flip2     둘째 장을 좌우로 뒤집는다 — 모든 장이 «오른쪽으로 친다» 로 맞아야 한다(상대 쪽 컷인은 화면에서 뒤집는다)
      smear     잔상 장의 번지는 각도(도, 0 = 오른쪽 가로, + = 오른쪽 아래로)
  내보냄:  assets/art/duel/<KEY>_1.webp · _2 · _3   (+ art/factory/approvals.jsonl)

하는 일
  1. 가장자리 8 px 깎기 · 아래 구석의 가짜 서명 메우기(cv2 inpaint).
  2. 흑백 → 옅은 고동 먹빛(종이는 가라앉은 회갈색, 선은 짙은 먹). 참조에서 묻어난 색(관우의 녹포)도 여기서 빠진다.
  3. 잔상 장: 둘째 장을 치는 방향으로 길게 번지게(움직임 흐림) 하고 원래 선을 옅게 겹친다 — 애니메이션의 «스미어» 한 장.
"""
import json, sys, datetime, os
import cv2
import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
CAND = os.path.join(ROOT, "art/factory/candidates/duel4")
DEST = os.path.join(ROOT, "assets/art/duel")
PICKS = os.path.join(ROOT, "art/factory/duel_picks.json")
LOG = os.path.join(ROOT, "art/factory/approvals.jsonl")

INK = np.array([16, 13, 10], np.float32)        # 먹
PAPER = np.array([170, 157, 134], np.float32)   # 종이(가라앉은 회갈색)
HI = np.array([226, 216, 194], np.float32)      # 분필 · 칼날의 빛


def tone(bgr):
    g = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY).astype(np.float32) / 255.0
    p = float(np.median(g))                      # 종이 밝기 — 그보다 어두우면 먹 쪽, 밝으면 빛 쪽
    t = g[..., None]
    lo = INK + (PAPER - INK) * np.clip(t / p, 0, 1) ** 1.15
    hi = PAPER + (HI - PAPER) * np.clip((t - p) / (1 - p), 0, 1)
    rgb = np.where(t <= p, lo, hi)
    return cv2.cvtColor(np.clip(rgb, 0, 255).astype(np.uint8), cv2.COLOR_RGB2BGR)


def scrub(img):
    h, w = img.shape[:2]
    m = np.zeros((h, w), np.uint8)
    m[h - 60:h, 0:120] = 255
    m[h - 40:h, w - 46:w] = 255
    return cv2.inpaint(img, m, 9, cv2.INPAINT_TELEA)


def smear(img, deg, length=120):
    k = np.zeros((length, length), np.float32)
    c = length // 2
    a = np.deg2rad(deg)
    for i in range(length):                      # 치는 방향 뒤쪽으로만 끌리게(한쪽 꼬리)
        x = int(round(c - np.cos(a) * i * .5)); y = int(round(c - np.sin(a) * i * .5))
        if 0 <= x < length and 0 <= y < length: k[y, x] = 1
    k /= k.sum()
    b = cv2.filter2D(img, -1, k, borderType=cv2.BORDER_REFLECT)
    out = cv2.addWeighted(b, .74, img, .26, 0).astype(np.float32)
    # 사진의 흐림처럼 보이지 않게 — 치는 방향으로 먹 속도선을 긋는다(펜으로 그은 듯 가늘고 길게, 끝이 가늘어지게)
    h, w = img.shape[:2]
    rng = np.random.default_rng(7)
    m = np.zeros((h, w), np.float32)
    dx, dy = np.cos(a), np.sin(a)
    nx, ny = -dy, dx                             # 획의 굵기 방향
    for _ in range(44):
        x0, y0 = rng.uniform(-.2 * w, w), rng.uniform(0, h)
        L = rng.uniform(.25, .7) * w
        th = rng.uniform(1.2, 3.0)                   # 시작 굵기(반폭) — 끝으로 갈수록 0 으로
        x1, y1 = x0 + dx * L, y0 + dy * L
        quad = np.array([[x0 + nx * th, y0 + ny * th], [x1, y1], [x0 - nx * th, y0 - ny * th]], np.float32)
        cv2.fillConvexPoly(m, np.round(quad * 4).astype(np.int32), 1.0, cv2.LINE_AA, shift=2)
    m = cv2.GaussianBlur(m, (3, 3), 0)[..., None] * .5
    ink = INK[::-1].reshape(1, 1, 3)               # BGR
    return np.clip(out * (1 - m) + ink * m, 0, 255).astype(np.uint8)


def load(key, frame, seed):
    src = os.path.join(CAND, f"TK_DUEL4_{key}_{frame}__{seed}.png")
    img = cv2.imread(src, cv2.IMREAD_COLOR)
    assert img is not None, src
    return src, scrub(img[8:-8, 8:-8])


def save(img, key, n, src):
    os.makedirs(DEST, exist_ok=True)
    dst = os.path.join(DEST, f"{key}_{n}.webp")
    ok, buf = cv2.imencode(".webp", img, [cv2.IMWRITE_WEBP_QUALITY, 82])
    assert ok
    open(dst, "wb").write(buf.tobytes())
    rel = lambda p: os.path.relpath(p, ROOT)
    with open(LOG, "a") as f:
        f.write(json.dumps({"at": datetime.datetime.now().isoformat(timespec="seconds"), "mode": "duel",
                            "src": rel(src), "dest": rel(dst), "bytes": len(buf),
                            "note": f"일기토 필살기 키 프레임 {n} — 먹 펜 스케치, 고동 먹빛. BFL flux-2-pro, art/tools/duel_export.py"},
                           ensure_ascii=False) + "\n")
    print(f"{key:10s} {n} → {rel(dst)}  {len(buf) // 1024} KB")


def export(key, p):
    s1, f1 = load(key, 1, p["f1"])
    s2, f2 = load(key, 2, p["f2"])
    if p.get("flip2"): f2 = cv2.flip(f2, 1)
    f1, f2 = tone(f1), tone(f2)
    save(f1, key, 1, s1)
    save(f2, key, 2, s2)
    save(smear(f2, p.get("smear", 0)), key, 3, s2)


if __name__ == "__main__":
    picks = json.load(open(PICKS))
    for k in sys.argv[1:] or list(picks):
        export(k, picks[k])
