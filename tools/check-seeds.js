/* =========================================================================
 *  판세의 말 검수 —  node tools/check-seeds.js [-v]
 *
 *  js/seeds.js 의 줄이 시나리오 출발점에서 제대로 걸리는지 본다.
 *   ① 이름 — 말할 이(who)가 장수 목록에 있고, 공격 · 막는 군주가 어느 시나리오의 군주인가
 *   ② 지난 일 열쇠 — if 안의 past('…') · lived('…') 가 PAST · AT · 이벤트 id 에 있는가
 *   ③ 자리표가 빈 채로 남지 않는다
 *   ④ 시나리오마다 «이 판이면 이 줄» 이 걸린다(EXPECT) — 출발점의 사정
 *   ⑤ 되풀이 — 같은 줄을 반년 안에 두 번 듣지 않고, 두 해가 지나면 다시 듣는다
 *   끝에 어느 시나리오 출발점에서도 걸리지 않는 줄을 적는다(판이 흘러가서 닿는 줄이면 괜찮다).
 *   -v 를 붙이면 시나리오마다 걸린 줄을 모두 찍는다.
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
['data.js', 'events.js', 'story.js', 'annals.js', 'renown.js', 'talent.js', 'rivals.js', 'seeds.js'].forEach(f => {
  try { load(f); } catch (e) { if (['data.js', 'events.js', 'rivals.js', 'seeds.js'].includes(f)) throw e; }
});
const grab = e => vm.runInContext(e, sb);
const { SCENARIOS, CITIES, GENERALS, LIFE, Seeds, Events } = grab('({ SCENARIOS, CITIES, GENERALS, LIFE, Seeds, Events })');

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
const citiesOf = (st, ci) => CITIES.map(c => c.id).filter(id => st.cities[id].clan === ci);
const LAND = grab('Rivals.LAND');
/* 치는 성 — 줄에 땅(to)이 걸려 있으면 그 땅 안의 성을 먼저 */
const target = (st, dc, land) => { const ids = citiesOf(st, dc); return (land && ids.find(id => (LAND[land] || []).includes(id))) || ids[0]; };

/* ① 이름 · ② 지난 일 열쇠 · ③ 자리표 */
console.log('① 이름 · ② 지난 일 열쇠 · ③ 자리표');
const rulers = new Set(SCENARIOS.flatMap(s => s.clans.map(c => c[0])));
const keys = new Set([...Object.keys(Events.api.PAST), ...Object.keys(Events.api.AT), ...Events.STORY.map(e => e.id)]);
const ids = new Set();
for (const e of Seeds.SEEDS) {
  if (ids.has(e.id)) err(`${e.id}: id 가 겹친다`); ids.add(e.id);
  e.who.forEach(n => { if (!GENERALS[n]) err(`${e.id}: 말할 이 ${n} 이 장수 목록에 없다`); });
  [].concat(e.a || [], e.d || []).forEach(n => { if (!rulers.has(n)) console.log(`  · ${e.id}: ${n} 은 어느 시나리오의 군주도 아니다(판이 흘러가 군주가 되어야 걸린다)`); });
  if (e.to && !LAND[e.to]) err(`${e.id}: 땅 ${e.to} 이 Rivals.LAND 에 없다`);
  if (e.if) for (const m of e.if.toString().matchAll(/(?:past|lived)\('([^']+)'\)/g)) if (!keys.has(m[1])) err(`${e.id}: 지난 일 열쇠 ${m[1]} 이 없다`);
  e.say.forEach(t => { if (/\{(?!to\}|foe\})[^}]*\}/.test(t)) err(`${e.id}: 모르는 자리표 — ${t.slice(0, 30)}`); });
  if (e.win && e.who.some(n => LIFE[n] && LIFE[n][1] && LIFE[n][1] < e.win[0])) console.log(`  · ${e.id}: ${e.who.filter(n => LIFE[n] && LIFE[n][1] < e.win[0]).join(' ')} 는 ${e.win[0]} 전에 죽는다`);
}

