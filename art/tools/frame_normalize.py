# 초상 구도 맞추기 — 얼굴 크기 · 눈높이 · 좌우 위치를 한 기준 띠 안으로 (확대 · 자르기 + 위 · 옆 어두운 배경 조금 늘리기)
# 입력: face_measure 결과(jsonl) 한 줄(좌표 0~1, 그림 크기 w · h 포함) + 그 그림. 원본 비율은 무엇이든(9:16 · 3:4 · 2:3) 된다.
# 출력: 2:3 (기본 640×960).
# 기준(기존 ChatGPT 초상 161장 중앙값): 눈높이 37.5%, 눈~입 13.0%, 얼굴 가운데 50%.
# 띠: 눈~입 12.0~14.0%, 눈높이 35.5~39.5%, 얼굴 가운데 42~58%. 아래(가슴)는 늘리지 않는다 — 모자라면 None.
import numpy as np
from PIL import Image, ImageFilter

ASPECT = 2 / 3  # 출력 너비 / 높이
STD = dict(EM=0.130, EY=0.375, CX=0.50)
BAND = dict(EM=(0.120, 0.140), EY=(0.355, 0.395), CX=(0.42, 0.58), TOP_EXT=0.06, SIDE_EXT=0.04)
# 좁은 원본(9:16)이나 얼굴이 한쪽에 붙은 그림 — 얼굴 크기 · 눈높이를 조금 넓게, 위 · 옆을 더 늘려서라도 맞춘다
RELAXED = dict(EM=(0.115, 0.145), EY=(0.350, 0.400), CX=(0.40, 0.60), TOP_EXT=0.15, SIDE_EXT=0.12)
# 깃털 장수(2026-12-26) — 투구 깃털이 다 보이게 조금 멀리서: 얼굴 약 86%, 눈을 조금 아래로. 가슴 잘리는 자리는 기준과 같다.
# 이 다섯의 원본(assets/portraits/source)은 투구까지 합친 머리를 가운데 둔 깃털 구도로 이미 만들어져 있어 내보내기가 통째로 쓴다.
# 원본을 새로 바꾸면 PLUME_STD 로 다시 자르는데, 그때는 얼굴 상자를 가운데 두므로 옆얼굴이면 머리가 한쪽으로 쏠릴 수 있다.
PLUME = {"조운", "마초", "여포", "손책", "장수"}
PLUME_STD = dict(EM=0.112, EY=0.450, CX=0.50)
PLUME_BAND = dict(EM=(0.106, 0.118), EY=(0.430, 0.470), CX=(0.42, 0.58), TOP_EXT=0.04, SIDE_EXT=0.04)


def plan(r, band=BAND, std=STD):
    """창(픽셀): top · left · hw(높이) · ww(너비). 원본 밖으로 나가는 위 · 옆은 띠 한도 안에서만, 아래는 안 된다."""
    W, H = r["w"], r["h"]
    m = (r["mouthY"] - r["eyeY"]) * H
    if m <= 0.05 * H:
        return None
    ey = r["eyeY"] * H
    fcx = (r["face"][0] + r["face"][2] / 2) * W
    best = None
    for tm in np.linspace(*band["EM"], 21):
        hw = m / tm
        ww = hw * ASPECT
        for E in np.linspace(*band["EY"], 21):
            top = ey - E * hw
            if top + hw > H * 1.0005 or top < -band["TOP_EXT"] * hw:
                continue
            for C in np.linspace(*band["CX"], 9):
                left = fcx - C * ww
                ext = max(0, -left, left + ww - W) / ww
                if ext > band["SIDE_EXT"]:
                    continue
                cost = (abs(tm - std["EM"]) / .01 + abs(E - std["EY"]) / .01 + abs(C - std["CX"]) / .04
                        + max(0, -top) / hw * 50 + ext * 50)
                if best is None or cost < best["cost"]:
                    best = dict(cost=cost, em=tm, ey=E, cx=C, top=top, left=left, hw=hw, ww=ww)
    return best


def need(r):
    """띠 안에서 맞출 수 없을 때, 기준 그대로 맞추려면 아래로 몇 %(창 높이 대비) 더 있어야 하는지."""
    H = r["h"]
    m = (r["mouthY"] - r["eyeY"]) * H
    hw = m / STD["EM"]
    top = r["eyeY"] * H - STD["EY"] * hw
    return max(0.0, (top + hw - H) / hw)


def apply(img, p, out_w=640, out_h=960):
    """p: plan() 결과. 창이 그림 밖(위 · 옆)이면 가장자리 어둠으로 채운다."""
    img = img.convert("RGB")
    W, H = img.size
    x0, y0, w, h = p["left"], p["top"], p["ww"], p["hw"]
    pad_l, pad_t = max(0, int(np.ceil(-x0))), max(0, int(np.ceil(-y0)))
    pad_r = max(0, int(np.ceil(x0 + w - W)))
    if pad_l or pad_t or pad_r:
        # 늘릴 곳은 가장자리 띠의 평균색에서 조금 더 어둡게, 경계는 흐리게 이어 붙인다
        arr = np.asarray(img).astype(np.float32)
        edge = np.concatenate([arr[:12].reshape(-1, 3), arr[:, :12].reshape(-1, 3), arr[:, -12:].reshape(-1, 3)])
        col = np.median(edge, 0) * 0.92
        canvas = Image.new("RGB", (W + pad_l + pad_r, H + pad_t), tuple(int(c) for c in col))
        noise = Image.effect_noise(canvas.size, 6).convert("L")
        canvas = Image.composite(canvas, Image.new("RGB", canvas.size, tuple(int(c * 0.9) for c in col)), noise)
        canvas = canvas.filter(ImageFilter.GaussianBlur(3))
        fade = max(12, int(min(W, H) * 0.02))
        m = np.full((H, W), 255, np.float32)
        if pad_t: m[:fade] *= np.linspace(0, 1, fade)[:, None]
        if pad_l: m[:, :fade] *= np.linspace(0, 1, fade)[None, :]
        if pad_r: m[:, -fade:] *= np.linspace(1, 0, fade)[None, :]
        # 옆은 옷 · 어깨가 잘려 보이지 않게 가장자리를 거울처럼 이어 흐리고, 바깥으로 갈수록 어둡게
        src = np.asarray(img).astype(np.float32)
        base = np.asarray(canvas).astype(np.float32)
        for side, pad in (("l", pad_l), ("r", pad_r)):
            if not pad:
                continue
            strip = src[:, :pad][:, ::-1] if side == "l" else src[:, -pad:][:, ::-1]
            strip = np.asarray(Image.fromarray(strip.astype(np.uint8)).filter(ImageFilter.GaussianBlur(5))).astype(np.float32)
            # 이음매(그림 쪽)는 1, 바깥 끝은 0.45 — 왼쪽 띠는 오른끝이, 오른쪽 띠는 왼끝이 이음매
            g = np.linspace(0.45, 1.0, pad) if side == "l" else np.linspace(1.0, 0.45, pad)
            strip = strip * g[None, :, None]
            x = 0 if side == "l" else pad_l + W
            base[pad_t:, x:x + pad] = strip
        canvas = Image.fromarray(np.clip(base, 0, 255).astype(np.uint8))
        canvas.paste(img, (pad_l, pad_t), Image.fromarray(m.astype(np.uint8)))
        img = canvas
        x0 += pad_l
        y0 += pad_t
    return img.crop((round(x0), round(y0), round(x0 + w), round(y0 + h))).resize((out_w, out_h), Image.LANCZOS)
