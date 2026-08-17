#!/usr/bin/env node
/* =========================================================================
 *  node scripts/portraits/generate_batch.js [옵션]
 *
 *    --batch 01          묶음 이름 (리포트 파일 이름이 된다)
 *    --names 조조,관우   이 사람들만
 *    --only S            비중 등급으로 고르기 (S / S,A / A,B …)  기본 S
 *    --limit 10          앞에서 몇 명까지
 *    --count 4           한 사람당 후보 몇 장            기본 4
 *    --provider bfl      bfl | replicate | openai | dryrun   기본 자동
 *    --model ...         생성기 안에서 모델 바꾸기
 *    --size 864x1024     기본 864x1024 (95x110 액자 속 83x98 비율에 가장 가깝다)
 *    --force             이미 후보가 있어도 다시 그린다
 *    --dry-run           --provider dryrun 과 같다
 *
 *  하는 일
 *    1) 명단에서 대상 고르기        2) final 프롬프트 읽기
 *    3) 사람당 후보 N장 생성        4) candidates/{이름}/ 에 저장
 *    5) manifest 기록               6) reports/batch-XX.md 리포트
 *
 *  씨앗(seed)은 이름과 번호로 정한다. 같은 명령을 다시 돌리면 같은 그림이
 *  나오므로, 프롬프트만 고쳐서 무엇이 달라졌는지 견줄 수 있다.
 * ========================================================================= */
'use strict';
const fs = require('fs');
const path = require('path');
const { build } = require('./lib/roster');
const { PROVIDERS, autoPick } = require('./lib/providers');
const { rebuild } = require('./build_manifest');

const ROOT = path.join(__dirname, '..', '..');
const P = path.join(ROOT, 'assets', 'portraits');

/* ── 인자 ─────────────────────────────────────────────────────────── */
const argv = process.argv.slice(2);
const flag = n => argv.includes(n);
const val = (n, d) => { const i = argv.indexOf(n); return i >= 0 && argv[i + 1] ? argv[i + 1] : d; };

const BATCH = val('--batch', '01');
const COUNT = Math.max(1, +val('--count', 4));
const LIMIT = +val('--limit', 0);
const FORCE = flag('--force');
const [W, H] = val('--size', '864x1024').split('x').map(Number);
const PROVIDER = flag('--dry-run') ? 'dryrun' : val('--provider', autoPick());
const MODEL = val('--model', null);

const prov = PROVIDERS[PROVIDER];
if (!prov) { console.error(`모르는 생성기입니다: ${PROVIDER}`); process.exit(1); }

/* ── 대상 ─────────────────────────────────────────────────────────── */
const { rows } = build();
let targets;
if (val('--names', null)) {
  const want = val('--names').split(',').map(s => s.trim()).filter(Boolean);
  targets = want.map(n => rows.find(r => r.name === n)).filter(Boolean);
  const miss = want.filter(n => !rows.some(r => r.name === n));
  if (miss.length) console.warn(`※ 무장 명단에 없어 건너뜁니다: ${miss.join(', ')}`);
} else {
  const tiers = val('--only', 'S').split(',').map(s => s.trim());
  targets = rows.filter(r => tiers.includes(r.priority));
}
if (LIMIT > 0) targets = targets.slice(0, LIMIT);

/* 프롬프트가 없는 사람은 미리 걸러 낸다 */
const noPrompt = [];
targets = targets.filter(r => {
  const p = path.join(P, 'prompts', 'final', r.name + '.txt');
  if (fs.existsSync(p)) return true;
  noPrompt.push(r.name); return false;
});

if (!targets.length) {
  console.error('그릴 대상이 없습니다. 먼저 node scripts/portraits/build_prompts.js 를 돌려 주세요.');
  process.exit(1);
}

/* 이름으로 씨앗 만들기 —  같은 이름은 늘 같은 씨앗 */
function seedOf(name, i) {
  let h = 2166136261;
  for (const ch of name) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
  return (Math.abs(h) % 1000000) * 10 + i;
}

const started = new Date().toISOString();
const log = [];

async function one(row) {
  const promptFile = path.join(P, 'prompts', 'final', row.name + '.txt');
  const prompt = fs.readFileSync(promptFile, 'utf8').trim();
  const dir = path.join(P, 'candidates', row.name);
  fs.mkdirSync(dir, { recursive: true });

  const already = fs.readdirSync(dir).filter(f => /\.(png|jpg|jpeg|webp)$/i.test(f));
  if (already.length >= COUNT && !FORCE) {
    log.push({ name: row.name, skipped: true, have: already.length });
    console.log(`- ${row.name}: 이미 후보 ${already.length}장 있어 건너뜁니다 (--force 로 다시 그림)`);
    return;
  }

  const made = [], errs = [];
  for (let i = 1; i <= COUNT; i++) {
    const seed = seedOf(row.name, i);
    const file = `${row.name}-${String(i).padStart(2, '0')}.png`;
    try {
      const r = await prov.generate({ prompt, width: W, height: H, seed, model: MODEL, name: row.name, index: i });
      if (r.buffer) {
        fs.writeFileSync(path.join(dir, file), r.buffer);
        made.push({ file, seed, model: r.meta.model, generated_at: new Date().toISOString() });
        process.stdout.write(`  ${row.name} ${i}/${COUNT} ✓\n`);
      } else {
        /* dryrun —  보낼 셈이었던 요청을 그대로 남긴다 */
        fs.writeFileSync(path.join(dir, file.replace(/\.png$/, '.request.json')),
                         JSON.stringify(r.request, null, 2) + '\n');
        made.push({ file, seed, model: r.meta.model, dry_run: true });
        process.stdout.write(`  ${row.name} ${i}/${COUNT} (연습)\n`);
      }
    } catch (e) {
      errs.push({ index: i, seed, error: e.message });
      console.error(`  ${row.name} ${i}/${COUNT} ✗ ${e.message}`);
    }
  }

  rebuild(row.name, {
    provider: PROVIDER,
    generation_model: MODEL || prov.defaultModel,
    batch: BATCH,
    size: `${W}x${H}`,
    created_at: started,
    updated_at: new Date().toISOString(),
    candidates: made,
    errors: errs,
  });
  log.push({ name: row.name, made: made.length, errors: errs, dry: PROVIDER === 'dryrun' });
}

