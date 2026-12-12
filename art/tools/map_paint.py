# /// script
# requires-python = ">=3.11"
# dependencies = ["pillow", "numpy"]
# ///
"""회화 지도를 '조립'한다 — 지리는 게임 것(art/map/geo.json), 붓질은 생성한 재료.

생성기에 지도 전체를 맡기면 실제 중국 해안선 · 한반도 · 성(省) 경계를 제멋대로 그려 넣는다
(map_02 반려, reviews/2026-12-12_map.md). 그래서 지도는 재료로 나눠 만든다.
  땅   : 고도(서고동저 + 산 자리)로 색을 정하고 땅 질감의 결을 곱한다
  바다 : 바다 질감 + 해안에서 멀어질수록 깊은 물빛
  해안 · 강 · 호수 : geo 다각형 그대로, 먹선과 물빛을 여러 겹으로
  산 · 숲 : 오려 낸 그림 조각(sprite)을 산 자리마다 앞뒤 순서로 세운다

usage: uv run art/tools/map_paint.py OUT --land TEX --sea TEX --sprites DIR [--w 1920 --h 1134] [--seed 7]
  DIR 안의 range_*.png · peaks_*.png · hills_*.png · forest_*.png 를 쓴다 (투명 배경, export_art.py cut).
"""
import argparse, json, math, random
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageEnhance

ROOT = Path(__file__).resolve().parents[2]
ap = argparse.ArgumentParser()
ap.add_argument("out")
ap.add_argument("--land", required=True); ap.add_argument("--sea", required=True)
ap.add_argument("--sprites", required=True)
ap.add_argument("--w", type=int, default=1920); ap.add_argument("--h", type=int, default=1134)
ap.add_argument("--seed", type=int, default=7)
ap.add_argument("--preview", default="")
ap.add_argument("--season", default="", help="spring|summer|autumn|winter — 색만 바꾼 판")
a = ap.parse_args()
W, H = a.w, a.h
geo = json.loads((ROOT / "art/map/geo.json").read_text())
rng = random.Random(a.seed)
nrng = np.random.default_rng(a.seed)
P = lambda pt, s=1: (pt[0] * W * s, pt[1] * H * s)

