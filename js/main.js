/* =========================================================================
 *  진행 흐름 — 타이틀 → 시나리오 → 군주 → 난이도 → 본편
 *
 *  고르는 화면은 왼쪽에 목록, 오른쪽 아래에 설명을 두고 가운데는 지도를 비운다.
 *  시나리오를 고르는 동안 뒤의 지도가 그 해의 판도로, 군주를 고르는 동안
 *  그 군주의 본거지로 바뀐다 — 지도를 보면서 고른다.
 * ========================================================================= */
(async function main() {
  /* 앱 껍데기 안이면 네이티브 저장소에서 기록을 되살린 뒤 시작한다 (app/native.js). 웹에서는 없다 */
  if (window.__storeReady) await window.__storeReady;

  const $ = UI.$;
  UI.fit();

  /* 폰트가 준비되면 캔버스 글자도 도트로 찍힌다 */
  try { await document.fonts.ready; } catch (e) { /* noop */ }
  /* 준비된 인물 삽화가 있으면 먼저 읽어 둔다 */
  try { await Portrait.preload(); } catch (e) { /* noop */ }

  /* 배경 지도(타이틀용) */
  const dummy = {
    seasonIdx: 0, blink: true, cursorCity: null, marchArrow: null,
    clans: [], cities: {},
  };
  CITIES.forEach(c => { dummy.cities[c.id] = { clan: -1, gens: [] }; });
  GameMap.draw($('#map'), dummy);

  /* 개발용 빠른 시작 :  index.html?dev=1&scen=1&clan=0
     자동 조작 스모크 테스트 :  &keys=5,1,Enter,Enter&kdelay=300 */
  const q = new URLSearchParams(location.search);
  /* 봉화의 불티 — 타이틀이 보일 때만 돈다 */
  (function titleEmbers() {
    const t = $('#title'), c = t && t.querySelector('canvas.tmotes');
    if (!c) return;
    const g = c.getContext('2d'), W = c.width, H = c.height, R = Math.random, ms = [];
    const spawn = seed => {
      const left = R() < .5;
      return { x: left ? R() * W * .45 : W * .55 + R() * W * .45, y: seed ? H * (.35 + R() * .65) : H + 6,
        vx: (R() - .5) * 10, vy: -(14 + R() * 26), w: .6 + R(), p: R() * 6.3, r: .7 + R() * 1.5,
        life: 7 + R() * 7, t: seed ? R() * 6 : 0, hue: 140 + (R() * 50 | 0) };
    };
    for (let i = 0; i < 34; i++) ms.push(spawn(true));
    let last = 0;
    const loop = now => {
      if (t.classList.contains('hidden')) { last = 0; setTimeout(() => requestAnimationFrame(loop), 400); return; }
      const dt = last ? Math.min(.05, (now - last) / 1000) : .016; last = now;
      g.clearRect(0, 0, W, H);
      g.globalCompositeOperation = 'lighter';
      for (let i = 0; i < ms.length; i++) {
        const m = ms[i];
        m.t += dt; m.x += (m.vx + Math.sin(m.t * m.w + m.p) * 12) * dt; m.y += m.vy * dt;
        const life = m.t / m.life;
        if (life >= 1 || m.y < -10) { ms[i] = spawn(false); continue; }
        const a = Math.sin(life * Math.PI) * (.55 + .35 * Math.sin(m.t * 7 + m.p));
        const gr = g.createRadialGradient(m.x, m.y, 0, m.x, m.y, m.r * 3.2);
        gr.addColorStop(0, `rgba(255, ${m.hue}, 70, ${a})`); gr.addColorStop(1, 'rgba(255, 120, 40, 0)');
        g.fillStyle = gr; g.fillRect(m.x - m.r * 3.2, m.y - m.r * 3.2, m.r * 6.4, m.r * 6.4);
      }
      g.globalCompositeOperation = 'source-over';
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  })();
  if (q.get('keys')) {
    const seq = q.get('keys').split(',');
    let i = 0;
    const iv = setInterval(() => {
      if (i >= seq.length) return clearInterval(iv);
      const k = seq[i++];
      window.dispatchEvent(new KeyboardEvent('keydown', { key: k === 'Space' ? ' ' : k }));
    }, +(q.get('kdelay') || 260));
  }
  const begin = st => {
    Render.bind(st); UI.chrome(true); UI.date(st); UI.market(st.market); UI.cmdbar(-1);
  };
  if (q.get('dev') === 'select') {
    $('#title').classList.add('hidden');
    if (await setupScreen(+(q.get('scen') || 0))) await Game.loop();
  } else if (q.get('dev')) {
    $('#title').classList.add('hidden');
    const st = Game.newGame(+(q.get('scen') || 0), +(q.get('clan') || 0), q.get('diff') !== null ? +q.get('diff') : undefined);
    /* 시작 컷씬 미리보기 :  &opening=1 */
    if (q.get('opening')) { begin(st); UI.face(st.clans[st.playerClan].ruler, true); await Openings.play(st); }
    /* 이벤트 미리보기 :  &event=samgo  /  &bio=제갈량 */
    if (q.get('event')) {
      begin(st);
      const ev = Events.STORY.find(e => e.id === q.get('event'));
      if (ev) { const lines = []; await Stages.play(ev, st, lines); if (lines.length) UI.msg(lines.join(' · ')); }
    }
    /* 사람 사이의 일 미리보기 :  &human=sworn  (all 이면 조건이 맞는 것을 모두) */
    if (q.get('human')) {
      begin(st);
      Events.bookkeep(st);
      const want = q.get('human');
      const list = HUMAN_EVENTS.filter(e => want === 'all' || e.id === want);
      const lines = [];
      for (const e of list) {
        let ok = true;
        try { ok = e.cond ? e.cond(st) : true; } catch (x) { ok = false; }
        if (!ok) { lines.push(`${e.id} — 조건 불충족`); continue; }
        try { await Stages.play(e, st, lines); } catch (x) { lines.push(`${e.id} — 오류 ${x.message}`); }
      }
      if (lines.length) UI.msg(lines.join(' · '));
    }
    if (q.get('diplo')) {
      begin(st);
      const d = Events.DIPLO.find(e => e.id === q.get('diplo'));
      const list = d ? d.pick(st) : [];
      if (d && list.length) await Stages.play(d, st, list[0]);
      else UI.msg(UI.rd('조건에 맞는 세력이 없습니다'));
    }
    if (q.get('bio')) {
      begin(st);
      await UI.bio(q.get('bio'), '열전 미리보기');
    }
    /* 전투 미리보기 :  &battle=<도시 번호>  — 내 첫 도시의 무장들이 그 도시를 친다 (결과는 버린다) */
    if (q.get('battle')) {
      begin(st);
      const W = ['기마', '보병', '노궁', '강노'];
      const from = Game.clanCities(st.playerClan)[0], to = +q.get('battle');
      const c = st.cities[from], d = st.cities[to];
      const units = (cc, n) => cc.gens.slice(0, n).map((nm, k) => ({ name: nm, troops: 3000 + k * 400, weapon: W[k % 4], train: 70 }));
      const defUnits = units(d, 5);
      if (!defUnits.length) defUnits.push({ name: null, troops: 4000, weapon: '보병', train: 50, faceless: true });
      /* &rice=<날 수> 공격측 군량(기본 15일분) · &side=D 수비로 · &side=none 관전(컴퓨터끼리) */
      const atkUnits = units(c, 5), days = +q.get('rice') || 15;
      const side = q.get('side') === 'D' ? 'D' : q.get('side') === 'none' ? null : 'A';
      const res = await Battle.run(st, {
        atkClan: st.playerClan, defClan: d.clan, fromCity: from, toCity: to,
        atkUnits, defUnits, playerSide: side,
        atkRice: Math.ceil(atkUnits.reduce((t, u) => t + u.troops, 0) / 25) * days, defRice: d.rice, defGov: d.governor,
      });
      window.__battle = res;
    }
    begin(st);
    UI.face(st.clans[st.playerClan].ruler, true);
    UI.cityPane(st, Game.clanCities(st.playerClan)[0]);
    await Game.loop();
  }

  while (true) {
    await titleScreen();
    const started = await setupScreen();
    if (!started) continue;
    const r = await Game.loop();
    if (r === 'win' || r === 'lose' || r === 'end') await endScreen(r);
    resetScreens();
  }

  /* ── 타이틀 ─────────────────────────────────────────────────────── */
  async function titleScreen() {
    UI.chrome(false);
    Render.bind(dummy);
    $('#title').classList.remove('hidden');
    $('#titleresult').classList.add('hidden');
    $('#titlehint').textContent = UI.TOUCH ? '눌러서 시작' : '시작하려면 아무 키나 누르세요';
    window.dispatchEvent(new Event('tk:ready'));               /* 앱: 시작 화면을 걷는다 (app/native.js ③) */
    await UI.nextInput();
    $('#title').classList.add('hidden');
  }

  /* ── 공용 — 왼쪽 목록 + 오른쪽 아래 설명 ──────────────────────────── */
  function sideLayout(listHead) {
    const wrap = document.createElement('div');
    wrap.style.cssText = 'position:absolute;inset:0';
    wrap.innerHTML = `<div class="side-scrim"></div>
      <div class="card pick-l"><div class="mhd">${listHead}</div><div class="sc"></div></div>
      <div class="card pick-r"></div>`;
    $('#center').appendChild(wrap);
    return { wrap, list: wrap.querySelector('.pick-l .sc'), detail: wrap.querySelector('.pick-r') };
  }
  function keepInView(list) { const s = list.querySelector('.sel'); if (s) s.scrollIntoView({ block: 'nearest' }); }

  /* ── 시나리오 ───────────────────────────────────────────────────── */
  async function scenarioScreen() {
    const order = SCENARIOS.map((s, i) => i).sort((a, b) => SCENARIOS[a].year - SCENARIOS[b].year);
    const entries = [...order, 'load'];
    const { wrap, list, detail } = sideLayout(`<div><div class="t">시나리오</div><div class="s">어느 해에서 천하를 시작합니까</div></div>`);
    let sel = 0;
    list.innerHTML = entries.map((si, k) => si === 'load'
      ? `<div class="scen-it load" data-k="${k}"><span class="y">${UI.ico('scroll')}</span><span class="tt">기록 불러오기</span></div>`
      : `<div class="scen-it" data-k="${k}"><span class="y">${SCENARIOS[si].year}</span><span class="tt">${SCENARIOS[si].title}</span>
          <span class="n">${SCENARIOS[si].clans.length}세력</span></div>`).join('');
    const show = () => {
      list.querySelectorAll('.scen-it').forEach(e => e.classList.toggle('sel', +e.dataset.k === sel));
      keepInView(list);
      const si = entries[sel];
      if (si === 'load') {
        Render.bind(dummy);
        const n = [0, 1, 2].filter(i => { try { return !!localStorage.getItem('sgk3_save' + i); } catch (e) { return false; } }).length;
        detail.innerHTML = `<div class="scen-dt"><div class="yr">記錄</div><div class="tt">기록 불러오기</div>
          <div class="ds">저장해 둔 판으로 돌아갑니다. 저장 칸 세 개 가운데 ${n}개에 기록이 있습니다.</div>
          <div class="ft"><span class="hint"><b class="kbd">↑</b><b class="kbd">↓</b> 고르기</span>
            <button class="btn primary" data-key="Enter">${UI.ico('book')}불러오기 <span class="kbd">Enter</span></button></div></div>`;
        return;
      }
      const sc = SCENARIOS[si];
      const st = Game.newGame(si, 0);
      st.cursorCity = null;
      Render.bind(st);
      detail.innerHTML = `<div class="scen-dt">
        <div class="yr">${sc.year}년 ${sc.month}월</div><div class="tt">${sc.title}</div>
        <div class="ds">${sc.desc}</div>
        <div class="cl">${sc.clans.map(([ruler], i) =>
          `<span>${UI.crest(ruler, CLAN_COLORS[i % CLAN_COLORS.length])}${ruler}</span>`).join('')}</div>
        <div class="ft"><span class="hint">${UI.TOUCH ? '목록을 한 번 더 눌러도 시작합니다' : '<b class="kbd">↑</b><b class="kbd">↓</b> 고르기 · 지도에 그 해의 판도가 보입니다'}</span>
          <button class="btn primary" data-key="Enter">이 시대로 ${UI.ico('right')} <span class="kbd">Enter</span></button></div></div>`;
    };
    show();
    try {
      while (true) {
        const ev = UI.asKey(await UI.nextInput(), detail);
        if (ev.t === 'click') {
          const it = ev.target.closest && ev.target.closest('.scen-it');
          if (it) { const k = +it.dataset.k; if (k === sel) return entries[sel]; sel = k; show(); }
          continue;
        }
        const k = ev.k;
        if (['ArrowDown', 'j'].includes(k)) { sel = (sel + 1) % entries.length; show(); }
        else if (['ArrowUp', 'k'].includes(k)) { sel = (sel + entries.length - 1) % entries.length; show(); }
        else if (UI.isOk(ev)) return entries[sel];
      }
    } finally { wrap.remove(); }
  }

  /* ── 군주 ───────────────────────────────────────────────────────── */
  async function rulerScreen(st) {
    const clans = st.clans;
    const seatOf = i => {
      const cs = Game.clanCities(i);
      return cs.find(id => st.cities[id].gens.includes(clans[i].ruler)) || cs[0] || null;
    };
    const sc = SCENARIOS[st.scen];
    const { wrap, list, detail } = sideLayout(`<div><div class="t">군주</div><div class="s">${sc.year}년 ${sc.title} · ${clans.length}세력</div></div>`);
    let sel = 0, buf = '';
    list.innerHTML = clans.map((cl, i) => {
      const seat = seatOf(i);
      return `<div class="rl-it" data-i="${i}"><span class="no">${i + 1}</span>${UI.faceSlot(cl.ruler, true)}
        <div class="t"><b>${cl.ruler}</b><small>${seat ? CITIES[seat - 1].name : '－'} · ${Game.clanCities(i).length}성 · ${Game.clanGens(i).length}장</small></div>
        ${UI.crestOfClan(cl)}</div>`;
    }).join('');
    UI.fillFaces(list, 'soft');
    const show = () => {
      list.querySelectorAll('.rl-it').forEach(e => e.classList.toggle('sel', +e.dataset.i === sel));
      keepInView(list);
      const cl = clans[sel];
      const cs = Game.clanCities(sel), gs = Game.clanGens(sel);
      const seat = seatOf(sel);
      st.cursorCity = seat;
      Render.now();
      const troops = cs.reduce((s, id) => s + st.cities[id].troops, 0);
      const top = gs.filter(g => g.name !== cl.ruler)
        .sort((a, b) => (Game.S(b.name)[0] + Game.S(b.name)[1] + Game.S(b.name)[2]) - (Game.S(a.name)[0] + Game.S(a.name)[1] + Game.S(a.name)[2]))
        .slice(0, 7).map(g => g.name);
      const hz = (typeof HANJA !== 'undefined' && HANJA[cl.ruler]) || '';
      const s = Game.S(cl.ruler);
      detail.innerHTML = `<div class="rl-dt">${UI.faceSlot(cl.ruler, true)}
        <div class="b">
          <div class="nm">${UI.crestOfClan(cl, 'lg')}<b>${cl.ruler}</b><span class="hz">${hz}</span></div>
          <div class="kv">
            <span class="chip">${UI.ico('castle')}본거지 <b>${seat ? CITIES[seat - 1].name : '－'}</b></span>
            <span class="chip">도시 <b>${cs.length}</b></span><span class="chip">장수 <b>${gs.length}</b></span>
            <span class="chip">${UI.ico('helmet')}병사 <b>${UI.fmt(troops)}</b></span>
            <span class="chip">무력 <b>${s[0]}</b> · 지력 <b>${s[1]}</b> · 정치 <b>${s[2]}</b> · 매력 <b>${s[3]}</b></span>
          </div>
          <div class="gn">${top.length ? `휘하 — <b>${top.join(' · ')}</b>${gs.length - 1 > top.length ? ` 외 ${gs.length - 1 - top.length}명` : ''}` : '휘하에 장수가 없습니다'}</div>
          <div class="ft"><span class="hint">${UI.TOUCH ? '' : '<b class="kbd">↑</b><b class="kbd">↓</b> · 번호로도'}</span>
            <button class="btn" data-key="Escape">${UI.ico('left')}뒤로</button>
            <button class="btn primary" data-key="Enter">이 군주로 ${UI.ico('right')} <span class="kbd">Enter</span></button></div>
        </div></div>`;
      UI.fillFaces(detail);
    };
    show();
    try {
      while (true) {
        const ev = UI.asKey(await UI.nextInput(), detail);
        if (ev.t === 'click') {
          const it = ev.target.closest && ev.target.closest('.rl-it');
          if (it) { const i = +it.dataset.i; if (i === sel) return sel; sel = i; show(); }
          continue;
        }
        const k = ev.k;
        if (/^[0-9]$/.test(k)) {
          buf += k;
          const v = +buf;
          if (v >= 1 && v <= clans.length) { sel = v - 1; show(); }
          if (buf.length >= 2 || v * 10 > clans.length) buf = '';
        } else if (['ArrowDown', 'j'].includes(k)) { sel = (sel + 1) % clans.length; show(); }
        else if (['ArrowUp', 'k'].includes(k)) { sel = (sel + clans.length - 1) % clans.length; show(); }
        else if (UI.isOk(ev)) return sel;
        else if (UI.isCancel(ev)) return null;
      }
    } finally { wrap.remove(); st.cursorCity = null; }
  }

  /* ── 난이도 ─────────────────────────────────────────────────────── */
  async function difficultyScreen() {
    let sel = DIFF_DEFAULT;
    const { wrap, el } = UI.modal('diff', `
      <div class="mhd"><div><div class="t">난이도</div><div class="s">타 세력이 얼마나 사납게 나오는가</div></div>
        <span class="sp"></span><button class="btn ghost icon" data-key="Escape">${UI.ico('x')}</button></div>
      <div class="cards">${DIFFICULTY.map((d, i) => `<div class="dc" data-i="${i}">
        ${i === DIFF_DEFAULT ? '<span class="rec">권장</span>' : ''}
        <div class="lv">${DIFFICULTY.map((x, j) => `<i class="${j <= i ? 'on' : ''}"></i>`).join('')}</div>
        <div class="k">${d.key}</div><div class="d">${d.desc}</div></div>`).join('')}</div>
      <div class="mft"><span class="hint">${UI.TOUCH ? '세기를 골라 «천하로»' : '<b>←→</b> 고르기 · <b>Enter</b> 시작 · <b>Esc</b> 군주로'}</span>
        <button class="btn" data-key="Escape">${UI.ico('left')}뒤로</button>
        <button class="btn primary" data-key="Enter">천하로 ${UI.ico('right')} <span class="kbd">Enter</span></button></div>`);
    const show = () => el.querySelectorAll('.dc').forEach(c => c.classList.toggle('sel', +c.dataset.i === sel));
    show();
    try {
      while (true) {
        const ev = UI.asKey(await UI.nextInput(), el);
        if (ev.t === 'click') {
          const c = ev.target.closest && ev.target.closest('.dc');
          if (c && el.contains(c)) { const i = +c.dataset.i; if (i === sel) return sel; sel = i; show(); }
          else if (!el.contains(ev.target)) return null;
          continue;
        }
        const k = ev.k;
        if (['ArrowRight', 'ArrowDown', 'l', 'j'].includes(k)) { sel = (sel + 1) % DIFFICULTY.length; show(); }
        else if (['ArrowLeft', 'ArrowUp', 'h', 'k'].includes(k)) { sel = (sel + DIFFICULTY.length - 1) % DIFFICULTY.length; show(); }
        else if (/^[1-4]$/.test(k)) { sel = +k - 1; show(); }
        else if (UI.isOk(ev)) return sel;
        else if (UI.isCancel(ev)) return null;
      }
    } finally { wrap.remove(); }
  }

  /* ── 시나리오 · 군주 선택 ───────────────────────────────────────── */
  async function setupScreen(preset) {
    UI.chrome(false);
    while (true) {
      let si = preset;
      if (si === undefined) {
        si = await scenarioScreen();
        if (si === 'load') { if (await loadGame()) return true; continue; }
      }
      const st = Game.newGame(si, 0);
      Render.bind(st);
      while (true) {
        const chosen = await rulerScreen(st);
        if (chosen === null) break;                        /* 시나리오로 돌아간다 */

        /* 난이도 — 타 세력이 얼마나 사납게 나오는가 */
        const dq = q.get('diff');
        let di = dq !== null ? Math.max(0, Math.min(DIFFICULTY.length - 1, +dq || 0)) : await difficultyScreen();
        if (di === null) continue;                         /* 군주로 돌아간다 */

        /* 플레이어 지정 */
        const cl = st.clans[chosen];
        Game.newGame(si, chosen, di);
        const nst = Game.get();
        begin(nst);
        UI.face(cl.ruler, true);
        /* 시작 컷씬 — 그 해의 천하(서막) · 그 군주의 막 (js/openings.js) */
        if (typeof Openings !== 'undefined') await Openings.play(nst);
        else await UI.speech(cl.ruler, `${UI.yl(nst.year + '년 ' + SEASONS[nst.seasonIdx])}.\n천하는 지금부터 우리의 것이다!`, `${cl.ruler} 군 출발`);
        return true;
      }
      if (preset !== undefined) return false;
    }
  }

  async function loadGame() {
    const read = i => { try { return localStorage.getItem('sgk3_save' + i); } catch (e) { return null; } };
    const slots = [0, 1, 2].map(i => {
      const raw = read(i);
      if (!raw) return { ok: false, t: '비어 있음', s: '' };
      try {
        const s = JSON.parse(raw);
        const dk = (DIFFICULTY[s.diff === undefined ? DIFF_DEFAULT : s.diff] || {}).key || '';
        const cl = s.clans[s.playerClan];
        const n = Object.values(s.cities).filter(c => c.clan === s.playerClan).length;
        return { ok: true, t: `${cl.ruler} 군 · ${s.year}년 ${s.month}월`, s: `${SCENARIOS[s.scen] ? SCENARIOS[s.scen].title + ' · ' : ''}${n}성 · ${dk}`, cl };
      } catch (e) { return { ok: false, t: '손상된 기록', s: '' }; }
    });
    let sel = Math.max(0, slots.findIndex(x => x.ok));
    const { wrap, el } = UI.modal('slots', `
      <div class="mhd">${UI.ico('book')}<div class="t">기록 불러오기</div><span class="sp"></span>
        <button class="btn ghost icon" data-key="Escape">${UI.ico('x')}</button></div>
      <div class="ls">${slots.map((x, i) => `<div class="sl ${x.ok ? '' : 'dis'}" data-i="${i}"><span class="no">${i + 1}</span>
        ${x.cl ? UI.crestOfClan(x.cl) : ''}<div class="t"><b>${x.t}</b><small>${x.s}</small></div></div>`).join('')}</div>
      <div class="mft"><span class="hint"><b>↑↓</b> 고르기 · <b>Enter</b> 불러오기</span>
        <button class="btn" data-key="Escape">닫기</button>
        <button class="btn primary" data-key="Enter">불러오기 <span class="kbd">Enter</span></button></div>`);
    const show = () => el.querySelectorAll('.sl').forEach(e => e.classList.toggle('sel', +e.dataset.i === sel));
    show();
    let pick = null;
    try {
      while (pick === null) {
        const ev = UI.asKey(await UI.nextInput(), el);
        if (ev.t === 'click') {
          const s = ev.target.closest && ev.target.closest('.sl');
          if (s && el.contains(s)) { const i = +s.dataset.i; if (!slots[i].ok) continue; if (i === sel) pick = i; else { sel = i; show(); } }
          else if (!el.contains(ev.target)) return false;
          continue;
        }
        const k = ev.k;
        if (['ArrowDown', 'j'].includes(k)) { sel = (sel + 1) % 3; show(); }
        else if (['ArrowUp', 'k'].includes(k)) { sel = (sel + 2) % 3; show(); }
        else if (/^[1-3]$/.test(k) && slots[+k - 1].ok) pick = +k - 1;
        else if (UI.isOk(ev)) { if (slots[sel].ok) pick = sel; }
        else if (UI.isCancel(ev)) return false;
      }
    } finally { wrap.remove(); }
    const s = JSON.parse(read(pick));
    Game.set(s);
    begin(s);
    UI.face(s.clans[s.playerClan].ruler, true);
    await UI.anyKey('기록을 불러왔습니다');
    return true;
  }

  async function endScreen(r) {
    const st = Game.get();
    const p = st.clans[st.playerClan];
    UI.chrome(false);
    $('#title').classList.remove('hidden');
    const res = $('#titleresult');
    res.classList.remove('hidden');
    res.textContent = r === 'win'
      ? `${p.ruler} — 천하통일 (${st.year}년)`
      : r === 'lose' ? `${p.ruler} 군 멸망 (${st.year}년)` : '게임을 마쳤습니다';
    $('#titlehint').textContent = '처음으로';
    await UI.nextInput();
    res.classList.add('hidden');
    $('#title').classList.add('hidden');
  }

  function resetScreens() {
    $('#citypane').classList.add('hidden');
    $('#warscreen').classList.remove('on');
    UI.msg('');
  }
})();
