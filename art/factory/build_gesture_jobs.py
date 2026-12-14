"""이벤트 대사 몸짓(주먹 · 무릎 · 지시) · 옥좌에 앉은 군주 · 옥좌 무대 병풍 — BFL FLUX.2 [pro] 작업 목록.

몸짓은 두 장이다: 2 = 동작이 끝난 모습, 1 = 그 사이. 2 를 먼저 그리고(참조: 지금 배우 그림),
고른 2 를 두 번째 참조로 붙여 1 을 그린다 — 같은 사람 · 같은 옷 · 같은 크기를 묶어 두려고.
참조 배우 그림은 검은 바탕 832×1248 에 같은 축척(키 1080 px, 발 1180)으로 깔아 보낸다 — 결과도 같은 축척이면
내보낼 때 castMeta.s(기본 몸 대비 키)를 그대로 잴 수 있다.

usage: python3 art/factory/build_gesture_jobs.py 1            → jobs/gesture_r1.json (2 · 뒤 무릎 2 · 앉은 군주 · 병풍)
       python3 art/factory/build_gesture_jobs.py 2 PICKS.json → jobs/gesture_r2.json (1, PICKS = {"GUANYU@order2": "경로", …})
"""
import json, sys
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
J = ROOT / 'art/factory/jobs'; REF = ROOT / 'art/factory/refs/gesture'; OUT = 'art/factory/candidates/gesture'
W, H, FIG, FOOT = 832, 1248, 1080, 1180
REF.mkdir(parents=True, exist_ok=True)


