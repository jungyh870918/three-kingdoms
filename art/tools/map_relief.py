# /// script
# requires-python = ">=3.11"
# dependencies = ["pillow", "numpy"]
# ///
"""천하 지도 2차 — 가까이 들여다보는 회화 지형 (2026-12-12)

1차(map_paint.py)는 중국 전체를 한 화면에 담은 옛 지도풍이었다. 2차는 화면의 약 3배 크기로 그려
카메라가 훑어 다니게 한다. 땅이 빽빽해야 한다 — 산맥은 봉우리 여럿이 줄지어, 숲은 나무 덩이가 무리 지어,
강은 굽이치며 넓게, 도시와 도시는 흙길로 이어진다.

지리의 정본은 게임 것: 해안 · 도시 · 관문 = art/map/geo.json · js/data.js (ROUTES · PASSES).
강과 산맥은 «보이는 것»이라 여기서 다시 긋는다 — 게임 규칙(수로 여부)은 ROUTES 가 정한다.
  강   : 관문과 나루(맹진 · 백마진 · 적벽 · 하구 · 유수구 · 번성)를 지나도록, 실제 물길에 가깝게
  산맥 : 태항 · 진령 · 대파 · 남령 … 실제 산줄기 자리, 관문 자리는 비운다

재료 (export_art.py cut 으로 오린 투명 PNG):
  art/map/relief/<kind>_<n>.png   kind = snow ridge crag red karst hillg hillo pine broad bamboo hamlet
  바닥 질감: art/map/ground/meadow · loess · farm.png (위에서 내려다본 질감, --meadow 등으로 바꿀 수 있다)

usage: uv run art/tools/map_relief.py OUT [--w 3840] [--season spring|summer|autumn|winter] [--guide GUIDE.jpg]
"""
import argparse, json, math, random, re
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageEnhance

ROOT = Path(__file__).resolve().parents[2]
ap = argparse.ArgumentParser()
ap.add_argument("out")
ap.add_argument("--w", type=int, default=3840)
ap.add_argument("--season", default="summer")
ap.add_argument("--seed", type=int, default=11)
ap.add_argument("--sprites", default=str(ROOT / "art/map/relief"))
ap.add_argument("--meadow", default=str(ROOT / "art/map/ground/meadow.png"))
ap.add_argument("--loess", default=str(ROOT / "art/map/ground/loess.png"))
ap.add_argument("--farm", default=str(ROOT / "art/map/ground/farm.png"))
ap.add_argument("--water", default=str(ROOT / "assets/art/iso/g_water.webp"))
ap.add_argument("--guide", default="", help="도시 · 관문 · 길을 겹친 검수용 그림")
a = ap.parse_args()
W = a.w
H = round(W * 378 / 640)
SEASON = a.season
geo = json.loads((ROOT / "art/map/geo.json").read_text())
rng = random.Random(a.seed)
nrng = np.random.default_rng(a.seed)
P = lambda p: (p[0] * W, p[1] * H)

# ── 게임 데이터: 길 · 관문 ─────────────────────────────────────────
data = (ROOT / "js/data.js").read_text()
rblock = data[data.index("const ROUTES"):data.index("];", data.index("const ROUTES"))]
ROUTES = [(int(x), int(y), int(w)) for x, y, w in re.findall(r"\[(\d+),\s*(\d+),\s*([01])\]", rblock)]
pblock = data[data.index("const PASSES"):data.index("];", data.index("const PASSES"))]
PASSES = [(float(x), float(y)) for x, y in re.findall(r"nx:\s*([\d.]+),\s*ny:\s*([\d.]+)", pblock)]
CITIES = {c["id"]: c for c in geo["CITIES"]}

