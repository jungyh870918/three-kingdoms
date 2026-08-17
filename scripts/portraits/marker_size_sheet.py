#!/usr/bin/env python3
# =========================================================================
#  Q7 —  지도 마커를 60x62 로 볼 것인가 78x80 으로 볼 것인가
#
#      python3 scripts/portraits/marker_size_sheet.py
#
#  세 장을 만든다 (assets/portraits/reports/).
#    Q7-1  22명을 두 크기로 1:1 나란히          — 실제 화면에서 이만하다
#    Q7-2  대표 8명을 같은 물리 크기로 확대 대조 — 픽셀 수 차이가 무엇을 지우는가
#    Q7-3  46 도시 + 21 관문 자리에 마커를 다 얹은 밀도 시험
#
#  ※ 개발용 도구다. 게임(js/)은 여전히 의존성이 없다. 이 스크립트만 Pillow 를 쓴다.
# =========================================================================
import re, sys, math, unicodedata
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[2]
BUST = ROOT / 'assets/portraits/bust'
OUT  = ROOT / 'assets/portraits/reports'
SHOT = ROOT / 'docs/shots/03-main.png'

SMALL, BIG = (60, 62), (78, 80)          # 규약이 적은 값 · 목업 실측값
FRAME = ['#d4a03c', '#4a8ad4', '#3ca05c', '#c04848', '#9060c0', '#c07830']
BG, INK, DIM = '#12160f', '#e8e4d8', '#8a8878'

def font(sz):
    for p in ('/System/Library/Fonts/AppleSDGothicNeo.ttc',
              '/System/Library/Fonts/Supplemental/AppleGothic.ttf'):
        if Path(p).exists():
            try: return ImageFont.truetype(p, sz)
            except Exception: pass
    return ImageFont.load_default()

F10, F13, F18 = font(10), font(13), font(18)

def marker(img, size, color, border=2):
    """목업의 마커 —  어두운 외곽 1px + 세력색 테두리 + 흉상"""
    w, h = size
    m = Image.new('RGB', (w, h), color)
    inner = img.resize((w - 2 * (border + 1), h - 2 * (border + 1)), Image.LANCZOS)
    m.paste(inner, (border + 1, border + 1))
    d = ImageDraw.Draw(m)
    d.rectangle([0, 0, w - 1, h - 1], outline='#0c0c0c')
    return m

def busts():
    """macOS 파일 이름은 자모가 분리(NFD)되어 있다. 글꼴에 넣기 전에 합친다."""
    ps = sorted(BUST.glob('*.png'), key=lambda p: unicodedata.normalize('NFC', p.stem))
    return [(unicodedata.normalize('NFC', p.stem), Image.open(p).convert('RGB')) for p in ps]


