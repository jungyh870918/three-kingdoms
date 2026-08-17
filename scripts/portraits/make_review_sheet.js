#!/usr/bin/env node
/* =========================================================================
 *  node scripts/portraits/make_review_sheet.js [--batch 01]
 *
 *  사람이 후보를 고르는 자리를 만든다.
 *    reports/review-sheet-batch-XX.md    적어 넣는 시트
 *    reports/review-batch-XX.html        나란히 놓고 눈으로 고르는 화면
 *    reports/picks-batch-XX.txt          고른 결과를 적는 빈 양식
 *
 *  장단점은 사람이 적는다. 여기서는 "무엇을 봐야 하는지"만 미리 적어 둔다 —
 *  인물마다 봐야 할 대목이 다르기 때문이다(관우면 수염 길이와 홍안, 하후돈이면 안대).
 * ========================================================================= */
'use strict';
const fs = require('fs');
const path = require('path');
const { build } = require('./lib/roster');
const { readManifest } = require('./build_manifest');
const { load } = require('./lib/gamedata');
const V = require('./lib/vocab');

const ROOT = path.join(__dirname, '..', '..');
const P = path.join(ROOT, 'assets', 'portraits');

const argv = process.argv.slice(2);
const val = (n, d) => { const i = argv.indexOf(n); return i >= 0 && argv[i + 1] ? argv[i + 1] : d; };
const BATCH = val('--batch', '01');

const { rows } = build();
const { FACES } = load();

const byName = {}; rows.forEach(r => { byName[r.name] = r; });
const dir = path.join(P, 'candidates');
const names = fs.existsSync(dir)
  ? fs.readdirSync(dir).filter(n => fs.statSync(path.join(dir, n)).isDirectory())
  : [];
const targets = names
  .map(n => ({ row: byName[n], m: readManifest(n) }))
  .filter(t => t.row && t.m && (!val('--batch', null) || t.m.batch === BATCH || !t.m.batch))
  .sort((a, b) => (b.row.score || 0) - (a.row.score || 0));

if (!targets.length) {
  console.error('검수할 후보가 없습니다. 먼저 generate_batch.js 를 돌려 주세요.');
  process.exit(1);
}

/* -------------------------------------------------------------------------
 *  이 인물에서 꼭 봐야 할 대목 —  특징표에서 뽑는다.
 *  실루엣을 가르는 것(쓰개·수염·얼굴폭)과 그 인물만의 표식을 앞세운다.
 * ---------------------------------------------------------------------- */
function checkpoints(row) {
  const F = FACES[row.name] || {};
  const c = [];
  c.push(`쓰개가 ${V.HAT_KO[F.hat] || F.hat}인가`);
  c.push(F.beard === 'none' ? '수염이 없는가' : `수염이 ${V.BEARD_KO[F.beard] || F.beard}인가`);
  if (F.jawWidthMul >= 1.10) c.push('얼굴이 충분히 넓은가 (넓은 턱이 이 인물의 표식)');
  if (F.jawWidthMul <= 0.90) c.push('얼굴이 충분히 여윈가 (좁은 턱이 이 인물의 표식)');
  if (F.headH >= 58) c.push('얼굴이 세로로 긴가');
  if (F.young) c.push('너무 늙지 않았는가 (젊은 인물)');
  if (F.hair === 'white' || F.beard === 'whitelong') c.push('충분히 노인인가');
  if (F.fat) c.push('충분히 살졌는가');
  if (F.eye === 'patch') c.push('안대가 왼눈에 있는가');
  if (F.skin === 'red') c.push('얼굴이 붉은가');
  if (F.scar) c.push('흉터가 있는가');
  c.push('95×110 으로 줄여도 다른 인물과 구분되는가');
  return c;
}

/* ── 1. 검수 시트 (사람이 적는 곳) ────────────────────────────────── */
const md = [];
md.push(`# 검수 시트 —  묶음 ${BATCH}`);
md.push('');
md.push(`대상 ${targets.length}명. 후보마다 장단점을 적고 맨 아래 **추천**에 번호를 적으세요.`);
md.push('');
md.push('고르고 나면 `assets/portraits/reports/picks-batch-' + BATCH + '.txt` 에 "이름 번호" 로 옮겨 적고');
md.push('`node scripts/portraits/select.js --from assets/portraits/reports/picks-batch-' + BATCH + '.txt` 를 돌리면 됩니다.');
md.push('');
md.push(`나란히 보려면 : \`assets/portraits/reports/review-batch-${BATCH}.html\` 을 브라우저로 여세요.`);
md.push('');
md.push('---');
md.push('');

targets.forEach(({ row, m }) => {
  md.push(`## ${row.name}${row.courtesy ? ` (자 ${row.courtesy})` : ''}`);
  md.push('');
  md.push(`- 세력 ${row.faction_group}/${row.faction} · 비중 ${row.priority} · 시나리오 ${row.scenarios}/16`);
  if (row.notes_summary) md.push(`- 외형 근거 : ${row.notes_summary}`);
  md.push(`- 볼 곳 : ${checkpoints(row).join(' / ')}`);
  md.push('');
  const cands = m.candidates || [];
  if (!cands.length) md.push('- (후보 없음 — 생성 실패)');
  cands.forEach((c, i) => {
    const tag = String.fromCharCode(65 + i);
    md.push(`- 후보 ${tag} (\`${c.file}\`${c.dry_run ? ', 연습' : ''}) : 좋은 점  / 아쉬운 점  `);
  });
  md.push('');
  md.push('- **추천** : ');
  md.push('- **다시 그린다면** : (예: 관모를 더 크게 / 수염을 더 길게 / 더 늙게)');
  md.push('');
});

