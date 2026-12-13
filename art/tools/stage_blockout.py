"""무대 틀(TK_STAGE_FRAME) — 모든 이벤트 무대를 «한 카메라» 로 세우는 블렌더 밑그림.

왜: 무대마다 카메라가 달라 사람 키가 들쭉날쭉하고, 같은 게임의 장면으로 읽히지 않았다.
    이제 모든 무대는 같은 정사영 카메라(35° 내려다봄 · 45° 돌림 · 같은 배율)로 선다.
    블렌더로 방의 덩어리(바닥 · 벽 · 벽에 붙은 가구)를 놓아 그 카메라로 찍고,
    팩토리(mflux)가 그 위에 그림을 입힌다(img2img). 그래서 각도와 크기가 무대마다 같다.

실행:
    blender -b -P art/tools/stage_blockout.py -- frame              # 틀 · 투영 계수 → art/stage/frame/frame.json
    blender -b -P art/tools/stage_blockout.py -- set COUNCIL        # 무대 밑그림 → art/stage/clay/COUNCIL.png
    blender -b -P art/tools/stage_blockout.py -- set all
    blender -b -P art/tools/stage_blockout.py -- prop MAP_TABLE     # 소품 밑그림(회색 바탕) → art/stage/clay/prop_MAP_TABLE.png
    blender -b -P art/tools/stage_blockout.py -- prop all

좌표: 바닥 z=0, 미터. 방은 x∈[0, 9] · y∈[0, 9], 먼 모서리가 (0, 9) — 화면 위쪽 가운데.
      x=0 의 벽이 화면 왼쪽 위로, y=9 의 벽이 오른쪽 위로 뻗는다. 카메라는 (+x, −y) 쪽 하늘에서 본다.
"""
import bpy, json, math, sys
from pathlib import Path
from mathutils import Vector
from bpy_extras.object_utils import world_to_camera_view

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "art" / "stage"
W, H = 1664, 1040                  # 16:10 — 화면 1280×800 과 같은 비
ELEV, AZIM = 35.0, 45.0            # 내려다보는 각 · 돌린 각
ORTHO = 9.2                        # 가로로 보이는 폭(m). 1.75 m 사람이 화면 높이의 1/4
FOCUS = (3.9, 6.6)                 # 무대 한가운데 바닥 점(연기 자리) —
FOCUS_UV = (0.64, 0.62)            #   화면의 이 자리에 온다 (왼쪽 초상 · 아래 대화창을 비킨다)
C = FOCUS
MAN = 1.75

def lin(c):
    """sRGB 0~255 → 선형"""
    return tuple(((v / 255) / 12.92 if v / 255 <= .04045 else (((v / 255) + .055) / 1.055) ** 2.4) for v in c) + (1,)

MATS = {}
def mat(rgb, rough=.8):
    k = (rgb, rough)
    if k in MATS: return MATS[k]
    m = bpy.data.materials.new(f"m{len(MATS)}")
    m.use_nodes = True
    nt = m.node_tree
    b = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    b.inputs["Roughness"].default_value = rough
    # 결 — 매끈한 색 덩어리는 생성기를 «셀 애니 배경» 으로 끌고 간다. 나뭇결 · 회벽 얼룩을 깔아 둔다
    tc = nt.nodes.new("ShaderNodeNewGeometry")     # 월드 좌표 — 큰 벽 · 바닥도 같은 촘촘함의 결
    nz = nt.nodes.new("ShaderNodeTexNoise"); nz.inputs["Scale"].default_value = 1.4; nz.inputs["Detail"].default_value = 9
    nz.inputs["Roughness"].default_value = .62
    nt.links.new(tc.outputs["Position"], nz.inputs["Vector"])
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    c0 = lin(tuple(max(0, v * .72) for v in rgb)); c1 = lin(tuple(min(255, v * 1.22) for v in rgb))
    ramp.color_ramp.elements[0].color = c0; ramp.color_ramp.elements[1].color = c1
    ramp.color_ramp.elements[0].position = .3; ramp.color_ramp.elements[1].position = .7
    nt.links.new(nz.outputs["Fac"], ramp.inputs["Fac"]); nt.links.new(ramp.outputs["Color"], b.inputs["Base Color"])
    MATS[k] = m
    return m

def box(c, s, col, rz=0, rough=.8):
    """c=(x, y, 바닥 z), s=(가로, 세로, 높이)"""
    bpy.ops.mesh.primitive_cube_add(size=1, location=(c[0], c[1], c[2] + s[2] / 2), rotation=(0, 0, math.radians(rz)))
    o = bpy.context.object; o.scale = s; o.data.materials.append(mat(col, rough)); return o

def cyl(c, r, h, col, n=20, rough=.7, r2=None):
    if r2 is None:
        bpy.ops.mesh.primitive_cylinder_add(vertices=n, radius=r, depth=h, location=(c[0], c[1], c[2] + h / 2))
    else:
        bpy.ops.mesh.primitive_cone_add(vertices=n, radius1=r, radius2=r2, depth=h, location=(c[0], c[1], c[2] + h / 2))
    o = bpy.context.object; o.data.materials.append(mat(col, rough)); return o

def sphere(c, r, col):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=r, location=c); o = bpy.context.object; o.data.materials.append(mat(col)); return o

