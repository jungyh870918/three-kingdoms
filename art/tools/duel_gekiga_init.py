# /// script
# requires-python = ">=3.11"
# dependencies = ["rembg[cpu]", "opencv-python-headless", "numpy", "pillow"]
# ///
"""일기토 극화체 — 둘째 장(일격)의 바탕 판 만들기 (2026-12-16 4차)

  uv run art/tools/duel_gekiga_init.py SRC_MAP.json FIT.json [--frame=1] [KEY ...]
  FIT: {"KEY": {"top": .8, "cx": .45, "sx": [0, 1], "all": false,                  ② 일격 판
                "face": [x, y, h], "fh": .30, "hx": .36, "hy": .30, "ink": 36,
                "m1": "crop|crop_all|full"}}                                     ① 근접 판(face 는 꼭)

--frame=1: 첫째 장(노려봄) 판 — 같은 사람을 얼굴 · 어깨 · 무기 쥔 손 쪽으로 당겨 잡는다(2026-12-16 4차 재시험).
  글로만 그린 ① 은 칸 테두리 · 문관 옷 · 애니풍이 나와 ② 와 결이 따로 놀았다 → ① 도 같은 2차 그림에서.
  얼굴 자리는 눈금 그은 원본을 보고 FIT 의 face 에 적는다(OpenCV 5 에는 Haar 얼굴 찾기가 없다 —
  덩어리 맨 위로 어림하면 머리 위로 든 칼을 머리로 잡았다). _1_cut.png 를 보고 어긋나면 고친다.

SRC_MAP: {"KEY": "candidates/duel3 의 파일 이름", ...} — 2차(BFL, 대화 초상 참조) 에서 고른 그림.
2차 그림에는 그 장수의 얼굴 · 무기 · 자세가 맞게 들어 있지만 배경(군대 · 성 · 배 · 관)이 함께 있다.
  1. rembg(isnet-general-use)로 사람(과 말)만 오려 낸다 — 가장 큰 덩어리만 남긴다.
  2. 좌우로 뒤집는다(2차는 왼쪽으로 쳤다 — 컷인은 모두 오른쪽으로 친다).
  3. 띠(1536×640)에 크게 앉힌다: 덩어리의 위쪽 `top` 비율이 띠 높이를 채우고, 가로 가운데를 `cx` 에.
  4. 잔선을 지우고 큰 먹 덩어리만 — 어두운 17 % 는 먹, 나머지는 회색 종이(3차 시범 다섯과 같은 셈).
내보냄: art/factory/candidates/duel5/init/<KEY>_2.png (+ _2_cut.png 확인용)
"""
import json, os, sys
import cv2
import numpy as np
from PIL import Image
from rembg import remove, new_session

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SRC = os.path.join(ROOT, "art/factory/candidates/duel3")
OUT = os.path.join(ROOT, "art/factory/candidates/duel5/init")
W, H = 1536, 640
GREY = 150


def cut(path, sess, sx=(0.0, 1.0), keep_all=False):
    src = Image.open(path).convert("RGB")
    rgba = remove(src, session=sess, post_process_mask=True)
    a = np.array(rgba)[..., 3].copy()
    w = a.shape[1]
    a[:, :int(sx[0] * w)] = 0; a[:, int(sx[1] * w):] = 0          # 원본 가로 범위만(관 · 쓰러진 병사 · 뒤 기병 떼어내기)
    m = (a > 40).astype(np.uint8)
    n, lab, st, _ = cv2.connectedComponentsWithStats(m, 8)
    if n > 1:
        areas = st[1:, cv2.CC_STAT_AREA]
        if keep_all:                                                 # 사람이 무기보다 작게 잡힌 그림(장임 · 고람)
            keep = np.isin(lab, 1 + np.where(areas >= areas.max() * .08)[0]).astype(np.uint8)
        else:
            keep = (lab == 1 + int(np.argmax(areas))).astype(np.uint8)
        keep = cv2.dilate(keep, np.ones((9, 9), np.uint8))
        a = (a * keep).astype(np.uint8)
    rgb = np.array(rgba)[..., :3]
    return rgb, a


