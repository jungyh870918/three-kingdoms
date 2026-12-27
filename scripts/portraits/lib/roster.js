/* =========================================================================
 *  명단 만들기 —  181명 전원에 세력·비중·나이대·근거를 붙인다.
 *
 *  손으로 적은 목록이 아니라 게임 데이터에서 계산한다. 무장이 늘거나
 *  시나리오가 바뀌면 다시 돌리기만 하면 된다.
 * ========================================================================= */
'use strict';
const fs = require('fs');
const path = require('path');
const { load, ROOT } = require('./gamedata');

/* -------------------------------------------------------------------------
 *  이야기 비중 —  이벤트·사서·명성 글에 이름이 몇 번 나오는가.
 *  능력치나 시나리오 배치가 잡아내지 못하는 "얼굴이 자주 보이는 정도"다.
 *  육손·순욱·곽가처럼 군주가 아니면서 서사가 두꺼운 인물이 여기서 올라온다.
 * ---------------------------------------------------------------------- */
const NARRATIVE_FILES = ['js/events.js', 'js/story.js', 'js/annals.js', 'js/renown.js'];

/* 보통명사와 겹치는 이름 —  세는 값을 믿을 수 없어 절반만 인정한다.
 * (장수將帥, 이유理由, 여건與件, 전해傳-, 서서徐徐 …) */
const AMBIGUOUS = new Set(['장수', '이유', '여건', '전해', '서서', '고람', '주환', '손유', '국의']);

let mentionCache = null;
function mentions(names) {
  if (mentionCache) return mentionCache;
  let txt = '';
  for (const f of NARRATIVE_FILES) {
    const p = path.join(ROOT, f);
    if (fs.existsSync(p)) txt += '\n' + fs.readFileSync(p, 'utf8');
  }
  mentionCache = {};
  names.forEach(n => {
    const c = txt.split(n).length - 1;
    mentionCache[n] = AMBIGUOUS.has(n) ? Math.round(c / 2) : c;
  });
  return mentionCache;
}

/* 군주 계보 → 큰 세력. 시나리오의 군주 이름을 묶는다. */
const GROUP = {
  /* 관구검·육항은 후반 시나리오에서 군주로 배치되지만 독립 군벌이 아니라
   * 각각 위·오의 장수다. 넣어 두지 않으면 '군웅' 으로 떨어져 엉뚱한 배경을 받는다. */
  위: ['조조', '조비', '조예', '사마의', '사마사', '사마소', '관구검'],
  촉: ['유비', '유선'],
  오: ['손견', '손책', '손권', '육항', '손량'],
};
function groupOfRuler(ruler) {
  for (const [g, rs] of Object.entries(GROUP)) if (rs.includes(ruler)) return g;
  return '군웅';
}

/* -------------------------------------------------------------------------
 *  세력 —  16개 시나리오를 훑어 어느 군주 밑에 가장 자주 있었는지 센다.
 *  재야(어느 시나리오에도 배치되지 않은 인물)는 '재야'로 남는다.
 * ---------------------------------------------------------------------- */
function factions(SCENARIOS) {
  const serve = {};   // 이름 → {군주: 횟수}
  const ruled = {};   // 이름 → 군주로 등장한 시나리오 수
  const seen = {};    // 이름 → 등장한 시나리오 수

  SCENARIOS.forEach(sc => {
    const here = new Set();
    (sc.clans || []).forEach(([ruler, , placements]) => {
      ruled[ruler] = (ruled[ruler] || 0) + 1;
      (placements || []).forEach(([, names]) => {
        String(names).split(/\s+/).filter(Boolean).forEach(n => {
          (serve[n] = serve[n] || {})[ruler] = (serve[n][ruler] || 0) + 1;
          here.add(n);
        });
      });
    });
    here.forEach(n => { seen[n] = (seen[n] || 0) + 1; });
  });

  return { serve, ruled, seen };
}

/* -------------------------------------------------------------------------
 *  나이대 —  특징표에서 읽는다. 상상하지 않는다.
 *    young 표식 → 청년,  흰머리/백장수염 → 노년,  회색 머리 → 장년 후반
 * ---------------------------------------------------------------------- */
function ageBand(F) {
  if (F.young) return { band: 'young', text: 'in his twenties, youthful and unlined' };
  if (F.hair === 'white' || F.beard === 'whitelong')
    return { band: 'old', text: 'an old man past sixty, deeply lined' };
  if (F.hair === 'gray') return { band: 'elder', text: 'in his fifties, greying but vigorous' };
  return { band: 'prime', text: 'in his thirties to forties, at full strength' };
}