(async () => {
  console.log(`묶음 ${BATCH} · 생성기 ${PROVIDER} · 대상 ${targets.length}명 · 한 사람당 ${COUNT}장 · ${W}x${H}`);
  if (PROVIDER === 'dryrun')
    console.log('※ 연습 모드입니다. 그림은 만들지 않고 보낼 요청만 적어 둡니다.\n');

  for (const row of targets) await one(row);      // 한 사람씩 —  API 속도 제한을 피한다

  writeReport();
  console.log(`\n리포트 → assets/portraits/reports/batch-${BATCH}.md`);
  console.log('다음 : node scripts/portraits/make_review_sheet.js --batch ' + BATCH);
})();

function writeReport() {
  const ok = log.filter(l => l.made > 0 && !l.errors?.length);
  const part = log.filter(l => l.made > 0 && l.errors?.length);
  const fail = log.filter(l => !l.skipped && !l.made);
  const skip = log.filter(l => l.skipped);

  const L = [];
  L.push(`# 생성 묶음 ${BATCH}`);
  L.push('');
  L.push(`- 시각 : ${started}`);
  L.push(`- 생성기 : \`${PROVIDER}\`${PROVIDER === 'dryrun' ? ' — **연습 모드. 실제 그림 없음**' : ''}`);
  L.push(`- 모델 : \`${MODEL || prov.defaultModel}\``);
  L.push(`- 크기 : ${W}×${H} (95×110 액자 안쪽 83×98 의 비율에 맞춤)`);
  L.push(`- 대상 : ${targets.length}명 · 한 사람당 ${COUNT}장`);
  L.push('');
  L.push('## 결과');
  L.push('');
  L.push('| 인물 | 후보 | 상태 |');
  L.push('|---|---|---|');
  log.forEach(l => {
    const st = l.skipped ? `건너뜀 (이미 ${l.have}장)`
             : !l.made ? '**실패**'
             : l.errors?.length ? `일부 실패 ${l.errors.length}건`
             : l.dry ? '연습 완료' : '완료';
    L.push(`| ${l.name} | ${l.made || 0} | ${st} |`);
  });
  L.push('');
  L.push(`완료 ${ok.length} · 일부 실패 ${part.length} · 실패 ${fail.length} · 건너뜀 ${skip.length}`);
  if (noPrompt.length) {
    L.push('');
    L.push(`## 프롬프트가 없어 뺀 인물`);
    L.push('');
    L.push(noPrompt.join(' · '));
    L.push('');
    L.push('`node scripts/portraits/build_prompts.js --names ' + noPrompt.join(',') + '` 로 만들 수 있습니다.');
  }
  const allErr = log.flatMap(l => (l.errors || []).map(e => `${l.name} #${e.index}: ${e.error}`));
  if (allErr.length) {
    L.push('');
    L.push('## 실패 내역');
    L.push('');
    allErr.forEach(e => L.push(`- ${e}`));
  }
  L.push('');
  L.push('## 다음에 할 일');
  L.push('');
  if (PROVIDER === 'dryrun') {
    L.push('1. `.env` 에 생성기 열쇠를 넣는다 (`.env.example` 참고, `docs/flux-mcp-setup.md`).');
    L.push('2. `bash scripts/portraits/check-image-provider.sh` 로 연결을 확인한다.');
    L.push('3. `--dry-run` 을 빼고 같은 명령을 다시 돌린다.');
  } else {
    L.push('1. `node scripts/portraits/make_review_sheet.js --batch ' + BATCH + '` 로 검수 시트를 만든다.');
    L.push('2. 사람이 후보를 고르고 manifest 의 `selected_candidate` 를 채운다.');
    L.push('3. `node scripts/portraits/select.js --name 조조 --pick 3` 으로 선택본을 `source/` 에 옮긴다.');
    L.push('4. `tools/pixelize.html` 에 `source/` 를 끌어다 놓는다 (`docs/pixelize-workflow.md`).');
  }
  L.push('');
  fs.mkdirSync(path.join(P, 'reports'), { recursive: true });
  fs.writeFileSync(path.join(P, 'reports', `batch-${BATCH}.md`), L.join('\n'));
}
