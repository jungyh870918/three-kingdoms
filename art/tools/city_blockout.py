"""성 안(城內) 밑그림 — 도시를 눌렀을 때 뜨는 성 안 화면의 블렌더 덩어리 모형.

왜: 성 안 그림은 «어느 건물을 누르면 어느 명령» 이 붙는다. 생성기에 구도를 통째로 맡기면 건물 자리가
    그림마다 달라 누를 자리를 못 박는다. 그래서 블렌더로 성벽 · 관아 · 병영 · 저자 · 논밭의 덩어리를
    먼저 놓아 한 카메라로 찍고(밑그림), 그 위에 그림을 입힌다(BFL — 구도는 밑그림 그대로).
    건물마다 화면 자리(누를 다각형 · 이름패 자리)를 같은 카메라로 투영해 JSON 으로 남긴다.

실행:
    blender -b -P art/tools/city_blockout.py -- PLAIN            # → art/city/clay/PLAIN.png · PLAIN.json
    blender -b -P art/tools/city_blockout.py -- PLAIN --preview  # 반 크기 · 빠르게
    blender -b -P art/tools/city_blockout.py -- RIVER | MOUNT    # 강변성 · 산성 (2026-12-16)

평야성 r1 에서 BFL 은 «멀리서 본 성 전체» 구도를 버리고 성 안으로 다가갔고, 그 그림이 통과했다.
그래서 강변성 · 산성은 처음부터 그 다가간 구도(성 안 한 폭 + 앞쪽 성벽 · 물 · 들)로 찍는다.
산성은 비탈이라 계단 단(段)마다 땅 높이를 올린다 — at(z) 안에서 놓은 것은 모두 그 높이에 선다.

좌표: 미터, 땅 z=0. x 동쪽 · y 북쪽. 성벽은 x∈[-120, 120] · y∈[-90, 90].
      카메라는 남남동 하늘에서 북북서를 내려다본다 — 남문 · 남쪽 논밭이 화면 아래, 관아가 위 가운데.
"""
import bpy, bmesh, json, math, random, sys
from pathlib import Path
from mathutils import Vector, Euler
from bpy_extras.object_utils import world_to_camera_view

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "art" / "city" / "clay"
W, H = 2560, 1440                   # 16:9 — 화면보다 크게 그려 끌어 훑는다
ELEV, AZIM = 36.0, 18.0             # 내려다보는 각 · 돌린 각 (남남동에서)
LENS = 50.0
TARGET = (0.0, 8.0)                 # 화면 한가운데에 올 땅 점
DIST = 540.0

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
KIND = (argv[0] if argv else "PLAIN").upper()
PREVIEW = "--preview" in argv
rng = random.Random(7)
# 다가간 구도 — 강변성 · 산성 (평야성 통과 그림의 높이 · 각도에 맞춤)
CAMS = {
    "RIVER": dict(elev=40.0, azim=0.0, lens=50.0, target=(0.0, -46.0), dist=430.0),
    "MOUNT": dict(elev=33.0, azim=0.0, lens=50.0, target=(0.0, -26.0, 30.0), dist=480.0),
}
if KIND in CAMS:
    _c = CAMS[KIND]; ELEV, AZIM, LENS, TARGET, DIST = _c["elev"], _c["azim"], _c["lens"], _c["target"], _c["dist"]

BASE = [0.0]                         # 지금 놓는 것이 설 땅 높이 (산성 계단 단)


class at:
    """with at(z): — 이 안에서 놓는 덩어리는 모두 z 만큼 올라 선다"""
    def __init__(self, z): self.z = z
    def __enter__(self): self.old = BASE[0]; BASE[0] = self.z
    def __exit__(self, *a): BASE[0] = self.old


def lin(c):
    return tuple(((v / 255) / 12.92 if v / 255 <= .04045 else (((v / 255) + .055) / 1.055) ** 2.4) for v in c) + (1,)


MATS = {}


def mat(rgb, rough=.85, scale=1.4, spread=(.72, 1.22)):
    """색 덩어리 + 월드 좌표 결(매끈한 면은 생성기를 셀 애니 배경으로 끌고 간다)"""
    k = (rgb, rough, scale, spread)
    if k in MATS: return MATS[k]
    m = bpy.data.materials.new(f"m{len(MATS)}"); m.use_nodes = True
    nt = m.node_tree; b = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    b.inputs["Roughness"].default_value = rough
    tc = nt.nodes.new("ShaderNodeNewGeometry")
    nz = nt.nodes.new("ShaderNodeTexNoise"); nz.inputs["Scale"].default_value = scale
    nz.inputs["Detail"].default_value = 8; nz.inputs["Roughness"].default_value = .6
    nt.links.new(tc.outputs["Position"], nz.inputs["Vector"])
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].color = lin(tuple(max(0, v * spread[0]) for v in rgb))
    ramp.color_ramp.elements[1].color = lin(tuple(min(255, v * spread[1]) for v in rgb))
    ramp.color_ramp.elements[0].position = .3; ramp.color_ramp.elements[1].position = .7
    nt.links.new(nz.outputs["Fac"], ramp.inputs["Fac"]); nt.links.new(ramp.outputs["Color"], b.inputs["Base Color"])
    MATS[k] = m
    return m


def link(o, col, **kw):
    o.data.materials.append(col if isinstance(col, bpy.types.Material) else mat(col, **kw)); return o


def box(c, s, col, rz=0, **kw):
    """c=(x, y, 바닥 z) · s=(가로, 세로, 높이) · rz 도"""
    bpy.ops.mesh.primitive_cube_add(size=1, location=(c[0], c[1], BASE[0] + c[2] + s[2] / 2), rotation=(0, 0, math.radians(rz)))
    o = bpy.context.object; o.scale = s; return link(o, col, **kw)


def cyl(c, r, h, col, n=16, r2=None, **kw):
    if r2 is None:
        bpy.ops.mesh.primitive_cylinder_add(vertices=n, radius=r, depth=h, location=(c[0], c[1], BASE[0] + c[2] + h / 2))
    else:
        bpy.ops.mesh.primitive_cone_add(vertices=n, radius1=r, radius2=r2, depth=h, location=(c[0], c[1], BASE[0] + c[2] + h / 2))
    return link(bpy.context.object, col, **kw)


