# /// script
# requires-python = ">=3.11"
# dependencies = ["playwright", "pillow"]
# ///
"""스토어 스크린샷 — 실제 게임 화면을 기기 화소 그대로 찍는다(편집 · 보정 · 문구 합성 없음).

게임 개발용 진입점(?dev=1 …)으로 게임에 이미 있는 장면(시나리오 · 사건 · 열전 · 전투)을 연다.
촬영 페이지에만 window.Capacitor 표식을 심어 앱 껍데기와 같게 한다 — 웹 전용 «전체 화면» 단추가 숨는다.
새 브라우저 문맥이라 실제 저장 기록은 건드리지 않는다.

usage: (저장소 뿌리에서 정적 서버를 띄운 채) uv run app/scripts/store_shots.py [BASE_URL] [이름,…]
  BASE_URL 기본값 http://127.0.0.1:8731/
  결과: app/store/screenshots/{ios-6.9in-2868x1320, ipad-13in-2752x2064, play-16x9-1920x1080}/NN_이름.png
"""
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8731/"
ONLY = sys.argv[2].split(",") if len(sys.argv) > 2 else None
OUT = ROOT / "app/store/screenshots"
SIZES = {   # 폴더: (CSS 너비, 높이, 배율, 폰인가)
    "ios-6.9in-2868x1320": (956, 440, 3, True),
    "ipad-13in-2752x2064": (1376, 1032, 2, False),
    "play-16x9-1920x1080": (768, 432, 2.5, True),
}
SHOTS = [   # 이름, 주소, Enter 횟수 — 장면 설명은 app/store/README.md
    ("01_title", "", 0),
    ("02_map", "?dev=1&scen=8&clan=1", 0),                       # 208년 적벽대전 · 유비 — 본 화면
    ("03_keyscene_samgo", "?dev=1&scen=2&clan=1&event=samgo", 1),  # 명장면 삼고초려
    ("04_battle", "?dev=1&scen=8&clan=1&battle=26", 1),            # 전투 — 유비를 골라 움직일 곳이 보인다
    ("05_throne_ohoo", "?dev=1&scen=11&clan=0&event=ohoo", 2),     # 오호대장군 — 옥좌의 유비 · 무릎 꿇고 받드는 관우
    ("06_stage_talk", "?dev=1&scen=3&clan=3&opening=1", 3),        # 군주 오프닝 — 무대 위 대화
    ("07_prologue", "?dev=1&scen=3&clan=3&opening=1", 0),          # 시나리오 서막 그림
    ("08_bio", "?dev=1&scen=8&clan=1&bio=제갈량", 0),              # 열전 — 정사 각주
]
STUB = "window.Capacitor = { isNativePlatform: () => true };"

with sync_playwright() as p:
    b = p.chromium.launch(channel="chrome", headless=True)
    for folder, (w, h, sc, phone) in SIZES.items():
        d = OUT / folder; d.mkdir(parents=True, exist_ok=True)
        for name, q, enters in SHOTS:
            if ONLY and name not in ONLY: continue
            ctx = b.new_context(viewport={"width": w, "height": h}, device_scale_factor=sc, is_mobile=phone, has_touch=True)
            ctx.add_init_script(STUB)
            pg = ctx.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
            pg.goto(BASE + q, wait_until="networkidle"); pg.wait_for_timeout(3500)
            for _ in range(enters):
                pg.keyboard.press("Enter"); pg.wait_for_timeout(1800)
            pg.wait_for_timeout(600)
            dst = d / f"{name}.png"
            pg.screenshot(path=str(dst), type="png")
            Image.open(dst).convert("RGB").save(dst)            # 알파 없는 PNG (화소는 그대로)
            print(folder, name, Image.open(dst).size, "errs", errs[:2], flush=True)
            ctx.close()
    b.close()
