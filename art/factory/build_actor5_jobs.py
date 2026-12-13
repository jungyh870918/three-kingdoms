"""무대 배우를 무대 카메라(35° 내려다봄)로 다시 굽는다 — 앞모습 · 뒷모습 (견본 018 기준의 깨끗한 반실사)

지금 배우(assets/art/cast)는 눈높이 정본에서 왔다 → 내려다보는 무대 위에서 각도가 안 맞는다(디렉터 지적).
  앞모습  F : 배우 그림 → art/tools/tilt_actor.py(위는 넓게 · 아래는 좁고 짧게) → actor5 img2img .66
             (.66 = 9 걸음 중 5 걸음을 밑그림에 묶는다 → 얼굴 · 옷 · 무기는 그대로, 각도 · 붓만 바뀐다)
  뒷모습  B : 좌우를 뒤집고 기울인 뒤 얼굴을 뒷머리 색으로 덮은 밑그림(art/tools/hide_face.py)
             → actor5_back img2img .22 — 덮지 않거나 .33 이상이면 모델이 앞모습을 놓지 않았다(2026-12-13 시험)
             뒷모습은 «왼쪽 위를 향한 3/4 뒤» — 무대 안쪽의 상대를 볼 때 js/ui.js 가 이 그림으로 바꾼다(견본 018 의 전령)
usage: python3 art/factory/build_actor5_jobs.py [KEY ...]   →  art/factory/jobs/actor5_all.json
  CAST_SRC=<폴더> 면 그 폴더의 KEY.webp 를 밑그림으로(아직 게임에 넣지 않은 새 배우), JOBS=<이름> 이면 jobs/<이름>.json 으로
  군주 31 (2026-12-13): CAST_SRC=art/scene_sketch/cast_lords JOBS=actor5_lords python3 … GONGSUNZAN …
"""
import json, os, re, subprocess, sys
from pathlib import Path
from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parents[2]
T = ROOT / "art/scene_sketch/actor_tilt"
CAST = ROOT / os.environ.get("CAST_SRC", "assets/art/cast")
OUT = "art/factory/candidates/actor5"

src = (ROOT / "art/factory/build_cast_jobs.py").read_text()
D = dict(re.findall(r"'([A-Z_]+)': \((?:'[^']*'|None), \"([^\"]+)\"\)", src))
ZG = ("Zhuge Liang, a calm young scholar strategist with a thin moustache and a small goatee, wearing a soft white silk "
      "scholar's cap with a hanging tail, layered ivory white robes with pale grey borders and long wide sleeves")
AIDE = ("a young court aide with his hair in a topknot and a small goatee, wearing layered slate grey-blue robes with "
        "dark borders and a brown sash")
D.update({
    "ZHUGELIANG": ZG + ", holding a white crane feather fan",
    "ZHUGELIANG@command": ZG + ", holding a white crane feather fan in one hand and stretching the other arm out with the palm up",
    "ZHUGELIANG@explain": ZG + ", holding a white crane feather fan at his chest and gesturing with the other open hand",
    "ZHUGELIANG@read": ZG + ", reading an open bamboo scroll held in both hands",
    "ZHUGELIANG@think": ZG + ", holding a white crane feather fan, one hand raised thoughtfully to his chin",
    "OFFICIAL": "a civil official with a thin moustache and short beard, wearing a black lacquered official's cap, layered "
                "muted slate grey-blue robes with dark woven borders and a black sash, hands folded together in front of him",
    "CAOCAO": "Cao Cao, a shrewd compact lord in his forties with a sharp upturned moustache and small chin beard, wearing a "
              "flat-topped black ceremonial crown with strings of jade beads and a deep red robe with a gold brocade collar and wide sleeves",
    "AIDE": AIDE + ", holding a bamboo scroll at his chest",
    "AIDE@present": AIDE + ", holding out a bamboo scroll with both hands",
    "MESSENGER": "a young messenger with a brown cloth headband, wearing a short brown tunic with a dark sash, dark trousers "
                 "bound with leg wraps and straw sandals",
    "SOLDIER": "a Han dynasty foot soldier with a short moustache, wearing an iron helmet and dark iron lamellar armour over "
               "a khaki-green tunic, dark trousers with leg wraps",
    "VILLAGE_ELDER": "an old village elder with white hair in a topknot and a long white beard, wearing a plain grey-brown "
                     "hemp robe tied with a rope belt, leaning on a gnarled wooden staff",
})
FRONT_TAIL = ", body turned three-quarters toward the right"
# 뒷모습을 굽지 않는 것 — 단역 전용(무대 가장자리에 서서 바라보기를 하지 않는다) · 무릎 꿇은 자세
NO_BACK = {"GUARD_HALBERD", "GUARD_SPEAR", "ARCHER", "KNEEL_OFFICIAL"}
FACEW = r"(?:face|eyes|earlobes|beard|moustache|goatee|jaw|scowl|clean-shaven|no beard)"
KEEP = re.compile(r"\b(?:wearing|holding|hair|helmet|crown|cap|robe|armour|headdress|leaning|hands)\b")


