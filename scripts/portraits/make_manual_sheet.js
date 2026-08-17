#!/usr/bin/env node
/* =========================================================================
 *  node scripts/portraits/make_manual_sheet.js --names 조조,관우 [--batch 00]
 *  node scripts/portraits/make_manual_sheet.js --only S
 *
 *  API 열쇠 없이 손으로 그릴 때 쓰는 시트.
 *  ChatGPT·Midjourney 같은 데 붙여 넣을 프롬프트를 한 장에 모으고,
 *  받은 그림을 어디에 어떤 이름으로 두어야 하는지 함께 적는다.
 *
 *    reports/manual-batch-XX.html   복사 단추가 달린 화면
 *    reports/manual-batch-XX.md     같은 내용의 글
 *
 *  저장 위치만 맞으면 그다음(검수 시트 → select → pixelize)은
 *  API 로 만든 것과 똑같이 흘러간다.
 * ========================================================================= */
'use strict';
const fs = require('fs');
const path = require('path');
const { build } = require('./lib/roster');

const ROOT = path.join(__dirname, '..', '..');
const P = path.join(ROOT, 'assets', 'portraits');

const argv = process.argv.slice(2);
const val = (n, d) => { const i = argv.indexOf(n); return i >= 0 && argv[i + 1] ? argv[i + 1] : d; };
const BATCH = val('--batch', '00');
const COUNT = +val('--count', 2);

const { rows } = build();
let targets;
if (val('--names', null)) {
  const want = val('--names').split(',').map(s => s.trim()).filter(Boolean);
  targets = want.map(n => rows.find(r => r.name === n)).filter(Boolean);
} else {
  const tiers = val('--only', 'S').split(',').map(s => s.trim());
  targets = rows.filter(r => tiers.includes(r.priority));
}
const limit = +val('--limit', 0);
if (limit > 0) targets = targets.slice(0, limit);

targets = targets.filter(r => {
  const ok = fs.existsSync(path.join(P, 'prompts', 'final', r.name + '.txt'));
  if (!ok) console.warn(`※ 프롬프트가 없어 뺍니다: ${r.name}`);
  return ok;
});
if (!targets.length) { console.error('대상이 없습니다.'); process.exit(1); }

const promptOf = n => fs.readFileSync(path.join(P, 'prompts', 'final', n + '.txt'), 'utf8').trim();
/* 프롬프트 지문 —  이 시트가 언제 것인지 대조할 수 있게 남긴다.
 * 시트는 만들 때의 글을 파일 안에 박아 넣기 때문에, 프롬프트를 고치면 옛 시트가 낡는다.
 * 낡은 탭을 열어 둔 채 복사하면 옛 글이 나가므로 지문을 눈에 보이게 적어 둔다. */
const shaOf = n => require('crypto').createHash('sha1')
  .update(promptOf(n)).digest('hex').slice(0, 8);
const STAMP = new Date().toISOString().replace('T', ' ').slice(0, 16);

/* 생성기에게 프롬프트를 고쳐 쓰지 말라고 이르는 머리말 —
 * ChatGPT 계열은 시키지 않으면 프롬프트를 제 말로 바꿔 버린다. */
const PREFACE = '아래 프롬프트를 한 글자도 바꾸지 말고 그대로 써서 세로 초상 한 장을 만들어 줘. ' +
                '내용을 요약하거나 다시 쓰지 마. 세로로 긴 비율로.';

/* ── 글 ───────────────────────────────────────────────────────────── */
const md = [];
md.push(`# 손으로 그리기 —  묶음 ${BATCH}`);
md.push('');
md.push(`대상 ${targets.length}명. API 열쇠 없이 쓰던 생성기로 만들 때 쓰는 시트입니다.`);
md.push('');
md.push('## 하는 법');
md.push('');
md.push('1. 인물마다 아래 프롬프트를 통째로 복사해 생성기에 붙여 넣는다.');
md.push(`2. 한 사람당 ${COUNT}장쯤 만든다 (고를 수 있게).`);
md.push('3. 받은 그림을 아래 적힌 **파일 이름 그대로** 저장한다.');
md.push('4. 다 하고 나서 `node scripts/portraits/build_manifest.js` 를 돌린다.');
md.push('');
md.push('그다음은 API 로 만든 것과 똑같습니다 —  검수 시트 → select → pixelize.');
md.push('');
md.push('> **프롬프트를 고쳐 쓰지 말라고 일러 두세요.** ChatGPT 계열은 시키지 않으면');
md.push('> 프롬프트를 제 말로 바꿔 버려서, 인물마다 화풍이 달라집니다.');
md.push('> 각 프롬프트 앞에 이 말을 붙여 두었습니다.');
md.push('');
md.push('---');
md.push('');

targets.forEach(r => {
  md.push(`## ${r.name}${r.courtesy ? ` (자 ${r.courtesy})` : ''}`);
  md.push('');
  md.push(`저장할 곳 : \`assets/portraits/candidates/${r.name}/\``);
  md.push('');
  md.push('| 장 | 파일 이름 |');
  md.push('|---|---|');
  for (let i = 1; i <= COUNT; i++) md.push(`| ${i} | \`${r.name}-${String(i).padStart(2, '0')}.png\` |`);
  md.push('');
  md.push('```');
  md.push(PREFACE);
  md.push('');
  md.push(promptOf(r.name));
  md.push('```');
  md.push('');
});

