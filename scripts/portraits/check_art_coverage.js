#!/usr/bin/env node
/* =========================================================================
 *  node scripts/portraits/check_art_coverage.js [--md]
 *
 *  지금 어디까지 왔는지 한눈에 본다.
 *    ① js/art.js 에 이미 들어간 인물
 *    ② 선택본(source/)은 있는데 art.js 에 아직 안 들어간 인물  ← 지금 할 일
 *    ③ 후보만 있고 아직 못 고른 인물                          ← 검수할 일
 *    ④ 프롬프트만 있고 아직 안 그린 인물                      ← 생성할 일
 *    ⑤ 아직 아무것도 없는 인물
 *
 *  --md 를 주면 표를 파일로 남긴다 (assets/portraits/reports/coverage.md).
 * ========================================================================= */
'use strict';
const fs = require('fs');
const path = require('path');
const { build } = require('./lib/roster');

const ROOT = path.join(__dirname, '..', '..');
const P = path.join(ROOT, 'assets', 'portraits');
const IMG = /\.(png|jpg|jpeg|webp)$/i;

const { rows } = build();

const hasSource = n => ['png', 'jpg', 'jpeg', 'webp']
  .some(e => fs.existsSync(path.join(P, 'source', `${n}.${e}`)));
const candCount = n => {
  const d = path.join(P, 'candidates', n);
  return fs.existsSync(d) ? fs.readdirSync(d).filter(f => IMG.test(f)).length : 0;
};
const hasPrompt = n => fs.existsSync(path.join(P, 'prompts', 'final', n + '.txt'));

const bucket = { inArt: [], sourceOnly: [], candOnly: [], promptOnly: [], nothing: [] };
rows.forEach(r => {
  if (r.has_art) bucket.inArt.push(r);
  else if (hasSource(r.name)) bucket.sourceOnly.push(r);
  else if (candCount(r.name) > 0) bucket.candOnly.push(r);
  else if (hasPrompt(r.name)) bucket.promptOnly.push(r);
  else bucket.nothing.push(r);
});

const N = rows.length;
const pct = a => `${a.length}명 (${Math.round(a.length / N * 100)}%)`;
const names = a => a.map(r => r.name).join(' · ') || '(없음)';

const L = [];
L.push(`# 삽화 진행 현황  —  ${new Date().toISOString().slice(0, 10)}`);
L.push('');
L.push(`전체 ${N}명`);
L.push('');
L.push('| 단계 | 인원 | 뜻 |');
L.push('|---|---|---|');
L.push(`| ① art.js 반영 완료 | ${pct(bucket.inArt)} | 게임에 도트 초상이 뜬다 |`);
L.push(`| ② 선택본 있음, 미반영 | ${pct(bucket.sourceOnly)} | **pixelize 로 도트화할 차례** |`);
L.push(`| ③ 후보만 있음 | ${pct(bucket.candOnly)} | **사람이 고를 차례** |`);
L.push(`| ④ 프롬프트만 있음 | ${pct(bucket.promptOnly)} | **생성할 차례** |`);
L.push(`| ⑤ 아직 없음 | ${pct(bucket.nothing)} | 특징표 얼굴로 대체 중 |`);
L.push('');

[['② 도트화 대기 (선택본 있음)', bucket.sourceOnly],
 ['③ 검수 대기 (후보 있음)', bucket.candOnly],
 ['④ 생성 대기 (프롬프트 있음)', bucket.promptOnly]].forEach(([t, a]) => {
  if (!a.length) return;
  L.push(`## ${t} — ${a.length}명`);
  L.push('');
  L.push(names(a));
  L.push('');
});

L.push('## ⑤ 아직 손대지 않은 인물 —  비중 등급별');
L.push('');
['S', 'A', 'B', 'C'].forEach(p => {
  const a = bucket.nothing.filter(r => r.priority === p);
  if (a.length) L.push(`- **${p}** (${a.length}명) : ${names(a)}`);
});
L.push('');

const out = L.join('\n');
if (process.argv.includes('--md')) {
  fs.mkdirSync(path.join(P, 'reports'), { recursive: true });
  fs.writeFileSync(path.join(P, 'reports', 'coverage.md'), out);
  console.log('→ assets/portraits/reports/coverage.md');
}
console.log(out);

/* 할 일이 남았으면 0 이 아닌 값으로 끝낸다 —  나중에 자동 점검에 쓸 수 있게 */
if (process.argv.includes('--strict') && bucket.inArt.length < N) process.exit(1);
