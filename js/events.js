/* =========================================================================
 *  이벤트 —  사서 이벤트 체인 · 외교 · 수명(등장/사망) · 임의 사건
 *  Game 에서 매월 Events.monthly(st) 를 부른다.
 * ========================================================================= */
const Events = (() => {

  const rnd = n => Math.floor(Math.random() * n);
  const rr = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const S = n => GENERALS[n] || [40, 40, 40, 40, 40, 40, 5, 1];
  const cname = id => `${id}.${CITIES[id - 1].name}`;
  const now = st => st.year * 12 + st.month;

  /* ── 상태 조회 도우미 ───────────────────────────────────────────── */
  const flag = (st, id) => (st.flags || (st.flags = {}))[id];
  const setFlag = (st, id, v) => { (st.flags || (st.flags = {}))[id] = v === undefined ? now(st) : v; };
  const since = (st, id) => flag(st, id) ? now(st) - flag(st, id) : -1;

  const clanOf = (st, name) => (st.gens[name] ? st.gens[name].clan : -9);
  const isFree = (st, name) => st.gens[name] && st.gens[name].clan === -1;
  const alive = (st, name) => !!st.gens[name];
  const pc = st => st.playerClan;
  const pClan = st => st.clans[st.playerClan];
  const pRuler = st => (pClan(st) || {}).ruler;
  const cities = (st, ci) => CITIES.map(c => c.id).filter(id => st.cities[id].clan === ci);
  const capital = st => {
    const cs = cities(st, pc(st));
    if (!cs.length) return null;
    const home = cs.find(id => st.cities[id].gens.includes(pRuler(st)));
    return home || cs[0];
  };
  const clanByRuler = (st, ruler) => st.clans.find(c => c.alive && c.ruler === ruler);
  const clanGens = (st, ci) => Object.values(st.gens).filter(g => g.clan === ci);
  /* 두 세력이 국경을 맞대고 있는가 */
  const adjacentTo = (st, a, b) =>
    cities(st, a).some(x => Game.ADJ[x].some(y => st.cities[y].clan === b));
  /* 소식의 거리 — 'mine' 내 세력 · 'near' 맹약 · 국경을 맞댐 · 한 해 안에 나와 싸움 · 'far' 그 밖과 재야.
   *  같은 일도 누구에게 일어났느냐로 알림의 크기가 달라진다
   *  (EU4 messagetypes 의 to_me / interesting / default, TW3K event_feed 의 target, CK3 는 가까운 사람의 죽음만 창으로) */
  function relOf(st, ci) {
    const me = pc(st);
    if (ci === me) return 'mine';
    const cl = ci >= 0 ? st.clans[ci] : null, my = st.clans[me];
    if (!cl || !cl.alive || !my) return 'far';
    if (my.allies && my.allies[ci]) return 'near';
    if (adjacentTo(st, me, ci)) return 'near';
    const w = [warOf(st, my.ruler, cl.ruler), warOf(st, cl.ruler, my.ruler)];
    return w.some(r => r && now(st) - r.t <= 12) ? 'near' : 'far';
  }
  /* 보고 창에 올리지 않고 «지난 기록» 두루마리에만 적는다 */
  const logOnly = html => { if (UI.remember) UI.remember(html); };
  /* 사건의 크기 × 소식의 거리 — 'scene' 장면 · 'line' 보고 한 줄 · 'log' 기록만.
   *  ev.news : '천하'(누구에게나 장면 — HoI4 major news · Civ VI 가 모두에게 알리는 정복 · 전쟁) ·
   *            '지방'(내 일이면 장면, 남의 일이면 이웃이든 멀든 보고 한 줄) · '사사'(남의 일이면 이웃은 보고 한 줄, 먼 곳은 기록만).
   *  ev.who(st) : 얽힌 세력(하나 또는 여럿) — 그 가운데 플레이어와 가장 가까운 관계로 정한다.
   *  news 가 없으면 장면 — 붙인 사건만 줄어든다. 플레이어가 얽혔으면 언제나 장면 (research/phase5_otherevents.md) */
  const SHOW = { 천하: { near: 'scene', far: 'scene' }, 지방: { near: 'line', far: 'line' }, 사사: { near: 'line', far: 'log' } };
  const RANK = { far: 0, near: 1, mine: 2 };
  const whoOf = (st, ev) => { try { return [].concat(ev.who(st)).filter(x => x !== undefined && x !== null); } catch (e) { return []; } };
  function showOf(st, ev) {
    if (!ev || !ev.news || !ev.who || !SHOW[ev.news]) return 'scene';
    const rel = whoOf(st, ev).map(ci => relOf(st, ci)).reduce((a, r) => (RANK[r] > RANK[a] ? r : a), 'far');
    return rel === 'mine' ? 'scene' : SHOW[ev.news][rel];
  }
  /* 장면 없이 효과만 — 대사 · 막 · 기록 글을 잠시 끄고 돌린다(물음은 «아니오»). 그 사건이 남긴 줄은
   *  'line' 이면 보고로, 'log' 면 «지난 기록»으로. 줄을 남기지 않는 사건이면 «누구 쪽에서 — 제목» 한 줄 */
  const MUTE = ['banner', 'speech', 'annal', 'bio', 'narrate', 'prestage', 'anyKey', 'face', 'voice'];
  async function quietRun(ev, st, args, how) {
    const real = Array.isArray(args[0]) ? args[0] : null, out = [];
    const names = whoOf(st, ev).map(ci => st.clans[ci] && st.clans[ci].ruler).filter(Boolean);
    const head = `${names.length ? UI.gr([...new Set(names)].join(' · ')) + ' 쪽에서 — ' : ''}${UI.yl(ev.title || ev.id)}`;
    const keep = {}, ask = UI.confirm;
    MUTE.forEach(k => { keep[k] = UI[k]; UI[k] = async () => {}; });
    UI.confirm = async () => false;
    try { return await ev.run(st, ...(real ? [out, ...args.slice(1)] : args)); }
    finally {
      MUTE.forEach(k => { UI[k] = keep[k]; }); UI.confirm = ask;
      if (!out.length) out.push(head);
      out.forEach(h => { if (how === 'line' && real) real.push(h); else logOnly(h); });
    }
  }
  /* 이름난 사람 — 등장 소문을 내는 기준과 같다 */
  const notable = nm => { const s = S(nm); return s[0] >= 85 || s[1] >= 88 || s[4] >= 88; };
  /* 세력이 가진 도시 중 하나 (없으면 null) */
  const anyCityOf = (st, ci) => { const cs = cities(st, ci); return cs.length ? cs[rnd(cs.length)] : null; };
  /* 대사 여러 줄을 잇달아 보여준다 : [[말한이, 내용, 제목], ...] */
  async function scenes(list) {
    for (const [who, text, title] of list) await UI.speech(who, text, title);
  }
  /* 대본의 화자를 그 세력에 실제로 있는 사람으로 — 역사의 일은 혼잣말로 읊지 않고, 군주와 가신이 주고받는다.
   *   '$'   그 세력의 군주          '@'  으뜸 문관(지력)       '@무'  으뜸 무관(무력)
   *   '이름' 그대로                'A|B|@' 앞에서부터 그 세력에 있는 사람(없으면 다음 표)
   *   '사자' · '문관' · '전령' …    역할 이름은 그대로(무대에 공용 몸으로 선다)
   *  글자로 적은 이름(고정 화자)과 이미 다른 표가 차지한 사람은 후보에서 뺀다 —
   *  사마의가 군주일 때 '$|@' 는 사마의가 아니라 문관이 된다.
   *  대사의 {$} · {@} 는 군주 · 문관 이름, 제목의 {} 는 실제 화자. 제목을 비우면 화자 이름. */
  /* 받침에 따라 조사를 붙인다 : josa('순유', '을', '를') → '순유를' */
  const josa = (w, a, b) => {
    const c = String(w).replace(/<[^>]*>/g, '').slice(-1).charCodeAt(0);
    const has = c >= 0xAC00 && c <= 0xD7A3 ? (c - 0xAC00) % 28 !== 0 : false;
    return w + (has ? a : b);
  };
  const ROLE = /^(사자|문관|전령|병사|시녀|궁녀|백성|노인|촌로|서기|사관|관리|파발|수문장)/;
  function chief(st, ci, kind, not) {
    const cl = st.clans[ci]; if (!cl) return null;
    const home = st.gens[cl.ruler] ? st.gens[cl.ruler].city : -1, k = kind === '무' ? 0 : 1;
    const score = g => S(g.name)[k] + (g.city === home ? 12 : 0);
    const gs = clanGens(st, ci).filter(g => g.name !== cl.ruler && !not.includes(g.name)).sort((a, b) => score(b) - score(a));
    return gs.length ? gs[0].name : null;
  }
  function cast(st, ci, toks, fixed) {
    const cl = st.clans[ci], map = {}, used = [...fixed];
    const one = (alt) => {
      if (alt === '$') return cl && !used.includes(cl.ruler) ? cl.ruler : null;
      if (alt === '@' || alt === '@문') return chief(st, ci, '문', used);
      if (alt === '@무') return chief(st, ci, '무', used);
      if (ROLE.test(alt)) return alt;
      const g = st.gens[alt];
      return g && g.clan === ci && !used.includes(alt) ? alt : null;
    };
    for (const t of toks) {
      if (map[t] !== undefined) continue;
      let n = null;
      for (const alt of t.split('|')) { n = one(alt); if (n) break; }
      map[t] = n || chief(st, ci, '문', used) || '문관';
      used.push(map[t]);
    }
    return map;
  }
  async function talk(st, ci, list, o) {
    o = o || {};
    const isTok = w => /[|$@#]/.test(w);
    const fixed = [...new Set(list.map(l => l[0]).filter(w => !isTok(w)))];
    const extra = o.who ? { '#': o.who } : {};
    const map = Object.assign(cast(st, ci, [...new Set(list.map(l => l[0]).filter(w => isTok(w) && !extra[w]))]
      .sort((a, b) => (b === '$') - (a === '$')), fixed.concat(Object.values(extra))), extra);
    const nm = w => (isTok(w) ? map[w] : w);
    const ruler = st.clans[ci] ? st.clans[ci].ruler : null;
    const fill = s => String(s).replace(/\{\$\}/g, map['$'] || ruler || '').replace(/\{@\}/g, map['@'] || chief(st, ci, '문', [ruler]) || '');
    const who = [...new Set(list.map(l => nm(l[0])))];
    if (UI.prestage) UI.prestage(who, who.includes(ruler) ? ruler : null);
    for (const [w, text, title] of list) {
      const n = nm(w);
      await UI.speech(n, fill(text), title === undefined ? n : String(title).replace(/\{\}/g, n));
    }
    return map;
  }
  /* 세상 소식 (플레이어 소속이 아니면 한 줄로만) */
  const notify = (lines, text) => { lines.push(text); };
  /* 보물 수여 */
  async function grant(st, name, item, quiet) {
    if (!Game.grant(name, item)) return false;
    const t = TREASURES[item];
    if (!quiet && st.gens[name] && st.gens[name].clan === pc(st)) {
      await UI.speech(name, `${UI.yl(item)}\n${t.txt}\n\n${UI.gr(name)}이(가) 이를 손에 넣었습니다.`, `${item} 획득`);
    }
    return true;
  }
  /* 사서 이벤트 — 연의 계열(story.js) + 정사 계열(annals.js) */
  const storyList = () => (typeof STORY_EVENTS !== 'undefined' ? STORY_EVENTS : [])
    .concat(typeof ANNALS_EVENTS !== 'undefined' ? ANNALS_EVENTS : [])
    .concat(typeof RENOWN_EVENTS !== 'undefined' ? RENOWN_EVENTS : [])
    .concat(typeof TALENT_EVENTS !== 'undefined' ? TALENT_EVENTS : []);
  /* 사람 사이의 일 — human.js. 읽는 순서에 매이지 않도록 그때그때 찾는다 */
  const randomList = () => RANDOM.concat(typeof HUMAN_EVENTS !== 'undefined' ? HUMAN_EVENTS : []);

  /* 새로 선 세력의 깃발색 —  살아 있는 세력이 쓰지 않는 색을 고른다.
   *
   *  st.clans 는 망한 세력도 지우지 않고 alive:false 로 남긴다. 그래서 예전처럼
   *  CLAN_COLORS[st.clans.length % 20] 을 쓰면, 세력이 20을 넘는 순간부터
   *  살아 있는 세력과 같은 색이 나온다. 20세력 시나리오(184·190)에서는 첫 반란에서
   *  바로 터진다. 지도에서 두 세력이 같은 색이 되면 그 화면은 읽을 수 없다. */
  function clanColor(st) {
    const used = new Set(st.clans.filter(c => c.alive).map(c => c.color));
    return CLAN_COLORS.find(c => !used.has(c))
        || CLAN_COLORS[st.clans.length % CLAN_COLORS.length];   /* 20세력이 전부 살아 있으면 어쩔 수 없다 */
  }

  /* 무장을 세력에 합류시킨다 */
  function join(st, name, clanIdx, cityId, loyal) {
    if (!st.gens[name]) {
      st.gens[name] = { name, clan: -1, city: cityId, acted: true, loyal: 0 };
    }
    const g = st.gens[name];
    Game.removeFromCity(name);
    CITIES.forEach(d => {
      const arr = st.cities[d.id].prisoners, i = arr.indexOf(name);
      if (i >= 0) arr.splice(i, 1);
    });
    g.clan = clanIdx; g.city = cityId; g.acted = true;
    g.loyal = loyal === undefined ? 90 : loyal;
    g.found = false;
    st.cities[cityId].gens.push(name);
    Game.assignOfficers(cityId);
  }

  /* 무장을 재야로 돌린다 */
  function leave(st, name) {
    const g = st.gens[name]; if (!g) return;
    Game.removeFromCity(name);
    g.clan = -1; g.loyal = 0; g.found = false;
  }

  /* ─────────────────────────────────────────────────────────────────
   *  기록 — 조건문이 '지금'뿐 아니라 '여태까지'를 물을 수 있게 한다.
   *  매월 monthly() 첫머리에서 갱신한다.
   * ──────────────────────────────────────────────────────────────── */
  function mem(st) {
    return st.mem || (st.mem = {
      held: {},        // 세력별 : 한 번이라도 가졌던 도시
      peak: {},        // 세력별 : 최대 도시 수
      own: {},         // 도시별 : { now, prev, since } 주인이 바뀐 이력
      bond: {},        // 'A|B' : 의형제·친분의 깊이
      tier: {},        // 등급별 : 마지막으로 그 등급 이벤트가 터진 달
      closed: {},      // 사건별 : 서지 않고 닫힌 까닭 — 'until'(때가 지남) · 'void'(판이 갈라짐). 일어난 일(flag)과 따로 둔다
      start: null,     // 시나리오가 시작한 달
    });
  }
  /* 시나리오가 «이미 지난 일»로 적은 것(data.js done — 사건 id 나 깃발)을 첫 달에 깃발로 세운다, 정사의 달로.
   *  사건이면 다시 서지 않고, 뒤따르는 사건(천리행 · 헌제 동귀 …)은 그 깃발을 닻으로 삼는다 */
  function openDone(st) {
    const sc = SCENARIOS[st.scen]; if (!sc || !sc.done) return;
    sc.done.forEach(k => { if (flag(st, k)) return; const a = PAST[k] || AT[k]; setFlag(st, k, a ? a[0] * 12 + a[1] : startAt(st) - 1); });
  }
  function bookkeep(st) {
    const m = mem(st);
    if (m.start === null) { m.start = now(st); openDone(st); }
    st.clans.forEach(c => {
      if (!c.alive) return;
      const h = m.held[c.id] || (m.held[c.id] = {});
      const cs = cities(st, c.id);
      cs.forEach(id => { h[id] = true; });
      if (cs.length > (m.peak[c.id] || 0)) m.peak[c.id] = cs.length;
    });
    CITIES.forEach(c => {
      const o = st.cities[c.id].clan;
      const r = m.own[c.id] || (m.own[c.id] = { now: o, prev: -9, since: now(st) });
      if (r.now !== o) {
        if (r.now >= 0 && o >= 0) (m.beat || (m.beat = {}))[o + '>' + r.now] = now(st);   // o 가 r.now 의 성을 빼앗았다
        r.prev = r.now; r.now = o; r.since = now(st);
      }
    });
  }

  /* ── 시간 ──────────────────────────────────────────────────────── */
  /* 시나리오가 시작한 뒤 몇 달이 지났는가 — '시작 직후 대사건' 을 막는 자물쇠 */
  const elapsed = st => { const m = mem(st); return m.start === null ? 0 : now(st) - m.start; };
  const startYear = st => (SCENARIOS[st.scen] || { year: st.year }).year;

  /* ── 지난 일(前史)과 이 판의 일 — 대사가 고른 시나리오에 맞게 흐르게 하는 열쇠 ─────────
   *  고른 시나리오보다 앞선 역사는 정사대로 «있었던 일» 이다(그 판의 사람들이 기억한다).
   *  시나리오보다 뒤의 일은 이 판에서 실제로 터졌을 때(그 사건의 깃발)만 있었던 일이 된다.
   *  그래서 208 년 적벽에서 시작한 판의 조조는 처음부터 적벽을 기억하고,
   *  190 년에서 시작한 판의 조조는 적벽을 치른 뒤에야 그 말을 꺼낸다 — 치르지 않았으면 끝내 꺼내지 않는다.
   *  [해, 달, 이 판에서 그 일을 뜻하는 깃발(없으면 시나리오 앞일 때만)] */
  const PAST = {
    hwangeon:     [184, 2, 'hwangeon'],        // 황건이 일어나다
    yeonhap:      [190, 1, 'yeonhap'],         // 반동탁 연합
    nakyang:      [190, 3, 'nakyang'],         // 낙양을 불태우고 장안으로
    dongtak_dead: [192, 4, 'dongtak_dead'],    // 동탁 주살
    seoju_bok:    [193, 7, 'seoju_bok'],       // 조숭이 죽고 조조가 서주를 치다
    cheonja:      [196, 8, 'cheonja'],         // 조조, 헌제를 허현으로 모시다
    wanseong:     [197, 1, 'wanseong'],        // 완성의 밤 — 조앙 · 전위를 잃다
    wonsul_ching: [197, 1, 'wonsul_ching'],    // 원술 칭제
    baekmun:      [198, 12, 'baekmun'],        // 여포의 최후
    cheongmae:    [199, 3, 'cheongmae'],       // 천하의 영웅은 그대와 나
    gyegyo:       [192, 1, 'gyegyo'],          // 계교 — 원소가 공손찬의 백마를 꺾다
    yeokgyeong:   [199, 3, 'yeokgyeong'],      // 공손찬, 역경에서 죽다
    gwando:       [200, 10, 'gwando'],         // 관도 — 오소를 불사르다
    samgo:        [207, 10, 'samgo'],          // 삼고초려
    jangpan:      [208, 9, 'jangpan'],         // 장판파
    jeokbyeok:    [208, 12, 'jeokbyeok'],      // 적벽
    hyeongju_dae: [210, 1, 'hyeongju_dae'],    // 형주를 빌리다
    dongkwan:     [211, 9],                    // 마초, 동관에서 조조와 싸우다
    madeung:      [212, 5],                    // 마등과 그 일족이 업에서 죽다
    seocheon:     [214, 5, 'seocheon'],        // 유비, 익주를 얻다
    hanjungwang:  [219, 7, 'hanjungwang'],     // 한중왕
    baekui:       [219, 12, 'baekui'],         // 백의도강 — 관우를 잃다
    seonyang:     [220, 10],                   // 조비, 한의 선양을 받다
    iryeong:      [222, 6, 'iryeong'],         // 이릉
    chulsa:       [227, 3, 'chulsa'],          // 출사표
    ojangwon:     [234, 8, 'ojangwon'],        // 오장원
    gopyeong:     [249, 1, 'gopyeong'],        // 고평릉의 변
  };
  const startAt = st => { const sc = SCENARIOS[st.scen] || { year: st.year, month: st.month }; return sc.year * 12 + (sc.month || 1); };
  /* ── 사건의 역사 시점 — 고른 시나리오에 맞는 사건만 서게 하는 공통 관문(eraOk)의 열쇠 ─────────
   *  [해, 달] = 정사에서 그 일이 있었던 때. PAST 에 있는 것은 거기서 가져오고, 나머지는 여기에 적는다.
   *  ▸ 시나리오가 이 시점보다 석 달 넘게 뒤에서 시작하면, 그 판에서 이 일은 이미 지난 역사다 — 다시 서지 않는다
   *  ▸ 시나리오 시작에서 두 해 안쪽의 일(그 시나리오의 대표 사건)은 등급의 «시작 유예»를 받지 않고 제때 설 수 있다
   *  ▸ 여기 없는 사건(사섭의 교주 · 점쟁이 · 부락의 노략질처럼 «때» 가 아니라 «형편» 인 것)은 관문을 거치지 않는다
   *  renown · talent 사건은 저마다 해 창(t.y)을 갖고 있어 여기에 적지 않는다 */
  const AT = {
    // story.js — 연의 장면
    /* 수경선생 → 단복 → 서서 떠남 → 삼고초려 는 깃발로 차례가 이어지는 한 줄기(연의의 차례) — 닻은 삼고초려(PAST) 하나, 중간 고리에는 날짜를 달지 않는다 */
    bongchu: [210, 1], ohoo: [219, 7], hyeongju_bun: [208, 9],
    gangyu: [228, 1], yeonhwan: [192, 1], sonyu: [208, 10], chiljong: [225, 5],
    hwaung: [191, 2], samyoung: [190, 6], oksae: [191, 3], igak: [192, 6], heonje: [195, 7], wonmun: [196, 9],
    dongjak: [210, 12], wiwang: [216, 5], hwata: [208, 1], yodong_head: [207, 9], wonsul_end: [199, 6],
    won_split: [203, 1], taesaja: [195, 1], sonchaek_byeong: [195, 1], ugil: [200, 4], gamnyeong_night: [213, 1], baekje: [223, 4],
    eupcham: [228, 5], mokwoo: [231, 2], jeokto_bul: [189, 12], janggak_death: [184, 8], sipsangsi: [189, 8],
    sam_isan: [200, 1], gwanwoo_uitak: [200, 1], cheollihang: [200, 6], goseong: [200, 8], gangdong: [195, 6],
    hwangjo: [208, 2], hapbi: [215, 8], jinchang: [228, 12], samaui_su: [231, 5], wiyeon_ran: [234, 9],
    gangyu_buk: [240, 1], jin_seonyang: [265, 12], eumpyeong: [263, 10],
    // annals.js — 정사
    an_dunjeon: [196, 10], an_guhyeon: [210, 2], an_seosin: [200, 11], an_jeokbyeok_yeok: [208, 12],
    an_sunuk: [212, 10], an_choiyeom: [216, 6], an_jochung: [208, 5], an_chaeyeom: [207, 1], an_beonseong: [219, 8],
    an_ugeum: [221, 6], an_janghap: [231, 6], an_gupin: [220, 2], an_joye_tomok: [235, 1], an_yodong_jeongbeol: [238, 1],
    an_jeharon: [241, 1], an_tapsang: [200, 6], an_yeomong_book: [210, 1], an_juyu_chwichok: [210, 12],
    an_seokjeong: [228, 8], an_sonkwon_yodong: [233, 3], an_igung: [244, 1], an_jegalgak: [253, 5],
    an_beopjeong: [211, 12], an_jangbi_wagu: [215, 9], an_wangpyeong: [228, 5], an_jourun_gigok: [228, 5],
    an_hwanggwon: [222, 8], an_gangyu_yeom: [258, 1], an_chojoo: [263, 11], an_jonghoe: [264, 1],
  };
  const ERA_SLACK = 3, ERA_NEAR = 24;   // 달 — 시작보다 이만큼 앞선 일까지는 아직 «지금» · 시작에서 이만큼 안쪽의 일은 대표 사건
  const ERA_EARLY = 6;                  // 달 — 정사의 그 달보다 이만큼 넘게 앞서서는 서지 않는다(반년)
  /* 사건의 유통기한 — 정사의 그 달에서 UNTIL 달이 지나도록 서지 않았으면 조용히 닫는다(사건마다 until 로 바꾼다).
   *  Victoria 3 저널의 invalid(«알리지 않고 조용히 사라진다») · timeout, EU4 의 연도 창, HoI4 의 abort 에서 왔다.
   *  void(st) 가 참이면 때와 상관없이 닫는다 — 판이 정사와 갈라져 그 일이 뜻을 잃었을 때.
   *  닫힌 사건은 «일어난 일»이 아니다(past · ago 는 그대로 거짓) — 그 사건을 기다리던 죽음(fate)만 풀어 준다 */
  const UNTIL = 48;
  const closed = (st, id) => !!(mem(st).closed || {})[id];
  function closeIfDue(st, ev) {
    if (flag(st, ev.id)) return false;
    const c = mem(st).closed || (mem(st).closed = {});
    if (c[ev.id]) return true;
    let gone = false;
    if (ev.void) { try { gone = !!ev.void(st); } catch (e) { gone = false; } }
    if (gone) { c[ev.id] = 'void'; return true; }
    const a = atOf(ev); if (!a) return false;
    const lim = ev.until === undefined ? UNTIL : ev.until;
    if (now(st) > a[0] * 12 + a[1] + lim) { c[ev.id] = 'until'; return true; }
    return false;
  }
  const atOf = ev => { const a = ev.at || AT[ev.id] || (PAST[ev.id] ? [PAST[ev.id][0], PAST[ev.id][1]] : null);
    return Array.isArray(a) && a.length >= 2 ? a : null; };     // [연, 월] 만 — talent.js 의 at(연도 숫자)은 그쪽 규칙
  /* 이 판에서 지금 이 사건이 설 수 있는 때인가 —
   *  ① 시나리오보다 앞선 역사는 서지 않는다(이미 지난 일)
   *  ② 정사의 그 달보다 반년 넘게 앞서서도 서지 않는다(삼국지 14 처럼 사건마다 때의 창을 둔다 — 190 년 판에서 적벽이 196 년에 서지 않게) */
  function eraOk(st, ev) {
    if (scDone(st, ev.id)) return false;                 // 시나리오가 «이미 지난 일»로 적어 둔 사건
    const a = atOf(ev); if (!a) return true;
    const t = a[0] * 12 + a[1];
    return t >= startAt(st) - ERA_SLACK && now(st) >= t - ERA_EARLY;
  }
  /* 시나리오의 대표 사건인가 — 시작에서 두 해 안쪽에 정사의 그 일이 있다 */
  function eraNear(st, ev) {
    if (scDone(st, ev.id)) return false;
    const a = atOf(ev); if (!a) return false;
    const d = a[0] * 12 + a[1] - startAt(st);
    return d >= -ERA_SLACK && d <= ERA_NEAR;
  }
  /* 대표 사건의 그 달이 왔는가 — 정사의 날보다 한 달 앞부터, 그래도 첫 달은 비운다(군주가 먼저 판을 둘러보게).
   *  이 때가 되면 시작 직후의 유예(TIER.warm)를 건너뛴다. 그 전에는 다른 사건과 똑같이 기다린다 */
  function eraDue(st, ev) {
    if (!eraNear(st, ev) || elapsed(st) < 1) return false;
    const a = atOf(ev); return now(st) >= a[0] * 12 + a[1] - 1;
  }
  /* 시나리오가 «이미 지난 일»로 적어 둔 사건 — 시작 달과 정사의 달이 겹쳐 날짜로는 가를 수 없는 것 (data.js 의 done) */
  const scDone = (st, key) => { const sc = SCENARIOS[st.scen]; return !!(sc && sc.done && sc.done.includes(key)); };
  /* 정사의 그 싸움이 컴퓨터 세력끼리 무르익었는가 — 그 사건의 달이 왔고(eraDue), 두 세력 모두 플레이어가 아니며,
   *  치는 쪽이 이웃해 병력이 ratio 배를 넘고 막는 쪽 성이 most 개 이하면, 성을 다 빼앗지 않았어도 정사대로 흘러가게 한다.
   *  플레이어가 낀 싸움은 플레이어 손으로 낸 결판만 친다 — 삼국지 14 의 袁家分裂 이 원소가 플레이어면 서지 않는 것과 같다 */
  /* 그 사건의 달이 왔고, 얽힌 세력(번호)이 모두 살아 있는 컴퓨터 세력인가 */
  const aiDue = (st, id, ...cis) => eraDue(st, { id }) &&
    cis.every(ci => ci >= 0 && ci !== pc(st) && st.clans[ci] && st.clans[ci].alive);
  /* 막는 쪽만 정해진 몰락 — 이웃 누구든 병력이 ratio 배를 넘으면 «사방이 막혔다»로 본다(원술처럼 굶주려 무너진 경우) */
  function aiPressed(st, id, defRuler, ratio = 2, most = 2) {
    const d = st.clans.find(c => c.alive && c.ruler === defRuler);
    if (!d || !aiDue(st, id, d.id) || cities(st, d.id).length > most) return false;
    const mine = troopsOf(st, d.id);
    return st.clans.some(c => c.alive && c.id !== d.id && adjacentTo(st, c.id, d.id) && troopsOf(st, c.id) >= mine * ratio);
  }
  function aiSiege(st, id, atkRuler, defRuler, ratio = 2, most = 2) {
    const a = st.clans.find(c => c.alive && c.ruler === atkRuler), d = st.clans.find(c => c.alive && c.ruler === defRuler);
    if (!a || !d || !aiDue(st, id, a.id, d.id)) return false;
    return adjacentTo(st, a.id, d.id) && cities(st, d.id).length <= most && troopsOf(st, a.id) >= troopsOf(st, d.id) * ratio;
  }
  function past(st, key) {
    if (scDone(st, key)) return true;
    const p = PAST[key];
    if (!p) { if (flag(st, key)) return true; const a = AT[key]; return !!a && startAt(st) > a[0] * 12 + a[1]; }
    if (p[2] && flag(st, p[2])) return true;
    return startAt(st) > p[0] * 12 + p[1];
  }
  /* 그 일이 있은 지 몇 달 — 이 판에서 겪었으면 그 달부터, 시나리오 앞의 역사면 정사의 달부터. 아직이면 -1.
   *  «관우를 잃고 넉 달 뒤» 같은 뒤따름 조건을, 그 일보다 뒤에서 시작한 판에서도 똑같이 쓰게 한다 */
  function ago(st, key) {
    const p = PAST[key], f = flag(st, p && p[2] ? p[2] : key);
    if (f) return now(st) - f;
    if (!past(st, key)) return -1;
    const a = p ? p : AT[key]; return a ? now(st) - (a[0] * 12 + a[1]) : 0;
  }
  /* 이 판에서 그 일이 몸소 겪은 일인가 (시나리오 앞의 기억이 아니라) */
  const lived = (st, key) => { const p = PAST[key]; return !scDone(st, key) && !!flag(st, p && p[2] ? p[2] : key); };

  /* ── 이 판의 싸움 기록 — 'A>B' (공격한 군주 > 막은 군주) : { won, lost, at(마지막으로 물러난 성), t } ── */
  function warLog(st, atk, def, win, city) {
    if (!atk || !def) return;
    const m = mem(st), w = m.war || (m.war = {}), k = `${atk}>${def}`;
    const r = w[k] || (w[k] = { won: 0, lost: 0, at: 0, t: 0 });
    if (win) r.won++; else { r.lost++; r.at = city; }
    r.t = now(st);
  }
  const warOf = (st, atk, def) => ((mem(st).war || {})[`${atk}>${def}`]) || null;

  /* ── 땅 ────────────────────────────────────────────────────────── */
  const clanAny = (st, ruler) => st.clans.find(c => c.ruler === ruler);   // 망한 세력도 찾는다
  const ownerOf = (st, cityId) => st.cities[cityId].clan;
  const everHeld = (st, ci, cityId) => !!(mem(st).held[ci] && mem(st).held[ci][cityId]);
  const peakOf = (st, ci) => mem(st).peak[ci] || 0;
  /* taker 가 loser 에게서 이 성을 빼앗았는가 — 직전 주인이거나, loser 가 한때 가졌던 땅 */
  const tookFrom = (st, cityId, taker, loser) => {
    if (ownerOf(st, cityId) !== taker) return false;
    const r = mem(st).own[cityId];
    return (r && r.prev === loser) || everHeld(st, loser, cityId);
  };
  const sinceFell = (st, cityId) => { const r = mem(st).own[cityId]; return r ? now(st) - r.since : 999; };
  /* taker 가 loser 의 성을 마지막으로 빼앗은 지 몇 달 — 빼앗은 성을 곧 남에게 잃어도 «쳐서 무너뜨린» 일은 남는다 */
  const beatSince = (st, taker, loser) => { const t = (mem(st).beat || {})[taker + '>' + loser]; return t === undefined ? 999 : now(st) - t; };

  /* ── 세력의 힘 ─────────────────────────────────────────────────── */
  const troopsOf = (st, ci) => cities(st, ci).reduce((s, id) => s + st.cities[id].troops, 0);
  /* 세력이 무너진 상태인가 — 땅도 병사도 사람도 없다 */
  const broken = (st, ci) => {
    const cs = cities(st, ci);
    if (!cs.length) return true;
    return cs.length <= 1 && troopsOf(st, ci) < 9000 && clanGens(st, ci).length <= 4 &&
      cs.length < peakOf(st, ci);
  };
  /* 한때 컸다가 쪼그라들었는가 */
  const declined = (st, ci, ratio) => {
    const p = peakOf(st, ci); if (p < 2) return false;
    return cities(st, ci).length <= Math.max(1, Math.floor(p * (ratio === undefined ? 0.5 : ratio)));
  };

  /* ── 사람 ──────────────────────────────────────────────────────── */
  const serves = (st, name, ci) => alive(st, name) && st.gens[name].clan === ci && ci >= 0;
  const cityOf = (st, name) => (st.gens[name] ? st.gens[name].city : -1);
  const together = (st, a, b) => alive(st, a) && alive(st, b) &&
    st.gens[a].clan === st.gens[b].clan && st.gens[a].city === st.gens[b].city;
  /* 등장했다가 죽어 없어졌는가 (아직 등장 전인 인물과 구별한다) */
  /*  LIFE 의 등장 해가 0 인 사람(처음부터 있는 사람)도 판에서 사라졌으면 죽은 것이다 */
  const gone = (st, name) => !st.gens[name] && !!LIFE[name] && (LIFE[name][0] || 0) <= st.year;
  /* 포로인가 */
  const captive = (st, name) => CITIES.some(c => st.cities[c.id].prisoners.includes(name));

  /* ── 의형제 · 친분 ─────────────────────────────────────────────── */
  const bkey = (a, b) => [a, b].sort().join('|');
  const bondOf = (st, a, b) => mem(st).bond[bkey(a, b)] || 0;
  const addBond = (st, a, b, n) => {
    const m = mem(st), k = bkey(a, b);
    m.bond[k] = clamp((m.bond[k] || 0) + n, 0, 100);
    return m.bond[k];
  };
  const bondsOf = (st, name) => Object.keys(mem(st).bond)
    .filter(k => k.split('|').includes(name) && mem(st).bond[k] > 0)
    .map(k => ({ other: k.split('|').find(x => x !== name), lv: mem(st).bond[k] }));

  /* ─────────────────────────────────────────────────────────────────
   *  수명 — 등장 · 사망 · 군주 승계
   * ──────────────────────────────────────────────────────────────── */
  const nameHash = name => { let h = 0; for (let i = 0; i < name.length; i++) h = (h * 131 + name.charCodeAt(i)) >>> 0; return h; };
  /* 떠나는 달 — 정사가 달까지 적었으면 그 달(data.js DEATH_MONTH), 아니면 이름으로 정한 달 */
  function deathMonth(name) {
    const dm = typeof DEATH_MONTH !== 'undefined' && DEATH_MONTH[name];
    return dm || (nameHash(name) % 12) + 1;
  }
  /* 떠나는 때(해*12+달). 시나리오가 그해 그 달을 넘겨 시작했으면(시나리오가 일부러 넣은 사람) 첫 해 안에 다시 잡는다.
   *  lifeMod(명의 · 저주 · 탁고)는 그 위에 해 단위로 더한다 — 당겨진 때가 이미 지났으면 다음 달에 떠난다 */
  function deathAt(st, nm) {
    const L = LIFE[nm]; if (!L || !L[1]) return Infinity;
    let t = L[1] * 12 + deathMonth(nm);
    const s0 = startAt(st);
    if (t < s0) t = s0 + 2 + nameHash(nm) % 10;
    return t + ((st.lifeMod && st.lifeMod[nm]) || 0) * 12;
  }
  /* 죽음을 사건이 맡은 사람 — 사건의 fate: [이름…]. 그 사건이 아직 설 수 있으면 수명이 다해도 기다린다(FATE_WAIT 달까지).
   *  CK3 가 사건마다 죽음의 까닭을 다는 것과 같은 생각: 여포가 «병을 얻어» 죽지 않게 */
  const FATE_WAIT = 12;
  let fateMap = null;
  const fateOf = nm => {
    if (!fateMap) { fateMap = {}; storyList().forEach(ev => (ev.fate || []).forEach(n => { fateMap[n] = ev; })); }
    return fateMap[nm] || null;
  };
  function fateWaits(st, nm, t) {
    const ev = fateOf(nm); if (!ev || flag(st, ev.id) || scDone(st, ev.id) || closed(st, ev.id)) return false;
    const a = atOf(ev), at = a ? a[0] * 12 + a[1] : t;
    if (at < startAt(st) - ERA_SLACK) return false;              // 시나리오 앞의 역사 — 그 사건은 다시 서지 않는다
    return now(st) <= Math.max(t, at) + FATE_WAIT;               // 사건의 달이 아직이면(창이 열리기 전이라도) 기다린다
  }

  async function lifecycle(st, lines) {
    /* 등장 : 매년 1월 */
    if (st.month === 1) {
      for (const nm of Object.keys(GENERALS)) {
        const L = LIFE[nm]; if (!L || !L[0]) continue;
        if (L[0] !== st.year || st.gens[nm]) continue;
        if (L[1] && L[1] <= st.year) continue;
        const home = S(nm)[7];
        st.gens[nm] = { name: nm, clan: -1, city: st.cities[home] ? home : 1, acted: true, loyal: 0 };
        const s = S(nm);
        if (s[0] >= 85 || s[1] >= 88 || s[4] >= 88) {
          lines.push(`${UI.cy(CITIES[(st.cities[home] ? home : 1) - 1].name)}에 ` +
            `${UI.gr(nm)}(이)라는 인물이 있다는 소문이 돕니다`);
        }
      }
    }
    /* 사망 */
    for (const nm of Object.keys(st.gens)) {
      const t = deathAt(st, nm);
      if (now(st) < t || fateWaits(st, nm, t)) continue;
      const g = st.gens[nm]; if (!g) continue;
      const mine = g.clan === pc(st);
      const rulerOf = st.clans.find(c => c.alive && c.ruler === nm);
      const rel = relOf(st, g.clan);
      if (mine || (rulerOf && rel === 'near')) {
        /* 사건이 맡았던 죽음(정사에서 병사가 아닌 사람)이 사건 없이 오면 병을 지어내지 않는다 */
        const said = fateOf(nm) ? `${UI.yl(nm)}(이)가 세상을 떠났습니다.\n온 나라가 그 죽음을 슬퍼했습니다.`
          : `${UI.yl(nm)}(이)가 병을 얻어 세상을 떠났습니다.\n향년을 다하니 온 나라가 슬퍼했습니다.`;
        await UI.speech(nm, said, `${nm} 별세`);
      } else if (rulerOf || (rel === 'near' && notable(nm))) {
        lines.push(`${UI.gr(nm)}(이)가 세상을 떠났습니다`);
      } else {
        logOnly(`${UI.gr(nm)}(이)가 세상을 떠났습니다`);
      }
      Game.killGen(nm);
      await mourn(st, nm, lines);
      if (rulerOf) await succeed(st, rulerOf.id, nm, lines);
    }
  }

  /* 정을 나눈 이가 죽으면 남은 쪽이 흔들린다 */
  async function mourn(st, dead, lines) {
    const ties = bondsOf(st, dead).filter(t => alive(st, t.other) && st.gens[t.other].clan >= 0);
    for (const t of ties) {
      const g = st.gens[t.other];
      const deep = t.lv >= 60;
      g.loyal = clamp(g.loyal - (deep ? 12 : 5), 0, 100);
      if (deep && g.clan === pc(st)) {
        await UI.speech(t.other,
          `${UI.yl(dead)}…\n그 사람과 술잔을 나눈 것이 어제 같은데.\n이제 누구와 더불어 창을 들겠습니까.`, `${t.other}의 슬픔`);
      } else if (deep) {
        const h = `${UI.gr(t.other)}(이)가 ${UI.gr(dead)}의 죽음을 듣고 곡했습니다`;
        if (relOf(st, g.clan) === 'near') lines.push(h); else logOnly(h);
      }
      delete mem(st).bond[bkey(dead, t.other)];
    }
  }

  /* 군주 승계 */
  async function succeed(st, clanIdx, deadRuler, lines) {
    const cl = st.clans[clanIdx];
    if (!cl || !cl.alive) return;
    let pool = clanGens(st, clanIdx);
    if (!pool.length) {
      /* 땅이 남아 있으면 그 고을의 사람을 세운다 (game.js 와 같은 규칙) */
      const up = Game.raiseSuccessor ? Game.raiseSuccessor(clanIdx) : null;
      if (up) {
        lines.push(`${UI.rd(deadRuler)}를 잃은 군은 ${UI.yl(up.name)}을 맞아들여 대를 이었습니다`);
        pool = clanGens(st, clanIdx);
      }
    }
    if (!pool.length) {
      cl.alive = false;
      lines.push(`${UI.rd(deadRuler + ' 군')}은 뒤를 이을 사람이 없어 흩어졌습니다`);
      cities(st, clanIdx).forEach(id => { st.cities[id].clan = -1; });
      return;
    }
    let heir = HEIRS[deadRuler];
    if (!heir || !st.gens[heir] || st.gens[heir].clan !== clanIdx) {
      heir = pool.slice().sort((a, b) =>
        (S(b.name)[3] + S(b.name)[2] + b.loyal) - (S(a.name)[3] + S(a.name)[2] + a.loyal))[0].name;
    }
    cl.ruler = heir;
    st.gens[heir].loyal = 100;
    /* 충성 흔들림 */
    clanGens(st, clanIdx).forEach(g => {
      if (g.name !== heir) g.loyal = clamp(g.loyal - rr(4, 14), 0, 100);
    });
    if (clanIdx === pc(st)) {
      await UI.speech(heir, `${UI.yl(deadRuler)}님의 뒤를 이어\n${UI.gr(heir)}(이)가 군을 이끌게 되었습니다.`, `${heir} 계승`);
      UI.face(heir, true);
    } else {
      lines.push(`${UI.gr(deadRuler)}의 뒤를 ${UI.gr(heir)}(이)가 이었습니다`);
    }
  }

  /* ─────────────────────────────────────────────────────────────────
   *  사서 이벤트
   * ──────────────────────────────────────────────────────────────── */

  /* ─────────────────────────────────────────────────────────────────
   *  임의 사건 (반복)
   * ──────────────────────────────────────────────────────────────── */
  const RANDOM = [
    {
      id: 'myeongsa', w: 3,
      run: async (st, lines) => {
        const cs = cities(st, pc(st)); if (!cs.length) return;
        const cid = cs[rnd(cs.length)];
        /* 찾아오는 명사 — 그 해에 살아 있고 내 신하가 아닌 이름난 선비. 아무도 없으면 이름 없는 노인 */
        const sages = ['사마휘', '공융', '진규', '왕랑', '장굉', '우번', '장소']
          .filter(n => alive(st, n) && st.gens[n].clan !== pc(st));
        const sage = sages.length ? sages[rnd(sages.length)] : '노인';
        await UI.speech(sage, `${UI.yl(cname(cid))}의 정사가 맑다는 소문을 듣고 왔습니다.\n백성이 그 이름을 칭송하더군요.`, '명사의 방문');
        st.cities[cid].loyal = clamp(st.cities[cid].loyal + rr(6, 12), 0, 100);
        const pool = Object.values(st.gens).filter(g => g.clan === -1 && g.city === cid);
        if (pool.length) { pool[rnd(pool.length)].found = true; lines.push(`${UI.gr('재야의 인재')}가 이 고을에 있다 합니다`); }
      },
    },
    {
      id: 'sangin', w: 3,
      run: async (st, lines) => {
        const up = Math.random() < 0.5;
        const m = st.market;
        if (up) { m.riceBuy = clamp(Math.floor(m.riceBuy * 1.6), 55, 260); m.riceSell = Math.floor(m.riceBuy * 0.7); }
        else { m.riceBuy = clamp(Math.floor(m.riceBuy * 0.55), 40, 260); m.riceSell = Math.floor(m.riceBuy * 0.7); }
        lines.push(up
          ? `대상인이 쌀을 사재기해 ${UI.rd('쌀값이 폭등')}했습니다 (쌀팜 ${m.riceBuy})`
          : `풍작으로 ${UI.gr('쌀값이 폭락')}했습니다 (쌀팜 ${m.riceBuy})`);
      },
    },
    {
      id: 'hwangho', w: 2,
      run: async (st, lines) => {
        const cs = cities(st, pc(st)); if (!cs.length) return;
        const cid = cs[rnd(cs.length)], c = st.cities[cid];
        if (c.loyal > 70) { return; }
        const lost = Math.floor(c.troops * 0.12) + 300;
        c.troops = Math.max(0, c.troops - lost);
        c.loyal = clamp(c.loyal - 6, 0, 100);
        await UI.speech(pRuler(st), `${UI.yl(cname(cid))} 부근에 황건의 잔당이 일어나\n병사 ${UI.rd(lost)}명을 잃었습니다.`, '적도 봉기');
      },
    },
    {
      id: 'bomul', w: 2,
      run: async (st, lines) => {
        const cs = cities(st, pc(st)); if (!cs.length) return;
        const cid = cs[rnd(cs.length)];
        const gold = rr(400, 1800);
        st.cities[cid].gold += gold;
        lines.push(`${UI.yl(cname(cid))}에서 옛 무덤이 발견되어 금 ${UI.gr(gold)}을 얻었습니다`);
      },
    },
    {
      id: 'nanmin', w: 3,
      run: async (st, lines) => {
        const cs = cities(st, pc(st)); if (!cs.length) return;
        const cid = cs[rnd(cs.length)];
        const n = rr(8000, 30000);
        st.cities[cid].pop += n;
        lines.push(`전란을 피한 유민 ${UI.gr(n)}명이 ${UI.yl(cname(cid))}로 흘러들었습니다`);
      },
    },
    {
      id: 'hyesung', w: 2,
      run: async (st, lines) => {
        const cs = cities(st, pc(st)); if (!cs.length) return;
        cs.forEach(id => { st.cities[id].loyal = clamp(st.cities[id].loyal - rr(2, 6), 0, 100); });
        lines.push(`밤하늘에 ${UI.rd('혜성')}이 나타나 백성이 두려워합니다`);
      },
    },
    {
      id: 'pungnyeon', w: 2,
      run: async (st, lines) => {
        setFlag(st, 'pungnyeon_year', st.year);
        lines.push(`올해는 ${UI.gr('대풍년')}이 들 조짐입니다. 가을 수확이 늘 것입니다`);
      },
    },
    {
      id: 'iltal', w: 2,
      run: async (st, lines) => {
        const gs = clanGens(st, pc(st)).filter(g => g.loyal < 65 && g.name !== pRuler(st));
        if (!gs.length) return;
        const g = gs[rnd(gs.length)];
        await UI.speech(g.name, '요즘 대접이 예전만 못하다는 생각이 듭니다…', `${g.name}의 불만`);
        g.loyal = clamp(g.loyal - rr(3, 8), 0, 100);
      },
    },

    /* ── 재해 ─────────────────────────────────────────────────────── */
    {
      id: 'locust', w: 2,
      run: async (st, lines) => {
        const cs = cities(st, pc(st)); if (!cs.length) return;
        const cid = cs[rnd(cs.length)], c = st.cities[cid];
        const lost = Math.floor(c.rice * (0.15 + Math.random() * 0.2));
        c.rice -= lost; c.loyal = clamp(c.loyal - 5, 0, 100);
        await UI.speech(c.governor || pRuler(st),
          `${UI.yl(cname(cid))}에 ${UI.rd('메뚜기 떼')}가 하늘을 덮었습니다.\n군량 ${lost}석을 잃었습니다.`, '황충의 해');
      },
    },
    {
      id: 'quake', w: 2,
      run: async (st, lines) => {
        const cs = cities(st, pc(st)); if (!cs.length) return;
        const cid = cs[rnd(cs.length)], c = st.cities[cid];
        c.wall = clamp(c.wall - rr(6, 15), 0, 100);
        c.pop = Math.floor(c.pop * 0.97);
        c.loyal = clamp(c.loyal - 6, 0, 100);
        lines.push(`${UI.yl(cname(cid))}에 ${UI.rd('지진')}이 나 성벽이 무너졌습니다`);
      },
    },
    {
      id: 'fire', w: 2,
      run: async (st, lines) => {
        const cs = cities(st, pc(st)); if (!cs.length) return;
        const cid = cs[rnd(cs.length)], c = st.cities[cid];
        const g = Math.floor(c.gold * 0.25), r = Math.floor(c.rice * 0.12);
        c.gold -= g; c.rice -= r;
        lines.push(`${UI.yl(cname(cid))}의 창고에 ${UI.rd('불')}이 나 금 ${g}, 군량 ${r}을 잃었습니다`);
      },
    },
    {
      id: 'desert', w: 2,
      run: async (st, lines) => {
        const cs = cities(st, pc(st)).filter(id => st.cities[id].loyal < 60 && st.cities[id].troops > 2000);
        if (!cs.length) return;
        const cid = cs[rnd(cs.length)], c = st.cities[cid];
        const lost = Math.floor(c.troops * 0.08) + 200;
        c.troops -= lost;
        lines.push(`${UI.yl(cname(cid))}에서 병사 ${UI.rd(lost)}명이 밤사이 달아났습니다`);
      },
    },
    {
      id: 'rot', w: 1,
      run: async (st, lines) => {
        const cs = cities(st, pc(st)).filter(id => st.cities[id].rice > 40000);
        if (!cs.length) return;
        const cid = cs[rnd(cs.length)], c = st.cities[cid];
        const lost = Math.floor(c.rice * 0.1);
        c.rice -= lost;
        lines.push(`${UI.yl(cname(cid))}의 군량 ${UI.rd(lost)}석이 습기에 상했습니다`);
      },
    },
    {
      id: 'tiger', w: 1,
      run: async (st, lines) => {
        const cs = cities(st, pc(st)); if (!cs.length) return;
        const cid = cs[rnd(cs.length)], c = st.cities[cid];
        const gens = c.gens.filter(n => S(n)[0] >= 70);
        if (gens.length && Math.random() < 0.6) {
          const who = gens[rnd(gens.length)];
          await UI.speech(who, `산에서 사람을 해치던 범을 잡았습니다.\n${UI.yl(cname(cid))}의 백성이 기뻐합니다.`, '맹호를 잡다');
          c.loyal = clamp(c.loyal + 6, 0, 100);
          st.gens[who].loyal = clamp(st.gens[who].loyal + 4, 0, 100);
        } else {
          c.pop = Math.floor(c.pop * 0.985);
          lines.push(`${UI.yl(cname(cid))} 근처에 맹수가 나타나 백성이 상했습니다`);
        }
      },
    },
    {
      id: 'eclipse', w: 1,
      run: async (st, lines) => {
        cities(st, pc(st)).forEach(id => { st.cities[id].loyal = clamp(st.cities[id].loyal - rr(3, 7), 0, 100); });
        lines.push(`${UI.rd('일식')}이 일어나 백성이 흉조라며 술렁입니다`);
      },
    },

    /* ── 기연 ─────────────────────────────────────────────────────── */
    {
      id: 'find_horse', w: 2,
      run: async (st, lines) => {
        const gs = clanGens(st, pc(st)).filter(g => S(g.name)[0] >= 75 && !(g.items || []).length);
        if (!gs.length) return;
        const g = gs[rnd(gs.length)];
        const horse = ['조황비전', '절영', '적로'].find(h =>
          !Object.values(st.gens).some(x => (x.items || []).includes(h)));
        if (!horse) return;
        await UI.banner('명마를 얻다');
        await grant(st, g.name, horse);
      },
    },
    {
      id: 'find_sword', w: 2,
      run: async (st, lines) => {
        const gs = clanGens(st, pc(st)).filter(g => S(g.name)[0] >= 70);
        if (!gs.length) return;
        const g = gs[rnd(gs.length)];
        const sw = ['의천검', '칠성보도', '고정도', '청강검'].find(h =>
          !Object.values(st.gens).some(x => (x.items || []).includes(h)));
        if (!sw) return;
        await UI.banner('옛 무덤에서 나온 보검');
        await grant(st, g.name, sw);
      },
    },
    {
      id: 'find_book', w: 2,
      run: async (st, lines) => {
        const gs = clanGens(st, pc(st)).filter(g => S(g.name)[1] >= 75);
        if (!gs.length) return;
        const g = gs[rnd(gs.length)];
        const bk = ['육도삼략', '손자병법', '태평요술서', '맹덕신서'].find(h =>
          !Object.values(st.gens).some(x => (x.items || []).includes(h)));
        if (!bk) return;
        await UI.banner('낡은 죽간');
        await grant(st, g.name, bk);
      },
    },
    {
      id: 'mine', w: 2,
      run: async (st, lines) => {
        const cs = cities(st, pc(st)); if (!cs.length) return;
        const cid = cs[rnd(cs.length)], c = st.cities[cid];
        if (Math.random() < 0.5) {
          c.tech = clamp(c.tech + rr(4, 9), 0, 100);
          lines.push(`${UI.yl(cname(cid))}에서 ${UI.gr('철광')}을 찾아 기술이 올랐습니다`);
        } else {
          c.comm = clamp(c.comm + rr(4, 9), 0, 100);
          lines.push(`${UI.yl(cname(cid))} 부근에서 ${UI.gr('소금 호수')}를 찾아 상업이 올랐습니다`);
        }
      },
    },
    {
      id: 'bandit_join', w: 2,
      run: async (st, lines) => {
        const cs = cities(st, pc(st)); if (!cs.length) return;
        const cid = cs[rnd(cs.length)], c = st.cities[cid];
        if (c.loyal < 55) return;
        const n = rr(800, 4000);
        c.troops += n;
        lines.push(`산에 숨어 살던 무리 ${UI.gr(n)}명이 ${UI.yl(cname(cid))}에 귀순했습니다`);
      },
    },
    {
      id: 'gift_gold', w: 2,
      run: async (st, lines) => {
        const cs = cities(st, pc(st)).filter(id => st.cities[id].loyal >= 75);
        if (!cs.length) return;
        const cid = cs[rnd(cs.length)];
        const g = rr(300, 1500);
        st.cities[cid].gold += g;
        lines.push(`${UI.yl(cname(cid))}의 호족들이 금 ${UI.gr(g)}을 바쳤습니다`);
      },
    },
    {
      id: 'trade', w: 2,
      run: async (st, lines) => {
        const cs = cities(st, pc(st)).filter(id => [16, 14, 15, 1, 44, 45, 43].includes(id));
        if (!cs.length) return;
        const cid = cs[rnd(cs.length)], c = st.cities[cid];
        c.horses += rr(300, 1200); c.bows += rr(200, 800);
        lines.push(`${UI.yl(cname(cid))}에 이민족 상인이 찾아와 ${UI.gr('군마와 활')}을 팔았습니다`);
      },
    },

    /* ── 사람 사이의 일 ────────────────────────────────────────────── */
    {
      id: 'feast', w: 3,
      run: async (st, lines) => {
        const cid = capital(st); if (!cid) return;
        const c = st.cities[cid];
        if (c.gold < 600) return;
        await UI.banner('연회를 베풀다');
        const gs = clanGens(st, pc(st));
        const who = gs.length ? gs[rnd(gs.length)].name : pRuler(st);
        await UI.speech(who, '오랜만에 술잔이 도니 군중의 웃음이 끊이지 않습니다.\n주공의 은덕입니다.', '연회');
        c.gold -= 600;
        gs.forEach(g => { g.loyal = clamp(g.loyal + rr(2, 6), 0, 100); });
      },
    },
    {
      id: 'quarrel', w: 2,
      run: async (st, lines) => {
        const cs = cities(st, pc(st)).filter(id => st.cities[id].gens.length >= 2);
        if (!cs.length) return;
        const c = st.cities[cs[rnd(cs.length)]];
        const a = c.gens[rnd(c.gens.length)];
        const b = c.gens.filter(n => n !== a)[0];
        if (!b) return;
        await UI.speech(a, `${UI.yl(b)}가 제 공을 가로챘습니다!\n한 성에 함께 있을 수 없습니다.`, '무장의 다툼');
        st.gens[a].loyal = clamp(st.gens[a].loyal - rr(3, 8), 0, 100);
        st.gens[b].loyal = clamp(st.gens[b].loyal - rr(3, 8), 0, 100);
      },
    },
    {
      id: 'recommend', w: 3,
      run: async (st, lines) => {
        const gs = clanGens(st, pc(st)).filter(g => S(g.name)[2] >= 70);
        if (!gs.length) return;
        const g = gs[rnd(gs.length)];
        const pool = Object.values(st.gens).filter(x => x.clan === -1 && x.city === g.city);
        if (!pool.length) return;
        const f = pool[rnd(pool.length)];
        f.found = true;
        await UI.speech(g.name, `${UI.mg(f.name)}이라는 사람이 이 고을에 숨어 삽니다.\n등용해 보시지요.`, `${g.name}의 천거`);
      },
    },
    {
      id: 'wound', w: 2,
      run: async (st, lines) => {
        const gs = clanGens(st, pc(st)).filter(g => S(g.name)[0] >= 70);
        if (!gs.length) return;
        const g = gs[rnd(gs.length)];
        g.acted = true;
        g.loyal = clamp(g.loyal - 2, 0, 100);
        await UI.speech(g.name, '사냥길에 말에서 떨어져 다리를 다쳤습니다.\n한동안 군무를 볼 수 없겠습니다…', `${g.name}의 부상`);
      },
    },
    {
      id: 'birth', w: 2,
      run: async (st, lines) => {
        const gs = clanGens(st, pc(st));
        if (!gs.length) return;
        const g = gs[rnd(gs.length)];
        g.loyal = clamp(g.loyal + rr(4, 9), 0, 100);
        lines.push(`${UI.gr(g.name)}의 집에 아이가 태어나 잔치가 열렸습니다`);
      },
    },
    {
      id: 'poet', w: 2,
      run: async (st, lines) => {
        const cs = cities(st, pc(st)); if (!cs.length) return;
        const cid = cs[rnd(cs.length)];
        st.cities[cid].loyal = clamp(st.cities[cid].loyal + rr(3, 8), 0, 100);
        lines.push(`${UI.yl(cname(cid))}에 떠도는 악사가 들러 백성이 모처럼 웃었습니다`);
      },
    },
    {
      id: 'hunt', w: 2,
      run: async (st, lines) => {
        const cs = cities(st, pc(st)); if (!cs.length) return;
        const cid = cs[rnd(cs.length)], c = st.cities[cid];
        c.train = clamp(c.train + rr(3, 8), 0, 100);
        c.rice += rr(500, 2500);
        lines.push(`${UI.yl(cname(cid))}에서 대규모 사냥을 벌여 훈련도가 올랐습니다`);
      },
    },
    {
      id: 'doctor', w: 1,
      run: async (st, lines) => {
        const gs = clanGens(st, pc(st)).filter(g => LIFE[g.name] && LIFE[g.name][1]);
        if (!gs.length) return;
        const g = gs[rnd(gs.length)];
        st.lifeMod = st.lifeMod || {};
        st.lifeMod[g.name] = (st.lifeMod[g.name] || 0) + rr(1, 3);
        await UI.speech(g.name, '떠도는 명의를 만나 오랜 병을 고쳤습니다.\n한동안은 창을 들 수 있겠습니다.', '명의를 만나다');
      },
    },
    {
      id: 'spy', w: 2,
      run: async (st, lines) => {
        const foes = st.clans.filter(c => c.alive && c.id !== pc(st) && adjacentTo(st, c.id, pc(st)));
        if (!foes.length) return;
        const f = foes[rnd(foes.length)];
        if (Math.random() < 0.5) {
          const cid = anyCityOf(st, pc(st));
          if (cid) st.cities[cid].gold = Math.max(0, st.cities[cid].gold - rr(200, 800));
          lines.push(`${UI.rd(f.ruler)}의 간첩이 창고를 털고 달아났습니다`);
        } else {
          lines.push(`${UI.gr(f.ruler)}가 보낸 간첩을 붙잡았습니다`);
          f.relation[pc(st)] = clamp((f.relation[pc(st)] || 30) - 8, 0, 100);
        }
      },
    },
  ];

  /* ─────────────────────────────────────────────────────────────────
   *  외교 이벤트 — 다른 군주가 사자를 보내온다
   * ──────────────────────────────────────────────────────────────── */
  /* ── 외교 무대 — 남의 나라 사자가 내 조정에 든다 ──────────────────────
   *  옥좌에 내 군주, 붉은 깔개 위에 사자, 곁에 내 으뜸 문관(js/theater.js 의 throne 짜임).
   *  상대 군주의 말은 사자가 국서로 읽어 올리고, 문관이 아뢴 뒤 군주가 답한다 — 남의 군주가 내 옥좌 앞에 서지 않는다.
   *  사자는 그 나라에서 말 잘하는 가신(매력 · 지력), 없으면 이름 없는 사자. */
  function envoyOf(st, ci) {
    const cl = st.clans[ci]; if (!cl) return '사자';
    const sc = n => S(n)[3] * 2 + S(n)[1];
    const gs = clanGens(st, ci).filter(g => g.name !== cl.ruler).sort((a, b) => sc(b.name) - sc(a.name));
    return gs.length ? gs[Math.min(gs.length - 1, rnd(2))].name : '사자';
  }
  function embassy(st, cl) {
    const R = pRuler(st), E = envoyOf(st, cl.id), A = chief(st, pc(st), '문', [R, E]) || '문관';
    if (UI.prestage) UI.prestage([R, E, A], R);
    const tag = E === '사자' ? `${cl.ruler}의 사자` : `${cl.ruler}의 사자 ${E}`;
    return {
      R, E, A,
      letter: (text, how) => UI.speech(E, text, `${tag}, ${how || '국서를 올리며'}`),
      envoy: (text, how) => UI.speech(E, text, how ? `${E}, ${how}` : E),
      counsel: (text, how) => UI.speech(A, text, `${A}, ${how || '아뢰기를'}`),
      lord: (text, how) => UI.speech(R, text, how ? `${R}, ${how}` : R),
    };
  }

  const DIPLO = [

    /* 동맹 요청 */
    {
      id: 'dip_ally',
      pick: st => {
        const me = pClan(st);
        return st.clans.filter(c => c.alive && c.id !== me.id && !me.allies[c.id] &&
          (c.relation[me.id] || 30) >= 45 && cities(st, c.id).length >= 2);
      },
      run: async (st, cl) => {
        const me = pClan(st);
        const mine = cities(st, me.id).length, his = cities(st, cl.id).length;
        const gift = rr(200, 900) + his * 60;
        await UI.banner(`${cl.ruler} 군의 사자`);
        const d = embassy(st, cl);
        await d.letter(
          `${UI.yl(pRuler(st))} 공의 위명은 익히 들었소.\n예물 ${UI.gr('금 ' + gift)}을 보내니 부디 ${UI.yl('동맹')}을 맺읍시다.\n` +
          (mine > his ? '뒤를 맡길 만한 이는 공뿐이오.' : '함께라면 두려울 것이 없소이다.'));
        await d.counsel(mine > his * 2
          ? `${cl.ruler}는 우리의 힘을 빌리려는 것입니다.\n허나 한쪽 국경을 맡겨 두면 앞의 적에 힘을 모을 수 있습니다.`
          : `${cl.ruler}와 손을 잡으면 국경 한쪽을 비워 둘 수 있습니다.\n받아들이심이 이롭겠습니다.`);
        if (await UI.confirm('동맹을 받아들이겠습니까?')) {
          me.allies[cl.id] = 1; cl.allies[me.id] = 1;
          me.truce[cl.id] = 18; cl.truce[me.id] = 18;
          me.relation[cl.id] = clamp((me.relation[cl.id] || 40) + 25, 0, 100);
          cl.relation[me.id] = clamp((cl.relation[me.id] || 40) + 25, 0, 100);
          const cid = capital(st); if (cid) st.cities[cid].gold += gift;
          await d.lord(`좋소. 돌아가 ${cl.ruler} 공께 전하시오.\n오늘부터 두 집안은 한 몸이오.`);
          await d.envoy('주공께서 크게 기뻐하실 것입니다.\n삼가 물러가겠습니다.');
          await UI.anyKey(`${UI.gr(cl.ruler)}와 동맹을 맺고 금 ${UI.yl(gift)}을 받았습니다`);
        } else {
          cl.relation[me.id] = clamp((cl.relation[me.id] || 40) - 15, 0, 100);
          await d.lord('뜻은 고마우나 받을 수 없소.\n예물도 거두어 돌아가시오.');
          await d.envoy('…그리 전하겠습니다.');
          await UI.anyKey(`사자를 돌려보냈습니다`);
        }
      },
    },

    /* 정전 요청 */
    {
      id: 'dip_truce',
      pick: st => {
        const me = pClan(st);
        return st.clans.filter(c => c.alive && c.id !== me.id && !me.truce[c.id] &&
          cities(st, c.id).length < cities(st, me.id).length &&
          cities(st, c.id).some(a => Game.ADJ[a].some(b => st.cities[b].clan === me.id)));
      },
      run: async (st, cl) => {
        const me = pClan(st);
        const gold = rr(300, 1200), rice = rr(3000, 20000);
        await UI.banner(`${cl.ruler} 군의 사자`);
        const d = embassy(st, cl);
        await d.letter(
          `싸움이 길어 백성이 도탄에 빠졌소.\n금 ${UI.gr(gold)}과 군량 ${UI.gr(rice)}을 바치니\n부디 ${UI.yl('정전')}을 허락해 주시오.`);
        await d.counsel(`${cl.ruler}가 먼저 화친을 청하는 것은 힘이 다했다는 뜻입니다.\n숨을 고를 때라면 받아들이시고, 끝을 볼 때라면 물리치십시오.`);
        if (await UI.confirm('정전을 받아들이겠습니까?')) {
          me.truce[cl.id] = 12; cl.truce[me.id] = 12;
          cl.relation[me.id] = clamp((cl.relation[me.id] || 30) + 20, 0, 100);
          const cid = capital(st);
          if (cid) { st.cities[cid].gold += gold; st.cities[cid].rice += rice; }
          await d.lord('좋소. 창을 거두겠소.\n허나 약조를 어기면 그때는 용서가 없을 것이오.');
          await d.envoy('그 말씀 그대로 전하겠습니다.');
          await UI.anyKey(`정전이 성립되고 금 ${UI.yl(gold)}, 군량 ${UI.yl(rice)}을 받았습니다`);
        } else {
          cl.relation[me.id] = clamp((cl.relation[me.id] || 30) - 20, 0, 100);
          await d.lord('이제 와서 화친이라니, 늦었소.\n돌아가 성을 지킬 채비나 하라 전하시오.');
          await d.envoy('…후회하실 날이 올 것입니다.', '물러나며');
          await UI.anyKey(`${UI.rd(cl.ruler)}의 청을 물리쳤습니다`);
        }
      },
    },

    /* 원군 요청 */
    {
      id: 'dip_aid',
      pick: st => {
        const me = pClan(st);
        return st.clans.filter(c => c.alive && me.allies[c.id] &&
          cities(st, c.id).some(a => Game.ADJ[a].some(b => {
            const o = st.cities[b].clan;
            return o >= 0 && o !== c.id && o !== me.id && !c.allies[o];
          })));
      },
      run: async (st, cl) => {
        const me = pClan(st);
        const cid = capital(st);
        const need = rr(500, 2000);
        await UI.banner(`동맹국의 급보`);
        const d = embassy(st, cl);
        await d.letter(
          `적이 국경을 넘어 성이 위태롭소.\n동맹의 정을 생각해 ${UI.yl('금 ' + need)}만 보내 주시오.\n반드시 은혜를 갚겠소이다.`, '급보를 올리며');
        const have = cid ? st.cities[cid].gold : 0;
        if (have < need) {
          await d.lord('우리 창고도 비어 보낼 금이 없소.\n미안하다 전하시오.');
          await UI.anyKey(UI.rd('보낼 금이 없어 사자를 돌려보냈습니다')); cl.relation[me.id] = clamp((cl.relation[me.id] || 50) - 10, 0, 100); return;
        }
        await d.counsel(`금 ${need}이면 동맹을 지킬 수 있습니다.\n여기서 저버리면 다시는 우리를 믿지 않을 것입니다.`);
        if (await UI.confirm(`금 ${need}을 보내겠습니까?`)) {
          st.cities[cid].gold -= need;
          cl.relation[me.id] = clamp((cl.relation[me.id] || 50) + 25, 0, 100);
          cities(st, cl.id).forEach(id => { st.cities[id].troops += Math.floor(need / 3); });
          await d.lord('창고를 열어 금을 내주어라.\n동맹을 저버릴 수는 없다.');
          await d.envoy('이 은혜는 잊지 않겠습니다.\n주공께서 뒷날 반드시 갚으실 것입니다.');
        } else {
          cl.relation[me.id] = clamp((cl.relation[me.id] || 50) - 30, 0, 100);
          await d.lord('지금은 우리도 여유가 없소.');
          if (Math.random() < 0.5) {
            delete me.allies[cl.id]; delete cl.allies[me.id];
            await d.envoy('동맹이 이런 것이었습니까?\n돌아가 그대로 아뢰겠습니다. 오늘로 두 집안의 맹약은 끝입니다!', '노하여');
          } else await UI.anyKey('사자를 빈손으로 돌려보냈습니다');
        }
      },
    },

    /* 협공 제안 */
    {
      id: 'dip_joint',
      pick: st => {
        const me = pClan(st);
        return st.clans.filter(c => c.alive && c.id !== me.id && (c.relation[me.id] || 30) >= 40 &&
          st.clans.some(t => t.alive && t.id !== c.id && t.id !== me.id &&
            cities(st, t.id).some(a => Game.ADJ[a].some(b => st.cities[b].clan === me.id))));
      },
      run: async (st, cl) => {
        const me = pClan(st);
        const targets = st.clans.filter(t => t.alive && t.id !== cl.id && t.id !== me.id &&
          cities(st, t.id).some(a => Game.ADJ[a].some(b => st.cities[b].clan === me.id)));
        if (!targets.length) return;
        const tg = targets[rnd(targets.length)];
        await UI.banner(`${cl.ruler} 군의 제안`);
        const d = embassy(st, cl);
        await d.letter(
          `${UI.rd(tg.ruler)}는 우리 두 집안의 근심거리요.\n한쪽에서 내가 치겠으니 공은 다른 쪽에서 쳐주시오.\n땅은 각자 얻은 만큼 가지면 될 것이오.`, '밀서를 올리며');
        await d.counsel(`${tg.ruler}를 양쪽에서 치면 저들은 버티지 못합니다.\n다만 ${cl.ruler}가 약속을 지킬지는 지켜보아야 합니다.`);
        if (await UI.confirm(`${tg.ruler}를 함께 치겠습니까?`)) {
          me.relation[cl.id] = clamp((me.relation[cl.id] || 40) + 15, 0, 100);
          cl.relation[me.id] = clamp((cl.relation[me.id] || 40) + 15, 0, 100);
          me.truce[cl.id] = 10; cl.truce[me.id] = 10;
          delete cl.truce[tg.id]; delete cl.allies[tg.id];
          cl.relation[tg.id] = 0;
          setFlag(st, 'joint_target', tg.id);
          /* 협공국이 실제로 군을 낸다 */
          cities(st, cl.id).forEach(id => { st.cities[id].train = clamp(st.cities[id].train + 8, 0, 100); });
          await d.lord('좋소. 날을 정해 함께 칩시다.');
          await d.envoy('주공께 그대로 아뢰겠습니다.');
          await UI.anyKey(`${UI.gr(cl.ruler)}가 ${UI.rd(tg.ruler)}에게 군을 일으켰습니다`);
        } else {
          cl.relation[me.id] = clamp((cl.relation[me.id] || 40) - 8, 0, 100);
          await d.lord('지금은 군을 낼 때가 아니오.');
          await d.envoy('…알겠습니다.');
          await UI.anyKey('제안을 거절했습니다');
        }
      },
    },

    /* 조공 */
    {
      id: 'dip_tribute',
      pick: st => {
        const me = pClan(st);
        const mine = cities(st, me.id).length;
        return st.clans.filter(c => c.alive && c.id !== me.id && cities(st, c.id).length * 3 <= mine);
      },
      run: async (st, cl) => {
        const me = pClan(st);
        const gold = rr(200, 900), rice = rr(2000, 12000);
        await UI.banner(`${cl.ruler}의 조공`);
        const d = embassy(st, cl);
        await d.letter(
          `${UI.yl(pRuler(st))} 공의 위엄에 감복하였소.\n금 ${UI.gr(gold)}과 군량 ${UI.gr(rice)}을 바치니\n부디 우리 땅을 넘보지 말아 주시오.`, '예물을 올리며');
        const cid = capital(st);
        if (cid) { st.cities[cid].gold += gold; st.cities[cid].rice += rice; }
        me.relation[cl.id] = clamp((me.relation[cl.id] || 40) + 10, 0, 100);
        cl.relation[me.id] = clamp((cl.relation[me.id] || 40) + 10, 0, 100);
        await d.counsel('작은 나라가 큰 나라를 섬기는 것은 예입니다.\n답례를 하시면 그 국경이 오래 조용할 것입니다.');
        if (await UI.confirm('예를 갖추어 답례하겠습니까? (정전 성립)')) {
          me.truce[cl.id] = 10; cl.truce[me.id] = 10;
          await d.lord('먼 길 왔소. 답례를 들려 보내라.\n두 나라 사이에 창을 거두겠소.');
          await d.envoy('너그러우신 뜻에 감읍할 따름입니다.');
          await UI.anyKey(`${UI.gr(cl.ruler)}와 정전했습니다`);
        } else {
          await d.lord('예물은 받아 두겠소.');
          await UI.anyKey(`조공만 받아 두었습니다`);
        }
      },
    },

    /* 동맹 파기 통고 */
    {
      id: 'dip_break',
      pick: st => {
        const me = pClan(st);
        return st.clans.filter(c => c.alive && me.allies[c.id] && (c.relation[me.id] || 50) < 35);
      },
      run: async (st, cl) => {
        const me = pClan(st);
        await UI.banner(`${cl.ruler} 군의 통고`);
        const d = embassy(st, cl);
        await d.letter(`천하에 영원한 벗이 어디 있겠소.\n오늘로 맹약을 거두겠소이다.`, '통고를 읽으며');
        await d.counsel(`${cl.ruler}가 등을 돌렸습니다.\n그쪽 국경의 수비를 서둘러야 합니다.`, '낯빛이 변하여');
        await d.lord('맹약을 저버린 값은 싸움터에서 치르게 될 것이오.\n돌아가 그리 전하시오.');
        delete me.allies[cl.id]; delete cl.allies[me.id];
        delete me.truce[cl.id]; delete cl.truce[me.id];
        await UI.anyKey(UI.rd(`${cl.ruler}와의 동맹이 깨졌습니다`));
      },
    },

    /* 항복 권고 */
    {
      id: 'dip_surrender',
      pick: st => {
        const me = pClan(st);
        if (cities(st, me.id).length > 1) return [];
        return st.clans.filter(c => c.alive && c.id !== me.id && cities(st, c.id).length >= 8 &&
          cities(st, c.id).some(a => Game.ADJ[a].some(b => st.cities[b].clan === me.id)));
      },
      run: async (st, cl) => {
        await UI.banner(`${cl.ruler}의 권고`);
        const d = embassy(st, cl);
        await d.letter(`외로운 성 하나로 무엇을 하겠소.\n항복한다면 예로써 대접하고 벼슬도 주겠소.`, '항복을 권하는 글을 읽으며');
        await d.counsel('주공, 뜻을 굽히지 마십시오.\n성 하나라도 우리에게는 천하의 시작입니다.');
        if (await UI.confirm(UI.rd('항복하겠습니까? (게임이 끝납니다)'), true) &&
            await UI.confirm(UI.rd('정말로 항복합니까? 되돌릴 수 없습니다'), true)) {
          Game.surrenderTo(pc(st), cl.id);
          st.gameOver = 'surrender';
        } else {
          await UI.speech(pRuler(st), '한 자의 땅이라도 뜻을 굽힐 수는 없다.\n사자를 돌려보내라!', pRuler(st));
          clanGens(st, pc(st)).forEach(g => { g.loyal = clamp(g.loyal + 8, 0, 100); });
        }
      },
    },

    /* 적장 귀순 제의 */
    {
      id: 'dip_defect',
      pick: st => {
        const me = pClan(st);
        return st.clans.filter(c => c.alive && c.id !== me.id &&
          clanGens(st, c.id).some(g => g.loyal < 45 && g.name !== c.ruler));
      },
      run: async (st, cl) => {
        const me = pClan(st);
        const cand = clanGens(st, cl.id).filter(g => g.loyal < 45 && g.name !== cl.ruler)
          .sort((a, b) => a.loyal - b.loyal)[0];
        if (!cand) return;
        const cid = capital(st); if (!cid) return;
        const price = rr(400, 1500);
        await UI.banner('은밀한 서신');
        const R0 = pRuler(st), A0 = chief(st, pc(st), '문', [R0]) || '문관';
        if (UI.prestage) UI.prestage([R0, A0], R0);
        await UI.speech(A0,
          `${UI.yl(cand.name)}에게서 은밀한 서신이 왔습니다.\n"${cl.ruler}는 사람을 알아보지 못합니다.\n금 ${UI.gr(price)}만 보내 주신다면 성문을 열고 귀순하겠습니다."`,
          `${A0}, ${cand.name}의 밀서를 읽으며`);
        if (st.cities[cid].gold < price) { await UI.anyKey(UI.rd('금이 부족해 답을 보내지 못했습니다')); return; }
        if (await UI.confirm(`금 ${price}을 보내겠습니까?`)) {
          st.cities[cid].gold -= price;
          if (Math.random() < 0.75) {
            join(st, cand.name, me.id, cid, rr(55, 75));
            await UI.speech(cand.name, '이제부터 명을 받들겠습니다.', `${UI.yl(cand.name)} 귀순`);
          } else {
            await UI.speech(A0, `…${cand.name}의 서신은 미끼였습니다!\n보낸 금은 고스란히 ${cl.ruler}의 손에 들어갔습니다.`, `${A0}, 급히 아뢰기를`);
            cities(st, cl.id).forEach(id => { st.cities[id].gold += Math.floor(price / cities(st, cl.id).length); });
          }
        }
      },
    },

    /* 혼인 동맹 */
    {
      id: 'dip_marry',
      pick: st => {
        const me = pClan(st);
        return st.clans.filter(c => c.alive && c.id !== me.id && (c.relation[me.id] || 30) >= 50 &&
          cities(st, c.id).length >= 3 && !me.allies[c.id]);
      },
      run: async (st, cl) => {
        const me = pClan(st);
        await UI.banner('혼담이 오다');
        const d = embassy(st, cl);
        await d.letter(
          `우리 두 집안이 사돈을 맺으면\n창을 거두고 오래 편안할 것이오.\n${UI.yl('혼인으로 맹약')}을 삼읍시다.`, '혼서를 올리며');
        await d.counsel('혼인으로 맺은 맹약은 쉽게 깨지지 않습니다.\n받아들이심이 이롭겠습니다.');
        if (await UI.confirm('혼인 동맹을 맺겠습니까?')) {
          me.allies[cl.id] = 1; cl.allies[me.id] = 1;
          me.truce[cl.id] = 36; cl.truce[me.id] = 36;
          me.relation[cl.id] = 95; cl.relation[me.id] = 95;
          clanGens(st, pc(st)).forEach(g => { g.loyal = clamp(g.loyal + 3, 0, 100); });
          await d.lord('좋소. 길일을 받아 혼례를 올립시다.\n이제 두 집안은 한 집안이오.');
          await d.envoy('두 나라의 경사입니다.\n돌아가 그대로 아뢰겠습니다.');
        } else {
          cl.relation[me.id] = clamp((cl.relation[me.id] || 40) - 20, 0, 100);
          await d.lord('과분한 뜻이나 받을 수 없소.');
          await UI.anyKey('혼담을 물렸습니다');
        }
      },
    },

    /* 최후통첩 */
    {
      id: 'dip_threat',
      pick: st => {
        const me = pClan(st);
        const mine = cities(st, me.id).length;
        return st.clans.filter(c => c.alive && c.id !== me.id && cities(st, c.id).length >= mine * 2 + 2 &&
          adjacentTo(st, c.id, me.id) && !c.allies[me.id]);
      },
      run: async (st, cl) => {
        const me = pClan(st);
        const cid = capital(st);
        const demand = rr(800, 2500);
        await UI.banner(`${cl.ruler}의 최후통첩`);
        const d = embassy(st, cl);
        await d.letter(
          `공의 땅은 좁고 병사는 적소.\n금 ${UI.rd(demand)}을 바치면 창을 거두겠으나,\n그렇지 않으면 이달 안에 성 아래로 가겠소.`, '통첩을 읽으며');
        await d.counsel(`저들의 군세가 우리의 몇 배입니다.\n금으로 시간을 사는 것도 계책이나, 한 번 바치면 또 요구할 것입니다.`);
        if (await UI.confirm(`금 ${demand}을 바치겠습니까?`)) {
          if (cid && st.cities[cid].gold >= demand) {
            await d.lord('…금을 내주어라.');
            await d.envoy('현명하신 판단입니다.');
            st.cities[cid].gold -= demand;
            me.truce[cl.id] = 8; cl.truce[me.id] = 8;
            cl.relation[me.id] = clamp((cl.relation[me.id] || 30) + 15, 0, 100);
            clanGens(st, pc(st)).forEach(g => { g.loyal = clamp(g.loyal - 3, 0, 100); });
            await UI.anyKey('굴욕을 삼키고 화를 면했습니다');
          } else await UI.anyKey(UI.rd('금이 모자라 청을 들어주지 못했습니다'));
        } else {
          cl.relation[me.id] = 0;
          cities(st, cl.id).forEach(id => { st.cities[id].train = clamp(st.cities[id].train + 6, 0, 100); });
          clanGens(st, pc(st)).forEach(g => { g.loyal = clamp(g.loyal + 6, 0, 100); });
          await d.lord('한 자의 땅도 협박에 내주지 않는다.\n성벽을 높이고 기다려라!');
          await d.envoy('그 말씀, 성 아래에서 다시 듣겠습니다.', '차갑게');
        }
      },
    },

    /* 통행 요청 */
    {
      id: 'dip_pass',
      pick: st => {
        const me = pClan(st);
        return st.clans.filter(c => c.alive && c.id !== me.id && adjacentTo(st, c.id, me.id) &&
          st.clans.some(t => t.alive && t.id !== c.id && t.id !== me.id && adjacentTo(st, me.id, t.id)));
      },
      run: async (st, cl) => {
        const me = pClan(st);
        const targets = st.clans.filter(t => t.alive && t.id !== cl.id && t.id !== me.id && adjacentTo(st, me.id, t.id));
        if (!targets.length) return;
        const tg = targets[rnd(targets.length)];
        const pay = rr(400, 1600);
        await UI.banner('길을 빌려 달라');
        const d = embassy(st, cl);
        await d.letter(
          `${UI.rd(tg.ruler)}를 치려 하오.\n공의 땅을 지나가게 해 주시면 금 ${UI.gr(pay)}을 드리리다.`);
        await d.counsel(`길을 열어 주면 ${tg.ruler}의 원한을 삽니다.\n막으면 ${cl.ruler}가 노하겠지요. 어느 쪽이 더 두려운지 헤아리십시오.`);
        if (await UI.confirm('길을 빌려주겠습니까?')) {
          const cid = capital(st);
          if (cid) st.cities[cid].gold += pay;
          cl.relation[me.id] = clamp((cl.relation[me.id] || 40) + 20, 0, 100);
          tg.relation[me.id] = clamp((tg.relation[me.id] || 40) - 25, 0, 100);
          delete cl.truce[tg.id]; delete cl.allies[tg.id];
          await d.lord('좋소. 길을 열어 주겠소.\n다만 우리 백성의 것은 풀 한 포기도 건드리지 마시오.');
          await d.envoy('군령으로 엄히 다스리겠습니다.');
          await UI.anyKey(`금 ${UI.yl(pay)}을 받고 길을 열었습니다`);
        } else {
          cl.relation[me.id] = clamp((cl.relation[me.id] || 40) - 15, 0, 100);
          tg.relation[me.id] = clamp((tg.relation[me.id] || 40) + 15, 0, 100);
          await d.lord('우리 땅은 남의 싸움터가 아니오.');
          await d.envoy('…그리 전하겠습니다.');
          await UI.anyKey('길을 막았습니다');
        }
      },
    },

    /* 군량 대여 */
    {
      id: 'dip_lend',
      pick: st => {
        const me = pClan(st);
        return st.clans.filter(c => c.alive && c.id !== me.id && (c.relation[me.id] || 30) >= 40 &&
          cities(st, c.id).some(id => st.cities[id].rice < 20000));
      },
      run: async (st, cl) => {
        const me = pClan(st);
        const cid = capital(st); if (!cid) return;
        const need = rr(8000, 30000);
        await UI.banner('군량을 꾸다');
        const d = embassy(st, cl);
        await d.letter(
          `흉년으로 창고가 비었소.\n군량 ${UI.yl(need)}석만 빌려 주시면\n가을에 갑절로 갚겠소이다.`);
        if (st.cities[cid].rice < need) {
          await d.lord('우리 창고도 넉넉지 않소.\n빌려줄 군량이 없다 전하시오.');
          await UI.anyKey(UI.rd('빌려줄 군량이 없습니다')); return;
        }
        await d.counsel('갑절로 갚겠다는 말이 지켜질지는 모르나,\n은혜를 입은 나라는 쉽게 칼을 겨누지 못합니다.');
        if (await UI.confirm(`군량 ${need}석을 빌려주겠습니까?`)) {
          st.cities[cid].rice -= need;
          cl.relation[me.id] = clamp((cl.relation[me.id] || 40) + 25, 0, 100);
          setFlag(st, 'lend_' + cl.id, st.year * 12 + st.month);
          st.debts = st.debts || {};
          st.debts[cl.id] = { amount: Math.floor(need * 1.8), due: st.year * 12 + st.month + rr(6, 12) };
          await d.lord('창고를 열어 실어 보내라.');
          await d.envoy('이 은혜는 반드시 갚겠습니다.', '머리를 숙이며');
        } else {
          cl.relation[me.id] = clamp((cl.relation[me.id] || 40) - 12, 0, 100);
          await d.lord('지금은 군량을 내줄 수 없소.');
          await UI.anyKey('청을 물리쳤습니다');
        }
      },
    },

    /* 무장 교환 */
    {
      id: 'dip_swap',
      pick: st => {
        const me = pClan(st);
        return st.clans.filter(c => c.alive && c.id !== me.id && (c.relation[me.id] || 30) >= 45 &&
          clanGens(st, c.id).length >= 3 && clanGens(st, me.id).length >= 3);
      },
      run: async (st, cl) => {
        const me = pClan(st);
        const mine = clanGens(st, me.id).filter(g => g.name !== me.ruler)
          .sort((a, b) => a.loyal - b.loyal)[0];
        const theirs = clanGens(st, cl.id).filter(g => g.name !== cl.ruler)
          .sort((a, b) => (S(b.name)[0] + S(b.name)[1]) - (S(a.name)[0] + S(a.name)[1]))[0];
        if (!mine || !theirs) return;
        await UI.banner('무장을 맞바꾸다');
        const d = embassy(st, cl);
        await d.letter(
          `${josa(UI.yl(theirs.name), '을', '를')} 보낼 터이니\n${josa(UI.yl(mine.name), '을', '를')} 내어 주시오.\n서로에게 손해는 아닐 것이오.`);
        await d.counsel(`${theirs.name}의 재주는 아깝습니다.\n다만 사람을 물건처럼 주고받으면 남은 이들의 마음이 흔들릴까 걱정입니다.`);
        if (await UI.confirm(`${mine.name} 과 ${theirs.name} 을 맞바꾸겠습니까?`)) {
          const myCity = mine.city, hisCity = theirs.city;
          join(st, theirs.name, me.id, myCity, rr(45, 70));
          join(st, mine.name, cl.id, hisCity, rr(45, 70));
          cl.relation[me.id] = clamp((cl.relation[me.id] || 40) + 10, 0, 100);
          await d.lord('좋소. 그리 합시다.');
          await UI.speech(theirs.name, '이제부터 이곳의 녹을 먹겠습니다.', `${UI.yl(theirs.name)} 합류`);
        } else { await d.lord('우리 사람은 주고받을 물건이 아니오.'); await UI.anyKey('제안을 물리쳤습니다'); }
      },
    },

    /* 사죄 사절 */
    {
      id: 'dip_sorry',
      pick: st => {
        const me = pClan(st);
        return st.clans.filter(c => c.alive && c.id !== me.id && (c.relation[me.id] || 30) < 25 &&
          cities(st, c.id).length < cities(st, me.id).length);
      },
      run: async (st, cl) => {
        const me = pClan(st);
        const gold = rr(300, 1200);
        await UI.banner('사죄의 사절');
        const d = embassy(st, cl);
        await d.letter(
          `지난 일은 아랫사람의 허물이오.\n금 ${UI.gr(gold)}을 보내니 노여움을 푸시오.`, '사죄의 글을 올리며');
        await d.counsel('먼저 머리를 숙여 온 것입니다.\n받아 주시면 한쪽 국경이 조용해집니다.');
        const cid = capital(st);
        if (cid) st.cities[cid].gold += gold;
        if (await UI.confirm('노여움을 풀겠습니까?')) {
          me.relation[cl.id] = clamp((me.relation[cl.id] || 20) + 30, 0, 100);
          cl.relation[me.id] = clamp((cl.relation[me.id] || 20) + 30, 0, 100);
          me.truce[cl.id] = 8; cl.truce[me.id] = 8;
          await d.lord('지난 일은 묻지 않겠소.');
          await d.envoy('너그러우신 처분에 감사드립니다.');
          await UI.anyKey('두 집안이 화해했습니다');
        } else {
          await d.lord('예물은 두고 가시오.\n노여움은 아직 풀리지 않았소.');
          await UI.anyKey(`금 ${UI.yl(gold)}만 받아 두었습니다`);
          cl.relation[me.id] = clamp((cl.relation[me.id] || 20) - 10, 0, 100);
        }
      },
    },
  ];

  /* ─────────────────────────────────────────────────────────────────
   *  월별 처리
   * ──────────────────────────────────────────────────────────────── */
  /* ─────────────────────────────────────────────────────────────────
   *  이벤트 등급 — 판을 얼마나 흔드는가
   *    0 무해   대화 · 칭송 · 풍경.               조건이 느슨해도 좋다
   *    1 간접   충성 · 훈련 · 민심만 움직인다.     느슨해도 좋다
   *    2 재물   금 · 군량 · 병사 · 보물 · 땅의 값
   *    3 인재   장수가 오고 가고 주인이 바뀐다.    까다로워야 한다
   *    4 생사   사람이 죽고 군주가 갈린다.         가장 까다로워야 한다
   *
   *  warm : 시나리오 시작 후 이만큼 지나야 한다 (시작 직후 대사건 방지)
   *  gap  : 같은 등급 이상의 사건 사이 최소 간격
   *  mul  : 확률에 곱하는 값
   * ──────────────────────────────────────────────────────────────── */
  const TIER = {
    0: { warm: 0,  gap: 0,  mul: 1    },
    1: { warm: 0,  gap: 0,  mul: 1    },
    2: { warm: 2,  gap: 0,  mul: 1    },
    3: { warm: 8,  gap: 5,  mul: 0.8  },
    4: { warm: 12, gap: 15, mul: 0.65 },
  };
  /* 이 사건이 지금 터져도 되는 판인가 — 개별 cond 와 별개로 걸리는 자물쇠 */
  function tierOk(st, ev) {
    const t = TIER[ev.tier === undefined ? 2 : ev.tier];
    /* 시나리오의 대표 사건(시작에서 두 해 안쪽의 정사)은 시작 유예를 받지 않는다 — 208 년 판의 적벽이 제때 서도록 */
    if (elapsed(st) < t.warm && !eraDue(st, ev)) return false;
    if (t.gap) {
      /* 대표 사건은 그 달이 오면 무거운 사건 사이의 간격을 반으로 — 형주 항복(208.9) 석 달 뒤의 적벽(208.12)처럼 정사에서도 붙어 일어난 일들 */
      const gap = eraDue(st, ev) ? Math.ceil(t.gap / 2) : t.gap, m = mem(st);
      for (const lv of Object.keys(m.tier)) {
        if (+lv < (ev.tier || 0)) continue;
        if (now(st) - m.tier[lv] < gap) return false;
      }
    }
    return true;
  }

  async function monthly(st, lines) {
    if (st.gameOver) return;
    bookkeep(st);
    await lifecycle(st, lines);
    if (st.gameOver) return;

    /* 사서 이벤트 : 한 달에 최대 두 건, 판을 흔드는 사건은 한 건 */
    let fired = 0, heavy = 0;
    for (const ev of storyList()) {
      if (fired >= 2) break;
      const tier = ev.tier === undefined ? 2 : ev.tier;
      if (tier >= 3 && heavy) continue;
      if (!ev.repeat && flag(st, ev.id)) continue;
      if (ev.repeat && since(st, ev.id) >= 0 && since(st, ev.id) < (ev.cool || 12)) continue;
      if (!eraOk(st, ev)) continue;            // 고른 시나리오보다 앞선 역사 — 이 판에서는 이미 지난 일
      if (!ev.repeat && closeIfDue(st, ev)) continue;   // 때가 지났거나 판이 갈라져 닫힌 사건
      if (!tierOk(st, ev)) continue;
      let ok = false;
      try { ok = ev.cond(st); } catch (e) { ok = false; }
      if (!ok) continue;
      let ch = typeof ev.chance === 'function' ? ev.chance(st) : (ev.chance === undefined ? 1 : ev.chance);
      /* 대표 사건이 정사의 그때를 넘겼으면 조금 서두른다 */
      /* 대표 사건 — 정사의 그 달이 지나면 확률 두 배, 석 달이 지나도록 조건이 서 있으면 반드시
       *  (삼국지 14 «장안 천도»: 호뢰관이 떨어지면 곧, 아니어도 반년 안에 — 조건 또는 기한) */
      if (eraNear(st, ev)) { const at = atOf(ev)[0] * 12 + atOf(ev)[1]; if (now(st) >= at + 3) ch = 1; else if (now(st) >= at) ch = Math.min(1, ch * 2); }
      if (Math.random() > ch * TIER[tier].mul) continue;
      setFlag(st, ev.id);
      mem(st).tier[tier] = now(st);
      (st.hist || (st.hist = [])).push([st.year, st.month, ev.title || ev.id]);
      try { await Stages.play(ev, st, lines); } catch (e) { /* 한 이벤트의 실패가 진행을 막지 않는다 */ }
      fired++;
      if (tier >= 3) heavy++;
      /* 큰 사건 뒤의 쉼 — L4D 의 Relax(절정 뒤 위협을 줄여 숨을 돌리게): 자잘한 임의 사건만 두세 달 쉰다.
       *  사서 · 대표 사건은 막지 않는다(L4D 의 보스가 쉼을 무시하듯), 세기는 그대로 두고 빈도만 */
      if (tier >= 3) { const r = mem(st).rnd || (mem(st).rnd = { quiet: -1, last: {} }); r.quiet = Math.max(r.quiet, now(st) + (tier >= 4 ? 3 : 2)); }
      if (st.gameOver) return;
    }
    if (st.gameOver) return;

    /* 외교 : 확률적으로 하나 — 사서 사건이 선 달에는 사자가 다음 달로 미룬다(한 달에 화면을 끊는 일이 몰리지 않게) */
    let diplo = false;
    if (!fired && cities(st, pc(st)).length && Math.random() < 0.3) {
      const bag = [];
      for (const d of DIPLO) {
        let list = [];
        try { list = d.pick(st) || []; } catch (e) { list = []; }
        list.forEach(cl => bag.push([d, cl]));
      }
      if (bag.length) {
        const [d, cl] = bag[rnd(bag.length)];
        (st.hist || (st.hist = [])).push([st.year, st.month, `${cl.ruler} 군의 사자가 오다`]);
        diplo = true;
        try { await Stages.play(d, st, cl); } catch (e) { /* 사자 하나가 넘어져도 진행 */ }
      }
    }
    if (st.gameOver) return;

    /* 빌려준 군량 회수 */
    if (st.debts) {
      Object.keys(st.debts).forEach(k => {
        const d = st.debts[k];
        if (now(st) < d.due) return;
        delete st.debts[k];
        const cl = st.clans[k];
        const cid = capital(st);
        if (!cl || !cl.alive || !cid) { lines.push(`빌려준 군량을 돌려받지 못했습니다`); return; }
        if (Math.random() < 0.75) {
          st.cities[cid].rice += d.amount;
          lines.push(`${UI.gr(cl.ruler)}가 빌린 군량 ${UI.yl(d.amount)}석을 갚았습니다`);
        } else {
          cl.relation[pc(st)] = clamp((cl.relation[pc(st)] || 40) - 20, 0, 100);
          lines.push(`${UI.rd(cl.ruler)}가 빌린 군량을 끝내 갚지 않았습니다`);
        }
      });
    }

    /* 의형제 · 친분이 저절로 깊어지고 옅어진다 */
    driftBonds(st);

    /* 임의 사건(자잘한 일 · 사람 사이의 일) — 흐름을 끊지 않게 (2026-12-30 잰 값: 한 해 7.9 번 → 3~4 번)
     *  ▸ 한 달에 한 건까지 · 사서 사건이나 사자가 온 달에는 쉰다
     *  ▸ 한 건이 지나가면 한두 달은 조용하다(RimWorld 의 «쉼» 처럼)
     *  ▸ 같은 일은 세 해 안에 되풀이되지 않는다 */
    const m = mem(st), rest = m.rnd || (m.rnd = { quiet: -1, last: {} });
    if (fired || diplo || now(st) < rest.quiet || Math.random() >= RND.chance) return;
    const bag = [];
    randomList().forEach(e => {
      if (now(st) - (rest.last[e.id] === undefined ? -999 : rest.last[e.id]) < RND.same) return;
      for (let i = 0; i < (e.w || 2); i++) bag.push(e);
    });
    if (!bag.length) return;
    const e = bag[rnd(bag.length)];
    if (e.cond) { let ok = false; try { ok = e.cond(st); } catch (err) { ok = false; } if (!ok) return; }
    rest.last[e.id] = now(st);
    rest.quiet = now(st) + rr(RND.rest[0], RND.rest[1]);
    try { await Stages.play(e, st, lines); } catch (err) { /* 사건 하나가 실패해도 진행 */ }
  }
  /* 임의 사건의 박자 — chance: 쉬지 않는 달에 하나 굴릴 확률 · rest: 한 건 뒤 조용한 달 · same: 같은 일 사이 최소 달 */
  const RND = { chance: 0.55, rest: [1, 2], same: 36 };

  /* 같은 성에서 어깨를 맞대면 정이 붙고, 떨어져 지내면 옅어진다.
     정이 깊은 둘은 서로의 충성을 붙들어 준다 — 장수 보유에는 손대지 않는다. */
  function driftBonds(st) {
    const m = mem(st);
    Object.keys(m.bond).forEach(k => {
      const [a, b] = k.split('|');
      if (!alive(st, a) || !alive(st, b)) { return; }
      if (together(st, a, b)) {
        m.bond[k] = clamp(m.bond[k] + 1, 0, 100);
        if (m.bond[k] >= 40) {
          const ga = st.gens[a], gb = st.gens[b];
          const lift = m.bond[k] >= 70 ? 2 : 1;
          if (ga.clan >= 0) ga.loyal = clamp(ga.loyal + lift, 0, 100);
          if (gb.clan >= 0) gb.loyal = clamp(gb.loyal + lift, 0, 100);
        }
      } else if (st.gens[a].clan !== st.gens[b].clan) {
        m.bond[k] = clamp(m.bond[k] - 1, 0, 100);
      }
    });
  }

  /* 컴퓨터 판 짝 — 플레이어만 서는 사서 사건(ev.ai)을 컴퓨터 세력도 같은 때의 창에서 겪는다.
   *  TW3K 의 _pc / _npc 짝(컴퓨터 유비는 liu_zhuge_liang_npc 로 제갈량을 얻는다), Victoria 3 저널은 컴퓨터 나라도 겪는다,
   *  Stellaris 의 «플레이어에게 안 보이는 상황» 에서 왔다.
   *  ev.ai = { who: 군주 이름(들) · 없으면 누구든, cond(st, cl), chance(달마다, 기본 .25), apply(st, cl), line(st, cl) }
   *  때의 문은 플레이어 판과 같다(eraOk · 유통기한, 정사의 달 한 달 앞부터). 서면 같은 깃발을 세워 뒤따르는 사건이
   *  컴퓨터 판에서도 이어지고(출사표 → 읍참마속 · 조운의 기곡), 누가 했는지 mem.by 에 남긴다. 화면은 끊지 않고 보고 한 줄. 한 달에 하나 */
  function aiPairs(st, lines) {
    for (const ev of storyList()) {
      const A = ev.ai;
      if (!A || ev.repeat || flag(st, ev.id)) continue;
      if (!eraOk(st, ev) || closeIfDue(st, ev)) continue;
      const a = atOf(ev); if (a && now(st) < a[0] * 12 + a[1] - 1) continue;
      const who = A.who ? [].concat(A.who) : null;
      const cl = st.clans.find(c => {
        if (!c.alive || c.id === pc(st) || (who && !who.includes(c.ruler))) return false;
        try { return !A.cond || A.cond(st, c); } catch (e) { return false; }
      });
      if (!cl || Math.random() > (A.chance === undefined ? 0.25 : A.chance)) continue;
      setFlag(st, ev.id);
      (mem(st).by || (mem(st).by = {}))[ev.id] = cl.id;
      (st.hist || (st.hist = [])).push([st.year, st.month, `${cl.ruler} — ${ev.title || ev.id}`]);
      try { if (A.apply) A.apply(st, cl); } catch (e) { /* 짝 하나가 넘어져도 진행 */ }
      try { const t = A.line && A.line(st, cl); if (t) lines.push(t); } catch (e) { /* 보고 한 줄 */ }
      return;
    }
  }

  /* AI 세력의 사서 진행 (플레이어가 유비가 아닐 때도 세상은 돈다) */
  function aiHistory(st, lines) {
    aiPairs(st, lines);
    /* 방통 — 유비가 있으면 봉추(story.js bongchu 의 ai)가 맡는다. 유비가 없는 판에서만 손씨가 가끔(정사: 주유의 공조) */
    const sun = st.clans.find(c => c.alive && ['손권', '손책'].includes(c.ruler) && c.id !== pc(st));
    if (sun && st.year >= 208 && !clanByRuler(st, '유비') && isFree(st, '방통') && Math.random() < 0.03) {
      const cs = cities(st, sun.id);
      if (cs.length) { join(st, '방통', sun.id, cs[0], 70); }
    }
    /* 인재 천거 — 컴퓨터 세력도 같은 사연이 맞으면 가끔 (js/talent.js) */
    if (typeof talentAI === 'function') talentAI(st, lines);
  }

  const api = {
    flag, setFlag, since, clanOf, isFree, alive, pc, pClan, pRuler, cities, capital,
    clanByRuler, clanGens, join, leave, S, cname, rr, rnd, clamp, scenes, talk, chief, josa, grant,
    adjacentTo, anyCityOf, notify, deathMonth, clanColor,
    /* 조건을 까다롭게 쓰기 위한 것들 */
    mem, elapsed, startYear, clanAny, ownerOf, everHeld, peakOf, tookFrom, sinceFell, beatSince,
    troopsOf, broken, declined, serves, cityOf, together, gone, captive,
    bondOf, addBond, bondsOf,
    /* 지난 일 · 이 판의 싸움 — 대사가 시나리오와 이 판의 흐름을 따라가게 */
    past, ago, aiDue, aiSiege, aiPressed, deathAt, lived, warLog, warOf, now, PAST, startAt, AT, atOf, eraOk, eraNear, eraDue,
    /* 소식의 거리 — 남의 일을 창 · 보고 한 줄 · 기록만으로 가른다 */
    relOf, logOnly, showOf,
  };

  return {
    monthly, aiHistory, lifecycle, bookkeep, tierOk, TIER, warLog, UNTIL, closed, relOf, showOf, quietRun,
    get STORY() { return storyList(); }, get RANDOM_ALL() { return randomList(); },
    DIPLO, RANDOM, join, leave, clanColor, api,
  };
})();
