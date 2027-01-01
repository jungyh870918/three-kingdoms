/* =========================================================================
 *  게임 본체 — 상태 · 월 진행 · 10 계열 명령 · AI · 이벤트
 * ========================================================================= */
const Game = (() => {

  /* ── 유틸 ───────────────────────────────────────────────────────── */
  const rnd = n => Math.floor(Math.random() * n);
  const rr = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const S = name => GENERALS[name] || [40, 40, 40, 40, 40, 40, 5, 1];
  /* 보물 보정을 더한 실제 능력  idx: 0무력 1지력 2정치 3매력 4육지 5수지 */
  const BKEY = { 0: 'w', 1: 'i', 2: 'p', 3: 'c', 4: 'l', 5: 'n' };
  function stat(name, idx) {
    const b = st && st.gens[name] && st.gens[name].bonus;
    return S(name)[idx] + ((b && b[BKEY[idx]]) || 0);
  }
  /* 보물을 준다 */
  function grant(name, item) {
    const g = st.gens[name], t = TREASURES[item];
    if (!g || !t) return false;
    g.items = g.items || [];
    if (g.items.includes(item)) return false;
    g.items.push(item);
    g.bonus = g.bonus || {};
    ['w', 'i', 'p', 'c', 'l', 'n'].forEach(k => { if (t[k]) g.bonus[k] = (g.bonus[k] || 0) + t[k]; });
    g.loyal = clamp(g.loyal + 5, 0, 100);
    return true;
  }
  const itemsOf = name => (st.gens[name] && st.gens[name].items) || [];
  const cname = id => id > 100 ? placeOf(id).name : `${id}.${CITIES[id - 1].name}`;   /* 101~ 는 이민족 부락(js/tribes.js) */
  /* 수량 입력 창의 미리보기 조각 — 아래 공식과 같은 자리에서 같은 식으로 셈한다 */
  const n0 = v => Math.round(v).toLocaleString('ko-KR');
  const neg = (k, v) => `${k} <span class="neg">−${n0(v)}</span>`;
  const pos = (k, v) => `${k} <span class="pos">+${n0(v)}</span>`;
  const left = (k, v) => `남는 ${k} <b>${n0(v)}</b>`;
  const dim = t => `<span class="dim">${t}</span>`;

  const ADJ = {}, SEAROUTE = {};
  CITIES.forEach(c => { ADJ[c.id] = []; });
  ROUTES.forEach(([a, b, w]) => { ADJ[a].push(b); ADJ[b].push(a); SEAROUTE[a + '-' + b] = w; SEAROUTE[b + '-' + a] = w; });
  const isSea = (a, b) => !!SEAROUTE[a + '-' + b];

  let st = null;
  const get = () => st;

  /* ── 초기화 ─────────────────────────────────────────────────────── */
  function newGame(scenIdx, playerClanIdx, diffIdx) {
    const sc = SCENARIOS[scenIdx];
    st = {
      scen: scenIdx, year: sc.year, month: sc.month, seasonIdx: ((sc.month - 1) / 3) | 0,
      diff: diffIdx === undefined ? DIFF_DEFAULT : clamp(diffIdx, 0, DIFFICULTY.length - 1),
      startMonth: sc.year * 12 + sc.month,
      playerClan: playerClanIdx, clans: [], cities: {}, gens: {},
      market: { riceBuy: 100, riceSell: 70, bow: 60, cbow: 90, horse: 50 },
      cursorCity: null, blink: true, marchArrow: null, hist: [], flags: {},
    };

    /* 도시 */
    CITIES.forEach(d => {
      const k = d.size;
      st.cities[d.id] = {
        id: d.id, clan: -1, gens: [], prisoners: [], governor: null, advisorName: null,
        pop: rr(60000, 130000) * k, gold: rr(700, 2200) * k, rice: rr(25000, 62000) * k,
        troops: rr(4000, 11000) * k, loyal: rr(58, 84), agri: rr(20, 34) + k * 12,
        comm: rr(18, 32) + k * 12, tech: rr(20, 40) + k * 8, flood: rr(35, 60),
        wall: rr(45, 70) + k * 6, train: rr(35, 60),
        bows: rr(2, 8) * 500 * k, cbows: rr(0, 4) * 400 * k, horses: rr(1, 5) * 400 * k,
      };
    });

    /* 세력 */
    sc.clans.forEach(([ruler, cityIds, place], i) => {
      const clan = {
        id: i, ruler, color: CLAN_COLORS[i % CLAN_COLORS.length],
        isPlayer: i === playerClanIdx, alive: true, emperor: false,
        allies: {}, truce: {}, relation: {},
      };
      st.clans.push(clan);
      cityIds.forEach(cid => {
        if (!st.cities[cid]) return;
        st.cities[cid].clan = i;
        st.cities[cid].gens = [];
      });
      (place || []).forEach(([cid, names]) => {
        names.split(' ').filter(Boolean).forEach(nm => {
          if (!GENERALS[nm] || st.gens[nm]) return;
          const L = LIFE[nm];
          if (L && L[1] && L[1] < st.year) return;          // 이미 세상을 떠난 인물
          st.gens[nm] = {
            name: nm, clan: i, city: cid, acted: false,
            loyal: nm === ruler ? 100 : clamp(60 + S(nm)[6] * 3 + rr(-6, 8), 40, 99),
          };
          if (st.cities[cid]) st.cities[cid].gens.push(nm);
        });
      });
      // 군주가 배치 목록에 없으면 첫 도시에 둔다
      if (!st.gens[ruler]) {
        const cid = cityIds[0];
        st.gens[ruler] = { name: ruler, clan: i, city: cid, acted: false, loyal: 100 };
        st.cities[cid].gens.push(ruler);
      }
      cityIds.forEach(cid => {
        const c = st.cities[cid];
        if (c && c.gens.length) assignOfficers(cid);
      });
    });

    /* 재야 무장 — 아직 등장하지 않았거나 이미 죽은 인물은 뺀다 */
    Object.keys(GENERALS).forEach(nm => {
      if (st.gens[nm]) return;
      const L = LIFE[nm] || [0, 0];
      if (L[0] && L[0] > st.year) return;
      if (L[1] && L[1] < st.year) return;
      const home = (sc.free || {})[nm] || S(nm)[7];          // 시나리오가 재야의 자리를 따로 적으면 그곳(195 판 주유 · 이장)
      st.gens[nm] = { name: nm, clan: -1, city: st.cities[home] ? home : 1, acted: false, loyal: 0 };
    });

    st.clans.forEach((a, i) => st.clans.forEach((b, j) => { if (i !== j) a.relation[j] = rr(30, 55); }));
    /* 시나리오가 적은 맹약 · 병력 — 195 판의 손책은 원술의 부장, 군사는 천여 명에서 시작한다 */
    (sc.allies || []).forEach(([a, b]) => {
      const A = st.clans.find(c => c.ruler === a), B = st.clans.find(c => c.ruler === b);
      if (A && B) { A.allies[B.id] = 1; B.allies[A.id] = 1; A.relation[B.id] = 75; B.relation[A.id] = 75; }
    });
    (sc.truce || []).forEach(([a, b, m]) => {
      const A = st.clans.find(c => c.ruler === a), B = st.clans.find(c => c.ruler === b);
      if (A && B) { A.truce[B.id] = m; B.truce[A.id] = m; }
    });
    Object.entries(sc.troops || {}).forEach(([cid, n]) => { if (st.cities[cid]) st.cities[cid].troops = n; });
    if (typeof Tribes !== 'undefined') Tribes.init(st);
    return st;
  }

  const clanCities = ci => CITIES.map(c => c.id).filter(id => st.cities[id].clan === ci);
  const clanGens = ci => Object.values(st.gens).filter(g => g.clan === ci);
  const freeGensIn = cid => Object.values(st.gens).filter(g => g.clan === -1 && g.city === cid);
  const player = () => st.clans[st.playerClan];

  function assignOfficers(cid) {
    const c = st.cities[cid];
    if (!c.gens.length) { c.governor = null; c.advisorName = null; return; }
    const ruler = c.clan >= 0 ? st.clans[c.clan].ruler : null;
    if (!c.governor || !c.gens.includes(c.governor)) {
      const cand = c.gens.includes(ruler) ? ruler :
        c.gens.slice().sort((a, b) => (S(b)[2] + S(b)[3]) - (S(a)[2] + S(a)[3]))[0];
      c.governor = cand;
    }
    const rest = c.gens.filter(n => n !== c.governor);
    c.advisorName = rest.length ? rest.slice().sort((a, b) => S(b)[1] - S(a)[1])[0] : null;
  }

  /* 무장을 지금 속한 도시 명단에서 안전하게 뺀다 */
  function removeFromCity(name) {
    CITIES.forEach(d => {
      const arr = st.cities[d.id].gens, i = arr.indexOf(name);
      if (i >= 0) { arr.splice(i, 1); assignOfficers(d.id); }
    });
  }

  function moveGen(name, toCity, toClan) {
    const g = st.gens[name];
    removeFromCity(name);
    g.city = toCity;
    if (toClan !== undefined) g.clan = toClan;
    if (g.clan >= 0) { st.cities[toCity].gens.push(name); assignOfficers(toCity); }
  }

  /* ── 렌더 갱신 ──────────────────────────────────────────────────── */
  function refresh(cid) {
    UI.date(st); UI.market(st.market);
    if (cid) UI.cityPane(st, cid);
    Render.now();
  }

  /* ═════════════════════════════════════════════════════════════════
   *  플레이어 턴
   * ════════════════════════════════════════════════════════════════ */
  async function playerPhase() {
    const p = player();
    for (const cid of clanCities(st.playerClan)) {
      const c = st.cities[cid];
      st.cursorCity = cid;
      UI.cityPane(st, cid); UI.cmdbar(-1); Render.now();
      let end = false;
      while (!end) {
        const avail = c.gens.filter(n => !st.gens[n].acted);
        UI.face(c.governor, c.governor === p.ruler);
        const prompt = `${UI.gr(p.ruler)}님, ${UI.yl(cname(cid))}에 명령을${UI.TOUCH ? '' : '(0-9)'}?`;   /* 손가락이면 번호 안내는 뺀다 */
        /* 성 안(js/cityview.js) — 들어가 있으면 건물을 눌러 명령한다. «지도로» 를 누를 때까지 도시마다 이어진다 */
        const inside = typeof CityView !== 'undefined' && CityView.available();
        let cmd = inside && CityView.on ? await CityView.open(st, cid, prompt) : await UI.topCommand(prompt, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
        if (cmd === null) continue;
        if (typeof cmd === 'object' && cmd.inside) { CityView.on = true; continue; }
        if (typeof cmd === 'object' && cmd.map) { UI.cityPane(st, cid); continue; }
        if (typeof cmd === 'object' && 'cmd' in cmd) { UI.preselect(cmd.item); cmd = cmd.cmd; }
        if (typeof cmd === 'object') {          // 지도 클릭 → 정보만 표시
          UI.cityPane(st, cmd.city);
          await UI.anyKey(`${UI.yl(cname(cmd.city))}의 상황입니다`);
          UI.cityPane(st, cid);
          continue;
        }
        if (cmd === 0) { await cmdRest(cid); end = true; break; }
        if (cmd !== 4 && cmd !== 9 && !avail.length) {
          await UI.anyKey(UI.rd('이 도시에 명령을 수행할 무장이 없습니다'));
          continue;
        }
        const handler = [null, cmdMilitary, cmdPersonnel, cmdDiplomacy, cmdInfo,
          cmdDevelop, cmdScheme, cmdMerchant, cmdSpecial, cmdSystem][cmd];
        const r = await handler(cid);
        UI.preselect(null);
        UI.cmdbar(-1);
        refresh(cid);
        if (r === 'endcity') end = true;
        if (r === 'quit') { if (typeof CityView !== 'undefined') CityView.on = false; return 'quit'; }
        if (st.cities[cid].clan !== st.playerClan) end = true;
      }
      UI.cityPane(st, null);
    }
    st.cursorCity = null;
    if (typeof CityView !== 'undefined') CityView.hide();     /* 다음 달까지 지도를 보인다 — 들어가 있던 것은 기억한다 */
    return null;
  }

  async function cmdRest(cid) {
    const c = st.cities[cid];
    c.gens.forEach(n => { st.gens[n].acted = true; });
    c.loyal = clamp(c.loyal + 1, 0, 100);
    UI.msg(`${UI.yl(cname(cid))}은 이번 달을 조용히 보냈습니다`);
    await sleep(260);
  }

  const sleep = ms => new Promise(r => setTimeout(r, ms));

  /* 무장이 이번 달 일을 했다 — 어디서 했는지도 적는다(성 안 그림의 그 건물 이름패에 얼굴이 붙는다, js/cityview.js) */
  function did(n, where) { const g = st.gens[n]; if (!g) return; g.acted = true; g.did = where || null; }

  /* 명령 장면(js/council.js)의 사람들 — 윗사람: 군주가 이 도시에 있으면 군주, 아니면 태수.
   *  책사: 윗사람을 뺀 이 도시 무장 가운데 지력이 가장 높은 사람 */
  function leadOf(cid, fallback) {
    const c = st.cities[cid], r = player().ruler;
    return c.gens.includes(r) ? r : (c.governor || fallback);
  }
  function advisorOf(cid, lead) {
    const rest = st.cities[cid].gens.filter(n => n !== lead);
    return rest.length ? rest.slice().sort((a, b) => S(b)[1] - S(a)[1])[0] : null;
  }
  const council = (k, o) => (typeof Council !== 'undefined' ? Council[k](o) : null);

  /* 행동할 무장 고르기 */
  async function chooseActor(cid, prompt, sortKey) {
    const c = st.cities[cid];
    let list = c.gens.filter(n => !st.gens[n].acted);
    if (!list.length) { await UI.anyKey(UI.rd('행동할 수 있는 무장이 없습니다')); return null; }
    if (sortKey !== undefined) list = list.slice().sort((a, b) => S(b)[sortKey] - S(a)[sortKey]);
    const rows = list.map(n => ({ name: n, loyal: st.gens[n].loyal, acted: false }));
    return await UI.pickGeneral(st, prompt, rows, { key: sortKey });
  }

  /* ── 1. 군사 ────────────────────────────────────────────────────── */
  async function cmdMilitary(cid) {
    const c = st.cities[cid];
    const i = await UI.menu([
      { label: '1 징병' }, { label: '2 훈련' }, { label: '3 출병' }, { label: '4 수송' },
    ], { title: '군사', x: 40, y: 60 });
    if (i === null) return;
    if (i === 0) {
      const max = Math.min(Math.floor(c.pop * 0.06) - 0, c.gold * 40, Math.max(0, 100000 - c.troops));
      if (max < 100) { await UI.anyKey(UI.rd('징병할 여력이 없습니다')); return; }
      const n = await UI.pickNum(`${cname(cid)} 징병 인원`, 100, Math.floor(max / 100) * 100, 1000, {
        unit: '명',
        hint: v => [neg('금', Math.ceil(v / 40)), neg('인구', v), neg('민충', Math.ceil(v / 2500)),
          left('금', c.gold - Math.ceil(v / 40)), dim('모이는 병사는 맡은 무장의 매력과 민충에 따라 70~125%')],
      });
      if (!n) return;
      const actor = await chooseActor(cid, '누가 징병하겠습니까?', 3);
      if (!actor) return;
      const eff = 0.7 + S(actor)[3] / 200 + c.loyal / 400;
      const got = Math.floor(n * clamp(eff, 0.5, 1.25));
      c.troops += got; c.pop -= n; c.gold -= Math.ceil(n / 40);
      c.loyal = clamp(c.loyal - Math.ceil(n / 2500), 0, 100);
      c.train = Math.floor(c.train * (c.troops - got) / Math.max(1, c.troops));
      did(actor, 'byeongyeong');
      await council('drill', { lead: leadOf(cid, actor), actor, kind: 'draft', n: got });
      UI.msg(`${UI.gr(actor)}가 병사 ${UI.yl(got)}명을 모았습니다`);
    } else if (i === 1) {
      const actor = await chooseActor(cid, '누가 훈련하겠습니까?', 4);
      if (!actor) return;
      const up = Math.floor(4 + S(actor)[4] / 9 + rr(0, 4));
      c.train = clamp(c.train + up, 0, 100);
      c.rice -= Math.floor(c.troops / 40);
      did(actor, 'byeongyeong');
      await council('drill', { lead: leadOf(cid, actor), actor, kind: 'train', train: c.train });
      UI.msg(`${UI.gr(actor)}가 병사를 훈련했습니다. 훈련도 ${UI.yl(c.train)}`);
    } else if (i === 2) {
      await doMarch(cid);
    } else {
      await doTransport(cid);
    }
  }

  async function doMarch(cid) {
    const c = st.cities[cid];
    /* 맞닿은 이민족 부락도 칠 수 있다 — 이미 우리에게 조공하는 부락은 빼고 */
    const tribes = typeof Tribes !== 'undefined' ? Tribes.nearOf(cid).filter(t => Tribes.init(st)[t].lord !== st.playerClan) : [];
    const targets = ADJ[cid].filter(t => st.cities[t].clan !== st.playerClan).concat(tribes);
    if (!targets.length) { await UI.anyKey(UI.rd('인접한 적 도시가 없습니다')); return; }
    const tgt = await UI.pickCity(st, '어느 도시를 공격합니까?', id => targets.includes(id), targets[0]);
    if (!tgt) return;
    const isT = tribes.includes(tgt), foe = isT ? st.tribes[tgt] : st.cities[tgt];
    const dcl = isT ? -1 : st.cities[tgt].clan;
    if (dcl >= 0 && player().allies[dcl]) {
      if (!await UI.confirm(UI.rd(`${st.clans[dcl].ruler}와는 동맹 중입니다. 파기하겠습니까?`))) return;
      delete player().allies[dcl]; delete st.clans[dcl].allies[st.playerClan];
      st.clans[dcl].relation[st.playerClan] = 0;
    }
    const avail = c.gens.filter(n => !st.gens[n].acted);
    const rows = avail.map(n => ({ name: n, loyal: st.gens[n].loyal }));
    const chosen = await UI.pickGeneral(st, `출진할 무장을 고르시오 (최대 5)`, rows, { multi: true, max: 5 });
    if (!chosen || !chosen.length) return;
    const units = chosen.slice(0, 5);
    const maxT = Math.min(c.troops - 500, units.length * 30000);
    if (maxT < units.length * 500) { await UI.anyKey(UI.rd('병사가 부족합니다')); return; }
    const n = await UI.pickNum('출진 병력', units.length * 500, maxT, Math.min(maxT, units.length * 8000), {
      unit: '명',
      hint: v => [`${units.length}부대 · 부대당 <b>${n0(Math.floor(v / units.length))}</b>명`,
        `성에 남는 병사 <b>${n0(c.troops - v)}</b>`,
        `상대 ${cname(tgt)} 병사 <b>${n0(foe.troops)}</b>`],
    });
    if (!n) return;
    /* 가져갈 군량 — 병사 25명이 하루 1석. 떨어지면 그 자리에서 무너진다(js/battle.js) */
    const perDay = Math.ceil(n / 25), riceMax = Math.min(c.rice, perDay * 20);   // 싸움은 길어야 스무 날
    if (riceMax < perDay * 5) { await UI.anyKey(UI.rd(`군량이 부족합니다 — 닷새치(${n0(perDay * 5)}석)는 있어야 합니다`)); return; }
    const rice = await UI.pickNum('가져갈 군량', perDay * 5, riceMax, Math.min(riceMax, perDay * 15), {
      unit: '석',
      hint: v => [`<b>${Math.floor(v / perDay)}</b>일 버틴다 · 하루 ${n0(perDay)}석`,
        `성에 남는 군량 <b>${n0(c.rice - v)}</b>`,
        isT ? `${cname(tgt)} 병사 ${n0(foe.troops)} · 이기면 굴복해 철마다 조공을 바친다`
          : `${cname(tgt)}의 군량 <b>${n0(st.cities[tgt].rice)}</b> · 병사 ${n0(st.cities[tgt].troops)}`],
    });
    if (!rice) return;

    {                                   // 전략 회의 — 출진 전에 무대에서
      const lead = leadOf(cid, units[0]);
      await council('march', { lead, advisor: advisorOf(cid, lead), vanguard: units.find(u => u !== lead) || units[0],
        from: cname(cid), to: cname(tgt), mine: n, foe: foe.troops, foeGen: isT ? null : st.cities[tgt].governor, tribe: isT,
        ac: st.playerClan, dc: dcl, toId: tgt, fromId: cid });
    }
    st.marchArrow = [cid, tgt];
    Render.now();
    await UI.anyKey(`${UI.yl(cname(cid))} 군이 ${UI.yl(cname(tgt))}로 진군합니다`);
    st.marchArrow = null;

    const per = Math.floor(n / units.length);
    const atkUnits = units.map((nm, k) => ({
      name: nm, troops: per, weapon: pickWeapon(c, k), train: c.train,
      bonus: st.gens[nm].bonus || null,
    }));
    units.forEach(nm => { did(nm, 'seongmun'); });
    c.troops -= n; c.rice -= rice;
    if (isT) await tribeWar(cid, tgt, atkUnits, rice);
    else await resolveWar(st.playerClan, cid, tgt, atkUnits, 'A', rice);
  }

  /* ── 이민족 부락과의 싸움 (js/tribes.js) ──────────────────────────────
   *  부락을 친다 — 이기면 굴복해 조공을 바치고, 군은 성으로 돌아온다(부락을 차지하지는 않는다) */
  async function tribeWar(fromCity, tid, atkUnits, atkRice) {
    const tb = st.tribes[tid], d = placeOf(tid), f = st.cities[fromCity];
    const res = await Battle.run(st, {
      atkClan: st.playerClan, defClan: -1, defSide: Tribes.side(tid), fromCity, toCity: tid,
      atkUnits, defUnits: Tribes.units(tid, tb.troops), atkRice, defRice: null, defGov: null, playerSide: 'A',
    });
    const back = res.survivors.A.reduce((s, u) => s + u.troops, 0);
    const left = res.survivors.D.reduce((s, u) => s + u.troops, 0);
    if (f.clan === st.playerClan) { f.troops += back; if (res.riceA) f.rice += res.riceA; }
    /* 부락은 포로를 두지 않는다 — 사로잡힌 장수는 몸값을 치르고 돌아온다 */
    res.captured.forEach(nm => { if (st.gens[nm] && st.gens[nm].clan === st.playerClan) { moveGen(nm, f.clan === st.playerClan ? fromCity : clanCities(st.playerClan)[0]); st.gens[nm].loyal = clamp(st.gens[nm].loyal - 5, 0, 100); } });
    const spared = spare(res.dead.A, st.playerClan);
    res.dead.A.forEach(nm => killGen(nm));
    const lines = [];
    if (res.winner === 'A') {
      tb.troops = Math.max(1500, left + Math.round((tb.troops - left) * .25));     // 흩어졌던 무리가 일부 돌아온다
      Tribes.submit(st, tid, st.playerClan);
      const t = Tribes.tribute(tb);
      lines.push(`${UI.yl(d.name)}이 무릎을 꿇었습니다! 이제부터 ${UI.gr(player().ruler + ' 군')}에 철마다 조공을 바칩니다`);
      lines.push(`한 철에 금 ${UI.gr('+' + t.gold)} · 군량 ${UI.gr('+' + t.rice)}석 (3 · 6 · 9 · 12월, 맞닿은 고을로)`);
    } else {
      tb.troops = Math.max(1500, left);
      tb.cd = Math.min(tb.cd || 0, 2);                                                // 성이 나서 곧 노략질하러 온다
      lines.push(`${UI.rd(d.name + ' 정벌 실패')}. 군은 물러났습니다`);
    }
    if (res.dead.A.length) lines.push(`${UI.rd(res.dead.A.join('  '))} 가 전사했습니다`);
    if (spared.length) lines.push(`${UI.gr(spared.join('  '))} 는 죽은 줄 알았으나 살아 돌아왔습니다`);
    if (res.captured.length) lines.push(`사로잡혔던 ${UI.gr(res.captured.join('  '))} 는 몸값을 치르고 돌아왔습니다`);
    await UI.report(lines);
    if (st.cities[fromCity]) assignOfficers(fromCity);
    checkClanDeath();
    const succ = checkRulers();
    if (succ.length) await UI.report(succ);
    refresh(st.cursorCity);
    return res;
  }

  /* 부락이 우리 고을을 노략질하러 온다 — 막아 내면 부락이 크게 줄고, 지면 금 · 군량 · 백성을 빼앗긴다(성은 그대로) */
  async function tribeRaid(tid, cid) {
    const tb = st.tribes[tid], d = placeOf(tid), c = st.cities[cid];
    const send = Math.round(tb.troops * (0.55 + Math.random() * 0.2));
    tb.troops -= send;
    st.marchArrow = [tid, cid]; st.cursorCity = cid;
    UI.cityPane(st, cid); Render.now();
    await UI.anyKey(`${UI.rd(d.name + ' 무리')}가 ${UI.yl(Tribes.eul(cname(cid)))} 노략질하러 옵니다! (${n0(send)}명)`);
    st.marchArrow = null; UI.cityPane(st, null);
    const dgens = c.gens.slice(0, 5);
    const defUnits = dgens.length
      ? dgens.map((nm, k) => ({ name: nm, troops: Math.max(300, Math.floor(c.troops / dgens.length)), weapon: pickWeapon(c, k), train: c.train, bonus: st.gens[nm].bonus || null }))
      : [{ name: null, troops: Math.max(200, c.troops), weapon: '보병', train: c.train, faceless: true }];
    const res = await Battle.run(st, {
      atkClan: -1, atkSide: Tribes.side(tid), defClan: c.clan, fromCity: tid, toCity: cid, raid: true,
      atkUnits: Tribes.units(tid, send), defUnits, atkRice: Math.ceil(send / 25) * 12, defRice: c.rice, defGov: c.governor, playerSide: 'D',
    });
    if (res.riceD != null) c.rice = res.riceD;
    c.troops = res.survivors.D.reduce((s, u) => s + u.troops, 0);
    tb.troops += res.survivors.A.reduce((s, u) => s + u.troops, 0);
    res.captured.forEach(nm => { if (st.gens[nm] && st.gens[nm].clan === c.clan) st.gens[nm].loyal = clamp(st.gens[nm].loyal - 5, 0, 100); });  // 끌려갔다 풀려난다
    const spared = spare(res.dead.D, c.clan);
    res.dead.D.forEach(nm => killGen(nm));
    const lines = [];
    if (res.winner === 'A') {
      const g = Math.floor(c.gold * .25), r = Math.floor(c.rice * .25), pp = Math.floor(c.pop * .04);
      c.gold -= g; c.rice -= r; c.pop -= pp; c.loyal = clamp(c.loyal - 8, 0, 100);
      st.hist.push([st.year, st.month, `${d.name}이 ${Tribes.eul(cname(cid))} 노략질`]);
      lines.push(`${UI.rd(d.name)}이 ${UI.yl(Tribes.eul(cname(cid)))} 휩쓸고 돌아갔습니다`);
      lines.push(`금 ${UI.rd('−' + n0(g))} · 군량 ${UI.rd('−' + n0(r))}석 · 백성 ${UI.rd('−' + n0(pp))} · 민충 ${UI.rd('−8')}`);
      lines.push(UI.cy(`${d.name}의 부락을 쳐서 이기면 굴복시켜 조공을 받을 수 있습니다`));
    } else {
      st.hist.push([st.year, st.month, `${Tribes.ga(cname(cid))} ${d.name}의 노략질을 물리침`]);
      lines.push(`${UI.yl(Tribes.ga(cname(cid)))} ${UI.gr(d.name)}의 노략질을 물리쳤습니다`);
    }
    if (res.dead.D.length) lines.push(`${UI.rd(res.dead.D.join('  '))} 가 전사했습니다`);
    if (spared.length) lines.push(`${UI.gr(spared.join('  '))} 는 죽은 줄 알았으나 살아 돌아왔습니다`);
    tb.troops = Math.max(1000, tb.troops);
    await UI.report(lines);
    assignOfficers(cid);
    checkClanDeath();
    const succ = checkRulers();
    if (succ.length) await UI.report(succ);
    refresh(st.cursorCity);
  }

  function pickWeapon(c, k) {
    const pool = [];
    if (c.horses > 1500) pool.push('기마');
    if (c.cbows > 1500) pool.push('강노');
    if (c.bows > 1500) pool.push('노궁');
    pool.push('보병', '보병');
    return pool[k % pool.length];
  }

  /* 전투 실행 + 결과 반영 */
  async function resolveWar(atkClan, fromCity, toCity, atkUnits, playerSide, atkRice) {
    const d = st.cities[toCity];
    const defClan = d.clan;
    const dgens = d.gens.slice(0, 5);
    const defUnits = dgens.length
      ? dgens.map((nm, k) => ({
          name: nm, troops: Math.max(300, Math.floor(d.troops / dgens.length)),
          weapon: pickWeapon(d, k), train: d.train, bonus: st.gens[nm].bonus || null,
        }))
      : [];

    if (!defUnits.length && d.troops < 1500) {     // 무혈입성
      await UI.anyKey(`${UI.yl(cname(toCity))}은 비어 있었습니다. 무혈입성!`);
      captureCity(atkClan, toCity, atkUnits.reduce((s, u) => s + u.troops, 0), atkUnits.map(u => u.name), []);
      if (atkRice) d.rice += atkRice;
      return { winner: 'A' };
    }
    if (!defUnits.length) {
      defUnits.push({ name: null, troops: d.troops, weapon: '보병', train: d.train, faceless: true });
    }

    const res = await Battle.run(st, {
      atkClan, defClan, fromCity, toCity, atkUnits, defUnits,
      atkRice: atkRice != null ? atkRice : null, defRice: d.rice, defGov: d.governor,
      playerSide: playerSide || (defClan === st.playerClan ? 'D' : null),
    });
    if (res.riceD != null) d.rice = res.riceD;           // 성 안에서 먹은 군량
    /* 이 판의 싸움 기록 — 다음 출진의 한마디(설욕 · 연승)가 여기서 나온다 (js/rivals.js) */
    if (defClan >= 0 && st.clans[defClan] && typeof Events !== 'undefined' && Events.warLog)
      Events.warLog(st, st.clans[atkClan].ruler, st.clans[defClan].ruler, res.winner === 'A', toCity);

    /* 사상자 반영 */
    const survA = res.survivors.A, survD = res.survivors.D;
    d.troops = survD.reduce((s, u) => s + u.troops, 0);
    d.train = clamp(d.train - 6, 0, 100);
    const backTroops = survA.reduce((s, u) => s + u.troops, 0);

    if (res.winner === 'A') {
      const dead = res.dead.D, cap = res.captured;
      res.dead.A.forEach(nm => killGen(nm));
      captureCity(atkClan, toCity, backTroops, survA.map(u => u.name), cap, dead);
      if (res.riceA) d.rice += res.riceA;                  // 남은 군량은 새 성의 곳간으로
      st.hist.push([st.year, st.month, `${st.clans[atkClan].ruler} 군이 ${cname(toCity)}를 함락`]);
      const lines = [`${UI.yl(cname(toCity))} 함락! ${UI.gr(st.clans[atkClan].ruler)} 군이 성을 차지했습니다`];
      if (cap.length) lines.push(`${UI.og(cap.join('  '))} 를 포로로 잡았습니다`);
      if (dead.length) lines.push(`${UI.rd(dead.join('  '))} 가 전사했습니다`);
      await UI.report(lines);
      if (atkClan === st.playerClan && cap.length) await disposePrisoners(cap, defClan, toCity);
    } else {
      // 공격 실패 → 생존군 귀환
      const f = st.cities[fromCity];
      if (f.clan === atkClan) { f.troops += backTroops; if (res.riceA) f.rice += res.riceA; }
      const sparedA = spare(res.dead.A, atkClan), sparedD = spare(res.dead.D, d.clan);
      res.dead.A.forEach(nm => killGen(nm));
      res.dead.D.forEach(nm => killGen(nm));
      /* 사로잡힌 공격 장수는 떠나온 성의 명단에서 빼고 옥에 넣는다(예전엔 그 성 명단에도 남아 두 곳에 있었다) */
      res.captured.forEach(nm => { if (st.gens[nm]) { removeFromCity(nm); st.gens[nm].clan = -3; st.gens[nm].city = toCity; d.prisoners.push(nm); } });
      const lines = [`${UI.rd(cname(toCity) + ' 공략 실패')}. 군은 물러났습니다`];
      if (res.dead.A.length) lines.push(`${UI.rd(res.dead.A.join('  '))} 가 전사했습니다`);
      const back = sparedA.concat(sparedD);
      if (back.length) lines.push(`${UI.gr(back.join('  '))} 는 죽은 줄 알았으나 살아 돌아왔습니다`);
      if (res.captured.length && d.clan === st.playerClan) lines.push(`${UI.og(res.captured.join('  '))} 를 포로로 잡았습니다`);
      await UI.report(lines);
      if (d.clan === st.playerClan && res.captured.length) await disposePrisoners(res.captured, atkClan, toCity);
    }
    st.cities[fromCity] && assignOfficers(fromCity);
    assignOfficers(toCity);
    checkClanDeath();
    const succ = checkRulers();
    if (succ.length) await UI.report(succ);
    refresh(st.cursorCity);
    return res;
  }

  /* 사로잡은 장수의 처분 — 2027-01-01 사용자 «상대 군주의 처분에서 사형이 될지 투옥될지 풀어줄지 정할 수 있게».
   *  플레이어가 이긴 싸움에서 잡은 사람을 군주부터 하나씩 정한다:
   *   옥에 가둔다(지금까지처럼 — 나중에 «등용»으로 권할 수 있다) · 풀어 보낸다(제 세력의 성으로, 세력의 땅이 없으면 재야로) · 벤다.
   *  둘 이상 남았으면 «나머지는 모두 옥에»로 건너뛴다. 후계는 이 처분 뒤에 정하므로(checkRulers),
   *  풀어 보낸 군주는 그대로 군주로 돌아가고, 가두거나 벤 군주의 세력은 뒤를 세운다. */
  async function disposePrisoners(names, clanIdx, cid) {
    const c = st.cities[cid];
    if (!c || c.clan !== st.playerClan) return;
    const cl = clanIdx >= 0 ? st.clans[clanIdx] : null, lordName = cl ? cl.ruler : null;
    const list = names.filter(n => st.gens[n] && c.prisoners.includes(n))
      .sort((a, b) => (b === lordName) - (a === lordName));
    const lines = [];
    /* 받침에 맞춘 조사 — «원소를» · «안량을» · «평원으로» · «업으로» */
    const jong = w => { const c = String(w).charCodeAt(String(w).length - 1) - 0xAC00; return c >= 0 && c < 11172 && c % 28 !== 0 ? c % 28 : 0; };
    const eul = w => w + (jong(w) ? '을' : '를'), ga = w => w + (jong(w) ? '이' : '가');
    const ro = w => w + (jong(w) && jong(w) !== 8 ? '으로' : '로');
    for (let k = 0; k < list.length; k++) {
      const nm = list[k], lord = nm === lordName;
      const home = cl && cl.alive ? clanCities(clanIdx).filter(x => x !== cid) : [];
      const items = [
        { label: '1 옥에 가둔다', meta: '뒤에 등용을 권할 수 있다' },
        { label: '2 풀어 보낸다', meta: home.length ? ro(cname(home[0])) : '돌아갈 곳이 없어 재야로' },
        { label: '3 벤다', meta: lord ? (home.length ? '그 세력은 뒤를 세운다' : '남은 땅이 없어 세력이 끝난다') : '' },
      ];
      if (list.length - k > 1) items.push({ label: '4 나머지는 모두 옥에' });
      const i = await UI.menu(items, { title: `${lord ? '적 군주 ' : ''}${nm}의 처분`, center: true, noCancel: true });
      if (i === 3) break;
      if (i === 1) {
        c.prisoners.splice(c.prisoners.indexOf(nm), 1);
        const g = st.gens[nm];
        if (home.length) moveGen(nm, home[0], clanIdx);
        else { g.clan = -1; g.city = cid; g.loyal = 0; g.found = false; }
        st.hist.push([st.year, st.month, `${ga(player().ruler)} 사로잡은 ${eul(nm)} 풀어 보냄`]);
        lines.push(`${UI.gr(eul(nm))} 풀어 보냈습니다`);
      } else if (i === 2) {
        killGen(nm);
        st.hist.push([st.year, st.month, `${ga(player().ruler)} 사로잡은 ${eul(nm)} 벰`]);
        lines.push(`${UI.rd(eul(nm))} 베었습니다`);
      }
    }
    if (lines.length) await UI.report(lines);
  }

  function killGen(nm) {
    const g = st.gens[nm]; if (!g) return;
    CITIES.forEach(d => {
      const arr = st.cities[d.id].prisoners, i = arr.indexOf(nm);
      if (i >= 0) arr.splice(i, 1);
    });
    removeFromCity(nm);
    delete st.gens[nm];
  }

  function captureCity(newClan, cid, troops, atkGenNames, captured, dead) {
    const c = st.cities[cid];
    const oldClan = c.clan;
    (dead || []).forEach(nm => killGen(nm));
    /* 남은 수비 무장 처리 : 포로 or 도주 */
    c.gens.slice().forEach(nm => {
      if (!st.gens[nm]) return;
      if ((captured || []).includes(nm)) {
        removeFromCity(nm);
        st.gens[nm].clan = -3; st.gens[nm].city = cid;
        c.prisoners.push(nm);
      } else {
        const refuge = clanCities(oldClan).filter(x => x !== cid);
        if (refuge.length) { moveGen(nm, refuge[0]); }
        else { removeFromCity(nm); st.gens[nm].clan = -1; st.gens[nm].loyal = 0; }   // 세력 멸망 → 재야
      }
    });
    c.clan = newClan;
    c.gens = [];
    c.troops = Math.floor(troops * 0.9);
    c.loyal = clamp(c.loyal - 18, 0, 100);
    c.gold = Math.floor(c.gold * 0.5);
    c.rice = Math.floor(c.rice * 0.6);
    c.train = 45;
    (atkGenNames || []).forEach(nm => { if (st.gens[nm] && nm) moveGen(nm, cid, newClan); });
    c.governor = null; assignOfficers(cid);
  }

  /* 군주가 죽거나 사로잡히면 후계자를 세운다 */
  /* 무장이 다 죽어 대가 끊길 판일 때, 그 세력의 고을에서 사람을 찾아 세운다.
     땅을 가진 세력이 사람 하나 없다고 하룻밤에 흩어지는 것은 사서에도 없는 일이고,
     플레이어가 스무 성을 가진 채 타이틀로 쫓겨나는 원인이었다.
     ① 자기 고을에 숨어 사는 재야  ② 자기 고을에 갇힌 포로  순으로 찾는다. */
  function raiseSuccessor(clanIdx) {
    const cs = clanCities(clanIdx);
    if (!cs.length) return null;
    const score = n => S(n)[2] + S(n)[3] + S(n)[1] / 2;
    /* 천거 사연(js/talent.js)이 기다리는 사람 — 주유 · 제갈량 같은 이가 남의 세력의 대를 이어 군주가 되면 그 사연이 사라진다 */
    const story = n => typeof TALENT !== 'undefined' && TALENT.some(t => t.who === n || (t.also || []).includes(n)) ? 1 : 0;
    /* 남의 집 후계(HEIRS) — 조비 · 손권 같은 이가 아직 재야라고 남의 세력을 잇지 않게 */
    const kin = n => Object.entries(HEIRS).some(([r, h]) => h === n && st.gens[r] && st.gens[r].clan >= 0 && st.gens[r].clan !== clanIdx) ? 1 : 0;
    /* 컴퓨터 세력은 이름난 사람을 뒤로 — 변방 소세력의 대를 관우 · 방통 · 순욱 같은 이가 잇지 않게
       (정사에서 그런 자리는 그 고을 사람이나 아들이 이었다). 플레이어 세력은 지금처럼 고을 · 포로 · 이웃 · 먼 곳 순, 재주 순 */
    const ai = clanIdx !== st.playerClan;
    const fame = n => { const s = S(n); return ai && (s[0] >= 85 || s[1] >= 88 || s[4] >= 88) ? 1 : 0; };
    const near = new Set(cs.flatMap(id => [id, ...(ADJ[id] || [])]));
    const SRC = ai ? { own: 0, nb: 1, pris: 2, rest: 3 } : { own: 0, pris: 1, nb: 2, rest: 3 };
    const cand = [];
    Object.values(st.gens).forEach(g => {
      if (g.clan !== -1) return;
      cand.push({ n: g.name, src: cs.includes(g.city) ? 'own' : near.has(g.city) ? 'nb' : 'rest' });
    });
    cs.forEach(cid => st.cities[cid].prisoners.forEach(n => { if (st.gens[n]) cand.push({ n, src: 'pris', cid }); }));
    if (!cand.length) return null;
    cand.sort((x, y) => ai
      ? (story(x.n) + kin(x.n) - story(y.n) - kin(y.n)) || (fame(x.n) - fame(y.n)) || (SRC[x.src] - SRC[y.src]) || (score(y.n) - score(x.n))
      : (SRC[x.src] - SRC[y.src]) || (story(x.n) + kin(x.n) - story(y.n) - kin(y.n)) || (score(y.n) - score(x.n)));
    const c = cand[0], g = st.gens[c.n];
    if (c.src === 'own') {
      g.clan = clanIdx; g.loyal = 100; g.found = false; g.acted = true;
      if (!st.cities[g.city].gens.includes(g.name)) st.cities[g.city].gens.push(g.name);
      return { name: g.name, how: '재야' };
    }
    if (c.src === 'pris') {
      const arr = st.cities[c.cid].prisoners; arr.splice(arr.indexOf(c.n), 1);
      g.clan = clanIdx; g.city = c.cid; g.loyal = 70; g.acted = true;
      if (!st.cities[c.cid].gens.includes(c.n)) st.cities[c.cid].gens.push(c.n);
      return { name: c.n, how: '포로' };
    }
    /* 이웃 · 천하의 재야 — 후기 시나리오는 살아 있는 인물이 적어 내 고을에 아무도 없을 수 있다.
       땅을 가진 세력이 사람 하나 없어 하룻밤에 사라지는 것보다는 멀리서 불러오는 편이 낫다 */
    const seat = cs[0];
    removeFromCity(g.name);
    g.clan = clanIdx; g.city = seat; g.loyal = 100; g.found = false; g.acted = true;
    st.cities[seat].gens.push(g.name);
    return { name: g.name, how: '먼 고을' };
  }

  function checkRulers() {
    const lines = [];
    st.clans.forEach((cl, i) => {
      if (!cl.alive) return;
      const r = st.gens[cl.ruler];
      if (r && r.clan === i) return;
      let pool = clanGens(i);
      if (!pool.length) {
        /* 땅이 남아 있다면 그 땅의 사람을 세운다 */
        const up = raiseSuccessor(i);
        if (up) {
          lines.push(up.how === '포로'
            ? `${UI.rd(cl.ruler)}를 잃은 군은 옥에 있던 ${UI.yl(up.name)}을 풀어 세웠습니다`
            : up.how === '먼 고을'
              ? `${UI.rd(cl.ruler)}를 잃은 군은 멀리서 ${UI.yl(up.name)}을 불러 세웠습니다`
              : `${UI.rd(cl.ruler)}를 잃은 군은 ${UI.yl(up.name)}을 맞아들여 대를 이었습니다`);
          pool = clanGens(i);
        }
      }
      if (!pool.length) {                       // 땅도 사람도 없으면 그때는 흩어진다
        cl.alive = false;
        clanCities(i).forEach(cid => { st.cities[cid].clan = -1; st.cities[cid].governor = null; });
        lines.push(`${UI.rd(cl.ruler + ' 군')}은 뒤를 이을 사람이 없어 흩어졌습니다`);
        return;
      }
      let heir = HEIRS[cl.ruler];
      if (!heir || !st.gens[heir] || st.gens[heir].clan !== i) {
        heir = pool.slice().sort((a, b) =>
          (S(b.name)[3] + S(b.name)[2] + b.loyal) - (S(a.name)[3] + S(a.name)[2] + a.loyal))[0].name;
      }
      const fallen = cl.ruler;
      cl.ruler = heir;
      st.gens[heir].loyal = 100;
      pool.forEach(g => { if (g.name !== heir) g.loyal = clamp(g.loyal - rr(3, 12), 0, 100); });
      clanCities(i).forEach(cid => assignOfficers(cid));
      lines.push(`${UI.rd(fallen)}를 잃은 군은 ${UI.yl(heir)}(이)가 뒤를 이었습니다`);
    });
    return lines;
  }

  /* 항복 — 도시와 무장을 통째로 넘긴다 */
  function surrenderTo(fromClan, toClan) {
    clanCities(fromClan).forEach(id => { st.cities[id].clan = toClan; });
    clanGens(fromClan).slice().forEach(g => {
      if (Math.random() < 0.6) { g.clan = toClan; g.loyal = rr(40, 70); }   // 새 주인을 섬긴다
      else { removeFromCity(g.name); g.clan = -1; g.loyal = 0; }            // 은거한다
    });
    CITIES.forEach(d => { if (st.cities[d.id].clan === toClan) assignOfficers(d.id); });
    if (st.clans[fromClan]) st.clans[fromClan].alive = false;
  }

  function checkClanDeath() {
    st.clans.forEach((cl, i) => {
      if (!cl.alive) return;
      if (clanCities(i).length === 0) {
        cl.alive = false;
        clanGens(i).forEach(g => { removeFromCity(g.name); g.clan = -1; g.loyal = 0; });
      }
    });
  }

  async function doTransport(cid) {
    const c = st.cities[cid];
    const dst = ADJ[cid].filter(t => st.cities[t].clan === st.playerClan);
    if (!dst.length) { await UI.anyKey(UI.rd('인접한 자기 도시가 없습니다')); return; }
    const to = await UI.pickCity(st, '어디로 수송합니까?', id => dst.includes(id), dst[0]);
    if (to === null) return;
    const k = await UI.menu([{ label: '1 금' }, { label: '2 군량' }, { label: '3 병사' }], { title: '수송', x: 40, y: 60 });
    if (k === null) return;
    const key = ['gold', 'rice', 'troops'][k], nm = ['금', '군량', '병사'][k];
    const max = key === 'troops' ? c.troops - 500 : c[key];
    if (max <= 0) { await UI.anyKey(UI.rd('수송할 것이 없습니다')); return; }
    const n = await UI.pickNum(`${nm} 수송량`, 1, max, Math.floor(max / 2), {
      unit: { gold: '', rice: '석', troops: '명' }[key],
      hint: v => [`${cname(cid)} <b>${n0(c[key] - v)}</b>`, `→ ${cname(to)} <b>${n0(st.cities[to][key] + v)}</b>`],
    });
    if (!n) return;
    const actor = await chooseActor(cid, '누가 수송하겠습니까?', 4);
    if (!actor) return;
    c[key] -= n; st.cities[to][key] += n;
    did(actor, 'changgo');
    await UI.anyKey(`${UI.gr(actor)}가 ${nm} ${UI.yl(n)}을 ${UI.yl(cname(to))}로 옮겼습니다`);
  }

  /* ── 2. 인사 ────────────────────────────────────────────────────── */
  async function cmdPersonnel(cid) {
    const c = st.cities[cid];
    const i = await UI.menu([
      { label: '1 탐색', meta: '금 50' }, { label: '2 등용' }, { label: '3 이동' },
      { label: '4 태수임명' }, { label: '5 포상' }, { label: '6 추방' },
    ], { title: '인사', x: 40, y: 60 });
    if (i === null) return;

    if (i === 0) {                                       // 탐색
      const actor = await chooseActor(cid, '누가 인재를 찾겠습니까?', 3);
      if (!actor) return;
      did(actor, 'julu');
      c.gold -= 50;
      const pool = freeGensIn(cid).filter(g => !g.found);
      const chance = 0.28 + S(actor)[1] / 400 + S(actor)[3] / 400;
      if (pool.length && Math.random() < chance) {
        const f = pool[rnd(pool.length)];
        f.found = true;
        if (typeof Council !== 'undefined') await council('found', { lead: leadOf(cid, actor), actor, who: f.name, city: cname(cid) });
        else await UI.speech(f.name, `${UI.mg(f.name)}(이)라는 인물을 찾았습니다.\n등용해 보시겠습니까?`, `${actor} 보고`);
      } else {
        await UI.anyKey(`${UI.gr(actor)}는 아무도 찾지 못했습니다`);
      }
    } else if (i === 1) {                                 // 등용
      const cand = [
        ...freeGensIn(cid).filter(g => g.found).map(g => ({ name: g.name, tag: '재야' })),
        ...c.prisoners.filter(n => st.gens[n]).map(n => ({ name: n, tag: '포로' })),
      ];
      if (!cand.length) { await UI.anyKey(UI.rd('등용할 인물이 없습니다. 먼저 탐색하시오')); return; }
      const who = await UI.pickGeneral(st, '누구를 등용합니까?', cand);
      if (!who) return;
      const actor = await chooseActor(cid, '누가 설득하겠습니까?', 3);
      if (!actor) return;
      did(actor, 'gwanah');
      const tg = st.gens[who], isPri = tg.clan === -3;
      const p = player();
      let ch = 0.18 + S(actor)[3] / 300 + S(p.ruler)[3] / 260 + clanCities(st.playerClan).length / 90
        - S(who)[6] / 34 + (isPri ? 0.06 : 0);
      if (S(who)[0] > 90 || S(who)[1] > 90) ch -= 0.12;
      if (Math.random() < clamp(ch, 0.05, 0.9)) {
        if (isPri) { const i2 = c.prisoners.indexOf(who); if (i2 >= 0) c.prisoners.splice(i2, 1); }
        tg.clan = st.playerClan; tg.city = cid; tg.acted = true; tg.found = false;
        tg.loyal = clamp(55 + S(who)[6] * 2 + rr(0, 10), 40, 90);
        c.gens.push(who); assignOfficers(cid);
        if (typeof Council !== 'undefined') await council('recruit', { actor, who, ruler: p.ruler, prisoner: isPri, ok: true });
        else await UI.speech(who, `이 한 몸 ${UI.gr(p.ruler)}님께 바치겠습니다`, `${who} 등용`);
      } else {
        if (typeof Council !== 'undefined') await council('recruit', { actor, who, ruler: p.ruler, prisoner: isPri, ok: false });
        else await UI.speech(who, isPri ? '차라리 죽여 주시오' : '아직 때가 아닌 것 같습니다', `${who} 말하길`);
      }
    } else if (i === 2) {                                 // 이동
      const actor = await chooseActor(cid, '누가 이동합니까?');
      if (!actor) return;
      const dst = ADJ[cid].filter(t => st.cities[t].clan === st.playerClan);
      if (!dst.length) { await UI.anyKey(UI.rd('이동할 도시가 없습니다')); return; }
      const to = await UI.pickCity(st, '어디로 이동합니까?', id => dst.includes(id), dst[0]);
      if (to === null) return;
      if (c.gens.length <= 1) { await UI.anyKey(UI.rd('도시를 비울 수는 없습니다')); return; }
      st.gens[actor].acted = true;
      moveGen(actor, to);
      await UI.anyKey(`${UI.gr(actor)}가 ${UI.yl(cname(to))}로 떠났습니다`);
    } else if (i === 3) {                                 // 태수임명
      if (c.gens.length < 2) { await UI.anyKey(UI.rd('무장이 부족합니다')); return; }
      const who = await UI.pickGeneral(st, '누구를 태수로 삼습니까?',
        c.gens.map(n => ({ name: n, loyal: st.gens[n].loyal, tag: n === c.governor ? '현 태수' : '' })));
      if (!who) return;
      c.governor = who; assignOfficers(cid);
      await UI.anyKey(`${UI.gr(who)}를 ${UI.yl(cname(cid))} 태수로 임명했습니다`);
    } else if (i === 4) {                                 // 포상
      const who = await UI.pickGeneral(st, '누구에게 포상합니까?',
        c.gens.map(n => ({ name: n, loyal: st.gens[n].loyal })));
      if (!who) return;
      const max = Math.min(c.gold, 2000);
      if (max < 50) { await UI.anyKey(UI.rd('금이 부족합니다')); return; }
      const lo = st.gens[who].loyal;
      const n = await UI.pickNum('하사할 금', 50, max, Math.min(300, max), {
        unit: '',
        hint: v => [`${who}의 충성 <b>${lo}</b> → <span class="pos">${Math.min(100, lo + Math.floor(v / 60))}~${Math.min(100, lo + Math.floor(v / 60) + 3)}</span>`,
          left('금', c.gold - v)],
      });
      if (!n) return;
      c.gold -= n;
      const up = Math.floor(n / 60) + rr(0, 3);
      st.gens[who].loyal = clamp(st.gens[who].loyal + up, 0, 100);
      await UI.anyKey(`${UI.gr(who)}의 충성이 ${UI.yl(st.gens[who].loyal)}이 되었습니다`);
    } else {                                              // 추방
      const who = await UI.pickGeneral(st, '누구를 추방합니까?',
        c.gens.filter(n => n !== player().ruler).map(n => ({ name: n, loyal: st.gens[n].loyal })));
      if (!who) return;
      if (!await UI.confirm(`${who}를 정말 추방합니까?`)) return;
      const g = st.gens[who];
      removeFromCity(who);
      g.clan = -1; g.loyal = 0; g.found = false;
      await UI.anyKey(`${UI.gr(who)}는 어디론가 사라졌습니다`);
    }
  }

  /* ── 3. 외교 ────────────────────────────────────────────────────── */
  async function cmdDiplomacy(cid) {
    const p = player();
    const others = st.clans.filter(cl => cl.alive && cl.id !== st.playerClan);
    if (!others.length) { await UI.anyKey(UI.rd('상대할 세력이 없습니다')); return; }
    const i = await UI.menu([{ label: '1 동맹' }, { label: '2 정전' }, { label: '3 동맹파기' }],
      { title: '외교', x: 40, y: 60 });
    if (i === null) return;
    if (i === 2) {
      const tgt = await UI.pickGeneral(st, '어느 세력과 파기합니까?',
        Object.keys(p.allies).map(k => ({ name: st.clans[k].ruler, tag: '동맹' })));
      if (!tgt) return;
      const cl = st.clans.find(c => c.ruler === tgt);
      delete p.allies[cl.id]; delete cl.allies[st.playerClan];
      cl.relation[st.playerClan] = 0;
      await UI.anyKey(`${UI.gr(cl.ruler)}와의 동맹을 파기했습니다`);
      return;
    }
    const rows = others.map(cl => ({
      name: cl.ruler,
      tag: `${clanCities(cl.id).length}성 ${p.allies[cl.id] ? '동맹' : (p.truce[cl.id] ? '정전' : '')}`,
    }));
    const tgt = await UI.pickGeneral(st, i === 0 ? '어느 세력에 동맹을 청합니까?' : '어느 세력에 정전을 청합니까?', rows);
    if (!tgt) return;
    const cl = st.clans.find(c => c.ruler === tgt);
    const actor = await chooseActor(cid, '누구를 사자로 보냅니까?', 3);
    if (!actor) return;
    did(actor, 'yeokcham');
    const gift = await UI.pickNum('보낼 예물(금)', 0, st.cities[cid].gold, 300, {
      unit: '',
      hint: v => [left('금', st.cities[cid].gold - v), `${cl.ruler}의 우리에 대한 감정 <b>${cl.relation[st.playerClan] || 30}</b>`,
        dim('예물이 클수록, 사자의 매력이 높을수록 받아들이기 쉽다')],
    });
    if (gift === null) return;
    st.cities[cid].gold -= gift;
    const rel = cl.relation[st.playerClan] || 30;
    let ch = rel / 160 + S(actor)[3] / 260 + gift / 4000 + (i === 1 ? 0.2 : 0);
    ch -= clanCities(st.playerClan).length / 120;
    cl.relation[st.playerClan] = clamp(rel + Math.floor(gift / 100) + 4, 0, 100);
    const ok = Math.random() < clamp(ch, 0.05, 0.92);
    /* 무대 — 내 조정에서 사자가 명을 받고, 상대의 옥좌 앞에서 청한다(js/council.js embassy) */
    const lead = leadOf(cid, actor), foeCap = clanCities(cl.id).find(x => st.cities[x].gens.includes(cl.ruler));
    const foeAdvisor = foeCap !== undefined ? advisorOf(foeCap, cl.ruler) : null;
    const staged = council('embassy', { lead, actor, advisor: advisorOf(cid, lead), kind: i === 0 ? 'ally' : 'truce',
      foe: cl.ruler, foeAdvisor, gift, ok, ruler: p.ruler });
    if (ok) {
      if (i === 0) { p.allies[cl.id] = 1; cl.allies[st.playerClan] = 1; }
      p.truce[cl.id] = 12; cl.truce[st.playerClan] = 12;
      if (staged) await staged;
      else await UI.speech(cl.ruler, i === 0 ? '좋소. 함께 천하를 도모합시다' : '알겠소. 잠시 창을 거두지요', `${cl.ruler} 답하길`);
      await UI.anyKey(`${UI.gr(cl.ruler)}와 ${i === 0 ? '동맹을 맺었습니다' : '정전했습니다'}`);
    } else {
      if (staged) await staged;
      else await UI.speech(cl.ruler, '그 청은 받아들일 수 없소', `${cl.ruler} 답하길`);
      await UI.anyKey(UI.rd(`${cl.ruler}가 청을 물리쳤습니다`));
    }
  }

  /* ── 4. 정보 ────────────────────────────────────────────────────── */
  /* 일람표의 군주 칸 — 지도 영토와 같은 세력색 인장을 이름 앞에 */
  const sealed = (cl, txt) => `<i class="csw" style="--c:${cl.color}"></i>${txt === undefined ? cl.ruler : txt}`;
  async function cmdInfo(cid) {
    const i = await UI.menu([
      { label: '1 도시일람' }, { label: '2 무장일람' }, { label: '3 세력일람' },
      { label: '4 개발상황' }, { label: '5 자기세력 무장' }, { label: '6 열전' },
      { label: '7 연표' }, { label: '8 이민족' },
    ], { title: '정보', x: 40, y: 60, width: 320 });
    if (i === null) return;
    if (i === 0) {
      const rows = CITIES.map(d => {
        const c = st.cities[d.id];
        const cl = c.clan >= 0 ? sealed(st.clans[c.clan]) : '－';
        return [cname(d.id), cl, c.pop, c.gold, c.rice, c.troops, c.gens.length, c.loyal];
      });
      await UI.table('도시 일람', [['도시', 'l'], ['군주', 'l'], ['인구'], ['금'], ['군량'], ['병사'], ['장수'], ['민충']], rows);
    } else if (i === 1) {
      const list = Object.values(st.gens).filter(g => g.clan >= 0)
        .sort((a, b) => (S(b.name)[0] + S(b.name)[4]) - (S(a.name)[0] + S(a.name)[4]));
      const rows = list.map(g => {
        const b = g.bonus || {};
        const f = (v, k) => b[k] ? `${v + b[k]}${UI.og('*')}` : v;
        const s = S(g.name);
        return [g.name, sealed(st.clans[g.clan]), cname(g.city),
          f(s[0], 'w'), f(s[1], 'i'), s[2], s[3], f(s[4], 'l'), f(s[5], 'n'), g.loyal];
      });
      while (true) {
        const k = await UI.table('무장 일람', [['무장', 'l'], ['소속', 'l'], ['도시', 'l'], ['무력'], ['지력'], ['정치'], ['매력'], ['육지'], ['수지'], ['충성']], rows, { pick: true });
        if (k === null || k === undefined || !list[k]) break;
        await UI.bio(list[k].name, `${st.clans[list[k].clan].ruler} 군 · ${cname(list[k].city)} · 충성 ${list[k].loyal}`, { items: itemsOf(list[k].name) });
      }
    } else if (i === 2) {
      const rows = st.clans.filter(c => c.alive).map(cl => {
        const cs = clanCities(cl.id);
        const g = clanGens(cl.id);
        return [sealed(cl, cl.ruler + (cl.emperor ? '(황제)' : '')), cs.length, g.length,
          cs.reduce((s, x) => s + st.cities[x].troops, 0),
          cs.reduce((s, x) => s + st.cities[x].gold, 0),
          cs.reduce((s, x) => s + st.cities[x].rice, 0),
          cl.id === st.playerClan ? '자기' : (player().allies[cl.id] ? '동맹' : (player().truce[cl.id] ? '정전' : ''))];
      }).sort((a, b) => b[1] - a[1]);
      await UI.table(`세력 일람<span class="tsub">난이도 ${diff().key}</span>`,
        [['군주', 'l'], ['도시'], ['장수'], ['병사'], ['금'], ['군량'], ['관계', 'l']], rows);
    } else if (i === 3) {
      const rows = clanCities(st.playerClan).map(id => {
        const c = st.cities[id];
        return [cname(id), c.agri, c.comm, c.tech, c.flood, c.wall, c.train, c.bows, c.cbows, c.horses];
      });
      await UI.table('개발 상황', [['도시', 'l'], ['농업'], ['상업'], ['기술'], ['치수'], ['성벽'], ['훈련'], ['노궁'], ['강노'], ['군마']], rows);
    } else if (i === 4) {
      const list = clanGens(st.playerClan);
      const rows = list.map(g => {
        const s = S(g.name);
        return [g.name, cname(g.city), s[0], s[1], s[2], s[3], s[4], s[5], g.loyal, g.acted ? '완료' : ''];
      });
      while (true) {
        const k = await UI.table(`${player().ruler} 군 무장`, [['무장', 'l'], ['도시', 'l'], ['무력'], ['지력'], ['정치'], ['매력'], ['육지'], ['수지'], ['충성'], ['상태', 'l']], rows, { pick: true });
        if (k === null || k === undefined || !list[k]) break;
        await UI.bio(list[k].name, `${cname(list[k].city)} · 충성 ${list[k].loyal}`, { items: itemsOf(list[k].name) });
      }
    } else if (i === 7) {
      /* 이민족 부락 (js/tribes.js) */
      const rows = TRIBES.map(d => {
        const { tb, lord, tribute } = Tribes.info(st, d.id);
        return [`${d.name} ${d.han}`, lord ? sealed(lord) : UI.rd('홀로 섬'), tb.troops,
          lord ? tribute.gold : '－', lord ? tribute.rice : '－', d.near.map(c => CITIES[c - 1].name).join(' · ')];
      });
      await UI.table('이민족<span class="tsub">쳐서 이기면 굴복해 철마다 조공 · 두면 이웃 고을을 노략질</span>',
        [['부락', 'l'], ['복속', 'l'], ['병사'], ['조공 금'], ['조공 군량'], ['맞닿은 고을', 'l']], rows);
    } else if (i === 6) {
      const rows = (st.hist || []).slice().reverse()
        .map(h => Array.isArray(h) ? [`${h[0]}년 ${h[1]}월`, h[2]] : ['', String(h)]);
      if (!rows.length) { await UI.anyKey('아직 기록된 사건이 없습니다'); return; }
      await UI.table('연표', [['연월', 'l'], ['사건', 'l']], rows, { w: 760, per: 14 });
    } else {
      /* 열전 — 이름으로 찾아보기 */
      const all = Object.keys(GENERALS).filter(n => st.gens[n]).sort((a, b) => S(b)[0] - S(a)[0]);
      const rows = all.map(n => {
        const s = S(n), g = st.gens[n];
        const owner = g.clan >= 0 ? st.clans[g.clan].ruler : (g.clan === -3 ? '포로' : '재야');
        const b = (typeof BIOS !== 'undefined' && BIOS[n]) || ['—'];
        return [n, b[0], owner, cname(g.city), s[0], s[1], s[2], s[3]];
      });
      while (true) {
        const k = await UI.table('열전 — 무장을 고르시오', [['무장', 'l'], ['자', 'l'], ['소속', 'l'], ['소재', 'l'], ['무력'], ['지력'], ['정치'], ['매력']], rows, { pick: true });
        if (k === null || k === undefined || !all[k]) break;
        const g = st.gens[all[k]];
        await UI.bio(all[k], g.clan >= 0 ? `${st.clans[g.clan].ruler} 군 · ${cname(g.city)}` : '재야', { items: itemsOf(all[k]) });
      }
    }
  }

  /* ── 5. 개발 ────────────────────────────────────────────────────── */
  async function cmdDevelop(cid) {
    const c = st.cities[cid];
    const opts = [
      ['개간', 'agri', 300], ['치수', 'flood', 300], ['상업', 'comm', 300],
      ['기술', 'tech', 400], ['축성', 'wall', 500], ['순찰', 'loyal', 150],
    ];
    const i = await UI.menu(opts.map((o, k) => ({
      label: `${k + 1} ${o[0]}`, meta: `<b>${c[o[1]]}</b> · 금 ${o[2]}`, dis: c[o[1]] >= 100 })),
      { title: '개발', x: 40, y: 60, width: 300 });
    if (i === null) return;
    const [nm, key, cost] = opts[i];
    if (c.gold < cost) { await UI.anyKey(UI.rd(`금이 부족합니다 (${cost} 필요)`)); return; }
    const actor = await chooseActor(cid, `누가 ${nm}합니까?`, key === 'loyal' ? 3 : 2);
    if (!actor) return;
    did(actor, { agri: 'deulyeok', flood: 'haeja', comm: 'sijang', tech: 'gongbang', wall: 'seongbyeok', loyal: 'minga' }[key]);
    c.gold -= cost;
    const stat = key === 'loyal' ? S(actor)[3] : (key === 'tech' ? S(actor)[1] : S(actor)[2]);
    const up = Math.max(1, Math.floor(stat / 14) + rr(-1, 3));
    const before = c[key];
    c[key] = clamp(c[key] + up, 0, 100);
    if (key === 'agri' || key === 'comm') c.pop += rr(200, 900);
    await council('develop', { lead: leadOf(cid, actor), actor, what: nm, label: nm === '순찰' ? '민충' : nm, before, after: c[key] });
    UI.msg(`${UI.gr(actor)}의 ${nm}으로 ${nm === '순찰' ? '민충' : nm}이 ${UI.yl(before)} → ${UI.yl(c[key])}`);
  }

  /* ── 6. 계략 ────────────────────────────────────────────────────── */
  async function cmdScheme(cid) {
    const c = st.cities[cid];
    const foes = ADJ[cid].filter(t => st.cities[t].clan >= 0 && st.cities[t].clan !== st.playerClan);
    if (!foes.length) { await UI.anyKey(UI.rd('인접한 적 도시가 없습니다')); return; }
    const COST = [300, 800, 500, 600];
    const i = await UI.menu(['유언비어', '매수', '화계', '선동'].map((nm, k) => ({
      label: `${k + 1} ${nm}`, meta: `금 ${COST[k]}`, dis: c.gold < COST[k] })), { title: '계략', x: 40, y: 60 });
    if (i === null) return;
    const tgt = await UI.pickCity(st, '어느 도시에 계략을 씁니까?', id => foes.includes(id), foes[0]);
    if (tgt === null) return;
    const t = st.cities[tgt];
    const cost = COST[i];
    if (c.gold < cost) { await UI.anyKey(UI.rd(`금이 부족합니다 (${cost} 필요)`)); return; }
    const actor = await chooseActor(cid, '누가 계략을 씁니까?', 1);
    if (!actor) return;
    did(actor, 'mangru');
    c.gold -= cost;
    const oppInt = t.advisorName ? S(t.advisorName)[1] : 50;
    const ch = clamp(0.2 + (S(actor)[1] - oppInt) / 130, 0.05, 0.9);
    if (Math.random() > ch) { await UI.anyKey(`계략이 간파되었습니다`); return; }
    if (i === 0) {
      const d = rr(8, 20); t.loyal = clamp(t.loyal - d, 0, 100);
      await UI.anyKey(`${UI.yl(cname(tgt))}에 유언비어가 퍼져 민충이 ${UI.rd('-' + d)} 되었습니다`);
    } else if (i === 1) {
      const cand = t.gens.filter(n => n !== st.clans[t.clan].ruler);
      if (!cand.length) { await UI.anyKey('매수할 무장이 없었습니다'); return; }
      const who = cand.sort((a, b) => st.gens[a].loyal - st.gens[b].loyal)[0];
      const d = rr(10, 25);
      st.gens[who].loyal = clamp(st.gens[who].loyal - d, 0, 100);
      await UI.anyKey(`${UI.gr(who)}의 충성이 흔들립니다 (${UI.rd(st.gens[who].loyal)})`);
    } else if (i === 2) {
      const d = Math.floor(t.rice * (0.1 + Math.random() * 0.25));
      t.rice -= d;
      await UI.anyKey(`${UI.yl(cname(tgt))}의 창고가 불타 군량 ${UI.rd(d)}을 잃었습니다`);
    } else {
      const d = Math.floor(t.troops * (0.05 + Math.random() * 0.12));
      t.troops -= d; t.train = clamp(t.train - 8, 0, 100);
      await UI.anyKey(`${UI.yl(cname(tgt))}의 병사 ${UI.rd(d)}명이 이탈했습니다`);
    }
  }

  /* ── 7. 상인 ────────────────────────────────────────────────────── */
  async function cmdMerchant(cid) {
    const c = st.cities[cid], m = st.market;
    const i = await UI.menu([
      { label: `1 쌀 구입   ${UI.cy(m.riceBuy)}금/100석` },
      { label: `2 쌀 매도   ${UI.cy(m.riceSell)}금/100석` },
      { label: `3 노궁 구입 ${UI.cy(m.bow)}금/100개` },
      { label: `4 강노 구입 ${UI.cy(m.cbow)}금/100개` },
      { label: `5 군마 구입 ${UI.cy(m.horse)}금/100필` },
    ], { title: '상인', x: 40, y: 60, width: 420 });
    if (i === null) return;
    const actor = await chooseActor(cid, '누가 거래합니까?', 2);
    if (!actor) return;
    const bonus = 1 - S(actor)[2] / 500;
    if (i === 0) {
      const max = Math.floor(c.gold / (m.riceBuy * bonus)) * 100;
      if (max < 100) { await UI.anyKey(UI.rd('금이 부족합니다')); return; }
      const n = await UI.pickNum('구입할 쌀(석)', 100, max, Math.min(max, 10000), {
        unit: '석',
        hint: v => [neg('금', Math.floor(v / 100 * m.riceBuy * bonus)), left('금', c.gold - Math.floor(v / 100 * m.riceBuy * bonus)),
          `군량 <b>${n0(c.rice + v)}</b>`],
      });
      if (!n) return;
      const cost = Math.floor(n / 100 * m.riceBuy * bonus);
      c.gold -= cost; c.rice += n; did(actor, 'sijang');
      await UI.anyKey(`쌀 ${UI.yl(n)}석을 금 ${UI.yl(cost)}에 사들였습니다`);
    } else if (i === 1) {
      if (c.rice < 100) { await UI.anyKey(UI.rd('군량이 부족합니다')); return; }
      const n = await UI.pickNum('매도할 쌀(석)', 100, Math.floor(c.rice / 100) * 100, Math.min(c.rice, 10000), {
        unit: '석',
        hint: v => [pos('금', Math.floor(v / 100 * m.riceSell * (2 - bonus))), left('군량', c.rice - v)],
      });
      if (!n) return;
      const gain = Math.floor(n / 100 * m.riceSell * (2 - bonus));
      c.rice -= n; c.gold += gain; did(actor, 'sijang');
      await UI.anyKey(`쌀 ${UI.yl(n)}석을 금 ${UI.yl(gain)}에 팔았습니다`);
    } else {
      const [key, nm, price] = [['bows', '노궁', m.bow], ['cbows', '강노', m.cbow], ['horses', '군마', m.horse]][i - 2];
      const unit = price / 100;
      const max = Math.floor(c.gold / unit);
      if (max < 10) { await UI.anyKey(UI.rd('금이 부족합니다')); return; }
      const n = await UI.pickNum(`구입할 ${nm}`, 10, max, Math.min(max, 2000), {
        hint: v => [neg('금', Math.floor(v * unit)), left('금', c.gold - Math.floor(v * unit)),
          `${nm} <b>${n0(c[key] + v)}</b>`],
      });
      if (!n) return;
      const cost = Math.floor(n * unit);
      c.gold -= cost; c[key] += n; did(actor, 'sijang');
      await UI.anyKey(`${nm} ${UI.yl(n)}을 금 ${UI.yl(cost)}에 사들였습니다`);
    }
  }

  /* ── 8. 특별 ────────────────────────────────────────────────────── */
  async function cmdSpecial(cid) {
    const p = player();
    const cities = clanCities(st.playerClan);
    const i = await UI.menu([
      { label: '1 논공행상', meta: `금 ${clanGens(st.playerClan).length * 100}` }, { label: '2 즉위', dis: cities.length < 20 || p.emperor },
      { label: '3 인재천거' }, { label: '4 항복' },
    ], { title: '특별', x: 40, y: 60 });
    if (i === null) return;
    if (i === 0) {
      const c = st.cities[cid];
      const cost = clanGens(st.playerClan).length * 100;
      if (c.gold < cost) { await UI.anyKey(UI.rd(`금이 부족합니다 (${cost} 필요)`)); return; }
      c.gold -= cost;
      clanGens(st.playerClan).forEach(g => { g.loyal = clamp(g.loyal + rr(3, 9), 0, 100); });
      await UI.anyKey(`논공행상을 베풀어 모든 무장의 충성이 올랐습니다`);
    } else if (i === 1) {
      if (!await UI.confirm(UI.yl('황제로 즉위하겠습니까?'))) return;
      p.emperor = true;
      st.clans.forEach(cl => { if (cl.id !== st.playerClan) cl.relation[st.playerClan] = clamp((cl.relation[st.playerClan] || 30) - 15, 0, 100); });
      await UI.anyKey(`${UI.gr(p.ruler)}는 황제를 칭하고 천하에 조서를 내렸습니다!`);
    } else if (i === 2) {
      const actor = await chooseActor(cid, '누가 인재를 천거합니까?', 3);
      if (!actor) return;
      did(actor, 'gwanah');
      const near = [cid, ...ADJ[cid]];
      const pool = Object.values(st.gens).filter(g => g.clan === -1 && near.includes(g.city));
      if (pool.length && Math.random() < 0.5 + S(actor)[3] / 400) {
        const f = pool[rnd(pool.length)]; f.found = true; f.city = cid;
        await UI.speech(f.name, `${UI.mg(f.name)}이(가) 인사드립니다`, `${actor}의 천거`);
      } else await UI.anyKey('마땅한 인재가 없었습니다');
    } else {
      const foes = st.clans.filter(c => c.alive && c.id !== st.playerClan);
      const tgt = await UI.pickGeneral(st, '누구에게 항복합니까?', foes.map(f => ({ name: f.ruler, tag: `${clanCities(f.id).length}성` })));
      if (!tgt) return;
      if (!await UI.confirm(UI.rd('정말로 항복하겠습니까? 게임이 끝납니다'), true)) return;
      if (!await UI.confirm(UI.rd('되돌릴 수 없습니다. 항복합니까?'), true)) return;
      const cl = st.clans.find(c => c.ruler === tgt);
      surrenderTo(st.playerClan, cl.id);
      st.gameOver = 'surrender';
      return 'endcity';
    }
  }

  /* ── 9. 기능 ────────────────────────────────────────────────────── */
  async function cmdSystem(cid) {
    const i = await UI.menu([
      { label: '1 저장' }, { label: '2 불러오기' }, { label: '3 이 도시 턴 종료' },
      { label: '4 타이틀로' }, { label: '5 화첩(畫帖)' },
    ], { title: '기능', x: 40, y: 60 });
    if (i === null) return;
    if (i === 4) { await UI.gallery(Stages.gallery()); return; }
    if (i === 0) {
      const slot = await UI.menu([{ label: '1 슬롯 1' }, { label: '2 슬롯 2' }, { label: '3 슬롯 3' }], { title: '저장', x: 340, y: 60 });
      if (slot === null) return;
      try {
        localStorage.setItem('sgk3_save' + slot, JSON.stringify(st));
        await UI.anyKey(`슬롯 ${slot + 1}에 저장했습니다`);
      } catch (e) {
        await UI.anyKey(UI.rd('저장할 수 없습니다 (브라우저 저장소 사용 불가)'));
      }
    } else if (i === 1) {
      const slot = await UI.menu([{ label: '1 슬롯 1' }, { label: '2 슬롯 2' }, { label: '3 슬롯 3' }], { title: '불러오기', x: 340, y: 60 });
      if (slot === null) return;
      let raw = null;
      try { raw = localStorage.getItem('sgk3_save' + slot); } catch (e) { raw = null; }
      if (!raw) { await UI.anyKey(UI.rd('저장된 기록이 없습니다')); return; }
      st = JSON.parse(raw);
      if (typeof Tribes !== 'undefined') Tribes.init(st);       /* 부락이 생기기 전의 기록에도 부락을 둔다 */
      Render.bind(st); refresh(null);
      await UI.anyKey('기록을 불러왔습니다');
      return 'endcity';
    } else if (i === 2) {
      return 'endcity';
    } else {
      if (await UI.confirm('타이틀 화면으로 돌아갑니까? (저장하지 않은 것은 사라집니다)', true)) return 'quit';
    }
  }

  /* ═════════════════════════════════════════════════════════════════
   *  AI
   * ════════════════════════════════════════════════════════════════ */
  /* 현재 난이도 표 — 옛 저장 파일에는 st.diff 가 없으므로 기본값으로 받는다 */
  function diff() {
    return DIFFICULTY[(st && st.diff !== undefined) ? st.diff : DIFF_DEFAULT] || DIFFICULTY[DIFF_DEFAULT];
  }
  /* 시나리오 시작 후 지난 달 수 */
  function monthsIn() {
    const start = st.startMonth || (SCENARIOS[st.scen] ? SCENARIOS[st.scen].year * 12 + SCENARIOS[st.scen].month : 0);
    return st.year * 12 + st.month - start;
  }

  async function aiPhase() {
    const D = diff();
    let onPlayer = 0;                      /* 이번 달에 플레이어를 향해 나온 군의 수 */
    for (const cl of st.clans) {
      if (!cl.alive || cl.isPlayer) continue;
      const cities = clanCities(cl.id);
      /* 내정 */
      cities.forEach(cid => {
        const c = st.cities[cid];
        const acts = Math.max(1, Math.round(Math.max(1, Math.min(3, c.gens.length)) * D.grow));
        const wantTroops = Math.min(Math.floor(c.pop * 0.14), 70000);
        for (let k = 0; k < acts; k++) {
          const r = Math.random();
          if (c.loyal < 55 && c.gold > 300) {                     // 순찰
            c.gold -= 200; c.loyal = clamp(c.loyal + rr(4, 10), 0, 100);
          } else if (c.troops < wantTroops * 0.6 && c.gold > 600 && c.rice > c.troops * 3) {
            const n = Math.min(Math.floor(c.pop * 0.05), c.gold * 25, wantTroops - c.troops);
            if (n > 500) { c.troops += n; c.pop -= n; c.gold -= Math.ceil(n / 30); c.train = Math.floor(c.train * 0.8); }
          } else if (r < 0.22 && c.agri < 95 && c.gold > 400) { c.gold -= 300; c.agri = clamp(c.agri + rr(2, 6), 0, 100); }
          else if (r < 0.4 && c.comm < 95 && c.gold > 400) { c.gold -= 300; c.comm = clamp(c.comm + rr(2, 6), 0, 100); }
          else if (r < 0.5 && c.flood < 85 && c.gold > 400) { c.gold -= 300; c.flood = clamp(c.flood + rr(2, 5), 0, 100); }
          else if (r < 0.58 && c.wall < 90 && c.gold > 600) { c.gold -= 500; c.wall = clamp(c.wall + rr(2, 5), 0, 100); }
          else if (r < 0.66 && c.tech < 90 && c.gold > 500) { c.gold -= 400; c.tech = clamp(c.tech + rr(2, 5), 0, 100); }
          else if (r < 0.84 && c.train < 95) { c.train = clamp(c.train + rr(3, 8), 0, 100); c.rice -= Math.floor(c.troops / 40); }
          else if (c.gold > 1500) {                               // 무기 · 군마
            const spend = Math.min(c.gold - 500, 3000);
            c.gold -= spend;
            c.bows += Math.floor(spend * 40 / st.market.bow / 3);
            c.cbows += Math.floor(spend * 40 / st.market.cbow / 3);
            c.horses += Math.floor(spend * 40 / st.market.horse / 3);
          } else if (c.troops < wantTroops && c.gold > 400 && c.rice > c.troops * 2) {
            const n = Math.min(Math.floor(c.pop * 0.03), c.gold * 25, wantTroops - c.troops);
            if (n > 500) { c.troops += n; c.pop -= n; c.gold -= Math.ceil(n / 30); }
          }
        }
        /* 군량 사고 남는 금 굴리기 */
        if (c.rice < c.troops * 6 && c.gold > 2000) {
          const buy = Math.floor((c.gold - 1000) * 0.6 / st.market.riceBuy) * 100;
          if (buy > 0) { c.gold -= Math.floor(buy / 100 * st.market.riceBuy); c.rice += buy; }
        } else if (c.gold > 12000 && c.rice > c.troops * 12) {
          const sell = Math.floor(c.rice * 0.1 / 100) * 100;      // 창고 정리
          c.rice -= sell; c.gold += Math.floor(sell / 100 * st.market.riceSell);
        }
      });
      /* 외교 : 강자에게는 붙는다 */
      if (Math.random() < 0.12) {
        const others = st.clans.filter(c => c.alive && c.id !== cl.id && !cl.allies[c.id]);
        if (others.length) {
          const t = others[rnd(others.length)];
          if (clanCities(t.id).length > cities.length * 1.5 && Math.random() < 0.5) {
            cl.allies[t.id] = 1; t.allies[cl.id] = 1;
          }
        }
      }
      /* 출병 — 난이도가 문턱을 정한다 */
      const attacks = [];
      /* 역사의 겨냥 — 시나리오의 aims 가 이 세력이 먼저 노릴 땅을 적으면, 그 땅은 문턱을 낮추고 점수를 곱절로,
       *  그 땅을 칠 수 있는 동안 다른 땅은 문턱을 높인다. 정복을 대본으로 시키지는 않는다(점수만 기울인다) */
      const aim = aimOf(cl);
      const canHit = t => { const o = st.cities[t].clan; return o !== cl.id && o !== st.playerClan && !(o >= 0 && (cl.allies[o] || cl.truce[o])); };
      const aimOpen = !!aim && aim.some(t => canHit(t) && cities.some(cid => ADJ[cid].includes(t)));
      cities.forEach(cid => {
        const c = st.cities[cid];
        if (c.troops < 9000 || !c.gens.length || c.rice < 12000) return;
        ADJ[cid].forEach(t => {
          const d = st.cities[t];
          if (d.clan === cl.id) return;
          if (d.clan >= 0 && (cl.allies[d.clan] || cl.truce[d.clan])) return;
          const atPlayer = d.clan === st.playerClan;
          /* 시작 직후에는 플레이어를 건드리지 않는다 */
          if (atPlayer && monthsIn() < D.grace) return;
          /* 이번 달에 플레이어를 향한 군이 이미 찼다 */
          if (atPlayer && onPlayer >= D.onPlayer) return;
          const mine = c.troops * (1 + c.train / 150) * (1 + bestLead(c) / 200);
          const theirs = d.troops * (1 + d.train / 150) * (1 + bestLead(d) / 200) * (1 + d.wall / 250) + 3000;
          const isAim = !!aim && !atPlayer && aim.includes(t);         // 플레이어의 성은 겨냥으로 더 노리지 않는다
          const need = D.edge * (atPlayer ? D.edgePlayer : 1) * (isAim ? AIM.edge : aimOpen ? AIM.off : 1);
          if (mine > theirs * need) attacks.push({ from: cid, to: t, ratio: mine / theirs * (isAim ? AIM.score : 1), atPlayer });
        });
      });
      attacks.sort((a, b) => b.ratio - a.ratio);
      const done = new Set();
      for (const a of attacks.slice(0, D.raids)) {
        if (done.has(a.from)) continue;
        if (a.atPlayer && onPlayer >= D.onPlayer) continue;
        done.add(a.from);
        if (a.atPlayer) onPlayer++;
        await aiAttack(cl, a.from, a.to);
        if (st.gameOver) return;
      }
    }
    /* 무장 행동 초기화 */
    Object.values(st.gens).forEach(g => { g.acted = false; });
  }

  function bestLead(c) { return c.gens.length ? Math.max(...c.gens.map(n => S(n)[4])) : 30; }

  /* 역사의 겨냥 (SCENARIOS[].aims = [[군주, [성…], 이 해까지, (이 해부터)] …]) — 한 군주의 줄이 여럿이면 차례로.
   *  넷째 칸이 있으면 그 해가 되어서야 겨냥한다 — 정사보다 너무 일찍 쳐서 그 사건의 때를 놓치지 않게.
   *  줄이 풀리는 때: 그 해가 되었다 · 겨냥한 성이 모두 나나 동맹의 것 · 남은 성이 모두 플레이어의 것.
   *  EU4 의 «정복 목록 밖 ×0 · 영유권 ×2», HoI4 의 conquer ±200 과 abort, Dawn of Civilization 의 성마다 war value 에서 왔다
   *  (docs/EVENTS_PLAN.md 7 절) */
  const AIM = { edge: 0.7, off: 2, score: 3 };      // 195 판 24 판씩 재어 고름 — 끈 것 0.54 → 1.58 / 3 성 (EVENTS_PLAN 7 절)
  function aimOf(cl) {
    /* 줄은 군주가 아니라 집안을 따른다 — 시나리오에서 그 군주로 시작한 세력이면 대를 이은 사람도(손책 → 손권의 황조 겨냥).
     *  CK3 몽골 침공이 테무진 → 같은 집안 → 대신할 사람으로 내려가는 것과 같은 생각(EVENTS_PLAN 11 절) */
    const sc = SCENARIOS[st.scen] || {}, first = sc.clans && sc.clans[cl.id] ? sc.clans[cl.id][0] : null;
    const rows = (sc.aims || []).filter(r => r[0] === cl.ruler || r[0] === first);
    for (const [, ids, until, from] of rows) {
      if (st.year >= until || (from && st.year < from)) continue;
      const left = ids.filter(t => st.cities[t] && st.cities[t].clan !== cl.id && !(st.cities[t].clan >= 0 && cl.allies[st.cities[t].clan]));
      if (!left.length || left.every(t => st.cities[t].clan === st.playerClan)) continue;
      return left;
    }
    return null;
  }

  /* 난이도의 mercy — 물러난 싸움에서 플레이어 무장이 죽는 대신 살아 돌아온다.
     죽은 이 목록에서 빼내고, 빼낸 이름을 돌려준다 (배열을 그 자리에서 고친다) */
  function spare(dead, clanIdx) {
    const m = diff().mercy;
    if (!m || clanIdx !== st.playerClan || !dead || !dead.length) return [];
    const out = [];
    for (let i = dead.length - 1; i >= 0; i--) {
      if (Math.random() < m) out.unshift(dead.splice(i, 1)[0]);
    }
    return out;
  }

  async function aiAttack(cl, from, to) {
    const c = st.cities[from], d = st.cities[to];
    const gens = c.gens.slice().sort((a, b) => S(b)[4] - S(a)[4]).slice(0, 5);
    if (!gens.length) return;
    const send = Math.floor(c.troops * 0.75);
    const per = Math.floor(send / gens.length);
    const atkUnits = gens.map((nm, k) => ({
      name: nm, troops: per, weapon: pickWeapon(c, k), train: c.train, bonus: st.gens[nm].bonus || null }));
    c.troops -= send;
    const perDay = Math.ceil(send / 25), rice = Math.max(perDay * 6, Math.min(Math.floor(c.rice * .5), perDay * 16));
    c.rice = Math.max(0, c.rice - rice);                 // 컴퓨터도 군량을 지고 간다 (모자라면 엿새치는 빚을 내듯 긁어모은다)

    if (d.clan === st.playerClan) {
      st.marchArrow = [from, to]; st.cursorCity = to;
      UI.cityPane(st, to); Render.now();
      await UI.anyKey(`${UI.rd(cl.ruler + ' 군')}이 ${UI.yl(cname(to))}로 공격해 옵니다!`);
      /* 쳐들어오는 군주(또는 그 장수)의 한마디, 사연이 있으면 내 군주가 받아친다 (js/rivals.js) */
      if (typeof Rivals !== 'undefined') {
        const lead = c.gens.includes(cl.ruler) ? cl.ruler : gens[0];
        const rv = Rivals.line(st, { ac: cl.id, dc: st.playerClan, to, from, lead }, 'raid');
        if (rv) {
          await UI.speech(rv.who, rv.text, `${rv.who}, 군을 몰고 오며`);
          const me = player().ruler;
          if (rv.back && st.gens[me]) await UI.speech(me, rv.back, `${me} 받아치기를`);
        }
      }
      st.marchArrow = null; UI.cityPane(st, null);
      await resolveWar(cl.id, from, to, atkUnits, 'D', rice);
      return;
    }
    /* AI vs AI : 자동 판정 */
    const A = atkUnits.reduce((s, u) => s + u.troops, 0) * (1 + c.train / 150) * (1 + Math.max(...gens.map(n => S(n)[4])) / 130);
    const D = d.troops * (1 + d.train / 150) * (1 + bestLead(d) / 130) * (1 + d.wall / 200) + 2000;
    const win = A * (0.8 + Math.random() * 0.5) > D;
    if (win) {
      const surv = Math.floor(send * (0.35 + Math.random() * 0.35));
      /* 군주는 갈 성이 남아 있으면 그리로 물러난다(죽거나 잡히지 않는다) — 정사에서 군주가 성 하나를 잃고
       *  사로잡혀 적에게 몸을 맡긴 일은 없다. 항복은 세력째로(유종 · 장로)였다 */
      const lord = d.clan >= 0 && st.clans[d.clan] ? st.clans[d.clan].ruler : null;
      const away = n => n === lord && clanCities(d.clan).some(x => x !== to);
      /* 성이 떨어질 때 지키던 장수 — 무력이 높을수록 몸을 빼낸다(battle.js rout 와 같은 생각) */
      /* 네임드(battle.js fame 과 같은 기준)는 성이 떨어져도 거의 죽지 않는다 — 2027-01-01 */
      const fame = n => { const s = S(n); return s[0] >= 80 || s[1] >= 85 || s[4] >= 80; };
      const dead = d.gens.filter(n => !away(n) && Math.random() < 0.12 * (S(n)[0] >= 90 ? .45 : S(n)[0] >= 80 ? .65 : 1) * (fame(n) ? .25 : 1));
      const cap = d.gens.filter(n => !away(n) && !dead.includes(n) && Math.random() < 0.35);
      const wasPlayerNeighbor = false;
      captureCity(cl.id, to, surv, gens, cap, dead);
      st.cities[to].rice += Math.floor(rice * .4);
      cap.forEach(nm => {                       // AI 는 절반쯤 등용 — 사로잡은 군주는 쓰지 않는다
        if (nm !== lord && Math.random() < 0.45 && st.gens[nm]) {
          const i2 = st.cities[to].prisoners.indexOf(nm);
          if (i2 >= 0) st.cities[to].prisoners.splice(i2, 1);
          st.gens[nm].clan = cl.id; st.gens[nm].city = to; st.gens[nm].loyal = rr(45, 70);
          st.cities[to].gens.push(nm); assignOfficers(to);
        }
      });
      st.hist.push([st.year, st.month, `${cl.ruler} 군이 ${cname(to)}를 점령`]);
      checkRulers();
      if (!wasPlayerNeighbor) { /* 조용히 진행 */ }
    } else {
      c.troops += Math.floor(send * (0.25 + Math.random() * 0.3));
      c.rice += Math.floor(rice * .3);
      d.troops = Math.floor(d.troops * (0.5 + Math.random() * 0.3));
    }
    checkClanDeath();
  }

  /* ═════════════════════════════════════════════════════════════════
   *  월말 처리 · 이벤트
   * ════════════════════════════════════════════════════════════════ */
  async function endOfMonth() {
    const lines = [];
    /* 시세 */
    const m = st.market;
    m.riceBuy = clamp(m.riceBuy + rr(-9, 9), 55, 190);
    m.riceSell = clamp(Math.floor(m.riceBuy * (0.62 + Math.random() * 0.16)), 30, 150);
    m.bow = clamp(m.bow + rr(-5, 5), 35, 120);
    m.cbow = clamp(m.cbow + rr(-6, 6), 60, 170);
    m.horse = clamp(m.horse + rr(-5, 5), 30, 130);

    CITIES.forEach(d => {
      const c = st.cities[d.id];
      if (c.clan < 0) return;
      /* 군량 소비 (병사 급식 + 관가 소비) */
      const eat = Math.floor(c.troops / 20) + Math.floor(c.pop / 1500);
      c.rice -= eat;
      if (c.rice < 0) {
        const lost = Math.min(c.troops, Math.floor(-c.rice / 4) + 200);
        c.troops -= lost; c.rice = 0;
        c.loyal = clamp(c.loyal - 6, 0, 100);
        if (c.clan === st.playerClan) lines.push(`${UI.yl(cname(d.id))}의 군량이 바닥나 병사 ${UI.rd(lost)}명이 흩어졌습니다`);
      }
      /* 인구 */
      c.pop += Math.floor(c.pop * (c.loyal - 45) / 24000);
      c.pop = Math.max(20000, c.pop);
      /* 민충 자연 회복/하락 */
      c.loyal = clamp(c.loyal + (c.loyal < 50 ? -1 : 0) + (Math.random() < 0.4 ? 1 : 0), 0, 100);
      /* 수입 — 금은 3·9월, 쌀은 4월(보리) · 9월(추수) */
      const yd = c.clan === st.playerClan ? diff().yield : 1;   /* 난이도에 따른 살림 보정 */
      if (st.month === 3 || st.month === 9) {
        const g = Math.floor(c.pop / 120 * (c.comm / 50) * (0.6 + c.loyal / 200) * (1 + c.tech / 400) * yd);
        c.gold += g;
        if (c.clan === st.playerClan) lines.push(`${UI.yl(cname(d.id))} 금 수입 ${UI.gr('+' + g)}`);
      }
      if (st.month === 4 || st.month === 9) {
        const boon = st.flags && st.flags.pungnyeon_year === st.year ? 1.3 : 1;
        const base = c.pop / 8 * (c.agri / 55) * (0.8 + c.flood / 400) * (0.5 + c.loyal / 200) * boon * yd;
        const r = Math.floor(st.month === 9 ? base : base * 0.4);
        c.rice += r;
        if (c.clan === st.playerClan)
          lines.push(`${UI.yl(cname(d.id))} ${st.month === 9 ? '추수' : '보리 수확'} ${UI.gr('+' + r)}석`);
      }
    });

    /* 재해 */
    if (Math.random() < 0.22) {
      const pool = CITIES.filter(d => st.cities[d.id].clan >= 0);
      const d = pool[rnd(pool.length)], c = st.cities[d.id];
      const kind = rnd(3);
      if (kind === 0 && (st.month >= 6 && st.month <= 8)) {
        const dmg = Math.floor(c.rice * (0.3 - c.flood / 400));
        c.rice -= Math.max(0, dmg); c.loyal = clamp(c.loyal - 8, 0, 100);
        if (c.clan === st.playerClan) lines.push(`${UI.yl(cname(d.id))}에 ${UI.rd('수해')}가 나 군량 ${dmg}석을 잃었습니다`);
      } else if (kind === 1) {
        c.pop -= Math.floor(c.pop * 0.04); c.loyal = clamp(c.loyal - 6, 0, 100);
        if (c.clan === st.playerClan) lines.push(`${UI.yl(cname(d.id))}에 ${UI.rd('역병')}이 돌았습니다`);
      } else {
        c.rice -= Math.floor(c.rice * 0.12);
        if (c.clan === st.playerClan) lines.push(`${UI.yl(cname(d.id))}에 ${UI.rd('가뭄')}이 들었습니다`);
      }
    }

    /* 이민족 — 다시 모이고 · 조공 · 들고일어남 · 노략질 (js/tribes.js) */
    if (typeof Tribes !== 'undefined') await Tribes.month(st, lines, (tid, cid) => tribeRaid(tid, cid));

    /* 반란 · 모반 (원작의 "○○이 모반을 일으켰습니다") */
    for (const g of Object.values(st.gens)) {
      if (g.clan < 0) continue;
      const cl = st.clans[g.clan];
      if (g.name === cl.ruler) continue;
      if (g.loyal >= 40 || Math.random() > 0.10) continue;
      const c = st.cities[g.city];
      const far = typeof Events !== 'undefined' && Events.relOf && Events.relOf(st, g.clan) === 'far';
      const tell = h => { if (!far) lines.push(h); else if (UI.remember) UI.remember(h); };
      if (c.governor !== g.name || clanCities(g.clan).length < 2) {
        /* 단순 이탈 */
        removeFromCity(g.name);
        g.clan = -1; g.loyal = 0;
        tell(`${UI.gr(g.name)}가 ${UI.yl(cname(c.id))}를 떠났습니다`);
      } else {
        /* 태수 모반 → 독립 */
        const nid = st.clans.length;
        st.clans.push({
          id: nid, ruler: g.name, color: Events.clanColor(st),
          isPlayer: false, alive: true, emperor: false, allies: {}, truce: {}, relation: {},
        });
        st.clans.forEach((x, i) => { if (i !== nid) { x.relation[nid] = rr(20, 40); st.clans[nid].relation[i] = rr(20, 40); } });
        const oldClan = c.clan;
        c.clan = nid; g.clan = nid; g.loyal = 100;
        c.gens.filter(n => n !== g.name).forEach(n => {
          const isRuler = st.clans[oldClan] && st.clans[oldClan].ruler === n;
          const refuge = clanCities(oldClan).filter(x => x !== c.id);
          if (!isRuler && Math.random() < 0.5) {
            st.gens[n].clan = nid;                       // 반란에 가담
            st.gens[n].loyal = rr(60, 85);
          } else if (refuge.length) {
            moveGen(n, refuge[0]);                       // 본국으로 달아난다
          } else {
            removeFromCity(n);
            st.gens[n].clan = -1; st.gens[n].loyal = 0;
          }
        });
        assignOfficers(c.id);
        lines.push(...checkRulers());
        tell(`${UI.yl(cname(c.id))}의 ${UI.gr(g.name)}이 모반을 일으켰습니다`);
        tell(`${UI.gr(g.name)}은 독립해서 군주가 되었습니다`);
        checkClanDeath();
      }
    }

    /* 민심 이반으로 인한 도시 반란 */
    for (const d of CITIES) {
      const c = st.cities[d.id];
      if (c.clan < 0 || c.loyal > 22 || Math.random() > 0.3) continue;
      const lost = Math.floor(c.troops * 0.25);
      c.troops -= lost; c.loyal = clamp(c.loyal + 12, 0, 100);
      if (c.clan === st.playerClan) lines.push(`${UI.yl(cname(d.id))}에서 백성이 봉기해 병사 ${UI.rd(lost)}명을 잃었습니다`);
    }

    /* 조언 말풍선 */
    if (Math.random() < 0.14 && clanCities(st.playerClan).length) {
      const p = player();
      const cs = clanCities(st.playerClan);
      const cid = cs[rnd(cs.length)];
      const foes = st.clans.filter(c => c.alive && c.id !== st.playerClan);
      const line = ADVICE_LINES[rnd(ADVICE_LINES.length)]
        .replace('{L}', p.ruler).replace('{C}', CITIES[cid - 1].name)
        .replace('{E}', foes.length ? foes[rnd(foes.length)].ruler : '적');
      const sage = st.cities[cid].advisorName || (st.gens['사마휘'] ? '사마휘' : p.ruler);
      await UI.speech(sage, line, `${sage} 말하길`);
    }

    lines.push(...checkRulers());

    /* 사서 이벤트 · 외교 · 수명 · 임의 사건 */
    if (typeof Events !== 'undefined') {
      Events.aiHistory(st, lines);
      await Events.monthly(st, lines);
      checkClanDeath();
      lines.push(...checkRulers());
    }

    /* 대가 끊길 위험을 미리 알린다 — 군주 하나만 남으면 그가 죽는 날 낯선 사람이 뒤를 잇는다 */
    const myGens = clanGens(st.playerClan);
    if (myGens.length <= 1 && clanCities(st.playerClan).length) {
      const heir = HEIRS[player().ruler];
      if (!heir || !st.gens[heir] || st.gens[heir].clan !== st.playerClan) {
        lines.push(UI.rd('군주 외에 무장이 없습니다') + ' — 뒤를 이을 사람을 서둘러 등용하십시오');
      }
    }

    /* 결과 보고 */
    if (lines.length) {
      UI.cityPane(st, null);
      const MAX = 14, over = lines.length > MAX ? lines.slice(MAX - 1) : [];
      await UI.report(over.length ? [...lines.slice(0, MAX - 1), `외 ${over.length} 건은 «지난 기록»에 적었습니다`] : lines);
      if (UI.remember) over.forEach(h => UI.remember(h));
    }

    /* 날짜 진행 */
    st.month++;
    if (st.month > 12) { st.month = 1; st.year++; }
    st.seasonIdx = ((st.month - 1) / 3) | 0;
    Object.values(st.clans).forEach(cl => {
      Object.keys(cl.truce).forEach(k => { cl.truce[k]--; if (cl.truce[k] <= 0) delete cl.truce[k]; });
    });
    Object.values(st.gens).forEach(g => { g.acted = false; g.did = null; });
    refresh(null);
  }

  /* ── 승패 ───────────────────────────────────────────────────────── */
  function checkEnd() {
    const mine = clanCities(st.playerClan).length;
    if (mine === 0) return 'lose';
    if (mine === CITIES.length) return 'win';
    return null;
  }

  /* ── 메인 루프 ──────────────────────────────────────────────────── */
  async function loop() {
    UI.cmdbar(-1);
    while (true) {
      refresh(null);
      const r = await playerPhase();
      if (r === 'quit') return 'quit';
      if (st.gameOver) break;
      UI.msg(UI.cy('각 세력이 움직입니다...'));
      await sleep(180);
      await aiPhase();
      await endOfMonth();
      const e = checkEnd();
      if (e === 'win') {
        await UI.anyKey(UI.yl(`${player().ruler}는 천하를 통일했습니다!  ${st.year}년 ${st.month}월`));
        return 'win';
      }
      if (e === 'lose') {
        await UI.anyKey(UI.rd(`${player().ruler} 군은 멸망했습니다...  ${st.year}년 ${st.month}월`));
        return 'lose';
      }
    }
    await UI.anyKey(UI.rd('게임 종료'));
    return 'end';
  }

  return {
    newGame, loop, get, clanCities, clanGens, ADJ, isSea, S, cname,
    set: s => { st = s; if (typeof Tribes !== 'undefined') Tribes.init(st); }, refresh, diff, monthsIn,
    aiPhase, endOfMonth, checkEnd, tribeWar, tribeRaid,      // 검증용 · tribeRaid 는 사서 이벤트(오환의 침입 · 남만의 봉기)도 부른다
    assignOfficers, killGen, moveGen, captureCity, freeGensIn, player, checkRulers, removeFromCity, surrenderTo,
    raiseSuccessor, AIM, disposePrisoners,                  // AIM — 역사의 겨냥 무게(검증 도구가 바꿔 잰다) · disposePrisoners 검증용
    stat, grant, itemsOf,
  };
})();
