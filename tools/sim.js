/* =========================================================================
 *  모의 판 — 화면 없이 게임의 사건 쪽만 굴리는 껍데기 (tools/check-pacing.js 등이 함께 쓴다)
 *  tools/check-events.js 의 껍데기와 같은 요지 · 다만 무엇이 화면을 끊었는지 센다.
 *
 *    const sim = require('./sim')();     sim.newGame(si, ci); await sim.month(); sim.st …
 *    sim.log  — 이번 달에 일어난 일 [{ k: 'story'|'random'|'diplo'|'death'|'speech', id, pop }]
 *      pop = 화면을 멈추고 눌러야 넘어가는 것(대사 창 · 장면) · false 보고 한 줄 · null «지난 기록»에만
 * ========================================================================= */
const fs = require('fs'), vm = require('vm'), path = require('path');
const ROOT = path.join(__dirname, '..');

module.exports = function makeSim() {
  const sb = { console, Math, JSON, Object, Array, String, Number, Boolean, Set, Map, Promise, Error };
  sb.globalThis = sb; vm.createContext(sb);
  const load = f => vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', f), 'utf8'), sb, { filename: f });
  const S = { st: null, log: [], cur: null };
  const note = (k, id, pop) => S.log.push({ k, id, pop });

  /* UI — 대사 창(speech)은 화면을 멈춘다. 무대 안의 대사는 그 무대 한 번으로 센다 */
  const ui = {
    speech: async (who, text, title) => {
      if (S.cur) return;                                   // 무대 안의 대사 — 무대 하나로 셈
      note(/별세/.test(title || '') ? 'death' : 'speech', title || who, true);
    },
    confirm: async () => Math.random() < 0.5,
    /* «지난 기록»에만 적는 줄(js/events.js relOf — 먼 세력의 일) — pop: null */
    remember: h => { if (/세상을 떠났습니다/.test(h)) note('death', h, null); },
    yl: s => s, gr: s => s, rd: s => s, cy: s => s, mg: s => s,
  };
  sb.UI = new Proxy(ui, { get: (o, k) => (k in o ? o[k] : async () => {}) });
  let ids = null;
  const kindOf = id => {
    if (!ids) { const E = vm.runInContext('Events', sb); ids = { story: new Set(E.STORY.map(e => e.id)), random: new Set(E.RANDOM_ALL.map(e => e.id)) }; }
    return ids.story.has(id) ? 'story' : ids.random.has(id) ? 'random' : 'diplo';
  };
  sb.Stages = {
    play: async (ev, st, ...a) => {
      const E = vm.runInContext('Events', sb), how = E.showOf ? E.showOf(st, ev) : 'scene';
      note(kindOf(ev.id), ev.id, how === 'scene');                // 장면이 아닌 남의 일(js/events.js showOf)은 화면을 멈추지 않는다
      S.cur = ev.id;
      try { return how === 'scene' ? await ev.run(st, ...a) : await E.quietRun(ev, st, a, how); } finally { S.cur = null; }
    },
    scene: async (stage, names, fn) => fn(), reserve: () => ({}),
  };
  load('data.js');
  const { CITIES, GENERALS, LIFE, SCENARIOS, ROUTES } = vm.runInContext('({ CITIES, GENERALS, LIFE, SCENARIOS, ROUTES })', sb);
  const ADJ = {}; CITIES.forEach(c => { ADJ[c.id] = []; }); ROUTES.forEach(([a, b]) => { ADJ[a].push(b); ADJ[b].push(a); });
  const stat = n => GENERALS[n] || [40, 40, 40, 40, 40, 40, 5, 1];
  const rr = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  const game = {
    ADJ,
    grant: (name, item) => { const g = S.st.gens[name]; if (!g) return false; g.items = g.items || []; if (g.items.includes(item)) return false; g.items.push(item); return true; },
    moveGen: (name, toCity, toClan) => { const g = S.st.gens[name]; if (!g) return; game.removeFromCity(name); g.city = toCity; if (toClan !== undefined) g.clan = toClan; if (g.clan >= 0) S.st.cities[toCity].gens.push(name); },
    removeFromCity: name => { CITIES.forEach(c => { const a = S.st.cities[c.id].gens, i = a.indexOf(name); if (i >= 0) { a.splice(i, 1); game.assignOfficers(c.id); } }); },
    assignOfficers: cid => { const c = S.st.cities[cid]; c.governor = c.gens.length ? c.gens[0] : null; },
    killGen: name => { game.removeFromCity(name); CITIES.forEach(c => { const a = S.st.cities[c.id].prisoners, i = a.indexOf(name); if (i >= 0) a.splice(i, 1); }); delete S.st.gens[name]; },
    checkRulers: () => {
      S.st.clans.forEach(cl => {
        if (!cl.alive) return;
        if (S.st.gens[cl.ruler] && S.st.gens[cl.ruler].clan === cl.id) return;
        const pool = Object.values(S.st.gens).filter(g => g.clan === cl.id);
        if (!pool.length) { cl.alive = false; CITIES.forEach(c => { if (S.st.cities[c.id].clan === cl.id) S.st.cities[c.id].clan = -1; }); }
        else cl.ruler = pool[0].name;
      });
    },
    captureCity: (ci, cid, troops) => { const c = S.st.cities[cid]; c.gens.slice().forEach(n => { if (S.st.gens[n]) { S.st.gens[n].clan = -1; game.removeFromCity(n); } }); c.clan = ci; c.troops = Math.max(500, troops | 0); c.governor = null; },
    surrenderTo: (from, to) => { CITIES.forEach(c => { if (S.st.cities[c.id].clan === from) S.st.cities[c.id].clan = to; }); Object.values(S.st.gens).forEach(g => { if (g.clan === from) g.clan = to; }); S.st.clans[from].alive = false; },
    get: () => S.st,
  };
  sb.Game = new Proxy(game, { get: (o, k) => (k in o ? o[k] : () => null) });
  ['events.js', 'story.js', 'annals.js', 'renown.js', 'talent.js', 'human.js', 'tribes.js'].forEach(load);
  const Events = vm.runInContext('Events', sb);

  function newGame(si, pci) {
    const sc = SCENARIOS[si];
    const st = S.st = { scen: si, year: sc.year, month: sc.month, playerClan: pci, clans: [], cities: {}, gens: {}, hist: [], flags: {}, market: { riceBuy: 100, riceSell: 70 } };
    CITIES.forEach(d => {
      const k = d.size;
      st.cities[d.id] = { id: d.id, clan: -1, gens: [], prisoners: [], governor: null, pop: rr(60000, 130000) * k, gold: rr(700, 2200) * k, rice: rr(25000, 62000) * k,
        troops: rr(4000, 11000) * k, loyal: rr(58, 84), agri: rr(20, 34) + k * 12, comm: rr(18, 32) + k * 12, tech: rr(20, 40) + k * 8, flood: rr(35, 60),
        wall: rr(45, 70) + k * 6, train: rr(35, 60), bows: rr(2, 8) * 500 * k, cbows: 0, horses: rr(1, 5) * 400 * k };
    });
    sc.clans.forEach(([ruler, cityIds, place], i) => {
      st.clans.push({ id: i, ruler, alive: true, isPlayer: i === pci, allies: {}, truce: {}, relation: {} });
      cityIds.forEach(cid => { if (st.cities[cid]) { st.cities[cid].clan = i; st.cities[cid].gens = []; } });
      (place || []).forEach(([cid, names]) => names.split(' ').filter(Boolean).forEach(nm => {
        if (!GENERALS[nm] || st.gens[nm]) return;
        const L = LIFE[nm]; if (L && L[1] && L[1] < st.year) return;
        st.gens[nm] = { name: nm, clan: i, city: cid, acted: false, loyal: nm === ruler ? 100 : clamp(60 + stat(nm)[6] * 3 + rr(-6, 8), 40, 99) };
        if (st.cities[cid]) st.cities[cid].gens.push(nm);
      }));
      if (!st.gens[ruler]) { const cid = cityIds[0]; st.gens[ruler] = { name: ruler, clan: i, city: cid, acted: false, loyal: 100 }; st.cities[cid].gens.push(ruler); }
      cityIds.forEach(cid => { if (st.cities[cid] && st.cities[cid].gens.length) game.assignOfficers(cid); });
    });
    Object.keys(GENERALS).forEach(nm => {
      if (st.gens[nm]) return;
      const L = LIFE[nm] || [0, 0];
      if ((L[0] && L[0] > st.year) || (L[1] && L[1] < st.year)) return;
      const home = (sc.free || {})[nm] || stat(nm)[7];
      st.gens[nm] = { name: nm, clan: -1, city: st.cities[home] ? home : 1, acted: false, loyal: 0 };
    });
    st.clans.forEach((a, i) => st.clans.forEach((b, j) => { if (i !== j) a.relation[j] = rr(30, 55); }));
    /* 시나리오가 적은 맹약 · 병력 (js/game.js newGame 과 같게) */
    (sc.allies || []).forEach(([a, b]) => { const A = st.clans.find(c => c.ruler === a), B = st.clans.find(c => c.ruler === b);
      if (A && B) { A.allies[B.id] = 1; B.allies[A.id] = 1; A.relation[B.id] = 75; B.relation[A.id] = 75; } });
    (sc.truce || []).forEach(([a, b, m]) => { const A = st.clans.find(c => c.ruler === a), B = st.clans.find(c => c.ruler === b);
      if (A && B) { A.truce[B.id] = m; B.truce[A.id] = m; } });
    Object.entries(sc.troops || {}).forEach(([cid, n]) => { if (st.cities[cid]) st.cities[cid].troops = n; });
    vm.runInContext('Tribes', sb).init(st);
    return st;
  }
  /* 전쟁 흉내 — 인접한 성을 이따금 빼앗아 판이 흐르게 한다 */
  function warTick() {
    const st = S.st;
    if (Math.random() > 0.5) return;
    const owned = CITIES.map(c => c.id).filter(id => st.cities[id].clan >= 0);
    if (!owned.length) return;
    const src = owned[Math.floor(Math.random() * owned.length)], me = st.cities[src].clan;
    const cl = st.clans[me];
    const tgt = ADJ[src].filter(id => { const d = st.cities[id].clan; return d !== me && !(d >= 0 && (cl.allies[d] || cl.truce[d])); });
    if (!tgt.length) return;
    const dst = tgt[Math.floor(Math.random() * tgt.length)];
    game.captureCity(me, dst, Math.floor(st.cities[src].troops * 0.4));
    const pool = st.cities[src].gens;
    if (pool.length > 1) { const n = pool[pool.length - 1]; game.removeFromCity(n); st.gens[n].city = dst; st.cities[dst].gens.push(n); }
    game.checkRulers();
  }
  /* 한 달 — 사건 · 사망을 돌리고 달을 넘긴다. 그 달의 기록을 돌려준다 */
  async function month(war = true) {
    const st = S.st; S.log = [];
    const lines = [];
    Object.values(st.tribes || {}).forEach(t => { if (t.cd > 0) t.cd--; });
    st.clans.forEach(cl => Object.keys(cl.truce || {}).forEach(k => { cl.truce[k]--; if (cl.truce[k] <= 0) delete cl.truce[k]; }));
    Events.aiHistory(st, lines);                    /* 게임과 같은 차례 — js/game.js 의 달 넘김 */
    await Events.monthly(st, lines);
    lines.forEach(l => { if (/세상을 떠났습니다/.test(l)) note('death', l, false); });
    st.month++; if (st.month > 12) { st.month = 1; st.year++; }
    if (war) warTick();
    return S.log;
  }
  return { sb, Events, SCENARIOS, CITIES, LIFE, GENERALS, newGame, month, warTick, get st() { return S.st; } };
};
