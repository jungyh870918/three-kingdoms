"""명장면 24장 — BFL FLUX.2 [pro] 로 «영화처럼» (견본 018 화풍 + 인물 참조)

디렉터: «전체 이미지 컷씬이 초상화 · 옛날 그림 같다. 삼국지스럽게 멋져야 한다» · 기준은 이벤트 견본 018
(깨끗하게 다듬은 반실사, 선명한 잔결, 풍부한 색 — 낡음 · 종이 결 · 세피아 금지).

  그림 1  = 견본 018 무대 부분(화풍만)
  그림 2… = 인물 참조. 배우 전신(assets/art/cast — 018 화풍으로 다듬은 것)이 있으면 그것, 없으면 초상.
            투명 배경은 JPEG 로 보내면 검게 되므로 회색 바탕에 얹어 art/scene_sketch/ref/who/ 에 둔다.
  글: 원하는 것만 적는다(부정문은 그 낱말로 끌려간다). 일렬로 서서 정면을 보는 구도를 피하려고
      카메라 · 빛 · 순간을 장면마다 못 박는다.

usage: python3 art/factory/build_bfl_keyscenes.py OUT.json [KEY,KEY…] [--seeds=1,2]
"""
import json, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
E018 = "art/scene_sketch/ref/event018_stage.png"
WHO = ROOT / "art/scene_sketch/ref/who"
OUT = "art/factory/candidates/bflk2"

STYLE = ("A cinematic key-scene illustration for a premium historical strategy game set in the Three Kingdoms era of "
         "ancient China, painted in exactly the look of image 1 (take only its painting style, not its camera or "
         "contents): a pristine, polished, semi-realistic digital painting — clean smooth brushwork, crisp sharp detail, "
         "rich natural colours with deep blacks and bright highlights, faces painted with lifelike realism. "
         "Film-like composition with one strong focal point, real depth, atmosphere and dramatic light. Bright, clear "
         "exposure: every face and costume is well lit and easy to read.")
TAIL = "Clean image without any lettering, captions, seals or borders."
# 장면 자체가 도장인 곳은 «seals» 를 빼야 한다 — 옥새가 녹색 판자로 그려졌다(2026-12-13)
TAILS = {"OKSAE": "Clean image without any lettering, captions or borders."}

# 인물 → 참조 그림. 배우 전신 키(대문자) 또는 초상 이름(한글)
CAST = {"제갈량": "ZHUGELIANG", "유비": "LIUBEI", "관우": "GUANYU", "장비": "ZHANGFEI", "조운": "ZHAOYUN",
        "조조": "CAOCAO", "여포": "LUBU", "동탁": "DONGZHUO", "손견": "SUNJIAN", "맹획": "MENGHUO",
        "주유": "ZHOUYU", "손권": "SUNQUAN", "원소": "YUANSHAO", "손책": "SUNCE", "서서": "XUSHU", "사마의": "SIMAYI"}
EN = {"제갈량": "Zhuge Liang", "유비": "Liu Bei", "관우": "Guan Yu", "장비": "Zhang Fei", "조운": "Zhao Yun",
      "조조": "Cao Cao", "여포": "Lu Bu", "동탁": "Dong Zhuo", "손견": "Sun Jian", "맹획": "Meng Huo", "주유": "Zhou Yu",
      "유선": "Liu Shan", "마속": "Ma Su", "전위": "Dian Wei", "장료": "Zhang Liao", "여몽": "Lu Meng", "육손": "Lu Xun",
      "장각": "Zhang Jue", "왕윤": "Wang Yun", "황개": "Huang Gai", "화웅": "Hua Xiong"}