def back_desc(d):
    """얼굴 묘사는 빼고(뒤에서는 안 보인다 — 적어 두면 모델이 얼굴을 그리려 돌아선다) «뒤에서 본» 을 붙인다.
    쉼표로 나눈 조각마다: 얼굴만 말하는 조각은 버리고, 머리 · 옷과 섞인 조각은 얼굴 구절만 걷는다"""
    out = []
    for part in d.split(", "):
        if re.search(rf"\b{FACEW}\b", part) and not KEEP.search(part):
            if re.match(r"^(?:a|an) ", part) and not out[1:]:          # «a gentle lord with a kind face» — 사람 말은 남긴다
                part = re.sub(rf"\s*\bwith\b.*$", "", part)
            else:
                continue
        part = re.sub(rf"\bwith (?:a |an )?[\w\s-]*?\b{FACEW}\b and ", "with ", part)
        part = re.sub(rf"\s*\b(?:with|and) (?:a |an )?[\w\s-]*?\b{FACEW}\b[\w\s-]*?(?=$| wearing)", "", part)
        if part.strip(): out.append(part.strip())
    head, rest = out[0], out[1:]
    return ", ".join([f"{head} seen from behind", *rest])


def uv(*args):
    subprocess.run(["uv", "run", "-q", *map(str, args)], cwd=ROOT, check=True, capture_output=True)


def main():
    keys = sys.argv[1:] or sorted(p.stem for p in CAST.glob("*.webp"))
    (T / "src").mkdir(parents=True, exist_ok=True)
    jobs = []
    for k in keys:
        assert k in D, f"{k}: 설명글이 없다"
        im = Image.open(CAST / f"{k}.webp").convert("RGBA")
        bg = Image.new("RGB", im.size, (0, 0, 0)); bg.paste(im, (0, 0), im)
        s, m = T / "src" / f"{k}.png", T / "src" / f"{k}_m.png"
        bg.save(s); ImageOps.mirror(bg).save(m)
        uv("art/tools/tilt_actor.py", s, T / f"F_{k}.png")
        jobs.append({"id": f"TK_ACT5_F_{k}", "style": "actor5", "prompt": D[k] + FRONT_TAIL, "w": 736, "h": 1104,
                     "seeds": [1], "steps": 9, "init": f"art/scene_sketch/actor_tilt/F_{k}.png", "strength": .66, "out": OUT})
        if "@" in k or k in NO_BACK:
            continue
        uv("art/tools/tilt_actor.py", m, T / f"B_{k}.png")
        uv("art/tools/hide_face.py", T / f"B_{k}.png", T / f"B2_{k}.png",
           *(["--beard", "1.4"] if re.search(r"long (?:flowing |white )?beard", D[k]) else []))
        jobs.append({"id": f"TK_ACT5_B_{k}", "style": "actor5_back", "prompt": back_desc(D[k]), "w": 736, "h": 1104,
                     "seeds": [int(x) for x in os.environ.get("BACK_SEEDS", "1,2").split(",")], "steps": 9, "init": f"art/scene_sketch/actor_tilt/B2_{k}.png", "strength": .22, "out": OUT})
        print(k, "앞 · 뒤", flush=True)
    out = ROOT / f"art/factory/jobs/{os.environ.get('JOBS', 'actor5_all')}.json"
    json.dump(jobs, open(out, "w"), ensure_ascii=False, indent=1)
    print(out, len(jobs), "jobs", sum(len(j["seeds"]) for j in jobs), "images")


if __name__ == "__main__":
    main()
