"""시나리오 서막 16 — 군주를 고르고 시작할 때 맨 먼저 펼쳐지는 «그 해의 천하» (js/openings.js)

명장면(build_bfl_keyscenes.py)과 같은 화풍 · 같은 머리말(견본 018). 서막은 «시대의 풍경» 이라
이름 있는 인물을 가까이 세우지 않는다 — 군세 · 도성 · 산하를 넓게, 사람은 멀리 작게.
명장면과 겹치지 않게 그 사건의 «직전» 이나 «바깥» 을 그린다(적벽은 불 붙기 전, 이릉은 불 붙기 전의 영채).
1차(bfl_prologue_01) 교훈: «broken palace columns» → 그리스식 돌기둥, «ridge shaped like a sleeping dragon» → 진짜 용.
  폐허는 «목조 전각 · 붉은 칠 나무 기둥 · 기와» 로, 비유는 글로 쓰지 않는다. 견본 018 의 제갈량이 끌려 들어온 폭이 있다(208 · 215 · 221).

usage: python3 art/factory/build_bfl_prologues.py OUT.json [p184,p190…] [--seeds=1,2]
"""
import json, sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_bfl_keyscenes import STYLE, TAIL, E018  # noqa: E402

OUT = "art/factory/candidates/prologue"

P = {
    "p184": "The Yellow Turban uprising, spring of 184. Sweeping high aerial view over the wide North China plain "
            "under a stormy ochre-gold sky: an immense river of peasant rebels, every head bound with a yellow cloth "
            "band, streams across fields of young green wheat toward a walled Han county town whose gate tower is "
            "burning; they raise hoes, pitchforks, bamboo spears and plain yellow banners. On a low rise in the "
            "foreground a Daoist altar of piled earth sends up thick incense smoke. On a far ridge a thin line of "
            "imperial cavalry in red waits. Wind, dust and smoke: a dynasty cracking open.",
    "p190": "The great alliance against the tyrant, winter of 190. High wide shot at dawn over the frozen plain: the "
            "camps of many lords spread to the horizon, thousands of tents in clusters, each camp flying plain "
            "banners of its own colour — crimson, navy, green, black, white. At the centre a tall three-tiered earthen "
            "altar where the oath is sworn, ranks of armoured soldiers drawn up around it, cooking fires smoking and "
            "breath steaming in the cold, a thin layer of snow on the ground. Low golden sunrise from the right, long "
            "blue shadows.",
    "p192": "Chang'an, summer of 192, after the tyrant's fall. Wide view from a high palace terrace over the great walled "
            "capital at sunset: columns of black smoke rise from burning palace halls and ward walls, while fierce "
            "western cavalry in fur and lamellar armour ride through the wide avenues beside carts piled with looted "
            "silk and bronze. In the foreground on the terrace, overturned bronze ritual vessels and a fallen silk "
            "canopy. A blood-red sky glowing through the smoke.",
    "p194": "The age of rival warlords, summer of 194. Epic wide landscape of the Central Plains seen from a hilltop: "
            "several armies under plain banners of different colours — red, blue, green — march along dusty roads in "
            "different directions across a patchwork of fields; a burned village smokes in the middle ground; a walled "
            "city on a river in the distance has shut its gates; crows circle above. Bright hard summer daylight, "
            "towering white clouds. A divided land.",
    "p196": "Autumn of 196: the young Han emperor returns to the ruined capital Luoyang. Wide shot: a small, battered "
            "imperial procession — a worn carriage with a faded yellow canopy, a few ragged court officials on foot "
            "and thin weary guards — passes through the ruins of a Chinese palace city overgrown with tall autumn grass: "
            "collapsed timber halls with curved tiled roofs, charred red-lacquered wooden pillars, broken rammed-earth "
            "walls and scattered roof tiles. "
            "On the low hill ahead a disciplined army in red armour stands in perfect ranks under plain red banners, "
            "its cavalry riding down to escort the carriage. Soft golden afternoon light, falling yellow leaves.",
    "p198": "The far north, late autumn of 198: the fortress of Yijing. A colossal fortress of many concentric earthen "
            "walls and water-filled moats rising in the centre to a tall stepped earthen tower, standing on a cold "
            "open plain. Around it the vast siege army of the besieger in dark blue: rows of tents, wooden siege "
            "towers, soldiers digging tunnels. In the foreground a troop of horsemen on white horses in silver armour "
            "rides out through a gate. Pale cold sky, the first snow on the ground, smoke from campfires.",
    "p200": "The Battle of Guandu, late winter of 200. High wide shot over the flat Yellow River plain: on the left an "
            "endless host in dark blue with wooden siege towers and tall earthen mounds from which archers shoot; on "
            "the right a smaller, tightly fortified camp in red behind deep trenches, palisades and stone-throwing "
            "catapults. Volleys of arrows arc across the grey sky between them; the river glints in the distance. "
            "Cold steel-grey light with one shaft of sun breaking through.",
    "p207": "Jingzhou, the first spring of 207. A serene, majestic landscape: misty green mountains of Longzhong, one "
            "long, low wooded ridge stretching through the clouds; terraced fields, bamboo groves and a "
            "winding river with a small ferry; far below, the walled city of Xiangyang beside the broad Han river. A "
            "lone scholar in white robes stands tiny on a rock above the mist, gazing out over the land. Soft dawn "
            "light breaking through the clouds, white plum blossoms in the foreground.",
    "p208": "The eve of the Battle of Red Cliffs, autumn of 208. Vast wide shot across the broad Yangtze: the northern "
            "armada of a thousand warships chained together in great blocks, tall multi-storey tower ships with "
            "furled sails, fills the water as far as the eye can see beneath sheer red-brown cliffs. Across the river "
            "a smaller southern fleet waits along the shore. Mist on the water, an ominous calm, a south-east wind "
            "just beginning to stir the pennants. Moody evening light, the sky glowing orange low over the far bank.",
    "p211": "Summer of 211, Tong Pass. A wide dramatic view down a sunlit loess valley toward a fortified mountain pass: "
            "tens of thousands of western cavalry charge across the yellow plain raising an enormous cloud of dust, "
            "riders in silver and white armour with long spears and white banners streaming; the defenders' walls and "
            "watchtowers stand high on the cliffs of the pass. Harsh bright sunlight and long trails of dust.",
    "p215": "Hanzhong, winter of 215. Dramatic mountain landscape: sheer cliffs with wooden plank roads clinging to the "
            "rock faces above a deep river gorge; the walled town of Hanzhong in a valley basin far below; two armies "
            "camped on opposing snowy ridges, their campfires glowing; mist pouring through the gorges. Cold blue "
            "morning light with sunlight just striking the peaks.",
    "p219": "Summer of 219, the founding of the Kingdom of Hanzhong. A grand ceremony on a broad terraced earthen altar "
            "under a clear sky: thousands of soldiers in green and red armour in perfect ranks, officials in black "
            "caps kneeling in rows up the steps, tall plain banners of crimson and green, bronze cauldrons smoking with "
            "incense. At the very top, a small distant figure of a lord in a black crown and golden robe raising his "
            "hands to heaven. Wide and majestic, bright summer light, green mountains behind.",
    "p221": "Summer of 221, the Yiling campaign. A long chain of army camps stretches for miles along the forested banks "
            "of the Yangtze through steep green gorges: hundreds of tents and wooden palisades nestled in dense summer "
            "woods, white mourning banners hanging still in the windless heat, river boats moored along the bank, "
            "haze in the gorge. Humid hazy sunlight, a heavy, oppressive stillness before a storm.",
    "p227": "Spring of 227, the northern expedition sets out. Wide shot outside the great gate of Chengdu at sunrise: the "
            "army in long disciplined columns with spears, crossbows and supply carts marches north along a road lined "
            "with blossoming trees toward the misty blue mountains on the horizon, under plain crimson banners. At the "
            "head of the column rides a small four-wheeled carriage carrying a strategist in white robes. Townspeople "
            "line the road to watch. Fresh golden morning light.",
    "p240": "The western frontier, winter of 240. A high cold plateau of golden winter grass under a vast sky, snowy "
            "mountains on the horizon; a long army column under crimson banners crosses a frozen stream, cavalry in "
            "front, while on a distant ridge an enemy stone fortress flies black banners. Wind combing the grass; low "
            "pale winter sunlight, clouds racing.",
    "p255": "Luoyang in 255, the Sima clan holds the court. Wide shot at night in light rain: the great stone steps of "
            "the imperial palace hall lined on both sides by ranks of black-armoured guards holding halberds and "
            "lanterns; at the top the vast dark hall doors stand half open with a warm glow inside; the long courtyard "
            "wet and mirroring the lantern light. Heavy clouds, cold rain, the stifling mood of power seized.",
}


def job(key, seeds):
    return {"id": f"TK_PRO_{key}", "prompt": f"{STYLE} {P[key]} {TAIL}", "refs": [E018],
            "w": 1664, "h": 1040, "seeds": seeds, "out": OUT}


if __name__ == "__main__":
    out = sys.argv[1]
    keys = [a for a in sys.argv[2:] if not a.startswith("--")]
    keys = keys[0].split(",") if keys else list(P)
    seeds = [1, 2]
    for a in sys.argv[2:]:
        if a.startswith("--seeds="):
            seeds = [int(s) for s in a.split("=", 1)[1].split(",")]
    jobs = [job(k, seeds) for k in keys]
    Path(out).write_text(json.dumps(jobs, ensure_ascii=False, indent=1))
    print(out, len(jobs), "jobs", sum(len(j["seeds"]) for j in jobs), "images")
