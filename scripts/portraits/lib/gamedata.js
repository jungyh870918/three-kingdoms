/* =========================================================================
 *  게임 데이터 읽기 —  js/*.js 를 그대로 불러온다.
 *
 *  이 파이프라인은 게임 코드를 고쳐 쓰지 않는다. 읽기만 한다.
 *  js/data.js · js/faces.js · js/bios.js · js/lore.js 는 브라우저용 전역
 *  선언이라 require 가 되지 않으므로 vm 으로 같은 컨텍스트에 올려 읽는다.
 *  (tools/check-faces.js 가 쓰는 방식과 같다.)
 * ========================================================================= */
'use strict';
const fs = require('fs');
const vm = require('vm');
const path = require('path');

const ROOT = path.join(__dirname, '..', '..', '..');
const JS = path.join(ROOT, 'js');

let cache = null;

function load() {
  if (cache) return cache;

  const sb = { console };
  sb.globalThis = sb;
  vm.createContext(sb);

  /* art.js 는 아직 비어 있을 수 있다. 없으면 빈 객체로 둔다. */
  for (const f of ['data.js', 'faces.js', 'bios.js', 'lore.js', 'art.js']) {
    const p = path.join(JS, f);
    if (!fs.existsSync(p)) continue;
    vm.runInContext(fs.readFileSync(p, 'utf8'), sb, { filename: p });
  }

  const g = vm.runInContext(
    '({ GENERALS: typeof GENERALS!=="undefined"?GENERALS:{},' +
    '   FACES:    typeof FACES!=="undefined"?FACES:{},' +
    '   BIOS:     typeof BIOS!=="undefined"?BIOS:{},' +
    '   LORE:     typeof LORE!=="undefined"?LORE:{},' +
    '   ART:      typeof ART!=="undefined"?ART:{},' +
    '   CITIES:   typeof CITIES!=="undefined"?CITIES:[],' +
    '   SCENARIOS:typeof SCENARIOS!=="undefined"?SCENARIOS:[] })', sb);

  cache = { ...g, ROOT, notes: loadNotes() };
  return cache;
}

/* -------------------------------------------------------------------------
 *  docs/faces-notes.md 의 표를 읽는다.
 *  | 인물 | 뼈대 | 이목구비 | 수염 / 관 | 근거 |
 *  근거 칸이 곧 "왜 이 얼굴인가" 이므로 프롬프트의 근거로 그대로 쓴다.
 * ---------------------------------------------------------------------- */
function loadNotes() {
  const p = path.join(ROOT, 'docs', 'faces-notes.md');
  if (!fs.existsSync(p)) return {};
  const out = {};
  for (const line of fs.readFileSync(p, 'utf8').split('\n')) {
    if (!line.startsWith('|')) continue;
    const c = line.split('|').map(s => s.trim());
    // c[0] 은 빈 칸, c[1]=인물 ... c[5]=근거
    if (c.length < 6) continue;
    const name = c[1];
    if (!name || name === '인물' || /^-+$/.test(name)) continue;
    const rationale = c[5];
    // "기록 → 결론" 형태. 화살표 앞이 근거, 뒤가 조형 결론이다.
    const [basis, shape] = rationale.split('→').map(s => (s || '').trim());
    out[name] = { bone: c[2], features: c[3], beardHat: c[4], rationale, basis, shape };
  }
  return out;
}

module.exports = { load, ROOT };
