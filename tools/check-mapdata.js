#!/usr/bin/env node
/* =========================================================================
 *  지도·세력 데이터 점검 —  화면에 얹을 수 있는 수인가
 *
 *      node tools/check-mapdata.js [--h 1421] [--marker 78]
 *
 *  아트 발주 때문에 만든 검사기다. 네 가지를 센다.
 *
 *    1. 규모      도시·관문·경로·세력색·보물이 몇인가
 *    2. 깃발      한 시나리오 안에서 성씨 «한자»로 세력이 갈리는가
 *    3. 밀도      지도를 어떤 종횡비로 놓든 마커가 몇 개나 겹치는가
 *    4. 색        20색이 지각적으로 갈리는가 · 런타임 세력이 색을 재사용하는가
 *
 *  2·3 은 목업(docs/mockups/m1-map.webp)이 시험하지 않은 조건이다.
 *  목업은 마커를 5개만 얹었고 세력을 5개만 그렸다.
 *
 *  ── 2026-08-17 개정 —  스튜디오 회신 02 가 짚은 두 곳을 고쳤다 ──────────
 *
 *  ① 종횡비를 인자로 받는다. 앞 판은 지도가 640×378 비율을 유지한다고 «가정»했고,
 *     그 가정이 겹침 수를 3배 부풀렸다. 겹침은 배율과는 무관하지만 종횡비와는 무관하지 않다.
 *  ② 성씨를 한자로 묶는다. 앞 판은 한글 첫 음절로 묶어 公孫瓚 과 孔融, 曹操 와 趙範 을
 *     같은 깃발로 셌다. 저장소에 한자 표기가 없어서 여기에 표를 둔다.
 *     ※ 이 표는 검사기의 것이지 게임 데이터가 아니다. 게임은 한자를 쓰지 않는다.
 * ========================================================================= */
'use strict';
const fs = require('fs');
const vm = require('vm');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const argv = process.argv.slice(2);
const arg = (n, d) => { const i = argv.indexOf('--' + n); return i >= 0 && argv[i + 1] ? +argv[i + 1] : d; };

/* 화면 —  목업 941×1672 · 콘텐츠 영역(머리·탭바를 뺀 것) 1421 */
const SCREEN_W = arg('w', 941);
const MAP_H = arg('h', 1421);
const MARKER = arg('marker', 78);
/* 지도 좌표계 —  js/map.js 의 내부 해상도 */
const SRC_W = 640, SRC_H = 378;

const sb = { console };
sb.globalThis = sb;
vm.createContext(sb);
vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', 'data.js'), 'utf8'), sb, { filename: 'data.js' });
const D = vm.runInContext('({ CITIES, SCENARIOS, GENERALS, ROUTES, PASSES, CLAN_COLORS, TREASURES })', sb);

/* 군주 41명의 성씨 한자 —  깃발에 실제로 찍히는 글자다 */
const SURNAME = {
  공손강: '公孫', 공손찬: '公孫', 공손탁: '公孫', 공융: '孔', 관구검: '毌丘', 김선: '金',
  도겸: '陶', 동탁: '董', 마등: '馬', 마초: '馬', 맹획: '孟', 사마사: '司馬', 사마의: '司馬',
  사섭: '士', 손견: '孫', 손권: '孫', 손책: '孫', 엄백호: '嚴', 여포: '呂', 왕랑: '王',
  원소: '袁', 원술: '袁', 유도: '劉', 유비: '劉', 유선: '劉', 유요: '劉', 유장: '劉', 유표: '劉',
  육항: '陸', 이각: '李', 장각: '張', 장로: '張', 장연: '張', 조범: '趙', 조비: '曹', 조예: '曹',
  조조: '曹', 하진: '何', 한복: '韓', 한수: '韓', 한현: '韓',
};

const line = s => console.log(s);
const head = s => console.log('\n' + s + '\n' + '─'.repeat(64));
const by = (arr, f) => arr.reduce((a, x) => (a[f(x)] = (a[f(x)] || 0) + 1, a), {});
const rulersOf = s => s.clans.map(c => (typeof c === 'string' ? c : (c.r || c.ruler || c.name || Object.values(c)[0]))).filter(Boolean);

/* ── 1. 규모 ────────────────────────────────────────────────────── */
head('1. 규모');
const sea = D.ROUTES.filter(r => r[2] === 1).length;
line(`  도시 ${D.CITIES.length} · 관문 ${D.PASSES.length} · 무장 ${Object.keys(D.GENERALS).length}` +
     ` · 시나리오 ${D.SCENARIOS.length} · 세력색 ${D.CLAN_COLORS.length} · 보물 ${Object.keys(D.TREASURES).length}`);
