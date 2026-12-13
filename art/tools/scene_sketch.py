# /// script
# requires-python = ">=3.10"
# dependencies = ["pillow", "numpy", "rembg[cpu]"]
# ///
"""명장면 구도 스케치 — 그림을 그리기 전에 무엇이 어디에 얼마나 크게 있는지를 먼저 정한다.

  uv run art/tools/scene_sketch.py art/scene_sketch/specs.json [KEY ...]   →  art/scene_sketch/<KEY>.png

글로만 그리게 하면 모델은 밤을 낮으로, 도약을 개울 건너기로, 결박된 여포를 빼먹는다.
그래서 명도 · 색 · 자리 · 인물을 스케치로 먼저 박고, 팩토리가 그 위에 덧칠한다(img2img).
인물은 되도록 정본 전신(assets/art/cast)을 오려 쓴다 — 외형이 초상과 같은 사람으로 남는다.

스펙(키마다):
  "size": [1664, 1040]
  "layers": 차례로 그린다. 하나는 다음 중 하나:
    {"grad": ["#top", "#bottom"], "box": [x0,y0,x1,y1]}          세로 그라데이션
    {"poly": [[x,y],...], "color": "#hex"}                        다각형
    {"ellipse": [x0,y0,x1,y1], "color": "#hex"}   {"rect": [x0,y0,x1,y1], "color"}   {"line": [[x,y],...], "w": 4, "color"}
    {"fig": "LIUBEI", "seat": true, ...}  정본 배우(img 와 같은 열쇠들), seat = 허리 위만(앉은 자리 · 탁자 뒤)
    {"glow": [cx,cy,r], "color": "#hex", "a": 0.9}                 더하는 빛(불 · 달 · 등불)
    {"shade": [x0,y0,x1,y1], "color": "#000", "a": 0.5}            덮는 어둠
    {"img": "path.png|webp", "crop": [x0,y0,x1,y1], "cut": true,   오린 그림
     "at": [cx, by], "h": 400, "flip": false, "rot": 0, "keep": [0,0,1,0.6], "tint": ["#hex", 0.3]}
       at = 발끝 가운데(아래 중앙)의 자리, h = 높이 px, keep = 남길 부분(비율, 상반신만 등)
  "tex": 0.06   전체에 얹는 붓결 노이즈 세기
  "blur": 1.2
"""
import json, sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[2]
_session = None


def hexc(h):
    h = h.lstrip('#')
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


def cutout(src, crop, cut):
    im = Image.open(ROOT / src)
    if crop:
        im = im.crop(crop)
    if cut and im.mode != 'RGBA':
        global _session
        from rembg import remove, new_session
        _session = _session or new_session('isnet-general-use')
        im = remove(im.convert('RGB'), session=_session)
    return im.convert('RGBA')


def render(spec):
    W, H = spec.get('size', [1664, 1040])
    can = Image.new('RGB', (W, H), (0, 0, 0))
    for L in spec['layers']:
        if 'grad' in L:
            x0, y0, x1, y1 = L.get('box', [0, 0, W, H])
            a, b = np.array(hexc(L['grad'][0]), float), np.array(hexc(L['grad'][1]), float)
            t = np.linspace(0, 1, y1 - y0)[:, None, None]
            g = (a * (1 - t) + b * t).repeat(x1 - x0, 1).astype(np.uint8)
            can.paste(Image.fromarray(g), (x0, y0))
        elif 'poly' in L:
            ImageDraw.Draw(can).polygon([tuple(p) for p in L['poly']], fill=hexc(L['color']))
        elif 'ellipse' in L:
            ImageDraw.Draw(can).ellipse(L['ellipse'], fill=hexc(L['color']))
        elif 'rect' in L:
            ImageDraw.Draw(can).rectangle(L['rect'], fill=hexc(L['color']))
        elif 'line' in L:
            ImageDraw.Draw(can).line([tuple(p) for p in L['line']], fill=hexc(L['color']), width=L.get('w', 4), joint='curve')
        elif 'glow' in L:
            cx, cy, r = L['glow']
            yy, xx = np.mgrid[0:H, 0:W]
            d = np.sqrt((xx - cx) ** 2 + ((yy - cy) * L.get('sy', 1)) ** 2) / r
            f = np.clip(1 - d, 0, 1) ** L.get('p', 1.6) * L.get('a', 0.9)
            arr = np.array(can, float) + f[..., None] * np.array(hexc(L['color']), float)
            can = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))
        elif 'shade' in L:
            x0, y0, x1, y1 = L['shade']
            ov = Image.new('RGB', (x1 - x0, y1 - y0), hexc(L.get('color', '#000000')))
            can.paste(Image.blend(can.crop((x0, y0, x1, y1)), ov, L.get('a', 0.5)), (x0, y0))
        elif 'img' in L or 'fig' in L:
            if 'fig' in L:                         # 정본 배우 — assets/art/cast/<이름>.webp, seat 이면 허리 위만
                L = dict(L, img=f"assets/art/cast/{L['fig']}.webp")
                if L.get('seat'):
                    L.setdefault('keep', [0, 0, 1, 0.6])
            im = cutout(L['img'], L.get('crop'), L.get('cut', False))
            if 'keep' in L:
                k = L['keep']; w, h = im.size
                im = im.crop((int(k[0] * w), int(k[1] * h), int(k[2] * w), int(k[3] * h)))
            if L.get('flip'):
                im = im.transpose(Image.FLIP_LEFT_RIGHT)
            s = L['h'] / im.size[1]
            im = im.resize((max(1, int(im.size[0] * s)), L['h']), Image.LANCZOS)
            if L.get('rot'):
                im = im.rotate(L['rot'], expand=True, resample=Image.BICUBIC)
            if 'tint' in L:
                c, a = L['tint']
                rgb = Image.blend(im.convert('RGB'), Image.new('RGB', im.size, hexc(c)), a)
                rgb.putalpha(im.getchannel('A')); im = rgb
            cx, by = L['at']
            can.paste(im, (int(cx - im.size[0] / 2), int(by - im.size[1])), im)
    arr = np.array(can, float)
    rng = np.random.default_rng(7)
    n = rng.normal(0, 1, (H // 4, W // 4))
    n = np.array(Image.fromarray(((n - n.min()) / (n.max() - n.min()) * 255).astype(np.uint8)).resize((W, H), Image.BICUBIC), float) / 255 - .5
    arr = arr * (1 + n[..., None] * spec.get('tex', 0.06) * 2)
    out = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))
    return out.filter(ImageFilter.GaussianBlur(spec.get('blur', 1.2)))


if __name__ == '__main__':
    specs = json.loads(Path(sys.argv[1]).read_text(encoding='utf-8'))
    keys = sys.argv[2:] or list(specs)
    out = Path(sys.argv[1]).parent
    for k in keys:
        p = out / f'{k}.png'
        render(specs[k]).save(p)
        print(p)