# ── 공통 팔레트 ─────────────────────────────────────────
WOOD_D = (58, 40, 30); WOOD = (96, 66, 44); WOOD_L = (140, 104, 70); LACQ = (110, 34, 28)
PLASTER = (178, 166, 142); PAPER = (200, 188, 160); STONE = (120, 116, 106); STONE_D = (84, 80, 74)
BRONZE = (120, 92, 52); CARPET = (122, 52, 38); CARPET2 = (70, 60, 44); EARTH = (130, 108, 78)
GRASS = (92, 104, 62); WATER = (60, 82, 90); THATCH = (150, 124, 78); CANVAS = (170, 150, 112)
BLACK = (30, 26, 24); GOLD = (170, 130, 60); SNOW = (220, 222, 226); BAMBOO = (96, 118, 66)

def clear():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    MATS.clear()

def camera_and_light(night=False):
    sc = bpy.context.scene
    sc.render.resolution_x, sc.render.resolution_y = W, H
    sc.render.film_transparent = False
    for eng in ("BLENDER_EEVEE", "BLENDER_EEVEE_NEXT"):
        try: sc.render.engine = eng; break
        except TypeError: pass
    cam_d = bpy.data.cameras.new("cam"); cam_d.type = "ORTHO"; cam_d.ortho_scale = ORTHO
    cam = bpy.data.objects.new("cam", cam_d); sc.collection.objects.link(cam); sc.camera = cam
    cam.rotation_euler = (math.radians(90 - ELEV), 0, math.radians(AZIM))
    d = cam.matrix_world.to_3x3() @ Vector((0, 0, -1)) if False else None
    # 보는 방향: 카메라 −Z 를 돌린 것
    from mathutils import Euler
    fwd = Euler(cam.rotation_euler).to_matrix() @ Vector((0, 0, -1))
    cam.location = Vector((FOCUS[0], FOCUS[1], 0)) - fwd * 30
    cam_d.shift_x = -(FOCUS_UV[0] - .5)
    cam_d.shift_y = (FOCUS_UV[1] - .5) * H / W
    cam_d.clip_end = 200
    # 빛: 화면 왼쪽 위에서 — 실내 창빛처럼 따뜻한 해 + 푸른 하늘빛
    sun_d = bpy.data.lights.new("sun", "SUN"); sun_d.energy = 3.2 if not night else 1.0
    sun_d.color = (1.0, .9, .76) if not night else (.7, .78, 1.0); sun_d.angle = math.radians(8)
    sun = bpy.data.objects.new("sun", sun_d); sc.collection.objects.link(sun)
    sun.rotation_euler = (math.radians(50), 0, math.radians(-100))
    w = bpy.data.worlds.new("w"); sc.world = w; w.use_nodes = True
    bg = next(n for n in w.node_tree.nodes if n.type == "BACKGROUND")
    bg.inputs[0].default_value = (.42, .44, .48, 1) if not night else (.08, .1, .16, 1); bg.inputs[1].default_value = .55
    try: sc.view_settings.view_transform = "Standard"
    except TypeError: pass
    return cam

def lamp(p, w=60, col=(1.0, .62, .3), r=.08):
    """촛불 · 화로 — 따뜻한 빛 웅덩이(생성기는 밑그림의 명암 구조를 그대로 물려받는다)"""
    d = bpy.data.lights.new("lamp", "POINT"); d.energy = w; d.color = col; d.shadow_soft_size = r
    o = bpy.data.objects.new("lamp", d); bpy.context.scene.collection.objects.link(o); o.location = p
    cyl((p[0], p[1], p[2] - .06), .03, .08, (255, 230, 170), n=8)

def window_glow(p, size=(2.2, 2.0), w=220, rot=(90, 0, 0)):
    """창으로 드는 빛 — 창 앞에 면광"""
    d = bpy.data.lights.new("win", "AREA"); d.energy = w; d.shape = "RECTANGLE"; d.size, d.size_y = size
    d.color = (.86, .9, 1.0)
    o = bpy.data.objects.new("win", d); bpy.context.scene.collection.objects.link(o); o.location = p
    o.rotation_euler = tuple(math.radians(v) for v in rot)

def dim(sun=1.1, world=.18):
    """실내 — 해를 줄이고 하늘빛을 낮춰 어둡게(촛불이 주인공)"""
    for o in bpy.context.scene.objects:
        if o.type == "LIGHT" and o.data.type == "SUN": o.data.energy = sun
    bpy.context.scene.world.node_tree.nodes["Background"].inputs[1].default_value = world

def uv(cam, p):
    v = world_to_camera_view(bpy.context.scene, cam, Vector(p))
    return (round(v.x, 4), round(1 - v.y, 4))

# ── 무대 꾸밈 조각 ────────────────────────────────────────
def room(floor=WOOD, wall=PLASTER, trim=WOOD_D, h=3.4, size=9, left=True, right=True, base=0.0):
    box((size / 2, size / 2, -.2 + base), (size + 6, size + 6, .2), floor)
    if left:  box((-.15, size / 2, 0), (.3, size + .3, h), wall); box((.02, size / 2, 0), (.06, size, .35), trim)
    if right: box((size / 2, size + .15, 0), (size + .3, .3, h), wall); box((size / 2, size - .02, 0), (size, .06, .35), trim)
    if left and right: cyl((.25, size - .25, 0), .26, h, LACQ)

def pillars(pts, h=3.4, col=LACQ, r=.22):
    for p in pts: cyl((p[0], p[1], 0), r, h, col); box((p[0], p[1], 0), (.62, .62, .25), STONE_D)

def shelf_on_left(y, w=1.6, h=2.3, col=WOOD_D):
    box((.32, y, 0), (.5, w, h), col)
    for k in range(4): box((.6, y, .35 + k * .5), (.06, w - .1, .05), WOOD_L)
    for k in range(4):
        for j in range(5): cyl((.42, y - w / 2 + .2 + j * .3, .42 + k * .5), .06, .3, PAPER, n=8)

