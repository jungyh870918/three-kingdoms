#!/usr/bin/env node
/* =========================================================================
 *  node scripts/portraits/build_roster.js
 *
 *  data/portrait-roster.json        181명 전원 + 상태
 *  data/portrait-priority-top40.json 주요 40명 + 선정 이유
 *
 *  이미 있는 파일의 진행 상태(prompt_status·generation_status)는 살려 둔다.
 *  다시 돌려도 사람이 해 둔 작업이 지워지지 않는다.
 * ========================================================================= */
'use strict';
const fs = require('fs');
const path = require('path');
const { build } = require('./lib/roster');

const ROOT = path.join(__dirname, '..', '..');
const OUT = path.join(ROOT, 'data');
const ROSTER = path.join(OUT, 'portrait-roster.json');
const TOP40 = path.join(OUT, 'portrait-priority-top40.json');

const { rows, missing, substitutes } = build();

/* 진행 상태 이어받기 */
let prev = {};
if (fs.existsSync(ROSTER)) {
  try {
    const old = JSON.parse(fs.readFileSync(ROSTER, 'utf8'));
    (old.characters || []).forEach(c => { prev[c.name] = c; });
  } catch (e) { console.warn('이전 명단을 읽지 못했습니다 —  새로 만듭니다.', e.message); }
}
rows.forEach(r => {
  const p = prev[r.name];
  if (!p) return;
  r.prompt_status = p.prompt_status || r.prompt_status;
  r.generation_status = p.generation_status || r.generation_status;
});

/* 실제 파일을 보고 상태를 고쳐 준다 —  JSON 이 사실과 어긋나지 않게 */
const P = path.join(ROOT, 'assets', 'portraits');
rows.forEach(r => {
  if (fs.existsSync(path.join(P, 'prompts', 'final', r.name + '.txt'))) {
    if (r.prompt_status === 'none') r.prompt_status = 'generated';
  }
  const cand = path.join(P, 'candidates', r.name);
  if (fs.existsSync(cand) && fs.readdirSync(cand).some(f => /\.(png|jpg|jpeg|webp)$/i.test(f))) {
    if (r.generation_status === 'none' || r.generation_status === 'queued') r.generation_status = 'generated';
  }
  if (fs.existsSync(path.join(P, 'source', r.name + '.png')) ||
      fs.existsSync(path.join(P, 'source', r.name + '.jpg'))) r.generation_status = 'selected';
  if (r.has_art) r.generation_status = 'pixelized';
});

const byPri = p => rows.filter(r => r.priority === p).length;
const roster = {
  generated_by: 'scripts/portraits/build_roster.js',
  source: ['js/data.js', 'js/faces.js', 'js/bios.js', 'js/lore.js', 'docs/faces-notes.md'],
  total: rows.length,
  counts: {
    has_art: rows.filter(r => r.has_art).length,
    no_art: rows.filter(r => !r.has_art).length,
    S: byPri('S'), A: byPri('A'), B: byPri('B'), C: byPri('C'),
  },
  requested_but_absent: missing.filter(n => !rows.some(r => r.name === n)),
  substitutes,
  characters: rows,
};
fs.writeFileSync(ROSTER, JSON.stringify(roster, null, 2) + '\n');

/* 주요 40명 —  선정 이유를 사람이 읽을 수 있게 적는다 */
const reasonOf = r => {
  const bits = [];
  if (r.is_ruler) bits.push('군주 — 시나리오 선택 화면에 초상이 크게 걸린다');
  if (r.scenarios >= 8) bits.push(`시나리오 ${r.scenarios}/16 등장 — 가장 자주 보이는 얼굴`);
  else if (r.scenarios > 0) bits.push(`시나리오 ${r.scenarios}/16 등장`);
  else bits.push('재야 — 등용 화면에서 노출된다');
  const [mu, ji] = r.stats;
  if (mu >= 90) bits.push(`무력 ${mu} — 전투 화면 노출이 잦다`);
  if (ji >= 90) bits.push(`지력 ${ji} — 계략 화면 노출이 잦다`);
  if (r.notes_summary) bits.push(`외형 근거 있음: ${r.notes_summary}`);
  return bits.join(' · ');
};
const top40 = rows.filter(r => r.priority === 'S' || r.priority === 'A');
fs.writeFileSync(TOP40, JSON.stringify({
  generated_by: 'scripts/portraits/build_roster.js',
  note: '기획 요청 1차 20명(S) + 게임 내 비중 점수 상위(A). 점수 산식은 scripts/portraits/lib/roster.js 참고.',
  total: top40.length,
  characters: top40.map(r => ({
    name: r.name, courtesy: r.courtesy, priority: r.priority, score: r.score,
    faction: r.faction, faction_group: r.faction_group, is_ruler: r.is_ruler,
    scenarios: r.scenarios, age_band: r.age_band,
    reason: reasonOf(r),
  })),
}, null, 2) + '\n');

console.log(`명단 ${rows.length}명 → data/portrait-roster.json`);
console.log(`  삽화 있음 ${roster.counts.has_art} · 없음 ${roster.counts.no_art}`);
console.log(`  S ${roster.counts.S} · A ${roster.counts.A} · B ${roster.counts.B} · C ${roster.counts.C}`);
if (roster.requested_but_absent.length)
  console.log(`  ※ 기획 요청이지만 게임 데이터에 없는 이름: ${roster.requested_but_absent.join(', ')} → 대체 ${substitutes.join(', ')}`);
console.log(`주요 ${top40.length}명 → data/portrait-priority-top40.json`);