def sheet1(bs):
    cols, pad = 11, 14
    cw = BIG[0] + pad * 2
    rows = math.ceil(len(bs) / cols)
    blockh = 74 + BIG[1] + 22
    W = cols * cw + 40
    H = 70 + rows * blockh * 2
    im = Image.new('RGB', (W, H), BG); d = ImageDraw.Draw(im)
    d.text((20, 18), 'Q7 — 지도 마커 크기 대조 · 1:1 (화면에서 실제로 이만한 크기다)', font=F18, fill=INK)
    d.text((20, 44), f'위: {SMALL[0]}×{SMALL[1]} (portrait-style-guide §2·§7 의 전제)   '
                     f'아래: {BIG[0]}×{BIG[1]} (목업 m1 실측)', font=F13, fill=DIM)
    y = 76
    for label, size in ((f'{SMALL[0]}×{SMALL[1]}', SMALL), (f'{BIG[0]}×{BIG[1]}', BIG)):
        d.text((20, y), label, font=F13, fill='#d4a03c'); y += 20
        for i, (name, img) in enumerate(bs):
            cx = 20 + (i % cols) * cw + (cw - size[0]) // 2
            cy = y + (i // cols) * (size[1] + 26)
            im.paste(marker(img, size, FRAME[i % len(FRAME)]), (cx, cy))
            d.text((cx, cy + size[1] + 3), name, font=F10, fill=DIM)
        y += math.ceil(len(bs) / cols) * (size[1] + 26) + 24
    im = im.crop((0, 0, W, y + 10))
    im.save(OUT / 'Q7-1-marker-1to1.png')
    return im.size


def sheet2(bs):
    """같은 물리 크기로 늘려 픽셀 수 차이만 남긴다"""
    pick = ['관우', '하후돈', '조조', '제갈량', '장비', '여포', '왕윤', '황충']
    got = [(n, i) for n, i in bs if n in pick] or bs[:8]
    Z = 240                                    # 화면에서 차지하는 물리 크기 (같다)
    pad = 18
    W = len(got) * (Z + pad) + 40
    H = 130 + Z * 2 + 150
    im = Image.new('RGB', (W, H), BG); d = ImageDraw.Draw(im)
    d.text((20, 18), 'Q7 — 같은 물리 크기, 다른 픽셀 수 (핵심은 크기가 아니라 해상도다)', font=F18, fill=INK)
    d.text((20, 44), '마커는 화면 폭의 8.3% 다. 논리 해상도가 무엇이든 손가락에 닿는 크기는 같다.', font=F13, fill=DIM)
    d.text((20, 62), '달라지는 것은 그 안에 담기는 픽셀 수뿐이다 — 아래 둘은 같은 크기로 늘린 것이다.', font=F13, fill=DIM)
    for row, (label, size) in enumerate(((f'논리폭 720 → 마커 {SMALL[0]}×{SMALL[1]}', SMALL),
                                         (f'논리폭 941 → 마커 {BIG[0]}×{BIG[1]}', BIG))):
        y = 100 + row * (Z + 86)
        d.text((20, y), label, font=F13, fill='#d4a03c')
        for i, (name, img) in enumerate(got):
            m = marker(img, size, FRAME[i % len(FRAME)])
            m = m.resize((Z, int(Z * size[1] / size[0])), Image.NEAREST)
            x = 20 + i * (Z + pad)
            im.paste(m, (x, y + 20))
            d.text((x, y + 24 + m.size[1]), name, font=F13, fill=DIM)
    im.save(OUT / 'Q7-2-same-physical-size.png')
    return im.size


def sheet3(bs):
    """46 도시 + 21 관문 자리에 마커를 전부 얹는다 — 목업은 5개만 얹었다"""
    src = open(ROOT / 'js/data.js', encoding='utf8').read()
    pts = [(n, float(x), float(y)) for _, n, x, y in
           re.findall(r"\{\s*id:\s*(\d+),\s*name:\s*'([^']+)',\s*nx:\s*([\d.]+),\s*ny:\s*([\d.]+)", src)]
    W = 941                                     # 목업의 논리 폭
    mh = int(W * 378 / 640)                     # 지도 좌표계 비율 유지
    base = Image.new('RGB', (W, mh), '#2c6a24')
    if SHOT.exists():                           # 현재 빌드의 지도를 바탕으로 쓴다 (좌표계가 같다)
        s = Image.open(SHOT).convert('RGB').crop((0, 44, 1280, 800)).resize((W, mh), Image.LANCZOS)
        # 바탕은 자리만 잡아 주면 된다 — 채도와 밝기를 죽여 마커가 앞에 서게 한다
        from PIL import ImageEnhance
        s = ImageEnhance.Color(s).enhance(0.35)
        base = ImageEnhance.Brightness(s).enhance(0.45)
    out = Image.new('RGB', (W + 40, 120 + mh * 2 + 60), BG); d = ImageDraw.Draw(out)
    d.text((20, 18), '밀도 시험 — 46 도시 + 21 관문 전부에 마커를 얹으면', font=F18, fill=INK)
    d.text((20, 44), '목업 m1 은 마커를 5개만 얹었다. 실제로는 67곳이다.', font=F13, fill=DIM)
    d.text((20, 62), '겹침은 논리 해상도와 무관하다 — 마커가 화면 폭의 8.3% 인 한 어느 해상도에서도 같다.', font=F13, fill=DIM)
    d.text((20, 80), '바탕은 현재 빌드의 지도 스크린샷이다. 좌표계가 같아서 썼을 뿐이니 패널은 무시한다.', font=F10, fill='#5c5c50')
    for row, (label, size) in enumerate(((f'마커 {BIG[0]}×{BIG[1]} · 전체 지도 한 화면', BIG),
                                         (f'마커 {SMALL[0]}×{SMALL[1]} · 전체 지도 한 화면', SMALL))):
        y = 96 + row * (mh + 40)
        d.text((20, y), label, font=F13, fill='#d4a03c')
        layer = base.copy()
        for i, (name, nx, ny) in enumerate(pts):
            _, img = bs[i % len(bs)]
            m = marker(img, size, FRAME[i % len(FRAME)])
            layer.paste(m, (int(nx * W - size[0] / 2), int(ny * mh - size[1] / 2)))
        out.paste(layer, (20, y + 18))
    out.save(OUT / 'Q7-3-density-67-markers.png')
    return out.size


def points():
    """46 도시 + 21 관문 —  좌표는 js/data.js 에서 그대로 온다. 옮기지 않는다."""
    src = open(ROOT / 'js/data.js', encoding='utf8').read()
    body = src.split('const PASSES')[0]
    city = [(n, float(x), float(y), 10 + int(s)) for n, x, y, s in
            re.findall(r"name:\s*'([^']+)',\s*nx:\s*([\d.]+),\s*ny:\s*([\d.]+),\s*t:\s*'\w',\s*size:\s*(\d)", body)]
    rest = src[src.index('const PASSES'):]
    pas = [(n, float(x), float(y), 0) for n, x, y in
           re.findall(r"name:\s*'([^']+)',\s*nx:\s*([\d.]+),\s*ny:\s*([\d.]+)\s*\}", rest)]
    return city + pas


def scenario_points(year=190):
    """시나리오 하나를 기준으로 «지금 중요한가» 를 매긴다.

    자리가 남는가로 고르면 변방이 살아남는다 (스튜디오 검토 2026-08-17).
    기준은 그 시나리오에서 실제로 무게가 실린 곳이어야 한다 —
    세력 수도 · 세력이 가진 도시 · 도시 규모 순이고 관문은 맨 뒤다.
    """
    import subprocess, json
    js = '''
    const fs=require('fs'),vm=require('vm');const sb={console};sb.globalThis=sb;vm.createContext(sb);
    vm.runInContext(fs.readFileSync(process.argv[1],'utf8'),sb);
    const {CITIES,PASSES,SCENARIOS}=vm.runInContext('({CITIES,PASSES,SCENARIOS})',sb);
    const s=SCENARIOS.find(x=>x.year===+process.argv[2]);
    const cap=new Set(), held=new Set();
    s.clans.forEach(([r,ids])=>{ cap.add(ids[0]); ids.forEach(i=>held.add(i)); });
    const out=[...CITIES.map(c=>({n:c.name,nx:c.nx,ny:c.ny,
        s:(cap.has(c.id)?100:0)+(held.has(c.id)?40:0)+c.size*5, cap:cap.has(c.id)})),
      ...PASSES.map(p=>({n:p.name,nx:p.nx,ny:p.ny,s:0,cap:false}))];
    console.log(JSON.stringify(out));
    '''
    r = subprocess.run(['node', '-e', js, str(ROOT / 'js/data.js'), str(year)],
                       capture_output=True, text=True, check=True)
    return json.loads(r.stdout)


def dot(color, r=8):
    """점 마커 —  얼굴이 못 들어가는 자리에 쓰는 최소 표시"""
    d = Image.new('RGBA', (r * 2 + 4, r * 2 + 4), (0, 0, 0, 0))
    g = ImageDraw.Draw(d)
    g.ellipse([1, 1, r * 2 + 2, r * 2 + 2], fill='#0c0c0c')
    g.ellipse([3, 3, r * 2, r * 2], fill=color)
    return d


def plates(bs):
    """D1~D4 —  스튜디오 슬라이스 v2 의 밀도 시험본에 쓸 «좌표판».
       마커 자리는 전부 실제 nx·ny 에서 나온다. 보기 좋게 옮긴 것이 하나도 없다."""
    pts = points()
    W = 941
    keepset = {}
    def fit(H, M):
        kept = []
        for p in sorted(pts, key=lambda q: -q[3]):
            if all(math.hypot((p[1] - q[1]) * W, (p[2] - q[2]) * H) >= M for q in kept):
                kept.append(p)
        return kept

    specs = [
        ('D1', 556,  '67곳 · 얼굴 78px · 현재 종횡비 0.59',        'face', 67),
        ('D2', 1421, '67곳 · 얼굴 78px · 늘린 종횡비 1.51',        'face', 67),
        ('D3', 1421, '얼굴 38 + 점 29 · 종횡비 1.51',             'mix',  38),
        ('D4', 1421, '67곳 · 점 마커만 · 현재 빌드 수준 (하한선)',  'dot',  0),
    ]
    made = []
    for tag, H, label, mode, nface in specs:
        base = Image.new('RGB', (W, H), '#1d2a18')
        if SHOT.exists():
            from PIL import ImageEnhance
            s = Image.open(SHOT).convert('RGB').crop((0, 44, 1280, 800)).resize((W, H), Image.LANCZOS)
            s = ImageEnhance.Color(s).enhance(0.30)
            base = ImageEnhance.Brightness(s).enhance(0.42)
        im = Image.new('RGB', (W, H + 76), BG)
        d = ImageDraw.Draw(im)
        d.text((16, 14), f'{tag} — {label}', font=F18, fill=INK)
        d.text((16, 40), '마커 자리는 js/data.js 의 nx·ny 그대로다. 바탕은 좌표를 맞추려고 늘린 것이니 '
                         '지도 그림은 이 위에 새로 그린다.', font=F10, fill=DIM)
        im.paste(base, (0, 66))
        keep = fit(H, 78) if mode == 'mix' else (pts if mode == 'face' else [])
        keepnames = {p[0] for p in keep}
        for i, (name, nx, ny, pri) in enumerate(pts):
            x, y = int(nx * W), int(ny * H) + 66
            col = FRAME[i % len(FRAME)]
            if mode != 'dot' and name in keepnames:
                m = marker(bs[i % len(bs)][1], BIG, col)
                im.paste(m, (x - BIG[0] // 2, y - BIG[1] // 2))
            else:
                dd = dot(col)
                im.paste(dd, (x - dd.size[0] // 2, y - dd.size[1] // 2), dd)
        if mode in ('mix', 'dot'):
            for i, (name, nx, ny, pri) in enumerate(pts):
                if mode == 'mix' and name in keepnames: continue
                d.text((int(nx * W) + 10, int(ny * H) + 60), name, font=F10, fill='#c8c4b4')
        p = OUT / f'plate-{tag}-{"face" if mode=="face" else mode}.png'
        im.save(p); made.append((tag, im.size, len(keepnames)))
    return made


def plates2(bs, year=190, H=1200):
    """솎는 기준을 바꾼 판 두 장.  자리가 아니라 «그 시나리오의 무게»로 고른다."""
    pts = scenario_points(year)
    W = 941
    top38 = sorted(pts, key=lambda p: -p['s'])[:38]
    caps = [p for p in pts if p['cap']]
    made = []
    for tag, sel, label in (
        ('D5', top38, f'{year}년 중요도 상위 38 — 수도 20 + 요충 18'),
        ('D6', caps,  f'{year}년 «세력 수도만» 얼굴 {len(caps)} · 나머지 47 은 점'),
    ):
        names = {p['n'] for p in sel}
        clash = sum(1 for i, a in enumerate(sel) for b in sel[i + 1:]
                    if math.hypot((a['nx'] - b['nx']) * W, (a['ny'] - b['ny']) * H) < BIG[0])
        base = Image.new('RGB', (W, H), '#1d2a18')
        if SHOT.exists():
            from PIL import ImageEnhance
            s = Image.open(SHOT).convert('RGB').crop((0, 44, 1280, 800)).resize((W, H), Image.LANCZOS)
            base = ImageEnhance.Brightness(ImageEnhance.Color(s).enhance(0.30)).enhance(0.42)
        im = Image.new('RGB', (W, H + 76), BG); d = ImageDraw.Draw(im)
        d.text((16, 14), f'{tag} — {label} · 종횡비 {H / W:.2f}', font=F18, fill=INK)
        d.text((16, 40), f'겹치는 쌍 {clash} · 얼굴 {len(sel)} · 점 {len(pts) - len(sel)}   '
                         f'— 고르는 기준은 「자리가 남는가」가 아니라 「이 시나리오에서 무게가 실렸는가」다.',
               font=F10, fill=DIM)
        im.paste(base, (0, 66))
        for i, p in enumerate(pts):
            x, y = int(p['nx'] * W), int(p['ny'] * H) + 66
            col = FRAME[i % len(FRAME)]
            if p['n'] in names:
                im.paste(marker(bs[i % len(bs)][1], BIG, col), (x - BIG[0] // 2, y - BIG[1] // 2))
            else:
                dd = dot(col); im.paste(dd, (x - dd.size[0] // 2, y - dd.size[1] // 2), dd)
                d.text((x + 10, y - 6), p['n'], font=F10, fill='#c8c4b4')
        path = OUT / f'plate-{tag}-{"top38" if tag == "D5" else "capitals"}.png'
        im.save(path); made.append((tag, im.size, len(sel), clash))
    return made


if __name__ == '__main__':
    OUT.mkdir(parents=True, exist_ok=True)
    bs = busts()
    if not bs:
        sys.exit('흉상이 없다. 먼저: node scripts/portraits/make_bust_crop.js')
    print('흉상', len(bs), '장')
    print(' Q7-1', sheet1(bs))
    print(' Q7-2', sheet2(bs))
    print(' Q7-3', sheet3(bs))
    for tag, sz, n in plates(bs):
        print(f' {tag}', sz, f'얼굴 {n}')
    for tag, sz, n, clash in plates2(bs):
        print(f' {tag}', sz, f'얼굴 {n} · 겹치는 쌍 {clash}')
    print('→', OUT)