def screen_on_right(x, w=2.6, h=2.2):
    for k in range(4):
        box((x - w / 2 + w / 8 + k * w / 4, 8.68, 0), (w / 4 - .04, .08, h), PAPER, rz=(8 if k % 2 else -8))
        box((x - w / 2 + w / 8 + k * w / 4, 8.66, h - .08), (w / 4, .1, .1), WOOD_D)

def window_right(x, w=1.6, z=.9, h=1.7):
    box((x, 8.97, z), (w, .06, h), (210, 196, 160)); box((x, 8.95, z), (w + .2, .1, .12), WOOD_D); box((x, 8.95, z + h), (w + .2, .1, .12), WOOD_D)
    for k in range(5): box((x - w / 2 + k * w / 4, 8.94, z), (.05, .06, h), WOOD_D)

def window_left(y, w=1.6, z=.9, h=1.7):
    box((.03, y, z), (.06, w, h), (210, 196, 160)); box((.05, y, z), (.1, w + .2, .12), WOOD_D); box((.05, y, z + h), (.1, w + .2, .12), WOOD_D)
    for k in range(5): box((.06, y - w / 2 + k * w / 4, z), (.06, .05, h), WOOD_D)

def door_left(y, w=1.6, h=2.6):
    box((.04, y, 0), (.1, w, h), (40, 32, 28)); box((.08, y, h), (.14, w + .3, .18), LACQ)

def door_right(x, w=1.6, h=2.6):
    box((x, 8.96, 0), (w, .1, h), (40, 32, 28)); box((x, 8.92, h), (w + .3, .14, .18), LACQ)

def rug(c, s, col=CARPET, border=GOLD):
    box((c[0], c[1], 0), (s[0] + .16, s[1] + .16, .012), border); box((c[0], c[1], 0), (s[0], s[1], .02), col)

def railing_front(y0=-.1, x0=3, x1=9):
    for k in range(int((x1 - x0) / .9) + 1):
        box((x0 + k * .9, y0, 0), (.12, .12, 1.0), WOOD_D)
    box(((x0 + x1) / 2, y0, .95), (x1 - x0, .12, .1), WOOD_D)

def fence(p0, p1, h=1.8, col=WOOD, gap=.22):
    import numpy as np
    n = int(math.dist(p0, p1) / gap)
    for k in range(n + 1):
        t = k / max(1, n); x = p0[0] + (p1[0] - p0[0]) * t; y = p0[1] + (p1[1] - p0[1]) * t
        box((x, y, 0), (.12, .12, h * (0.94 + .06 * ((k * 7) % 3))), col)

import random
RND = random.Random(7)

def mat2(a, b, scale=.18, fine=7.0, name=None):
    """두 색이 큰 얼룩으로 섞이는 땅 — 풀밭과 흙, 젖은 돌과 마른 돌. 잔결을 한 겹 더"""
    k = ("mix", a, b, scale, fine)
    if k in MATS: return MATS[k]
    m = bpy.data.materials.new(f"g{len(MATS)}"); m.use_nodes = True; nt = m.node_tree
    bs = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED"); bs.inputs["Roughness"].default_value = .9
    tc = nt.nodes.new("ShaderNodeNewGeometry")
    big = nt.nodes.new("ShaderNodeTexNoise"); big.inputs["Scale"].default_value = scale; big.inputs["Detail"].default_value = 6
    big.inputs["Roughness"].default_value = .7
    nt.links.new(tc.outputs["Position"], big.inputs["Vector"])
    r1 = nt.nodes.new("ShaderNodeValToRGB"); r1.color_ramp.elements[0].color = lin(a); r1.color_ramp.elements[1].color = lin(b)
    r1.color_ramp.elements[0].position = .42; r1.color_ramp.elements[1].position = .58
    nt.links.new(big.outputs["Fac"], r1.inputs["Fac"])
    sm = nt.nodes.new("ShaderNodeTexNoise"); sm.inputs["Scale"].default_value = fine; sm.inputs["Detail"].default_value = 12
    sm.inputs["Roughness"].default_value = .7
    nt.links.new(tc.outputs["Position"], sm.inputs["Vector"])
    r2 = nt.nodes.new("ShaderNodeValToRGB"); r2.color_ramp.elements[0].color = (.62, .62, .62, 1); r2.color_ramp.elements[1].color = (1.25, 1.25, 1.25, 1)
    nt.links.new(sm.outputs["Fac"], r2.inputs["Fac"])
    mx = nt.nodes.new("ShaderNodeMix"); mx.data_type = "RGBA"; mx.blend_type = "MULTIPLY"; mx.inputs[0].default_value = 1
    nt.links.new(r1.outputs["Color"], mx.inputs[6]); nt.links.new(r2.outputs["Color"], mx.inputs[7])
    nt.links.new(mx.outputs[2], bs.inputs["Base Color"])
    MATS[k] = m; return m

def ground(a, b, size=44, z=-.2, scale=.18, fine=7.0, cx=4.5, cy=4.5):
    """바깥 무대의 땅 — 화면 끝까지 넓게(하늘이 비치지 않게)"""
    bpy.ops.mesh.primitive_cube_add(size=1, location=(cx, cy, z + .1)); o = bpy.context.object
    o.scale = (size, size, .2); o.data.materials.append(mat2(a, b, scale, fine)); return o

def blob(c, r, col, sub=1, sq=(1, 1, 1)):
    """각진 덩어리 — 매끈한 공은 생성기가 «항아리 · 지구본» 으로 읽는다"""
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=sub, radius=r, location=c)
    o = bpy.context.object; o.scale = sq; o.rotation_euler = (RND.random() * 3, RND.random() * 3, RND.random() * 3)
    o.data.materials.append(mat(col)); return o