# 생김새 — 글이 그림 참조보다 힘이 세다(무대에서 배움). 이름이 처음 나오는 자리에 붙인다
DESC = {
 "제갈량": "a calm slender strategist in his forties with a thin moustache and a small goatee, wearing a soft white cloth "
          "cap with a hanging tail, layered ivory-white robes with grey borders and long wide sleeves, a white crane-feather fan",
 "유비": "a kind dignified man with long earlobes and a neat short black beard, wearing an ochre-gold brocade robe",
 "관우": "a towering general with a deep red face and a very long flowing black beard, wearing a dark green headscarf "
        "and a green robe over dark scale armour, holding a crescent-bladed glaive",
 "장비": "a burly fierce general with round glaring eyes and a thick bristling black beard, wearing a dark iron helmet "
        "and black scale armour, holding a long serpent-bladed spear",
 "조운": "a youthful handsome general with a smooth beardless face and a bare chin, wearing a silver helmet with a white "
        "plume, bright silver scale armour, a white scarf and a white cloak, holding a long spear",
 "조조": "a shrewd compact lord with a sharp upturned moustache and a small chin beard, wearing a crimson and black brocade robe",
 "여포": "a tall fierce warrior in a bronze helmet with two very long pheasant tail plumes, ornate red and gold lamellar "
        "armour and a red cloak, wielding a crescent-bladed halberd",
 "동탁": "a huge corpulent tyrant with a bushy black beard, in rich purple brocade robes",
 "손견": "a rugged bearded general in an iron helmet with a red crest, dark lamellar armour and a red scarf",
 "맹획": "a massive southern chieftain with a wild black beard, a feathered headdress and a spotted fur cape over bronze armour",
 "주유": "a handsome elegant young commander with a thin moustache, a black official cap and a white robe over silver armour",
 "유선": "a plump soft-faced emperor with a thin moustache and a small goatee, wearing a flat black crown with strings "
        "of jade beads and brown brocade imperial robes",
 "마속": "a young officer with a smooth youthful face, a tall black official cap and a white robe",
 "전위": "a giant bodyguard with wild hair and a thick black beard, in dark iron armour",
 "장료": "a stern bearded general in a rounded iron helmet with cheek guards, a dark blue scarf and dark scale armour",
 "여몽": "a broad-faced bearded general in a rounded iron helmet, a dark teal scarf and dark scale armour",
 "육손": "a young clean-shaven scholarly commander with a fine delicate face, a tall black official cap and a white robe with a black collar",
 "장각": "a gaunt old Taoist with a very long white beard and fierce eyes, a black cloth cap and yellow robes",
 "왕윤": "an elderly minister with a long grey beard, a tall black official cap and a deep red robe",
}

