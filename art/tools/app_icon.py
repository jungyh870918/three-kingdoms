# /// script
# requires-python = ">=3.11"
# dependencies = ["pillow", "numpy", "fonttools", "brotli"]
# ///
"""앱 아이콘 · 시작 화면 조립 — 검은 칠기 바탕 위 금빛 네모 문장(紋章)에 «史» 를 새긴다.

  ① 빈 금패 밑그림   uv run art/tools/app_icon.py plaque BG.png OUT.png [--side .56]
  ② 생성기가 금을 칠한다 (img2img .3 — art/factory/jobs/app_icon_02.json)
  ③ 모든 크기       uv run art/tools/app_icon.py build app/art-src/icon-plaque.png --bg app/art-src/icon-bg.png \\
                         --splash-bg app/art-src/splash-bg.png --font app/fonts/noto-serif-kr --app app [--preview 판.png]

디자인 — 게임 안 세력 문장(.crest: 네모 · 둥근 모 · 안쪽 실선 · 한 글자)과 같은 꼴. 플레이어 쪽 «밝은 문장» 처럼
금 바탕에 어두운 글자. 글자는 생성기가 그리지 않는다(가짜 글자가 나온다) — 게임 글꼴(Noto Serif KR 900)로 새긴다.
--font 는 글꼴 파일이나 폴더(app/fonts/noto-serif-kr — 글자 조각 woff2 중 «史» 가 든 것을 찾는다). 가변 글꼴이면 --wght 로.

③ 이 바로 쓰는 것 (@capacitor/assets 는 쓰지 않는다 — 적응형 층을 48dp 로 만들어 1.5 배 늘이고, iOS 시작 그림을 10MB × 6 벌 만든다):
  ios  Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png   1024 (알파 없음)
       Assets.xcassets/Splash.imageset/splash.png             2732 한 벌(단일 배율) — LaunchScreen 이 aspect-fill
  android  mipmap-<밀도>/ic_launcher_{foreground,background,monochrome}.png   108dp 층 — 금패는 .40(대각선 61dp < 보장 원 66dp)
           mipmap-<밀도>/ic_launcher{,_round}.png                            48dp 옛 아이콘 (minSdk 26 이라 실제로는 안 쓰임)
           mipmap-anydpi-v26/ic_launcher{,_round}.xml                        적응형 + 테마 아이콘(monochrome)
           drawable-<밀도>/splash_icon.png                                   288dp — 12+ 시작 화면 가운데(지름 192dp 원 안)
  store    app/store/play-icon-512.png · app-store-icon-1024.png
"""
import argparse, glob, json, math, os, tempfile
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ap = argparse.ArgumentParser()
ap.add_argument("cmd", choices=["plaque", "build"])
ap.add_argument("src")
ap.add_argument("out", nargs="?")
ap.add_argument("--side", type=float, default=.56)
ap.add_argument("--font", default="", help="글꼴 파일, 또는 글자 조각 woff2 들이 든 폴더")
ap.add_argument("--wght", type=float, default=900)
ap.add_argument("--glyph", default="史")
ap.add_argument("--bg", default="")
ap.add_argument("--splash-bg", default="")
ap.add_argument("--app", default="app", help="Capacitor 프로젝트 (ios/ · android/ · store/)")
ap.add_argument("--preview", default="", help="검토 판 그림 (선택)")
a = ap.parse_args()

DENS = {"mdpi": 1, "hdpi": 1.5, "xhdpi": 2, "xxhdpi": 3, "xxxhdpi": 4}
INK = np.array([34, 18, 9], np.float32)