LEAF = [(70, 92, 52), (86, 108, 60), (58, 78, 46), (98, 118, 66), (76, 96, 50)]
def tree(c, h=4.5, r=1.4, col=None):
    """나무 — 기운 줄기 · 가지 몇 · 작은 잎 뭉치 여럿(한 덩어리 공이 아니라)"""
    pal = [col] if col else LEAF
    cyl((c[0], c[1], 0), .2, h * .62, WOOD_D, n=8, r2=.1)
    for k in range(3):
        a = k * 2.1 + RND.random(); bx, by = c[0] + math.cos(a) * r * .45, c[1] + math.sin(a) * r * .45
        cyl((bx, by, h * .45), .05, h * .3, WOOD_D, n=6)
    for k in range(int(16 + r * 6)):
        a = RND.random() * 6.283; d = RND.random() ** .6 * r; zz = h * .62 + (RND.random() - .3) * r * .9
        blob((c[0] + math.cos(a) * d, c[1] + math.sin(a) * d, zz), r * (.28 + RND.random() * .22),
             pal[k % len(pal)], sub=1, sq=(1, 1, .75))

def bush(c, r=.6, col=None):
    pal = [col] if col else LEAF
    for k in range(7):
        a = RND.random() * 6.283; d = RND.random() * r * .6
        blob((c[0] + math.cos(a) * d, c[1] + math.sin(a) * d, r * .35 + RND.random() * r * .3), r * (.35 + RND.random() * .2), pal[k % len(pal)])

def tufts(x0, x1, y0, y1, n=40, col=(110, 120, 64)):
    """풀포기 — 땅에 결을"""
    for k in range(n):
        x = x0 + RND.random() * (x1 - x0); y = y0 + RND.random() * (y1 - y0)
        for j in range(3):
            cyl((x + (RND.random() - .5) * .25, y + (RND.random() - .5) * .25, 0), .05 + RND.random() * .05, .08 + RND.random() * .12,
                col if (k + j) % 3 else (90, 100, 56), n=4, r2=.0)

def pebbles(x0, x1, y0, y1, n=20, col=STONE):
    for k in range(n):
        x = x0 + RND.random() * (x1 - x0); y = y0 + RND.random() * (y1 - y0)
        blob((x, y, 0), .08 + RND.random() * .12, col, sq=(1, .8, .5))

def rock(c, s=.7, col=STONE):
    blob((c[0], c[1], s * .25), s, col, sub=1, sq=(1, .8, .55))

def cliff(x0, x1, y0, y1, h, col=STONE, n=26):
    """절벽 — 각진 바위 덩어리를 쌓는다"""
    for k in range(n):
        x = x0 + RND.random() * (x1 - x0); y = y0 + RND.random() * (y1 - y0); r = .8 + RND.random() * 1.0
        blob((x, y, RND.random() * h), r, col if k % 3 else STONE_D, sq=(1, 1, 1.3))

def planks(x0=0, x1=9, y0=0, y1=9, w=.32, col=WOOD_D):
    """마루 — 널 사이 줄(생성기가 마루로 읽게)"""
    k = 0; x = x0
    while x < x1:
        box((x, (y0 + y1) / 2, 0), (.025, y1 - y0, .004), col); x += w; k += 1

def pavers(x0, x1, y0, y1, w=.9, col=(120, 112, 98)):
    """포석 — 한 장 한 장 높이 · 색이 조금씩 다르게"""
    y = y0
    while y < y1:
        x = x0 + (RND.random() * .4)
        while x < x1:
            ww = w * (.8 + RND.random() * .5)
            f = .86 + RND.random() * .24; c = tuple(int(v * f) for v in col)
            box((x + ww / 2, y + w / 2, 0), (ww - .05, w - .05, .02 + RND.random() * .02), c); x += ww
        y += w

def tent_walls(col=CANVAS):
    # 군막 — 비스듬히 선 천 벽 두 면 + 기둥
    box((-.2, 4.5, 0), (.12, 9.4, 3.0), col, rz=0); box((4.5, 9.2, 0), (9.4, .12, 3.0), col)
    for y in (1, 4.5, 8): cyl((.1, y, 0), .1, 3.4, WOOD_D)
    for x in (1, 4.5, 8): cyl((x, 8.9, 0), .1, 3.4, WOOD_D)

def stair_up_right(x, w=2.4, n=4):
    for k in range(n): box((x, 8.6 - k * .35, 0), (w, .35, .18 * (n - k)), STONE)

# ── 무대 목록 — 벽에 붙은 것만 그림에, 바닥 가운데는 비운다(소품 · 사람 자리) ──
def set_COUNCIL():
    room(floor=WOOD, wall=(64, 44, 34)); planks()
    for y in (2.2, 4.0): shelf_on_left(y)
    window_left(6.6); door_left(.6, w=1.2)
    screen_on_right(4.4); window_right(7.4)
    pillars([(1.2, 7.8), (7.6, 7.8)])
    rug(C, (5.0, 3.4))
    cyl((1.0, 7.0, 0), .05, 1.3, BRONZE); cyl((1.0, 7.0, 0), .2, .05, BRONZE)  # 촛대
    box((2.2, 8.5, 0), (1.4, .5, .9), WOOD_D)  # 벽 앞 함
    for k in range(3): box((.6, 5.6 + k * .5, 0), (.5, .4, .3 + k * .1), LACQ)   # 쌓인 함 · 두루마리 상자
    dim(); lamp((1.0, 7.0, 1.42), 90); lamp((C[0] + 1.7, C[1] - .1, 1.45), 70); lamp((6.4, 8.5, 1.4), 60)
    window_glow((.6, 6.6, 1.8), rot=(90, 0, -90))