fs.mkdirSync(path.join(P, 'reports'), { recursive: true });
fs.writeFileSync(path.join(P, 'reports', `manual-batch-${BATCH}.md`), md.join('\n'));

/* ── 화면 (복사 단추) ─────────────────────────────────────────────── */
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const cards = targets.map((r, i) => {
  const files = Array.from({ length: COUNT }, (_, k) =>
    `<code>${r.name}-${String(k + 1).padStart(2, '0')}.png</code>`).join(' · ');
  return `<section>
  <h2>${esc(r.name)}${r.courtesy ? `<em>자 ${esc(r.courtesy)}</em>` : ''}<span class="sha">${shaOf(r.name)}</span></h2>
  <p class="save">저장 : <code>assets/portraits/candidates/${esc(r.name)}/</code> &nbsp;→&nbsp; ${files}</p>
  ${r.notes_summary ? `<p class="basis">외형 근거 : ${esc(r.notes_summary)}</p>` : ''}
  <button data-i="${i}">프롬프트 복사</button>
  <pre id="p${i}">${esc(PREFACE + '\n\n' + promptOf(r.name))}</pre>
</section>`;
}).join('\n');

const html = `<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8">
<title>손으로 그리기 —  묶음 ${BATCH}</title>
<style>
 body{background:#0a0a1e;color:#dcdcf0;font-family:system-ui,'Apple SD Gothic Neo',sans-serif;
      margin:0;padding:20px 24px 60px;line-height:1.65;max-width:1000px}
 h1{color:#e8c850;font-size:24px;margin:0 0 6px}
 .sub{color:#9090c0;margin:0 0 8px}
 ol{color:#b8b8d8;margin:0 0 18px;padding-left:22px}
 section{border-top:1px solid #33335c;padding:18px 0}
 h2{font-size:20px;margin:0 0 6px;color:#fff} h2 em{font-style:normal;font-size:14px;color:#8888b8;margin-left:10px}
 h2 .sha{float:right;font-size:12px;color:#5a5a80;font-weight:normal;letter-spacing:.5px}
 .stamp{background:#1a1a3c;border-left:3px solid #e8c850;padding:8px 12px;font-size:13px;color:#b8b8d8;margin:0 0 18px}
 .save,.basis{margin:0 0 8px;font-size:14px;color:#9090c0}
 code{background:#1a1a3c;padding:1px 6px;color:#c8c8f0}
 button{font:inherit;font-size:15px;background:#e8c850;color:#1a1a2e;border:0;padding:7px 18px;cursor:pointer;margin-bottom:10px}
 button.done{background:#7ed07e}
 pre{background:#12122e;border:1px solid #33335c;padding:12px 14px;white-space:pre-wrap;
     word-break:break-word;font-size:12.5px;color:#a8a8d0;max-height:170px;overflow:auto;margin:0}
</style></head><body>
<h1>손으로 그리기 —  묶음 ${BATCH}</h1>
<p class="sub">API 열쇠 없이 쓰던 생성기로 만들 때 쓰는 시트입니다. 대상 ${targets.length}명.</p>
<p class="stamp"><b>이 시트는 ${STAMP} 의 프롬프트입니다.</b>
 프롬프트를 고친 뒤에는 낡습니다 —  <code>node scripts/portraits/make_manual_sheet.js</code> 를 다시 돌려
 새로 여세요. 인물 이름 옆의 회색 지문이 <code>assets/portraits/prompts/final/{이름}.txt</code> 와 같아야 최신입니다.</p>
<ol>
 <li>[프롬프트 복사] 를 누르고 생성기에 붙여 넣는다.</li>
 <li>한 사람당 ${COUNT}장쯤 만든다.</li>
 <li>적힌 <b>파일 이름 그대로</b> 저장한다.</li>
 <li>다 하고 <code>node scripts/portraits/build_manifest.js</code> 를 돌린다.</li>
</ol>
${cards}
<script>
document.querySelectorAll('button[data-i]').forEach(b=>b.onclick=()=>{
  const t=document.getElementById('p'+b.dataset.i).textContent;
  navigator.clipboard.writeText(t).then(()=>{b.textContent='복사했습니다';b.classList.add('done');
    setTimeout(()=>{b.textContent='프롬프트 복사';b.classList.remove('done')},1600)});
});
</script></body></html>`;
fs.writeFileSync(path.join(P, 'reports', `manual-batch-${BATCH}.html`), html);

targets.forEach(r => fs.mkdirSync(path.join(P, 'candidates', r.name), { recursive: true }));

console.log(`손으로 그리기 시트 ${targets.length}명 → assets/portraits/reports/manual-batch-${BATCH}.html`);
console.log(`                              → assets/portraits/reports/manual-batch-${BATCH}.md`);
console.log(`후보 폴더도 미리 만들어 두었습니다: assets/portraits/candidates/{${targets.map(r => r.name).join(',')}}/`);
