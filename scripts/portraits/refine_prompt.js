#!/usr/bin/env node
/* =========================================================================
 *  node scripts/portraits/refine_prompt.js --name 조조 --say "너무 젊다, 관모를 더 크게"
 *  node scripts/portraits/refine_prompt.js --name 조조 --add "a heavier jaw" --drop "smiling"
 *  node scripts/portraits/refine_prompt.js --list          쓸 수 있는 말 보기
 *
 *  검수하며 나온 한마디를 프롬프트 손질로 옮긴다.
 *  고치는 곳은 characters/{이름}.txt 의 맨 아래 「검수 반영」 칸이고,
 *  final/{이름}.txt 는 다시 만들어진다. 자동 생성분은 건드리지 않으므로
 *  특징표를 고쳐 다시 뽑아도 검수 반영분은 살아남는다.
 * ========================================================================= */
'use strict';
const fs = require('fs');
const path = require('path');
const { build } = require('./lib/roster');
const { load } = require('./lib/gamedata');
const P = require('./lib/prompt');

const ROOT = path.join(__dirname, '..', '..');
const DIR = path.join(ROOT, 'assets', 'portraits', 'prompts');
const MARK = '# ── 검수 반영 ──';

/* -------------------------------------------------------------------------
 *  자주 나오는 한마디 → 프롬프트 손질
 *    add  : 넣을 영어 구절        drop : 빼야 할 말(부분 일치로 지운다)
 *  여기에 한 줄 더하면 다음부터 그 말도 알아듣는다.
 * ---------------------------------------------------------------------- */
const RULES = [
  { say: ['너무 젊다', '젊어 보인다', '더 늙게'], drop: ['visibly young', 'in his twenties', 'smooth unlined'],
    add: ['clearly middle-aged or older, deep lines cut around the eyes and mouth, weathered skin'] },
  { say: ['너무 늙었다', '더 젊게'], drop: ['past sixty', 'deeply lined', 'an old man'],
    add: ['younger than he first appears, the skin still firm'] },
  { say: ['수염이 약하다', '수염을 더', '수염이 짧다'],
    add: ['the beard much fuller and heavier than usual, a dominant mass covering the jaw and chest'] },
  { say: ['수염이 너무 많다', '수염을 줄여'], drop: ['bristling', 'flaring outward'],
    add: ['the beard trimmed close and neat, not overgrown'] },
  { say: ['관모를 더 크게', '투구를 더 크게', '관이 약하다', '쓰개가 약하다'],
    add: ['the headgear made noticeably larger and taller, its outline the strongest shape in the picture, clearly separated from the dark background'] },
  { say: ['얼굴이 작다', '얼굴을 더 크게', '너무 멀다'],
    add: ['crop in tighter — the head fills the frame edge to edge, shoulders barely visible'] },
  { say: ['배경이 복잡하다', '배경을 단순하게'],
    add: ['the background reduced to one flat dark tone, absolutely nothing behind the figure'] },
  { say: ['너무 밝다', '어둡게'], add: ['a darker overall key, deeper shadows, the lit area confined to one side of the face'] },
  { say: ['너무 어둡다', '밝게'], add: ['raise the key light so the whole face reads clearly, no part of the face lost in shadow'] },
  { say: ['현대적이다', '너무 현대적'], drop: ['no digital gloss'],
    add: ['painted like a 1990s printed game box, slight paper grain and offset-print softness, no modern digital rendering whatsoever'] },
  { say: ['판타지 같다', '서양식'],
    add: ['strictly Han-Chinese costume of the 2nd century, lamellar and cloth only, no European plate, no spikes, no horns'] },
  { say: ['미형이다', '너무 잘생겼다', '구분이 안 된다'],
    add: ['an ordinary lived-in face rather than a handsome one, irregular features that make him instantly recognisable from any other officer'] },
  { say: ['인물 느낌이 약하다', '누군지 모르겠다'],
    add: ['exaggerate the one feature this man is remembered for until it cannot be mistaken'] },
  { say: ['정면이다', '각도를'], add: ['turn the head further into a clear three-quarter view, one cheek receding'] },
  { say: ['살을 더', '더 뚱뚱하게'], add: ['visibly heavier, the neck thick and the jaw softened by fat'] },
  { say: ['말랐으면', '더 야위게'], add: ['gaunt and hollow-cheeked, the bones showing through'] },
  { say: ['글자가 있다', '글씨'], add: ['absolutely no writing, characters, seals or marks anywhere in the image'] },
];

