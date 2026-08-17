#!/usr/bin/env node
/* =========================================================================
 *  node scripts/portraits/build_prompts.js [--only S,A] [--names 조조,관우]
 *                                          [--no-names] [--all]
 *
 *  assets/portraits/prompts/characters/{이름}.txt   2층만 (사람이 읽고 고치는 곳)
 *  assets/portraits/prompts/final/{이름}.txt        1+2+3층 합본 (생성기에 넣는 것)
 *
 *  기본값은 주요 40명(S·A). --all 을 주면 181명 전원.
 *
 *  characters/ 파일을 사람이 고쳐 두었으면 그 내용을 살려서 final 을 다시 만든다.
 *  (맨 윗줄 주석에 '# locked' 를 적어 두면 자동 생성이 건드리지 않는다)
 * ========================================================================= */
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { build } = require('./lib/roster');
const { load } = require('./lib/gamedata');
const P = require('./lib/prompt');

const ROOT = path.join(__dirname, '..', '..');
const DIR = path.join(ROOT, 'assets', 'portraits', 'prompts');
const CH = path.join(DIR, 'characters');
const FIN = path.join(DIR, 'final');
[CH, FIN].forEach(d => fs.mkdirSync(d, { recursive: true }));

/* ── 인자 ─────────────────────────────────────────────────────────── */
const argv = process.argv.slice(2);
const flag = n => argv.includes(n);
const val = n => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : null; };
const opts = { noNames: flag('--no-names') };

const { rows } = build();
const { FACES } = load();

let targets;
if (val('--names')) {
  const want = val('--names').split(',').map(s => s.trim()).filter(Boolean);
  targets = rows.filter(r => want.includes(r.name));
  const miss = want.filter(n => !rows.some(r => r.name === n));
  if (miss.length) console.warn(`※ 무장 명단에 없는 이름은 건너뜁니다: ${miss.join(', ')}`);
} else if (flag('--all')) {
  targets = rows;
} else {
  const tiers = (val('--only') || 'S,A').split(',').map(s => s.trim());
  targets = rows.filter(r => tiers.includes(r.priority));
}

let made = 0, kept = 0, locked = 0;
const editedNames = [];
/* -------------------------------------------------------------------------
 *  파일 하나를 두 칸으로 나눠 다룬다.
 *
 *    윗칸 —  자동 생성분. 특징표에서 나온다.
 *    아랫칸 —  「검수 반영」 아래. 사람의 판단. 절대 건드리지 않는다.
 *
 *  윗칸을 다시 만들어도 되는지는 헤더에 적어 둔 auto-sha 로 가린다.
 *  내용을 견주지 않는 까닭 :  낱말표나 손질을 고치면 예전 파일이 전부
 *  "사람이 고친 것" 으로 잘못 잡혀 스타일 변경이 조용히 막힌다.
 *  sha 를 쓰면 사람이 실제로 손댄 파일만 지켜진다.
 * ---------------------------------------------------------------------- */
const MARK = '# ── 검수 반영 ──';
const sha = s => crypto.createHash('sha1').update(s.join('\n')).digest('hex').slice(0, 12);

for (const row of targets) {
  const F = FACES[row.name];
  if (!F) { console.warn(`※ 특징표가 없어 건너뜁니다: ${row.name}`); continue; }

  const chPath = path.join(CH, row.name + '.txt');
  const auto = P.characterLines(row, F, opts);
  let top = auto, refined = [], edited = false;

  if (fs.existsSync(chPath)) {
    const raw = fs.readFileSync(chPath, 'utf8');
    if (/^#\s*locked/m.test(raw)) {
      const z = zones(raw);
      top = z.top; refined = z.refined; locked++;
    } else {
      const z = zones(raw);
      refined = z.refined;
      const recorded = (raw.match(/^#\s*auto-sha:\s*(\w+)/m) || [])[1];
      /* 사람이 윗칸을 손댔으면 그대로 둔다. 아니면 새로 만든 것으로 갈아 끼운다 */
      if (recorded && sha(z.top) !== recorded) { top = z.top; edited = true; kept++; }
    }
  }

  const body = [...top, ...refined];
  writeCharacter(chPath, row, top, refined);

  const final = [...P.styleBase(), ...body, ...P.CONSTRAINTS].join(', ').replace(/\s+/g, ' ').trim();
  fs.writeFileSync(path.join(FIN, row.name + '.txt'), final + '\n');
  made++;
  if (edited) editedNames.push(row.name);
}

/* 파일을 윗칸·아랫칸으로 가른다 */
function zones(raw) {
  const lines = raw.split('\n');
  const at = lines.findIndex(l => l.startsWith(MARK));
  const clean = a => a.map(s => s.trim()).filter(s => s && !s.startsWith('#'));
  return at >= 0
    ? { top: clean(lines.slice(0, at)), refined: clean(lines.slice(at + 1)) }
    : { top: clean(lines), refined: [] };
}

function writeCharacter(p, row, top, refined) {
  const head = [
    `# ${row.name}${row.courtesy ? ' (자 ' + row.courtesy + ')' : ''} —  인물 고정 속성 (프롬프트 2층)`,
    `# 세력 ${row.faction_group}/${row.faction} · 비중 ${row.priority} · 시나리오 ${row.scenarios}/16 등장`,
    row.notes_summary ? `# 외형 근거 : ${row.notes_summary}` : null,
    `# auto-sha: ${sha(top)}`,
    `#   이 줄은 자동 생성분이 그대로인지 가리는 표식입니다. 손대지 마세요.`,
    `#   아래를 고치면 build_prompts.js 가 그 내용을 지키고 final/ 만 다시 만듭니다.`,
    `#   자동 갱신을 아예 막으려면 '# locked' 한 줄을 남겨 두세요.`,
    '',
  ].filter(Boolean);
  const tail = refined.length ? ['', MARK, ...refined] : [];
  fs.writeFileSync(p, head.concat(top, tail).join('\n') + '\n');
}

console.log(`프롬프트 ${made}명 작성 → assets/portraits/prompts/final/`);
if (kept) console.log(`  사람이 손댄 ${kept}명(${editedNames.join(' · ')})은 그대로 두고 합본만 다시 만들었습니다.`);
if (locked) console.log(`  잠금(# locked) ${locked}명은 건드리지 않았습니다.`);