# 장면: (등장인물[참조 순서], 글). 글 안의 인물 이름은 영어로 — 참조 번호는 자동으로 붙인다
S = {
 "CHULSA": (["제갈량", "유선"],
  "The moment Zhuge Liang presents his memorial before marching north. Low camera close behind Zhuge Liang, seen in "
  "three-quarter rear view so that his white cloth cap with its hanging tail and his white robes fill the foreground: "
  "he kneels on the polished dark stone floor of the great hall at Chengdu, both hands raising a rolled bamboo memorial "
  "scroll toward the throne. Far up a long flight of red-carpeted steps the young emperor Liu Shan sits on a golden "
  "throne under a canopy, leaning forward, deeply moved. Rows of ministers and armoured generals along both sides "
  "recede into tall shafts of morning light falling through high lattice windows, dust glittering in the beams. "
  "Solemn, resolute, grand."),
 "EUPCHAM": (["제갈량", "마속"],
  "Zhuge Liang orders, in tears, the execution of his favourite officer Ma Su. Inside the command tent lit by warm oil "
  "lamps: in the left foreground Zhuge Liang stands turned half away, lifting his wide white sleeve to his eyes, his "
  "feather fan lowered in the other hand. In the middle ground on the right, clearly lit, Ma Su kneels with his hands "
  "bound behind him between two armoured guards who are lifting him to lead him out through the open tent flap into "
  "the blue dusk; Ma Su looks back over his shoulder toward Zhuge Liang. Grim generals stand with bowed heads along "
  "the tent wall. Heartbreaking, quiet."),
 "SAMGO": (["유비", "관우", "장비"],
  "Liu Bei's third visit to the thatched cottage, on a bright snowy morning. Wide cinematic shot from a low angle at "
  "the side, big snowflakes drifting: Liu Bei stands humbly at the foot of the cottage's stone steps in the bamboo "
  "grove, hands clasped in a respectful bow, snow settling on his shoulders. A few steps behind him Guan Yu waits "
  "calmly, and Zhang Fei, scowling and impatient, grips his spear. Through the half-open wicker door warm golden "
  "lamplight spills onto the snow, where a young servant boy peers out. Soft bright white snow light, the warm "
  "doorway glowing. Patient, reverent."),
 "JANGPAN": (["조운"],
  "Zhao Yun's lone breakthrough at Changban. Dynamic low-angle action shot: Zhao Yun on a rearing white horse bursts "
  "straight toward the viewer through a wall of enemy cavalry, the swaddled infant prince bound to his chest in a "
  "cloth sling, his spear sweeping an enemy rider out of the saddle. Enemy horsemen in dark iron armour under plain "
  "black cloth banners close in from both sides, spears and halberds thrusting at him. Churned dust, broken spears; "
  "bright afternoon sunlight blazing through the dust behind him. Heroic, furious motion."),
 "SAMYOUNG": (["여포", "관우", "장비"],
  "Three heroes against Lu Bu before Hulao Pass. Wide dynamic battle shot from a low angle: in the centre Lu Bu on a "
  "huge red horse swings his crescent-bladed halberd, his long pheasant tail plumes streaming; Zhang Fei charges him "
  "from the left with his serpent spear and Guan Yu from the right with his crescent glaive, horses colliding in a "
  "storm of dust; Liu Bei rides in behind with twin swords. The towering gate fortress of Hulao Pass rises behind "
  "under a bright sky, two great armies watching from the flanks. Epic, explosive."),
 "BAEKMUN": (["여포", "조조", "유비"],
  "The fall of Lu Bu at the White Gate Tower. Medium shot on the windswept tower top under a heavy grey sky: Lu Bu, "
  "bound tightly with ropes, kneels in the foreground seen from the side, straining toward Cao Cao and pleading. "
  "Cao Cao sits in a chair with chin on hand, weighing his fate, and turns his eyes toward Liu Bei, who stands beside "
  "him with a cold, unreadable face. Guards with halberds and fluttering plain banners behind. Tense, fateful."),
 "CHEONGMAE": (["조조", "유비"],
  "Cao Cao and Liu Bei discuss the heroes of the age over green plums and warm wine. Medium shot inside a small "
  "garden pavilion as a storm breaks: Cao Cao leans across the low table pointing first at Liu Bei and then at "
  "himself, a knowing smile; Liu Bei, startled, drops his chopsticks as a jagged bolt of lightning splits the black "
  "sky outside, its white flash lighting both faces. Plates of green plums and a steaming wine jar on the table, wind "
  "tearing at the hanging curtains. Charged, suspenseful."),
 "HWAUNG": (["관우", "조조"],
  "Guan Yu returns from slaying Hua Xiong while the wine is still warm. Low camera at the entrance of the coalition "
  "command tent: Guan Yu strides in through the tent flap out of the bright daylight, a towering silhouette with his "
  "crescent glaive, and tosses a cloth-wrapped trophy onto the ground. At the long table Cao Cao rises, holding out "
  "the cup of wine he poured, still steaming; the seated warlords stare in astonishment. Light blasting in from behind "
  "Guan Yu. Triumphant, awe-struck."),
 "DONGTAK_DEAD": (["여포", "동탁"],
  "Lu Bu turns against Dong Zhuo before the palace gate of Chang'an, the instant of betrayal. Dramatic diagonal low "
  "shot: Lu Bu on his red horse holds a rolled imperial edict high in one hand and points his crescent-bladed halberd "
  "at Dong Zhuo, his pheasant plumes whipping in the wind, eyes cold; Dong Zhuo, huge and richly robed, half rises "
  "from his ornate black carriage, reaching out to him, his face drained with disbelief. Courtiers freeze on the "
  "steps, guards stand stunned. Bright cold daylight on the red palace walls. Fateful, breathless."),
 "OKSAE": (["손견"],
  "Sun Jian finds the imperial jade seal in the ruins of Luoyang. Close medium shot at night in the burned-out palace "
  "courtyard: Sun Jian, kneeling by an old stone well, lifts the imperial jade seal in both hands: a small, heavy "
  "square block of translucent green jade about the size of his fist, its top carved into five coiled dragons, one "
  "corner mended with gold. Its pale green glow lights his face from below. Soldiers holding lanterns lean in around him, their faces caught in "
  "wonder; smoke drifts through the blackened beams behind. Mysterious, ominous."),
 "WANSEONG": (["전위"],
  "Dian Wei's last stand at the camp gate of Wancheng. Low-angle shot at night: the giant Dian Wei stands alone in "
  "the narrow gateway of a burning camp, his dark armour bristling with arrows, a heavy halberd in each hand, roaring "
  "as enemy soldiers recoil before him. Fire and sparks swirl behind him, the gate posts ablaze, fallen spears at his "
  "feet. Unyielding, tragic."),
 "GWANDO": (["조조"],
  "Cao Cao's night raid on the grain depot at Wuchao. Wide shot from a low rise: Cao Cao on a black horse in the "
  "foreground, cloak streaming, raises his sword as his torch-bearing cavalry pour down into a vast depot of round "
  "granaries; the granaries go up in towering walls of flame that turn the winter night orange, enemy guards fleeing. "
  "Sparks rising into the dark sky. Decisive, blazing."),
 "CHEOLLIHANG": (["관우"],
  "Guan Yu's thousand-li journey. Wide cinematic shot through a narrow mountain pass at golden hour: Guan Yu on a "
  "red horse rides beside a covered ox-carriage carrying his two sisters-in-law, his crescent glaive held upright, "
  "his long beard and green robe stirring in the wind; ahead a fortified pass gate looms, its guards drawing back. "
  "Long shadows, warm dust in the air. Loyal, unstoppable."),
 "JEOKRO": (["유비"],
  "Liu Bei leaps the Tan torrent on the horse Dilu. Dramatic low-angle shot from the rushing water: Liu Bei on a "
  "white horse with a dark blaze soars across the gap of a steep-banked torrent in mid-leap, his robes and crown "
  "strings flying; spray explodes from the rocks below. On the far bank enemy archers and riders pull up in "
  "astonishment under a stormy sky. Miraculous, breathless."),
 "JEOKBYEOK": (["주유"],
  "The fire attack at the Red Cliffs. Epic wide shot at night on the Yangtze: Zhou Yu stands on the prow of his "
  "command ship in the foreground, seen from behind and the side, his cloak blown forward by the wind, watching. "
  "Ahead, burning fire-ships driven by the southeast wind smash into a vast fleet of war junks chained together; the "
  "whole river and the towering red cliffs blaze orange, sails and masts collapsing in flame. Apocalyptic, grand."),
 "HAPBI": (["장료"],
  "Zhang Liao's charge at Hefei. Explosive action shot at dawn: Zhang Liao at the head of eight hundred riders "
  "crashes into a vast enemy camp, his horse leaping a toppled barricade toward the viewer, his spear levelled, enemy "
  "soldiers scattering and plain banners falling. Low golden sunlight through the dust and spray of churned mud. Fearless, "
  "overwhelming."),
 "BAEKUI": (["여몽"],
  "Lu Meng's men in white take the riverside beacon towers. Night shot on the riverbank: from merchant boats run up "
  "on the shore, soldiers in plain white merchant robes throw off their cloaks to reveal armour and blades, silently "
  "overpowering the sleeping watchmen; Lu Meng stands in the leading boat directing them with a raised hand. A beacon "
  "tower stands dark against the moonlit sky, its fire never lit. Stealthy, cold."),
 "IRYEONG": (["육손"],
  "Lu Xun's fire attack at Yiling. Wide shot at night from a wooded hilltop: the young commander Lu Xun stands calm "
  "in the foreground beside a plain war banner, watching as a chain of wooden stockade camps strung along the river valley "
  "below bursts into flame camp after camp, fire leaping from tree to tree, soldiers fleeing in the red light. "
  "Strategic, devastating."),
 "BAEKJE": (["유비", "제갈량"],
  "Liu Bei entrusts his son and his realm to Zhuge Liang at Baidi. Intimate close shot in a dim candlelit chamber: "
  "the dying Liu Bei, pale and gaunt, half-raised on his sickbed under heavy silk curtains, grips Zhuge Liang's hand "
  "with both of his; Zhuge Liang kneels at the bedside, head bowed, tears in his eyes. A single candle flame lights "
  "their faces; the young prince and ministers wait in the shadows by the door. Tender, grave."),
 "OJANGWON": (["제갈량"],
  "Zhuge Liang's last night at Wuzhang Plains. Quiet wide shot outside the command tent under a vast starry night "
  "sky: the gravely ill Zhuge Liang, wrapped in a white cloak, is supported by a young officer as he gazes up at a "
  "great star streaking down across the sky; inside the open tent behind them a ring of seven lamps flickers on the "
  "ground. Cold blue night, a single warm glow. Elegiac, cosmic."),
 "CHILJONG": (["제갈량", "맹획"],
  "Meng Huo submits after his seventh capture. Low camera behind Meng Huo's shoulder in a jungle camp clearing: the "
  "great southern chieftain Meng Huo, his bonds just cut, drops to one knee and bows his feathered head, both of his "
  "bare empty hands pressed flat on the earth before him; facing him Zhuge Liang sits calmly under a canopy at the top "
  "of a few wooden steps, holding his own white feather fan in his lap, a gentle look. Rows of soldiers and tribal warriors watch; shafts of sunlight pierce the humid jungle canopy. Honourable, "
  "conclusive."),
 "HWANGEON": (["장각"],
  "Zhang Jue raises the Yellow Turbans. Low-angle shot from inside the crowd at blood-red dusk: on a raised earthen "
  "altar the gaunt old Taoist Zhang Jue in yellow robes thrusts his staff to the sky, his long white beard blowing; "
  "below him a sea of peasants in yellow headscarves raise hoes, pitchforks and spears, plain yellow banners whipping in "
  "the wind. Fervent, menacing."),
 "NAKYANG": (["동탁"],
  "Dong Zhuo burns Luoyang. Wide shot at night: Dong Zhuo, huge and armoured, sits on a heavy horse on a rise in the "
  "foreground with his back half to us, watching the capital burn; below him the palace halls and gate towers of "
  "Luoyang go up in a sea of flame under a red sky, while soldiers drive long columns of weeping commoners and "
  "ox-carts westward. Ruthless, catastrophic."),
 "YEONHWAN": (["왕윤"],
  "The chain stratagem begins. Moonlit night in a mansion garden: the young beauty Diaochan in flowing pale rose silk "
  "kneels at an incense table beside a lotus pond, praying to the full moon, incense smoke curling silver in the "
  "moonlight; from the shadow of a pavilion behind her the old minister Wang Yun watches, his face torn between hope "
  "and guilt. Willow branches, still water reflecting the moon. Hushed, fateful."),
}


