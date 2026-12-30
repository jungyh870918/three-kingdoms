/* =========================================================================
 *  출진의 한마디 검수 —  node tools/check-rivals.js [-v]
 *
 *  시나리오마다 판을 만들어, 사연 있는 짝(조조 → 손권, 원소 → 조조 …)이 출진할 때
 *  어떤 말을 고르는지 본다. 다음을 감시한다.
 *   ① 자리표({foe} {to} …)가 빈 채로 남지 않는다
 *   ② 같은 짝을 거듭 쳐도 같은 말이 연달아 나오지 않는다(돌려 쓴다)
 *   ③ 지난 일 — 적벽 앞(208) 판의 조조는 «적벽의 빚» 을 말하지 않고, 적벽 뒤(211) 판의 조조는 말한다
 *   ④ 이 판의 싸움 기록 — 물러난 뒤 다시 치면 설욕의 말이 나온다
 *   -v 를 붙이면 뽑힌 대사를 모두 찍는다.
 * ========================================================================= */
const fs = require('fs'), vm = require('vm'), path = require('path');
const ROOT = path.join(__dirname, '..');
const V = process.argv.includes('-v');
let bad = 0;
const err = m => { console.log('  ✗ ' + m); bad++; };

const sb = { console, Math, JSON, Object, Array, String, Number, Boolean, Set, Map, Promise, Error, RegExp };
sb.globalThis = sb;
vm.createContext(sb);
const load = f => vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', f), 'utf8'), sb, { filename: f });
sb.UI = { yl: s => s, gr: s => s, rd: s => s, cy: s => s, mg: s => s, speech: async () => {} };
sb.Game = { ADJ: {}, removeFromCity: () => {}, assignOfficers: () => {} };
load('data.js');
load('events.js');
load('rivals.js');
const grab = e => vm.runInContext(e, sb);
const { SCENARIOS, CITIES, GENERALS, LIFE, Rivals, Events } = grab('({ SCENARIOS, CITIES, GENERALS, LIFE, Rivals, Events })');

function newGame(si) {
  const sc = SCENARIOS[si];
  const st = { scen: si, year: sc.year, month: sc.month || 1, playerClan: 0, clans: [], cities: {}, gens: {}, flags: {} };
  CITIES.forEach(d => { st.cities[d.id] = { id: d.id, clan: -1, gens: [], prisoners: [] }; });
  sc.clans.forEach(([ruler, ids, place], i) => {
    st.clans.push({ id: i, ruler, alive: true, allies: {}, truce: {}, relation: {} });
    ids.forEach(id => { st.cities[id].clan = i; });
    (place || []).forEach(([cid, names]) => names.split(' ').filter(Boolean).forEach(n => {
      if (!GENERALS[n] || st.gens[n]) return;
      const L = LIFE[n]; if (L && L[1] && L[1] < st.year) return;
      st.gens[n] = { name: n, clan: i, city: cid }; st.cities[cid].gens.push(n);
    }));
    if (!st.gens[ruler]) st.gens[ruler] = { name: ruler, clan: i, city: ids[0] };
  });
  Object.keys(GENERALS).forEach(n => {
    if (st.gens[n]) return;
    const L = LIFE[n] || [0, 0];
    if ((L[0] && L[0] > st.year) || (L[1] && L[1] < st.year)) return;
    st.gens[n] = { name: n, clan: -1, city: GENERALS[n][7] };
  });
  Events.bookkeep(st);
  return st;
}
const clanOf = (st, r) => st.clans.findIndex(c => c.alive && c.ruler === r);
const cityOf = (st, ci) => CITIES.map(c => c.id).find(id => st.cities[id].clan === ci);

