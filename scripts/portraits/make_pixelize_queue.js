#!/usr/bin/env node
/* =========================================================================
 *  node scripts/portraits/make_pixelize_queue.js [--batch 01]
 *
 *  선택본(assets/portraits/source/)을 도트화 순서대로 정리한다.
 *    reports/pixelize-queue-batch-XX.md   무엇을 어떤 값으로 넣을지 적은 작업표
 *
 *  실제 도트화는 tools/pixelize.html 에서 사람이 한다. 이 스크립트는
 *  "무엇을 · 어떤 순서로 · 무엇을 눈여겨보며" 넣을지를 미리 적어 둘 뿐이다.
 * ========================================================================= */
'use strict';
const fs = require('fs');
const path = require('path');
const { build } = require('./lib/roster');
const { load } = require('./lib/gamedata');
const { readManifest } = require('./build_manifest');
const V = require('./lib/vocab');

const ROOT = path.join(__dirname, '..', '..');
const P = path.join(ROOT, 'assets', 'portraits');
const argv = process.argv.slice(2);
const val = (n, d) => { const i = argv.indexOf(n); return i >= 0 && argv[i + 1] ? argv[i + 1] : d; };
const BATCH = val('--batch', '01');

const { rows } = build();
const { FACES } = load();
const byName = {}; rows.forEach(r => { byName[r.name] = r; });

const srcDir = path.join(P, 'source');
const files = fs.existsSync(srcDir)
  ? fs.readdirSync(srcDir).filter(f => /\.(png|jpg|jpeg|webp)$/i.test(f)) : [];

const queue = files
  .map(f => ({ file: f, name: path.basename(f, path.extname(f)) }))
  .map(q => ({ ...q, row: byName[q.name], m: readManifest(q.name) }))
  .sort((a, b) => (b.row?.score || 0) - (a.row?.score || 0));

/* 인물마다 도트화에서 무너지기 쉬운 대목 —  특징표에서 뽑는다 */
function watch(name) {
  const F = FACES[name] || {};
  const w = [];
  if (['crown', 'phoenixhelm', 'feather', 'daoist'].includes(F.hat))
    w.push('쓰개가 크고 복잡 —  위쪽이 잘리지 않게 ▲ 로 올려 잡을 것');
  if (['whitelong', 'long'].includes(F.beard) || F.beardLen >= 22)
    w.push('수염이 길다 —  가슴께까지 들어가게 － 로 넓게 잡을 것');
  if (F.eye === 'patch') w.push('안대가 뭉개지기 쉽다 —  윤곽 값을 45 이상으로');
  if (F.skin === 'red') w.push('붉은 얼굴 —  채도를 130 근처로 올려야 살아난다');
  if (F.skin === 'dark' || F.skin === 'bronze') w.push('어두운 피부 —  밝기 110 근처, 배경과 붙지 않게');
  if (F.hair === 'white' || F.beard === 'whitelong') w.push('흰 수염 —  대비를 낮춰야 날아가지 않는다');
  if (F.jawWidthMul >= 1.10) w.push('넓은 턱이 표식 —  좌우가 잘리지 않게');
  if (!w.length) w.push('기본값으로 시작해도 무리 없음');
  return w;
}