def find_font():
    """--font 가 폴더면 «史» 가 든 조각을 찾아, 웹 글꼴(woff2)은 TTF 로 풀어 둔다 → (경로, 가변 여부)"""
    from fontTools.ttLib import TTFont
    paths = [a.font] if os.path.isfile(a.font) else sorted(glob.glob(os.path.join(a.font, "*.woff2")) + glob.glob(os.path.join(a.font, "*.[ot]tf")))
    for p in paths:
        t = TTFont(p, lazy=True)
        if ord(a.glyph) in (t.getBestCmap() or {}):
            var = "fvar" in t
            if t.flavor:
                t = TTFont(p); t.flavor = None
                tmp = tempfile.NamedTemporaryFile(suffix=".ttf", delete=False); t.save(tmp.name); p = tmp.name
            return p, var
    raise SystemExit(f"글꼴에 «{a.glyph}» 가 없다: {a.font}")


def font_at(px):
    f = ImageFont.truetype(FONT, px)
    if FONT_VAR: f.set_variation_by_axes([a.wght])
    return f


class Geo:
    """캔버스 N 위 금패 — 한 변 S, 가운데 (cx, cy)"""
    def __init__(self, n, side, cy=.5):
        self.N = n; self.S = int(round(n * side))
        self.X0 = int(round(n / 2 - self.S / 2)); self.Y0 = int(round(n * cy - self.S / 2))
        self.R = int(self.S * 4 / 46)                  # 둥근 모 — .crest 의 4px / 46px
        self.box = (self.X0, self.Y0, self.X0 + self.S - 1, self.Y0 + self.S - 1)


def rr_mask(n, box, r, blur=0):
    m = Image.new("L", (n, n), 0)
    ImageDraw.Draw(m).rounded_rectangle(box, radius=r, fill=255)
    return m.filter(ImageFilter.GaussianBlur(blur)) if blur else m