# ── 강 — 보이는 물길 (정규 좌표, 상류 → 하구), 하구 너비(px @3840) ──────────
RIVERS = [
    # 황하 — 오르도스를 크게 돌아 동관에서 꺾이고, 맹진 · 백마진을 지나 발해로
    (32, [(.10, .43), (.16, .38), (.22, .335), (.255, .30), (.285, .25), (.305, .18), (.33, .12), (.37, .08),
          (.43, .062), (.48, .072), (.508, .11), (.517, .17), (.512, .24), (.518, .31), (.517, .365), (.535, .382),
          (.562, .374), (.588, .362), (.625, .352), (.66, .342), (.70, .334), (.735, .318), (.762, .292), (.792, .262)]),
    # 장강 — 강주 · 영안(백제성) · 이릉 · 강릉 · 적벽 · 하구 · 시상 · 유수구 · 건업
    (40, [(.08, .76), (.14, .735), (.20, .71), (.25, .69), (.30, .672), (.345, .66), (.375, .632), (.40, .598),
          (.43, .586), (.465, .598), (.50, .608), (.535, .624), (.575, .64), (.61, .622), (.634, .588), (.66, .598),
          (.69, .606), (.715, .614), (.745, .62), (.768, .596), (.786, .552), (.80, .515), (.818, .487), (.845, .482), (.872, .492)]),
    # 한수 — 한중에서 상용 · 번성/양양 사이를 지나 하구로
    (20, [(.345, .462), (.39, .468), (.43, .474), (.47, .488), (.51, .502), (.545, .522), (.572, .548), (.60, .566),
          (.628, .578), (.648, .589), (.663, .597)]),
    # 위수 — 천수에서 장안 북쪽을 지나 동관에서 황하로
    (14, [(.28, .39), (.31, .376), (.35, .368), (.39, .362), (.43, .357), (.46, .354), (.49, .356), (.515, .364)]),
    # 분수 — 진양 서쪽을 따라 내려와 황하로
    (12, [(.555, .085), (.548, .14), (.542, .20), (.536, .26), (.525, .315), (.518, .332)]),
    # 회수 — 여남 북쪽 · 수춘 북쪽을 지나 바다로
    (20, [(.575, .488), (.615, .502), (.655, .503), (.70, .498), (.735, .494), (.762, .494), (.79, .476), (.82, .456), (.85, .446)]),
    # 상수 — 영릉에서 장사 서쪽을 지나 동정호로
    (14, [(.585, .80), (.598, .755), (.612, .72), (.618, .69), (.614, .668), (.608, .652)]),
    # 감수 — 예장 서쪽을 지나 파양호로
    (14, [(.70, .80), (.708, .755), (.718, .71), (.726, .686), (.742, .664)]),
    # 민강 — 성도 서쪽을 지나 장강으로
    (12, [(.235, .44), (.245, .50), (.252, .55), (.262, .60), (.28, .64), (.30, .668)]),
    # 가릉강 — 한중 서쪽에서 강주로
    (12, [(.355, .475), (.338, .52), (.332, .57), (.338, .61), (.35, .652)]),
    # 서강 — 운귀 고원에서 남해로
    (22, [(.29, .80), (.34, .812), (.39, .822), (.44, .83), (.48, .838), (.515, .85), (.545, .872), (.56, .90)]),
    # 홍하 — 교지
    (14, [(.31, .84), (.35, .86), (.385, .875), (.405, .895), (.42, .93)]),
    # 요하 — 양평 서쪽
    (12, [(.86, .02), (.875, .05), (.89, .09), (.885, .13), (.875, .165)]),
]
LAKES = [(.605, .655, .021, .014), (.758, .645, .011, .023), (.822, .532, .009, .010)]

# ── 산맥 — (점들, 종류 가중치, 크기 배율, 줄 수) ──────────────────────
RANGES = [
    ([(.60, .09), (.595, .15), (.588, .21), (.59, .265), (.597, .31)], {"ridge": 3, "crag": 3, "hillo": 2}, 1.0, 2),   # 태항
    ([(.62, .035), (.68, .05), (.73, .045), (.79, .04), (.84, .03)], {"ridge": 3, "crag": 2, "pine": 2}, 0.9, 2),       # 연산
    ([(.36, .025), (.42, .02), (.48, .03)], {"hillo": 3, "red": 2, "crag": 1}, 0.9, 1),                                  # 음산
    ([(.02, .31), (.07, .29), (.12, .26), (.17, .225), (.22, .20), (.26, .19)], {"snow": 4, "ridge": 2}, 1.25, 2),     # 기련
    ([(.425, .23), (.43, .28), (.435, .32)], {"hillo": 3, "crag": 1}, 0.8, 1),                                           # 육반
    ([(.29, .43), (.33, .428), (.37, .426), (.415, .424), (.455, .43), (.49, .437), (.535, .436)], {"ridge": 4, "crag": 3, "snow": 1}, 1.05, 2),  # 진령
    ([(.31, .495), (.35, .497), (.39, .505), (.43, .515), (.47, .535)], {"ridge": 3, "crag": 3, "pine": 2}, 0.95, 2),  # 대파
    ([(.50, .468), (.525, .48)], {"crag": 2, "hillg": 2}, 0.8, 1),                                                       # 복우
    ([(.43, .555), (.46, .565), (.49, .575)], {"crag": 3, "karst": 1}, 0.85, 1),                                         # 무산 (북안)
    ([(.42, .63), (.455, .64), (.49, .645)], {"crag": 3, "karst": 1}, 0.85, 1),                                          # 무산 (남안)
    ([(.03, .44), (.07, .50), (.11, .56), (.15, .63), (.17, .69)], {"snow": 4, "ridge": 2}, 1.35, 3),                  # 횡단 · 서장
    ([(.02, .60), (.05, .68), (.08, .78), (.06, .88)], {"snow": 3, "ridge": 2}, 1.3, 2),
    ([(.20, .64), (.24, .67), (.30, .70), (.35, .725), (.40, .76)], {"red": 2, "crag": 2, "hillg": 2}, 0.9, 2),        # 운귀 고원
    ([(.50, .665), (.515, .715), (.535, .77)], {"crag": 2, "hillg": 2, "pine": 1}, 0.85, 1),                            # 무릉 · 설봉
    ([(.47, .785), (.52, .795), (.57, .80), (.62, .80), (.67, .805), (.72, .80)], {"red": 2, "hillg": 3, "crag": 2}, 0.9, 2),  # 남령
    ([(.43, .74), (.46, .77), (.49, .79)], {"karst": 4, "hillg": 1}, 0.9, 2),                                            # 계림 쪽 석회암 봉우리
    ([(.675, .70), (.682, .745)], {"hillg": 2, "crag": 1}, 0.8, 1),                                                      # 나소
    ([(.765, .70), (.79, .735), (.815, .69), (.83, .65)], {"hillg": 2, "crag": 2, "pine": 1}, 0.85, 2),                 # 무이
    ([(.665, .548), (.69, .545), (.718, .542)], {"hillg": 2, "crag": 1}, 0.75, 1),                                       # 대별
    ([(.765, .357), (.785, .372)], {"crag": 1, "hillg": 2}, 0.7, 1),                                                     # 태산
    ([(.925, .12), (.955, .18), (.975, .26)], {"ridge": 2, "pine": 2}, 0.85, 1),                                         # 요동
]