def who_ref(name):
    """인물 참조 그림 — 배우 전신을 회색 바탕에 얹어 둔다(없으면 초상)"""
    from PIL import Image
    WHO.mkdir(parents=True, exist_ok=True)
    k = CAST.get(name)
    if k:
        dst = WHO / f"{k}.png"
        if not dst.exists():
            im = Image.open(ROOT / f"assets/art/cast/{k}.webp").convert("RGBA")
            bg = Image.new("RGB", (round(im.height * .75), im.height + 40), (122, 116, 106))
            bg.paste(im, ((bg.width - im.width) // 2, 20), im); bg.save(dst)
        return str(dst.relative_to(ROOT))
    return f"assets/art/portraits/{name}.webp"


def job(key, seeds):
    cast, body = S[key]
    refs = [E018] + [who_ref(n) for n in cast]
    for i, n in enumerate(cast):
        e = EN[n]; at = body.find(e)
        while at >= 0 and body[at + len(e):at + len(e) + 2] == "'s":     # 소유격 뒤에 붙이면 글이 어색하다 — 다음 자리로
            at = body.find(e, at + 1)
        if at < 0: at = body.find(e)
        if at >= 0:
            body = body[:at + len(e)] + f" ({DESC[n]}, as in image {i + 2})" + body[at + len(e):]
    who = (" The reference people show only how each character looks: keep each one's face, beard, headwear, armour "
           "or robes and colours exactly, but pose and light them freshly for this scene.") if cast else ""
    return {"id": f"TK_BFLK_{key}", "prompt": f"{STYLE}{who} {body} {TAILS.get(key, TAIL)}", "refs": refs,
            "w": 1664, "h": 1040, "seeds": seeds, "out": OUT}


if __name__ == "__main__":
    out = sys.argv[1]
    keys = [a for a in sys.argv[2:] if not a.startswith("--")]
    keys = keys[0].split(",") if keys else list(S)
    seeds = [1, 2]
    for a in sys.argv[2:]:
        if a.startswith("--seeds="): seeds = [int(x) for x in a[8:].split(",")]
    jobs = [job(k, seeds) for k in keys]
    Path(out).write_text(json.dumps(jobs, ensure_ascii=False, indent=1))
    print(len(jobs), "jobs", sum(len(j["seeds"]) for j in jobs), "images")