def place(rgb, a, top=0.8, cx=0.45):
    rgb = rgb[:, ::-1]; a = a[:, ::-1]
    ys, xs = np.where(a > 40)
    y0, y1, x0, x1 = ys.min(), ys.max(), xs.min(), xs.max()
    rgb = rgb[y0:y1 + 1, x0:x1 + 1]; a = a[y0:y1 + 1, x0:x1 + 1]
    h, w = a.shape
    s = (H * 0.97) / (h * top)
    nw, nh = max(1, int(w * s)), max(1, int(h * s))
    rgb = cv2.resize(rgb, (nw, nh), interpolation=cv2.INTER_AREA)
    a = cv2.resize(a, (nw, nh), interpolation=cv2.INTER_AREA)
    canvas = np.full((H, W, 3), GREY, np.float32)
    al = np.zeros((H, W), np.float32)
    ox = int(W * cx - nw / 2); oy = int(H * 0.03)
    sx0, sy0 = max(0, -ox), max(0, -oy)
    dx0, dy0 = max(0, ox), max(0, oy)
    cw, ch = min(nw - sx0, W - dx0), min(nh - sy0, H - dy0)
    if cw > 0 and ch > 0:
        canvas[dy0:dy0 + ch, dx0:dx0 + cw] = rgb[sy0:sy0 + ch, sx0:sx0 + cw]
        al[dy0:dy0 + ch, dx0:dx0 + cw] = a[sy0:sy0 + ch, sx0:sx0 + cw] / 255.0
    out = canvas * al[..., None] + GREY * (1 - al[..., None])
    return out.astype(np.uint8), al


def close(path, sess, face, fh_out=0.30, hx=0.36, hy=0.30, mode="crop", fit=None):
    """① 근접 판: 얼굴 높이가 띠 높이의 fh_out 이 되게 키우고, 얼굴 가운데를 띠의 (hx, hy) 에.
    face = [가로, 세로, 높이] — 뒤집은 원본 기준 비율(이마~턱). 화면에 들어올 둘레만 먼저 잘라 그 안에서
    사람을 오린다 — 2차 그림 전체에서 오리면 작게 잡힌 사람이 빠지기도 했다(장임 · 고람).
    mode: crop(둘레에서 가장 큰 덩어리) · crop_all(둘레에서 큰 덩어리 여럿) · full(② 처럼 그림 전체에서 오린 것)
          · tight(얼굴 둘레를 더 좁게 — 어두운 덤불 속 사람(장임)). '+' 로 합친다(tight+full)."""
    src = np.array(Image.open(path).convert("RGB"))[:, ::-1].copy()
    Hs, Ws = src.shape[:2]
    fx, fy, fh = face[0] * Ws, face[1] * Hs, face[2] * Hs
    s = H * fh_out / fh
    x0, x1 = fx - W * hx / s, fx + W * (1 - hx) / s
    y0, y1 = fy - H * hy / s, fy + H * (1 - hy) / s
    mx, my = (x1 - x0) * .08, (y1 - y0) * .08                      # 둘레를 조금 넉넉히 — 가장자리 덩어리가 잘리지 않게
    cx0, cx1 = int(max(0, x0 - mx)), int(min(Ws, x1 + mx))
    cy0, cy1 = int(max(0, y0 - my)), int(min(Hs, y1 + my))
    def largest(t, frac):
        m = (t > 40).astype(np.uint8)
        n, lab, st, _ = cv2.connectedComponentsWithStats(m, 8)
        if n > 1:
            areas = st[1:, cv2.CC_STAT_AREA]
            keep = np.isin(lab, 1 + np.where(areas >= areas.max() * frac)[0]).astype(np.uint8)
            t = (t * cv2.dilate(keep, np.ones((9, 9), np.uint8))).astype(np.uint8)
        return t

    a = np.zeros((cy1 - cy0, cx1 - cx0), np.uint8)
    for md in mode.split("+"):                                      # 여러 방법을 합칠 수 있다(손견: tight+full)
        if md == "tight":                                           # 얼굴 폭의 ±3 배, 이마 위 1.5 배 ~ 창 아래 끝
            tx0, tx1 = int(max(cx0, fx - fh * 3)), int(min(cx1, fx + fh * 3))
            ty0 = int(max(cy0, fy - fh * 1.5))
            t = np.array(remove(Image.fromarray(src[ty0:cy1, tx0:tx1]), session=sess, post_process_mask=True))[..., 3]
            b = np.zeros_like(a); b[ty0 - cy0:, tx0 - cx0:tx1 - cx0] = largest(t, .999)
        elif md == "full":
            f = fit or {}
            _, t = cut(path, sess, f.get("sx", (0.0, 1.0)), f.get("all", False))
            b = t[:, ::-1][cy0:cy1, cx0:cx1].copy()
        else:                                                       # crop · crop_all
            t = np.array(remove(Image.fromarray(src[cy0:cy1, cx0:cx1]), session=sess, post_process_mask=True))[..., 3]
            b = largest(t, .08 if md == "crop_all" else .999)
        a = np.maximum(a, b)
    rgb = src[cy0:cy1, cx0:cx1]
    M = np.float32([[s, 0, W * hx - (fx - cx0) * s], [0, s, H * hy - (fy - cy0) * s]])
    img = cv2.warpAffine(rgb, M, (W, H), flags=cv2.INTER_CUBIC, borderValue=(GREY, GREY, GREY))
    al = cv2.warpAffine(a, M, (W, H), flags=cv2.INTER_LINEAR, borderValue=0).astype(np.float32) / 255.0
    out = img.astype(np.float32) * al[..., None] + GREY * (1 - al[..., None])
    return out.astype(np.uint8), al


