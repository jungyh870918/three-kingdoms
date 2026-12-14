"""listing.md 의 각 칸 글자 수를 스토어 한도와 함께 센다. usage: python3 app/store/count.py"""
import re
from pathlib import Path
md = Path(__file__).with_name("listing.md").read_text(encoding="utf-8")
LIMIT = {"부제": 30, "프로모션 텍스트": 170, "키워드": 100, "간단한 설명": 80, "자세한 설명": 4000}
for name, lim in LIMIT.items():
    m = re.search(r"(?:\*\*|## )" + re.escape(name) + r"[^\n]*\n+```\n(.*?)\n```", md, re.S)
    if not m: print(name, "— 없음"); continue
    t = m.group(1); n = len(t)
    extra = f" · UTF-8 {len(t.encode())}바이트" if name == "키워드" else ""
    print(f"{name}: {n}/{lim}{extra}", "OK" if n <= lim else "넘침!")