def set_THRONE():
    room(floor=STONE, wall=(70, 40, 32), h=4.2); pavers(0, 9, 0, 9, w=1.1, col=(96, 92, 86))
    # 뒤쪽 단 위 옥좌 — 먼 모서리 쪽
    # 단 — 왼쪽 뒤 모서리(x ≤ 2.6, y ≥ 5.4). 앞에 선 사람(L · B)은 바닥에 선다
    for k in range(3):
        x1 = 2.6 - k * .3; y0 = 5.4 + k * .3
        box((x1 / 2, (y0 + 9) / 2, 0), (x1, 9 - y0, .2 * (k + 1)), STONE if k < 2 else LACQ)
    box((1.0, 7.6, .6), (1.0, 1.2, .9), GOLD); box((.7, 7.9, .6), (.3, 1.6, 1.9), LACQ)
    screen_on_right(4.2, w=3.4, h=3.0)
    pillars([(.9, 3.4), (6.6, 8.5), (3.4, 9.2)], h=4.2)
    rug((C[0] + .9, C[1] - .6), (2.2, 6.4), col=(120, 40, 30))
    for x in (5.4, 7.2): cyl((x, 8.4, 0), .3, 1.1, BRONZE)

def set_CAMP():
    ground((128, 106, 76), (104, 88, 64), scale=.3, fine=9)
    tent_walls()
    box((.5, 6.0, 0), (.8, 2.6, 1.2), WOOD)          # 무기 시렁
    for k in range(6): cyl((.5, 4.9 + k * .4, 1.2), .03, 1.6, WOOD_D)
    box((6.0, 8.6, 0), (1.6, .6, 1.0), WOOD_D)
    rug(C, (5.4, 3.8), col=(96, 70, 48), border=(70, 50, 36))
    cyl((1.4, 8.0, 0), .05, 3.6, WOOD_D); box((1.65, 8.0, 2.4), (.5, .04, 1.2), LACQ)  # 장수 깃발

def set_BANQUET():
    room(floor=WOOD_L, wall=(70, 44, 36), h=3.8); planks(col=WOOD)
    screen_on_right(3.6, w=3.6, h=2.4)
    for y in (2.0, 4.0, 6.0): box((.9, y, 0), (1.0, 1.4, .35), LACQ)    # 벽을 따라 놓인 낮은 상
    for y in (2.0, 4.0, 6.0): box((.9, y, 0), (1.2, 1.6, .04), CARPET)
    pillars([(1.2, 7.8), (6.8, 7.8)], h=3.8)
    for x in (2.0, 5.6): cyl((x, 8.6, 0), .14, 1.6, BRONZE)
    rug(C, (4.4, 4.4), col=(110, 60, 40))

def set_CHAMBER():
    room(floor=WOOD, wall=(80, 60, 46)); planks()
    box((1.4, 6.8, 0), (2.4, 3.4, .55), WOOD_D); box((1.4, 6.8, .55), (2.2, 3.2, .18), PAPER)   # 침상
    box((.3, 6.8, 0), (.2, 3.6, 2.4), LACQ); box((1.4, 8.5, 0), (2.6, .15, 2.4), LACQ)          # 침상 틀
    window_right(5.0); window_right(7.4)
    box((.35, 3.0, 0), (.6, 1.4, 1.2), WOOD_D)
    rug(C, (4.0, 3.2), col=(98, 64, 46))

def set_STUDY():
    room(floor=WOOD, wall=(92, 72, 54)); planks()
    for y in (1.6, 3.4, 5.2): shelf_on_left(y)
    window_right(5.6, w=2.4); window_right(2.6)
    box((7.8, 8.4, 0), (1.4, .7, .8), WOOD_D); cyl((7.6, 8.4, .8), .2, .4, (90, 110, 80))   # 분재
    rug(C, (4.6, 3.6), col=(84, 72, 56))

def set_PRISON():
    room(floor=STONE_D, wall=STONE_D); pavers(0, 9, 0, 9, w=.8, col=(92, 88, 80))
    for k in range(5): box((3.6 + k * .9, 8.5, 0), (.6, .7, .06), (150, 130, 80))   # 옥 안에 깔린 짚
    for k in range(13): box((3.0 + k * .5, 8.0, 0), (.14, .14, 3.2), WOOD_D)    # 옥 창살 — 뒤 벽을 따라 (무대를 가르지 않게)
    box((6.0, 8.0, 2.9), (6.4, .2, .2), WOOD_D)
    box((.6, 2.0, 0), (.8, 1.2, .5), WOOD_D)
    cyl((.6, 5.0, 0), .25, 1.4, BRONZE)

def set_GARDEN():
    ground((88, 104, 58), (112, 116, 70), scale=.22); tufts(-2, 11, -2, 11, n=70); pebbles(3, 9, 0, 6, n=14)
    box((1.0, 8.0, 0), (3.0, 3.0, .4), STONE); cyl((1.0, 8.0, .4), 1.5, .1, STONE_D, n=6)   # 정자 기단 — 뒤로
    for (x, y) in ((-.2, 6.8), (2.2, 6.8), (-.2, 9.2), (2.2, 9.2)): cyl((x, y, .4), .12, 2.6, LACQ)
    cyl((1.0, 8.0, 3.0), 2.4, .9, (60, 50, 44), n=6, r2=.2)
    box((7.0, 8.4, 0), (3.6, 1.6, .05), WATER)   # 연못
    tree((5.6, 9.8)); tree((.8, 2.4), h=5)
    box((C[0], C[1], 0), (8, 1.2, .02), (160, 150, 130), rz=45)   # 돌길
    for k in range(10): rock((4.0 + k * .5, 9.4, 0), .3)