/* ④ 시나리오 출발점 — [시나리오, 공격, 막는 쪽, 걸려야 할 줄] */
const EXPECT = [
  [3, '하진', '장각', 'hg_fire'], [3, '장각', '하진', 'hg_rise'],
  [0, '동탁', '원소', 'dt_split'], [0, '조조', '동탁', 'cc_sanjo'], [0, '손견', '동탁', 'sg_hwaung'], [0, '원소', '한복', 'ws_gizu'],
  [4, '이각', '조조', 'ig_west'],
  [1, '조조', '여포', 'cc_lubu'], [1, '손책', '왕랑', 'sc_gangdong'],
  [16, '손책', '유요', 'sc_ujeo'], [16, '손책', '엄백호', 'sc_gangdong'],
  [6, '조조', '여포', 'cc_habi'], [6, '원소', '공손찬', 'ws_yeokgyeong'],
  [7, '조조', '원소', 'cc_wonso'], [7, '원소', '조조', 'ws_jigu'],
  [2, '조조', '유표', 'cc_hyeongju'], [2, '손권', '유표', 'sn_hwangjo'],
  [8, '손권', '조조', 'sk_jeokbyeok'], [8, '유비', '조조', 'lb_jeokbyeok'], [8, '조조', '손권', 'cc_jiang'],
  [9, '조조', '마초', 'cc_machao'], [9, '마초', '조조', 'mc_wisu'], [9, '유비', '유장', 'lb_ikju'],
  [10, '조조', '유비', 'cc_chok'], [10, '손권', '조조', 'sk_hapbi'],
  [11, '손권', '유비', 'sk_baekui'], [11, '조조', '유비', 'cc_beonseong'], [10, '유비', '조조', 'lb_hanjung'], [11, '유비', '조조', 'lb_beonseong'],
  [12, '유비', '손권', 'lb_iryeong'], [12, '손권', '유비', 'sk_iryeong'], [12, '조비', '손권', 'cp_sonkwon'],
  [13, '유선', '조예', 'zl_jaogok'], [13, '조예', '유선', 'cy_jigu'],
  [14, '유선', '사마의', 'gy_biui'],
  [15, '사마사', '관구검', 'sm_hoenam'], [15, '관구검', '사마사', 'gg_night'],
];
console.log('④ 시나리오 출발점 — 이 판이면 이 줄');
const hit = new Set();
for (const [si, a, d, want] of EXPECT) {
  const st = newGame(si), ac = clanOf(st, a), dc = clanOf(st, d);
  if (ac < 0 || dc < 0) { err(`${si} ${a}→${d}: 판에 없는 세력`); continue; }
  const land = (Seeds.SEEDS.find(e => e.id === want) || {}).to;
  const r = Seeds.line(st, { ac, dc, to: target(st, dc, land), from: citiesOf(st, ac)[0], lead: a });
  if (!r) { err(`${SCENARIOS[si].year} ${a}→${d}: 아무 줄도 걸리지 않는다(기대 ${want})`); continue; }
  hit.add(r.id);
  if (r.id !== want) err(`${SCENARIOS[si].year} ${a}→${d}: ${r.id} 가 걸렸다(기대 ${want})`);
  if (/\{|undefined|null/.test(r.text)) err(`${r.id}: 자리표가 남았다 — ${r.text}`);
  if (V) console.log(`  ${SCENARIOS[si].year} ${a}→${d}  [${r.id}] ${r.who}: ${r.text.replace(/\n/g, ' / ')}`);
}

/* 모든 짝을 훑어 덤으로 걸리는 줄도 본다 */
for (let si = 0; si < SCENARIOS.length; si++) {
  const st0 = newGame(si);
  st0.clans.forEach((A, ac) => st0.clans.forEach((D, dc) => {
    if (ac === dc) return;
    const st = newGame(si);
    const r = Seeds.line(st, { ac, dc, to: target(st, dc), from: citiesOf(st, ac)[0], lead: A.ruler });
    if (r) { hit.add(r.id); if (V && !EXPECT.some(x => x[0] === si && x[1] === A.ruler && x[2] === D.ruler)) console.log(`  · ${SCENARIOS[si].year} ${A.ruler}→${D.ruler}  [${r.id}] ${r.who}`); }
  }));
}

/* ⑤ 되풀이 */
console.log('⑤ 되풀이');
{
  const st = newGame(7), ac = clanOf(st, '조조'), dc = clanOf(st, '원소');
  const o = { ac, dc, to: citiesOf(st, dc)[0], from: citiesOf(st, ac)[0], lead: '조조' };
  const r1 = Seeds.line(st, o), r2 = Seeds.line(st, o);
  if (!r1) err('관도 조조→원소: 첫 줄이 없다');
  if (r2 && r1 && r2.id === r1.id) err('같은 줄이 연달아 나온다');
  st.month += 30; while (st.month > 12) { st.month -= 12; st.year++; }
  st.year = Math.min(st.year, 200);   // 줄의 해(win) 안에서 시간만 흐른 것으로
  st.flags['sd|cc_wonso'].t -= 30;
  const r3 = Seeds.line(st, o);
  if (!r3 || r3.id !== 'cc_wonso') err(`두 해 뒤에 다시 나오지 않는다(${r3 && r3.id})`);
}

/* ⑥ 회의 무대 — Council.march 가 판세의 말을 실제로 무대에 올리는가 */
console.log('⑥ 회의 무대');
{
  const said = []; let cast = [];
  sb.UI.speech = async (who, text) => { said.push([who, text]); };
  sb.Stages = { scene: async (set, names, fn) => { cast = names; return fn(); } };
  load('council.js');
  const Council = grab('Council');
  const run = async (si, a, d, lead, advisor, vanguard) => {
    const st = newGame(si); sb.Game.get = () => st; said.length = 0;
    const ac = clanOf(st, a), dc = clanOf(st, d), to = citiesOf(st, dc)[0], from = citiesOf(st, ac)[0];
    await Council.march({ lead, advisor, vanguard, from: 'A', to: 'B', mine: 9000, foe: 5000, foeGen: null, tribe: false, ac, dc, toId: to, fromId: from });
    return { said: said.slice(), cast: cast.slice() };
  };
  (async () => {
    /* 말할 이가 책사 — 병력 이야기 다음 줄이 판세의 말로 */
    let r = await run(7, '조조', '원소', '조조', '순욱', '허저');
    const adv = r.said.find(x => x[0] === '순욱');
    if (!adv || !/의심/.test(adv[1])) err(`관도 — 책사 순욱이 판세의 말을 하지 않는다: ${JSON.stringify(r.said)}`);
    /* 말할 이가 자리에 없던 사람 — 무대에 불러 세우고 책사 다음에 말한다 */
    r = await run(8, '손권', '조조', '손권', '장소', '감녕');
    const i = r.said.findIndex(x => x[0] === '주유');
    if (i < 0 || !r.cast.includes('주유')) err(`적벽 — 주유가 무대에 서지 않는다: ${JSON.stringify(r.cast)}`);
    else if (r.said[i - 1][0] !== '장소') err('적벽 — 주유가 책사 다음에 말하지 않는다');
    if (V) r.said.forEach(x => console.log(`  ${x[0]}: ${x[1].replace(/\n/g, ' / ')}`));
    finish();
  })();
}

function finish() {
const never = Seeds.SEEDS.filter(e => !hit.has(e.id)).map(e => e.id);
console.log(`줄 ${Seeds.SEEDS.length} 개 가운데 시나리오 출발점에서 걸리는 줄 ${hit.size} 개` + (never.length ? ` · 판이 흘러가야 닿는 줄: ${never.join(' ')}` : ''));
console.log(bad ? `✗ ${bad} 건` : '✓ 판세의 말 검사 통과');
process.exit(bad ? 1 : 0);
}