const argv = process.argv.slice(2);
const val = (n, d) => { const i = argv.indexOf(n); return i >= 0 && argv[i + 1] ? argv[i + 1] : d; };
const all = n => argv.reduce((a, v, i) => (argv[i] === n ? [...a, argv[i + 1]] : a), []).filter(Boolean);

if (argv.includes('--list')) {
  console.log('알아듣는 말 :\n');
  RULES.forEach(r => console.log('  ' + r.say.join(' / ')));
  console.log('\n이 밖의 손질은 --add "영어 구절" · --drop "지울 말" 로 직접 넣습니다.');
  process.exit(0);
}

const name = val('--name', null);
if (!name) { console.error('쓰는 법: --name 조조 --say "너무 젊다"'); process.exit(1); }

const chPath = path.join(DIR, 'characters', name + '.txt');
if (!fs.existsSync(chPath)) {
  console.error(`${name} 의 프롬프트가 없습니다. 먼저 node scripts/portraits/build_prompts.js --names ${name}`);
  process.exit(1);
}

/* 한마디 해석 */
const said = (val('--say', '') || '').split(/[,，]/).map(s => s.trim()).filter(Boolean);
const adds = [...all('--add')];
const drops = [...all('--drop')];
const unknown = [];
said.forEach(s => {
  const hit = RULES.find(r => r.say.some(k => s.includes(k)));
  if (!hit) { unknown.push(s); return; }
  adds.push(...(hit.add || []));
  drops.push(...(hit.drop || []));
});

if (!adds.length && !drops.length) {
  console.error('바꿀 내용이 없습니다.' + (unknown.length ? ` 못 알아들은 말: ${unknown.join(', ')}` : ''));
  console.error('--list 로 알아듣는 말을 보거나 --add "영어 구절" 로 직접 넣어 주세요.');
  process.exit(1);
}

/* 고치기 —  자동 생성분과 검수 반영분을 나눠서 다룬다 */
const raw = fs.readFileSync(chPath, 'utf8').split('\n');
const at = raw.findIndex(l => l.startsWith(MARK));
const head = at >= 0 ? raw.slice(0, at) : raw;
const tail = at >= 0 ? raw.slice(at + 1) : [];

const kept = head.filter(l => {
  if (!l.trim() || l.startsWith('#')) return true;
  return !drops.some(d => l.toLowerCase().includes(d.toLowerCase()));
});
const dropped = head.length - kept.length;

const refined = [...tail.map(s => s.trim()).filter(s => s && !s.startsWith('#'))];
adds.forEach(a => { if (!refined.includes(a)) refined.push(a); });

const stamp = `#   ${new Date().toISOString().slice(0, 10)}  "${val('--say', '') || adds.join(' / ')}"`;
const outLines = [...kept];
while (outLines.length && !outLines[outLines.length - 1].trim()) outLines.pop();
outLines.push('', MARK, stamp, ...refined, '');
fs.writeFileSync(chPath, outLines.join('\n'));

/* final 다시 만들기 */
const { rows } = build();
const row = rows.find(r => r.name === name);
const body = outLines.map(s => s.trim()).filter(s => s && !s.startsWith('#'));
const final = [...P.styleBase(), ...body, ...P.CONSTRAINTS].join(', ').replace(/\s+/g, ' ').trim();
fs.writeFileSync(path.join(DIR, 'final', name + '.txt'), final + '\n');

console.log(`${name} 프롬프트를 고쳤습니다.`);
if (dropped) console.log(`  뺀 줄 ${dropped}`);
adds.forEach(a => console.log(`  + ${a.slice(0, 76)}${a.length > 76 ? '…' : ''}`));
if (unknown.length) console.log(`  ※ 못 알아들은 말: ${unknown.join(', ')} —  --add 로 직접 넣어 주세요.`);
console.log(`\n다시 그리려면 : node scripts/portraits/generate_batch.js --names ${name} --force --batch 02`);