const L = [];
L.push(`# 도트화 작업표 —  묶음 ${BATCH}`);
L.push('');
if (!queue.length) {
  L.push('아직 선택본이 없습니다.');
  L.push('');
  L.push('`node scripts/portraits/select.js --from assets/portraits/reports/picks-batch-' + BATCH + '.txt` 로');
  L.push('고른 후보를 `assets/portraits/source/` 로 옮기면 여기에 목록이 생깁니다.');
} else {
  L.push(`선택본 ${queue.length}장. 위에서부터 처리하면 게임에서 자주 보이는 얼굴이 먼저 채워집니다.`);
  L.push('');
  L.push('## 넣는 법');
  L.push('');
  L.push('1. `tools/pixelize.html` 을 브라우저로 연다.');
  L.push('2. 아래 파일들을 **한꺼번에** 끌어다 놓는다 —  파일 이름이 곧 무장 이름이라 자동으로 짝이 맞는다.');
  L.push('3. 카드마다 ▲▼＋－ 로 얼굴 위치를 맞춘다. **눈이 위에서 1/3 지점**에 오는 것이 기준이다.');
  L.push('4. 아래 「눈여겨볼 것」을 보며 값을 조절한다.');
  L.push('5. `js/art.js 내려받기` 를 눌러 나온 파일로 `js/art.js` 를 덮어쓴다.');
  L.push('6. `node scripts/portraits/check_art_coverage.js` 로 반영을 확인한다.');
  L.push('');
  L.push('## 먼저 —  세로로 긴 원본은 넓게 잡는다');
  L.push('');
  L.push('생성기가 2:3(예: 941×1672)처럼 세로로 긴 그림을 주는 일이 잦다. 목표 비율은 0.847 이라');
  L.push('**기본 자르기로는 쓰개 윗부분이 잘린다** —  면류관의 판, 유건의 꼭대기, 봉시투구의 깃 같은 것들이다.');
  L.push('');
  L.push('지도 마커(24×28)에서는 쓰개가 인물을 가르는 거의 유일한 단서다. 그러니 원본이 세로로 길면');
  L.push('카드에서 **`－` 를 두세 번 눌러 넓게 잡고 `▲` 로 올려** 쓰개 전체가 들어오게 한 뒤 시작한다.');
  L.push('');
  L.push('## 권장 시작값');
  L.push('');
  L.push('| 값 | 권장 | 까닭 |');
  L.push('|---|---|---|');
  L.push('| 색 수 | 18 | 원작 초상의 색 수에 가깝다 |');
  L.push('| 디더링 | 55 | 살결 그라데이션이 띠로 보이지 않는 선 |');
  L.push('| 대비 | 118 | 축소하면 대비가 죽으므로 조금 올려 둔다 |');
  L.push('| 채도 | 118 | 도트로 줄면 색이 빠져 보인다 |');
  L.push('| 밝기 | 104 | 어두운 배경에 얼굴이 묻히지 않게 |');
  L.push('| 윤곽 | 35 | 턱·관모 선을 세운다. 안대·흉터가 있으면 45 |');
  L.push('| 게임 팔레트로 맞추기 | 끔 | 켜면 UI 색에 맞지만 살빛이 거칠어진다. 마지막에 견줘 볼 것 |');
  L.push('');
  L.push('## 차례');
  L.push('');
  queue.forEach((q, i) => {
    const r = q.row;
    L.push(`### ${i + 1}. ${q.name}${r?.courtesy ? ` (자 ${r.courtesy})` : ''}`);
    L.push('');
    L.push(`- 파일 : \`assets/portraits/source/${q.file}\``);
    if (r) L.push(`- 비중 ${r.priority} · ${r.faction_group}/${r.faction} · 시나리오 ${r.scenarios}/16`);
    if (q.m?.selected_candidate) L.push(`- 고른 후보 : \`${q.m.selected_candidate}\``);
    L.push(`- 눈여겨볼 것 :`);
    watch(q.name).forEach(w => L.push(`  - ${w}`));
    L.push('- [ ] 도트화 완료');
    L.push('');
  });
}
L.push('');
L.push('---');
L.push('');
L.push('자세한 순서는 `docs/pixelize-workflow.md` 를 보세요.');
L.push('');

fs.mkdirSync(path.join(P, 'reports'), { recursive: true });
const out = path.join(P, 'reports', `pixelize-queue-batch-${BATCH}.md`);
fs.writeFileSync(out, L.join('\n'));
console.log(`도트화 작업표 ${queue.length}건 → assets/portraits/reports/pixelize-queue-batch-${BATCH}.md`);
