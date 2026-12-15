"""BFL 성 안(城內) 일감 — 블렌더 밑그림 위에 견본 018 결로 다시 그린다

  python3 art/factory/build_bfl_city.py OUT.json [PLAIN ...] [--seeds=1,2,3] [--tag=CITY1]
  uv run art/tools/bfl_flux2.py OUT.json

그림 1 = 밑그림(art/city/clay/<성>.png) — 건물마다 누를 자리가 이 그림의 투영(<성>.json)에 묶여 있어서
  구도는 한 치도 옮기지 않는다.
그림 2 = 서막 p194 (평야 · 논밭 · 먼 성, 낮빛) · 그림 3 = 서막 p207 (내려다본 고을 · 성벽 · 물길)
  — 둘 다 018 결로 통과한 바깥 그림. 재질 · 빛 · 붓의 기준.
FLUX.2 는 부정문을 따르지 않는다 — 원하는 것만 적는다 (build_bfl_sets.py 참고).

강변성 · 산성(2026-12-16) — 평야성과 같은 길: 그림 1 = 그 성의 블렌더 밑그림(처음부터 다가간 구도,
  city_blockout.py RIVER · MOUNT), 그림 2 · 3 = 같은 서막 두 장(결을 평야성과 맞춘다).
  ✗ 통과한 평야성 그림을 그림 1 로 «같은 연작» 이라 했더니(CITY2 s1, 24 크레딧) 두 장 모두 평야성을 거의
    그대로 베꼈다 — 끝난 그림을 참조 1 로 주면 FLUX.2 는 그 그림을 다시 그린다. 다시 쓰지 않는다.
  누를 자리는 이번에도 다 그린 뒤 손으로 잡는다.
"""
import json, sys

REFS = ["assets/art/prologue/p194.webp", "assets/art/prologue/p207.webp"]