# ── 보조: 노이즈 · 흐림 ──────────────────────────────────────────
def noise(cell, seed_off=0):
    g = np.random.default_rng(a.seed + seed_off).random((int(H / cell) + 3, int(W / cell) + 3)).astype(np.float32)
    im = Image.fromarray((g * 255).astype(np.uint8)).resize((int(W / cell + 3) * cell, int(H / cell + 3) * cell), Image.BICUBIC)
    return np.asarray(im, np.float32)[:H, :W] / 255
def fbm(cells, ws, off=0):
    return sum(noise(c, off + i * 7) * w for i, (c, w) in enumerate(zip(cells, ws))) / sum(ws)
def blur(arr, r):
    im = Image.fromarray(np.clip(arr * 255, 0, 255).astype(np.uint8))
    return np.asarray(im.filter(ImageFilter.GaussianBlur(r)), np.float32) / 255
def smooth(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1)
    return t * t * (3 - 2 * t)
def tiled(path, tile):
    t = Image.open(path).convert("RGB").resize((tile, tile), Image.LANCZOS)
    q = Image.new("RGB", (tile * 2, tile * 2))
    q.paste(t, (0, 0)); q.paste(t.transpose(Image.FLIP_LEFT_RIGHT), (tile, 0))
    q.paste(t.transpose(Image.FLIP_TOP_BOTTOM), (0, tile)); q.paste(t.transpose(Image.ROTATE_180), (tile, tile))
    out = Image.new("RGB", (W, H))
    for y in range(0, H, tile * 2):
        for x in range(0, W, tile * 2):
            out.paste(q, (x, y))
    return np.asarray(out, np.float32)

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
def subdiv(pts, step, closed=False):
    out = []
    n = len(pts) if closed else len(pts) - 1
    for i in range(n):
        (x0, y0), (x1, y1) = pts[i], pts[(i + 1) % len(pts)]
        k = max(1, int(math.hypot(x1 - x0, y1 - y0) / step))
        for j in range(k):
            out.append((x0 + (x1 - x0) * j / k, y0 + (y1 - y0) * j / k))
    if not closed: out.append(pts[-1])
    return out
_wg = [random.Random(99).random() for _ in range(4096)]
def wig(t):
    i = int(t) % 4095; f = t - int(t); f = f * f * (3 - 2 * f)
    return _wg[i] * (1 - f) + _wg[i + 1] * f
def away(line, r):
    """도시 한가운데로 물길이 지나지 않게 — 반경 r 안의 점을 밖으로 민다"""
    out = []
    for x, y in line:
        for c in geo["CITIES"]:
            cx, cy = c["nx"] * W, c["ny"] * H
            d = math.hypot(x - cx, y - cy)
            if d < r: x, y = cx + (x - cx) / (d or 1) * r, cy + (y - cy) / (d or 1) * r
        out.append((x, y))
    return chaikin(out, False, 2)
def meander(pts, amp, wl, ph):
    """법선 방향으로 여러 파장의 굴곡 — 끝점은 그대로"""
    pts = subdiv(pts, 6)
    out = []
    s = 0
    for i, (x, y) in enumerate(pts):
        if 0 < i < len(pts) - 1:
            (xa, ya), (xb, yb) = pts[i - 1], pts[i + 1]
            dx, dy = xb - xa, yb - ya; L = math.hypot(dx, dy) or 1
            s += math.hypot(x - pts[i - 1][0], y - pts[i - 1][1])
            o = amp * (math.sin(s / wl + ph) * .5 + math.sin(s / wl * 2.3 + ph * 1.7 + math.sin(s / wl * .37) * 2) * .3
                       + math.sin(s / wl * 5.3 + ph * .3) * .12 + (wig(s / wl * 1.9 + ph * 13) - .5) * .5)
            out.append((x - dy / L * o, y + dx / L * o))
        else:
            out.append((x, y))
    return chaikin(out, False, 2)

# ── 땅 마스크 — 다각형을 거칠게 흔들어 자연스러운 해안선 ─────────────
def offframe(poly):
    f = lambda v: -0.06 if v <= 0.003 else 1.06 if v >= 0.997 else v
    return [(f(x), f(y)) for x, y in poly]
mk = Image.new("L", (W, H), 0)
d = ImageDraw.Draw(mk)
for poly in (geo["MAINLAND"], geo["LIAODONG"]):
    pts = chaikin([P(p) for p in offframe(poly)], True, 3)
    d.polygon(pts, fill=255)
for x, y, rx, ry in geo["ISLES"]:
    pts = [(x * W + math.cos(t) * rx * W * (1 + .18 * math.sin(t * 3 + x * 9)), y * H + math.sin(t) * ry * H * (1 + .15 * math.cos(t * 4)))
           for t in np.linspace(0, 6.283, 60)]
    d.polygon(pts, fill=255)
