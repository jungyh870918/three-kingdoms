"""이벤트 배우 · 단역을 고품질(figure_hq)로 다시 굽는 작업 목록을 만든다.

정본 전신(art/chatgpt-archive MASTER 029~039 → art/factory/refs/fullbody/)을 img2img 의 밑그림으로 깔아
붓질 · 비례 · 옷감 묘사를 물려받고, 인물 · 옷은 프롬프트로 바꾼다.
usage: python3 art/factory/build_actor_hq_jobs.py STRENGTH [SEEDS]  →  art/factory/jobs/actors_hq.json
"""
import json, sys
from pathlib import Path
ROOT = Path(__file__).resolve().parents[2]
J = ROOT / 'art/factory/jobs'
strength = float(sys.argv[1]); seeds = [int(s) for s in (sys.argv[2] if len(sys.argv) > 2 else '21,22').split(',')]
old = {j['id']: j for f in ('actors_01.json', 'figures_01.json') for j in json.load(open(J / f))}
REF = {  # 실루엣이 가장 가까운 정본
    'ZHUGELIANG': 'zhuge', 'LIUBEI': 'caocao', 'CAOCAO': 'caocao', 'GUANYU': 'soldier', 'ZHANGFEI': 'soldier', 'LUBU': 'soldier',
    'SUNQUAN': 'caocao', 'ZHOUYU': 'official', 'SIMAYI': 'official', 'DONGZHUO': 'caocao', 'YUANSHAO': 'caocao', 'ZHAOYUN': 'soldier',
    'XUSHU': 'official', 'SIMAHUI': 'official', 'SUNCE': 'soldier', 'SUNJIAN': 'soldier',
    'GEN_GENERAL_A': 'soldier', 'GEN_GENERAL_B': 'soldier', 'GEN_STRATEGIST_A': 'read', 'GEN_STRATEGIST_B': 'listen',
    'GEN_LORD': 'caocao', 'GEN_ELDER': 'listen', 'GEN_LADY': 'official', 'GEN_BARBARIAN': 'messenger',
    'GUARD_HALBERD': 'soldier', 'GUARD_SPEAR': 'soldier', 'OFFICIAL_BOW': 'listen', 'OFFICIAL_KNEEL': None, 'SCRIBE': 'read',
    'MAID': 'official', 'MESSENGER': None, 'BANNER': 'soldier', 'ARCHER': 'messenger', 'PEASANT': 'messenger',
}
jobs = []
for k, ref in REF.items():
    src = old.get(f'TK_ACTOR_{k}_101') or old.get(f'TK_FIG_{k}_101')
    kind = 'ACTOR' if f'TK_ACTOR_{k}_101' in old else 'FIG'
    j = {'id': f'TK_{kind}HQ_{k}_201', 'style': 'figure_hq', 'prompt': src['prompt'], 'w': 832, 'h': 1248,
         'seeds': seeds, 'steps': 9, 'out': 'art/factory/candidates/actor_hq'}
    if ref:   # 무릎 꿇은 자세는 정본에 없어 글만으로
        j['init'] = f'art/factory/refs/fullbody/{ref}.png'; j['strength'] = strength
    jobs.append(j)
(J / 'actors_hq.json').write_text(json.dumps(jobs, ensure_ascii=False, indent=1), encoding='utf-8')
print(len(jobs), 'jobs ×', len(seeds), 'seeds')