LOOK = (
    "Match the look of images 2 and 3 exactly (ignore the people in the foreground of image 2): a pristine, "
    "polished, semi-realistic digital painting for a premium historical strategy game — clean smooth brushwork "
    "with rich painterly detail, crisp sharp edges, clear natural colours with deep shadows and bright highlights, "
    "soft warm morning sunlight from the upper left with cool blue-grey shadows, a gentle atmospheric haze toward "
    "the top of the picture."
)
KEEP = (
    "Repaint image 1 as a finished painting: keep its exact camera angle, framing and perspective, and every "
    "wall, gate tower, building, compound, street, field, tree, river and moat in exactly the same place and size. "
    "Seen from high above at exactly the same downward angle as image 1: the land fills the whole picture right up "
    "to the top edge, and no sky is visible. "
)
DESC = {
    "PLAIN": (
        "Paint a bird's-eye view of a walled Han dynasty city on the North China plain on a late spring morning. "
        "Tall rammed-earth city walls with crenellated parapets and corner towers; red-lacquered two-storey gate "
        "towers with dark grey tiled roofs; a moat with stone bridges. At the top centre the magistrate's yamen: a "
        "walled courtyard with a grand double-eaved hall of red pillars on a stone terrace, side halls and pine trees. "
        "Top left, the barracks: a wide drill ground with blocks of drilling soldiers, tall coloured banners, weapon "
        "racks, archery targets and long barrack halls. Top right, the granary yard: large storehouses on stone "
        "platforms and round granaries with conical thatched roofs. In the middle, a drum tower on a rammed-earth base "
        "over the crossroads. Right of centre, a busy market square with colourful cloth awnings, stalls, baskets and "
        "crowds of shoppers. Left, a workshop yard with brick kilns, chimneys with thin smoke, stacked timber and a "
        "forge. Near the south gate, a two-storey tavern with a red cloth banner on a tall pole and an inn courtyard. "
        "Near the east gate, a post station with horses and carts. Everywhere else, dense neighbourhoods of courtyard "
        "houses with grey tiled roofs, whitewashed walls and trees in the yards, packed-earth streets with townspeople, "
        "ox carts and porters. Outside the walls: a patchwork of green and golden wheat and millet fields with "
        "farmhouses and field paths in the foreground; on the left a river with a long willow-lined embankment, a "
        "small sluice gate and boats; dense forest, a few thatched hamlets and soft green hills along the top."
    ),
    # CITY3 s1 의 글은 그 그림의 .json 에 — 곳간이 위 양쪽을 다 먹고, 저자 · 민가 · 조선장 · 다랑이가 빠져
    # 요새처럼 나왔다. CITY4 는 «사람 사는 고을» 을 앞세우고 곳간은 한 구석, 조선장은 강 둑 위로 옮겼다.
    "RIVER": (
        "Paint a bird's-eye view of a walled Han dynasty river port city in the lush Yangtze valley on a late spring "
        "morning, a lively town packed with houses and people. Across the bottom quarter of the picture flows a broad, "
        "calm blue-green river. Along it runs the city's river wall: a massive stone-faced embankment with crenellated "
        "parapets, and in front of it a long stone quay. At the bottom centre a great water gate: a red-lacquered "
        "two-storey gate tower with a wide stone stairway down to the water. On the quay in the bottom left, a "
        "shipyard: a half-built wooden warship on a timber slipway sloping into the river, stacked logs, carpenters and "
        "a forge with thin smoke. Next to the water gate, a ferry landing with a roofed pavilion on a wooden pier, "
        "saddled horses and a ferry boat. On the river in the bottom right, tall multi-deck tower ships with red "
        "railings and sailing junks with brown sails moored at long wooden piers, and small fishing boats. Inside the "
        "walls: at the top centre the governor's yamen, a walled courtyard with a grand double-eaved hall of red "
        "pillars on a stone terrace, side halls and camphor trees. Top left, the barracks: a drill ground with blocks "
        "of drilling soldiers, tall coloured banners, weapon racks and barrack halls. In the top right corner, a "
        "compact granary yard with a few round thatched granaries and storehouses. In the middle, a drum tower on a "
        "stone base over the crossroads. Right of centre, a lively market: rows of shops under colourful red, blue and "
        "yellow cloth awnings, stalls piled with fish, silk bolts and pottery, and dense crowds of townspeople. Left of "
        "centre, near the water gate, a two-storey tavern with a red cloth banner on a tall pole. All the rest of the "
        "city is dense neighbourhoods of southern houses with whitewashed walls and dark grey tiled roofs, small "
        "courtyards, bamboo and willows, cut by narrow canals with arched stone bridges and boats. Along the top, "
        "beyond the far wall, bright green flooded rice paddies in neat squares and bamboo groves."
    ),
    "MOUNT": (
        "Paint a bird's-eye view of a walled Han dynasty mountain town in the green mountains of Shu on a late spring "
        "morning, built in terraces up a steep hillside that faces the viewer, a lively town packed with houses and "
        "people. Terraced levels are held up by tall dry-stone retaining walls and linked by steep stone stairways. "
        "The city wall of grey fieldstone has crenellated parapets and square watchtowers. At the bottom centre, the "
        "main gate: a red-lacquered two-storey gate tower in the stone wall, reached by a stone stairway and a road "
        "from the valley. Highest of all, at the top centre, the governor's yamen: a grand double-eaved hall of red "
        "pillars on a tall stone platform with a long stairway, old pines and cypresses. Top left, the barracks: a "
        "stone-paved drill ground with blocks of drilling soldiers, tall coloured banners and barrack halls. Top right, "
        "the granary: round granaries with thatched roofs and stone storehouses on a terrace. In the middle, a drum "
        "tower on a stone base above the main stairway. The two middle terraces are a lively town: on the right a long "
        "market street with colourful red, blue and yellow cloth awnings, stalls of tea, salt and herbs, pack mules "
        "and dense crowds; everywhere else rows of houses with dark grey tiled roofs and earthen walls stacked up the "
        "slope, small yards with bamboo. On the lowest terrace, left of the gate, a workshop yard with a forge, "
        "charcoal kilns with thin smoke and stacked timber; right of the gate, a two-storey tavern with a red cloth "
        "banner on a tall pole. Outside the wall at the bottom left, a post station with horses and a mule caravan "
        "beside the road. On the right, a mountain stream tumbles down a rocky gully beside the wall in small "
        "waterfalls with stone weirs and bridges. At the bottom right, beside the stream, green terraced rice fields "
        "in curving steps with farmers. Steep green forested mountain slopes with drifting mist fill the very top of "
        "the picture, right up to the top edge."
    ),
}



def job(kind, seeds, tag):
    return {
        "id": f"TK_{tag}_{kind}",
        "prompt": KEEP + LOOK + " " + DESC[kind] + " Clean image without any lettering.",
        "refs": [f"art/city/clay/{kind}.png"] + REFS,
        "w": 2560, "h": 1440, "seeds": seeds,
        "out": "art/factory/candidates/city",
    }


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    seeds, tag = [1, 2, 3], "CITY1"
    for a in sys.argv[1:]:
        if a.startswith("--seeds="): seeds = [int(s) for s in a.split("=", 1)[1].split(",")]
        if a.startswith("--tag="): tag = a.split("=", 1)[1]
    out, kinds = args[0], args[1:] or ["PLAIN"]
    jobs = [job(k, seeds, tag) for k in kinds]
    json.dump(jobs, open(out, "w"), ensure_ascii=False, indent=1)
    print(out, len(jobs), "jobs ×", len(seeds), "seeds =", len(jobs) * len(seeds), "images")


if __name__ == "__main__":
    main()