/* -------------------------------------------------------------------------
 *  비중 점수 —  왜 이 인물을 먼저 그리는가를 숫자로 남긴다.
 *    군주   25점 (시나리오 선택 화면에 초상이 크게 걸린다)
 *    등장   시나리오당 2.5점, 최대 30 (자주 보이는 얼굴일수록 먼저 필요하다)
 *    서사   이벤트·사서 언급수 ×1.2, 최대 40 (읽는 중에 초상이 뜬다)
 *    능력   최고 능력치와 총합 (게임 안에서 실제로 많이 쓰이는 무장)
 *    실록   LORE 항목이 있으면 5점
 *
 *  네 갈래를 섞는 까닭 : 군주만 보면 사섭·장연 같은 변방 군주가 올라오고,
 *  능력치만 보면 서사가 없는 무장이 올라온다. 셋을 겹쳐야 실제로 화면에
 *  자주 뜨는 얼굴이 앞에 온다.
 * ---------------------------------------------------------------------- */
function score(name, d, f, men) {
  const st = d.GENERALS[name] || [];
  const [mu, ji, jeong, mae, yuk, su] = st;
  const top = Math.max(mu || 0, ji || 0);
  const sum = (mu || 0) + (ji || 0) + (jeong || 0) + (mae || 0) + (yuk || 0) + (su || 0);
  let s = 0;
  s += (f.ruled[name] || 0) > 0 ? 25 : 0;
  s += Math.min(30, (f.seen[name] || 0) * 2.5);
  s += Math.min(40, (men[name] || 0) * 1.2);
  s += (top - 60) * 0.5;
  s += (sum - 300) * 0.04;
  s += d.LORE[name] ? 5 : 0;
  return Math.round(s * 10) / 10;
}

/* 1차 생성 대상 —  기획 요청 목록. 게임 데이터에 있는 이름만 남긴다. */
const REQUESTED_FIRST = [
  '조조', '유비', '손권', '관우', '장비', '여포', '제갈량', '사마의', '주유', '동탁',
  '조운', '마초', '황충', '하후돈', '손책', '원소', '원술', '장료',
];
/* 기획 요청 중 게임 데이터에 없는 이름 —  대체 인물을 쓴다 (docs/portrait-priority.md 참고) */
const REQUESTED_MISSING = { 초선: '왕윤', 동승: null };  // 동승 → 점수 1위로 자동 대체

function build() {
  const d = load();
  const f = factions(d.SCENARIOS);
  const names = Object.keys(d.GENERALS);
  const men = mentions(names);

  const rows = names.map(name => {
    const F = d.FACES[name] || {};
    const note = d.notes[name] || {};
    const bio = d.BIOS[name] || [];
    const served = f.serve[name] || {};
    const ruler = Object.entries(served).sort((a, b) => b[1] - a[1])[0];
    const isRuler = (f.ruled[name] || 0) > 0;
    const lord = isRuler ? name : (ruler ? ruler[0] : null);
    const age = ageBand(F);

    return {
      name,
      courtesy: bio[0] && bio[0] !== '—' ? bio[0] : null,
      has_art: !!d.ART[name],
      has_face: !!d.FACES[name],
      faction: lord || '재야',
      faction_group: lord ? groupOfRuler(lord) : '재야',
      is_ruler: isRuler,
      scenarios: f.seen[name] || 0,
      mentions: men[name] || 0,
      stats: d.GENERALS[name],
      age_band: age.band,
      notes_summary: note.basis || null,
      shape_note: note.shape || null,
      score: score(name, d, f, men),
      priority: null,          // 아래에서 매긴다
      prompt_status: 'none',   // none | generated | refined
      generation_status: 'none', // none | queued | generated | selected | pixelized
    };
  });

  /* 점수 순위 */
  const ranked = [...rows].sort((a, b) => b.score - a.score);

  /* S = 기획이 지정한 1차 대상 + 자동 대체 2명 */
  const first = REQUESTED_FIRST.filter(n => rows.some(r => r.name === n));
  const sub = [];
  if (REQUESTED_MISSING['초선']) sub.push(REQUESTED_MISSING['초선']);
  for (const r of ranked) {                       // 동승 대체 : 아직 안 뽑힌 최고 점수
    if (first.length + sub.length >= 20) break;
    if (!first.includes(r.name) && !sub.includes(r.name)) sub.push(r.name);
  }
  const S = new Set([...first, ...sub].slice(0, 20));

  /* A = S 를 뺀 점수 상위 —  S 와 합쳐 40명 */
  const A = new Set();
  for (const r of ranked) {
    if (S.size + A.size >= 40) break;
    if (!S.has(r.name)) A.add(r.name);
  }
  /* B = 그다음 60명, C = 나머지 */
  const B = new Set();
  for (const r of ranked) {
    if (B.size >= 60) break;
    if (!S.has(r.name) && !A.has(r.name)) B.add(r.name);
  }

  rows.forEach(r => {
    r.priority = S.has(r.name) ? 'S' : A.has(r.name) ? 'A' : B.has(r.name) ? 'B' : 'C';
  });

  rows.sort((a, b) => ('SABC'.indexOf(a.priority) - 'SABC'.indexOf(b.priority)) || b.score - a.score);
  return { rows, missing: Object.keys(REQUESTED_MISSING), substitutes: sub, data: d };
}

module.exports = { build, ageBand, groupOfRuler, REQUESTED_FIRST, REQUESTED_MISSING };