def plate(key):
    """배우 그림(투명)을 검은 바탕 같은 축척 판에 깐다."""
    dst = REF / f'{key}.png'
    if not dst.exists():
        im = Image.open(ROOT / f'assets/art/cast/{key}.webp').convert('RGBA')
        w = round(im.width * FIG / im.height)
        bg = Image.new('RGBA', (W, H), (0, 0, 0, 255))
        bg.alpha_composite(im.resize((w, FIG), Image.LANCZOS), (W // 2 - w // 2, FOOT - FIG))
        bg.convert('RGB').save(dst)
    return str(dst.relative_to(ROOT))


KEEP = ('Use the character in image 1 exactly: the same person, the same face, hair, headwear, costume, colours, '
        'weapon and accessories, the same clean polished semi-realistic digital painting style with crisp detail, '
        'the same soft warm light from the upper left, the same camera angle, and the same scale — the head is the same size '
        'in the frame as in image 1 and the feet stand on the same line near the bottom. ')
FRONT = 'His body is turned three-quarters toward the right of the frame, as in image 1. '
BACK = ('He is seen from behind at three-quarters with his back to the camera, facing away toward the upper left of the frame, '
        'exactly as in image 1; his face is not visible. ')
END = ('Single full-body figure from head to feet on a plain pure black background, nothing else in frame, '
       'no floor, no cast shadow, no text.')
MID = ('Image 2 shows the same man at the end of this gesture — match its clothes, details and scale exactly, '
       'but show the moment halfway between his relaxed stance in image 1 and the pose in image 2: ')

POSE = {
    ('GUANYU', 'order'): 'He gives a command: the glaive still held upright in his right hand, his left arm stretched straight out forward and down at a diagonal toward the floor in front of him, open palm facing down with the fingers together, chest out, chin raised, a stern commanding look, feet planted apart.',
    ('ZHUGELIANG', 'order'): 'He gives a command: his right arm, holding the white feather fan, stretched straight out forward and down at a diagonal toward the floor in front of him so the fan points the way, his left hand resting behind his back, a calm, decisive look.',
    ('LIUBEI', 'order'): 'He gives a command: his right arm stretched straight out forward and down at a diagonal toward the floor in front of him, open palm facing down with the fingers together, his left hand resting on the hilt of the sword at his hip, a resolute commanding look.',
    ('GUANYU', 'fist'): 'He swears an oath: his free left hand clenched into a tight fist and raised up beside his head, elbow bent, forearm upright, the glaive still upright in his right hand, a fierce determined look, jaw set.',
    ('LIUBEI', 'fist'): 'He swears an oath: his right hand clenched into a tight fist and raised up beside his head, elbow bent, forearm upright, his left hand on the hilt of the sword at his hip, an earnest, resolute look.',
    ('GUANYU', 'kneel'): 'He kneels on one knee before his lord to report: the right knee on the floor, the left foot planted forward with the knee up, back straight, head slightly bowed, his right hand holding the glaive upright with its butt planted on the floor beside him, his left fist resting on his raised left knee.',
    ('ZHUGELIANG', 'kneel'): 'He kneels on one knee before his lord to report: the right knee on the floor, the left foot planted forward with the knee up, back straight, head slightly bowed, both hands joined in front of his chest in a respectful salute with the long sleeves hanging down, the white feather fan held upright between his joined hands.',
}
MIDPOSE = {
    'order': 'the arm lifted from his side to about waist height and starting to swing forward, the elbow still slightly bent.',
    'fist': 'the hand clenched into a fist at chest height and starting to rise, the elbow bent.',
    'kneel': 'he is lowering himself into the kneel — one foot stepped back, both knees bent, the body halfway down, the hands starting to come together.',
}


def r1():
    jobs = []
    for (k, g), pose in POSE.items():
        jobs.append({'id': f'TK_GEST_{k}_{g}2', 'prompt': KEEP + FRONT + pose + ' ' + END, 'refs': [plate(k)],
                     'w': W, 'h': H, 'seeds': [1, 2], 'out': OUT})
        if g == 'kneel':   # 아뢰는 이는 대개 아래쪽에서 등을 보이며 무릎 꿇는다(견본 018)
            jobs.append({'id': f'TK_GEST_{k}_back.kneel2', 'prompt': KEEP + BACK + pose + ' His joined hands and face are hidden by his body. ' + END,
                         'refs': [plate(f'{k}@back'), plate(k)], 'w': W, 'h': H, 'seeds': [1, 2], 'out': OUT})
    jobs.append({'id': 'TK_GEST_LIUBEI_seat', 'prompt': KEEP + FRONT +
                 'He sits upright on a throne as the ruler holding audience: seated on a plain block that is pure black like the background, so the seat is invisible, '
                 'thighs level, knees slightly apart, both feet flat on the floor in front, back straight, his left hand resting on his knee and his right hand on his thigh near the sword hilt, '
                 'a calm, dignified, attentive look toward the right. ' + END,
                 'refs': [plate('LIUBEI')], 'w': W, 'h': H, 'seeds': [1, 2], 'out': OUT})
    keep_set = ('Keep everything else in the painting exactly the same — the throne and canopy, pillars, steps, red carpet, floor tiles, '
                'window, banners, lamps, the side table, the lighting, colours, brushwork and the whole composition. ')
    jobs.append({'id': 'TK_SET_THRONE_screenwall', 'prompt':
                 'Edit only the red lacquered three-panel folding screen on the right of this throne hall painting: redraw it standing straight up '
                 'flat against the back wall behind it, parallel to that wall, its panels in one flat line, its top and bottom edges running parallel to the '
                 'floor tile joints in the same perspective as the throne platform. Fill the floor where it used to stand with the same polished stone tiles. ' + keep_set,
                 'refs': ['assets/art/sets/THRONE.webp'], 'w': 1664, 'h': 1040, 'seeds': [1, 2], 'out': OUT})
    jobs.append({'id': 'TK_SET_THRONE_noscreen', 'prompt':
                 'Remove the red lacquered three-panel folding screen on the right of this throne hall painting completely. Paint what was behind it: '
                 'the same polished stone floor tiles continuing in the same perspective, the low wall and the open window with the hanging banner and the mountain view. ' + keep_set,
                 'refs': ['assets/art/sets/THRONE.webp'], 'w': 1664, 'h': 1040, 'seeds': [1], 'out': OUT})
    return jobs


def r2(picks):
    jobs = []
    for (k, g), pose in POSE.items():
        for back in ((False, True) if g == 'kneel' else (False,)):
            name = f"{k}@{'back.' if back else ''}{g}2"
            if name not in picks: continue
            base = plate(f'{k}@back' if back else k)
            jobs.append({'id': f"TK_GEST_{k}_{'back.' if back else ''}{g}1", 'prompt':
                         KEEP + (BACK if back else FRONT) + MID + MIDPOSE[g] + ' ' + END,
                         'refs': [base, picks[name]], 'w': W, 'h': H, 'seeds': [1], 'out': OUT})   # 120 ms 만 비치는 사이 장면 — 한 번씩
    return jobs


if __name__ == '__main__':
    rnd = sys.argv[1]
    jobs = r1() if rnd == '1' else r2(json.load(open(sys.argv[2])))
    (J / f'gesture_r{rnd}.json').write_text(json.dumps(jobs, ensure_ascii=False, indent=1), encoding='utf-8')
    n = sum(len(j['seeds']) for j in jobs)
    print(len(jobs), 'jobs,', n, 'images')