def plaque_rgba(G):
    """빈 금패 밑그림 (RGBA) — 생성기가 이 위에 금을 칠한다"""
    N, S, X0, Y0, R = G.N, G.S, G.X0, G.Y0, G.R
    m = rr_mask(N, G.box, R)
    yy, xx = np.mgrid[0:N, 0:N].astype(np.float32)
    u = np.clip(((xx - X0) * math.cos(math.radians(70)) + (yy - Y0) * math.sin(math.radians(70))) / (S * 1.25), 0, 1)
    stops = [(0, (250, 233, 172)), (.38, (222, 182, 92)), (.72, (178, 130, 52)), (1, (122, 84, 30))]
    col = np.zeros((N, N, 3), np.float32)
    for (t0, c0), (t1, c1) in zip(stops, stops[1:]):
        k = np.clip((u - t0) / (t1 - t0), 0, 1)[..., None]
        col = np.where(((u >= t0) & (u <= t1))[..., None], np.array(c0) * (1 - k) + np.array(c1) * k, col)
    rng = np.random.default_rng(7)
    nz = (np.asarray(Image.fromarray((rng.random((N, N)) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(N / 260)), np.float32) / 255 - .5) * 2
    col *= (1 + nz[..., None] * .07)
    d = np.hypot(xx - (X0 + S * .3), yy - (Y0 + S * .25)) / S
    col += (np.clip(1 - d / .55, 0, 1) ** 2 * 38)[..., None]
    k = max(2, S // 70)
    mb = np.asarray(rr_mask(N, G.box, R, blur=k), np.float32) / 255
    col += ((np.roll(np.roll(mb, k, 0), k, 1) - np.roll(np.roll(mb, -k, 0), -k, 1)) * -70)[..., None]
    ins = int(S * .075); lw = max(2, int(S * .016)); lw2 = max(1, int(S * .007))
    line = Image.new("L", (N, N), 0)
    ImageDraw.Draw(line).rounded_rectangle((X0 + ins, Y0 + ins, X0 + S - 1 - ins, Y0 + S - 1 - ins), radius=max(2, R - ins // 2), outline=255, width=lw)
    lite = Image.new("L", (N, N), 0); o = ins + lw
    ImageDraw.Draw(lite).rounded_rectangle((X0 + o, Y0 + o, X0 + S - 1 - o, Y0 + S - 1 - o), radius=max(2, R - o // 2), outline=255, width=lw2)
    ln = np.asarray(line.filter(ImageFilter.GaussianBlur(.6)), np.float32)[..., None] / 255
    li = np.asarray(lite.filter(ImageFilter.GaussianBlur(.5)), np.float32)[..., None] / 255
    col = col * (1 - ln * .62) + np.array([92, 60, 22]) * ln * .62
    col = col * (1 - li * .5) + np.array([255, 244, 214]) * li * .5
    out = Image.fromarray(np.clip(col, 0, 255).astype(np.uint8), "RGB").convert("RGBA")
    out.putalpha(m.filter(ImageFilter.GaussianBlur(.7)))
    return out


def shadow(G, strength=.78):
    off = int(G.S * .035)
    box = (G.X0, G.Y0 + off, G.X0 + G.S - 1, G.Y0 + G.S - 1 + off)
    m = rr_mask(G.N, box, G.R, blur=G.S * .045)
    sh = Image.new("RGBA", (G.N, G.N), (0, 0, 0, 0))
    sh.putalpha(m.point(lambda v: int(v * strength)))
    return sh


def glyph_mask(G):
    """금패 G 가운데 «史» 자리 (0..1, N×N)"""
    N, S = G.N, G.S
    font = font_at(int(S * .66))
    g = Image.new("L", (N, N), 0); dg = ImageDraw.Draw(g)
    bb = dg.textbbox((0, 0), a.glyph, font=font)
    cx, cy = G.X0 + S / 2, G.Y0 + S / 2
    dg.text((cx - (bb[2] - bb[0]) / 2 - bb[0], cy - (bb[3] - bb[1]) / 2 - bb[1] + S * .01), a.glyph, font=font, fill=255)
    return np.asarray(g.filter(ImageFilter.GaussianBlur(max(.5, S / 1000))), np.float32) / 255


def engrave(img, G):
    """«史» 를 새긴다 — 파인 홈: 위·왼쪽 벽은 그늘, 아래·오른쪽 벽은 빛. RGBA 면 알파는 그대로"""
    M = glyph_mask(G)
    k = max(1, G.S // 200)
    wall_dark = np.clip(M - np.roll(np.roll(M, k, 0), k, 1), 0, 1)
    wall_lit = np.clip(M - np.roll(np.roll(M, -k, 0), -k, 1), 0, 1)
    arr = np.asarray(img.convert("RGBA"), np.float32)
    base, alpha = arr[..., :3], arr[..., 3:]
    out = base * (1 - M[..., None]) + INK * M[..., None]
    out = out * (1 - wall_dark[..., None] * .5)
    out = out * (1 - wall_lit[..., None] * .45) + np.array([214, 168, 86]) * (wall_lit[..., None] * .45)
    res = Image.fromarray(np.concatenate([np.clip(out, 0, 255), alpha], -1).astype(np.uint8), "RGBA")
    return res if img.mode == "RGBA" else res.convert("RGB")


def monochrome(G):
    """테마 아이콘 층 — 금패 실루엣에 글자와 안쪽 실선을 비워 둔다 (시스템이 알파만 보고 색을 입힌다)"""
    N, S, R = G.N, G.S, G.R
    body = np.asarray(rr_mask(N, G.box, R).filter(ImageFilter.GaussianBlur(.7)), np.float32) / 255
    ins = int(S * .075); lw = max(2, int(S * .02))
    line = Image.new("L", (N, N), 0)
    ImageDraw.Draw(line).rounded_rectangle((G.X0 + ins, G.Y0 + ins, G.X0 + S - 1 - ins, G.Y0 + S - 1 - ins), radius=max(2, R - ins // 2), outline=255, width=lw)
    ln = np.asarray(line.filter(ImageFilter.GaussianBlur(.6)), np.float32) / 255
    al = body * (1 - glyph_mask(G)) * (1 - ln)
    out = Image.new("RGBA", (N, N), (255, 255, 255, 0)); out.putalpha(Image.fromarray((al * 255).astype(np.uint8)))
    return out


def cut_plaque(painted, G):
    """칠한 금패만 오려낸다 (RGBA, 금패 크기)"""
    c = painted.convert("RGBA").crop((G.X0, G.Y0, G.X0 + G.S, G.Y0 + G.S))
    m = rr_mask(G.S, (0, 0, G.S - 1, G.S - 1), G.R).filter(ImageFilter.GaussianBlur(.7))
    c.putalpha(m)
    return c


def place(canvas, plaque, G, shadow_k=.78):
    """금패(오린 것)를 G 자리에 그림자와 함께 얹는다"""
    canvas.alpha_composite(shadow(G, shadow_k))
    canvas.alpha_composite(plaque.resize((G.S, G.S), Image.LANCZOS), (G.X0, G.Y0))
    return canvas


if a.cmd == "plaque":
    src = Image.open(a.src).convert("RGBA")
    G = Geo(src.width, a.side)
    src.alpha_composite(shadow(G)); src.alpha_composite(plaque_rgba(G))
    src.convert("RGB").save(a.out)
    print("plaque →", a.out, f"({G.N}px, 금패 {G.S}px)")

elif a.cmd == "build":
    FONT, FONT_VAR = find_font()
    painted = Image.open(a.src).convert("RGB")
    G0 = Geo(painted.width, a.side)                    # 칠한 그림의 금패 자리 (① 과 같은 side)
    pl = cut_plaque(painted, G0)
    IOS = os.path.join(a.app, "ios/App/App/Assets.xcassets")
    RES = os.path.join(a.app, "android/app/src/main/res")
    STORE = os.path.join(a.app, "store")

    def save(im, *path, mode="RGB"):
        p = os.path.join(*path); os.makedirs(os.path.dirname(p), exist_ok=True)
        (im.convert(mode) if im.mode != mode else im).save(p, optimize=True)
        return p

    # ── 큰 원본 셋 ──
    icon = engrave(painted, G0).resize((1024, 1024), Image.LANCZOS)          # iOS · 스토어 (칠한 그림 그대로에 새김)
    Gf = Geo(1024, .40)                                                       # 적응형 앞층 — 108dp 층 기준
    fg = engrave(place(Image.new("RGBA", (1024, 1024), (0, 0, 0, 0)), pl, Gf, .6), Gf)
    bg = Image.open(a.bg).convert("RGB").resize((1024, 1024), Image.LANCZOS)  # 적응형 뒷층 — 가운데 72/108 이 보인다
    mono = monochrome(Gf)
    Ga = Geo(1152, .43)                                                       # 12+ 시작 화면 288dp — 한 변 .43 → 대각선 175dp < 192dp
    si = engrave(place(Image.new("RGBA", (1152, 1152), (0, 0, 0, 0)), pl, Ga, .55), Ga)
    Gs = Geo(2732, .165, cy=.44)                                              # iOS 시작 화면 — 문장은 조금 위, 산수는 아래 띠
    sp = engrave(place(Image.open(a.splash_bg).convert("RGBA").resize((2732, 2732), Image.LANCZOS), pl, Gs), Gs).convert("RGB")

    # ── iOS ──
    save(icon, IOS, "AppIcon.appiconset/AppIcon-512@2x.png")
    sd = os.path.join(IOS, "Splash.imageset")
    for f in glob.glob(os.path.join(sd, "*.png")): os.remove(f)
    save(sp, sd, "splash.png")
    json.dump({"images": [{"filename": "splash.png", "idiom": "universal"}], "info": {"author": "xcode", "version": 1}},
              open(os.path.join(sd, "Contents.json"), "w"), indent=2)

    # ── 안드로이드 ──
    def rounded(im, r):
        n = im.width; m = Image.new("L", (n * 4, n * 4), 0)
        ImageDraw.Draw(m).rounded_rectangle((0, 0, n * 4 - 1, n * 4 - 1), int(n * 4 * r), fill=255)
        out = im.convert("RGBA"); out.putalpha(m.resize((n, n), Image.LANCZOS)); return out
    for d, k in DENS.items():
        L, A, S2 = round(108 * k), round(48 * k), round(288 * k)
        save(fg.resize((L, L), Image.LANCZOS), RES, f"mipmap-{d}/ic_launcher_foreground.png", mode="RGBA")
        save(bg.resize((L, L), Image.LANCZOS), RES, f"mipmap-{d}/ic_launcher_background.png")
        save(mono.resize((L, L), Image.LANCZOS), RES, f"mipmap-{d}/ic_launcher_monochrome.png", mode="RGBA")
        small = icon.resize((A, A), Image.LANCZOS)
        save(rounded(small, .18), RES, f"mipmap-{d}/ic_launcher.png", mode="RGBA")
        save(rounded(small, .5), RES, f"mipmap-{d}/ic_launcher_round.png", mode="RGBA")
        save(si.resize((S2, S2), Image.LANCZOS), RES, f"drawable-{d}/splash_icon.png", mode="RGBA")
    xml = ('<?xml version="1.0" encoding="utf-8"?>\n'
           '<!-- art/tools/app_icon.py 가 쓴다. 층은 108dp 그대로(inset 없음) — 보이는 곳은 가운데 72dp -->\n'
           '<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">\n'
           '    <background android:drawable="@mipmap/ic_launcher_background"/>\n'
           '    <foreground android:drawable="@mipmap/ic_launcher_foreground"/>\n'
           '    <monochrome android:drawable="@mipmap/ic_launcher_monochrome"/>\n'
           '</adaptive-icon>\n')
    for n in ("ic_launcher", "ic_launcher_round"):
        open(os.path.join(RES, "mipmap-anydpi-v26", n + ".xml"), "w").write(xml)

    # ── 스토어 ──
    save(icon.resize((512, 512), Image.LANCZOS), STORE, "play-icon-512.png")
    save(icon, STORE, "app-store-icon-1024.png")
    print("build →", a.app, "· 금패", G0.S, "px (원본)")

    # ── 검토 판 (선택) — 아이콘 크기별 · 적응형 마스크 · 12+ 시작 화면 · 가로 폰 · 아이패드 ──
    if a.preview:
        B = Image.new("RGB", (1880, 1120), (198, 198, 198)); dB = ImageDraw.Draw(B)
        dB.rectangle((1180, 0, 1880, 220), fill=(22, 22, 26))
        for x0 in (20, 1200):                                                 # 밝은 바탕 · 어두운 바탕
            x = x0
            for s_ in (200, 120, 60):
                im = rounded(icon.resize((s_, s_), Image.LANCZOS), .2237); B.paste(im, (x, 10), im); x += s_ + 20
        comp = Image.alpha_composite(bg.convert("RGBA"), fg); o = int(1024 * 18 / 108)
        vis = comp.crop((o, o, 1024 - o, 1024 - o)).resize((200, 200), Image.LANCZOS)
        mvis = Image.composite(Image.new("RGBA", (1024, 1024), (40, 52, 70, 255)), Image.new("RGBA", (1024, 1024), (196, 214, 238, 255)), mono).crop((o, o, 1024 - o, 1024 - o)).resize((200, 200), Image.LANCZOS)
        for i, (im, r) in enumerate(((vis, .5), (vis, .3), (vis, .08), (mvis, .5))):
            m = rounded(im, r); B.paste(m, (20 + i * 220, 230), m)                # 원 · 둥근 네모 · 네모 · 테마(단색)
        a12 = Image.new("RGBA", (288, 288), (5, 6, 5, 255)); a12.alpha_composite(si.resize((288, 288), Image.LANCZOS))
        B.paste(a12.convert("RGB"), (900, 230))
        w = 1100; ph = sp.crop((0, (2732 - 1261) // 2, 2732, (2732 - 1261) // 2 + 1261)).resize((w, int(w * 1261 / 2732)), Image.LANCZOS)
        B.paste(ph, (20, 540)); pad = sp.crop((0, 341, 2732, 2391)).resize((720, 540), Image.LANCZOS); B.paste(pad, (1140, 540))
        B.save(a.preview); print("preview →", a.preview)
