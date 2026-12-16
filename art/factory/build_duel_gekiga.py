"""일기토 필살기 — 극화체 다시 그리기 일감 (2026-12-16 4차, 로컬 mflux Z-Image img2img)

  python3 art/factory/build_duel_gekiga.py OUT.json [--str=0.3,0.38] [--seeds=1] [이름 …]     시범 다섯
  python3 art/factory/build_duel_gekiga.py OUT.json --rest=1 [--frames=1,2] [이름 …]            나머지 43 명
  실행: ~/.local/share/uv/tools/mflux/bin/python art/factory/run.py OUT.json

사용자 지시(2026-12-16): «얼굴 묘사되는 선을 과감하게 지워봐. 색이 있을 때는 자세한 얼굴선이 장점이었는데
흑백에서는 단점이 되네. 날카로운 극화체로 인물에 대한 특징이 드러나게.»
→ 3차 키 프레임(BFL)의 잔선을 지우고 큰 먹 덩어리만 남긴 판(candidates/duel5/init/<KEY>_<n>.png)을 바탕으로
  깔고, 극화체로 다시 그리게 한다. 바탕이 구도 · 무기 모양 · 방향을 붙잡고, 글이 얼굴과 선을 바꾼다.
Z-Image 는 언월도 · 방천화극을 이름으로 모른다 — 모양을 글로 풀어 쓴다.
"""
import json, sys

GEKIGA = (
    "Serious gritty dramatic gekiga comic panel in the style of 1970s seinen comics, realistic adult anatomy and proportions, "
    "mature hard weathered face, sharp hard-edged black ink drawn with a G-pen, high-contrast chiaroscuro, "
    "large flat areas of solid black shadow, bold clean contour lines, the face drawn with very few sharp lines: "
    "hard angular brows, intense eyes, a single stroke for the nose, strong jaw, one side of the face in solid black "
    "shadow and the lit side left as smooth bare paper, sharp straight ink speed lines across a plain warm grey paper "
    "background, black ink only, monochrome"
)

WEAPON = {
    'glaive': "a guandao: a long heavy wooden pole with one big curved single-edged crescent blade at the top end, like a huge cleaver",
    'serpent': "a long spear whose head is a long wavy snake-shaped blade",
    'spear': "a long plain spear with a narrow leaf-shaped point",
    'ji': "a fangtian ji halberd: a long pole with a straight spear point and a crescent moon-shaped blade fixed on one side",
    'bow': "a large recurve bow with an arrow nocked",
}

# 장수 → (특징, 무기, ① 들기, ② 일격)  — 구도 · 방향은 바탕 판을 따른다(모두 오른쪽으로 친다)
ROSTER = {
    '관우': ('GUANYU',
            "an extremely long flowing black beard reaching down past his chest to his belly, narrow fierce phoenix eyes, thick slanted brows, "
            "a cloth hood wrapped over his head, lamellar armour", 'glaive',
            "raising the guandao horizontally above his head with both hands, blade pointing right, seen from the thighs up",
            "lunging forward to the right in a wide stance, sweeping the guandao down so the crescent blade cuts along the ground at the right, cloak flying behind, full figure"),
    '장비': ('ZHANGFEI',
            "fierce wide-open glaring eyes under heavy knotted brows, a bristling spiky black beard like a tiger's whiskers, roaring with the mouth wide open, iron helmet, heavy armour", 'serpent',
            "gripping the serpent spear horizontally across his chest with both fists, roaring, seen from the waist up",
            "thrusting the serpent spear straight forward to the right with both hands, roaring, seen from the waist up"),
    '조운': ('ZHAOYUN',
            "a young handsome clean-shaven face, calm resolute eyes, helmet with a long white plume, white cloak, scale armour", 'spear',
            "holding the long spear diagonally across his body, point aimed to the upper right, seen from the thighs up",
            "dropping into a low lunge and thrusting the long spear far to the right, white cloak streaming behind, full figure"),
    '여포': ('LUBU',
            "a handsome cold arrogant face, two very long pheasant tail feathers rising from his helmet and curving back, ornate armour", 'ji',
            "raising the fangtian ji halberd horizontally above his head with both hands, its spear point and crescent side blade at the right end, seen from the waist up",
            "slashing the halberd horizontally to the right with both hands, the crescent blade gleaming, seen from the waist up"),
    '태사자': ('TAISHICI',
            "a stern face with a short trimmed beard, narrowed aiming eyes, iron helmet, lamellar armour", 'bow',
            "riding a horse and drawing the bow, aiming to the right, seen from the waist up with the horse's head in front",
            "drawing the bow to full draw at his cheek, arrow pointing straight to the right, seen from the chest up, close"),
}


