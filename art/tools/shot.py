# /// script
# requires-python = ">=3.11"
# dependencies = ["playwright"]
# ///
"""게임 화면을 헤드리스 Chrome 으로 찍는다 — 디렉터 검수용.

usage: uv run art/tools/shot.py URL OUT.png [--w 1280 --h 800] [--steps "key:Enter,wait:500,js:...,shot:path.png"]
steps 는 쉼표가 아니라 ' ;; ' 로 구분한다.
  key:Enter       키 누르기
  click:x,y       클릭
  tap:x,y         손가락 누르기 (--mobile 일 때 — touchstart · touchend)
  wheel:x,y,dy    바퀴 (dy<0 당기기)
  move:x,y        마우스 옮기기
  wait:ms         대기
  js:CODE         페이지에서 JS 실행
  shot:PATH       중간 스크린샷
"""
import argparse, sys
from playwright.sync_api import sync_playwright

ap = argparse.ArgumentParser()
ap.add_argument("url")
ap.add_argument("out")
ap.add_argument("--scale", type=float, default=1)
ap.add_argument("--w", type=int, default=1280)
ap.add_argument("--h", type=int, default=800)
ap.add_argument("--steps", default="")
ap.add_argument("--mobile", action="store_true")
ap.add_argument("--ua", default=None, help="User-Agent 바꾸기 (예: 아이폰 흉내)")
ap.add_argument("--init", default=None, help="페이지 스크립트보다 먼저 돌릴 JS (예: API 지우기)")
a = ap.parse_args()

with sync_playwright() as p:
    b = p.chromium.launch(channel="chrome", headless=True)
    ctx = b.new_context(viewport={"width": a.w, "height": a.h}, device_scale_factor=a.scale,
                        is_mobile=a.mobile, has_touch=a.mobile, user_agent=a.ua)
    if a.init:
        ctx.add_init_script(a.init)
    pg = ctx.new_page()
    errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.on("console", lambda m: errs.append(f"console.{m.type}: {m.text}") if m.type in ("error", "warning") else None)
    pg.goto(a.url, wait_until="networkidle")
    pg.wait_for_timeout(600)
    for st in [s.strip() for s in a.steps.split(" ;; ") if s.strip()]:
        kind, _, arg = st.partition(":")
        if kind == "key":
            pg.keyboard.press(arg)
        elif kind == "click":
            x, y = map(float, arg.split(","))
            pg.mouse.click(x, y)
        elif kind == "tap":
            x, y = map(float, arg.split(","))
            pg.touchscreen.tap(x, y)
        elif kind == "wheel":                       # wheel:x,y,dy — 지도 확대 등
            x, y, dy = map(float, arg.split(","))
            pg.mouse.move(x, y)
            pg.mouse.wheel(0, dy)
        elif kind == "move":
            x, y = map(float, arg.split(","))
            pg.mouse.move(x, y)
        elif kind == "wait":
            pg.wait_for_timeout(int(arg))
        elif kind == "js":
            r = pg.evaluate(arg)
            if r is not None:
                print("js->", r)
        elif kind == "shot":
            pg.screenshot(path=arg)
            print("shot", arg)
        pg.wait_for_timeout(120)
    pg.screenshot(path=a.out)
    print("shot", a.out)
    for e in errs[:20]:
        print("ERR", e)
    b.close()
