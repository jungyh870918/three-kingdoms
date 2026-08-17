#!/usr/bin/env node
/* =========================================================================
 *  node scripts/portraits/make_bust_crop.js [--names 조조,관우] [--check]
 *
 *  반신 원화에서 흉상을 잘라낸다. 한 장으로 두 벌을 쓰기 위한 칼질이다.
 *
 *    assets/portraits/source/{이름}.png       반신 원본  (무장 상세용)
 *    assets/portraits/bust/{이름}.png         흉상 크롭  (카드·마커·전투 패널용)
 *
 *  자르는 자리는 인물마다 조금씩 다르므로 manifest 의 bust_crop 을 먼저 본다.
 *  없으면 기본값으로 자른다 —  머리가 화면 위쪽에 오게 그리라고 프롬프트에
 *  못 박아 두었기 때문에 기본값이 대체로 맞는다. 어긋나면 manifest 에 적어 고친다.
 *
 *    "bust_crop": { "x": 0.5, "y": 0.0, "w": 0.70 }
 *      x  가로 중심 (0~1)      y  세로 시작 (0~1)     w  가로 폭 비율 (0~1)
 *      높이는 목표 비율(0.85)에서 자동으로 나온다.
 *
 *  --check 를 주면 자르지 않고 어떻게 자를지만 보여 준다.
 *
 *  ※ macOS 의 sips 를 쓴다. 의존성을 늘리지 않으려는 선택이다.
 * ========================================================================= */
'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { readManifest, manifestPath } = require('./build_manifest');

const ROOT = path.join(__dirname, '..', '..');
const P = path.join(ROOT, 'assets', 'portraits');
const SRC = path.join(P, 'source');
const OUT = path.join(P, 'bust');

/* 흉상의 목표 비율 —  95×110 액자 안쪽(83×98)과 목업 카드(114×130)의 중간 */
const RATIO = 0.85;
/* 기본 크롭 —  프롬프트가 "머리가 위쪽, 화면 높이의 1/4" 을 요구하므로
 * 폭 70% 를 가운데서 잡고 맨 위부터 내려오면 대체로 머리와 어깨가 담긴다 */
const DEFAULT = { x: 0.5, y: 0.0, w: 0.80 };

const argv = process.argv.slice(2);
const val = (n, d) => { const i = argv.indexOf(n); return i >= 0 && argv[i + 1] ? argv[i + 1] : d; };
const CHECK = argv.includes('--check');

function dim(f) {
  const out = execFileSync('sips', ['-g', 'pixelWidth', '-g', 'pixelHeight', f], { encoding: 'utf8' });
  return {
    w: +(out.match(/pixelWidth:\s*(\d+)/) || [])[1],
    h: +(out.match(/pixelHeight:\s*(\d+)/) || [])[1],
  };
}

let names;
if (val('--names', null)) names = val('--names').split(',').map(s => s.trim()).filter(Boolean);
else names = fs.existsSync(SRC) ? fs.readdirSync(SRC).filter(f => /\.png$/i.test(f)).map(f => f.replace(/\.png$/i, '')) : [];

if (!names.length) { console.error('assets/portraits/source/ 에 원화가 없습니다.'); process.exit(1); }
if (!CHECK) fs.mkdirSync(OUT, { recursive: true });

let done = 0, warn = 0;
for (const name of names) {
  const src = path.join(SRC, name + '.png');
  if (!fs.existsSync(src)) { console.warn(`※ 원화가 없습니다: ${name}`); continue; }

  const m = readManifest(name) || {};
  const c = { ...DEFAULT, ...(m.bust_crop || {}) };
  const { w: W, h: H } = dim(src);

  let cw = Math.round(W * c.w);
  let ch = Math.round(cw / RATIO);
  if (ch > H) { ch = H; cw = Math.round(ch * RATIO); }      // 원본보다 클 수 없다
  let cx = Math.round(W * c.x - cw / 2);
  let cy = Math.round(H * c.y);
  cx = Math.max(0, Math.min(W - cw, cx));
  cy = Math.max(0, Math.min(H - ch, cy));

  /* 잘린 흉상이 카드 크기(114×130)보다 작으면 쓸모가 없다 */
  if (cw < 400) { console.warn(`※ ${name}: 잘린 폭이 ${cw}px 로 작습니다. manifest 의 bust_crop 을 보세요.`); warn++; }

  if (CHECK) {
    console.log(`${name.padEnd(5)} 원본 ${W}x${H} → 크롭 ${cw}x${ch} @(${cx},${cy})  비율 ${(cw / ch).toFixed(3)}`);
    continue;
  }
  execFileSync('sips', ['--cropToHeightWidth', String(ch), String(cw),
                        '--cropOffset', String(cy), String(cx),
                        src, '--out', path.join(OUT, name + '.png')], { stdio: 'ignore' });
  done++;
}

if (!CHECK) {
  console.log(`흉상 ${done}장 → assets/portraits/bust/`);
  if (warn) console.log(`  ※ ${warn}건은 크롭이 작습니다. manifest 의 bust_crop 을 손보고 다시 돌리세요.`);
}