def jobs(names, strengths, seeds):
    out = []
    for n in names:
        key, look, wpn, f1, f2 = ROSTER[n]
        for frame, act in ((1, f1), (2, f2)):
            prompt = (f"Ancient Chinese general of the Three Kingdoms period, {look}, wielding {WEAPON[wpn]}, {act}. "
                      + GEKIGA)
            for st in strengths:
                out.append({"id": f"TK_DUEL5_{key}_{frame}_k{int(st*100)}", "prompt": prompt, "w": 1536, "h": 640,
                            "seeds": seeds, "init": f"art/factory/candidates/duel5/init/{key}_{frame}.png",
                            "strength": st, "out": "art/factory/candidates/duel5"})
    return out


# ── 나머지 43 명 (2026-12-16, 사용자 «로컬 극화체로 나머지 43명도») ──────────────────────────────
# ② 일격: 2차 그림(BFL, 대화 초상 참조)에서 사람만 오려 뒤집은 먹 덩어리 판(art/tools/duel_gekiga_init.py
#   → init/<KEY>_2.png) — 그 장수의 자세 · 무기 · 말이 남는다. 자세가 정적이거나 일화가 남은 장수는 시범 다섯의
#   같은 무기 판으로 바꾼다(ROSTER2 다섯째 칸).
# ① 노려봄: 같은 2차 그림을 얼굴 · 어깨 · 쥔 손 쪽으로 당긴 근접 판(--frame=1 → init/<KEY>_1.png).
#   처음엔 글로만 그렸으나(시험 4 명) 칸 테두리 · 문관 옷 · 애니풍이 나와 ② 와 결이 따로 놀았다(2026-12-16 반려).
# 생김은 대화 초상(assets/art/portraits)을 보고 극화에서 읽히는 것만 적었다(나이 · 수염 · 머리쓰개).
GEKIGA2 = GEKIGA.replace("mature hard weathered face", "a hard serious face")
WEAPON.update({
    'sword': "a straight double-edged sword",
    'broadsword': "a heavy single-edged broadsword with a wide slightly curved blade",
    'bigsword': "a huge heavy broadsword as long as a man",
    'axe': "a huge long-handled battle-axe with a broad crescent axe head",
    'twin': "two short heavy iron halberds, one in each fist",
    'rod': "a stiff straight iron rod-mace with knuckled segments",
    'ironwhip': "a long straight segmented iron whip-rod",
    'hook': "a long spear with a double-hooked trident-like head",
    'halberd': "a long halberd with a spear point and a small crescent side blade",
    'curved': "a huge curved chopping blade",
    'swordshield': "a sword in one hand and a round shield on the other arm",
    'broadshield': "a heavy broadsword in one hand and a large round shield on the other arm",
})
F1 = {  # ① 노려봄 — 같은 2차 그림을 얼굴 쪽으로 당긴 근접 판(init/<KEY>_1.png)이 구도를 정한다, 쥔 것만
    'pole': "gripping the {w}, ready to strike",
    'spear': "gripping the {w}",
    'blade': "gripping the {w}",
    'bow': "drawing the {w}, aiming to the right",
    'shield': "behind the round shield, the blade ready",
    'twin': "gripping both iron halberds",
}
CLOSE1 = "close-up of his face and shoulders, glaring fiercely toward the right"
F2 = {  # ② 일격 — 구도는 바탕 판이 정한다, 동작만
    'pole': "swinging the {w} in a great cut toward the right",
    'spear': "thrusting the {w} forward to the right",
    'blade': "slashing the {w} in a fierce cut toward the right",
    'bow': "drawing the {w} to full draw, arrow pointing right",
    'shield': "striking out to the right with the blade past the shield",
    'twin': "swinging both iron halberds forward to the right",
}
CLS = {'glaive': 'pole', 'ji': 'pole', 'axe': 'pole', 'bigsword': 'pole', 'curved': 'pole', 'ironwhip': 'pole', 'rod': 'pole',
       'halberd': 'spear', 'spear': 'spear', 'serpent': 'spear', 'hook': 'spear',
       'sword': 'blade', 'broadsword': 'blade', 'bow': 'bow', 'swordshield': 'shield', 'broadshield': 'shield', 'twin': 'twin'}