line(`  경로 ${D.ROUTES.length} (육로 ${D.ROUTES.length - sea} · 수로 ${sea})`);
line(`  도시 지형 ${JSON.stringify(by(D.CITIES, c => c.t))} · 규모 ${JSON.stringify(by(D.CITIES, c => c.size))}`);
const combo = by(D.CITIES, c => `${c.t}${c.size}`);
line(`  쓰이는 (지형,규모) 조합 ${Object.keys(combo).length}종 — ${JSON.stringify(combo)}`);

/* ── 2. 깃발 ────────────────────────────────────────────────────── */
head('2. 깃발 —  성씨 한자로 세력이 갈리는가');
const missing = new Set();
const glyph = r => { if (!SURNAME[r]) missing.add(r); return SURNAME[r] || r[0]; };
const all = new Set();
let worst = { n: 0 };
D.SCENARIOS.forEach(s => {
  const rl = rulersOf(s);
  rl.forEach(r => all.add(r));
  const m = {};
  rl.forEach(r => (m[glyph(r)] = m[glyph(r)] || []).push(r));
  const clash = Object.entries(m).filter(([, v]) => v.length > 1);
  const n = clash.reduce((a, [, v]) => a + v.length, 0);
  if (n > worst.n) worst = { n, s, clash };
  line(`  ${String(s.year).padStart(3)}년 ${s.title.padEnd(12)} 세력 ${String(rl.length).padStart(2)}` +
       ` · 구별 불가 ${String(n).padStart(2)}명 ` + clash.map(([k, v]) => `${k}(${v.join('·')})`).join(' '));
});
if (missing.size) line(`  ※ 성씨 표에 없는 군주: ${[...missing].join(' · ')}`);
line(`\n  군주 총원 ${all.size}명 · 깃발 글자 ${new Set([...all].map(glyph)).size}종`);
line(`  최악 —  ${worst.s.year}년 ${worst.s.title}: ${worst.n}명`);

/* 세대 승계인가 다른 가문인가 —  같은 글자를 쓰는 군주가 «동시에» 등장하는가 */
const byGlyph = {};
[...all].forEach(r => (byGlyph[glyph(r)] = byGlyph[glyph(r)] || []).push(r));
const succession = [], collision = [];
Object.entries(byGlyph).filter(([, v]) => v.length > 1).forEach(([g, v]) => {
  let maxTogether = 0;
  D.SCENARIOS.forEach(s => {
    const rl = new Set(rulersOf(s));
    maxTogether = Math.max(maxTogether, v.filter(r => rl.has(r)).length);
  });
  (maxTogether > 1 ? collision : succession).push(`${g} ${v.join('·')} (최대 동시 ${maxTogether})`);
});
line(`\n  세대 승계 —  같은 깃발이 옳다 (동시 등장 없음)`);
succession.forEach(s => line('    ' + s));
line(`  다른 가문 —  여기만 깨진다`);
collision.forEach(s => line('    ' + s));

/* ── 3. 밀도 ────────────────────────────────────────────────────── */
head('3. 밀도 —  지도를 어떤 크기로 놓는가에 달렸다');
const pts = [
  ...D.CITIES.map(c => ({ name: c.name, nx: c.nx, ny: c.ny, pri: 10 + c.size })),
  ...D.PASSES.map(p => ({ name: p.name, nx: p.nx, ny: p.ny, pri: 0 })),
];
function pairs(H, M) {
  const out = [];
  for (let i = 0; i < pts.length; i++)
    for (let j = i + 1; j < pts.length; j++) {
      const dx = (pts[i].nx - pts[j].nx) * SCREEN_W, dy = (pts[i].ny - pts[j].ny) * H;
      if (Math.hypot(dx, dy) < M) out.push([pts[i].name, pts[j].name]);
    }
  return out;
}
line(`  지점 ${pts.length}곳 · 화면 폭 ${SCREEN_W} · 마커 ${MARKER}px (폭의 ${(MARKER / SCREEN_W * 100).toFixed(1)}%)`);
line(`\n  지도 높이   종횡비   겹치는 쌍   겹치는 곳   최다`);
[Math.round(SCREEN_W * SRC_H / SRC_W), 1100, MAP_H, 1672].forEach(H => {
  const pr = pairs(H, MARKER), cnt = {};
  pr.forEach(([a, b]) => { cnt[a] = (cnt[a] || 0) + 1; cnt[b] = (cnt[b] || 0) + 1; });
  const mx = Math.max(0, ...Object.values(cnt));
  line(`  ${String(H).padStart(8)}   ${(H / SCREEN_W).toFixed(2).padStart(5)}   ` +
       `${String(pr.length).padStart(8)}   ${String(Object.keys(cnt).length).padStart(6)}/${pts.length}   ${String(mx).padStart(4)}`);
});

/* 겹침 0 에 필요한 높이
 *  세로로 늘려도 가로 간격이 마커보다 좁으면 영원히 안 갈라진다. 그 쌍을 먼저 걸러낸다. */
