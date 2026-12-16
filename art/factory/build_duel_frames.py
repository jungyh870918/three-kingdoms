"""일기토 필살기 — 낮은 프레임 먹 펜화 키 프레임 일감 (2026-12-16 3차)

  python3 art/factory/build_duel_frames.py OUT.json 1 [이름 …]           첫 장(준비) — 참조: 초상 (+ 정본 전신)
  python3 art/factory/build_duel_frames.py OUT.json 2 [이름 …]           둘째 장(일격) — 참조: 첫 장과 같다(첫 장을 넣으면 베낀다)
  옵션 --seeds=1,2

사용자 지시(2026-12-16): «RPG 필살기처럼 하지 말고, 유명한 에피소드를 억지로 붙이지 말고, 삼국지 6 처럼
낮은 프레임으로 흑백화가 순식간에 움직이며 필살기를 보여주고 끝. 설정은 빼고 얼굴 · 눈에 띄는 투구 · 상징적인
무기만. 전신을 다 담지 말고 연출에 필요한 부분만 — 허벅지부터 상반신, 말 탄 채 활을 겨누는 것 같은.»
→ 장수마다 키 프레임 둘(준비 → 일격) + 둘째 장을 번지게 한 잔상 장. 배경 없음, 맨 종이에 속도선만.
그림은 우리 것: 얼굴은 대화 초상(그림 1)을 따른다. 다른 게임의 그림은 참조로 넣지 않는다.
FLUX.2 는 부정문을 따르지 않는다 — 원하는 것만 적는다.
"""
import json, sys, os

STYLE = (
    "Drawn as a fast, loose black ink pen sketch, like an animator's key drawing for a single frame of a fight: "
    "confident scratchy contour lines, quick cross-hatching in the shadows, bold dry-brush speed lines sweeping across "
    "the paper around the figure to show violent motion. Black ink only on plain warm grey-brown toned paper. "
    "The face is drawn realistically and is clearly the same man as in the portrait in image 1. "
    "The background is bare toned paper filled only with sweeping ink speed lines. Monochrome."
)
HEAD = "A wide horizontal panel, one frame of a short hand-drawn special-attack animation in a serious historical war game. "

CAST = {'여포': 'LUBU', '장비': 'ZHANGFEI', '관우': 'GUANYU', '마초': 'MACHAO', '조운': 'ZHAOYUN', '손책': 'SUNCE',
        '손견': 'SUNJIAN', '맹획': 'MENGHUO', '마등': 'MATENG'}
KEY = {'관우': 'GUANYU', '장비': 'ZHANGFEI', '조운': 'ZHAOYUN', '여포': 'LUBU', '태사자': 'TAISHICI'}

# 장수 → (차림 · 무기 한 줄, 첫 장(준비), 둘째 장(일격), 무기 갈래)
ROSTER = {
    '관우': ("long flowing black beard, green headscarf, lamellar armour, a long glaive with a broad curved crescent blade",
            "Seen from the thighs up, he raises the long crescent-bladed glaive high behind his head with both hands, ready to strike, eyes fixed hard on the viewer.",
            "Seen from the thighs up, mid-strike: the glaive whips down in one huge diagonal sweep across the whole panel, the crescent blade low at the left, his body twisted hard into the blow, beard and headscarf tails flying.",
            'sweep'),
    '장비': ("bristling black beard, iron helmet, heavy armour, a long spear with a wavy serpent-shaped blade",
            "Upper body only: roaring with his mouth wide open, the serpent spear gripped across his chest in both fists.",
            "Upper body, mid-strike: he drives the serpent spear straight at the viewer, the wavy spearhead huge and foreshortened in the foreground, his roaring face just behind it.",
            'thrust'),
    '조운': ("helmet with a white plume, scale armour with a white scarf, a long spear",
            "Seen from the thighs up, he holds the long spear diagonally across his body on guard, calm and resolute.",
            "Seen from the thighs up, mid-strike: he lunges forward and thrusts the spear in a long low diagonal toward the lower left, arms fully extended, white plume and scarf streaming behind.",
            'thrust'),
    '여포': ("helmet with two very long pheasant tail feathers, ornate lamellar armour, a long halberd whose head is a straight spear point with one crescent-moon blade fixed to its side",
            "Upper body: he lifts the halberd overhead in both hands, the two pheasant feathers arching back, a cold arrogant glare.",
            "Upper body, mid-strike: he brings the halberd down in a crushing diagonal cleave toward the lower left, arms fully extended, the feathers whipping, the crescent blade flashing.",
            'sweep'),
    '태사자': ("iron helmet, scale armour, a heavy war bow",
             "On horseback, seen from the horse's head and the rider's waist up: he draws the heavy war bow to full draw, aiming ahead.",
             "Close-up of his face and the bow at the instant of release: the arrow just leaving the string toward the left, the bowstring blurred, his eyes narrowed.",
             'arrow'),
}
# 잔상(셋째 장)은 생성하지 않는다 — 글로 «속도선만» 이라 해도 FLUX 가 사람을 그려 넣는다(2026-12-16).
# 둘째 장을 무기 방향으로 번지게 해 내보낼 때 만든다(art/tools/duel_export.py smear).


def job(name, frame, seeds):
    look, f1, f2, _ = ROSTER[name]
    k = KEY[name]
    refs = [f"assets/art/portraits/{name}.webp"]
    if frame == 1:
        if name in CAST: refs.append(f"assets/art/cast/{CAST[name]}.webp")
        who = "The general from images 1 and 2" if name in CAST else "The general from image 1"
        prompt = HEAD + f"{who} ({look}). {f1} " + STYLE
    else:
        # 첫 장을 참조로 넣으면 FLUX.2 가 그 장을 거의 그대로 베낀다(2026-12-16, 다섯 장 모두) — 첫 장과 같은 참조 · 같은 결 글로만
        if name in CAST: refs.append(f"assets/art/cast/{CAST[name]}.webp")
        who = "The general from images 1 and 2" if name in CAST else "The general from image 1"
        prompt = HEAD + f"{who} ({look}). {f2} " + STYLE
    return {"id": f"TK_DUEL4_{k}_{frame}", "prompt": prompt, "refs": refs, "w": 1536, "h": 640, "seeds": seeds,
            "out": "art/factory/candidates/duel4"}


if __name__ == '__main__':
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    seeds = [1]
    for a in sys.argv[1:]:
        if a.startswith('--seeds='): seeds = [int(x) for x in a[8:].split(',')]
    out, what, names = args[0], args[1], args[2:] or list(ROSTER)
    jobs = [job(n, int(what), seeds) for n in names]
    json.dump(jobs, open(out, 'w'), ensure_ascii=False, indent=1)
    print(len(jobs), 'jobs →', out)