SHORT = {'glaive': 'guandao', 'serpent': 'serpent spear', 'spear': 'spear', 'ji': 'halberd', 'bow': 'bow', 'sword': 'sword',
         'broadsword': 'broadsword', 'bigsword': 'huge broadsword', 'axe': 'battle-axe', 'twin': 'halberds', 'rod': 'iron rod-mace',
         'ironwhip': 'iron whip-rod', 'hook': 'hooked spear', 'halberd': 'halberd', 'curved': 'curved blade', 'swordshield': 'sword',
         'broadshield': 'broadsword'}

# 이름 → (KEY, 생김 · 차림, 무기, 말 위?, 일격 바탕(없으면 init/<KEY>_2.png))
ROSTER2 = {
    '마초': ('MACHAO', "a young handsome clean-shaven face with a fierce snarl, ornate helmet with two very long pheasant tail feathers, white scarf, silver scale armour", 'spear', True, None),
    '문앙': ('WENYANG', "a very young beardless face shouting, helmet with two long pheasant tail feathers, light scarf", 'rod', True, None),
    '전위': ('DIANWEI', "a huge broad-shouldered man, bareheaded with wild black hair, a thick black beard, roaring", 'twin', False, None),
    '황충': ('HUANGZHONG', "an old general with a very long flowing white beard and fierce eyes, iron helmet with a red tassel", 'broadsword', True, None),
    '서저': ('XUCHU', "an enormous stout man with his hair in a topknot, a thick short beard, roaring, bare-chested with a massive torso", 'bigsword', False, None),
    '방덕': ('PANGDE', "a grim resolute face with a thick black beard, plain iron helmet, light scarf", 'broadsword', True, None),
    '손책': ('SUNCE', "a young handsome clean-shaven face with a bold smile, ornate helmet with a long pheasant feather, flowing cape", 'spear', True, None),
    '감녕': ('GANNING', "a thick black beard, a cloth headband wrapped around his head, an earring, shouting, small bells on his belt", 'broadsword', False, None),
    '문추': ('WENCHOU', "a massive brawny man with a thick black beard, iron helmet", 'spear', True, None),
    '장료': ('ZHANGLIAO', "a disciplined fierce face with a full black beard, ornate iron helmet, dark scarf", 'halberd', True, 'ZHANGFEI_2'),   # 2차는 창을 세워 들고만 있다
    '위연': ('WEIYAN', "a proud fierce face with a black beard, iron helmet with a spike, cloak", 'broadsword', False, None),
    '장포': ('ZHANGBAO', "a young fierce face roaring, a short black beard, iron helmet", 'serpent', False, None),
    '안량': ('YANLIANG', "a towering man with a thick black beard, iron helmet", 'glaive', True, None),
    '맹획': ('MENGHUO', "a tribal king with a tall feather headdress, a thick beard, roaring, an animal-fur cloak", 'curved', False, None),
    '하후연': ('XIAHOUYUAN', "a lean swift man with a short beard, iron helmet with a dark plume", 'bow', True, None),
    '강유': ('JIANGWEI', "a young refined face with a thin moustache and calm piercing eyes, iron helmet", 'spear', False, None),
    '하후돈': ('XIAHOUDUN', "a black eye patch over his left eye, a black beard, a battle-hardened face, iron helmet", 'spear', False, 'ZHAOYUN_2'),   # 2차는 화살 쥔 주먹(일화)
    '서황': ('XUHUANG', "a stern steady face with a black beard, iron helmet", 'axe', False, None),
    '등애': ('DENGAI', "a weathered veteran's face with a black beard, iron helmet, a cloak", 'sword', False, None),
    '관흥': ('GUANXING', "a young face with a thin moustache, helmet with a long pheasant feather", 'glaive', False, None),
    '손견': ('SUNJIAN', "a square-jawed face with a black beard, ornate helmet with a red plume", 'sword', False, None),
    '주태': ('ZHOUTAI', "a scarred grim face with a beard, a cloth wrapped around his head", 'broadsword', False, None),
    '고순': ('GAOSHUN', "a stern silent face with a black beard, iron helmet", 'swordshield', False, None),
    '화웅': ('HUAXIONG', "a giant with a bushy black beard, roaring, iron helmet with a red tassel", 'bigsword', False, None),
    '마등': ('MATENG', "an older warlord with a long grey beard, ornate helmet", 'spear', True, None),
    '장합': ('ZHANGHE', "a cool elegant face with a thin moustache and goatee, helmet with a plume", 'spear', True, None),
    '능통': ('LINGTONG', "a young face with a moustache, iron helmet", 'sword', False, None),
    '악진': ('YUEJIN', "a short fierce man with a moustache, shouting, iron helmet", 'swordshield', False, None),
    '왕평': ('WANGPING', "a plain steady face with a black beard, a cloth wrapped around his head", 'spear', False, 'JIANGWEI_2'),   # 2차는 창을 세워 들고 서 있다
    '황개': ('HUANGGAI', "an old veteran with a long white beard, iron helmet with a red tassel", 'ironwhip', False, None),
    '정보': ('CHENGPU', "a dignified old general with a long white beard, iron helmet", 'serpent', False, None),
    '정봉': ('DINGFENG', "a grizzled veteran with a grey beard, a fur hat", 'swordshield', False, None),
    '공손찬': ('GONGSUNZAN', "a proud face with a short beard, iron helmet, white scarf, riding a white horse", 'hook', True, None),
    '장임': ('ZHANGREN', "a loyal grim face with a black beard, iron helmet", 'bow', False, 'TAISHICI_2'),
    '장수': ('ZHANGXIU', "a lean dangerous face with a thin moustache, helmet with a long pheasant feather", 'spear', False, None),
    '조인': ('CAOREN', "a stern broad face with a black beard, iron helmet", 'broadshield', False, None),
    '마대': ('MADAI', "a lean western face with a beard, a cloth turban wrapped around his head", 'broadsword', True, None),
    '관평': ('GUANPING', "a young earnest clean-shaven face, a cloth headscarf", 'broadsword', False, None),
    '한당': ('HANDANG', "a weathered old face with a grey beard, iron helmet", 'broadsword', False, None),
    '여몽': ('LUMENG', "a sharp-eyed composed face with a black beard, iron helmet", 'sword', False, None),
    '동탁': ('DONGZHUO', "an obese brutal tyrant with a beard, roaring, a tall official crown with hanging bead strings, fur-trimmed cloak", 'sword', False, None),
    '고람': ('GAOLAN', "a stern face with a black beard, iron helmet", 'spear', False, 'ZHANGFEI_2'),
    '하후패': ('XIAHOUBA', "a young grim face with a black beard, iron helmet", 'spear', False, 'ZHAOYUN_2'),
}