def cover(path, w, h):
    im = Image.open(path).convert("RGB")
    k = max(w / im.width, h / im.height)
    im = im.resize((math.ceil(im.width * k), math.ceil(im.height * k)), Image.LANCZOS)
    return im.crop(((im.width - w) // 2, (im.height - h) // 2, (im.width - w) // 2 + w, (im.height - h) // 2 + h))

def tiled(path, w, h, tile):
    """질감을 tile 크기로 줄여 거울 반복 — 이음매가 보이지 않게"""
    t = Image.open(path).convert("RGB").resize((tile, tile), Image.LANCZOS)
    quad = Image.new("RGB", (tile * 2, tile * 2))
    quad.paste(t, (0, 0)); quad.paste(t.transpose(Image.FLIP_LEFT_RIGHT), (tile, 0))
    quad.paste(t.transpose(Image.FLIP_TOP_BOTTOM), (0, tile)); quad.paste(t.transpose(Image.ROTATE_180), (tile, tile))
    out = Image.new("RGB", (w, h))
    for y in range(0, h, tile * 2):
        for x in range(0, w, tile * 2):
            out.paste(quad, (x, y))
    return out

# ── 손으로 그은 선 — 다각형 꼭짓점을 Chaikin 으로 깎고 아주 조금 흔든다 ──
def chaikin(pts, closed, it=3):
    for _ in range(it):
        out = []
        n = len(pts) if closed else len(pts) - 1
        if not closed: out.append(pts[0])
        for i in range(n):
            (x0, y0), (x1, y1) = pts[i], pts[(i + 1) % len(pts)]
            out += [(x0 * .75 + x1 * .25, y0 * .75 + y1 * .25), (x0 * .25 + x1 * .75, y0 * .25 + y1 * .75)]
        if not closed: out.append(pts[-1])
        pts = out
    return pts
def jitter(pts, amp, closed):
    """긴 변 가운데에 작은 굴곡을 넣는다 (정규 좌표 amp)"""
    out = []
    n = len(pts) if closed else len(pts) - 1
    for i in range(n):
        (x0, y0), (x1, y1) = pts[i], pts[(i + 1) % len(pts)]
        out.append((x0, y0))
        L = math.hypot(x1 - x0, y1 - y0)
        k = int(L / 0.03)
        for j in range(1, k + 1):
            t = j / (k + 1)
            out.append((x0 + (x1 - x0) * t + (rng.random() - .5) * amp, y0 + (y1 - y0) * t + (rng.random() - .5) * amp))
    if not closed: out.append(pts[-1])
    return out
def offframe(poly):
    """화면 가장자리에 붙은 꼭짓점은 밖으로 밀어 둔다 — 깎고 흔들어도 테두리에 바다가 비치지 않게"""
    f = lambda v: -0.06 if v <= 0.003 else 1.06 if v >= 0.997 else v
    return [(f(x), f(y)) for x, y in poly]
COAST = [chaikin(jitter(offframe(poly), 0.010, True), True) for poly in (geo["MAINLAND"], geo["LIAODONG"])]
RIVERS = [chaikin(jitter(r, 0.006, False), False, 3) for r in geo["RIVERS"]]

# ── 육지 마스크 (2배로 그려 줄인다) ────────────────────────────────
SS = 2
mk = Image.new("L", (W * SS, H * SS), 0)
d = ImageDraw.Draw(mk)
for poly in COAST:
    d.polygon([P(p, SS) for p in poly], fill=255)
for x, y, rx, ry in geo["ISLES"]:
    d.ellipse([(x - rx) * W * SS, (y - ry) * H * SS, (x + rx) * W * SS, (y + ry) * H * SS], fill=255)
mk = mk.resize((W, H), Image.LANCZOS)
land = np.asarray(mk, np.float32)[..., None] / 255

# ── 고도 ──────────────────────────────────────────────────────────
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
nx, ny = xx / W, yy / H
def smooth_noise(scale):
    g = nrng.random((int(H / scale) + 2, int(W / scale) + 2)).astype(np.float32)
    return np.asarray(Image.fromarray((g * 255).astype(np.uint8)).resize((W, H), Image.BICUBIC), np.float32) / 255
noise = smooth_noise(W / 18) * 0.5 + smooth_noise(W / 40) * 0.3 + smooth_noise(W / 100) * 0.2
mtn = np.zeros((H, W), np.float32)
for mx, my in geo["MOUNTAINS"]:
    r = 0.06 * W
    t = 1 - np.hypot(xx - mx * W, (yy - my * H) * 1.3) / r
    mtn = np.maximum(mtn, np.clip(t, 0, 1) ** 1.5)
west = np.clip(0.42 - nx, 0, None) * 1.1
north = np.clip(0.30 - ny, 0, None) * 0.6
elev = np.clip(noise * 0.40 + west + north * 0.5 + mtn * 0.45, 0, 1)

PAL = {  # 저지 · 중지 · 고지 (계절판은 색만 바꾼다)
    "":       ([132, 148, 98], [190, 170, 120], [128, 104, 76]),
    "spring": ([118, 148, 96], [170, 160, 112], [122, 102, 76]),
    "summer": ([100, 132, 84], [150, 150, 100], [112, 98, 72]),
    "autumn": ([160, 136, 84], [184, 150, 96], [130, 98, 70]),
    "winter": ([150, 150, 140], [176, 172, 160], [196, 196, 192]),
}[a.season]
low, mid, high = (np.array(c, np.float32) for c in PAL)
e = elev[..., None]
landc = np.where(e < 0.5, low + (mid - low) * (e / 0.5), mid + (high - mid) * ((e - 0.5) / 0.5))

# 음영 — 고도를 흐려 기울기를 구하고 왼쪽 위에서 빛을 준다 (산지가 솟아 보이게)
def fblur(a2, r):
    """실수 상자 흐림 3번 ≈ 가우스 (8비트로 흐리면 등고선 띠가 생긴다)"""
    r = max(1, int(r))
    for _ in range(3):
        for ax in (0, 1):
            c = np.cumsum(np.pad(a2, [(r + 1, r) if i == ax else (0, 0) for i in range(2)], mode="edge"), axis=ax)
            a2 = (np.take(c, range(2 * r + 1, c.shape[ax]), axis=ax) - np.take(c, range(0, c.shape[ax] - 2 * r - 1), axis=ax)) / (2 * r + 1)
    return a2
relief = fblur(west * 0.8 + mtn * 0.5, W * 0.008)
gy, gx = np.gradient(relief)
shade = np.clip((gx + gy) * W * 0.55, -1, 1)
landc = landc * (1 + shade[..., None] * 0.05)
# 땅 질감: 결(명암)은 곱하고 색은 조금 섞는다
lt = np.asarray(tiled(a.land, W, H, W // 3), np.float32)
ll = lt.mean(axis=2, keepdims=True)
landc = landc * (1 + (ll - ll.mean()) / 255 * 0.9)
landc = landc * 0.70 + lt * 0.30 * (landc.mean() / lt.mean())
# 해안 안쪽 테두리를 살짝 밝게, 그 바깥은 얕은 물
near_in = 1 - np.asarray(mk.filter(ImageFilter.GaussianBlur(W * 0.004)), np.float32)[..., None] / 255
landc = landc * (1 + 0.12 * np.clip(near_in * 2.5, 0, 1))

# ── 바다 ──────────────────────────────────────────────────────────
st = np.asarray(tiled(a.sea, W, H, W // 3), np.float32)
sl = st.mean(axis=2, keepdims=True)
near = np.asarray(mk.filter(ImageFilter.GaussianBlur(W * 0.02)), np.float32)[..., None] / 255
deep, shallow = np.array([58, 84, 94], np.float32), np.array([120, 146, 138], np.float32)
seac = deep + (shallow - deep) * np.clip(near * 2.2, 0, 1)
seac = seac * (1 + (sl - sl.mean()) / 255 * 0.8)
img = np.clip(landc * land + seac * (1 - land), 0, 255)
base = Image.fromarray(img.astype(np.uint8)).convert("RGBA")

# ── 물결 — 옛 지도의 가는 호(弧)를 띄엄띄엄, 해안에서 떨어진 곳에만 ─────
wv = Image.new("RGBA", (W * SS, H * SS), (0, 0, 0, 0))
wd = ImageDraw.Draw(wv)
nr = near[..., 0]
for _ in range(int(W * H / 2600)):
    x, y = rng.random(), rng.random()
    if nr[int(y * H), int(x * W)] > 0.30 or land[int(y * H), int(x * W), 0] > 0.01: continue
    r = W * SS * (0.006 + rng.random() * 0.006)
    cx, cy = x * W * SS, y * H * SS
    for k in range(rng.choice((1, 2, 2, 3))):
        o = k * r * 0.9
        wd.arc([cx + o - r, cy - r * .45, cx + o + r, cy + r * .45], 200, 340, fill=(170, 190, 186, 70), width=max(1, SS))
base.alpha_composite(wv.resize((W, H), Image.LANCZOS))

# ── 강 · 호수 · 해안 ─────────────────────────────────────────────
def meander(pts, amp):
    """선분을 잘게 나눠 아주 조금 굽힌다 — 자로 그은 티를 지운다 (amp 는 픽셀)"""
    out = [pts[0]]
    for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
        n = max(2, int(math.hypot(x1 - x0, y1 - y0) / (W * 0.012)))
        dx, dy = x1 - x0, y1 - y0
        L = math.hypot(dx, dy) or 1
        px, py = -dy / L, dx / L
        ph = rng.random() * 6.28
        for i in range(1, n + 1):
            t = i / n
            o = math.sin(t * math.pi) * math.sin(t * 6.28 * 1.5 + ph) * amp if i < n else 0
            out.append((x0 + dx * t + px * o, y0 + dy * t + py * o))
    return out

lines = Image.new("RGBA", (W * SS, H * SS), (0, 0, 0, 0))
ld = ImageDraw.Draw(lines)
rivers = [[P(p, SS) for p in r] for r in RIVERS]
def wid(i, n, k):  # 하구로 갈수록 굵게
    return max(1, int((W / 520 + (W / 260) * (i / max(1, n - 1)) ** 1.2) * SS * k))
for pts in rivers:                                          # 둑 그늘
    for i in range(len(pts) - 1):
        ld.line([pts[i], pts[i + 1]], fill=(40, 34, 22, 90), width=wid(i, len(pts), 1.9), joint="curve")
shade = lines.filter(ImageFilter.GaussianBlur(3 * SS))
lines = Image.new("RGBA", lines.size, (0, 0, 0, 0)); ld = ImageDraw.Draw(lines)
for pts in rivers:
    for i in range(len(pts) - 1):
        ld.line([pts[i], pts[i + 1]], fill=(66, 92, 102, 245), width=wid(i, len(pts), 1.0), joint="curve")
    for i in range(len(pts) - 1):
        w = wid(i, len(pts), 0.38)
        if w > SS: ld.line([pts[i], pts[i + 1]], fill=(126, 152, 154, 150), width=w, joint="curve")
for x, y, rx, ry in geo["LAKES"]:
    box = [(x - rx) * W * SS, (y - ry) * H * SS, (x + rx) * W * SS, (y + ry) * H * SS]
    ld.ellipse(box, fill=(70, 96, 106, 240), outline=(56, 46, 32, 160), width=SS)
for poly in COAST:
    pts = [P(p, SS) for p in poly]
    ld.line(pts + [pts[0]], fill=(56, 46, 32, 215), width=int(2.0 * SS), joint="curve")
for x, y, rx, ry in geo["ISLES"]:
    ld.ellipse([(x - rx) * W * SS, (y - ry) * H * SS, (x + rx) * W * SS, (y + ry) * H * SS], outline=(56, 46, 32, 225), width=int(2 * SS))
shade = shade.resize((W, H), Image.LANCZOS)
lines = lines.resize((W, H), Image.LANCZOS).filter(ImageFilter.GaussianBlur(0.45))
base.alpha_composite(shade); base.alpha_composite(lines)

# ── 산 · 숲 조각 ─────────────────────────────────────────────────
SD = Path(a.sprites)
kinds = {k: sorted(SD.glob(f"{k}_*.png")) for k in ("range", "peaks", "hills", "forest")}
cache = {}
def sprite(path, width):
    key = (path, width)
    if key not in cache:
        im = Image.open(path).convert("RGBA")
        bb = im.getchannel("A").getbbox(); im = im.crop(bb)
        cache[key] = im.resize((width, max(1, round(im.height * width / im.width))), Image.LANCZOS)
    return cache[key]
cities = [(c["nx"], c["ny"]) for c in geo["CITIES"]]
def near_city(x, y, r):
    return any(math.hypot((x - cx) * 1.0, (y - cy) * 1.6) < r for cx, cy in cities)
def on_land(x, y):
    return 0 <= x < 1 and 0 <= y < 1 and land[int(y * H), int(x * W), 0] > 0.9
def seg_d(px, py, ax, ay, bx, by):
    dx, dy = bx - ax, by - ay
    t = max(0, min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy or 1)))
    return math.hypot(px - ax - t * dx, (py - ay - t * dy) * H / W)
def near_river(x, y, r):
    """조각의 밑동(가로로 넓다)이 강을 덮는가 — 가로 반폭 r 안의 세 점으로 본다"""
    for rv in RIVERS:
        for (ax, ay), (bx, by) in zip(rv, rv[1:]):
            for ox in (-r, 0, r):
                if seg_d(x + ox, y, ax, ay, bx, by) < 0.012: return True
    return False

placed = []
for k, (mx, my) in enumerate(geo["MOUNTAINS"]):
    westness = np.clip((0.45 - mx) / 0.45, 0, 1)
    if mx < 0.33 and kinds["range"]: kind, wf = "range", 0.115 + 0.04 * westness
    elif mx > 0.42 and kinds["hills"] and k % 4: kind, wf = "hills", 0.060
    else: kind, wf = "peaks", 0.046 + 0.03 * westness
    if not kinds[kind]: continue
    for j in range(2 if (kind == "peaks" and mx < 0.42) else 1):
        ox, oy = mx + (rng.random() - .5) * 0.025 * (j > 0), my + (rng.random() - .5) * 0.02 * (j > 0)
        if near_city(ox, oy + 0.01, 0.018) or not on_land(ox, oy): continue
        if near_river(ox, oy, wf * 0.35): continue
        placed.append((oy, ox, kind, wf * (0.8 + rng.random() * 0.35) * (0.8 if j else 1.0), rng.choice(kinds[kind]), rng.random() < .5))
# 도시가 없는 서북 고원 · 북변에 장식 산맥 (게임 규칙과 무관 — 빈 땅을 비워 두지 않으려고)
DECOR = [(0.05, 0.16), (0.16, 0.10), (0.30, 0.07), (0.45, 0.05), (0.04, 0.36), (0.09, 0.52),
         (0.03, 0.70), (0.08, 0.86), (0.20, 0.95), (0.13, 0.24), (0.24, 0.20)]
for (dx, dy) in DECOR:
    if kinds["range"] and on_land(dx, dy) and not near_city(dx, dy + 0.01, 0.03) and not near_river(dx, dy, 0.05):
        placed.append((dy, dx, "range", 0.12 + rng.random() * 0.04, rng.choice(kinds["range"]), rng.random() < .5))
# 숲 — 남동 저지에 드문드문 (장식, 게임 규칙과 무관)
if kinds["forest"]:
    for _ in range(int(W * H / 52000)):
        x, y = 0.38 + rng.random() * 0.55, 0.45 + rng.random() * 0.5
        if not on_land(x, y) or near_city(x, y, 0.03) or elev[int(y * H), int(x * W)] > 0.55: continue
        placed.append((y, x, "forest", 0.030 * (0.8 + rng.random() * 0.4), rng.choice(kinds["forest"]), rng.random() < .5))
placed.sort()
for y, x, kind, wf, path, flip in placed:
    sp = sprite(path, int(W * wf))
    if flip: sp = sp.transpose(Image.FLIP_LEFT_RIGHT)
    px, py = int(x * W - sp.width / 2), int(y * H - sp.height * 0.78)
    # 그림자: 오른쪽 아래로 눕힌 흐린 타원
    pad = int(sp.width * 0.15)
    sh = Image.new("RGBA", (sp.width + pad * 2, sp.height + pad * 2), (0, 0, 0, 0))
    ImageDraw.Draw(sh).ellipse([pad + sp.width * .12, pad + sp.height * .70, pad + sp.width * .98, pad + sp.height * 1.0], fill=(30, 22, 12, 80))
    sh = sh.filter(ImageFilter.GaussianBlur(sp.width * 0.04))
    if px - pad >= 0 and py - pad >= 0: base.alpha_composite(sh, (px - pad + int(sp.width * .03), py - pad))
    if kind == "forest": sp = ImageEnhance.Brightness(sp).enhance(0.92)
    if a.season == "winter":                       # 겨울: 빛을 빼고 밝게 — 눈 덮인 능선처럼
        sp = ImageEnhance.Brightness(ImageEnhance.Color(sp).enhance(0.45)).enhance(1.12)
    elif a.season == "autumn":
        sp = ImageEnhance.Color(sp).enhance(1.12)
    base.alpha_composite(sp, (px, py)) if px >= 0 and py >= 0 else base.paste(sp, (px, py), sp)

# ── 종이 결 · 가장자리 ────────────────────────────────────────────
out = base.convert("RGB")
arr = np.asarray(out, np.float32)
grain = (smooth_noise(2) - 0.5) * 8
v = np.clip(np.hypot((nx - .5) / .64, (ny - .5) / .62), 0, 1) ** 3
arr = (arr + grain[..., None]) * (1 - 0.32 * v[..., None])
out = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))
out.save(a.out, quality=84, method=6) if a.out.endswith(".webp") else out.save(a.out, quality=88)
print(a.out, out.size, len(placed), "sprites")
if a.preview:
    pv = out.copy(); pd = ImageDraw.Draw(pv)
    for c in geo["CITIES"]:
        x, y = c["nx"] * W, c["ny"] * H; r = 5 + 3 * c["size"]
        pd.ellipse([x - r, y - r, x + r, y + r], outline=(200, 30, 20), width=3)
    pv.save(a.preview, quality=85)