def mass(bgr, al, ink=45):
    g = cv2.cvtColor(bgr, cv2.COLOR_RGB2GRAY)
    # 2차 그림은 어둡다 — 사람 안쪽만 늘여 펴서 먹 · 종이를 가른다
    inside = al > .5
    if inside.any():
        lo_, hi_ = np.percentile(g[inside], 3), np.percentile(g[inside], 97)
        gg = np.clip((g.astype(np.float32) - lo_) / max(1, hi_ - lo_) * 255, 0, 255).astype(np.uint8)
        g = np.where(inside, gg, GREY).astype(np.uint8)
    s = g.copy()
    for _ in range(3):
        s = cv2.bilateralFilter(s, 9, 40, 9)
    s = cv2.medianBlur(s, 7)
    vals = s[inside] if inside.any() else s.ravel()
    lo = np.percentile(vals, ink)           # 사람 안쪽의 어두운 절반 가까이를 먹으로(① 근접은 갑옷이 화면을 채워 덜)
    hi = np.percentile(vals, 97)
    out = np.full_like(s, GREY)
    out[(s <= lo) & inside] = 18
    out[(s >= hi) & inside] = 225
    out = cv2.medianBlur(out, 5)
    return out


if __name__ == "__main__":
    args = [x for x in sys.argv[1:] if not x.startswith("--")]
    opts = dict(x[2:].split("=", 1) for x in sys.argv[1:] if x.startswith("--"))
    src = json.load(open(args[0], encoding="utf-8"))
    fit = json.load(open(args[1], encoding="utf-8"))
    keys = args[2:] or list(src)
    os.makedirs(OUT, exist_ok=True)
    sess = new_session("isnet-general-use")
    frame = opts.get("frame", "2")
    out_dir = opts.get("out", OUT)
    os.makedirs(out_dir, exist_ok=True)
    for k in keys:
        f = fit.get(k, {})
        if frame == "1":
            if "face" not in f:
                print(k, "face 없음 — FIT 에 얼굴 자리를 적어야 한다", flush=True); continue
            img, al = close(os.path.join(SRC, src[k]), sess, f["face"], f.get("fh", 0.30), f.get("hx", 0.36),
                            f.get("hy", 0.30), opts.get("mode", f.get("m1", "crop")), f)
        else:
            rgb, a = cut(os.path.join(SRC, src[k]), sess, f.get("sx", (0.0, 1.0)), f.get("all", False))
            img, al = place(rgb, a, f.get("top", 0.8), f.get("cx", 0.45))
        cv2.imwrite(os.path.join(out_dir, f"{k}_{frame}_cut.png"), cv2.cvtColor(img, cv2.COLOR_RGB2BGR))
        m = mass(img, al, f.get("ink", 36 if frame == "1" else 45))
        cv2.imwrite(os.path.join(out_dir, f"{k}_{frame}.png"), cv2.cvtColor(m, cv2.COLOR_GRAY2BGR))
        print(k, "ok", flush=True)
