"""무대 배우(전신) 작업 목록 — 정본 전신(MASTER 029~039)을 밑그림으로 깔아 같은 붓 · 같은 비례로 굽는다.

정본 그 자체로 쓰는 것(굽지 않는다): CAOCAO 029 · ZHUGELIANG 030(+지휘 034 · 보고 035 · 생각 037 · 설명 039)
  · SOLDIER 031 · MESSENGER 032 · OFFICIAL 033 · AIDE 038(+문서 올리기 036)  → art/tools/cast_export.py
나머지는 가장 가까운 정본을 img2img 로 깔고, 외형은 그 인물의 초상(assets/art/portraits)에 맞춰 적는다.
모두 «오른쪽을 향한 3/4» (정본과 같은 쪽).

usage: python3 art/factory/build_cast_jobs.py [STRENGTH=.30] [SEEDS=31,32] [KEY,KEY…] [NAME=cast_02]
       →  art/factory/jobs/NAME.json · 후보는 candidates/cast2 (NAME 을 주면 candidates/NAME)
       군주 31 (2026-12-13, 시작 컷씬): … 31,32 GONGSUNZAN,… cast_lords
밑그림은 옷 색을 그 인물의 초상 색으로 미리 물들인 것(art/tools/recolor_ref.py → refs/fullbody/var/)을 쓴다 —
정본의 붉은 옷 · 잿빛 옷에 끌려가지 않게. 0.36 은 얼굴 · 특징(관우의 긴 수염, 장비의 고리눈)이 정본 얼굴에 눌렸다.
"""
import json, sys
from pathlib import Path
ROOT = Path(__file__).resolve().parents[2]
strength = float(sys.argv[1]) if len(sys.argv) > 1 else .30
seeds = [int(s) for s in (sys.argv[2] if len(sys.argv) > 2 else '31,32').split(',')]
TAIL = ', body turned three-quarters toward the right of the frame, standing at ease, both hands visible'
C = {  # KEY: (정본 밑그림, 외형 — 초상과 같게)
 'LIUBEI': ('var/lord_ochre', "Liu Bei, a gentle dignified lord in his early forties with a kind face, long earlobes and a neat short black beard and moustache, wearing a flat-topped black mian crown with strings of jade beads hanging at the front and back, a rich ochre-gold brocade robe with dark trim and a dark sash, a sword at his hip"),
 'GUANYU': ('var/sol_green', "Guan Yu, a tall imposing general with a deep red face, long phoenix eyes and a very long flowing black beard reaching his chest, wearing a dark green cloth headscarf, a green brocade robe over dark iron scale armour, holding a long glaive with a crescent blade upright"),
 'ZHANGFEI': ('soldier', "Zhang Fei, a burly fierce general with a wild bristling black beard and round glaring eyes, wearing a dark iron helmet with a neck guard and blackened scale armour over a dark robe, holding a long spear with a wavy serpent blade"),
 'LUBU': ('var/sol_red', "Lu Bu, a tall powerful warrior with a hard handsome face, wearing a bronze helmet crowned with two very long pheasant tail feathers, ornate red and gold lamellar armour and a red cloak, holding a long crescent halberd"),
 'SUNQUAN': ('var/lord_purple', "Sun Quan, a young broad-faced lord with a square jaw and a short purplish-brown beard, wearing a flat-topped black mian crown with strings of jade beads and a deep purple brocade robe with gold trim"),
 'ZHOUYU': ('var/off_white', "Zhou Yu, a handsome elegant young commander with a thin moustache, wearing a tall black lacquered official cap and a white robe with a black collar over light armour, a sword at his hip"),
 'SIMAYI': ('var/off_purple', "Sima Yi, a cold calculating minister with narrow eyes and a long grey-streaked beard, wearing a tall black official cap and a dark purple robe with black trim"),
 'DONGZHUO': ('var/lord_purple', "Dong Zhuo, a fat heavy-set tyrant with a thick black beard and a scowl, wearing a black mian crown with strings of jade beads and a lavish purple robe with gold brocade straining over his large belly"),
 'YUANSHAO': ('var/lord_navy', "Yuan Shao, a proud aristocratic lord with a long black beard, wearing a flat-topped black mian crown with strings of jade beads and a dark navy blue robe with gold trim"),
 'ZHAOYUN': ('var/sol_silver', "Zhao Yun, a young handsome clean-shaven general with a calm face, wearing a silver helmet with a tall curved white plume, bright silver fish-scale armour, a white silk scarf at the neck and a white cloak, holding a long spear upright"),
 'XUSHU': ('official', "Xu Shu, a lean scholar-swordsman with a short beard, wearing a dark blue cloth headscarf and a plain dark blue robe, a sword at his belt"),
 'SIMAHUI': ('zhuge', "Sima Hui, a kindly old hermit sage with long white hair and a long white beard, wearing a white cloth cap and a loose undyed white robe, holding a gnarled wooden walking staff"),
 'SUNCE': ('var/sol_red', "Sun Ce, a bold young warlord with a confident face and no beard, wearing a golden helmet with two long pheasant feathers, red lamellar armour with gold edges and a red cloak"),
 'SUNJIAN': ('soldier', "Sun Jian, a rugged warrior lord with a dark beard, wearing a steel helmet with a red tassel, a red scarf at the neck and dark scale armour, a sword at his side"),
 'MENGHUO': ('soldier', "Meng Huo, king of the southern Nanman tribes, a powerful dark-skinned man with a thick black beard and fierce eyes, wearing a tall headdress of long brown feathers, a fur mantle over his shoulders, a necklace of bones and animal teeth, leather armour and bare muscular arms"),
 'GEN_GENERAL_A': ('soldier', "a seasoned Han dynasty general with a short beard, wearing an iron helmet and dark brown lamellar armour over a dull red robe, a sword at his hip"),
 'GEN_GENERAL_B': ('soldier', "a strong Han dynasty officer with his hair in a topknot and a moustache, wearing grey iron scale armour with a dark blue cloak, a sword at his hip"),
 'GEN_STRATEGIST_A': ('official', "a Han dynasty court advisor with a thin beard, wearing a tall black official cap and a grey-blue robe with a dark sash, holding a bamboo scroll"),
 'GEN_STRATEGIST_B': ('var/off_brown', "a Han dynasty scholar with a goatee, wearing a brown cloth headscarf and a plain brown-ochre robe, hands folded in his sleeves"),
 'GEN_LORD': ('var/lord_green', "a Han dynasty regional warlord with a full black beard, wearing a black mian crown with strings of jade beads and a dark green brocade robe with gold trim"),
 'GEN_ELDER': ('var/off_olive', "an elderly Han dynasty minister with a long white beard, wearing a black official cap and a muted olive-brown robe, slightly stooped"),
 'GEN_LADY': ('var/off_rose', "a Han dynasty noble lady with a graceful face and her hair in an elegant high bun with a gold hairpin, wearing a layered pale rose and grey silk robe with long sleeves, hands folded"),
 'GEN_BARBARIAN': ('soldier', "a warrior of the southern tribes with a wild beard, wearing a feathered headband, leather armour, a fur mantle and bead necklaces, holding a short spear"),
 'GUARD_HALBERD': ('soldier', "a Han dynasty palace guard in dark lamellar armour over a dull red robe and an iron helmet, holding a tall halberd upright"),
 'GUARD_SPEAR': ('soldier', "a Han dynasty soldier in a padded brown coat, a dark lamellar vest and a plain iron helmet, holding a tall spear upright"),
 'BANNER': ('soldier', "a Han dynasty standard bearer in lamellar armour and an iron helmet holding a tall pole with a long dark red war banner"),
 'ARCHER': ('messenger', "a Han dynasty archer in a padded coat and head cloth with a bow held low and a quiver at the hip"),
 'MAID': ('var/off_olive', "a young Han dynasty palace maid with her hair in two buns, wearing layered pale ochre and grey robes, holding a black lacquer tray with a wine cup"),
 'SCRIBE': ('read', "a young Han dynasty scribe in a plain grey-brown robe and a small black cap holding an open bamboo scroll"),
 'PEASANT': ('messenger', "a Han dynasty peasant man in a patched hemp tunic and a straw hat holding a hoe"),
 'SERVANT_BOY': ('messenger', "a young servant boy of about twelve with his hair in a small topknot, wearing a grey hemp tunic with a dark sash, standing politely with his hands together"),
 'KNEEL_OFFICIAL': (None, "a Han dynasty official in dark indigo robes and a black court cap kneeling formally on the floor and holding up a bamboo-slip memorial with both hands, body turned three-quarters toward the right of the frame"),
 'KNEEL_MESSENGER': (None, "a Han dynasty messenger soldier in a brown coat and head cloth kneeling on one knee and presenting a sealed letter with both hands, body turned three-quarters toward the right of the frame"),
 # ── 군주 31 — 시작 컷씬(js/openings.js)에서 주인공으로 선다. 외형은 초상(assets/art/portraits)대로 (2026-12-13)
 'GONGSUNZAN': ('var/sol_silver', "Gongsun Zan, a stern handsome warrior lord in his thirties with a short black beard and moustache, wearing a steel helmet with cheek guards, polished silver-grey scale armour, a white silk scarf at the neck and a white cloak, a sword at his hip"),
 'LIUZHANG': ('var/lord_green', "Liu Zhang, a plump soft-faced lord with a round face, a thin moustache and a small goatee, wearing a flat-topped black mian crown with strings of jade beads and a teal green brocade robe with gold patterned trim"),
 'ZHANGLU': ('var/lord_ochre', "Zhang Lu, a lean Daoist master with a long thin greying beard and calm narrow eyes, wearing a tall black Daoist cap and a mustard-yellow robe with a dark collar and wide sleeves"),
 'MATENG': ('soldier', "Ma Teng, a tall weathered old warrior lord of the western frontier with a long white beard and a hawk nose, wearing a dark iron helmet with a neck guard, dark iron scale armour over a brown robe and a pale grey cloth scarf at the neck, a sword at his hip"),
 'LIUBIAO': ('var/lord_green', "Liu Biao, a dignified elderly scholar-lord with a long white beard and a gentle refined face, wearing a flat-topped black mian crown with strings of jade beads and a dark green brocade robe with gold trim"),
 'YUANSHU': ('var/lord_ochre', "Yuan Shu, an arrogant heavy-set lord with a fleshy face, a black moustache and a short black beard, wearing a flat-topped black mian crown with strings of jade beads and a lavish golden-yellow brocade robe with a red inner collar"),
 'SHIXIE': ('var/lord_green', "Shi Xie, a kindly elderly governor of the far south with a long white beard, wearing a tall black official cap and a teal blue-green robe with a black collar, hands folded"),
 'GONGSUNKANG': ('soldier', "Gongsun Kang, a rugged northeastern warlord with a black moustache and a short black beard, wearing a round fur-trimmed cap with a bronze top and a heavy brown fur mantle over dark lamellar armour"),
 'WANGLANG': ('var/off_purple', "Wang Lang, an elderly scholar-official with a long white beard and a proud face, wearing a tall black official cap and a deep purple robe with a black embroidered collar"),
 'LIJUE': ('soldier', "Li Jue, a brutal warlord of Liang province with a thick bristling black beard and a fierce snarl, wearing a brown cloth head wrap, dark iron scale armour with layered shoulder plates over a brown robe, brown trousers and boots, a sword at his hip"),
 'JINXUAN': ('var/off_brown', "Jin Xuan, a stern provincial governor with a black moustache and a short black beard, wearing a tall black official cap and a plain brown robe with a dark collar"),
 'TAOQIAN': ('var/off_olive', "Tao Qian, a frail old governor with a long white beard and a gaunt kindly face, wearing a tall black official cap and a muted olive-brown robe"),
 'KONGRONG': ('var/off_white', "Kong Rong, a learned old scholar-official with a long white beard and a cheerful face, wearing a tall black official cap and a white robe with a black collar"),
 'LIUYAO': ('var/lord_green', "Liu Yao, a refined governor in his forties with a thin moustache and a small goatee, wearing a tall black official cap and a dark green robe with a black collar"),
 'HANSUI': ('var/off_brown', "Han Sui, a wily old frontier warlord with a long white beard and deep-set eyes, wearing a dark brown cloth hood and a brown robe over a dark leather vest"),
 'LIUSHAN': ('var/lord_ochre', "Liu Shan, a soft-faced young emperor with a thin moustache and a small goatee, wearing a flat-topped black mian crown with strings of jade beads and a brown and gold brocade robe"),
 'HANFU': ('var/lord_ochre', "Han Fu, a plump anxious governor with a round face, a thin moustache and a small goatee, wearing a tall black official cap and a golden-ochre brocade robe"),
 'LIUDU': ('var/lord_green', "Liu Du, a sturdy provincial governor with a full black beard, wearing a tall black ornate official cap and a teal green robe with a dark collar"),
 'YANBAIHU': ('soldier', "Yan Baihu, a fierce bandit chief with his hair in a topknot, a thick black beard and glaring eyes, wearing dark iron lamellar armour over a dark red tunic and a red scarf at the neck, a broad sword at his hip"),
 'ZHAOFAN': ('var/off_purple', "Zhao Fan, a smooth-faced governor with a thin moustache, wearing a tall black official cap and a deep purple robe"),
 'ZHANGYAN': ('var/off_brown', "Zhang Yan, the lean agile leader of the Black Mountain bandits with a thin moustache and sharp eyes, wearing a black cloth headscarf, a plain black robe with a dark sash and leather bracers, a sword at his hip"),
 'ZHANGJIAO': ('var/lord_ochre', "Zhang Jue, the gaunt Daoist leader of the Yellow Turbans with a very long white beard and stern piercing eyes, wearing a tall black Daoist cap bound with a yellow cloth band and a flowing yellow robe, holding a wooden ritual sword"),
 'HEJIN': ('var/lord_purple', "He Jin, a heavy-set grand general with a thick black beard and a hot-tempered face, wearing a tall black official cap with a gold ornament and a purple robe with a gold brocade collar"),
 'GONGSUNDU': ('soldier', "Gongsun Du, a hard northeastern warlord with a full black beard, wearing a round fur cap with a bronze top and a heavy fur mantle over dark lamellar armour"),
 'HANXUAN': ('caocao', "Han Xuan, a stout bad-tempered governor with a full black beard and a scowl, wearing a tall black official cap and a dark red robe"),
 'MACHAO': ('var/sol_silver', "Ma Chao, a handsome fierce young warrior with a thin moustache, wearing a silver helmet with a long white plume, ornate silver armour with a lion-face breastplate, a white silk scarf at the neck and a pale grey cloak, holding a long spear upright"),
 'CAOPI': ('caocao', "Cao Pi, a cold elegant young emperor with a thin moustache, wearing a flat-topped black mian crown with strings of jade beads and a deep red robe with a gold patterned collar"),
 'CAORUI': ('var/lord_purple', "Cao Rui, a stern young emperor with a short black beard and moustache, wearing a flat-topped black mian crown with strings of jade beads and a deep purple brocade robe"),
 'SIMASHI': ('var/off_purple', "Sima Shi, a grim hard-faced regent with a black moustache and a short black beard, wearing a tall black official cap and a black robe with a dark grey collar"),
 'GUANQIUJIAN': ('soldier', "Guanqiu Jian, a hardened veteran general with a black beard and a grim face, wearing a round steel helmet and dark iron lamellar armour, a sword at his hip"),
 'LUKANG': ('var/lord_green', "Lu Kang, a calm upright young commander with a thin moustache and a small goatee, wearing a tall black official cap and a dark green robe with a black collar"),
}
LORDS31 = list(C)[list(C).index('GONGSUNZAN'):]
keys = sys.argv[3].split(',') if len(sys.argv) > 3 and sys.argv[3] not in ('', 'all') else [k for k in C if k not in LORDS31]
name = sys.argv[4] if len(sys.argv) > 4 else 'cast_02'
outdir = 'art/factory/candidates/' + ('cast2' if name == 'cast_02' else name)
if keys == ['LORDS']: keys = LORDS31
jobs = []
for k in keys:
    ref, desc = C[k]
    j = {'id': f'TK_CAST2_{k}', 'style': 'figure_hq', 'prompt': desc + ('' if ref is None else TAIL),
         'w': 832, 'h': 1248, 'seeds': seeds, 'steps': 9, 'out': outdir}
    if ref:
        j['init'] = f'art/factory/refs/fullbody/{ref}.png'; j['strength'] = strength
    jobs.append(j)
(ROOT / f'art/factory/jobs/{name}.json').write_text(json.dumps(jobs, ensure_ascii=False, indent=1), encoding='utf-8')
print(len(jobs), 'jobs ×', len(seeds), 'seeds')
