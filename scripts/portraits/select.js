#!/usr/bin/env node
/* =========================================================================
 *  node scripts/portraits/select.js --name 조조 --pick 3
 *  node scripts/portraits/select.js --from assets/portraits/reports/picks.txt
 *
 *  사람이 고른 후보를 assets/portraits/source/{이름}.png 로 옮긴다.
 *  여기가 "검수 끝, 도트화 시작" 의 경계다. source/ 에 있는 것만 도트로 간다.
 *
 *  picks.txt 형식 —  한 줄에 한 사람.  "조조 3" 또는 "조조 3  # 관모가 제일 낫다"
 * ========================================================================= */
'use strict';
const fs = require('fs');
const path = require('path');
const { rebuild, readManifest, manifestPath } = require('./build_manifest');

const ROOT = path.join(__dirname, '..', '..');
const P = path.join(ROOT, 'assets', 'portraits');

const argv = process.argv.slice(2);
const val = (n, d) => { const i = argv.indexOf(n); return i >= 0 && argv[i + 1] ? argv[i + 1] : d; };

const picks = [];
if (val('--from', null)) {
  const p = path.resolve(ROOT, val('--from'));
  if (!fs.existsSync(p)) { console.error(`파일이 없습니다: ${p}`); process.exit(1); }
  fs.readFileSync(p, 'utf8').split('\n').forEach(line => {
    const s = line.split('#')[0].trim();
    if (!s) return;
    const [name, n] = s.split(/\s+/);
    const note = (line.split('#')[1] || '').trim();
    if (name && n) picks.push({ name, n: +n, note });
  });
} else if (val('--name', null)) {
  picks.push({ name: val('--name'), n: +val('--pick', 1), note: val('--note', '') });
} else {
  console.error('쓰는 법: --name 조조 --pick 3   또는   --from 파일');
  process.exit(1);
}

let done = 0;
for (const { name, n, note } of picks) {
  const dir = path.join(P, 'candidates', name);
  if (!fs.existsSync(dir)) { console.error(`${name}: 후보 폴더가 없습니다.`); continue; }
  const files = fs.readdirSync(dir).filter(f => /\.(png|jpg|jpeg|webp)$/i.test(f)).sort();
  if (!files.length) { console.error(`${name}: 후보 그림이 없습니다.`); continue; }

  const file = files.find(f => new RegExp(`-0*${n}\\.`).test(f)) || files[n - 1];
  if (!file) { console.error(`${name}: ${n}번 후보가 없습니다 (있는 것 ${files.length}장).`); continue; }

  const ext = path.extname(file);
  const dst = path.join(P, 'source', name + ext);
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  /* 다른 확장자로 먼저 골라 둔 것이 있으면 지워 둘이 남지 않게 한다 */
  ['.png', '.jpg', '.jpeg', '.webp'].filter(e => e !== ext)
    .forEach(e => { const o = path.join(P, 'source', name + e); if (fs.existsSync(o)) fs.unlinkSync(o); });
  fs.copyFileSync(path.join(dir, file), dst);

  const m = readManifest(name) || {};
  m.selected_candidate = file;
  if (note) m.notes = note;
  fs.writeFileSync(manifestPath(name), JSON.stringify(m, null, 2) + '\n');
  rebuild(name);

  console.log(`${name}: ${file} → assets/portraits/source/${name}${ext}`);
  done++;
}
console.log(`\n선택본 ${done}건. 다음 : node scripts/portraits/make_pixelize_queue.js`);