def jobs2(names, strengths=(0.30, 0.38), frames=(1, 2)):
    out = []
    for n in names:
        key, look, wpn, horse, base = ROSTER2[n]
        c = CLS[wpn]; w = WEAPON[wpn]
        who = f"Ancient Chinese general of the Three Kingdoms period, {look}, wielding {w}"
        acts = {1: (f"{CLOSE1}, " + F1[c].format(w=SHORT[wpn]), f"{key}_1"),
                2: (("" if base or not horse else "on horseback, ") + F2[c].format(w=SHORT[wpn]), base or f"{key}_2")}
        for fr in frames:
            act, init = acts[fr]
            for st in strengths:
                out.append({"id": f"TK_DUEL5_{key}_{fr}_k{int(st*100)}", "prompt": f"{who}, {act}. " + GEKIGA2,
                            "w": 1536, "h": 640, "seeds": [1], "init": f"art/factory/candidates/duel5/init/{init}.png",
                            "strength": st, "out": "art/factory/candidates/duel5"})
    return out


if __name__ == "__main__":
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    opts = dict(a[2:].split("=", 1) for a in sys.argv[1:] if a.startswith("--"))
    path, names = args[0], args[1:]
    st = [float(x) for x in opts.get("str", "0.3,0.38").split(",")]
    sd = [int(x) for x in opts.get("seeds", "1").split(",")]
    if "rest" in opts or (names and names[0] in ROSTER2):      # 나머지 43 명
        fr = [int(x) for x in opts.get("frames", "1,2").split(",")]
        J = jobs2(names or list(ROSTER2), st, fr)
    else:
        J = jobs(names or list(ROSTER), st, sd)
    json.dump(J, open(path, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(f"{path}: {len(J)} jobs, {sum(len(j['seeds']) for j in J)} images")
