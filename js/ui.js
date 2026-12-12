/* =========================================================================
 *  UI 레이어 — HUD · 도시 카드 · 명령 레일 · 대화창 · 메뉴 · 고르기 (Promise 기반)
 *
 *  게임 로직은 이 파일의 함수 이름과 돌려주는 값만 안다. 그 약속은 원작 문법
 *  시절 그대로 지키고, 화면에 어떻게 보이는지만 바꿨다.
 *    menu → 인덱스 | null      pickNum → 수 | null        pickCity → 도시 id | null
 *    pickGeneral → 이름 | 이름[] | null      table → 행 인덱스 | null      confirm → bool
 *  키보드 우선(숫자 · 방향키 · Enter · ESC)은 그대로이고, 마우스와 손가락으로도 다 된다.
 * ========================================================================= */
const UI = (() => {

  const $ = s => document.querySelector(s);
  const stage = $('#stage');
  const center = $('#center');

  /* ── 화면 맞춤 ──────────────────────────────────────────────────────
   *  스테이지(1280x800)를 화면에 꽉 채우고 정중앙에 놓는다.
   *  세로 화면(폰)에서는 90도 돌려서 채운다 — 원작이 가로 비율이라 그대로
   *  두면 위아래로 검은 여백만 남는다.
   * ------------------------------------------------------------------ */
  const view = { s: 1, tx: 0, ty: 0, rot: false };

  function fit() {
    const vv = window.visualViewport;
    const vw = Math.round(vv ? vv.width : window.innerWidth);
    const vh = Math.round(vv ? vv.height : window.innerHeight);

    const sFlat = Math.min(vw / 1280, vh / 800);
    const sRot = Math.min(vw / 800, vh / 1280);
    const rot = sRot > sFlat;                      /* 세로 화면이면 돌린다 */
    const s = rot ? sRot : sFlat;

    if (rot) {
      /* rotate(90deg) 뒤 (x,y) → (-y, x) 이므로 오른쪽 위를 원점으로 잡는다 */
      view.tx = (vw + 800 * s) / 2;
      view.ty = (vh - 1280 * s) / 2;
      stage.style.transform =
        `translate(${view.tx}px,${view.ty}px) rotate(90deg) scale(${s})`;
    } else {
      view.tx = (vw - 1280 * s) / 2;
      view.ty = (vh - 800 * s) / 2;
      stage.style.transform = `translate(${view.tx}px,${view.ty}px) scale(${s})`;
    }
    view.s = s;
    view.rot = rot;
  }

  /* 화면 좌표 → 스테이지 내부 좌표(1280x800 기준) */
  function toStage(cx, cy) {
    const u = cx - view.tx, v = cy - view.ty;
    return view.rot
      ? { x: v / view.s, y: -u / view.s }
      : { x: u / view.s, y: v / view.s };
  }

  window.addEventListener('resize', fit);
  window.addEventListener('orientationchange', () => { fit(); setTimeout(fit, 300); });
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', fit);
    window.visualViewport.addEventListener('scroll', fit);
  }
  /* 모바일 브라우저는 주소창이 접히며 크기가 늦게 확정된다 */
  window.addEventListener('load', () => { fit(); setTimeout(fit, 300); });

  /* ── 입력 ───────────────────────────────────────────────────────
   *  게임 쪽은 «다음 입력 하나»를 기다리는 식으로 짜여 있다.
   *  data-local 이 붙은 것(기록 · 시세 · 카드 접기 · 막대 끌기)은 게임을
   *  깨우지 않고 이 자리에서 처리한다. 언제 눌러도 흐름이 꼬이지 않는다.
   * ---------------------------------------------------------------- */
  let waiter = null, pending = null, overlay = null;
  function nextInput() {
    if (pending) { const p = pending; pending = null; return Promise.resolve(p); }
    return new Promise(r => { waiter = r; });
  }
  function send(ev) { if (waiter) { const w = waiter; waiter = null; w(ev); } }
  /* 지금 닫히는 창이 받은 입력을 다음 기다림에 다시 건넨다 (메뉴가 열린 채 다른 명령을 누를 때) */
  const requeue = ev => { pending = ev; };
  const isLocal = t => !!(t && t.closest && t.closest('[data-local]'));

  window.addEventListener('keydown', e => {
    if (['F5', 'F12'].includes(e.key) || e.metaKey || e.ctrlKey) return;
    e.preventDefault();
    if (overlay) { if (['Escape', 'Enter', ' ', 'Backspace'].includes(e.key)) overlay.close(); return; }
    send({ t: 'key', k: e.key });
  });
  let touched = 0, tStart = null;
  stage.addEventListener('mousedown', e => {
    if (Date.now() - touched < 700) return;        /* 터치가 만든 가짜 클릭 */
    if (e.button !== 0) return;
    if (isLocal(e.target)) return;
    if (overlay) { overlay.close(); return; }
    const p = toStage(e.clientX, e.clientY);
    send({ t: 'click', x: p.x, y: p.y, target: e.target });
  });
  /* 손가락은 «뗄 때» 누른 것으로 친다 — 목록을 밀어 올리다 잘못 고르지 않도록 */
  stage.addEventListener('touchstart', e => {
    touched = Date.now();
    const t = e.changedTouches[0];
    if (!t) return;
    const tg = t.target || e.target;
    const scroller = tg.closest && tg.closest('.sc, .ls');
    if (!scroller) e.preventDefault();
    if (isLocal(tg)) { tStart = null; return; }
    tStart = { x: t.clientX, y: t.clientY, target: tg, moved: false };
  }, { passive: false });
  stage.addEventListener('touchmove', e => {
    const t = e.changedTouches[0];
    if (tStart && t && Math.hypot(t.clientX - tStart.x, t.clientY - tStart.y) > 12) tStart.moved = true;
  }, { passive: true });
  stage.addEventListener('touchend', e => {
    touched = Date.now();
    const s = tStart; tStart = null;
    if (!s || s.moved) return;
    if (e.cancelable) e.preventDefault();
    if (overlay) { overlay.close(); return; }
    const p = toStage(s.x, s.y);
    send({ t: 'click', x: p.x, y: p.y, target: s.target });
  }, { passive: false });
  stage.addEventListener('contextmenu', e => {
    e.preventDefault();
    if (overlay) { overlay.close(); return; }
    send({ t: 'key', k: 'Escape' });
  });

  const isCancel = ev => ev.t === 'key' && ['Escape', 'Backspace', 'x', 'X'].includes(ev.k);
  const isOk = ev => ev.t === 'key' && ['Enter', ' ', 'z', 'Z'].includes(ev.k);

  /* ── 손가락 조작 ─────────────────────────────────────────────────
   *  터치 기기를 감지하면 누르는 것들을 키운다. 우클릭이 없으므로
   *  닫기 · 결정 버튼은 늘 화면 안에 있다(이제는 마우스에도 보인다).
   * ---------------------------------------------------------------- */
  const TOUCH = (() => {
    try {
      if (new URLSearchParams(location.search).get('touch') === '1') return true;
      if (new URLSearchParams(location.search).get('touch') === '0') return false;
    } catch (e) { /* noop */ }
    return (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) ||
      ('ontouchstart' in window) || navigator.maxTouchPoints > 0;
  })();
  if (TOUCH) document.documentElement.classList.add('touch');

  /* HUD 높이 — CSS 의 #mapwrap top 과 반드시 같아야 한다 (지도 클릭 좌표의 기준) */
  const BAR = TOUCH ? 72 : 56;
  const HIT = TOUCH ? 30 : 16;      /* 지도에서 도시를 잡는 반경 */
  const RAIL_GAP = TOUCH ? 124 : 106;

  /* 손가락일 때는 목록을 한 번 눌러 고르고 다시 눌러 결정한다 (오조작 방지) */
  const twoTap = () => TOUCH;

  /* 버튼을 눌렀으면 키 입력으로 바꿔 돌려준다 */
  const asKey = (ev, root) => {
    if (ev.t !== 'click' || !ev.target || !ev.target.closest) return ev;
    const b = ev.target.closest('[data-key]');
    if (!b || (root && !root.contains(b))) return ev;
    return { t: 'key', k: b.dataset.key, btn: true };
  };

  /* ── 색 헬퍼 ────────────────────────────────────────────────────── */
  const cy = s => `<span class="hi">${s}</span>`;
  const yl = s => `<span class="hy">${s}</span>`;
  const gr = s => `<span class="hg">${s}</span>`;
  const mg = s => `<span class="hm">${s}</span>`;
  const og = s => `<span class="ho">${s}</span>`;
  const rd = s => `<span class="hr">${s}</span>`;

  const fmt = v => (typeof v === 'number' && isFinite(v)) ? v.toLocaleString('ko-KR') : (v === undefined || v === null ? '－' : v);
  const strip = s => String(s === undefined || s === null ? '' : s).replace(/<[^>]*>/g, '');

  /* ── 아이콘 ─────────────────────────────────────────────────────── */
  const ICONS = {
    moon: '<path d="M20.5 14.2A8.5 8.5 0 1 1 9.8 3.5a6.8 6.8 0 0 0 10.7 10.7z"/>',
    swords: '<path d="M14.5 17.5L3 6V3h3l11.5 11.5M13 19l6-6M16 16l4 4M19 21l2-2M9.5 17.5L21 6V3h-3L6.5 14.5M11 19l-6-6M8 16l-4 4M5 21l-2-2"/>',
    people: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M19 8v6M16 11h6"/>',
    hand: '<path d="M11 17l2 2a1 1 0 1 0 3-3"/><path d="M14 14l2.5 2.5a1 1 0 1 0 3-3l-3.88-3.88a3 3 0 0 0-4.24 0l-.88.88a1 1 0 1 1-3-3l2.81-2.81a5.79 5.79 0 0 1 7.06-.87l.47.28a2 2 0 0 0 1.42.25L21 4"/><path d="M21 3l1 11h-2"/><path d="M3 3L2 14l6.5 6.5a1 1 0 1 0 3-3"/><path d="M3 4h8"/>',
    book: '<path d="M2 4h6a4 4 0 0 1 4 4v13a3 3 0 0 0-3-3H2z"/><path d="M22 4h-6a4 4 0 0 0-4 4v13a3 3 0 0 1 3-3h7z"/>',
    sprout: '<path d="M7 20h10"/><path d="M10 20c5.5-2.5.8-6.4 3-10"/><path d="M9.5 9.4c1.1.8 1.8 2.2 2.3 3.7-2 .4-3.5.4-4.8-.3-1.2-.6-2.3-1.9-3-4.2 2.8-.5 4.4 0 5.5.8z"/><path d="M14.1 6a7 7 0 0 0-1.1 4c1.9-.1 3.3-.6 4.3-1.4 1-1 1.6-2.3 1.7-4.6-2.7.1-4 1-4.9 2z"/>',
    fan: '<path d="M12 21L3.2 10.6a11.5 11.5 0 0 1 17.6 0z"/><path d="M12 21L7.8 8.1M12 21l4.2-12.9M12 21V7.4"/>',
    scales: '<path d="M16 16l3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1z"/><path d="M2 16l3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1z"/><path d="M7 21h10M12 3v18M3 7h2c2 0 5-1 7-2 2 1 5 2 7 2h2"/>',
    crown: '<path d="M11.56 3.27a.5.5 0 0 1 .88 0l2.95 5.6a1 1 0 0 0 1.52.29l4.27-3.66a.5.5 0 0 1 .8.52l-2.83 10.25a1 1 0 0 1-.96.73H5.81a1 1 0 0 1-.96-.73L2.02 5.97a.5.5 0 0 1 .8-.52l4.27 3.66a1 1 0 0 0 1.52-.3z"/><path d="M5 21h14"/>',
    gear: '<circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="7"/><path d="M12 2v3M12 19v3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1L7 17M17 7l2.1-2.1"/>',
    coin: '<circle cx="12" cy="12" r="9"/><rect x="9.2" y="9.2" width="5.6" height="5.6" rx=".6"/>',
    rice: '<path d="M2 22L16 8"/><path d="M3.47 12.53L5 11l1.53 1.53a3.5 3.5 0 0 1 0 4.94L5 19l-1.53-1.53a3.5 3.5 0 0 1 0-4.94z"/><path d="M7.47 8.53L9 7l1.53 1.53a3.5 3.5 0 0 1 0 4.94L9 15l-1.53-1.53a3.5 3.5 0 0 1 0-4.94z"/><path d="M11.47 4.53L13 3l1.53 1.53a3.5 3.5 0 0 1 0 4.94L13 11l-1.53-1.53a3.5 3.5 0 0 1 0-4.94z"/><path d="M20 2h2v2a4 4 0 0 1-4 4h-2V6a4 4 0 0 1 4-4z"/><path d="M11.47 17.47L13 19l-1.53 1.53a3.5 3.5 0 0 1-4.94 0L5 19l1.53-1.53a3.5 3.5 0 0 1 4.94 0z"/><path d="M15.47 13.47L17 15l-1.53 1.53a3.5 3.5 0 0 1-4.94 0L9 15l1.53-1.53a3.5 3.5 0 0 1 4.94 0z"/><path d="M19.47 9.47L21 11l-1.53 1.53a3.5 3.5 0 0 1-4.94 0L13 11l1.53-1.53a3.5 3.5 0 0 1 4.94 0z"/>',
    helmet: '<path d="M4 16a8 8 0 0 1 16 0"/><path d="M3 16h18v2.6H3z"/><path d="M12 8V3.6M9.4 3.6h5.2"/><path d="M8.5 16v-3.2M15.5 16v-3.2"/>',
    pop: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><circle cx="17" cy="9" r="2.6"/><path d="M16 14.2a5 5 0 0 1 6 4.8"/>',
    person: '<circle cx="12" cy="7.5" r="4"/><path d="M4.5 21a7.5 7.5 0 0 1 15 0"/>',
    heart: '<path d="M19.5 13.6L12 21l-7.5-7.4A5 5 0 1 1 12 7a5 5 0 1 1 7.5 6.6z"/>',
    castle: '<path d="M3 21V9h3V6h2v3h3V6h2v3h3V6h2v3h3v12z"/><path d="M10 21v-4a2 2 0 0 1 4 0v4"/>',
    flag: '<path d="M4 22V4"/><path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1"/>',
    wall: '<rect x="3" y="5" width="18" height="14" rx="1"/><path d="M3 12h18M9 5v7M15 12v7"/>',
    water: '<path d="M2 8c2 0 2-1.5 4-1.5S8 8 10 8s2-1.5 4-1.5S16 8 18 8s2-1.5 4-1.5"/><path d="M2 13c2 0 2-1.5 4-1.5s2 1.5 4 1.5 2-1.5 4-1.5 2 1.5 4 1.5 2-1.5 4-1.5"/><path d="M2 18c2 0 2-1.5 4-1.5s2 1.5 4 1.5 2-1.5 4-1.5 2 1.5 4 1.5 2-1.5 4-1.5"/>',
    hammer: '<path d="M15 12l-8.37 8.37a2.12 2.12 0 1 1-3-3L12 9"/><path d="M18 15l4-4"/><path d="M21.5 11.5l-1.91-1.91A2 2 0 0 1 19 8.17V7l-2.26-2.26a6 6 0 0 0-4.2-1.76L9 2.96l.92.82A6.18 6.18 0 0 1 12 8.4V10l2 2h1.17a2 2 0 0 1 1.42.59l1.91 1.91"/>',
    stack: '<ellipse cx="12" cy="6" rx="7" ry="3"/><path d="M5 6v6c0 1.7 3.1 3 7 3s7-1.3 7-3V6"/><path d="M5 12v6c0 1.7 3.1 3 7 3s7-1.3 7-3v-6"/>',
    scroll: '<path d="M15 12h-5M15 8h-5M19 17V5a2 2 0 0 0-2-2H4"/><path d="M8 21h12a2 2 0 0 0 2-2v-1a1 1 0 0 0-1-1H11a1 1 0 0 0-1 1v1a2 2 0 1 1-4 0V5a2 2 0 1 0-4 0v2a1 1 0 0 0 1 1h3"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>',
    up: '<path d="M6 15l6-6 6 6"/>',
    left: '<path d="M15 6l-6 6 6 6"/>',
    right: '<path d="M9 6l6 6-6 6"/>',
    minus: '<path d="M5 12h14"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    check: '<path d="M4.5 12.5l5 5L20 7"/>',
    ask: '<circle cx="12" cy="12" r="9.5"/><path d="M9.2 9.3a3 3 0 0 1 5.6 1c0 2-3 2.6-3 4.2"/><path d="M12 17.6h.01"/>',
    alert: '<path d="M12 3.2L2 20.5h20z"/><path d="M12 10v4.6M12 17.6h.01"/>',
    s0: '<circle cx="12" cy="7" r="3"/><circle cx="16.8" cy="10.5" r="3"/><circle cx="15" cy="16" r="3"/><circle cx="9" cy="16" r="3"/><circle cx="7.2" cy="10.5" r="3"/><circle cx="12" cy="12" r="1.3"/>',
    s1: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    s2: '<path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10z"/><path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12"/>',
    s3: '<path d="M12 2v20M4.2 6.5l15.6 9M4.2 17.5l15.6-9M9 3.5l3 2.5 3-2.5M9 20.5l3-2.5 3 2.5"/>',
  };
  const ico = (n, cls) => `<svg class="ico ${cls || ''}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n] || ''}</svg>`;

  /* ── 세력 문장 ──────────────────────────────────────────────────── */
  function lum(hex) {
    const n = parseInt(String(hex || '#888').slice(1), 16);
    const r = n >> 16, g = (n >> 8) & 255, b = n & 255;
    return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  }
  function crest(ruler, color, cls) {
    if (!ruler) return `<span class="crest none ${cls || ''}">空</span>`;
    const g = typeof surnameGlyph === 'function' ? surnameGlyph(ruler) : ruler[0];
    return `<span class="crest ${g.length > 1 ? 'two' : ''} ${lum(color) > 0.62 ? 'light' : ''} ${cls || ''}" style="--c:${color}">${g}</span>`;
  }
  const crestOfClan = (cl, cls) => cl ? crest(cl.ruler, cl.color, cls) : crest(null, null, cls);

  /* ── 초상 그리기 — 도트 초상은 Portrait 가 그린 그대로 쓴다 ──────── */
  /* 회화 초상이 승인돼 있으면 그것을, 아니면 도트 초상을 쓴다 (js/artmap.js) */
  const paintedFace = name => (typeof PAINT !== 'undefined' && PAINT.portraits && PAINT.portraits[name]) || null;
  function faceBox(name, cls, ruler) {
    const box = document.createElement('div');
    box.className = 'face ' + (cls || '');
    const src = name && paintedFace(name);
    if (src) {
      const im = new Image();
      im.className = 'oil';
      im.alt = name;
      im.decoding = 'async';
      im.src = src;
      box.classList.add('painted');
      box.appendChild(im);
      return box;
    }
    const cv = document.createElement('canvas');
    cv.width = 95; cv.height = 110;
    if (name) Portrait.draw(cv, name, { ruler: !!ruler });
    box.appendChild(cv);
    return box;
  }
  /* html 문자열 안의 <i data-face="이름"> 자리에 초상을 끼워 넣는다 */
  function fillFaces(root, cls) {
    root.querySelectorAll('i[data-face]').forEach(slot => {
      const f = faceBox(slot.dataset.face, cls || slot.dataset.cls, slot.dataset.ruler === '1');
      slot.replaceWith(f);
    });
  }
  const faceSlot = (name, ruler, cls) => name
    ? `<i data-face="${name}" data-ruler="${ruler ? 1 : 0}" data-cls="${cls || ''}"></i>` : '';

  /* ── HUD ─────────────────────────────────────────────────────────── */
  let lastSt = null, mkt = null;
  const SEASON_ICON = ['s0', 's1', 's2', 's3'];
  function hud(st) {
    const h = $('#hud');
    if (st) lastSt = st;
    st = lastSt;
    const p = st && st.clans && st.clans[st.playerClan];
    if (!p) { h.innerHTML = ''; return; }
    let gold = 0, rice = 0, troops = 0, ncity = 0;
    Object.values(st.cities).forEach(c => {
      if (c.clan !== st.playerClan) return;
      ncity++; gold += c.gold; rice += c.rice; troops += c.troops;
    });
    const ngen = Object.values(st.gens).filter(g => g.clan === st.playerClan).length;
    const si = st.seasonIdx || 0;
    h.innerHTML = `
      <div class="who">${crestOfClan(p)}<div class="nm">${p.ruler}<small>${p.emperor ? '황제' : '군'}</small></div></div>
      <div class="date"><span class="s${si}">${ico(SEASON_ICON[si])}</span>${st.year}년 <b>${SEASONS[si]}</b> ${st.month}월</div>
      <div class="res">
        <div class="r" title="도시">${ico('castle')}<em>도시</em>${ncity}</div>
        <div class="r" title="장수">${ico('person')}<em>장수</em>${ngen}</div>
        <div class="r" title="금">${ico('coin')}<em>금</em>${fmt(gold)}</div>
        <div class="r" title="군량">${ico('rice')}<em>군량</em>${fmt(rice)}</div>
        <div class="r" title="병사">${ico('helmet')}<em>병사</em>${fmt(troops)}</div>
      </div>
      <div class="sp"></div>
      <button class="hbtn wide" data-local="mkt" title="시세">${ico('scales')}<span>시세</span></button>
      <button class="hbtn" data-local="log" title="지난 기록">${ico('scroll')}</button>`;
    if ($('#mktpop')) renderMarket();
  }
  /* 시세 — HUD 단추를 누르면 펼쳐지는 작은 판. 게임 흐름은 건드리지 않는다 */
  function renderMarket() {
    const el = $('#mktpop');
    if (!el || !mkt) return;
    el.innerHTML = `<div class="mh">${ico('scales')}이달의 시세</div>
      <div class="mr"><span>쌀 사기</span><b>${mkt.riceBuy}</b><em>금 / 100석</em></div>
      <div class="mr"><span>쌀 팔기</span><b>${mkt.riceSell}</b><em>금 / 100석</em></div>
      <div class="mr"><span>노궁</span><b>${mkt.bow}</b><em>금 / 100개</em></div>
      <div class="mr"><span>강노</span><b>${mkt.cbow}</b><em>금 / 100개</em></div>
      <div class="mr"><span>군마</span><b>${mkt.horse}</b><em>금 / 100필</em></div>
      <div class="mn">매달 바뀝니다 · 7.상인에서 거래</div>`;
  }
  function toggleMarket() {
    const old = $('#mktpop');
    if (old) { old.remove(); return; }
    const el = document.createElement('div');
    el.id = 'mktpop'; el.className = 'card'; el.setAttribute('data-local', 'mktpop');
    stage.appendChild(el);
    renderMarket();
  }
  /* 판 바깥을 누르면 접는다 */
  stage.addEventListener('pointerdown', e => {
    const p = $('#mktpop');
    if (p && !(e.target.closest && e.target.closest('#mktpop, [data-local="mkt"]'))) p.remove();
  }, true);
  /* 손가락 하나로 아무 때나 열 수 있는 기록 */
  stage.addEventListener('pointerdown', e => {
    const b = e.target.closest && e.target.closest('[data-local]');
    if (!b) return;
    const k = b.dataset.local;
    if (k === 'log') openLog();
    else if (k === 'mkt') toggleMarket();
    else if (k === 'fold') {
      const p = $('#citypane'); p.classList.toggle('folded');
      try { localStorage.setItem('sgk3_fold', p.classList.contains('folded') ? '1' : '0'); } catch (x) { /* noop */ }
    }
  });

  /* 화면 틀(HUD · 레일 · 대화창)을 켜고 끈다 — 타이틀 · 초기설정에서는 끈다 */
  function chrome(on) {
    $('#hud').classList.toggle('bare', !on);
    $('#cmdbar').classList.toggle('gone', !on);
    if (!on) { $('#citypane').classList.add('hidden'); msg(''); face(null); }
  }

  /* ── 상단 명령 → 오른쪽 레일 ────────────────────────────────────── */
  const CMDS = ['휴양', '군사', '인사', '외교', '정보', '개발', '계략', '상인', '특별', '기능'];
  const CMD_ICON = ['moon', 'swords', 'people', 'hand', 'book', 'sprout', 'fan', 'scales', 'crown', 'gear'];
  const RAIL_ORDER = [1, 2, 3, 4, 5, 6, 7, 8, 'sep', 0, 9];
  let activeCmd = -1;
  /* 명령 아이콘 — 그린 것이 있으면 그것을, 없으면 선 아이콘 */
  const CMD_PAINT = ['rest', 'military', 'personnel', 'diplomacy', 'info', 'develop', 'scheme', 'trade', 'special', 'system'];
  function cmdIcon(i) {
    const p = typeof PAINT !== 'undefined' && PAINT.icons && PAINT.icons['cmd_' + CMD_PAINT[i]];
    return p ? `<img class="pico" src="${p}" alt="" draggable="false">` : ico(CMD_ICON[i]);
  }
  function cmdbar(active) {
    activeCmd = active === undefined ? -1 : active;
    const bar = $('#cmdbar');
    bar.classList.remove('gone');
    bar.innerHTML = RAIL_ORDER.map(i => i === 'sep' ? '<div class="sep"></div>' :
      `<div class="ci ${active === i ? 'on' : ''} ${i === 0 ? 'rest' : ''} ${i === 9 ? 'sys' : ''}" data-cmd="${i}" title="${i}.${CMDS[i]}">
        ${cmdIcon(i)}<span class="l">${CMDS[i]}</span><span class="n">${i}</span></div>`).join('');
  }

  /* ── 대화창 ─────────────────────────────────────────────────────── */
  const LOG = [];
  function remember(html) {
    const t = strip(html).trim();
    if (!t || (LOG.length && strip(LOG[LOG.length - 1]).trim() === t)) return;
    LOG.push(html);
    if (LOG.length > 300) LOG.shift();
  }
  function msg(html, cursor) {
    const dock = $('#dock');
    $('#dialog').classList.remove('wait');
    if (!html) { dock.classList.add('empty'); $('#msg').innerHTML = ''; return; }
    dock.classList.remove('empty');
    $('#msg').innerHTML = html + (cursor ? '<span class="cur"></span>' : '');
    if (!cursor) remember(html);
  }
  async function anyKey(html) {
    if (html) msg(html);
    $('#dialog').classList.add('wait');
    try { await nextInput(); } finally { $('#dialog').classList.remove('wait'); }
  }

  /* ── 시세 · 연월 · 초상 ─────────────────────────────────────────── */
  function market(m) { mkt = m; hud(); }
  function date(st) { hud(st); }
  function face(name, ruler) {
    const d = $('#dialog');
    if (!name) { d.classList.add('noface'); $('#who').textContent = ''; return; }
    d.classList.remove('noface');
    const holder = d.querySelector('.face');
    const old = holder.querySelector('img.oil');
    const src = paintedFace(name);
    if (src) {
      const im = old || holder.appendChild(Object.assign(new Image(), { className: 'oil' }));
      if (im.getAttribute('src') !== src) im.src = src;
      holder.classList.add('painted');
    } else {
      if (old) old.remove();
      holder.classList.remove('painted');
      Portrait.draw($('#face'), name, { ruler });
    }
    $('#who').textContent = name;
  }

  /* ── 도시 카드 ──────────────────────────────────────────────────── */
  const gauge = (v, max, cls) =>
    `<div class="bar"><i class="${cls || ''}" style="width:${Math.max(2, Math.min(100, v / max * 100))}%"></i></div>`;
  let folded = false;
  try { folded = localStorage.getItem('sgk3_fold') === '1'; } catch (e) { /* noop */ }

  function cityPane(st, id) {
    const p = $('#citypane');
    if (!id) { p.classList.add('hidden'); return; }
    const c = st.cities[id], d = CITIES[id - 1];
    const clan = c.clan >= 0 ? st.clans[c.clan] : null;
    const mine = clan && c.clan === st.playerClan;
    const wasHidden = p.classList.contains('hidden');
    p.classList.remove('hidden');
    if (wasHidden) p.classList.toggle('folded', folded);
    const gens = c.gens || [];
    const ready = gens.filter(n => st.gens[n] && !st.gens[n].acted).length;
    const off = (cls, role, nm) => `<div class="o ${cls}">${nm ? faceSlot(nm, clan && nm === clan.ruler) : ''}
      <div><em>${role}</em><b>${nm || '－'}</b></div></div>`;
    const chips = gens.slice(0, 12).map(n => {
      const done = mine && st.gens[n] && st.gens[n].acted;
      return `<span class="g ${done ? 'done' : ''}">${n}</span>`;
    }).join('') + (gens.length > 12 ? `<span class="g done">외 ${gens.length - 12}</span>` : '') +
      (c.prisoners && c.prisoners.length ? `<span class="g pri">포로 ${c.prisoners.length}</span>` : '');
    p.innerHTML = `
      <div class="hd">${crestOfClan(clan, 'lg')}
        <div class="t"><div class="nm">${d.name}<small>${id}</small></div>
          <div class="ow">${clan ? `<b class="${mine ? 'me' : ''}">${clan.ruler} 군</b>${mine ? ' · 아군' : ''}` : '주인 없는 땅'}</div></div>
        <button class="fold" data-local="fold" title="접기">${ico('up')}</button>
      </div>
      <div class="off">${off('gov', '태수', c.governor)}${off('adv', '군사', c.advisorName)}</div>
      <div class="st">
        ${ico('pop')}<span class="k">인구</span>${gauge(c.pop, 1000000)}<span class="v">${fmt(c.pop)}</span>
        ${ico('coin')}<span class="k">금</span>${gauge(c.gold, 30000, 'g')}<span class="v">${fmt(c.gold)}</span>
        ${ico('rice')}<span class="k">군량</span>${gauge(c.rice, 400000, 'a')}<span class="v">${fmt(c.rice)}</span>
        ${ico('helmet')}<span class="k">병사</span>${gauge(c.troops, 100000, 'r')}<span class="v">${fmt(c.troops)}</span>
        ${ico('heart')}<span class="k">민충</span>${gauge(c.loyal, 100)}<span class="v">${c.loyal}</span>
      </div>
      <div class="dev">${[['훈련', c.train], ['성벽', c.wall], ['농업', c.agri], ['상업', c.comm], ['기술', c.tech], ['치수', c.flood]]
        .map(([k, v]) => `<span class="d"><span>${k}</span><b>${fmt(v)}</b></span>`).join('')}</div>
      <div class="gens"><div class="gh"><span>장수 ${gens.length}명</span>${mine ? `<span>행동 가능 <b>${ready}</b></span>` : ''}</div>
        <div class="gl">${chips || '<span class="g done">없음</span>'}</div></div>`;
    fillFaces(p);
  }

  /* ── 메뉴 ─────────────────────────────────────────────────────────
   *  명령에서 열린 메뉴는 레일의 그 단추 옆에 붙어 펼쳐지고,
   *  그 밖의 메뉴는 가운데 뜬다. 항목마다 한 줄 설명을 단다.
   * ---------------------------------------------------------------- */
  const DESC = {
    징병: '백성을 모아 병사를 늘린다', 훈련: '병사의 훈련도를 높인다 · 군량을 쓴다',
    출병: '이웃한 적 도시를 친다', 수송: '이웃한 아군 도시로 물자를 보낸다',
    탐색: '이 고을에 숨은 인재를 찾는다', 등용: '찾아낸 인재나 포로를 설득한다',
    이동: '무장을 이웃 아군 도시로 보낸다', 태수임명: '이 도시를 맡길 사람을 정한다',
    포상: '금을 내려 충성을 높인다', 추방: '무장을 내친다',
    동맹: '예물을 보내 손을 잡자고 청한다', 정전: '한동안 창을 거두자고 청한다', 동맹파기: '맺은 동맹을 깬다',
    도시일람: '천하 46 도시의 형편', 무장일람: '천하 무장의 능력', 세력일람: '세력별 땅과 군세',
    개발상황: '우리 도시들의 개발도', '자기세력 무장': '우리 무장의 능력과 충성',
    열전: '인물의 생애를 읽는다', 연표: '이번 천하에서 일어난 일',
    개간: '농업 — 4·9월 수확이 는다', 치수: '수해를 줄이고 수확을 돕는다', 상업: '3·9월 금 수입이 는다',
    기술: '금 수입을 북돋운다', 축성: '성벽을 높여 수비를 굳힌다', 순찰: '민충을 다독인다',
    유언비어: '적 도시의 민충을 떨어뜨린다', 매수: '적 무장의 충성을 흔든다',
    화계: '적의 창고에 불을 놓는다', 선동: '적 병사를 흩어지게 한다',
    '쌀 구입': '금으로 군량을 산다', '쌀 매도': '군량을 팔아 금을 얻는다',
    '노궁 구입': '궁병의 무기', '강노 구입': '강노병의 무기', '군마 구입': '기병의 말',
    논공행상: '모든 무장의 충성을 올린다', 즉위: '20 도시를 가지면 황제를 칭할 수 있다',
    인재천거: '이웃 고을의 재야 인재를 불러온다', 항복: '다른 세력에 몸을 맡긴다 · 게임이 끝난다',
    저장: '지금 판을 기록한다', 불러오기: '기록한 판으로 돌아간다',
    '이 도시 턴 종료': '이 도시의 명령을 마친다', 타이틀로: '처음 화면으로 돌아간다',
    공격: '부대끼리 맞붙는다', 일기토: '장수끼리 겨룬다',
  };
  function slotInfo(n) {
    try {
      const raw = localStorage.getItem('sgk3_save' + (n - 1));
      if (!raw) return '<span style="color:var(--tx-3)">비어 있음</span>';
      const s = JSON.parse(raw);
      return `${s.year}년 ${s.month}월 · ${s.clans[s.playerClan].ruler}`;
    } catch (e) { return '손상'; }
  }
  /* '1 쌀 구입   <span>100</span>금/100석' → 번호 · 이름 · 덧말 */
  function parseItem(it) {
    let rest = String(it.label || '');
    const m = /^\s*(\d+)\s+([\s\S]*)$/.exec(rest);
    if (m) rest = m[2];
    const cut = rest.search(/\s{2,}|<span/);
    const name = (cut >= 0 ? rest.slice(0, cut) : rest).trim();
    let meta = it.meta !== undefined ? it.meta : (cut >= 0 ? rest.slice(cut).trim() : '');
    const sm = /^슬롯 (\d)$/.exec(name);
    if (sm && !meta) meta = slotInfo(+sm[1]);
    return { name, meta, desc: it.desc !== undefined ? it.desc : (DESC[strip(name)] || '') };
  }

  /* items: [{label, dis, desc?, meta?}] / opt: {title, sel, noCancel, numBase, onMove, center} → index | null */
  async function menu(items, opt) {
    opt = opt || {};
    const railEl = activeCmd >= 0 && !opt.center ? $(`#cmdbar .ci[data-cmd="${activeCmd}"]`) : null;
    const anchored = !!railEl;
    const wrap = document.createElement('div');
    wrap.style.cssText = 'position:absolute;inset:0;pointer-events:none';
    if (!anchored) wrap.innerHTML = '<div class="scrim light" style="pointer-events:auto"></div>';
    const el = document.createElement('div');
    el.className = 'card menu' + (anchored ? '' : ' mid');
    el.style.pointerEvents = 'auto';
    wrap.appendChild(el);
    center.appendChild(wrap);
    const P = items.map(parseItem);
    const key = i => opt.numBase === 0 ? i : (i + 1) % 10;
    let sel = Math.max(0, Math.min(items.length - 1, opt.sel || 0));
    if (items[sel] && items[sel].dis) { const f = items.findIndex(x => !x.dis); if (f >= 0) sel = f; }
    const render = () => {
      el.innerHTML = (opt.title ? `<div class="hd">${anchored ? cmdIcon(activeCmd) : ''}<span class="t">${opt.title}</span>
          <span class="sp"></span>${opt.noCancel ? '' : `<button class="x" data-key="Escape">${ico('x')}</button>`}</div>` : '') +
        items.map((it, i) => `<div class="it ${i === sel ? 'sel' : ''} ${it.dis ? 'dis' : ''}" data-i="${i}">
          ${i < 10 ? `<span class="kbd">${key(i)}</span>` : '<span></span>'}
          <span class="nm">${P[i].name}</span><span class="mt">${P[i].meta || ''}</span>
          ${P[i].desc ? `<span class="ds">${P[i].desc}</span>` : ''}</div>`).join('');
    };
    render();
    if (anchored) {
      const bar = $('#cmdbar');
      el.style.right = RAIL_GAP + 'px';
      const top = bar.offsetTop + railEl.offsetTop - 10;
      el.style.top = Math.max(BAR + 10, Math.min(800 - el.offsetHeight - 12, top)) + 'px';
    } else {
      el.style.left = '50%'; el.style.top = (opt.y && opt.y > 400 ? 58 : 50) + '%';
    }
    const moved = () => { render(); if (opt.onMove) opt.onMove(sel); };
    if (opt.onMove) opt.onMove(sel);
    try {
      while (true) {
        const ev = asKey(await nextInput(), el);
        if (ev.t === 'click') {
          const t = ev.target.closest && ev.target.closest('.it');
          if (t && el.contains(t)) {
            const i = +t.dataset.i;
            if (twoTap() && i !== sel) { sel = i; moved(); continue; }
            if (!items[i].dis) return i;
            sel = i; moved();
          } else if (!opt.noCancel && !el.contains(ev.target)) {
            /* 레일의 다른 명령을 눌렀다면 그 명령으로 곧장 넘어간다 */
            if (ev.target.closest && ev.target.closest('#cmdbar .ci')) requeue(ev);
            return null;
          }
          continue;
        }
        const k = ev.k;
        if (k === 'ArrowDown' || k === 'j') { sel = (sel + 1) % items.length; moved(); }
        else if (k === 'ArrowUp' || k === 'k') { sel = (sel + items.length - 1) % items.length; moved(); }
        else if (isOk(ev)) { if (!items[sel].dis) return sel; }
        else if (isCancel(ev)) { if (!opt.noCancel) return null; }
        else if (/^[0-9]$/.test(k)) {
          const i = opt.numBase === 0 ? +k : (+k === 0 ? 9 : +k - 1);
          if (i < items.length && !items[i].dis) return i;
        }
      }
    } finally { wrap.remove(); }
  }

  /* ── 상단 명령 선택 (0~9) — 레일 · 숫자키 · 지도의 도시 ─────────── */
  async function topCommand(prompt, allowed) {
    msg(prompt, true);
    const bar = $('#cmdbar');
    bar.classList.add('live');
    try {
      while (true) {
        const ev = await nextInput();
        if (ev.t === 'click') {
          const t = ev.target.closest && ev.target.closest('.ci');
          if (t) { const i = +t.dataset.cmd; if (!allowed || allowed.includes(i)) { if (i) cmdbar(i); return i; } }
          if (ev.target.closest && ev.target.closest('#mapwrap')) {
            const cid = GameMap.at(ev.x, ev.y - BAR, HIT);
            if (cid) return { city: cid };
          }
          continue;
        }
        if (/^[0-9]$/.test(ev.k)) { const i = +ev.k; if (!allowed || allowed.includes(i)) { if (i) cmdbar(i); return i; } }
        if (isCancel(ev)) return null;
      }
    } finally { bar.classList.remove('live'); }
  }

  /* ── 공용 모달 틀 ───────────────────────────────────────────────── */
  function modal(cls, html, scrimCls) {
    const wrap = document.createElement('div');
    wrap.style.cssText = 'position:absolute;inset:0';
    wrap.innerHTML = `<div class="scrim ${scrimCls || ''}"></div><div class="card modal ${cls}">${html}</div>`;
    center.appendChild(wrap);
    return { wrap, el: wrap.querySelector('.modal') };
  }
  const tapHint = (txt) => `<span class="tap"><i>▼</i>${txt || '누르면 계속'}</span>`;

  /* ── 수량 정하기 ─────────────────────────────────────────────────
   *  큰 숫자 · 끄는 막대 · 빠른 비율 · ±단계 · 결과 미리보기.
   *  숫자키로 바로 칠 수도 있다 (첫 숫자가 지금 값을 갈아 치운다).
   *  opt: { unit, hint(v) → html }
   * ---------------------------------------------------------------- */
  function niceStep(range) {
    const raw = Math.max(1, range / 100);
    const p = Math.pow(10, Math.floor(Math.log10(raw)));
    const f = raw / p;
    return Math.max(1, (f < 1.5 ? 1 : f < 3.5 ? 2 : f < 7.5 ? 5 : 10) * p);
  }
  function guessUnit(prompt) {
    const t = strip(prompt);
    if (/인원|병력|병사/.test(t)) return '명';
    if (/쌀|군량/.test(t)) return '석';
    if (/금|예물/.test(t)) return '금';
    if (/군마/.test(t)) return '필';
    if (/노궁|강노/.test(t)) return '개';
    return '';
  }
  async function pickNum(prompt, min, max, def, opt) {
    opt = opt || {};
    if (max < min) max = min;
    const step = opt.step || niceStep(max - min);
    const unit = opt.unit !== undefined ? opt.unit : guessUnit(prompt);
    let v = Math.max(min, Math.min(max, def !== undefined ? def : min));
    let buf = null;                         /* 치는 중인 숫자. null 이면 막대 · 단추로 정한 값 */
    const { wrap, el } = modal('qty', `
      <div class="mhd"><div><div class="t">${prompt}</div><div class="s">${fmt(min)} ~ ${fmt(max)}${unit ? ' ' + unit : ''}</div></div>
        <span class="sp"></span><button class="btn ghost icon" data-key="Escape">${ico('x')}</button></div>
      <div class="bd">
        <div class="big-row" style="display:flex;align-items:center;gap:14px">
          <button class="btn icon" data-key="ArrowLeft" title="−${fmt(step)}">${ico('minus')}</button>
          <div class="big" style="flex:1"><span class="v"></span><span class="u">${unit}</span></div>
          <button class="btn icon" data-key="ArrowRight" title="+${fmt(step)}">${ico('plus')}</button>
        </div>
        <div class="sl" data-local="slider"><div class="tr"></div><div class="fl"></div>
          ${[25, 50, 75].map(p => `<div class="tk" style="left:${p}%"></div>`).join('')}<div class="th"></div></div>
        <div class="rng"><span>${fmt(min)}</span><span>${fmt(max)}</span></div>
        <div class="qk">${[['최소', 0], ['¼', .25], ['½', .5], ['¾', .75], ['최대', 1]].map(([l, q]) =>
          `<button class="btn sm" data-q="${q}">${l}</button>`).join('')}</div>
        <div class="pv"></div>
      </div>
      <div class="mft"><span class="hint"><b>숫자</b> 입력 · <b>←→</b> ±${fmt(step)} · <b>↑↓</b> 끝으로</span>
        <button class="btn" data-key="Escape">취소 <span class="kbd">Esc</span></button>
        <button class="btn primary" data-key="Enter">${ico('check')}결정 <span class="kbd">Enter</span></button></div>`);
    const big = el.querySelector('.big'), sl = el.querySelector('.sl');
    const hintEl = el.querySelector('.pv');
    const snap = x => Math.max(min, Math.min(max, x >= max ? max : Math.round(x / step) * step));
    const show = () => {
      const cur = buf !== null ? (buf === '' ? 0 : +buf) : v;
      big.querySelector('.v').textContent = fmt(cur);
      big.classList.toggle('typing', buf !== null);
      const t = max > min ? (Math.max(min, Math.min(max, cur)) - min) / (max - min) : 1;
      sl.querySelector('.fl').style.width = (t * 100) + '%';
      sl.querySelector('.th').style.left = (t * 100) + '%';
      el.querySelectorAll('[data-q]').forEach(b => {
        const q = +b.dataset.q; b.classList.toggle('on', buf === null && v === snap(min + (max - min) * q));
      });
      let h = '';
      if (opt.hint && cur >= min && cur <= max) {
        try {
          const r = opt.hint(cur);
          h = (Array.isArray(r) ? r : [r]).filter(Boolean).map(x => `<span>${x}</span>`).join('');
        } catch (e) { h = ''; }
      }
      hintEl.innerHTML = h;
    };
    /* 막대 끌기 — 게임을 깨우지 않고 값만 바꾼다 */
    const setFromX = clientX => {
      const r = sl.getBoundingClientRect();
      const len = view.rot ? r.height : r.width;
      const off = view.rot ? (clientX.y - r.top) : (clientX.x - r.left);
      const t = Math.max(0, Math.min(1, off / len));
      buf = null; v = snap(min + (max - min) * t); show();
    };
    let drag = false;
    sl.addEventListener('pointerdown', e => { drag = true; sl.setPointerCapture(e.pointerId); setFromX({ x: e.clientX, y: e.clientY }); });
    sl.addEventListener('pointermove', e => { if (drag) setFromX({ x: e.clientX, y: e.clientY }); });
    sl.addEventListener('pointerup', () => { drag = false; });
    show();
    try {
      while (true) {
        let ev = await nextInput();
        if (ev.t === 'click') {
          const q = ev.target.closest && ev.target.closest('[data-q]');
          if (q && el.contains(q)) { buf = null; v = snap(min + (max - min) * +q.dataset.q); show(); continue; }
          ev = asKey(ev, el);
          if (ev.t === 'click') { if (!el.contains(ev.target)) return null; continue; }
        }
        const k = ev.k;
        if (/^[0-9]$/.test(k)) { buf = (buf === null ? '' : buf) + k; if (buf.length > 9) buf = buf.slice(0, 9); buf = String(+buf); show(); }
        else if (k === 'Backspace') { buf = (buf === null ? String(v) : buf).slice(0, -1); show(); }
        else if (k === 'ArrowUp') { buf = null; v = max; show(); }
        else if (k === 'ArrowDown') { buf = null; v = min; show(); }
        else if (k === 'ArrowRight' || k === 'ArrowLeft') {
          const base = buf !== null ? (+buf || 0) : v;
          buf = null; v = Math.max(min, Math.min(max, base + (k === 'ArrowRight' ? step : -step))); show();
        }
        else if (k === 'Enter' || k === ' ') {
          const val = buf !== null ? (buf === '' ? (def !== undefined ? def : min) : +buf) : v;
          if (val < min || val > max) {
            big.classList.remove('bad'); void big.offsetWidth; big.classList.add('bad');
            continue;
          }
          return val;
        } else if (['Escape', 'x', 'X'].includes(k)) return null;
      }
    } finally { wrap.remove(); }
  }

  /* ── 도시 지정(지도에서) ────────────────────────────────────────── */
  async function pickCity(st, prompt, valid, start) {
    const list = CITIES.filter(c => !valid || valid(c.id)).map(c => c.id);
    if (!list.length) return null;
    let i = Math.max(0, list.indexOf(start || list[0]));
    const prev = st.cursorCity;
    const bar = document.createElement('div');
    bar.className = 'card pickbar';
    center.appendChild(bar);
    $('#dock').style.visibility = 'hidden';
    const show = () => {
      const id = list[i], c = st.cities[id];
      const cl = c.clan >= 0 ? st.clans[c.clan] : null;
      st.cursorCity = id;
      cityPane(st, id);
      bar.innerHTML = `<div class="p">${prompt}  <span style="color:var(--tx-3)">· 지도를 눌러도 됩니다 (${i + 1}/${list.length})</span></div>
        <div class="row">
          <button class="btn icon" data-key="ArrowLeft">${ico('left')}</button>
          <div class="c">${crestOfClan(cl, 'sm')}<div><div class="nm">${CITIES[id - 1].name}</div>
            <div class="ow">${cl ? `<b>${cl.ruler} 군</b>` : '주인 없음'} · 병사 ${fmt(c.troops)} · 장수 ${c.gens.length}</div></div></div>
          <button class="btn icon" data-key="ArrowRight">${ico('right')}</button>
        </div>
        <div class="bt"><button class="btn" data-key="Escape">취소 <span class="kbd">Esc</span></button>
          <button class="btn primary" data-key="Enter">${ico('check')}결정 <span class="kbd">Enter</span></button></div>`;
      Render.now();
    };
    show();
    try {
      while (true) {
        const ev = asKey(await nextInput(), bar);
        if (ev.t === 'click') {
          if (ev.target.closest && ev.target.closest('#mapwrap')) {
            const cid = GameMap.at(ev.x, ev.y - BAR, HIT);
            if (cid && list.includes(cid)) {
              if (cid === list[i]) return cid;
              i = list.indexOf(cid); show();
            }
          }
          continue;
        }
        const k = ev.k;
        if (['ArrowRight', 'ArrowDown', 'l', 'j'].includes(k)) { i = (i + 1) % list.length; show(); }
        else if (['ArrowLeft', 'ArrowUp', 'h', 'k'].includes(k)) { i = (i + list.length - 1) % list.length; show(); }
        else if (isOk(ev)) return list[i];
        else if (isCancel(ev)) return null;
      }
    } finally {
      bar.remove(); $('#dock').style.visibility = '';
      st.cursorCity = prev; cityPane(st, null); Render.now();
    }
  }

  /* ── 무장 선택 ──────────────────────────────────────────────────
   *  gens: [{name, loyal?, acted?, tag?}] → 이름 | null.  multi=true 면 배열
   *  opt.key : 이 일에 쓰이는 능력(0무력 1지력 2정치 3매력 4육지 5수지) — 그 칸을 금빛으로
   * ---------------------------------------------------------------- */
  const ABIL = ['무력', '지력', '정치', '매력', '육지', '수지'];
  async function pickGeneral(st, prompt, gens, opt) {
    opt = opt || {};
    if (!gens.length) { await anyKey(rd('해당하는 무장이 없습니다')); return null; }
    const key = opt.key;
    const stat = (n, k) => {
      if (typeof Game !== 'undefined' && Game.stat && st.gens && st.gens[n]) return Game.stat(n, k);
      return (GENERALS[n] || [0, 0, 0, 0, 0, 0])[k];
    };
    const { wrap, el } = modal('roster' + (opt.multi ? '' : ' nomark'), `
      <div class="mhd"><div><div class="t">${prompt}</div>
        <div class="s">${opt.multi ? '여럿을 고를 수 있습니다' : (key !== undefined ? `<span style="color:var(--gold)">${ABIL[key]}</span>이 이 일의 성패를 가릅니다` : '한 명을 고르십시오')}</div></div>
        <span class="sp"></span>${opt.multi ? '<span class="cnt"></span>' : ''}
        <button class="btn ghost icon" data-key="Escape">${ico('x')}</button></div>
      <div class="main">
        <div class="lst"><div class="th"></div><div class="sc"></div></div>
        <div class="side"></div>
      </div>
      <div class="mft"><span class="hint">${opt.multi ? '<b>Space</b> 고르기 · <b>Enter</b> 결정' : '<b>↑↓</b> 고르기 · <b>Enter</b> 결정'} · <b>머리글</b>을 누르면 줄 세우기</span>
        <button class="btn" data-key="Escape">닫기 <span class="kbd">Esc</span></button>
        ${opt.multi || twoTap() ? `<button class="btn primary" data-key="Enter">${ico('check')}결정 <span class="kbd">Enter</span></button>` : ''}</div>`);
    const th = el.querySelector('.th'), sc = el.querySelector('.sc'), side = el.querySelector('.side');
    let order = gens.map((g, i) => i);
    let sortCol = null;
    let sel = 0; const chosen = new Set();
    const sortBy = col => {
      sortCol = col;
      const val = i => col === 'loyal' ? (gens[i].loyal !== undefined ? gens[i].loyal : -1)
        : col === 'name' ? 0 : stat(gens[i].name, col);
      const cur = order[sel];
      order = gens.map((g, i) => i);
      if (col !== 'name') order.sort((a, b) => val(b) - val(a));
      sel = Math.max(0, order.indexOf(cur));
    };
    const renderHead = () => {
      th.innerHTML = `<span></span><span class="l ${sortCol === 'name' ? 'srt' : ''}" data-sort="name">무장</span>` +
        ABIL.map((a, k) => `<span class="${k === key ? 'key' : ''} ${sortCol === k ? 'srt' : ''}" data-sort="${k}">${a}</span>`).join('') +
        `<span class="${sortCol === 'loyal' ? 'srt' : ''}" data-sort="loyal">충성</span><span class="l">상태</span>`;
    };
    const renderSide = () => {
      const g = gens[order[sel]];
      if (!g) { side.innerHTML = ''; return; }
      const hz = (typeof HANJA !== 'undefined' && HANJA[g.name]) || '';
      side.innerHTML = `${faceSlot(g.name, st.clans[st.playerClan] && g.name === st.clans[st.playerClan].ruler)}
        <div class="nm">${g.name}</div><div class="hz">${hz}</div>
        <div class="ab">${ABIL.map((a, k) => {
          const s = stat(g.name, k);
          return `<em>${a}</em>${gauge(s, 100, k === key ? 'g' : (s >= 90 ? 'g' : 'b'))}<b class="${k === key ? 'key' : ''}">${s}</b>`;
        }).join('')}
        ${g.loyal !== undefined ? `<em>충성</em>${gauge(g.loyal, 100, g.loyal < 50 ? 'r' : '')}<b>${g.loyal}</b>` : ''}</div>`;
      fillFaces(side);
    };
    const renderRows = () => {
      sc.innerHTML = order.map((gi, i) => {
        const g = gens[gi];
        const s = ABIL.map((a, k) => stat(g.name, k));
        const bz = (typeof BIOS !== 'undefined' && BIOS[g.name]) ? `자 ${BIOS[g.name][0]}` : '';
        return `<div class="row ${i === sel ? 'sel' : ''} ${g.acted ? 'dim' : ''} ${chosen.has(gi) ? 'on' : ''}" data-i="${i}">
          <span class="mk"></span>
          <span class="who">${faceSlot(g.name, false, 'soft')}<span><b>${g.name}</b><small>${bz}</small></span></span>
          ${s.map((v, k) => `<span class="s ${k === key ? 'key' : ''} ${v >= 90 && k !== key ? 'hi90' : ''}">${v}<i><u style="width:${v}%"></u></i></span>`).join('')}
          <span class="lo ${g.loyal !== undefined && g.loyal < 50 ? 'hr' : ''}">${g.loyal !== undefined ? g.loyal : '－'}</span>
          <span class="tg">${g.acted ? '<span class="pill">행동완료</span>' : (g.tag ? `<span class="pill">${g.tag}</span>` : '')}</span>
        </div>`;
      }).join('');
      fillFaces(sc);
      const cnt = el.querySelector('.cnt');
      if (cnt) cnt.innerHTML = `선택 <b>${chosen.size}</b>명`;
    };
    /* 줄만 바꿀 때는 초상을 다시 그리지 않는다 */
    const mark = () => {
      sc.querySelectorAll('.row').forEach(r => {
        const i = +r.dataset.i;
        r.classList.toggle('sel', i === sel);
        r.classList.toggle('on', chosen.has(order[i]));
      });
      const cnt = el.querySelector('.cnt');
      if (cnt) cnt.innerHTML = `선택 <b>${chosen.size}</b>명`;
      const cur = sc.querySelector('.row.sel');
      if (cur) cur.scrollIntoView({ block: 'nearest' });
      renderSide();
    };
    /* 마우스를 올리면 오른쪽에 그 무장을 보여 준다 (게임을 깨우지 않는다) */
    if (!TOUCH) sc.addEventListener('mouseover', e => {
      const r = e.target.closest && e.target.closest('.row');
      if (r && +r.dataset.i !== sel) { sel = +r.dataset.i; mark(); }
    });
    const toggle = i => { const gi = order[i]; chosen.has(gi) ? chosen.delete(gi) : chosen.add(gi); };
    const result = () => opt.multi
      ? [...chosen].sort((a, b) => a - b).map(i => gens[i].name)
      : gens[order[sel]].name;
    renderHead(); renderRows(); renderSide();
    try {
      while (true) {
        const ev = asKey(await nextInput(), el);
        if (ev.t === 'click') {
          const h = ev.target.closest && ev.target.closest('[data-sort]');
          if (h && el.contains(h)) {
            const v = h.dataset.sort;
            sortBy(v === 'name' || v === 'loyal' ? v : +v); renderHead(); renderRows(); mark();
            continue;
          }
          const t = ev.target.closest && ev.target.closest('.row');
          if (t && el.contains(t)) {
            const i = +t.dataset.i;
            if (opt.multi) { sel = i; toggle(i); mark(); }
            else if (twoTap() && i !== sel) { sel = i; mark(); }
            else { sel = i; return result(); }
          } else if (!el.contains(ev.target)) return null;
          continue;
        }
        const k = ev.k;
        if (['ArrowDown', 'j'].includes(k)) { sel = (sel + 1) % order.length; mark(); }
        else if (['ArrowUp', 'k'].includes(k)) { sel = (sel + order.length - 1) % order.length; mark(); }
        else if (k === ' ' && opt.multi) { toggle(sel); mark(); }
        else if (k === 'Enter') {
          if (opt.multi && !chosen.size && !ev.btn) { toggle(sel); }
          return result();
        } else if (isCancel(ev)) return null;
      }
    } finally { wrap.remove(); }
  }

  /* ── 일람표 ─────────────────────────────────────────────────────
   *  head: [[이름, 'l'?]]  rows: [[칸...]]  opt: {pick, per, w}
   *  모든 줄을 한 번에 펼치고 굴려 본다. 머리글을 누르면 줄 세우기.
   *  돌려주는 번호는 언제나 «처음 받은 rows» 의 번호다.
   * ---------------------------------------------------------------- */
  const num = c => { const t = strip(c).replace(/[,*\s]/g, ''); return /^-?\d+(\.\d+)?$/.test(t) ? +t : null; };
  async function table(title, head, rows, opt) {
    opt = opt || {};
    const me = lastSt && lastSt.clans && lastSt.clans[lastSt.playerClan] ? lastSt.clans[lastSt.playerClan].ruler : null;
    const { wrap, el } = modal('tbl' + (opt.pick ? ' pick' : ''), `
      <div class="mhd"><div><div class="t">${title}</div><div class="s">${rows.length}개${opt.pick ? ' · 줄을 누르면 열전' : ''}</div></div>
        <span class="sp"></span><button class="btn ghost icon" data-key="Escape">${ico('x')}</button></div>
      <div class="sc"><table><thead><tr></tr></thead><tbody></tbody></table></div>
      <div class="mft"><span class="hint">${opt.pick ? '<b>↑↓</b> 고르기 · <b>Enter</b> 열전 · ' : '<b>↑↓</b> 넘기기 · '}<b>←→</b> 한 쪽씩 · <b>머리글</b>로 줄 세우기</span>
        <button class="btn" data-key="Escape">닫기 <span class="kbd">Esc</span></button></div>`);
    if (opt.w) el.style.width = Math.min(1220, Math.max(760, Math.round(opt.w * 1.15))) + 'px';
    const sc = el.querySelector('.sc'), thr = el.querySelector('thead tr'), tb = el.querySelector('tbody');
    const wrapCol = head.map((h, j) => rows.some(r => strip(r[j]).length > 26));
    let order = rows.map((r, i) => i), sortCol = -1, asc = false, sel = 0;
    const renderHead = () => {
      thr.innerHTML = head.map((h, j) => `<th class="${h[1] || ''} ${sortCol === j ? 'srt' + (asc ? ' up' : '') : ''}" data-c="${j}">${h[0]}</th>`).join('');
    };
    const renderBody = () => {
      tb.innerHTML = order.map((ri, i) => {
        const r = rows[ri];
        const mine = me && r.some(c => strip(c).replace(/\(황제\)$/, '') === me);
        return `<tr class="r ${opt.pick && i === sel ? 'sel' : ''} ${mine ? 'me' : ''}" data-i="${i}">` +
          r.map((c, j) => `<td class="${head[j][1] || ''} ${wrapCol[j] ? 'wrap' : ''}">${fmt(c)}</td>`).join('') + '</tr>';
      }).join('');
    };
    const mark = () => {
      tb.querySelectorAll('tr').forEach(tr => tr.classList.toggle('sel', opt.pick && +tr.dataset.i === sel));
      const cur = tb.querySelector('tr.sel');
      if (cur) cur.scrollIntoView({ block: 'nearest' });
    };
    const pageRows = () => Math.max(1, Math.floor((sc.clientHeight - 48) / (TOUCH ? 60 : 46)) - 1);
    renderHead(); renderBody();
    try {
      while (true) {
        const ev = asKey(await nextInput(), el);
        if (ev.t === 'click') {
          const h = ev.target.closest && ev.target.closest('th');
          if (h && el.contains(h)) {
            const j = +h.dataset.c;
            if (sortCol === j) asc = !asc;
            else { sortCol = j; asc = rows.every(r => num(r[j]) === null); }
            const cur = order[sel];
            order = rows.map((r, i) => i).sort((a, b) => {
              const x = rows[a][j], y = rows[b][j], nx = num(x), ny = num(y);
              const d = (nx !== null && ny !== null) ? nx - ny : strip(x).localeCompare(strip(y), 'ko');
              return asc ? d : -d;
            });
            sel = Math.max(0, order.indexOf(cur));
            renderHead(); renderBody(); mark();
            continue;
          }
          const tr = ev.target.closest && ev.target.closest('tbody tr');
          if (opt.pick && tr && el.contains(tr)) {
            const i = +tr.dataset.i;
            /* 손가락이면 첫 번째 누름은 고르기만 한다 */
            if (twoTap() && i !== sel) { sel = i; mark(); continue; }
            return order[i];
          }
          if (!el.contains(ev.target)) return null;
          continue;
        }
        const k = ev.k, n = order.length, pg = pageRows();
        if (opt.pick && ['ArrowDown', 'j'].includes(k)) { sel = (sel + 1) % n; mark(); }
        else if (opt.pick && ['ArrowUp', 'k'].includes(k)) { sel = (sel + n - 1) % n; mark(); }
        else if (opt.pick && ['ArrowRight', 'l', 'PageDown'].includes(k)) { sel = Math.min(n - 1, sel + pg); mark(); }
        else if (opt.pick && ['ArrowLeft', 'h', 'PageUp'].includes(k)) { sel = Math.max(0, sel - pg); mark(); }
        else if (!opt.pick && ['ArrowDown', 'j'].includes(k)) sc.scrollBy({ top: 46 * 3, behavior: 'smooth' });
        else if (!opt.pick && ['ArrowUp', 'k'].includes(k)) sc.scrollBy({ top: -46 * 3, behavior: 'smooth' });
        else if (!opt.pick && ['ArrowRight', 'l', 'PageDown', ' '].includes(k)) sc.scrollBy({ top: sc.clientHeight - 60, behavior: 'smooth' });
        else if (!opt.pick && ['ArrowLeft', 'h', 'PageUp'].includes(k)) sc.scrollBy({ top: -(sc.clientHeight - 60), behavior: 'smooth' });
        else if (k === 'Enter') {
          if (opt.pick && !ev.btn) return order[sel];
          if (!opt.pick) {
            if (sc.scrollTop + sc.clientHeight >= sc.scrollHeight - 4) return null;
            sc.scrollBy({ top: sc.clientHeight - 60, behavior: 'smooth' });
          }
        }
        else if (isCancel(ev)) return null;
      }
    } finally { wrap.remove(); }
  }

  /* ── 회화 재료 (art/BIBLE.md) — 승인된 UI 그림을 CSS 변수로 건넨다 ─────
   *  PAINT.ui 의 이름이 곧 변수 이름이다: lacquer → --lacquer, brushplate → --brushplate.
   *  그림이 없으면 변수를 두지 않아 CSS 의 기존 그라데이션이 그대로 쓰인다. */
  (function theme() {
    if (typeof PAINT === 'undefined') return;
    const root = stage.style;
    /* 변수 속 상대 url() 은 «그 변수를 쓰는 CSS 파일» 기준으로 풀린다(css/assets/… 404) — 절대 주소로 넘긴다 */
    const abs = v => `url("${new URL(v, document.baseURI).href}")`;
    for (const [k, v] of Object.entries(PAINT.ui || {})) root.setProperty('--' + k, abs(v));
    if (PAINT.title) {
      root.setProperty('--titleart', abs(PAINT.title));
      $('#title').classList.add('has-art');
    }
    stage.classList.toggle('painted-ui', !!(PAINT.ui && PAINT.ui.lacquer));
  })();

  /* ── 이벤트 무대 (art/BIBLE.md §2 — 무대 · 초상 · 대화창) ─────────────
   *  scene({ img, kind, title }) 로 무대를 깔고 scene(null) 로 걷는다.
   *  무대가 깔려 있는 동안 speech 는 «큰 초상 + 아래 대화창» 으로 바뀐다. */
  let sceneEl = null, sceneOn = false;
  function scene(spec) {
    if (!spec || !spec.img) {
      sceneOn = false;
      if (sceneEl) {
        const el = sceneEl; sceneEl = null;
        el.classList.add('out');
        setTimeout(() => el.remove(), 420);
      }
      return;
    }
    sceneOn = true;
    if (!sceneEl) {
      sceneEl = document.createElement('div');
      sceneEl.id = 'evstage';
      sceneEl.innerHTML = '<div class="set"><div class="cam"><img class="bg" alt=""><div class="figs"></div></div></div><div class="vig"></div>';
      stage.insertBefore(sceneEl, center);
    }
    sceneEl.className = spec.kind || '';
    const im = sceneEl.querySelector('img.bg'), set = sceneEl.querySelector('.set');
    /* 무대 그림을 화면에 «덮어» 깔되, 단역이 바닥에 붙어 있도록 그림과 같은 틀(.set)에 함께 둔다 */
    const fit = () => {
      const r = im.naturalWidth / im.naturalHeight, R = 1280 / 800;
      const w = r >= R ? 800 * r : 1280, h = r >= R ? 800 : 1280 / r;
      Object.assign(set.style, { width: w + 'px', height: h + 'px', left: (1280 - w) / 2 + 'px', top: (800 - h) / 2 + 'px' });
    };
    if (im.getAttribute('src') !== spec.img) { im.onload = fit; im.src = spec.img; } else if (im.naturalWidth) fit();
    sceneEl.querySelector('.figs').innerHTML = (spec.extras || []).map(e =>
      `<div class="fig" style="left:${e.x * 100}%;top:${(e.y - e.h) * 100}%;height:${e.h * 100}%">` +
      `<i class="sh"></i><img src="${e.img}" alt="" draggable="false"${e.flip ? ' class="flip"' : ''}></div>`).join('');
  }

  /* ── 이벤트 제목 배너 ───────────────────────────────────────────── */
  /* 출전 표시 — 이 장면이 어디서 왔는가 (Stages.play 가 이벤트를 돌리는 동안 정한다).
   *  정사(正史) 기록과 연의(演義) 장면을 화면에서 바로 구별하게 하는 것이 이 게임의 얼굴이다 */
  const SOURCE = {
    annal: ['正史', '정사의 기록', 'src-annal'], renown: ['正史', '인물평 · 열전', 'src-annal'],
    story: ['演義', '연의의 장면', 'src-story'], world: ['世事', '세상의 일', 'src-world'],
  };
  let evSource = null;
  const source = k => { evSource = k || null; };
  async function banner(title) {
    const wrap = document.createElement('div');
    wrap.style.cssText = 'position:absolute;inset:0';
    const [han, ko, cls] = SOURCE[evSource] || ['史', '事件', ''];
    wrap.innerHTML = `<div class="scrim light ${sceneOn ? 'staged' : ''}"></div><div class="evbanner ${sceneOn ? 'staged' : ''} ${cls}"><div class="k"><b>${han}</b>${ko}</div><div class="t">${title}</div>${tapHint()}</div>`;
    center.appendChild(wrap);
    remember(`【${title}】`);
    try { await nextInput(); } finally { wrap.remove(); }
  }

  /* ── 열전 ───────────────────────────────────────────────────────── */
  async function bio(name, extra, opts) {
    const s = GENERALS[name] || [0, 0, 0, 0, 0, 0, 0, 0];
    const b = (typeof BIOS !== 'undefined' && BIOS[name]) || ['—', '전하는 기록이 없다.'];
    const hz = (typeof HANJA !== 'undefined' && HANJA[name]) || '';
    const top = Math.max(...s.slice(0, 6));
    const items = (opts && opts.items) || [];
    const { wrap, el } = modal('bio', `
      <div class="lf">${faceSlot(name)}
        <div class="gi">${Array.from({ length: 10 }, (_, i) => `<i class="${i < s[6] ? 'on' : ''}"></i>`).join('')}</div>
        <div class="gl">의리 ${s[6]} / 10</div></div>
      <div class="rt">
        <div class="nm"><b>${name}</b><span class="hz">${hz}</span><span class="chip">자(字) ${b[0]}</span></div>
        ${extra ? `<div class="ex">${extra}</div>` : ''}
        ${items.length ? `<div class="it">${items.map(n => `<span class="chip">${ico('crown')}${n}${TREASURES[n] ? ` · ${TREASURES[n].kind}` : ''}</span>`).join('')}</div>` : ''}
        <div class="ab">${ABIL.map((a, k) => `<div class="a"><em>${a}</em>${gauge(s[k], 100, s[k] >= 90 ? 'g' : 'b')}<b class="${s[k] === top && top >= 80 ? 'top' : ''}">${s[k]}</b></div>`).join('')}</div>
        <div class="sc"><div class="tx">${b[1]}</div>
          ${(typeof LORE !== 'undefined' && LORE[name]) ? `<div class="lore"><b>정사(正史)에서는</b>${LORE[name]}</div>` : ''}</div>
      </div>${tapHint()}`);
    fillFaces(el);
    try {
      while (true) {
        const ev = await nextInput();
        /* 글을 굴리는 키는 창을 닫지 않는다 */
        if (ev.t === 'key' && ['ArrowDown', 'ArrowUp', 'j', 'k'].includes(ev.k)) {
          el.querySelector('.sc').scrollBy({ top: (['ArrowDown', 'j'].includes(ev.k) ? 1 : -1) * 120, behavior: 'smooth' });
          continue;
        }
        break;
      }
    } finally { wrap.remove(); }
  }

  /* ── 말풍선 이벤트 (원작의 초상화 + 말풍선) ─────────────────────── */
  async function speech(name, text, title) {
    if (sceneOn) return stagedSpeech(name, text, title);
    const wrap = document.createElement('div');
    wrap.className = 'vn';
    wrap.innerHTML = `<div class="scrim"></div>
      <div class="card pane"><div class="who">${title || name + ' 말하길'}</div><div class="tx">${text}</div>${tapHint()}</div>`;
    const f = faceBox(name);
    wrap.querySelector('.pane').appendChild(f);
    center.appendChild(wrap);
    remember(`${strip(title || name)} — ${text}`);
    try { await nextInput(); } finally { wrap.remove(); }
  }

  /* 무대 위 대사 — MASTER EVENT SAMPLE 001 의 짜임.
   *  왼쪽에 크게 선 초상(먹 번짐 가장자리), 아래에 낮은 대화창, 이름은 붓 획 위에.
   *  회화 초상이 없는 인물은 액자 초상으로 대화창 안에 들인다. */
  let lastSpeaker = null;
  async function stagedSpeech(name, text, title) {
    const wrap = document.createElement('div');
    const src = paintedFace(name);
    const same = lastSpeaker === name;
    /* S 급 장면 그림 위에서는 그림 속 인물이 주인공 — 큰 초상을 세우지 않고 창 안의 작은 초상으로 */
    const full = !!(sceneEl && /\bs\b/.test(sceneEl.className));
    wrap.className = 'vn staged' + (full ? ' full' : src ? ' big' : '') + (same ? ' same' : '');
    wrap.innerHTML = `<div class="scrim"></div>
      ${src && !full ? `<div class="hero"><img alt="${name}" src="${src}"></div>` : ''}
      <div class="box">${src && full ? `<img class="medal" alt="${name}" src="${src}">` : ''}<div class="plate"><b>${name}</b>${title && strip(title) !== name ? `<small>${title}</small>` : ''}</div>
        <div class="tx">${text}</div>${tapHint()}</div>`;
    if (!src) wrap.querySelector('.box').appendChild(faceBox(name, 'inbox'));
    center.appendChild(wrap);
    lastSpeaker = name;
    remember(`${strip(title || name)} — ${text}`);
    try { await nextInput(); } finally { wrap.remove(); }
  }

  /* ── 정사 각주 — 연의와 무엇이 다른지 적어 두는 쪽지 ────────────── */
  async function annal(text, title) {
    const { wrap } = modal('annal', `<div class="hw">${title || '정사(正史)에서는'}</div><div class="tx">${text}</div>${tapHint()}`);
    try { await nextInput(); } finally { wrap.remove(); }
  }

  /* ── 화첩 — 본 장면은 그림으로, 못 본 장면은 먹빛 빈 칸으로 ────────────
   *  items: [{ id, title, img, seen }]. 고르면 크게 펼친다. */
  async function gallery(items) {
    if (!items.length) { await anyKey(rd('아직 화첩에 실을 그림이 없습니다')); return; }
    let sel = Math.max(0, items.findIndex(it => it.seen));
    const n = items.filter(it => it.seen).length;
    const { wrap, el } = modal('gallery', `
      <div class="gh"><b>화첩</b><span>畫帖 · 지나온 장면 ${n} / ${items.length}</span></div>
      <div class="gg">${items.map((it, i) => it.seen
        ? `<button class="gi" data-i="${i}"><img src="${it.img}" alt="" loading="lazy"><span>${it.title}</span></button>`
        : `<button class="gi locked" data-i="${i}"><i>?</i><span>미견(未見)</span></button>`).join('')}</div>
      ${tapHint('고르면 펼침 · Esc 닫기')}`);
    const cells = [...el.querySelectorAll('.gi')];
    const mark = () => { cells.forEach((c, i) => c.classList.toggle('sel', i === sel)); cells[sel].scrollIntoView({ block: 'nearest' }); };
    mark();
    const open = async i => {
      const it = items[i];
      if (!it.seen) return;
      const v = document.createElement('div');
      v.className = 'galview';
      v.innerHTML = `<img src="${it.img}" alt=""><div class="cap"><b>${it.title}</b></div>${tapHint()}`;
      center.appendChild(v);
      try { await nextInput(); } finally { v.remove(); }
    };
    try {
      while (true) {
        const ev = await nextInput();
        if (isCancel(ev)) return;
        if (ev.t === 'click') {
          const b = ev.target.closest && ev.target.closest('.gi');
          if (b) { sel = +b.dataset.i; mark(); await open(sel); }
          else if (!(ev.target.closest && ev.target.closest('.gallery'))) return;
          continue;
        }
        if (isOk(ev)) { await open(sel); continue; }
        const step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 4, ArrowUp: -4 }[ev.k];
        if (step) { sel = Math.max(0, Math.min(items.length - 1, sel + step)); mark(); }
      }
    } finally { wrap.remove(); }
  }

  /* danger 를 주면 커서가 '아니오' 에 놓인다.
     메시지를 넘기려 키를 연타하다 판이 끝나 버리는 일을 막는다. */
  async function confirm(prompt, danger) {
    let sel = danger ? 1 : 0;
    const { wrap, el } = modal('confirm' + (danger ? ' danger' : ''), `
      <div class="q">${ico(danger ? 'alert' : 'ask')}</div>
      <div class="p">${prompt}</div>
      <div class="bt"><button class="btn ${danger ? 'danger' : 'primary'}" data-v="1">예 <span class="kbd">Y</span></button>
        <button class="btn" data-v="0">아니오 <span class="kbd">N</span></button></div>`);
    const btns = [...el.querySelectorAll('[data-v]')];
    const mark = () => btns.forEach((b, i) => b.classList.toggle('sel', i === sel));
    mark();
    remember(prompt);
    try {
      while (true) {
        const ev = await nextInput();
        if (ev.t === 'click') {
          const b = ev.target.closest && ev.target.closest('[data-v]');
          if (b && el.contains(b)) return b.dataset.v === '1';
          if (!el.contains(ev.target)) return false;
          continue;
        }
        const k = ev.k;
        if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Tab', 'h', 'l', 'j', 'k'].includes(k)) { sel = 1 - sel; mark(); }
        else if (k === 'y' || k === 'Y') return true;
        else if (k === 'n' || k === 'N') return false;
        else if (isOk(ev)) return sel === 0;
        else if (isCancel(ev)) return false;
      }
    } finally { wrap.remove(); }
  }

  /* 여러 줄 보고 — 한 장에 모아 한 번에 넘긴다 */
  async function report(lines) {
    lines = (lines || []).filter(Boolean);
    if (!lines.length) return;
    const st = lastSt;
    const { wrap } = modal('report', `
      <div class="mhd">${ico('scroll')}<div class="t">보고</div><span class="sp"></span>
        ${st ? `<span class="s">${st.year}년 ${st.month}월</span>` : ''}</div>
      <div class="ls">${lines.map((l, i) => `<div class="ln" style="animation-delay:${Math.min(i, 10) * 45}ms"><span>${l}</span></div>`).join('')}</div>
      <div class="mft"><span class="hint">${lines.length}건</span>
        <button class="btn primary" data-key="Enter">확인 <span class="kbd">Enter</span></button></div>`);
    lines.forEach(remember);
    try {
      while (true) {
        const ev = await nextInput();
        if (ev.t === 'key' && ['ArrowDown', 'ArrowUp'].includes(ev.k)) continue;
        break;
      }
    } finally { wrap.remove(); }
  }

  /* 지난 기록 — HUD 의 두루마리 단추. 게임을 멈추지 않고 겹쳐 띄운다 */
  function openLog() {
    if (overlay) { overlay.close(); return; }
    const wrap = document.createElement('div');
    wrap.style.cssText = 'position:absolute;inset:0;z-index:5';
    wrap.setAttribute('data-local', 'log-overlay');
    wrap.innerHTML = `<div class="scrim"></div><div class="card modal log">
      <div class="mhd">${ico('scroll')}<div class="t">지난 기록</div><span class="sp"></span>
        <button class="btn ghost icon">${ico('x')}</button></div>
      <div class="ls">${LOG.length ? LOG.slice(-120).map(l => `<div class="ln">${l}</div>`).join('') : '<div class="em">아직 기록이 없습니다</div>'}</div></div>`;
    center.appendChild(wrap);
    const ls = wrap.querySelector('.ls'); ls.scrollTop = ls.scrollHeight;
    overlay = { close() { wrap.remove(); overlay = null; } };
    wrap.addEventListener('pointerdown', e => {
      if (e.target.closest('.ls') && !e.target.closest('button')) return;
      setTimeout(() => overlay && overlay.close(), 0);
    });
  }

  return {
    fit, cmdbar, msg, anyKey, market, date, face, cityPane, menu, topCommand, pickNum,
    pickCity, pickGeneral, table, speech, confirm, report, nextInput, isCancel, isOk,
    banner, source, bio, annal, scene, gallery, paintedFace, TOUCH, BAR,
    cy, yl, gr, mg, og, rd, $,
    /* 새 화면(main.js)이 같이 쓰는 재료 */
    chrome, hud, ico, crest, crestOfClan, faceBox, fillFaces, faceSlot, modal, tapHint, asKey, fmt, twoTap,
  };
})();

/* 지도 렌더 루프 */
const Render = (() => {
  let st = null, t = 0, running = false;
  /* 루프는 한 번만 돈다 — 판을 바꿀 때마다 새 루프가 겹쳐 돌던 것을 막는다 */
  function bind(s) { st = s; if (!running) { running = true; loop(); } }
  function now() { if (st) GameMap.draw(UI.$('#map'), st); }
  function loop() {
    t++;
    if (st) { st.blink = ((t >> 4) & 1) === 0; now(); }
    requestAnimationFrame(loop);
  }
  return { bind, now };
})();