land0 = np.asarray(mk, np.float32) / 255
coastn = fbm([90, 34, 12], [.55, .3, .15], 1)
landf = blur(land0, W * .004) + (coastn - .5) * .55
land = smooth(.47, .53, landf)
land = blur(land, 1.0)
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
nx, ny = xx / W, yy / H

# ── 산 기운 (산맥 자리) — 밑 땅을 그늘지게 하고 결을 거칠게 ───────────────
mt = Image.new("L", (W, H), 0)
md = ImageDraw.Draw(mt)
for pts, kinds, k, rows in RANGES:
    md.line([P(p) for p in subdiv(pts, .01)], fill=255, width=int(W * .028 * k * (1 + .3 * (rows - 1))), joint="curve")
mtn = blur(np.asarray(mt, np.float32) / 255, W * .012) * land

# ── 땅 빛 — 지역(북 황토 · 중원 · 남 녹음 · 서 고원) + 얼룩 ─────────────
SEAS = {
    "spring": dict(plain=(146, 156, 86), loess=(184, 160, 98), green=(98, 136, 64), plateau=(140, 124, 86), mtn=(104, 100, 72)),
    "summer": dict(plain=(128, 146, 74), loess=(176, 154, 92), green=(82, 124, 56), plateau=(130, 122, 82), mtn=(92, 96, 66)),
    "autumn": dict(plain=(170, 150, 84), loess=(192, 156, 90), green=(128, 132, 64), plateau=(150, 120, 80), mtn=(112, 96, 68)),
    "winter": dict(plain=(178, 176, 160), loess=(196, 190, 172), green=(132, 142, 118), plateau=(206, 204, 198), mtn=(196, 198, 200)),
}[SEASON]
C = {k: np.array(v, np.float32) for k, v in SEAS.items()}
north = smooth(.40, .16, ny)
south = smooth(.46, .66, ny)
west = smooth(.30, .13, nx) * (1 - smooth(.55, .8, ny) * .5)
patch = fbm([260, 110, 46], [.5, .32, .18], 3)
col = C["plain"] + (C["loess"] - C["plain"]) * north[..., None]
col = col + (C["green"] - col) * south[..., None]
col = col + (C["plateau"] - col) * west[..., None]
# 얼룩 — 초록이 짙은 데와 누런 데가 번갈아 (위에서 본 들판의 리듬)
pg = np.clip((patch - .5) * 2.4, -1, 1)[..., None]
col = col + np.where(pg > 0, (C["green"] * .92 - col) * pg * .55, (C["loess"] * 1.04 - col) * (-pg) * .42)
col = col + (C["mtn"] - col) * (mtn[..., None] * .55)
# 질감 — 들은 풀, 북은 황토. 결(명암)만 곱한다
mead = tiled(a.meadow, 420); loe = tiled(a.loess, 420)
tex = mead + (loe - mead) * np.clip(north + west * .6 + mtn * .4, 0, 1)[..., None]
lum = tex.mean(axis=2, keepdims=True)
col = col * (1 + (lum - lum.mean()) / 255 * 1.05)
col = col * .82 + tex * .18 * (col.mean() / tex.mean())
# 고도 음영 — 산 기운 + 잔 노이즈의 기울기, 왼쪽 위 빛
rel = blur(np.clip(mtn * .8 + fbm([300, 130, 60], [.5, .3, .2], 5) * .22, 0, 1), 4)
gy, gx = np.gradient(rel)
sh = np.clip(-(gx + gy) * W * .07, -1, 1)
col = col * (1 + sh[..., None] * .12)

# ── 논밭 — 평지 도시 둘레와 중원 들판 (늦봄~가을, 겨울엔 옅게) ─────────────
if a.farm:
    farm = tiled(a.farm, 220)
    fm = np.zeros((H, W), np.float32)
    for c in geo["CITIES"]:
        if c["t"] == "s": continue
        r = W * (.026 + .008 * c["size"])
        fm = np.maximum(fm, np.clip(1 - np.hypot(xx - c["nx"] * W, (yy - c["ny"] * H) * 1.25) / r, 0, 1))
    plains = smooth(.5, .7, ny * 0 + nx) * 0 + (smooth(.52, .58, nx) * smooth(.84, .78, nx) * smooth(.22, .28, ny) * smooth(.58, .52, ny))
    fm = np.clip(fm * 1.6, 0, 1) * smooth(.45, .62, fbm([60, 20], [.7, .3], 9) + fm * .25)
    fm = np.maximum(fm, plains * smooth(.58, .7, fbm([90, 30], [.7, .3], 13)))
    fm = blur(fm, 14) * (1 - mtn) * land * (.25 if SEASON == "winter" else .42)
    if SEASON == "winter":
        farm = farm * .4 + np.array([200, 196, 184], np.float32) * .6
    col = col + (farm * (col.mean() / farm.mean()) - col) * fm[..., None]

# ── 해안 안쪽 모래톱 ────────────────────────────────────────────
inner = (1 - blur(land, W * .0016)) * land
col = col + (np.array([198, 184, 136], np.float32) - col) * np.clip(inner * 2.2, 0, .8)[..., None]

# ── 바다 — 해안에서 멀수록 깊은 쪽빛, 물결 결 ───────────────────────────
near = blur(land, W * .012)
deep, shallow = np.array([30, 58, 98], np.float32), np.array([62, 112, 140], np.float32)
if SEASON == "winter": deep, shallow = deep * .9 + 8, shallow * .9 + 12
seac = deep + (shallow - deep) * np.clip(near * 2.4, 0, 1)[..., None]
wt = tiled(a.water, 360)
wl = wt.mean(axis=2, keepdims=True)
seac = seac * (1 + (wl - wl.mean()) / 255 * .9)
img = col * land[..., None] + seac * (1 - land[..., None])

