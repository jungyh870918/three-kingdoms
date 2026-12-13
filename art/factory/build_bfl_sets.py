"""BFL 무대 일감 만들기 — 견본 018 기준 (깨끗한 반실사, 낡은 종이 느낌 없음)

  python3 art/factory/build_bfl_sets.py OUT.json [무대 ...] [--seeds=1,2] [--only018 | --ab]

그림 1 = 지금 무대 그림(assets/art/sets) — 무대 틀 카메라(35° 내려다봄 · 45° 돌림)와 자리가
  여기에 묶여 있어서(js/theater.js) 구도는 이 그림에서 한 치도 옮기지 않는다.
그림 2 = 견본 018 의 무대 부분(art/scene_sketch/ref/event018_stage.png) — 재질 · 빛의 기준.
그림 3 = 안이면 전략실 004, 밖이면 군영 002 — 같은 손의 다른 무대.
"""
import json, sys

ROOT = "/Users/daniel/Desktop/Projects/three-kingdoms"
ARC = "art/chatgpt-archive"
E018 = "art/scene_sketch/ref/event018_stage.png"
ROOM = f"{ARC}/TK_STAGE_STRATEGY_ROOM_001_CANDIDATE_A_review/images/004.png"
CAMP = f"{ARC}/TK_STAGE_LIBRARY_MASTER_INTEGRATION_HANDOFF/images/002.png"
INSIDE = {"COUNCIL", "THRONE", "CAMP", "BANQUET", "CHAMBER", "STUDY", "PRISON", "SHRINE"}

# 둘째 판(bfl2)은 «낡은 그림 · 종이 결 · 얼룩 · 세피아» 를 «하지 말라» 고 적었는데, 그 낱말들이 도리어
# 그 느낌을 불렀다(FLUX.2 는 부정문을 따르지 않는다). 셋째 판부터는 원하는 것만 적는다.
TEMPLATE = (
    "Repaint image 1 as a finished scene: keep its exact camera angle, framing and perspective, and every wall, "
    "pillar, piece of furniture, doorway and the open floor in exactly the same place and size. "
    "Match the look of {style} exactly: a pristine, polished, semi-realistic digital painting for a premium "
    "historical strategy game — clean smooth brushwork, crisp sharp edges, spotless well-kept surfaces, gleaming "
    "lacquer, polished floorboards and smooth stone, clear natural colours with deep blacks and bright highlights, "
    "warm golden candle light balanced by cool blue-grey daylight. Paint {desc}. "
    "{pin}The open floor in the middle stays clear. The place is empty of people. Clean image without any lettering."
)
# 바깥 무대 — 촛불 · 마루 · 옻칠 대신 햇빛 · 흙 · 풀
OUTDOOR = (
    "Repaint image 1 as a finished scene: keep its exact camera angle, framing and perspective, and every wall, "
    "building, tree, rock, fence and the open ground in exactly the same place and size. "
    "Match the look of {style} exactly: a pristine, polished, semi-realistic digital painting for a premium "
    "historical strategy game — clean smooth brushwork, crisp sharp edges, well-kept surfaces, fresh lively "
    "foliage, clear natural colours with deep shadows and bright highlights, soft warm sunlight with cool blue "
    "sky light. Paint {desc}. "
    "{pin}The open ground in the middle stays clear. The place is empty of people. Clean image without any lettering."
)
# 큰 덩이가 자꾸 움직이는 무대는 자리를 말로 못 박는다 (3차 THRONE: 단이 왼쪽 초상 뒤로 밀려 가려졌다)
PIN = {
    "THRONE": "The stepped dais with the throne stands at the top of the picture just left of the middle, exactly "
              "where image 1 has it, fully in view. ",
    # 4차: 들판 · 관문은 하늘과 지평선이 보이는 낮은 눈높이로 바뀌었다 — 무대 틀은 35° 정사영이라 하늘이 없다
    "FIELD": "Seen from high above at exactly the same steep downward angle as image 1: the ground fills the whole "
             "picture right up to the top edge, the tree line runs along the top edge, and no sky is visible. ",
    "PASS": "Seen from high above at exactly the same steep downward angle as image 1: the ground, the cliffs and the "
            "gate building fill the whole picture right up to the top edge, and no sky is visible. ",
}
# 무대 글이 구도와 어긋나는 곳 — 4차 THRONE 은 «far left corner» 라는 글 때문에 단이 왼쪽 초상 뒤로 밀렸다
DESC = {
    "THRONE": "the great audience hall of a Han dynasty palace: at the back, a little left of the middle, a raised "
              "three-step stone dais holding a gilded throne under a lacquered canopy, a tall red and gold folding "
              "screen against the right wall, massive red lacquered pillars on carved stone bases at the edges of the "
              "hall, a long red carpet across the open polished stone floor, tall bronze lamps with flames, hanging silk banners",
}


# 무대 글(_sets_prompts.json)은 로컬 공장 때 쓴 것 — «닳은 · 비바람 맞은» 같은 낱말이 낡은 결을 부른다
CLEAN = [("worn dirt track", "dirt track"), ("worn hide rug", "hide rug"), ("worn ", ""), ("weathered ", ""),
         ("damp rough stone walls", "solid stone walls"), ("rough earth road", "packed earth road")]


def job(key, desc, seeds, only018=False, tag="BFL3"):
    desc = DESC.get(key, desc)
    for a, b in CLEAN:
        desc = desc.replace(a, b)
    third = ROOM if key in INSIDE else CAMP
    refs = [f"assets/art/sets/{key}.webp", E018] + ([] if only018 else [third])
    style = "image 2 (ignore the people in it)" if only018 else "images 2 and 3 (ignore the people in image 2)"
    return {
        "id": f"TK_{tag}_{key}" + ("_E" if only018 else ""),
        "prompt": (TEMPLATE if key in INSIDE else OUTDOOR).format(desc=desc, style=style, pin=PIN.get(key, "")),
        "refs": refs,
        "w": 1664, "h": 1040, "seeds": seeds,
        "out": "art/factory/candidates/bfl3",
    }


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    seeds = [1, 2]
    for a in sys.argv[1:]:
        if a.startswith("--seeds="):
            seeds = [int(s) for s in a.split("=", 1)[1].split(",")]
    out, keys = args[0], args[1:]
    descs = json.load(open(f"{ROOT}/art/factory/jobs/_sets_prompts.json"))
    keys = keys or list(descs)
    only = "--only018" in sys.argv
    both = "--ab" in sys.argv                      # 견본 둘 · 018 하나를 나란히
    jobs = [j for k in keys for j in ([job(k, descs[k], seeds), job(k, descs[k], seeds, True)] if both
                                      else [job(k, descs[k], seeds, only)])]
    json.dump(jobs, open(out, "w"), ensure_ascii=False, indent=1)
    print(out, len(jobs), "jobs ×", len(seeds), "seeds =", len(jobs) * len(seeds), "images")


if __name__ == "__main__":
    main()
