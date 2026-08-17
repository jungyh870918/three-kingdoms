#!/usr/bin/env node
/* =========================================================================
 *  node scripts/portraits/make_art_sheet.js
 *
 *  js/art.js 에 든 도트 초상을 게임이 실제로 쓰는 네 크기로 나란히 늘어놓는다.
 *    95×110 상세·이벤트   48×56 카드·목록   32×38 · 24×28 지도 마커
 *
 *  검수 시트가 "원화가 좋은가" 를 묻는다면 이 화면은 "게임에서 통하는가" 를 묻는다.
 *  한 벌로 보이는지, 축소해도 서로 구분되는지가 여기서 판정된다.
 *
 *    → assets/portraits/reports/art-sheet.html
 * ========================================================================= */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { build } = require('./lib/roster');

const ROOT = path.join(__dirname, '..', '..');
const OUT = path.join(ROOT, 'assets', 'portraits', 'reports', 'art-sheet.html');

const sb = { console }; sb.globalThis = sb; vm.createContext(sb);
vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', 'art.js'), 'utf8'), sb);
const ART = vm.runInContext('typeof ART!=="undefined"?ART:{}', sb);

const names = Object.keys(ART);
if (!names.length) { console.error('js/art.js 가 비어 있습니다.'); process.exit(1); }

const { rows } = build();
const meta = {}; rows.forEach(r => { meta[r.name] = r; });
names.sort((a, b) => (meta[b]?.score || 0) - (meta[a]?.score || 0));

/* 크기별 한 줄씩 —  같은 크기끼리 나란히 놓아야 서로 견줄 수 있다 */
const SIZES = [
  { w: 95, h: 110, label: '95×110', desc: '상세·이벤트', zoom: 1 },
  { w: 48, h: 56, label: '48×56', desc: '카드·목록', zoom: 1 },
  { w: 32, h: 38, label: '32×38', desc: '지도 마커(큼)', zoom: 1 },
  { w: 24, h: 28, label: '24×28', desc: '지도 마커(작음)', zoom: 1 },
];

const row = s => `<section>
  <h2>${s.label}<em>${s.desc}</em></h2>
  <div class="strip">${names.map(n => `
    <figure style="width:${s.w}px">
      <img src="${ART[n]}" width="${s.w}" height="${s.h}" alt="${n}">
      <figcaption>${n}</figcaption>
    </figure>`).join('')}</div>
</section>`;

const html = `<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8">
<title>도트 초상 —  실제 크기 점검</title>
<style>
 body{background:#0a0a1e;color:#dcdcf0;font-family:system-ui,'Apple SD Gothic Neo',sans-serif;margin:0;padding:20px 24px 60px}
 h1{color:#e8c850;font-size:23px;margin:0 0 6px}
 .sub{color:#9090c0;margin:0 0 6px;line-height:1.7}
 .ctl{background:#16163a;border:1px solid #33335c;padding:10px 14px;margin:14px 0 20px;display:flex;gap:20px;align-items:center;flex-wrap:wrap;font-size:14px}
 .ctl label{display:flex;gap:6px;align-items:center;cursor:pointer}
 section{border-top:1px solid #33335c;padding:16px 0}
 h2{font-size:17px;margin:0 0 12px;color:#fff} h2 em{font-style:normal;font-size:13px;color:#8888b8;margin-left:10px}
 .strip{display:flex;flex-wrap:wrap;gap:10px}
 figure{margin:0;text-align:center}
 figure img{display:block;image-rendering:pixelated}
 figcaption{font-size:11px;color:#8888b0;margin-top:3px;white-space:nowrap}
 body.zoom .strip{gap:14px}
 body.zoom figure img{transform:scale(3);transform-origin:top left}
 body.zoom figure{margin-right:0}
 body.squint .strip{filter:blur(1.6px) contrast(1.15)}
 body.nocap figcaption{visibility:hidden}
</style></head><body>
<h1>도트 초상 —  실제 크기 점검</h1>
<p class="sub"><b>${names.length}명</b> · <code>js/art.js</code> 에 든 것을 게임이 쓰는 네 크기로 늘어놓았습니다.
 이 화면은 "잘 그렸는가" 가 아니라 <b>"게임에서 통하는가"</b> 를 봅니다.</p>
<div class="ctl">
 <label><input type="checkbox" id="sq"> <b>실눈 뜨고 보기</b> — 흐리게 해서 실루엣만 남깁니다</label>
 <label><input type="checkbox" id="nc"> <b>이름 가리기</b> — 이름 없이 누군지 알아보는지</label>
 <label><input type="checkbox" id="zm"> 3배 확대</label>
</div>
<p class="sub">보는 순서 : ① 한 줄에서 <b>혼자 튀는 그림</b>이 있는가 ②
 24×28 에서 <b>서로 구분</b>되는가 ③ 이름을 가려도 누군지 아는가</p>
${SIZES.map(row).join('\n')}
<script>
 const b=document.body;
 sq.onchange=()=>b.classList.toggle('squint',sq.checked);
 nc.onchange=()=>b.classList.toggle('nocap',nc.checked);
 zm.onchange=()=>b.classList.toggle('zoom',zm.checked);
</script>
</body></html>`;

fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, html);
console.log(`도트 ${names.length}명 → assets/portraits/reports/art-sheet.html`);