# 해안선 — 물 쪽 흰 거품 한 줄, 땅 쪽 어두운 가장자리
edge = np.clip(blur(land, 1.6) - land, 0, 1) * 3
foam = np.clip(blur(land, 5) - land, 0, 1) * 2.2
img = img + (np.array([214, 226, 220], np.float32) - img) * np.clip(foam * .55, 0, .6)[..., None]
img = img * (1 - np.clip(edge, 0, 1)[..., None] * .35)
base = Image.fromarray(np.clip(img, 0, 255).astype(np.uint8)).convert("RGBA")
del col, tex, mead, loe, seac, wt

# ── 강 · 호수 ───────────────────────────────────────────────────
WATER = (54, 98, 138) if SEASON != "winter" else (92, 120, 146)
rv_mask = Image.new("L", (W, H), 0); rvd = ImageDraw.Draw(rv_mask)
bank = Image.new("L", (W, H), 0); bd = ImageDraw.Draw(bank)
hi = Image.new("L", (W, H), 0); hd = ImageDraw.Draw(hi)
river_lines = []
for wmax, pts in RIVERS:
    ph = rng.random() * 6.28
    line = away(meander([P(p) for p in pts], amp=W * .0045, wl=W * .0085, ph=ph), 62 * W / 3840)
    river_lines.append(line)
    n = len(line)
    k = W / 3840
    for i in range(n - 1):
        t = i / (n - 1)
        w = (5 + (wmax - 5) * t ** .8) * k
        bd.line([line[i], line[i + 1]], fill=255, width=int(w + 9 * k))
        rvd.line([line[i], line[i + 1]], fill=255, width=max(2, int(w)))
        if w > 10 * k: hd.line([line[i], line[i + 1]], fill=255, width=max(1, int(w * .28)))
    # 둥근 이음
    for i in range(0, n, 3):
        t = i / (n - 1); w = (5 + (wmax - 5) * t ** .8) * k
        x, y = line[i]
        bd.ellipse([x - (w + 9 * k) / 2, y - (w + 9 * k) / 2, x + (w + 9 * k) / 2, y + (w + 9 * k) / 2], fill=255)
        rvd.ellipse([x - w / 2, y - w / 2, x + w / 2, y + w / 2], fill=255)
for x, y, rx, ry in LAKES:
    pts = [(x * W + math.cos(t) * rx * W * (1 + .22 * math.sin(t * 3 + x * 17) + .1 * math.sin(t * 7)),
            y * H + math.sin(t) * ry * H * (1 + .2 * math.cos(t * 5 + y * 11)))
           for t in np.linspace(0, 6.283, 90)]
    rvd.polygon(pts, fill=255)
    bd.polygon([(px_ + (px_ - x * W) * .08, py_ + (py_ - y * H) * .1) for px_, py_ in pts], fill=255)
bank_a = np.asarray(bank.filter(ImageFilter.GaussianBlur(2.2)), np.float32) / 255 * land
water_a = np.asarray(rv_mask.filter(ImageFilter.GaussianBlur(.9)), np.float32) / 255 * land
hi_a = np.asarray(hi.filter(ImageFilter.GaussianBlur(2.5)), np.float32) / 255 * land
arr = np.asarray(base, np.float32)[..., :3]
bank_col = np.array([70, 74, 46] if SEASON != "winter" else [120, 120, 110], np.float32)
arr = arr + (bank_col - arr) * (bank_a[..., None] * .75)
wtex = tiled(a.water, 200).mean(axis=2, keepdims=True)
wcol = np.array(WATER, np.float32) * (1 + (wtex - wtex.mean()) / 255 * .8)
arr = arr + (wcol - arr) * water_a[..., None]
arr = arr + (np.array([140, 178, 196], np.float32) - arr) * (hi_a[..., None] * .35)
base = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8)).convert("RGBA")
water_m = np.asarray(rv_mask, np.float32) / 255
del arr, wtex, wcol

# ── 흙길 — 육로(ROUTES 수로=0)마다 살짝 굽은 길, 강을 건너는 곳엔 나무다리 ──────
road = Image.new("L", (W, H), 0); rdd = ImageDraw.Draw(road)
edge_l = Image.new("L", (W, H), 0); ed = ImageDraw.Draw(edge_l)
bridges = []
k = W / 3840
road_lines = []
for a_, b_, wat in ROUTES:
    if wat: continue
    A, B = CITIES[a_], CITIES[b_]
    ax, ay, bx, by = A["nx"] * W, A["ny"] * H, B["nx"] * W, B["ny"] * H
    L = math.hypot(bx - ax, by - ay)
    h = ((a_ * 73 + b_ * 151) % 100) / 100 - .5
    cx, cy = (ax + bx) / 2 - (by - ay) / L * h * L * .22, (ay + by) / 2 + (bx - ax) / L * h * L * .22
    pts = [((1 - t) ** 2 * ax + 2 * (1 - t) * t * cx + t * t * bx, (1 - t) ** 2 * ay + 2 * (1 - t) * t * cy + t * t * by)
           for t in np.linspace(0, 1, max(8, int(L / 10)))]
    pts = meander(pts, amp=W * .0012, wl=W * .004, ph=h * 9)
    road_lines.append(pts)
    ed.line(pts, fill=255, width=int(8 * k), joint="curve")
    rdd.line(pts, fill=255, width=int(4.4 * k), joint="curve")
    for i in range(len(pts) - 1):
        x, y = pts[i]
        if 0 <= int(y) < H and 0 <= int(x) < W and water_m[int(y), int(x)] > .5:
            bridges.append((pts[max(0, i - 3)], pts[min(len(pts) - 1, i + 3)]))