def set_COTTAGE():
    ground((132, 112, 80), (96, 104, 62), scale=.2); tufts(-2, 11, -2, 3, n=50); tufts(7, 12, 0, 12, n=30); pebbles(2, 9, 2, 8, n=16)
    bush((7.4, 9.9)); bush((-.4, 4.0), r=.8)
    # 초가 — 자리들(y ≤ 8.7) 뒤로 물린다. 해가 +X 로 4 m 남짓 그림자를 던지므로, 자리와 같은 y 에 집을 두면
    # 그 그림자가 마당 한가운데에 어두운 평행사변형을 깔고 생성기가 그것을 난간 두른 마루로 그린다(sets_p5)
    box((1.0, 10.4, 0), (3.0, 2.4, 2.4), (150, 130, 96)); cyl((1.0, 10.4, 2.4), 2.5, 1.2, THATCH, n=4, r2=.1)
    fence((2.7, 9.4), (5.2, 9.4), h=1.5); fence((6.6, 9.4), (10.0, 9.4), h=1.5)
    box((5.9, 9.4, 0), (1.4, .16, 1.9), WOOD)  # 사립문 — 뒤 울타리에
    for k in range(14): cyl((6.0 + (k % 7) * .55, 10.0 + (k // 7) * .5, 0), .06, 5, BAMBOO)
    tree((4.4, 10.6), col=(70, 90, 60))

def set_WALL():
    ground((126, 120, 108), (110, 104, 94), scale=.3, fine=10); pavers(-1, 10, -1, 8.4, w=1.0, col=(128, 122, 110))
    box((4.5, 9.6, 0), (14, 2.2, 1.0), STONE)            # 성가퀴 길 뒤 담
    for k in range(12): box((-1 + k * 1.1, 10.6, 1.0), (.6, .4, .7), STONE_D)   # 여장
    box((-.6, 4.5, 0), (1.2, 14, 1.0), STONE)
    box((1.0, 9.0, 0), (2.6, 2.6, 3.6), WOOD_D); cyl((1.0, 9.0, 3.6), 2.2, 1.2, (60, 50, 44), n=4, r2=.1)  # 문루
    cyl((7.6, 8.4, 0), .05, 4.6, WOOD_D); box((7.9, 8.4, 3.0), (.6, .04, 1.4), LACQ)

def set_FIELD():
    ground((92, 106, 60), (126, 116, 76), scale=.16); tufts(-3, 12, -3, 12, n=110)
    box((C[0] + .5, C[1] - 1.0, -.05), (16, 1.4, .06), (132, 112, 80), rz=45)   # 흙길
    for (x, y) in ((1.0, 7.4), (2.4, 8.6), (8.6, 8.8), (-.6, 9.6), (5.0, 10.6)): tree((x, y), h=4.2)
    bush((0.4, 4.4)); bush((9.4, 5.4), r=.8)
    for k in range(6): rock((5.0 + k * .7, 9.6, 0), .45, STONE)

def set_RIVER():
    # 강이 화면 위 1/3 을 가로지른다 — 기슭은 y≈8.2, 물은 그 너머
    ground((130, 112, 80), (104, 104, 66), size=30, cx=4.5, cy=-6.8)        # 이쪽 기슭 (y ≤ 8.2)
    box((4.5, 7.9, -.12), (30, .8, .2), (110, 96, 72))                      # 물가 진흙
    bpy.ops.mesh.primitive_cube_add(size=1, location=(4.5, 22, -.32)); o = bpy.context.object
    o.scale = (44, 28, .2); o.data.materials.append(mat2((52, 78, 86), (78, 104, 108), scale=.35, fine=3.0))   # 강물
    tufts(-3, 12, -3, 7.6, n=60); pebbles(0, 9, 6.8, 8.2, n=20)
    for k in range(9): box((5.6, 7.0 + k * .5, 0), (1.4, .42, .1), WOOD)   # 나루 판자 — 물 위로
    for k in range(5): cyl((4.85, 7.4 + k * 1.0, -.6), .07, 1.0, WOOD_D); cyl((6.35, 7.4 + k * 1.0, -.6), .07, 1.0, WOOD_D)
    box((7.6, 10.6, -.3), (3.8, 1.2, .55), WOOD_D); box((7.6, 10.6, .25), (1.6, 1.0, .7), (110, 90, 60))   # 배 · 뜸
    for k in range(40): cyl((-2.4 + RND.random() * 3.8, 7.6 + RND.random() * 1.4, -.3), .02, 1.2 + RND.random() * .8, (150, 146, 92), n=4)   # 갈대
    rock((1.6, 6.0, 0), .6)

def set_PASS():
    ground((128, 110, 82), (112, 104, 80), scale=.25); tufts(-2, 11, -2, 11, n=50); pebbles(1, 9, 1, 8, n=24)
    box((-1.0, 6.0, 0), (3.0, 10, 4.2), STONE); cliff(-2.4, .4, 0, 11, 4.0)                    # 왼쪽 절벽
    box((5.0, 11.2, 0), (12, 2.6, 5.0), STONE); cliff(5.6, 12, 10.2, 12.4, 5.0, n=22)        # 뒤 절벽
    box((3.8, 9.5, 0), (3.4, 1.4, 3.2), STONE_D); box((3.8, 9.5, 3.2), (3.8, 1.8, 1.0), WOOD_D)   # 관문
    box((3.8, 8.78, 0), (1.4, .2, 2.4), (40, 32, 28))
    tree((5.4, 9.9), h=4.0)

def set_STREET():
    ground((150, 136, 108), (132, 122, 100), scale=.3, fine=9); pebbles(2, 9, 0, 8, n=20)
    for k in range(3):
        box((.0, 1.6 + k * 2.6, 0), (1.6, 2.3, 2.6), (120, 96, 72)); cyl((.0, 1.6 + k * 2.6, 2.6), 1.7, .9, (70, 60, 52), n=4, r2=.1)
    for k in range(3):
        box((2.0 + k * 2.6, 9.4, 0), (2.3, 1.6, 2.6), (120, 96, 72)); cyl((2.0 + k * 2.6, 9.4, 2.6), 1.7, .9, (70, 60, 52), n=4, r2=.1)
    box((1.6, 4.0, 0), (1.0, 1.8, .9), WOOD)   # 노점 — 왼쪽 집 앞. 뒤쪽 노점은 R 자리를 막아 뺐다
    for (x, y) in ((1.8, 6.4), (7.2, 8.0)): cyl((x, y, 0), .28, .7, (110, 90, 60))

def set_SHRINE():
    room(floor=STONE, wall=(70, 48, 40), h=3.8); pavers(0, 9, 0, 9, w=1.0, col=(110, 104, 94))
    box((1.6, 7.4, 0), (2.4, 1.6, 1.0), LACQ); box((1.6, 7.9, 1.0), (1.6, .3, 1.4), WOOD_D)    # 제단 · 위패
    for x in (.9, 2.3): cyl((x, 7.0, 1.0), .08, .5, PAPER, n=8)
    pillars([(4.6, 8.9), (1.2, 4.4)], h=3.8)    # 오른쪽 기둥은 뒤 벽에 붙인다 — R 자리(4.85, 7.55) 바로 뒤였다
    for x in (6.0, 7.4): box((x, 8.8, 1.0), (.9, .05, 2.0), (150, 40, 30))   # 걸개

def set_VILLAGE():
    ground((134, 112, 80), (104, 104, 64), scale=.2); tufts(-2, 11, -2, 11, n=60); pebbles(2, 9, 1, 8, n=16)
    box((-.6, 3.4, 0), (1.4, 1.4, 1.2), THATCH)     # 짚더미 — 왼쪽 벽가
    box((.6, 6.8, 0), (2.2, 3.2, 2.2), (150, 130, 96)); cyl((.6, 6.8, 2.2), 2.4, 1.1, THATCH, n=4, r2=.1)
    box((4.4, 10.4, 0), (3.0, 2.0, 2.2), (150, 130, 96)); cyl((4.4, 10.4, 2.2), 2.2, 1.0, THATCH, n=4, r2=.1)   # 뒤 집 — 그림이 앞으로 키우므로 한 걸음 물린다
    cyl((7.0, 7.8, 0), .6, .7, STONE); box((7.0, 7.8, .7), (1.4, .1, .1), WOOD_D)    # 우물
    fence((7.8, 9.0), (7.8, 5.0), h=1.2)
    tree((2.2, 10.2), col=(84, 100, 60))
    for k in range(4): cyl((2.4 + k * .4, 8.2, 0), .3, .5, (110, 90, 60))

def set_COURTYARD():
    room(floor=(140, 132, 116), wall=(120, 60, 50), h=3.0); pavers(0, 9, 0, 9, w=1.0, col=(150, 142, 124))
    tufts(0, 9, 0, 9, n=18, col=(104, 112, 66))
    box((4.5, 9.2, 3.0), (9.6, 1.0, .3), (60, 50, 44)); box((-.2, 4.5, 3.0), (1.0, 9.6, .3), (60, 50, 44))   # 담 기와
    door_right(4.6, w=2.2, h=2.6)
    tree((1.4, 7.6), h=5.0)
    box((7.6, 8.4, 0), (1.6, .6, 1.4), WOOD)   # 병기 시렁
    for k in range(5): cyl((7.0 + k * .3, 8.4, 1.4), .03, 1.6, WOOD_D)

SETS = {k[4:]: v for k, v in globals().items() if k.startswith("set_")}

# ── 바닥 가운데에 놓는 소품 (따로 그려 깊이 순서로 세운다) ──
def prop_MAP_TABLE():
    box((0, 0, 0), (2.2, 1.1, .72), WOOD_D); box((0, 0, .72), (2.3, 1.2, .06), WOOD)
    box((-.1, 0, .78), (1.3, .8, .01), PAPER); cyl((.8, .3, .78), .05, .3, GOLD, n=8); cyl((-.8, -.3, .78), .06, .5, PAPER, n=8)
def prop_DESK():
    box((0, 0, 0), (1.4, .7, .38), WOOD_D); box((0, 0, .38), (1.5, .8, .05), WOOD)
    for k in range(3): cyl((-.4 + k * .2, .1, .43), .04, .3, PAPER, n=8)
def prop_BRAZIER():
    cyl((0, 0, 0), .35, .6, BRONZE, r2=.45); cyl((0, 0, .6), .42, .08, (200, 90, 40))
def prop_CANDLE():
    cyl((0, 0, 0), .2, .06, BRONZE); cyl((0, 0, 0), .04, 1.3, BRONZE); cyl((0, 0, 1.3), .1, .1, BRONZE); cyl((0, 0, 1.4), .025, .12, PAPER)
def prop_WINE_TABLE():
    box((0, 0, 0), (1.2, .7, .32), LACQ); cyl((-.3, 0, .32), .08, .16, BRONZE); cyl((.2, .1, .32), .12, .04, PAPER)
def prop_SICKBED():
    box((0, 0, 0), (2.2, 1.2, .5), WOOD_D); box((0, 0, .5), (2.0, 1.0, .2), PAPER)
def prop_WEAPON_RACK():
    box((0, 0, 0), (1.6, .4, .3), WOOD_D); box((0, 0, 1.2), (1.6, .1, .1), WOOD_D)
    for k in range(5): cyl((-.6 + k * .3, 0, .3), .03, 2.0, WOOD)
def prop_BANNER_STAND():
    cyl((0, 0, 0), .25, .2, STONE_D); cyl((0, 0, 0), .05, 3.4, WOOD_D); box((.32, 0, 2.0), (.62, .03, 1.3), LACQ)
def prop_INCENSE():
    box((0, 0, 0), (1.0, .6, .8), LACQ); cyl((0, 0, .8), .2, .3, BRONZE)
def prop_SCREEN():
    for k in range(4): box((-.75 + k * .5, 0, 0), (.48, .05, 1.9), PAPER, rz=(10 if k % 2 else -10))
def prop_CHEST():
    box((0, 0, 0), (.9, .6, .55), LACQ); box((0, 0, .55), (.95, .65, .06), GOLD)
def prop_CART():
    box((0, 0, .5), (2.0, 1.2, .5), WOOD); cyl((0, .7, .5), .55, .1, WOOD_D)
def prop_STOOL_ROW():
    for k in range(3): box((k * .8, 0, 0), (.6, .6, .3), CARPET)

PROPS = {k[5:]: v for k, v in globals().items() if k.startswith("prop_")}

def render(path):
    bpy.context.scene.render.filepath = str(path)
    bpy.ops.render.render(write_still=True)

def do_frame():
    clear(); cam = camera_and_light()
    # 틀 확인용 — 1 m 격자와 사람 키 막대
    room(size=9)
    for x in range(10): box((x, 4.5, 0), (.02, 9, .01), BLACK)
    for y in range(10): box((4.5, y, 0), (9, .02, .01), BLACK)
    for p in ((C[0], C[1]), (C[0] - 1.4, C[1] + 1.4), (C[0] + 1.6, C[1] - .4), (C[0] + .2, C[1] - 2.2)): cyl((p[0], p[1], 0), .22, MAN, (200, 60, 50))
    render(OUT / "frame" / "frame.png")
    # 투영 계수: 바닥 (X, Y) → 화면 (u, v) 는 정사영이라 1차식
    o = uv(cam, (0, 0, 0)); ex = uv(cam, (1, 0, 0)); ey = uv(cam, (0, 1, 0)); up = uv(cam, (0, 0, MAN))
    fr = {"w": W, "h": H, "elev": ELEV, "azim": AZIM, "ortho": ORTHO,
          "u": [round(ex[0] - o[0], 5), round(ey[0] - o[0], 5), o[0]],
          "v": [round(ex[1] - o[1], 5), round(ey[1] - o[1], 5), o[1]],
          "man": round(o[1] - up[1], 4), "man_m": MAN}
    (OUT / "frame" / "frame.json").write_text(json.dumps(fr, indent=1))
    print("FRAME", fr)

# 실내 무대의 불빛 — 촛대 · 등 · 화로 자리 (COUNCIL 은 무대 함수 안에서 직접)
LAMPS = {
    "THRONE": [(5.4, 8.4, 1.2), (7.2, 8.4, 1.2), (1.0, 6.2, 1.6)],
    "BANQUET": [(2.0, 8.6, 1.7), (5.6, 8.6, 1.7), (.9, 4.0, .5)],
    "CHAMBER": [(3.4, 8.4, 1.4), (.6, 3.0, 1.3)],
    "STUDY": [(.7, 6.4, 1.4)],
    "PRISON": [(.6, 5.0, 1.5), (7.4, 8.4, 1.6)],
    "SHRINE": [(.9, 7.0, 1.55), (2.3, 7.0, 1.55), (3.8, 6.4, .9)],
    "CAMP": [(1.0, 8.6, 2.2), (6.0, 8.6, 1.2)],
}
WINDOWS = {"STUDY": [((5.6, 8.6, 1.8), (90, 0, 180)), ((2.6, 8.6, 1.8), (90, 0, 180))], "CHAMBER": [((5.0, 8.6, 1.8), (90, 0, 180))]}

def do_set(name):
    clear(); camera_and_light(); SETS[name]()
    if name in LAMPS:
        dim(); [lamp(p, 80) for p in LAMPS[name]]
        for p, r in WINDOWS.get(name, []): window_glow(p, rot=r)
    render(OUT / "clay" / f"{name}.png")

def do_prop(name):
    clear(); sc = bpy.context.scene; camera_and_light()
    # 소품은 화면 가운데에 크게 — 같은 각도, 배율만 키운다(투영 계수는 안 쓰므로)
    sc.camera.data.shift_x = 0; sc.camera.data.shift_y = 0; sc.camera.data.ortho_scale = 3.4
    from mathutils import Euler
    fwd = Euler(sc.camera.rotation_euler).to_matrix() @ Vector((0, 0, -1))
    sc.camera.location = Vector((0, 0, .6)) - fwd * 30
    sc.render.resolution_x, sc.render.resolution_y = 1024, 1024
    sc.world.node_tree.nodes["Background"].inputs[0].default_value = lin((184, 181, 174))[:3] + (1,)
    sc.world.node_tree.nodes["Background"].inputs[1].default_value = 1.0
    PROPS[name](); render(OUT / "clay" / f"prop_{name}.png")

if __name__ == "__main__":
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else ["frame"]
    cmd = argv[0]
    if cmd == "frame": do_frame()
    elif cmd == "set":
        for n in (SETS if argv[1] == "all" else argv[1].split(",")): do_set(n)
    elif cmd == "prop":
        for n in (PROPS if argv[1] == "all" else argv[1].split(",")): do_prop(n)
