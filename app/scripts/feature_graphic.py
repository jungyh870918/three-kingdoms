# /// script
# requires-python = ">=3.11"
# dependencies = ["playwright", "pillow"]
# ///
"""Play 그래픽 이미지 1024×500 — app/store/feature-graphic.html 을 배율 1 로 찍어 알파 없는 PNG 로.
usage: (저장소 뿌리에서 정적 서버를 띄운 채) uv run app/scripts/feature_graphic.py [BASE_URL]
결과: app/store/play-feature-graphic-1024x500.png"""
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8731/"
dst = ROOT / "app/store/play-feature-graphic-1024x500.png"
with sync_playwright() as p:
    b = p.chromium.launch(channel="chrome", headless=True)
    pg = b.new_page(viewport={"width": 1024, "height": 500}, device_scale_factor=1)
    pg.goto(BASE + "app/store/feature-graphic.html", wait_until="networkidle")
    pg.evaluate("document.fonts.ready"); pg.wait_for_timeout(800)
    pg.locator("#fg").screenshot(path=str(dst))
    b.close()
Image.open(dst).convert("RGB").save(dst)
print(dst.relative_to(ROOT), Image.open(dst).size, Image.open(dst).mode)