ra = np.asarray(road.filter(ImageFilter.GaussianBlur(.8)), np.float32) / 255 * land
ea = np.asarray(edge_l.filter(ImageFilter.GaussianBlur(1.6)), np.float32) / 255 * land
arr = np.asarray(base, np.float32)[..., :3]
rc = np.array([206, 182, 128] if SEASON != "winter" else [214, 206, 190], np.float32)
arr = arr * (1 - ea[..., None] * .22 * (1 - water_m[..., None]))
arr = arr + (rc - arr) * (ra[..., None] * .8 * (1 - water_m[..., None]))
base = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8)).convert("RGBA")
del arr
bl = Image.new("RGBA", (W, H), (0, 0, 0, 0)); bdr = ImageDraw.Draw(bl)
for p0, p1 in bridges:
    bdr.line([p0, p1], fill=(52, 36, 22, 230), width=int(9 * k))
    bdr.line([p0, p1], fill=(132, 96, 58, 255), width=int(6 * k))
base.alpha_composite(bl)
road_m = np.asarray(edge_l.filter(ImageFilter.MaxFilter(9)), np.float32) / 255

# ── 산 · 숲 조각 ────────────────────────────────────────────────
SD = Path(a.sprites)
FALL = {"snow": ["ridge", "crag"], "ridge": ["crag"], "red": ["crag"], "karst": ["crag"], "hillg": ["broad", "crag"],
        "hillo": ["hillg", "crag"], "pine": ["broad"], "broad": ["pine"], "bamboo": ["broad"], "hamlet": [], "crag": []}
SP = {k: sorted(SD.glob(f"{k}_*.png")) for k in FALL}
# 숲은 전장의 나무 덩이를 그대로 (지도용 숲 후보는 빈터를 둘러싼 고리로 나와 버림 — reviews/2026-12-12_25d.md)
ISO = ROOT / "assets/art/iso"
if not SP["pine"] and (ISO / "tree_pine.png").exists(): SP["pine"] = [ISO / "tree_pine.png"]
if not SP["broad"] and (ISO / "tree_broad.png").exists(): SP["broad"] = [ISO / "tree_broad.png"]
# «작은 산»은 능선 조각을 작게 — 전장의 회색 바위 기둥은 지도 화풍과 어긋난다
if not SP["crag"]: SP["crag"] = SP["ridge"] + SP["red"][:1]
def kind_ok(kd):
    for k2 in [kd] + FALL[kd]:
        if SP[k2]: return k2
    return None
SIZE = {"snow": (150, 230), "ridge": (170, 250), "crag": (110, 160), "red": (110, 170), "karst": (70, 105),
        "hillg": (95, 150), "hillo": (100, 160), "pine": (42, 70), "broad": (44, 72), "bamboo": (34, 52), "hamlet": (100, 140)}
