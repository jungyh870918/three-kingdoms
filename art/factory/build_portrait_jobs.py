"""인물 2층(assets/portraits/prompts/characters/<이름>.txt)을 읽어 portrait 작업을 만든다.

usage: python3 art/factory/build_portrait_jobs.py OUT.json 이름 [이름 ...]
         [--seeds 1,2,3] [--strength 0.3] [--steps 10] [--noref] [--extra "이름=추가 묘사"]
         [--ref 이름=정본]   밑그림 정본을 직접 고른다(2026-12-26 — 같은 투구 정본에서 나온 네임드가 다 장료를 닮았다)

화풍 1층은 styles.json 의 portrait. 그리고 «정본 유형 밑그림» — 관모 · 나이가 같은 계열의
승인 초상(assets/portraits/source)을 img2img 로 넣어 계조 · 배경 · 관모 형태 · 붓질을 물려받는다.
얼굴은 낮은 strength(기본 0.25 = 10 스텝 중 2 스텝째부터)라 새로 그려진다.
씨앗은 이름 해시를 더해 인물마다 다르다 — 같은 씨앗 · 같은 밑그림이면 얼굴이 똑같이 나온다
(calib_02 에서 이유 · 순욱이 한 얼굴로 나온 것). 근거: reviews/2026-12-12_calib.md
"""
import json, re, sys, zlib
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
CH = ROOT / "assets/portraits/prompts/characters"
SRC = "art/factory/refs/portrait"   # 정본을 2:3 · 768×1152 로 맞춘 사본

def age_of(body):
    m = re.search(r"in his (twenties|thirties to forties|fifties|sixties|seventies|teens)", body)
    return {"teens": "young", "twenties": "young", "thirties to forties": "mid", "fifties": "old",
            "sixties": "old", "seventies": "old"}.get(m.group(1) if m else "", "mid")

# 관모 · 나이별 정본 묶음 — 같은 계열 안에서도 이름 해시로 돌려 써서 구도가 겹치지 않게
POOL = {
    "pheasant": ["마초", "손책", "여포"], "face": ["장비"],
    "helm_old": ["황충"], "helm": ["장료", "조운", "하후돈"],
    "jin_young": ["육손", "주유"], "jin_mid": ["사마의", "주유"], "jin_old": ["왕윤"],
    "crown": ["손권", "원소", "조조", "유비"], "lunjin": ["제갈량"], "turban": ["관우"],
    "cloth": ["곽가"], "bare": ["서저"],
}
h = lambda n: zlib.crc32(n.encode("utf-8"))

def ref_kind(body):
    age = age_of(body)
    w = (re.search(r"wearing ([^,]+)", body) or [None, ""])[1]
    if "pheasant" in w or "tribal headdress" in w: return "pheasant"
    if "face-guard" in w: return "face"
    if "war helmet" in w or "frontier cap" in w: return "helm_old" if age == "old" else "helm"
    if "jinxian" in w: return {"young": "jin_young", "mid": "jin_mid", "old": "jin_old"}[age]
    if "mianguan" in w or "emperor" in w: return "crown"
    if "lunjin" in w: return "lunjin"
    if "war-turban" in w: return "turban"
    if "head cloth" in w or "Daoist" in w: return "cloth"
    if "bare-headed" in w: return "bare"
    return "jin_mid"

def ref_for(body, name=""):
    pool = POOL[ref_kind(body)]
    return pool[h(name) % len(pool)]

if __name__ == "__main__":
    args = sys.argv[1:]
    out = args.pop(0)
    seeds, strength, steps, noref, extra, names, refs = [1, 2], 0.25, 10, False, {}, [], {}
    while args:
        t = args.pop(0)
        if t == "--seeds": seeds = [int(x) for x in args.pop(0).split(",")]
        elif t == "--strength": strength = float(args.pop(0))
        elif t == "--steps": steps = int(args.pop(0))
        elif t == "--noref": noref = True
        elif t == "--ref":
            k, v = args.pop(0).split("=", 1); refs[k] = v
        elif t == "--extra":
            k, v = args.pop(0).split("=", 1); extra[k] = v
        else: names.append(t)

    jobs = []
    for n in names:
        lines = [l.strip() for l in (CH / f"{n}.txt").read_text(encoding="utf-8").splitlines()]
        body = ", ".join(l for l in lines if l and not l.startswith("#"))
        if n in extra:
            body += ", " + extra[n]
        j = {"id": f"TK_PORTRAIT_{n}", "style": "portrait", "prompt": body,
             "w": 768, "h": 1152, "seeds": [h(n) % 9000 + x for x in seeds], "steps": steps,
             "out": f"art/factory/candidates/portrait/{n}"}
        if not noref:
            j["init"] = f"{SRC}/{refs.get(n) or ref_for(body, n)}.png"
            j["strength"] = strength
        jobs.append(j)
    Path(out).write_text(json.dumps(jobs, ensure_ascii=False, indent=1), encoding="utf-8")
    print(out, len(jobs), "jobs", {j["id"][12:]: Path(j.get("init", "-")).stem for j in jobs})
