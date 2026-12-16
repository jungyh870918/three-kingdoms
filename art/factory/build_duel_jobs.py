"""일기토 필살기 컷인 — 이름난 장수(무력 82 이상) 마흔여덟의 먹 · 목탄 단색화 일감

  python3 art/factory/build_duel_jobs.py OUT.json [이름 …] [--seeds=1] [--tag=DUEL3]
  uv run art/tools/bfl_flux2.py OUT.json

삼국지 6 의 «장수마다 다른 필살기 그림 · 펜화» 라는 생각만 빌리고, 결은 우리 게임 것으로 — 어둡고 가라앉은 빛,
실제 얼굴에 가까운 사실적인 얼굴(대화 초상과 같은 사람). 2026-12-16 결 시험(jobs/duel_tone_01.json)에서
«A: 어두운 갈색 종이 위 먹 · 목탄 · 옅은 분필» 을 골랐다. 밝은 크림 종이 만화 펜화(duel_ink_01/02)는 반려.
그림 1 = 대화 초상(assets/art/portraits/<이름>.webp) — 얼굴의 기준.
그림 2 = 정본 전신(assets/art/cast/<KEY>.webp)이 있는 장수만 — 투구 · 갑옷 · 무기의 기준. 색이 묻어 나오지만
  게임에 넣을 때 흑백으로 바꾼다(art/tools/duel_export.py).
FLUX.2 는 부정문을 따르지 않는다 — 원하는 것만 적는다.
"""
import json, sys

STYLE = (
    "Rendered as a dark, realistic monochrome drawing in black ink, charcoal and pale grey chalk on dark brown-black toned paper: "
    "true-to-life anatomy and a lifelike, realistic face exactly like the portrait in image 1, rich fine pen hatching and crosshatching "
    "in the half-tones, solid black shadows melting into the dark paper, only the lit edges of face, armour and weapon picked out in pale chalk. "
    "Low-key, sombre, restrained and serious, like a master's preparatory drawing for a historical painting. Rough dry charcoal and ink "
    "smears trace the motion across the dark background. Monochrome, dark overall."
)
HEAD = "A wide cinematic panel for the special-move cut-in of a serious historical war game. "

CAST = {'여포': 'LUBU', '장비': 'ZHANGFEI', '관우': 'GUANYU', '마초': 'MACHAO', '조운': 'ZHAOYUN', '손책': 'SUNCE',
        '손견': 'SUNJIAN', '맹획': 'MENGHUO', '마등': 'MATENG'}
KEY = {'여포': 'LUBU', '장비': 'ZHANGFEI', '관우': 'GUANYU', '마초': 'MACHAO', '조운': 'ZHAOYUN', '문앙': 'WENYANG',
       '전위': 'DIANWEI', '황충': 'HUANGZHONG', '서저': 'XUCHU', '방덕': 'PANGDE', '손책': 'SUNCE', '감녕': 'GANNING',
       '태사자': 'TAISHICI', '문추': 'WENCHOU', '장료': 'ZHANGLIAO', '위연': 'WEIYAN', '장포': 'ZHANGBAO', '안량': 'YANLIANG',
       '맹획': 'MENGHUO', '하후연': 'XIAHOUYUAN', '강유': 'JIANGWEI', '하후돈': 'XIAHOUDUN', '서황': 'XUHUANG', '등애': 'DENGAI',
       '관흥': 'GUANXING', '손견': 'SUNJIAN', '주태': 'ZHOUTAI', '고순': 'GAOSHUN', '화웅': 'HUAXIONG', '마등': 'MATENG',
       '장합': 'ZHANGHE', '능통': 'LINGTONG',
       # 무력 82~84 — 2차
       '악진': 'YUEJIN', '왕평': 'WANGPING', '황개': 'HUANGGAI', '정보': 'CHENGPU', '정봉': 'DINGFENG', '공손찬': 'GONGSUNZAN',
       '장임': 'ZHANGREN', '장수': 'ZHANGXIU', '조인': 'CAOREN', '마대': 'MADAI', '관평': 'GUANPING', '한당': 'HANDANG',
       '여몽': 'LUMENG', '동탁': 'DONGZHUO', '고람': 'GAOLAN', '하후패': 'XIAHOUBA'}