def blob(c, r, col, sz=1.0, n=10, **kw):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=n, ring_count=max(5, n // 2), radius=r, location=(c[0], c[1], BASE[0] + c[2]))
    o = bpy.context.object; o.scale = (1, 1, sz); return link(o, col, **kw)


def mesh(name, verts, faces, col, **kw):
    me = bpy.data.meshes.new(name); me.from_pydata(verts, [], faces); me.update()
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
    return link(o, col, **kw)


def roof(c, w, d, h, col, rz=0, hip=0.0, eave=0.9, lift=0.0):
    """기와 지붕 — c=(x, y, 처마 z). 용마루는 가로(w) 방향. hip>0 이면 우진각(양 끝이 비스듬)
    lift: 처마 끝을 살짝 들어 올림(한식 지붕의 곡선을 덩어리로)"""
    x, y, z = c; z += BASE[0]; a = math.radians(rz); ca, sa = math.cos(a), math.sin(a)
    hw, hd = w / 2 + eave, d / 2 + eave
    rh = max(0.0, hw - hip)
    loc = [(-hw, -hd, lift), (hw, -hd, lift), (hw, hd, lift), (-hw, hd, lift), (-rh, 0, h), (rh, 0, h)]
    v = [(x + px * ca - py * sa, y + px * sa + py * ca, z + pz) for px, py, pz in loc]
    f = [(0, 1, 5, 4), (2, 3, 4, 5), (1, 2, 5), (3, 0, 4), (0, 3, 2, 1)]
    return mesh("roof", v, f, col, scale=3.0, spread=(.62, 1.3))


# ── 팔레트 ───────────────────────────────────────────────
TILE = (70, 72, 76); TILE_D = (52, 54, 60); TILE_W = (96, 90, 82); THATCH = (150, 124, 78)
PLASTER = (196, 186, 164); EARTHWALL = (168, 140, 100); RAMMED = (150, 124, 88); WOOD = (110, 72, 44)
LACQ = (140, 44, 34); STONE = (138, 132, 120); STONE_D = (100, 96, 88)
ROAD = (176, 156, 120); YARD = (160, 138, 104); PLAZA = (168, 160, 144)
GRASS = (98, 118, 66); GRASS_D = (72, 92, 52); TREE = (56, 82, 46); TREE_L = (86, 110, 58); PINE = (40, 64, 44)
WATER = (74, 104, 112); FIELD_G = (112, 142, 62); FIELD_Y = (176, 160, 82); FIELD_B = (138, 112, 76)
CANVAS = (206, 192, 160); RED = (168, 50, 40); BLUE = (64, 84, 120); HILL = (92, 108, 78); HILL_F = (120, 132, 118)

PLACES = {}   # 이름 → {"box": (x0, y0, x1, y1, ztop), "anchor": (x, y, z)}


def place(key, x0, y0, x1, y1, ztop, anchor):
    """누를 자리 — 지금 땅 높이(BASE)에서 ztop 까지"""
    z0 = BASE[0]
    PLACES[key] = {"box": (x0, y0, x1, y1, z0, z0 + ztop), "anchor": (anchor[0], anchor[1], z0 + anchor[2])}


def tree(x, y, s=1.0, kind=None):
    kind = kind or rng.choice(("broad", "broad", "pine"))
    if kind == "pine":
        cyl((x, y, 0), .35 * s, 2.2 * s, WOOD, n=6)
        cyl((x, y, 1.6 * s), 2.4 * s, 5.5 * s, PINE, n=8, r2=.3 * s)
    else:
        cyl((x, y, 0), .4 * s, 2.6 * s, WOOD, n=6)
        blob((x, y, 4.6 * s), 3.0 * s, rng.choice((TREE, TREE_L)), sz=.8)


def house(x, y, w, d, wall_h=3.2, rz=0, wall=PLASTER, rf=TILE, roof_h=None, hip=0.0):
    box((x, y, 0), (w, d, wall_h), wall, rz=rz)
    roof((x, y, wall_h), w, d, roof_h or d * .42, rf, rz=rz, hip=hip, eave=.9, lift=.25)


def hall(x, y, w, d, base=1.2, wall_h=5.0, rz=0, rf=TILE_D, tiers=1, pillars=LACQ):
    """기단 위 큰 전각 — 겹처마(tiers=2) 가능"""
    box((x, y, 0), (w + 4, d + 4, base), STONE)
    box((x, y, base), (w, d, wall_h), pillars)
    if tiers == 2:
        roof((x, y, base + wall_h), w + 1.6, d + 1.6, 1.6, rf, rz=rz, hip=0, eave=1.4, lift=.4)
        box((x, y, base + wall_h + 1.4), (w * .8, d * .7, 2.6), pillars)
        roof((x, y, base + wall_h + 4.0), w * .8, d * .7, d * .42, rf, rz=rz, hip=w * .18, eave=1.6, lift=.5)
    else:
        roof((x, y, base + wall_h), w, d, d * .45, rf, rz=rz, hip=w * .2, eave=1.4, lift=.5)


def compound_wall(x0, y0, x1, y1, h=2.6, t=.8, col=PLASTER, cap=TILE, gate=None):
    """담 — gate=('s'|'n'|'e'|'w', 폭) 이면 그 쪽 가운데를 비운다"""
    def seg(ax, ay, bx, by):
        L = math.hypot(bx - ax, by - ay)
        if L < .5: return
        cx, cy = (ax + bx) / 2, (ay + by) / 2
        horiz = abs(by - ay) < 1e-6
        box((cx, cy, 0), (L, t, h) if horiz else (t, L, h), col)
        box((cx, cy, h), (L + .3, t + .9, .45) if horiz else (t + .9, L + .3, .45), cap)
    g = gate or (None, 0)
    mx, my = (x0 + x1) / 2, (y0 + y1) / 2
    for side, (ax, ay, bx, by) in {"s": (x0, y0, x1, y0), "n": (x0, y1, x1, y1), "w": (x0, y0, x0, y1), "e": (x1, y0, x1, y1)}.items():
        if g[0] == side:
            if side in "sn":
                seg(ax, ay, mx - g[1] / 2, by); seg(mx + g[1] / 2, ay, bx, by)
            else:
                seg(ax, ay, bx, my - g[1] / 2); seg(ax, my + g[1] / 2, bx, by)
        else:
            seg(ax, ay, bx, by)


def gatehouse(x, y, w, d, rz=0, wall_h=3.0):
    """담에 붙은 대문채"""
    box((x, y, 0), (w, d, wall_h), WOOD, rz=rz)
    roof((x, y, wall_h), w, d, d * .5, TILE, rz=rz, hip=0, eave=.9, lift=.3)


# ── 땅 ───────────────────────────────────────────────────
def ground():
    box((0, 0, -.5), (2400, 2400, .5), GRASS, scale=.05, spread=(.8, 1.15))


def road(x0, y0, x1, y1, col=ROAD, z=0.02):
    box(((x0 + x1) / 2, (y0 + y1) / 2, z - .02), (abs(x1 - x0), abs(y1 - y0), .06), col, scale=.4)


def field_grid(x0, y0, x1, y1, pw=26, ph=18, ridge=GRASS_D, skip=None):
    """논밭 — 조각마다 익은 정도가 다른 띠, 사이에 두렁"""
    y = y0
    while y < y1 - 2:
        x = x0
        while x < x1 - 2:
            w = min(pw * rng.uniform(.8, 1.25), x1 - x); h = min(ph * rng.uniform(.8, 1.2), y1 - y)
            if not (skip and skip(x + w / 2, y + h / 2)):
                col = rng.choice((FIELD_G, FIELD_G, FIELD_Y, FIELD_B, FIELD_G))
                box((x + w / 2, y + h / 2, 0), (w - 1.6, h - 1.6, .16), col, scale=.9, spread=(.78, 1.2))
            x += w
        y += h


def water(x0, y0, x1, y1, z=.03):
    box(((x0 + x1) / 2, (y0 + y1) / 2, z), (abs(x1 - x0), abs(y1 - y0), .1), WATER, rough=.25, scale=.2)


# ── 성 ───────────────────────────────────────────────────
X0, X1, Y0, Y1 = -120, 120, -90, 90
WALL_T, WALL_H = 9, 10


def city_wall():
    gates = {"s": (0, Y0), "n": (0, Y1), "e": (X1, -10), "w": (X0, -10)}
    gw = 16

    def run(ax, ay, bx, by, outward):
        L = math.hypot(bx - ax, by - ay)
        cx, cy = (ax + bx) / 2, (ay + by) / 2
        horiz = abs(by - ay) < 1e-6
        box((cx, cy, 0), (L, WALL_T, WALL_H) if horiz else (WALL_T, L, WALL_H), RAMMED, scale=.6)
        box((cx, cy, WALL_H), (L, WALL_T - 2.4, .2) if horiz else (WALL_T - 2.4, L, .2), STONE_D)
        # 바깥 쪽 여장(성가퀴)
        n = int(L / 3.2)
        for i in range(n):
            t = (i + .5) / n
            px, py = ax + (bx - ax) * t, ay + (by - ay) * t
            if horiz: box((px, py + outward * (WALL_T / 2 - .5), WALL_H), (1.8, 1.0, 1.6), STONE_D)
            else: box((px + outward * (WALL_T / 2 - .5), py, WALL_H), (1.0, 1.8, 1.6), STONE_D)
        # 안쪽 낮은 난간
        if horiz: box((cx, cy - outward * (WALL_T / 2 - .4), WALL_H), (L, .6, .8), STONE_D)
        else: box((cx - outward * (WALL_T / 2 - .4), cy, WALL_H), (.6, L, .8), STONE_D)

    # 남 · 북 · 동 · 서 — 문 자리를 비운다
    run(X0, Y0, -gw / 2, Y0, -1); run(gw / 2, Y0, X1, Y0, -1)
    run(X0, Y1, -gw / 2, Y1, 1); run(gw / 2, Y1, X1, Y1, 1)
    run(X1, Y0, X1, -10 - gw / 2, 1); run(X1, -10 + gw / 2, X1, Y1, 1)
    run(X0, Y0, X0, -10 - gw / 2, -1); run(X0, -10 + gw / 2, X0, Y1, -1)
    # 문루 — 문 위의 두 층 누각
    for side, (gx, gy) in gates.items():
        horiz = side in "sn"
        big = side == "s"
        w, d = (30, 14) if big else (22, 11)
        rz = 0 if horiz else 90
        box((gx, gy, 0), (w, WALL_T + 3, WALL_H) if horiz else (WALL_T + 3, w, WALL_H), RAMMED, scale=.6)
        # 문 구멍(어둡게)
        box((gx, gy, 0), (8, WALL_T + 3.4, 7) if horiz else (WALL_T + 3.4, 8, 7), (34, 28, 24))
        bx_, by_ = (w - 4, d - 4)
        box((gx, gy, WALL_H), (bx_, by_, 4.2) if horiz else (by_, bx_, 4.2), LACQ)
        roof((gx, gy, WALL_H + 4.2), bx_, by_, 1.6, TILE_D, rz=rz, eave=1.6, lift=.5)
        box((gx, gy, WALL_H + 5.6), (bx_ * .78, by_ * .7, 3.2) if horiz else (by_ * .7, bx_ * .78, 3.2), LACQ)
        roof((gx, gy, WALL_H + 8.8), bx_ * .78, by_ * .7, 3.6, TILE_D, rz=rz, hip=bx_ * .16, eave=1.8, lift=.6)
    # 모서리 각루
    for cx_, cy_ in ((X0, Y0), (X1, Y0), (X0, Y1), (X1, Y1)):
        box((cx_, cy_, 0), (16, 16, WALL_H + .4), RAMMED, scale=.6)
        box((cx_, cy_, WALL_H + .4), (9, 9, 3.6), WOOD)
        roof((cx_, cy_, WALL_H + 4.0), 9, 9, 3.4, TILE_D, hip=3.6, eave=1.4, lift=.5)
    # 해자 · 다리
    m0, mw = 16, 12
    water(X0 - m0 - mw, Y0 - m0 - mw, X1 + m0 + mw, Y0 - m0)
    water(X0 - m0 - mw, Y1 + m0, X1 + m0 + mw, Y1 + m0 + mw)
    water(X0 - m0 - mw, Y0 - m0, X0 - m0, Y1 + m0)
    water(X1 + m0, Y0 - m0, X1 + m0 + mw, Y1 + m0)
    for gx, gy, horiz in ((0, Y0 - m0 - mw / 2, True), (0, Y1 + m0 + mw / 2, True),
                          (X1 + m0 + mw / 2, -10, False), (X0 - m0 - mw / 2, -10, False)):
        box((gx, gy, 0), (10, mw + 6, .9) if horiz else (mw + 6, 10, .9), STONE)


# ── 동네 (민가 마당) ─────────────────────────────────────
def ward(x0, y0, x1, y1, density=1.0, rf=TILE):
    """한 구역 — 골목으로 나눈 집 마당들 + 나무"""
    cw, ch = 17, 15
    nx, ny = max(1, int((x1 - x0) / cw)), max(1, int((y1 - y0) / ch))
    sx, sy = (x1 - x0) / nx, (y1 - y0) / ny
    for i in range(nx):
        for j in range(ny):
            if rng.random() > density: continue
            ax, ay = x0 + i * sx + 1.2, y0 + j * sy + 1.2
            bx, by = ax + sx - 2.4, ay + sy - 2.4
            box(((ax + bx) / 2, (ay + by) / 2, 0), (bx - ax, by - ay, .08), YARD, scale=.5)
            compound_wall(ax, ay, bx, by, h=2.2, t=.6, gate=("s", 2.4))
            mw_, md = (bx - ax) * .72, min(5.2, (by - ay) * .36)
            house((ax + bx) / 2, by - md / 2 - .8, mw_, md, wall_h=3.0, rf=rf)
            if rng.random() < .75:
                side = rng.choice((-1, 1)); ww, wd = 4.2, (by - ay) * .42
                house((ax + bx) / 2 + side * ((bx - ax) / 2 - ww / 2 - .7), (ay + by) / 2 - 1, ww, wd, wall_h=2.8, rf=rf, rz=0)
            if rng.random() < .45:
                tree(rng.uniform(ax + 2, bx - 2), rng.uniform(ay + 2, ay + 5), s=rng.uniform(.7, 1.0), kind="broad")


# ── 시설 ─────────────────────────────────────────────────
def yamen():
    """관아(태수부) — 담 두른 마당, 대문 · 앞뜰 · 정청(겹처마) · 곁채 · 뒤뜰"""
    x0, y0, x1, y1 = -36, 34, 36, 84
    box((0, 59, 0), (72, 50, .1), PLAZA, scale=.4)
    compound_wall(x0, y0, x1, y1, h=4.2, t=1.2, col=PLASTER, cap=TILE_D, gate=("s", 10))
    gatehouse(0, y0 + 2, 16, 7)
    box((0, 47, 0), (6, 16, .14), STONE)                      # 앞뜰 돌길
    hall(0, 62, 34, 16, base=2.4, wall_h=5.6, tiers=2)
    house(-26, 54, 8, 22, wall_h=3.8, rf=TILE_D, roof_h=3.2)  # 곁채
    house(26, 54, 8, 22, wall_h=3.8, rf=TILE_D, roof_h=3.2)
    house(0, 78, 40, 7, wall_h=3.6, rf=TILE_D)                # 뒤채
    for tx in (-30, -22, 22, 30): tree(tx, 76, 1.0, "pine")
    for tx in (-12, 12): tree(tx, 42, .9, "broad")
    place("gwanah", x0, y0, x1, y1, 20, (0, 62, 22))


def barracks():
    """병영 — 넓은 연병장 · 긴 막사 줄 · 깃대 · 과녁 · 마구간"""
    x0, y0, x1, y1 = -114, 34, -42, 84
    box(((x0 + x1) / 2, (y0 + y1) / 2, 0), (x1 - x0, y1 - y0, .1), YARD, scale=.25)
    compound_wall(x0, y0, x1, y1, h=3.4, t=1.0, col=EARTHWALL, cap=TILE, gate=("e", 9))
    for k in range(3):                                         # 막사 셋(북쪽)
        house(-104 + k * 22, 76, 18, 7, wall_h=3.4, rf=TILE)
    house(-108, 54, 6, 26, wall_h=3.4, rf=TILE)                # 서쪽 긴 막사
    box((-74, 52, 0), (40, 26, .12), (150, 126, 92), scale=.3)  # 연병장 흙
    for k in range(5):                                         # 깃대
        cyl((-92 + k * 9, 66.5, 0), .25, 12, WOOD, n=6)
        box((-92 + k * 9 + 1.6, 66.5, 9.2), (3.2, .15, 2.4), RED if k % 2 else BLUE)
    for k in range(3):                                         # 과녁
        cyl((-56, 42 + k * 6, 0), 1.2, .5, CANVAS, n=14)
    for k in range(4):                                         # 무기 시렁
        box((-90 + k * 10, 40, 0), (6, 1, 2.2), WOOD)
    for r in range(3):                                         # 연병장에 선 대열 덩어리
        for c in range(6):
            box((-86 + c * 5, 48 + r * 4, 0), (2.6, 2.0, 1.7), (92, 70, 56))
    place("byeongyeong", x0, y0, x1, y1, 14, (-78, 60, 14))


def granary():
    """창고 — 높은 기단 위 큰 창고 줄 + 둥근 곳간"""
    x0, y0, x1, y1 = 42, 34, 114, 84
    box(((x0 + x1) / 2, (y0 + y1) / 2, 0), (x1 - x0, y1 - y0, .1), YARD, scale=.3)
    compound_wall(x0, y0, x1, y1, h=3.8, t=1.0, col=EARTHWALL, cap=TILE, gate=("w", 9))
    for k in range(3):
        bx_ = 58 + k * 22
        box((bx_, 72, 0), (18, 12, 1.6), STONE)
        house(bx_, 72, 16, 10, wall_h=4.6, wall=(170, 150, 118), rf=TILE, hip=2.0)
    for k in range(5):
        cx_ = 54 + k * 12
        cyl((cx_, 48, 0), 3.6, 4.4, (176, 158, 120), n=18)
        cyl((cx_, 48, 4.4), 4.6, 3.6, THATCH, n=18, r2=.4)
    box((96, 44, 0), (10, 6, 1.0), (140, 120, 90))             # 가마니 더미
    place("changgo", x0, y0, x1, y1, 12, (78, 60, 14))


def market():
    """저자 — 네모난 장터, 가게 줄 · 천막 · 가운데 시루(市樓)"""
    x0, y0, x1, y1 = 8, -52, 60, -16
    box(((x0 + x1) / 2, (y0 + y1) / 2, 0), (x1 - x0, y1 - y0, .1), PLAZA, scale=.4)
    for k in range(4):                                         # 가장자리 가게채
        house(14 + k * 12.5, -20.5, 10, 6, wall_h=3.0, rf=TILE)
        house(14 + k * 12.5, -47.5, 10, 6, wall_h=3.0, rf=TILE)
    cols = (RED, BLUE, CANVAS, (180, 140, 70), CANVAS, (120, 90, 60))
    for i in range(6):                                          # 천막 노점
        for j in range(3):
            px, py = 14 + i * 7.6, -40 + j * 6.4
            if abs(px - 34) < 6 and abs(py - (-33.5)) < 5: continue
            box((px, py, 0), (3.6, 2.6, 1.0), WOOD)
            roof((px, py, 2.2), 4.0, 3.0, .8, cols[(i + j) % len(cols)], eave=.3)
    box((34, -33.5, 0), (8, 8, 5.0), RAMMED)                    # 시루
    box((34, -33.5, 5.0), (6, 6, 3.0), LACQ)
    roof((34, -33.5, 8.0), 6, 6, 2.8, TILE_D, hip=2.2, eave=1.2, lift=.4)
    place("sijang", x0, y0, x1, y1, 10, (34, -34, 12))


def workshop():
    """공방 — 가마 · 굴뚝 · 대장간 · 쌓인 땔감"""
    x0, y0, x1, y1 = -114, -52, -62, -16
    box(((x0 + x1) / 2, (y0 + y1) / 2, 0), (x1 - x0, y1 - y0, .1), YARD, scale=.3)
    compound_wall(x0, y0, x1, y1, h=2.6, t=.8, col=EARTHWALL, cap=TILE, gate=("e", 6))
    house(-100, -22, 20, 7, wall_h=3.4, rf=TILE)
    house(-76, -22, 16, 7, wall_h=3.4, rf=TILE)
    house(-106, -40, 7, 16, wall_h=3.0, rf=THATCH)
    for k in range(3):                                          # 가마(반구) · 굴뚝
        blob((-92 + k * 11, -42, 0), 4.0, (150, 110, 80), sz=.8)
        cyl((-92 + k * 11 + 2.8, -39, 0), .9, 9.0, (120, 96, 76), n=8)
    for k in range(4):
        box((-80 + k * 3.2, -32, 0), (2.4, 5, 1.4), WOOD)       # 땔감 · 재목
    place("gongbang", x0, y0, x1, y1, 10, (-88, -33, 12))


def tavern():
    """주루 — 남문 안쪽 큰길가 두 층 술집 + 객잔 마당"""
    x0, y0, x1, y1 = -60, -82, -10, -54
    box(((x0 + x1) / 2, (y0 + y1) / 2, 0), (x1 - x0, y1 - y0, .1), YARD, scale=.4)
    compound_wall(x0, y0, x1, y1, h=2.4, t=.7, gate=("e", 5))
    box((-24, -66, 0), (20, 14, 4.2), WOOD)                     # 아래층
    roof((-24, -66, 4.2), 20, 14, 1.4, TILE, eave=1.6, lift=.4)  # 차양
    box((-24, -66, 5.4), (16, 11, 3.6), LACQ)                   # 위층
    roof((-24, -66, 9.0), 16, 11, 4.4, TILE_D, hip=3.0, eave=1.6, lift=.6)
    cyl((-11.5, -58, 0), .3, 15, WOOD, n=6)                     # 주기(酒旗) 장대
    box((-11.5, -59.4, 10.5), (.2, 2.6, 4.2), RED)
    house(-48, -74, 18, 7, wall_h=3.0, rf=TILE)                 # 객방
    house(-50, -60, 12, 6, wall_h=3.0, rf=TILE)
    tree(-38, -62, .9, "broad")
    place("julu", x0, y0, x1, y1, 16, (-24, -66, 16))


def post_station():
    """역참 — 동문 안쪽, 마구간 · 수레 마당"""
    x0, y0, x1, y1 = 64, -2, 114, 30
    box(((x0 + x1) / 2, (y0 + y1) / 2, 0), (x1 - x0, y1 - y0, .1), YARD, scale=.3)
    compound_wall(x0, y0, x1, y1, h=2.6, t=.8, gate=("e", 7))
    house(84, 24, 30, 7, wall_h=3.4, rf=TILE)
    house(70, 12, 7, 18, wall_h=3.0, rf=THATCH)                  # 마구간
    for k in range(4):
        box((76 + k * 4.6, 6, 0), (3.4, 1.4, 1.8), (110, 80, 56))   # 말 덩어리
    for k in range(2):
        box((98 + k * 7, 8, 0), (4.6, 2.6, 1.4), WOOD)              # 수레
    place("yeokcham", x0, y0, x1, y1, 10, (88, 14, 12))


def drum_tower():
    """가운데 네거리의 고루(鼓樓) — 망루"""
    box((0, -10, 0), (18, 18, 9), RAMMED, scale=.6)
    box((0, -10, 0), (6, 18.6, 5.5), (40, 32, 26))               # 아래로 뚫린 길
    box((0, -10, 9), (13, 13, 4.6), LACQ)
    roof((0, -10, 13.6), 13, 13, 1.8, TILE_D, eave=1.8, lift=.5)
    box((0, -10, 15.2), (10, 10, 3.4), LACQ)
    roof((0, -10, 18.6), 10, 10, 4.6, TILE_D, hip=4.0, eave=2.0, lift=.6)
    place("mangru", -10, -20, 10, 0, 24, (0, -10, 26))


def countryside():
    """성 밖 — 남쪽 논밭(앞) · 서쪽 강과 제방 · 북쪽 숲과 언덕"""
    # 남쪽 큰길 · 논밭
    road(-6, -420, 6, Y0 - 16)
    field_grid(-330, -420, 330, -122, skip=lambda x, y: abs(x) < 12)
    for k in range(9):                                          # 들판의 농가
        fx = rng.choice((-1, 1)) * rng.uniform(40, 300); fy = rng.uniform(-400, -140)
        house(fx, fy, 9, 5, wall_h=2.6, wall=EARTHWALL, rf=THATCH)
        tree(fx + 7, fy + 3, .9, "broad")
    for k in range(40):                                         # 두렁 나무
        tree(rng.uniform(-320, 320), rng.uniform(-410, -130), rng.uniform(.6, 1.0), "broad")
    # 동쪽 밭 · 과원
    field_grid(160, -110, 420, 160, pw=30, ph=22)
    for k in range(30):
        tree(rng.uniform(150, 260), rng.uniform(100, 180), .8, "broad")
    # 서쪽 강 · 제방
    water(-206, -440, -176, 520)
    box((-166, 40, 0), (10, 960, 3.2), (150, 134, 98), scale=.3)    # 제방(둑)
    box((-166, 40, 3.2), (5, 960, .2), ROAD)
    for k in range(18):                                          # 둑 위 버들
        tree(-160, -420 + k * 52, .9, "broad")
    box((-166, -10, 0), (14, 8, 4.4), STONE)                     # 수문
    box((-166, -10, 4.4), (10, 6, 2.6), WOOD)
    roof((-166, -10, 7.0), 10, 6, 2.2, TILE, eave=.8)
    water(-160, -12, X0 - 28, -8)                         # 수문에서 해자로 드는 물길
    for k in range(14):                                          # 강가 갈대 · 버들
        tree(rng.uniform(-180, -174), rng.uniform(-300, 300), .7, "broad")
    for k in range(3):                                           # 강 위 배
        box((-191, -160 + k * 130, .1), (5, 16, 1.2), WOOD)
    place("jebang", -174, -120, -158, 80, 6, (-166, -10, 10))
    place("nongji", -150, -330, 150, -125, 2, (-70, -142, 2))
    # 북쪽 숲 · 언덕(화면 위 끝)
    road(-4, Y1 + 16, 4, 330)                                    # 북문 길
    for k in range(260):                                         # 숲 덩어리 — 나무 머리가 겹친 큰 덩이
        tx, ty = rng.uniform(-460, 460), rng.uniform(Y1 + 60, 300)
        if abs(tx) < 14: continue
        blob((tx, ty, 6), rng.uniform(9, 15), rng.choice((TREE, PINE, TREE_L)), sz=.55, n=8)
    for k in range(160):
        tx, ty = rng.uniform(-460, 460), rng.uniform(Y1 + 34, 300)
        if abs(tx) < 10: continue
        tree(tx, ty, rng.uniform(.9, 1.4), rng.choice(("pine", "broad", "broad")))
    for k in range(6):                                           # 숲 속 마을
        vx, vy = rng.uniform(-300, 300), rng.uniform(150, 260)
        house(vx, vy, 9, 5, wall_h=2.6, wall=EARTHWALL, rf=THATCH)
    for k in range(16):
        hx = -560 + k * 72 + rng.uniform(-20, 20)
        blob((hx, rng.uniform(250, 330), 0), rng.uniform(60, 95), HILL, sz=rng.uniform(.4, .6), n=16)
    for k in range(12):
        hx = -600 + k * 105 + rng.uniform(-30, 30)
        blob((hx, rng.uniform(380, 460), 0), rng.uniform(110, 160), HILL_F, sz=rng.uniform(.5, .7), n=16)


def streets():
    road(-6, Y0, 6, 34)                     # 남문 → 관아 큰길
    road(X0, -16, X1, -4)                   # 동서 큰길
    road(X0 + 6, Y0 + 5, X1 - 6, Y0 + 9)    # 성벽 안 둘레길
    road(X0 + 5, Y0 + 5, X0 + 9, Y1 - 5)
    road(X1 - 9, Y0 + 5, X1 - 5, Y1 - 5)
    road(X0 + 6, Y1 - 9, X1 - 6, Y1 - 5)
    road(-62, Y0 + 9, -58, Y1 - 9, z=.01); road(58, Y0 + 9, 62, Y1 - 9, z=.01)
    road(X0 + 9, 30, X1 - 9, 34, z=.01); road(X0 + 9, -54, X1 - 9, -50, z=.01)


def inner_trees():
    """성 안의 푸름 — 큰길 가로수 · 성벽 안쪽 · 빈 터"""
    for k in range(16):
        y = Y0 + 14 + k * 8
        if -22 < y < 2: continue
        tree(-9, y, .7, "broad"); tree(9, y, .7, "broad")
    for k in range(26):
        x = X0 + 12 + k * 9
        if abs(x) < 12: continue
        tree(x, -19, .65, "broad")
    for k in range(30):
        tree(rng.uniform(X0 + 12, X1 - 12), rng.choice((Y0 + 12, Y1 - 12)), .7, "broad")


def plain_city():
    ground(); streets(); city_wall(); inner_trees()
    yamen(); barracks(); granary(); market(); workshop(); tavern(); post_station(); drum_tower()
    # 민가 — 나머지 구역
    ward(-58, -4 + 1, -8, 30 - 1)            # 가운데 북서
    ward(8, -4 + 1, 58, 30 - 1)              # 가운데 북동
    ward(-58, -50 + 1, -8, -16 - 1)          # 가운데 남서
    ward(64, -50 + 1, 114, -16 - 1)          # 동쪽 남
    ward(8, -84, 58, -54)                    # 남동
    ward(62, -84, 114, -54)                  # 남동 끝
    ward(-114, -84, -62, -54)                # 남서 끝
    ward(-114, -4 + 1, -62, 30 - 1)          # 서쪽 가운데
    place("minga", 8, -84, 58, -54, 8, (33, -70, 8))
    place("seongmun", -16, Y0 - 8, 16, Y0 + 8, 24, (0, Y0, 26))
    place("seongbyeok", X1 - 10, Y0 - 10, X1 + 10, Y0 + 10, 16, (X1, Y0, 18))
    countryside()

# ── 강변성 · 산성 공용 ───────────────────────────────────
def wall_seg(ax, ay, bx, by, outward, h=11, t=9, col=STONE, cap=STONE_D):
    """곧은 성벽 한 토막 — 바깥(outward ±1) 쪽 성가퀴"""
    L = math.hypot(bx - ax, by - ay)
    if L < 1: return
    cx, cy = (ax + bx) / 2, (ay + by) / 2
    horiz = abs(by - ay) < 1e-6
    box((cx, cy, 0), (L, t, h) if horiz else (t, L, h), col, scale=.6)
    box((cx, cy, h), (L, t - 2.4, .2) if horiz else (t - 2.4, L, .2), cap)
    n = int(L / 3.2)
    for i in range(n):
        tt = (i + .5) / n
        px, py = ax + (bx - ax) * tt, ay + (by - ay) * tt
        if horiz: box((px, py + outward * (t / 2 - .5), h), (1.8, 1.0, 1.6), cap)
        else: box((px + outward * (t / 2 - .5), py, h), (1.0, 1.8, 1.6), cap)


def gate_tower(gx, gy, h=11, t=9, w=30, d=14, hole=(8, 7), col=STONE):
    """성문 — 문 덩어리 · 어두운 문 구멍 · 두 층 붉은 문루"""
    box((gx, gy, 0), (w, t + 3, h), col, scale=.6)
    box((gx, gy, 0), (hole[0], t + 3.4, hole[1]), (34, 28, 24))
    bx_, by_ = w - 4, d - 4
    box((gx, gy, h), (bx_, by_, 4.2), LACQ)
    roof((gx, gy, h + 4.2), bx_, by_, 1.6, TILE_D, eave=1.6, lift=.5)
    box((gx, gy, h + 5.6), (bx_ * .78, by_ * .7, 3.2), LACQ)
    roof((gx, gy, h + 8.8), bx_ * .78, by_ * .7, 3.6, TILE_D, hip=bx_ * .16, eave=1.8, lift=.6)


def corner_tower(x, y, h=11):
    box((x, y, 0), (15, 15, h + .4), STONE, scale=.6)
    box((x, y, h + .4), (8.5, 8.5, 3.4), WOOD)
    roof((x, y, h + 3.8), 8.5, 8.5, 3.2, TILE_D, hip=3.4, eave=1.4, lift=.5)


def stalls(x0, y0, x1, y1, step=(7.6, 6.4)):
    cols = (RED, BLUE, CANVAS, (180, 140, 70), CANVAS, (120, 90, 60), (90, 120, 80))
    i = 0; x = x0
    while x < x1:
        y = y0; j = 0
        while y < y1:
            box((x, y, 0), (3.4, 2.4, 1.0), WOOD)
            roof((x, y, 2.2), 3.8, 2.8, .8, cols[(i + j) % len(cols)], eave=.3)
            y += step[1]; j += 1
        x += step[0]; i += 1


def people(x0, y0, x1, y1, n, col=(96, 74, 58)):
    for _ in range(n):
        box((rng.uniform(x0, x1), rng.uniform(y0, y1), 0), (.9, .9, 1.8), col)


def warship(x, y, L=30, rz=0):
    """누선 — 긴 배 위 두세 층 붉은 누각"""
    box((x, y, -.6), (8.5, L, 3.2), WOOD, rz=rz)
    box((x, y, 2.6), (7.0, L * .62, 3.0), LACQ, rz=rz)
    roof((x, y, 5.6), 7.0, L * .62, 1.2, TILE_D, rz=rz + 90, eave=.8)
    box((x, y + L * .05, 6.8), (5.4, L * .36, 2.6), LACQ, rz=rz)
    roof((x, y + L * .05, 9.4), 5.4, L * .36, 1.6, TILE_D, rz=rz + 90, hip=1.2, eave=.8, lift=.3)
    cyl((x, y - L * .3, 2.6), .3, 14, WOOD, n=6)
    box((x, y - L * .3, 8), (.2, 7, 7), (150, 120, 84))       # 돛


def junk(x, y, L=16, rz=0):
    box((x, y, -.4), (5, L, 2.0), WOOD, rz=rz)
    box((x, y - L * .2, 1.6), (3.6, L * .3, 1.8), (120, 90, 60), rz=rz)
    cyl((x, y + L * .1, 1.6), .25, 11, WOOD, n=6)
    box((x, y + L * .1, 6), (6.5, .2, 7), (140, 104, 70), rz=rz)


def skiff(x, y, rz=0):
    box((x, y, -.3), (2.4, 7.5, 1.0), WOOD, rz=rz)


def ward_at(x0, y0, x1, y1, density=1.0, rf=TILE):
    ward(x0, y0, x1, y1, density=density, rf=rf)


# ── 강변성 ───────────────────────────────────────────────
#   강 y∈[-200,-82] · 강 성벽(돌 둑) y=-76 · 물문 x=0 → 안 물길 y∈[-64,-56] · 북벽 y=90
RQ = -76            # 강 성벽 한가운데 y


def river_city():
    ground()
    water(-700, -176, 700, -82)                                  # 큰 강
    box((0, -200, -.4), (1400, 48, .5), (128, 132, 92), scale=.1)  # 이쪽 둑(아래 끝)
    # 강 성벽 = 돌로 싼 둑 + 성가퀴, 물로 내려가는 돌계단
    wall_seg(-124, RQ, -15, RQ, -1, h=11, t=10); wall_seg(15, RQ, 124, RQ, -1, h=11, t=10)
    box((0, RQ - 8.5, 0), (250, 7, 2.2), STONE_D, scale=.4)      # 물가 돌 부두
    for xs in (-96, -54, 44, 92):
        for k in range(5):
            box((xs, RQ - 12 - k * 1.2, 0), (7, 1.4, 2.0 - k * .4), STONE)
    gate_tower(0, RQ, h=11, t=10, w=32, d=15, hole=(11, 6.5))     # 물문
    water(-5.5, -86, 5.5, -60, z=.05)                             # 물문 물길
    # 옆 · 북 성벽, 모서리 각루
    wall_seg(-124, RQ, -124, 90, -1, h=11); wall_seg(124, RQ, 124, 90, 1, h=11)
    wall_seg(-124, 90, -8, 90, 1, h=11); wall_seg(8, 90, 124, 90, 1, h=11)
    gate_tower(0, 90, h=11, w=24, d=11)
    for cx_, cy_ in ((-124, RQ), (124, RQ), (-124, 90), (124, 90)): corner_tower(cx_, cy_)
    # 안 물길(성벽 따라) · 돌다리
    water(-116, -64, 116, -56, z=.05)
    for bx_ in (-70, 0, 66):
        box((bx_, -60, 0), (9, 11, 1.1), STONE)
    # 길
    road(-6, -55, 6, 34); road(-118, -16, 118, -4); road(-118, -54, 118, -50, z=.01)
    inner_trees()
    yamen(); barracks(); granary(); drum_tower()
    # 조선장 — 물길에 내린 비탈 선대 · 짓다 만 배 · 재목 · 대장간
    box((-74, -33, 0), (76, 34, .1), YARD, scale=.3)
    box((-80, -44, 0), (12, 22, 1.2), WOOD)                       # 선대
    for k in range(7):                                             # 갈빗대
        box((-80, -52 + k * 3, 1.2), (9, .5, 3.4 - abs(k - 3) * .5), WOOD)
    box((-80, -44, 1.2), (1, 22, .8), WOOD)                        # 용골
    house(-102, -22, 18, 7, wall_h=3.4, rf=TILE); house(-58, -22, 14, 7, wall_h=3.4, rf=TILE)
    for k in range(5): box((-60 + k * 3, -40, 0), (2.4, 9, 1.6), WOOD)   # 통나무
    cyl((-108, -42, 0), .9, 9, (120, 96, 76), n=8)                 # 대장간 굴뚝
    house(-108, -38, 8, 8, wall_h=3, rf=THATCH)
    people(-112, -50, -40, -18, 14)
    place("gongbang", -112, -52, -38, -16, 10, (-76, -34, 12))
    # 물가 주루 — 물문 곁 두 층 · 주기
    box((-24, -42, 0), (18, 12, 4.2), WOOD)
    roof((-24, -42, 4.2), 18, 12, 1.4, TILE, eave=1.6, lift=.4)
    box((-24, -42, 5.4), (14, 10, 3.6), LACQ)
    roof((-24, -42, 9.0), 14, 10, 4.2, TILE_D, hip=3.0, eave=1.6, lift=.6)
    cyl((-12, -50, 0), .3, 15, WOOD, n=6); box((-12, -51.4, 10.5), (.2, 2.6, 4.2), RED)
    place("julu", -34, -52, -10, -30, 14, (-24, -42, 14))
    # 물길가 저자 — 가게채 줄 · 천막 · 사람
    for k in range(7):
        house(16 + k * 14, -20.5, 11, 6, wall_h=3.0, rf=TILE)
    for k in range(5):
        house(22 + k * 18, -50.5, 12, 5, wall_h=2.8, rf=TILE)
    stalls(16, -44, 110, -27)
    people(12, -48, 112, -24, 40)
    place("sijang", 10, -54, 114, -16, 10, (60, -34, 12))
    # 민가
    ward(-118, -2, -62, 30); ward(-58, -2, -10, 30); ward(10, -2, 58, 30); ward(62, -2, 118, 30)
    # 부두 · 전선 (아래 오른쪽)
    for k, px in enumerate((40, 78, 116, 154, 192)):
        box((px, -110, 0), (5, 48, 1.2), WOOD)                   # 잔교
        for j in range(5): cyl((px + 2.6, -90 - j * 10, -1), .35, 2.6, WOOD, n=6)
    for px, py, L in ((58, -116, 32), (97, -112, 30), (135, -118, 34), (173, -110, 28)):
        warship(px, py, L)
    for k in range(6): skiff(40 + k * 30 + rng.uniform(-4, 4), -142 + rng.uniform(-4, 4), rz=rng.uniform(-20, 20))
    place("haeja", -124, -92, 124, -70, 12, (0, -84, 12))
    place("seongmun", -16, RQ - 8, 16, RQ + 8, 26, (0, RQ, 26))
    place("seongbyeok", 104, RQ - 6, 130, 90, 14, (124, -10, 16))
    # 강 위 돛배 · 고깃배
    for px, py in ((-60, -128), (-200, -140), (230, -150), (-250, -112)):
        junk(px, py, rz=rng.uniform(70, 110))
    for k in range(8): skiff(rng.uniform(-300, 300), rng.uniform(-170, -125), rz=rng.uniform(60, 120))
    # 나루 — 아래 왼쪽 이쪽 둑: 잔교 · 기다리는 정자 · 말 · 나룻배
    box((-140, -192, 0), (120, 30, .3), (150, 136, 100), scale=.3)
    box((-140, -166, 0), (6, 26, 1.1), WOOD)
    box((-162, -192, 0), (12, 9, 3.2), WOOD)
    roof((-162, -192, 3.2), 12, 9, 2.6, TILE, hip=2.0, eave=1.2, lift=.4)
    for k in range(4): box((-124 + k * 4.2, -196, 0), (3.4, 1.4, 1.8), (110, 80, 56))
    box((-133, -158, -.3), (4.5, 12, 1.2), WOOD, rz=90)
    people(-150, -200, -110, -180, 8)
    place("yeokcham", -180, -208, -100, -152, 6, (-150, -186, 6))
    # 북쪽 성 밖 — 물 댄 논 · 대숲 · 낮은 언덕
    for y in range(100, 330, 20):
        for x in range(-420, 420, 26):
            if abs(x) < 10: continue
            box((x + 13, y + 10, 0), (24, 18, .14), rng.choice(((96, 132, 104), (112, 146, 96), (84, 120, 110))), rough=.3, scale=.6)
    road(-4, 98, 4, 330)
    for k in range(40): blob((rng.uniform(-420, 420), rng.uniform(110, 320), 4), rng.uniform(6, 11), rng.choice((TREE_L, TREE)), sz=.6, n=8)
    for k in range(14):
        blob((-560 + k * 85 + rng.uniform(-20, 20), rng.uniform(330, 380), 0), rng.uniform(70, 100), HILL, sz=.5, n=16)
    place("deulyeok", -124, 100, 124, 160, 2, (60, 120, 2))
    place("minga", 62, -2, 118, 30, 8, (90, 14, 8))


# ── 산성 ─────────────────────────────────────────────────
#   비탈을 오르는 계단 단: 단마다 (y 시작, y 끝, 땅 높이)
TERR = [(-92, -50, 12), (-50, -10, 26), (-10, 30, 40), (30, 96, 54)]
MX = 124            # 성벽 x


def terrace(y0, y1, z, x0=-MX, x1=MX, top=YARD):
    """돌로 쌓은 단 — 앞면은 돌, 윗면은 마당"""
    box(((x0 + x1) / 2, (y0 + y1) / 2, 0), (x1 - x0, y1 - y0, z - .1), STONE, scale=.5)
    box(((x0 + x1) / 2, (y0 + y1) / 2, z - .1), (x1 - x0, y1 - y0, .1), top, scale=.3)


def stair(x, y0, y1, z0, z1, w=8):
    n = 8
    for k in range(n):
        yy = y0 + (y1 - y0) * (k + .5) / n
        box((x, yy, 0), (w, (y1 - y0) / n + .2, z0 + (z1 - z0) * (k + 1) / n), STONE_D)


def mount_city():
    ground()
    for y0, y1, z in TERR: terrace(y0, y1, z)
    # 앞 성벽 — 계곡에서 첫 단까지 올린 돌벽 + 성가퀴, 가운데 성문
    wall_seg(-MX, -95, -15, -95, -1, h=16, t=8); wall_seg(15, -95, MX, -95, -1, h=16, t=8)
    gate_tower(0, -95, h=16, t=8, w=30, d=14, hole=(8, 7.5))
    # 옆 성벽 — 단마다 오르는 계단 벽
    zl = 0
    for y0, y1, z in TERR:
        with at(0):
            box((-MX, (y0 + y1) / 2, 0), (8, y1 - y0, z + 5), STONE, scale=.6)
            box((MX, (y0 + y1) / 2, 0), (8, y1 - y0, z + 5), STONE, scale=.6)
        for sx in (-MX, MX):
            with at(z + 5):
                n = int((y1 - y0) / 3.4)
                for i in range(n):
                    box((sx + (-3 if sx < 0 else 3), y0 + (i + .5) * (y1 - y0) / n, 0), (1, 1.8, 1.6), STONE_D)
    for (sx, sy, z) in ((-MX, -95, 16), (MX, -95, 16), (-MX, 96, 59), (MX, 96, 59), (-MX, 30, 45), (MX, 30, 45)):
        with at(0):
            box((sx, sy, 0), (13, 13, z), STONE, scale=.6)
        with at(z):
            box((sx, sy, 0), (8, 8, 3.4), WOOD); roof((sx, sy, 3.4), 8, 8, 3.2, TILE_D, hip=3.2, eave=1.3, lift=.5)
    # 가운데 돌계단 — 성문 안에서 관아까지
    stair(0, -88, -76, 0, 12); stair(0, -56, -44, 12, 26); stair(0, -16, -4, 26, 40); stair(0, 24, 36, 40, 54)
    # 성문 앞 갈지자 길 · 계곡
    for k, (ax, bx) in enumerate(((-6, 60), (-50, 60), (-50, 40), (-10, 40))):
        road(min(ax, bx), -108 - k * 14, max(ax, bx), -103 - k * 14)
    road(-6, -108, 6, -96)
    # 1단(z10): 주루 · 공방 · 저자
    with at(12):
        box((-22, -76, 0), (18, 12, 4.2), WOOD)
        roof((-22, -76, 4.2), 18, 12, 1.4, TILE, eave=1.6, lift=.4)
        box((-22, -76, 5.4), (14, 10, 3.6), LACQ)
        roof((-22, -76, 9.0), 14, 10, 4.2, TILE_D, hip=3.0, eave=1.6, lift=.6)
        cyl((-10, -86, 0), .3, 15, WOOD, n=6); box((-10, -87.4, 10.5), (.2, 2.6, 4.2), RED)
        place("julu", -34, -90, -10, -64, 14, (-22, -76, 14))
        house(-100, -60, 22, 7, wall_h=3.2, rf=TILE); house(-66, -60, 14, 7, wall_h=3.2, rf=TILE)
        for k in range(3):
            blob((-104 + k * 12, -80, 0), 3.6, (150, 110, 80), sz=.8)
            cyl((-104 + k * 12 + 2.6, -77, 0), .8, 8, (120, 96, 76), n=8)
        for k in range(4): box((-70 + k * 3, -80, 0), (2.2, 5, 1.6), STONE_D)
        place("gongbang", -120, -90, -44, -52, 10, (-84, -72, 12))
        for k in range(7): house(18 + k * 14, -56.5, 11, 6, wall_h=3.0, rf=TILE)
        stalls(18, -86, 114, -66)
        people(14, -88, 116, -62, 34)
        for k in range(5): box((30 + k * 18, -64, 0), (3.6, 1.4, 1.8), (110, 90, 70))   # 노새
        place("sijang", 12, -92, 120, -52, 10, (64, -72, 12))
    with at(26):
        drum_tower_at(0, -30)
        ward(-120, -48, -16, -12); ward(16, -48, 120, -12)
    with at(40):
        ward(-120, -8, -10, 28); ward(10, -8, 120, 28)
        place("minga", 10, -8, 120, 28, 8, (64, 10, 8))
    with at(54):
        barracks(); granary()
        box((0, 61, 0), (80, 56, 8), STONE, scale=.5)            # 관아 높은 대
        stair(0, 26, 34, 0, 8, w=10)
    with at(62):
        yamen()
    # 성 밖 오른쪽 — 계곡 물 · 폭포 · 보 · 돌다리
    zs = [0] + [z for *_, z in TERR]
    ys = [-200, -95] + [y1 for _, y1, _ in TERR]
    for i in range(len(TERR) + 1):
        y0, y1, z = ys[i], ys[i + 1] if i + 1 < len(ys) else 260, zs[i] - 3 if i else 0
        with at(0):
            box((MX + 13, (y0 + y1) / 2, 0), (10, y1 - y0, max(.2, z)), STONE_D)
        with at(max(.2, z)):
            water(MX + 9, y0, MX + 17, y1, z=.02)
            box((MX + 13, y0 + 1, 0), (10, 2.4, 1.0), STONE)        # 보
        if i:
            box((MX + 13, y0, 0), (8, 1.2, z), (150, 176, 186), rough=.2)   # 폭포
    for y in (-70, -30, 10):
        with at(TERR[[-70, -30, 10].index(y)][2] - 3):
            box((MX + 13, y, 0), (14, 5, 1.2), STONE)
    place("haeja", MX + 4, -120, MX + 22, 60, 30, (MX + 13, -40, 24))
    # 오른쪽 비탈 다랑이밭 — 아래 오른쪽
    for r in range(7):
        y0 = -200 + r * 15; z = r * 1.6
        for x0 in range(20, 420, 34):
            if x0 < 120 and r > 4: continue
            with at(0):
                box((x0 + 17 + rng.uniform(-3, 3), y0 + 7, 0), (32, 13.5, z + .3), rng.choice((FIELD_G, FIELD_G, (126, 150, 70))), scale=.8)
    for x0 in range(MX + 24, 460, 34):
        for r, (y0, y1, z) in enumerate(TERR):
            with at(0):
                box((x0 + 17, (y0 + y1) / 2, 0), (32, y1 - y0 - 1, z - 2), rng.choice((FIELD_G, (126, 150, 70), GRASS)), scale=.8)
    place("deulyeok", 40, -200, 300, -110, 6, (140, -160, 6))
    # 왼쪽 — 벼랑 · 잔도 · 역참
    with at(0):
        box((-300, 80, 0), (340, 380, 90), STONE_D, scale=.2)
        box((-300, -112, 22), (340, 4, .8), WOOD)                   # 잔도
        for k in range(24): box((-460 + k * 14, -112, 14), (.5, .5, 8), WOOD)
        box((-152, -150, 0), (60, 60, .2), YARD, scale=.3)
        house(-160, -140, 22, 8, wall_h=3.2, rf=TILE)
        house(-138, -160, 8, 14, wall_h=3.0, rf=THATCH)
        for k in range(5): box((-176 + k * 5, -160, 0), (3.4, 1.4, 1.8), (110, 80, 56))
        for k in range(6): box((-250 + k * 12, -118, 0), (3, 1.2, 1.6), (120, 100, 80))   # 노새 짐 행렬
        place("yeokcham", -190, -182, -120, -124, 6, (-155, -150, 6))
    for k in range(60):
        with at(90):
            tree(rng.uniform(-460, -140), rng.uniform(-100, 260), rng.uniform(.9, 1.4), rng.choice(("pine", "broad")))
    # 뒤 산 — 화면 위를 숲 비탈로 채운다
    for k in range(10):
        y = 110 + k * 40; z = 66 + k * 26
        with at(0):
            box((0, y, 0), (1100, 42, z), (84, 100, 70), scale=.2)
        for j in range(30):
            with at(z):
                blob((rng.uniform(-520, 520), rng.uniform(y - 20, y + 20), 3), rng.uniform(6, 12), rng.choice((TREE, PINE, TREE_L)), sz=.7, n=8)
    place("seongmun", -16, -103, 16, -87, 30, (0, -95, 30))
    place("seongbyeok", -MX - 6, -96, -MX + 6, 96, 50, (-MX, 0, 40))


def drum_tower_at(x, y):
    box((x, y, 0), (18, 18, 9), STONE, scale=.6)
    box((x, y, 0), (6, 18.6, 5.5), (40, 32, 26))
    box((x, y, 9), (13, 13, 4.6), LACQ)
    roof((x, y, 13.6), 13, 13, 1.8, TILE_D, eave=1.8, lift=.5)
    box((x, y, 15.2), (10, 10, 3.4), LACQ)
    roof((x, y, 18.6), 10, 10, 4.6, TILE_D, hip=4.0, eave=2.0, lift=.6)
    place("mangru", x - 10, y - 10, x + 10, y + 10, 24, (x, y, 26))


def camera():
    sc = bpy.context.scene
    sc.render.resolution_x, sc.render.resolution_y = (W // 2, H // 2) if PREVIEW else (W, H)
    for eng in ("BLENDER_EEVEE", "BLENDER_EEVEE_NEXT"):
        try: sc.render.engine = eng; break
        except TypeError: pass
    try: sc.eevee.taa_render_samples = 16 if PREVIEW else 48
    except AttributeError: pass
    cam_d = bpy.data.cameras.new("cam"); cam_d.lens = LENS; cam_d.sensor_width = 36; cam_d.sensor_fit = "HORIZONTAL"
    cam_d.clip_end = 5000
    cam = bpy.data.objects.new("cam", cam_d); sc.collection.objects.link(cam); sc.camera = cam
    cam.rotation_euler = (math.radians(90 - ELEV), 0, math.radians(AZIM))
    fwd = Euler(cam.rotation_euler).to_matrix() @ Vector((0, 0, -1))
    cam.location = Vector((TARGET[0], TARGET[1], TARGET[2] if len(TARGET) > 2 else 0)) - fwd * DIST
    # 해: 왼쪽 위(서남서)에서 — 늦은 아침의 따뜻한 빛, 그림자는 오른쪽 아래로
    sun_d = bpy.data.lights.new("sun", "SUN"); sun_d.energy = 3.6; sun_d.color = (1.0, .93, .8); sun_d.angle = math.radians(3)
    sun = bpy.data.objects.new("sun", sun_d); sc.collection.objects.link(sun)
    sun.rotation_euler = (math.radians(48), 0, math.radians(-125))
    w = bpy.data.worlds.new("w"); sc.world = w; w.use_nodes = True
    bg = next(n for n in w.node_tree.nodes if n.type == "BACKGROUND")
    bg.inputs[0].default_value = (.55, .62, .72, 1); bg.inputs[1].default_value = .7
    try: sc.view_settings.view_transform = "Standard"
    except TypeError: pass
    # 먼 곳 안개 — 언덕이 푸르게 물러난다
    try:
        sc.world.mist_settings.start = 500; sc.world.mist_settings.depth = 900
    except AttributeError: pass
    return cam


def uv(cam, p):
    v = world_to_camera_view(bpy.context.scene, cam, Vector(p))
    return (round(v.x, 4), round(1 - v.y, 4))


def hull(pts):
    pts = sorted(set(pts))
    if len(pts) < 3: return pts
    def cross(o, a, b): return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
    lo, up = [], []
    for p in pts:
        while len(lo) >= 2 and cross(lo[-2], lo[-1], p) <= 0: lo.pop()
        lo.append(p)
    for p in reversed(pts):
        while len(up) >= 2 and cross(up[-2], up[-1], p) <= 0: up.pop()
        up.append(p)
    return lo[:-1] + up[:-1]


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    MATS.clear()
    builders = {"PLAIN": plain_city, "RIVER": river_city, "MOUNT": mount_city}
    if KIND not in builders: sys.exit(f"아직 없는 성: {KIND}")
    builders[KIND]()
    cam = camera()
    bpy.context.view_layer.update()          # 카메라 행렬을 갱신해야 투영이 맞는다
    OUT.mkdir(parents=True, exist_ok=True)
    meta = {"kind": KIND, "w": W, "h": H, "elev": ELEV, "azim": AZIM, "lens": LENS, "dist": DIST, "places": {}}
    for k, p in PLACES.items():
        x0, y0, x1, y1, zb, zt = p["box"]
        corners = [uv(cam, (x, y, z)) for x in (x0, x1) for y in (y0, y1) for z in (zb, zt)]
        meta["places"][k] = {"anchor": uv(cam, p["anchor"]), "poly": hull(corners)}
    (OUT / f"{KIND}.json").write_text(json.dumps(meta, ensure_ascii=False, indent=1))
    sc = bpy.context.scene
    sc.render.filepath = str(OUT / (f"{KIND}_preview.png" if PREVIEW else f"{KIND}.png"))
    bpy.ops.render.render(write_still=True)
    print("밑그림", sc.render.filepath, "· 자리", len(PLACES))


main()