/* 시나리오 · 공격 군주 · 막는 군주 · 기대(말에 들어 있어야 할 글자, 들어 있으면 안 되는 글자) */
const CASES = [
  [8, '조조', '손권', null, '적벽'],          // 208 — 적벽 앞
  [9, '조조', '손권', '적벽|손중모|동남풍', null], // 211 — 적벽 뒤
  [7, '원소', '조조', null, null],
  [1, '원술', '유비', '유비라는', null],
  [5, '원술', '조조', null, null],            // 196 — 아직 칭제 앞
  [6, '원술', '조조', '짐|천자|옥새|당도고', null],  // 198 — 칭제 뒤
  [9, '마초', '유비', null, null],
  [10, '조조', '유비', null, null],
  [12, '유비', '손권', null, null],
  [9, '마초', '조조', null, null],
  [3, '장각', '하진', '창천|황천', null],
  [0, '손견', '동탁', '삼족', null],
  [0, '동탁', '원소', null, null],
  [1, '여포', '조조', null, null],
  [14, '사마의', '유선', null, '기산'],         // 240 — 제갈량이 죽은 뒤
  [15, '관구검', '사마사', null, null],
];

for (const [si, a, d, want, ban] of CASES) {
  const st = newGame(si);
  const ac = clanOf(st, a), dc = clanOf(st, d);
  if (ac < 0 || dc < 0) { err(`${si} ${a}→${d}: 판에 없는 세력`); continue; }
  const to = cityOf(st, dc), from = cityOf(st, ac);
  const seen = [];
  for (let k = 0; k < 4; k++) {
    const r = Rivals.line(st, { ac, dc, to, from, lead: a }, 'march');
    if (!r) { seen.push(null); continue; }
    if (/\{[a-z]+(:[^}]*)?\}/.test(r.text) || (r.back && /\{[a-z]+/.test(r.back))) err(`${si} ${a}→${d}: 자리표가 남음 — ${r.text}`);
    if (/\b(undefined|null)\b/.test(r.text)) err(`${si} ${a}→${d}: 빈 값 — ${r.text}`);
    seen.push(r.text);
  }
  const first = seen.find(Boolean);
  if (!first) { err(`${si} ${a}→${d}: 한마디가 없음`); continue; }
  if (want && !new RegExp(want).test(first)) err(`${si} ${a}→${d}: «${want}» 가 있어야 함 — ${first}`);
  if (ban && new RegExp(ban).test(first)) err(`${si} ${a}→${d}: «${ban}» 가 없어야 함 — ${first}`);
  if (seen[0] && seen[1] && seen[0] === seen[1] && new Set(seen.filter(Boolean)).size > 1) err(`${si} ${a}→${d}: 같은 말이 연달아`);
  if (V) console.log(`\n[${SCENARIOS[si].year} ${a} → ${d}]\n  ` + seen.filter(Boolean).map(s => s.replace(/\n/g, ' / ')).join('\n  '));
}

/* ④ 설욕 — 사연 없는 짝이 물러난 뒤 다시 친다 */
{
  const st = newGame(1);
  const ac = clanOf(st, '유표'), dc = clanOf(st, '장로');
  const to = cityOf(st, dc), from = cityOf(st, ac);
  Events.warLog(st, '유표', '장로', false, to);
  const r = Rivals.line(st, { ac, dc, to, from, lead: '유표' }, 'march');
  if (!r || !/물러난|패배/.test(r.text)) err(`설욕의 말이 나오지 않음 — ${r && r.text}`);
  else if (V) console.log(`\n[설욕 유표 → 장로]\n  ${r.text.replace(/\n/g, ' / ')}`);
  /* 컴퓨터가 쳐들어올 때는 여섯 달에 한 번만 */
  const a1 = Rivals.line(st, { ac, dc, to, from, lead: '유표' }, 'raid');
  const a2 = Rivals.line(st, { ac, dc, to, from, lead: '유표' }, 'raid');
  if (a2) err('raid: 같은 달에 두 번 말함');
}

console.log(bad ? `\n✗ ${bad} 건` : '\n✓ 출진의 한마디 — 이상 없음');
process.exitCode = bad ? 1 : 0;