# 장수 → (생김 · 차림, 동작, 구도). 생김은 초상이 정하므로 차림 · 무기만 적는다.
ROSTER = {
    '여포': ("same helmet with two very long pheasant tail feathers, ornate lamellar armour, a long halberd whose head is a straight spear point with one crescent-moon blade fixed to its side",
            "sweeps the halberd in a great horizontal arc in front of him, the crescent side blade gleaming beside the spear point, the two pheasant feathers streaming, a cold arrogant glare",
            "The figure fills the right two-thirds of the panel, cropped at the waist."),
    '장비': ("bristling black beard, iron helmet and heavy armour, a long spear with a wavy serpent-shaped blade",
            "roars with his mouth wide open and thrusts the serpent spear straight toward the viewer, the wavy spearhead huge in the foreground, his whole body lunging",
            "The figure fills the right two-thirds of the panel, cropped at the waist."),
    '관우': ("long flowing black beard, green headscarf, green robe over lamellar armour, a long glaive with a broad curved crescent blade",
            "swings the glaive in one enormous horizontal sweep, body twisted with the full force of the blow, beard and robe whipped by the motion, eyes narrowed",
            "The figure fills the right two-thirds of the panel, cropped at the knees, seen from slightly below."),
    '마초': ("helmet with a white plume, silver scale armour with a lion-face belt buckle, a long spear",
            "rides a powerful galloping western warhorse and drives the spear forward in a furious charge, mane and plume torn by a gale of desert dust, a lion-like snarl",
            "Horse and rider fill the right two-thirds of the panel, charging toward the left."),
    '조운': ("helmet with a white plume, scale armour with a white scarf and cape, a long spear",
            "gallops on a white warhorse straight through a wall of enemy spears, thrusting his spear ahead, a small infant wrapped in cloth held safe against his chest, enemy spear shafts breaking around him",
            "Horse and rider fill the right two-thirds of the panel, charging toward the left."),
    '문앙': ("young, fierce, iron helmet and lamellar armour, a stiff straight iron rod-mace with knuckled segments, held like a short club",
            "has wheeled his horse around alone to face a whole host of pursuing cavalry and charges back into them, the iron rod-mace raised to strike, riders falling back before him",
            "Close medium shot: the rider from the waist up together with the horse's head and neck fill the right two-thirds of the panel, his face large and clearly readable."),
    '전위': ("huge, broad-shouldered, heavy beard, iron armour stuck with arrows, a heavy iron short halberd in each hand",
            "stands alone in a burning gateway holding it against all comers, both iron halberds raised, arrows jutting from his armour, roaring",
            "The figure fills the right two-thirds of the panel, cropped at the thighs, seen from below."),
    '황충': ("old general with a long white beard, iron helmet and armour, a heavy broadsword",
            "charges down a steep mountain slope on horseback and brings the broadsword down in a great cut, white beard flying, eyes blazing with undimmed vigour",
            "Close medium shot: the rider from the waist up together with the horse's head and neck fill the right two-thirds of the panel, his face large and clearly readable."),
    '서저': ("enormous, bare-chested with his armour stripped off, a huge broadsword",
            "lifts the huge broadsword over his head with both hands, his massive bare torso and arms straining, roaring a challenge",
            "The figure fills the right two-thirds of the panel, cropped at the waist, seen from slightly below."),
    '방덕': ("grim and resolute, iron helmet and armour, a long broadsword, a plain wooden coffin",
            "rides out to battle with a long plain wooden coffin lying flat on a small two-wheeled cart behind him as a vow to fight to the death, raising his broadsword, utterly fearless",
            "Close medium shot: the rider from the waist up together with the horse's head and neck fill the right two-thirds of the panel, his face large and clearly readable. The coffin is a dark shape behind him."),
    '손책': ("young, handsome and bold, helmet and red-trimmed armour, a long spear",
            "charges at full gallop at the head of his army, leaning forward with his spear levelled, laughing with fierce joy",
            "Horse and rider fill the right two-thirds of the panel, charging toward the left."),
    '감녕': ("former river pirate, a headband with feathers, small bells on his belt, a broad sabre",
            "leads a raid by night through a burning enemy camp, sabre raised, the bells on his belt swinging, firelight behind him",
            "The figure fills the right two-thirds of the panel, cropped at the waist."),
    '태사자': ("iron helmet, scale armour, a heavy war bow",
             "draws the heavy war bow to full draw, the arrow aimed straight at the viewer, string at his cheek, utterly still and focused",
             "The figure fills the right two-thirds of the panel, cropped at the waist."),
    '문추': ("massive and brawny, heavy armour, a long spear",
            "twists round in the saddle at full gallop to drive his spear back at a pursuer, enormous strength in his arms",
            "Close medium shot: the rider from the waist up together with the horse's head and neck fill the right two-thirds of the panel, his face large and clearly readable."),
    '장료': ("disciplined and fierce, iron helmet and lamellar armour, a long halberd",
            "rides at the head of a narrow column of armoured riders bursting into the enemy camp, halberd raised, shouting his own name",
            "Close medium shot: the rider from the waist up together with the horse's head and neck fill the right two-thirds of the panel, his face large and clearly readable. His riders are a dark column behind him."),
    '위연': ("proud, ruddy and fierce, iron helmet and lamellar armour, a heavy broadsword",
            "smashes through a gap in a wooden palisade on foot, swinging the broadsword overhead, splinters flying",
            "The figure fills the right two-thirds of the panel, cropped at the knees."),
    '장포': ("young, fierce, iron helmet and armour, a long spear with a wavy serpent-shaped blade",
            "thrusts the serpent spear in a rapid flurry of strikes, the wavy spearhead blurring into several afterimages",
            "The figure fills the right two-thirds of the panel, cropped at the waist."),
    '안량': ("towering Hebei champion, heavy armour, a long glaive",
            "charges on a big warhorse cutting straight through the enemy ranks with the glaive, soldiers scattering",
            "Close medium shot: the rider from the waist up together with the horse's head and neck fill the right two-thirds of the panel, his face large and clearly readable."),
    '맹획': ("king of the southern tribes, rough leather and bronze armour, animal-skin cloak, a great curved blade",
            "roars in defiance and swings the great curved blade, the dense southern jungle behind him",
            "The figure fills the right two-thirds of the panel, cropped at the waist."),
    '하후연': ("lean and swift, iron helmet and light armour, a bow",
             "gallops at tremendous speed while drawing his bow from the saddle, the landscape streaking past",
             "Close medium shot: the rider from the waist up together with the horse's head and neck fill the right two-thirds of the panel, his face large and clearly readable."),
    '강유': ("intelligent and resolute, helmet and armour, a long spear",
            "thrusts his spear in a single precise lunge, calm piercing eyes, mountain mist behind him",
            "The figure fills the right two-thirds of the panel, cropped at the waist."),
    '하후돈': ("battle-hardened, iron helmet and armour, a long spear",
             "his left eye bound with a dark cloth, a broken arrow shaft clenched in his raised fist, roars in fury, spear in the other hand",
             "The figure fills the right two-thirds of the panel, cropped at the chest."),
    '서황': ("stern and steady, iron helmet and armour, a huge battle-axe",
            "swings the huge battle-axe down in a diagonal cleave with his whole body behind the blow",
            "The figure fills the right two-thirds of the panel, cropped at the knees."),
    '등애': ("weathered veteran commander, light armour, a felt blanket over his shoulders, a sword",
            "leads the way down a sheer cliff path through the mountains, sword in hand, the felt blanket wrapped around him, a dizzying drop below",
            "The figure fills the right two-thirds of the panel, cropped at the knees."),
    '관흥': ("young, green headscarf and green robe over armour, a long glaive with a broad curved crescent blade",
            "slashes upward with the crescent glaive in a rising arc, eyes fierce and determined",
            "The figure fills the right two-thirds of the panel, cropped at the waist."),
    '손견': ("red headscarf, lamellar armour, an ancient broad sword",
            "raises the ancient sword high and cuts down with a tiger's ferocity, red headscarf flying",
            "The figure fills the right two-thirds of the panel, cropped at the waist."),
    '주태': ("scarred and grim, armour hacked and torn, a broad sabre",
            "stands shielding someone behind him with his own body, sabre raised, arrows and blades striking at him, his body covered with old scars",
            "The figure fills the right two-thirds of the panel, cropped at the waist."),
    '고순': ("stern and silent, heavy iron armour, a sword and a round shield",
            "breaks through the enemy line at the head of a dense wall of heavily armoured shock infantry, sword thrust forward",
            "The leading figure fills the right two-thirds of the panel, his armoured men a dark wall behind him."),
    '화웅': ("giant, bearded, heavy armour, a heavy broadsword",
            "stands before the dark rough stone walls of a mountain pass and swings the heavy broadsword in a crushing blow, a challenger's broken spear falling",
            "The figure fills the right two-thirds of the panel, cropped at the knees, seen from below."),
    '마등': ("older western warlord, helmet and armour, a long spear",
            "charges at the head of a thundering mass of western cavalry, spear levelled, dust rising",
            "Close medium shot: the rider from the waist up together with the horse's head and neck fill the right two-thirds of the panel, his face large and clearly readable. The cavalry is a dark mass behind him."),
    '장합': ("cool and calculating, iron helmet and armour, a long spear",
            "feints one way in the saddle and sweeps the spear the other way in a deceptive curving strike, eyes calm",
            "Horse and rider fill the right two-thirds of the panel."),
    '능통': ("young and fierce, helmet and armour, a sword",
            "stands his ground at the broken end of a wooden bridge over a river, sword raised, guarding his lord's retreat",
            "The figure fills the right two-thirds of the panel, cropped at the waist, his face large and clearly readable."),
    # ── 무력 82~84 (2차) — 1차에서 멀리 잡힌 그림이 많아 처음부터 가까이 잡는다
    '악진': ("short and fierce, iron helmet and lamellar armour, a sword and a small shield",
            "is the first to climb over the top of an enemy rampart, sword raised, shouting, scaling ladders and smoke behind him",
            "The figure fills the right two-thirds of the panel, cropped at the waist, his face large and clearly readable."),
    '왕평': ("calm, steady and plain, iron helmet and armour, a long spear",
            "stands firm on a mountain slope holding his ground, spear braced, shield-bearers in a tight line behind him, eyes unafraid",
            "The figure fills the right two-thirds of the panel, cropped at the waist, his face large and clearly readable."),
    '황개': ("old veteran with a grey beard, iron helmet and armour, a long straight iron rod held low in his right hand",
            "strides forward shouting a battle cry with his mouth open, his left arm thrust forward, the iron rod swinging low at his side, his weathered face fully visible and turned toward the viewer, flat-bottomed Chinese river junks with ribbed batten sails burning on the river behind him",
            "The figure fills the right two-thirds of the panel, cropped at the waist, seen from the front, his face large and clearly readable."),
    '정보': ("dignified old general with a grey beard, iron helmet and armour, a long spear with a wavy serpent-shaped blade",
            "thrusts the serpent spear forward with calm, practised force, a river and war boats behind him",
            "The figure fills the right two-thirds of the panel, cropped at the waist, his face large and clearly readable."),
    '정봉': ("hardened veteran, armour stripped off down to a padded tunic, a short sword and a small shield",
            "charges through falling snow with sword and shield, his breath steaming, fierce determination",
            "The figure fills the right two-thirds of the panel, cropped at the waist, his face large and clearly readable."),
    '공손찬': ("proud northern warlord, ornate helmet and armour, a long double-hooked spear",
             "charges on a white horse at the head of a column of white horses, spear levelled, under a dark stormy dusk sky over a dark northern plain",
             "Close medium shot: the rider from the waist up together with the horse's head and neck fill the right two-thirds of the panel, his face large and clearly readable."),
    '장임': ("loyal and grim, iron helmet and armour, a war bow",
            "draws his bow from ambush on a narrow wooded slope, arrow aimed, cold eyes, trees and shadows around him",
            "The figure fills the right two-thirds of the panel, cropped at the waist, his face large and clearly readable."),
    '장수': ("lean and dangerous, iron helmet and armour, a long spear",
            "lunges with the spear out of the darkness of a night camp, torches and burning tents behind him",
            "The figure fills the right two-thirds of the panel, cropped at the waist, his face large and clearly readable."),
    '조인': ("stern and broad, heavy iron helmet and armour, a heavy broadsword and a large shield",
            "stands in front of a high straight Chinese city wall of grey brick with crenellated battlements and a wooden gate tower with a sweeping tiled roof, behind his raised shield, broadsword ready to strike back, unshakeable",
            "The figure fills the right two-thirds of the panel, cropped at the waist, his face large and clearly readable."),
    '마대': ("lean western general, helmet and armour, a long broadsword",
            "rides up behind and swings the broadsword in a sudden decisive cut, eyes hard",
            "Close medium shot: the rider from the waist up together with the horse's head and neck fill the right two-thirds of the panel, his face large and clearly readable."),
    '관평': ("young, earnest, green headscarf and armour, a broad sword",
            "slashes with the sword in a strong two-handed cut, eyes fierce and loyal",
            "The figure fills the right two-thirds of the panel, cropped at the waist, his face large and clearly readable."),
    '한당': ("weathered old general, iron helmet and armour, a broad sword",
            "leads the charge off a riverbank, sword raised, warriors behind him, river mist",
            "The figure fills the right two-thirds of the panel, cropped at the waist, his face large and clearly readable."),
    '여몽': ("sharp-eyed and composed, a merchant's plain white robe thrown over his armour, a sword",
            "throws off the white robe as he leaps from a river boat onto the shore at night, drawing his sword, soldiers spilling from the boats behind him",
            "The figure fills the right two-thirds of the panel, cropped at the waist, his face large and clearly readable."),
    '동탁': ("obese and brutal tyrant, heavy ornate armour and a fur-trimmed cloak, a heavy sword",
            "glares down with contempt and points the sword at the viewer, an imperial palace burning behind him",
            "The figure fills the right two-thirds of the panel, cropped at the waist, his face large and clearly readable."),
    '고람': ("stern Hebei general, iron helmet and armour, a long spear",
            "drives the spear forward in a rapid double thrust, the spearhead blurring, Hebei soldiers behind him",
            "The figure fills the right two-thirds of the panel, cropped at the waist, his face large and clearly readable."),
    '하후패': ("young and grim, iron helmet and armour, a long spear",
             "charges with the spear in a fierce lunge, grief and fury in his eyes, mountain mist behind him",
             "The figure fills the right two-thirds of the panel, cropped at the waist, his face large and clearly readable."),
}

def job(name, seeds, tag):
    look, act, frame = ROSTER[name]
    refs = [f"assets/art/portraits/{name}.webp"]
    who = "The general from image 1"
    if name in CAST:
        refs.append(f"assets/art/cast/{CAST[name]}.webp"); who = "The general from images 1 and 2"
    prompt = HEAD + f"{who} (same face; {look}) {act}. {frame} " + STYLE
    return {"id": f"TK_{tag}_{KEY[name]}", "prompt": prompt, "refs": refs, "w": 1536, "h": 640, "seeds": seeds,
            "out": "art/factory/candidates/duel3"}

if __name__ == '__main__':
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    out, names = args[0], args[1:] or list(ROSTER)
    seeds = [1]; tag = 'DUEL3'
    for a in sys.argv[1:]:
        if a.startswith('--seeds='): seeds = [int(x) for x in a[8:].split(',')]
        if a.startswith('--tag='): tag = a[6:]
    json.dump([job(n, seeds, tag) for n in names], open(out, 'w'), ensure_ascii=False, indent=1)
    print(len(names), 'jobs →', out)