fs.mkdirSync(path.join(P, 'reports'), { recursive: true });
fs.writeFileSync(path.join(P, 'reports', `review-sheet-batch-${BATCH}.md`), md.join('\n'));

/* ── 2. 고른 결과 양식 ────────────────────────────────────────────── */
const picks = ['# 고른 후보를 "이름 번호" 로 적으세요.  # 뒤는 메모입니다.',
               '# 예)  조조 3   # 관모와 수염 균형이 가장 낫다', ''];
targets.forEach(({ row }) => picks.push(`${row.name} `));
fs.writeFileSync(path.join(P, 'reports', `picks-batch-${BATCH}.txt`), picks.join('\n') + '\n');

/* ── 3. 눈으로 고르는 화면 ────────────────────────────────────────── */
const cards = targets.map(({ row, m }) => {
  const imgs = (m.candidates || []).map((c, i) => {
    const rel = `../candidates/${encodeURIComponent(row.name)}/${encodeURIComponent(c.file)}`;
    const tag = String.fromCharCode(65 + i);
    return c.dry_run
      ? `<div class="c dry"><div class="ph">연습 모드<br>그림 없음</div><b>${tag}</b><span>${i + 1}</span></div>`
      : `<div class="c" data-n="${row.name}" data-i="${i + 1}"><img src="${rel}" alt="${row.name} ${tag}" loading="lazy"><b>${tag}</b><span>${i + 1}</span></div>`;
  }).join('');
  return `<section><h2>${row.name}<em>${row.faction_group}/${row.faction} · ${row.priority}</em></h2>
  <p class="ck">${checkpoints(row).join(' &nbsp;·&nbsp; ')}</p>
  <div class="row">${imgs || '<div class="c dry"><div class="ph">후보 없음</div></div>'}</div></section>`;
}).join('\n');

const html = `<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8">
<title>초상 검수 —  묶음 ${BATCH}</title>
<style>
 body{background:#0a0a1e;color:#dcdcf0;font-family:system-ui,'Apple SD Gothic Neo',sans-serif;margin:0;padding:20px 24px 80px}
 h1{color:#e8c850;font-size:24px;margin:0 0 4px} .sub{color:#9090c0;margin:0 0 20px;line-height:1.6}
 section{border-top:1px solid #33335c;padding:16px 0}
 h2{font-size:19px;margin:0 0 4px;color:#fff} h2 em{font-style:normal;font-size:14px;color:#8888b8;margin-left:10px}
 .ck{color:#8888b0;font-size:13px;margin:0 0 10px;line-height:1.6}
 .row{display:flex;gap:12px;flex-wrap:wrap}
 .c{position:relative;width:200px;border:3px solid #33335c;cursor:pointer;background:#12122e}
 .c img{width:100%;display:block}
 .c b{position:absolute;top:0;left:0;background:#33335c;color:#fff;font-size:13px;padding:2px 8px}
 .c span{position:absolute;bottom:0;right:0;background:#000a;color:#e8c850;font-size:12px;padding:2px 7px}
 .c.on{border-color:#e8c850;box-shadow:0 0 0 3px #e8c85044}
 .c.dry{display:flex;align-items:center;justify-content:center;height:236px}
 .ph{color:#6a6a95;text-align:center;font-size:14px;line-height:1.6}
 #out{position:fixed;left:0;right:0;bottom:0;background:#16163a;border-top:2px solid #e8c850;padding:10px 24px;font-size:13px}
 #out code{color:#9fe89f;word-break:break-all} button{font:inherit;background:#e8c850;border:0;padding:5px 14px;cursor:pointer;margin-left:10px}
</style></head><body>
<h1>초상 검수 —  묶음 ${BATCH}</h1>
<p class="sub">인물마다 후보를 하나씩 눌러 고르세요. 다 고르면 아래 줄을
<code>assets/portraits/reports/picks-batch-${BATCH}.txt</code> 에 붙여 넣고
<code>node scripts/portraits/select.js --from ...</code> 을 돌립니다.</p>
${cards}
<div id="out">고른 것 : <code id="txt">(없음)</code><button onclick="copy()">복사</button></div>
<script>
const picked={};
document.querySelectorAll('.c[data-n]').forEach(el=>el.onclick=()=>{
  const n=el.dataset.n;
  document.querySelectorAll('.c[data-n="'+CSS.escape(n)+'"]').forEach(o=>o.classList.remove('on'));
  el.classList.add('on'); picked[n]=el.dataset.i; draw();
});
function line(){return Object.entries(picked).map(([n,i])=>n+' '+i).join('\\n')}
function draw(){document.getElementById('txt').textContent=line().replace(/\\n/g,' | ')||'(없음)'}
function copy(){navigator.clipboard.writeText(line()).then(()=>alert('복사했습니다.'))}
</script></body></html>`;
fs.writeFileSync(path.join(P, 'reports', `review-batch-${BATCH}.html`), html);

console.log(`검수 시트 → assets/portraits/reports/review-sheet-batch-${BATCH}.md`);
console.log(`고르는 화면 → assets/portraits/reports/review-batch-${BATCH}.html`);
console.log(`고른 결과 양식 → assets/portraits/reports/picks-batch-${BATCH}.txt`);