cache = {}
SKIRT = {"snow", "ridge", "hillg", "hillo", "red", "karst"}
def feather(im, whole=False):
    """생성기가 산 밑에 붙인 땅 조각(디오라마 받침)을 지도 땅에 녹인다 —
    윤곽에서 안쪽으로 서서히 투명하게, 단 아래쪽만 (봉우리 윤곽은 또렷하게 둔다)"""
    a_ = im.getchannel("A")
    r = max(2, int(im.width * .07))
    core = a_.point(lambda v: 255 if v > 128 else 0).filter(ImageFilter.MinFilter(2 * (r // 2) + 1)).filter(ImageFilter.GaussianBlur(r * .9))
    A0 = np.asarray(a_, np.float32) / 255; Ac = np.asarray(core, np.float32) / 255
    yy_ = np.linspace(0, 1, im.height, dtype=np.float32)[:, None]
    wgt = np.clip((yy_ - .38) / .34, 0, 1); wgt = wgt * wgt * (3 - 2 * wgt)
    if whole: wgt = np.ones_like(wgt)
    A1 = A0 * (1 - wgt + wgt * np.clip(Ac * 1.25, 0, 1))
    rgb = np.asarray(im, np.float32)[..., :3]
    rgb = rgb * (1 - wgt[..., None] * .12)          # 받침 땅은 조금 가라앉힌다
    return Image.fromarray(np.dstack([np.clip(rgb, 0, 255), A1 * 255]).astype(np.uint8), "RGBA")
def sprite(path, width, flip):
    key = (path, width, flip)
    if key not in cache:
        im = Image.open(path).convert("RGBA")
        im = im.crop(im.getchannel("A").getbbox())
        im = im.resize((width, max(1, round(im.height * width / im.width))), Image.LANCZOS)
        kd0 = Path(path).stem.split("_")[0]
        if kd0 in SKIRT or kd0 == "hamlet": im = feather(im, whole=kd0 == "hamlet")
        if flip: im = im.transpose(Image.FLIP_LEFT_RIGHT)
        cache[key] = im
    return cache[key]

CITY_PX = [(c["nx"] * W, c["ny"] * H, c["size"]) for c in geo["CITIES"]]
PASS_PX = [(x * W, y * H) for x, y in PASSES]
def free(x, y, w, h):
    """밑동 (x, y), 너비 w · 키 h 의 조각을 둘 수 있는가"""
    if not (0 <= x < W and 0 <= y < H): return False
    for ox in (-w * .32, 0, w * .32):
        xi, yi = int(min(W - 1, max(0, x + ox))), int(y)
        yi2 = int(max(0, y - w * .15))
        if land[yi, xi] < .97 or water_m[yi, xi] > .05 or water_m[yi2, xi] > .05: return False
        # 길은 밑동 가운데만 막는다 — 녹아드는 받침 가장자리는 길 가에 걸쳐도 된다
        if ox == 0 and (road_m[yi, xi] > .05 or road_m[yi2, xi] > .05): return False
    s = W / 3840
    x0, x1, y0, y1 = x - w * .42, x + w * .42, y - h * .85, y      # 조각의 몸 (받침 가장자리는 녹으니 조금 좁게)
    for cx, cy, sz in CITY_PX:
        # 성 · 깃발 · 이름이 설 자리 — 성 위로 깃발, 아래로 이름
        hw = (46 + sz * 10) * s
        if x1 > cx - hw and x0 < cx + hw and y1 > cy - 98 * s and y0 < cy + 42 * s: return False
    for px_, py_ in PASS_PX:
        if x0 - 10 * s < px_ < x1 + 10 * s and y0 < py_ < y1 + 16 * s and math.hypot(x - px_, (y - py_) * 1.5) < 26 * s + w * .3: return False
    return True

placed = []
ASPECT = {}
def aspect(path):
    if path not in ASPECT:
        im = Image.open(path); bb = im.getchannel("A").getbbox() if im.mode == "RGBA" else None
        ASPECT[path] = ((bb[3] - bb[1]) / (bb[2] - bb[0])) if bb else im.height / im.width
    return ASPECT[path]
def put(kd, x, y, scale=1.0):
    k2 = kind_ok(kd)
    if not k2: return False
    lo, hi_ = SIZE[k2]
    w = int((lo + (hi_ - lo) * rng.random()) * scale * W / 3840)
    path = rng.choice(SP[k2])
    if not free(x, y, w, w * aspect(path)): return False
    placed.append((y, x, k2, w, path, rng.random() < .5))
    return True

def pick(weights):
    ks = list(weights); r = rng.random() * sum(weights.values())
    for k2 in ks:
        r -= weights[k2]
        if r <= 0: return k2
    return ks[-1]
for pts, kinds, sc, rows in RANGES:
    line = subdiv([P(p) for p in pts], 4)
    seglen = sum(math.hypot(line[i + 1][0] - line[i][0], line[i + 1][1] - line[i][1]) for i in range(len(line) - 1))
    s = 0
    targets = []
    i = 0
    step = 58 * sc * W / 3840
    acc = 0
    for i in range(len(line) - 1):
        (x0, y0), (x1, y1) = line[i], line[i + 1]
        L = math.hypot(x1 - x0, y1 - y0)
        acc += L
        while acc >= step:
            acc -= step
            t = 1 - acc / L if L else 0
            x, y = x0 + (x1 - x0) * t, y0 + (y1 - y0) * t
            dx, dy = (x1 - x0) / (L or 1), (y1 - y0) / (L or 1)
            for r in range(rows):
                off = (r - (rows - 1) / 2) * 70 * sc * W / 3840 + (rng.random() - .5) * 40 * W / 3840
                kd = pick(kinds)
                if r != (rows - 1) // 2 and kd in ("snow", "ridge") and rng.random() < .6: kd = "crag"
                targets.append((x - dy * off + (rng.random() - .5) * 30, y + dx * off + (rng.random() - .5) * 20, kd, sc * (.8 + rng.random() * .3)))
    for x, y, kd, s2 in targets:
        if not put(kd, x, y, s2):
            if not put(kd, x + (rng.random() - .5) * 40, y + (rng.random() - .5) * 24, s2 * .75):
                put("crag", x + (rng.random() - .5) * 30, y, s2 * .8)
fn = fbm([140, 50], [.7, .3], 21)          # 숲 · 언덕이 무리 지는 자리
# 흩어진 언덕 — 황토 고원(북서)은 누런 언덕, 남쪽은 푸른 언덕
for _ in range(int(900 * (W / 3840) ** 2)):
    x, y = rng.random() * W, rng.random() * H
    fx, fy = x / W, y / H
    if fy < .38 and fx < .6 and fn[int(y), int(x)] > .48 and rng.random() < .45: put("hillo", x, y, .8)
    elif fy > .55 and rng.random() < .35: put("hillg", x, y, .75)
# 숲 — 씨앗 하나에 덩이 여럿 (숲 띠). 남 · 사천 · 동북에 많고 중원 들판엔 드물게
forest_d = np.clip(south * .9 + smooth(.86, .95, nx) * north * .8 + (smooth(.20, .26, nx) * smooth(.36, .30, nx) * smooth(.48, .52, ny) * smooth(.66, .6, ny)) * .8
                   + .18 - (smooth(.55, .6, nx) * smooth(.82, .77, nx) * smooth(.24, .28, ny) * smooth(.56, .5, ny)) * .16, 0, 1)
for _ in range(int(2600 * (W / 3840) ** 2)):
    x, y = rng.random() * W, rng.random() * H
    xi, yi = int(x), int(y)
    if land[yi, xi] < .97 or fn[yi, xi] < .52 or rng.random() > forest_d[yi, xi] * 1.2: continue
    sub = "bamboo" if (y / H > .58 and rng.random() < .18) else ("pine" if (y / H < .42 or mtn[yi, xi] > .3 or rng.random() < .3) else "broad")
    for j in range(rng.randint(2, 6)):
        put(sub, x + (rng.random() - .5) * 120 * W / 3840, y + (rng.random() - .5) * 60 * W / 3840, .75 + rng.random() * .4)
# 들판의 작은 숲 — 중원도 비어 보이지 않게 한두 덩이씩
for _ in range(int(1400 * (W / 3840) ** 2)):
    x, y = rng.random() * W, rng.random() * H
    if land[int(y), int(x)] < .97 or fn[int(y), int(x)] > .5: continue
    if north[int(y), int(x)] > .4 and rng.random() < .7: continue      # 황토 고원은 나무가 드물다
    sub = "pine" if y / H < .4 else "broad"
    for j in range(rng.randint(1, 3)):
        put(sub, x + (rng.random() - .5) * 50 * W / 3840, y + (rng.random() - .5) * 26 * W / 3840, .6 + rng.random() * .25)
# 마을 — 평지 도시 둘레에 초가 한두 채
for c in geo["CITIES"]:
    for j in range(2 if c["size"] >= 2 else 1):
        ang = rng.random() * 6.28
        r = (120 + rng.random() * 60) * W / 3840
        put("hamlet", c["nx"] * W + math.cos(ang) * r, c["ny"] * H + math.sin(ang) * r * .6 + 30 * W / 3840, 1)

placed.sort(key=lambda t: t[0])
# 그림자 한 장 — 오른쪽 아래로 눕힌 타원을 모아 한 번에 흐린다
shl = Image.new("L", (W, H), 0); sd = ImageDraw.Draw(shl)
for y, x, kd, w, path, flip in placed:
    big = kd in ("snow", "ridge", "red", "crag", "karst")
    sd.ellipse([x - w * .40 + w * .10, y - w * (.16 if big else .10), x + w * .52 + w * .10, y + w * (.10 if big else .07)], fill=170 if big else 130)
sha = np.asarray(shl.filter(ImageFilter.GaussianBlur(7 * W / 3840)), np.float32)[..., None] / 255
arr = np.asarray(base, np.float32)[..., :3] * (1 - sha * .42)
base = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8)).convert("RGBA")
del arr
for y, x, kd, w, path, flip in placed:
    sp = sprite(path, w, flip)
    if SEASON == "winter":
        sp2 = ImageEnhance.Brightness(ImageEnhance.Color(sp).enhance(.35)).enhance(1.18 if kd in ("snow", "ridge", "crag", "red", "hillo", "hillg") else 1.02)
    elif SEASON == "autumn" and kd in ("broad", "hillg"):
        r_, g_, b_, a_ = sp.split()
        sp2 = Image.merge("RGBA", (r_.point(lambda v: min(255, v * 1.22)), g_.point(lambda v: v * 1.0), b_.point(lambda v: v * .8), a_))
    elif SEASON == "spring" and kd in ("broad", "hillg", "bamboo"):
        sp2 = ImageEnhance.Color(sp).enhance(1.12)
    else:
        sp2 = sp
    base.alpha_composite(sp2, (int(x - sp.width / 2), int(y - sp.height))) if x - sp.width / 2 >= 0 and y - sp.height >= 0 \
        else base.paste(sp2, (int(x - sp.width / 2), int(y - sp.height)), sp2)

# ── 겨울 — 북쪽 땅에 눈 ─────────────────────────────────────────
out = base.convert("RGB")
if SEASON == "winter":
    arr = np.asarray(out, np.float32)
    snow = np.clip(smooth(.62, .30, ny) * .7 + (fbm([40, 14], [.6, .4], 31) - .5) * .5, 0, .75) * land
    arr = arr + (np.array([236, 238, 240], np.float32) - arr) * snow[..., None]
    out = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))
out.save(a.out, quality=82, method=6) if a.out.endswith(".webp") else out.save(a.out, quality=88)
print(a.out, out.size, len(placed), "sprites", len([1 for r in ROUTES if not r[2]]), "roads", len(bridges), "bridge px")

if a.guide:
    g = out.copy(); gd = ImageDraw.Draw(g)
    for c in geo["CITIES"]:
        x, y = c["nx"] * W, c["ny"] * H; r = 14 + 6 * c["size"]
        gd.ellipse([x - r, y - r, x + r, y + r], outline=(220, 30, 20), width=4)
        gd.text((x + r + 4, y - 10), str(c["id"]), fill=(255, 255, 255))
    for x, y in PASS_PX:
        gd.rectangle([x - 8, y - 8, x + 8, y + 8], outline=(40, 120, 255), width=4)
    g.resize((W // 2, H // 2), Image.LANCZOS).save(a.guide, quality=85)
