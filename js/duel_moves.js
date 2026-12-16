/* =========================================================================
 *  일기토 필살기를 쓰는 장수 — 이름 → 그림 열쇠 (무력 82 이상, 마흔여덟)
 *
 *  필살기는 하나의 셈뿐이다(js/duel.js special): 기세가 차면 한 판에 한 번, 크게 치고 상대는 받아치지 못한다.
 *  수 이름 · 갈래 · 대사는 두지 않는다 — 2026-12-16 사용자 지시(«RPG 필살기처럼 하지 말 것»).
 *  그림: assets/art/duel/<열쇠>_1 · _2 · _3.webp — 먹 펜화 키 프레임(준비 · 일격 · 잔상).
 *  그림이 아직 없는 장수도 필살기는 쓴다(컷인만 없다). 일감 art/factory/build_duel_frames.py
 * ========================================================================= */
const DUEL_HEROES = {
  '여포': 'LUBU', '장비': 'ZHANGFEI', '관우': 'GUANYU', '마초': 'MACHAO', '조운': 'ZHAOYUN', '문앙': 'WENYANG',
  '전위': 'DIANWEI', '황충': 'HUANGZHONG', '서저': 'XUCHU', '방덕': 'PANGDE', '손책': 'SUNCE', '감녕': 'GANNING',
  '태사자': 'TAISHICI', '문추': 'WENCHOU', '장료': 'ZHANGLIAO', '위연': 'WEIYAN', '장포': 'ZHANGBAO', '안량': 'YANLIANG',
  '맹획': 'MENGHUO', '하후연': 'XIAHOUYUAN', '강유': 'JIANGWEI', '하후돈': 'XIAHOUDUN', '서황': 'XUHUANG', '등애': 'DENGAI',
  '관흥': 'GUANXING', '손견': 'SUNJIAN', '주태': 'ZHOUTAI', '고순': 'GAOSHUN', '화웅': 'HUAXIONG', '마등': 'MATENG',
  '장합': 'ZHANGHE', '능통': 'LINGTONG', '악진': 'YUEJIN', '왕평': 'WANGPING', '황개': 'HUANGGAI', '정보': 'CHENGPU',
  '정봉': 'DINGFENG', '공손찬': 'GONGSUNZAN', '장임': 'ZHANGREN', '장수': 'ZHANGXIU', '조인': 'CAOREN', '마대': 'MADAI',
  '관평': 'GUANPING', '한당': 'HANDANG', '여몽': 'LUMENG', '동탁': 'DONGZHUO', '고람': 'GAOLAN', '하후패': 'XIAHOUBA',
};