const stuck = [];
for (let i = 0; i < pts.length; i++)
  for (let j = i + 1; j < pts.length; j++) {
    const dx = Math.abs(pts[i].nx - pts[j].nx) * SCREEN_W;
    if (dx < MARKER && pts[i].ny === pts[j].ny) stuck.push(`${pts[i].name}·${pts[j].name} (가로 ${dx.toFixed(1)}px)`);
  }
let needH = 0, needPair = null;
for (let i = 0; i < pts.length; i++)
  for (let j = i + 1; j < pts.length; j++) {
    const dx = Math.abs(pts[i].nx - pts[j].nx) * SCREEN_W, dny = Math.abs(pts[i].ny - pts[j].ny);
    if (dx >= MARKER || dny === 0) continue;
    const h = Math.sqrt(MARKER * MARKER - dx * dx) / dny;
    if (h > needH) { needH = h; needPair = `${pts[i].name}·${pts[j].name}`; }
  }
line('');
if (stuck.length) {
  line(`  ※ 세로로 아무리 늘려도 안 갈라지는 쌍이 ${stuck.length}개 있다 — ${stuck.join(' · ')}`);
  line(`     세로 좌표가 정확히 같다. 그러므로 «겹침 0 은 늘리기로 도달할 수 없다.»`);
}
line(`  그 쌍을 빼도 겹침 0 에 필요한 높이는 약 ${Math.round(needH / 100) * 100}px` +
     ` (화면 높이의 ${(needH / 1672).toFixed(0)}배) — 마지막까지 걸리는 것은 ${needPair}`);
line('  → 배치로는 풀리지 않는다. 「한꺼번에 보여주지 않는 규칙」이 반드시 필요하다.');

/* 크기 ↔ 개수 —  겹치지 않게 놓을 수 있는 최대 (큰 도시 우선) */
function fit(H, M) {
  const kept = [];
  [...pts].sort((a, b) => b.pri - a.pri).forEach(p => {
    if (kept.every(q => Math.hypot((p.nx - q.nx) * SCREEN_W, (p.ny - q.ny) * H) >= M)) kept.push(p);
  });
  return kept;
}
line(`\n  겹치지 않게 동시에 놓을 수 있는 곳 (큰 도시 우선)`);
line(`  지도 높이    78px    60px    38px    24px`);
[Math.round(SCREEN_W * SRC_H / SRC_W), MAP_H].forEach(H => {
  line(`  ${String(H).padStart(8)}  ` + [78, 60, 38, 24].map(m => String(fit(H, m).length).padStart(6)).join('  '));
});
const keep = fit(MAP_H, MARKER);
const drop = pts.filter(p => !keep.includes(p));
line(`\n  높이 ${MAP_H} · ${MARKER}px 에서 살아남는 ${keep.length}곳 — ${keep.slice(0, 12).map(p => p.name).join(' · ')} …`);
line(`  빠지는 ${drop.length}곳 — 관문 ${drop.filter(p => !p.pri).length} · 도시 ${drop.filter(p => p.pri).length}`);

/* ── 4. 색 ──────────────────────────────────────────────────────── */
head('4. 세력색 —  20종이 지각적으로 갈리는가');
const hex2lab = h => {
  const v = i => { let c = parseInt(h.slice(1 + i * 2, 3 + i * 2), 16) / 255; return c > 0.04045 ? ((c + 0.055) / 1.055) ** 2.4 : c / 12.92; };
  const [r, g, b] = [v(0), v(1), v(2)];
  const X = (r * .4124 + g * .3576 + b * .1805) / .95047, Y = r * .2126 + g * .7152 + b * .0722,
        Z = (r * .0193 + g * .1192 + b * .9505) / 1.08883;
  const f = t => t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
  return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))];
};
const labs = D.CLAN_COLORS.map(hex2lab);
const near = [];
for (let i = 0; i < labs.length; i++)
  for (let j = i + 1; j < labs.length; j++) {
    const dE = Math.hypot(...labs[i].map((v, k) => v - labs[j][k]));
    if (dE < 30) near.push([D.CLAN_COLORS[i], D.CLAN_COLORS[j], Math.round(dE)]);
  }
near.sort((a, b) => a[2] - b[2]);
line(`  ΔE(CIE76) 30 미만인 쌍 ${near.length}개`);
near.forEach(([a, b, d]) => line(`    ${a} / ${b}   ΔE ${d}`));
line('\n  ※ 시작 시점에는 색이 유일하다 —  js/game.js 가 CLAN_COLORS[i % 20] 을 쓰고');
line('     시나리오당 세력은 최대 20 이다.');
line('     판 도중에 서던 세력이 색을 재사용하던 것은 Events.clanColor 로 막았다.');
line('     그러므로 남은 문제는 위의 지각 거리뿐이다 —  작은 테두리에서는 더 붙는다.');
