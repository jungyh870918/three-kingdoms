/* =========================================================================
 *  사서 이벤트 목록 —  node tools/list-events.js [찾을말]
 *  묶음(story · annals · renown · talent) · id · 제목 · 등급 · 조건문(한 줄로)을 표로 낸다.
 *  찾을말을 주면 id · 제목 · 조건문에 그 말이 든 것만.
 * ========================================================================= */
const fs = require('fs'), vm = require('vm'), path = require('path');
const ROOT = path.join(__dirname, '..');
const sb = { console, Math, JSON, Object, Array, String, Number, Boolean, Set, Map, Promise, Error };
sb.globalThis = sb; vm.createContext(sb);
const quiet = new Proxy({}, { get: () => () => {} });
sb.UI = quiet; sb.Game = quiet; sb.Stages = { play: async () => {}, scene: async () => {} };
for (const f of ['data.js', 'events.js', 'story.js', 'annals.js', 'renown.js', 'talent.js', 'human.js', 'tribes.js'])
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', f), 'utf8'), sb, { filename: f });
const E = vm.runInContext('Events', sb);
const src = {};
for (const f of ['story', 'annals', 'renown', 'talent']) {
  const s = fs.readFileSync(path.join(ROOT, 'js', f + '.js'), 'utf8');
  for (const m of s.matchAll(/id:\s*'([^']+)'/g)) src[m[1]] = src[m[1]] || f;
}
const q = process.argv[2];
for (const e of E.STORY) {
  const c = (e.cond || '').toString().replace(/\s+/g, ' ');
  const row = `${src[e.id] || '?'}\t${e.id}\t${e.title || ''}\t${e.tier}\t${c}`;
  if (!q || row.includes(q)) console.log(row);
}
