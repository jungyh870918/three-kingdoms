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

  /* ── 손가락 조작 ─────────────────────────────────────────────────
   *  터치 기기를 감지하면 누르는 것들을 키운다. 우클릭이 없으므로
   *  닫기 · 결정 버튼은 늘 화면 안에 있다(이제는 마우스에도 보인다).
   *  ?touch=1 · ?touch=0 으로 강제, ?phone=1 이면 폰 가로 배치를 강제(개발용).
   * ---------------------------------------------------------------- */
  const QS = (() => { try { return new URLSearchParams(location.search); } catch (e) { return new URLSearchParams(); } })();
  const TOUCH = QS.get('touch') === '1' || QS.get('phone') === '1' ? true : QS.get('touch') === '0' ? false :
    (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) ||
    ('ontouchstart' in window) || navigator.maxTouchPoints > 0;
  if (TOUCH) document.documentElement.classList.add('touch');

  /* ── 화면 맞춤 ──────────────────────────────────────────────────────
   *  스테이지를 화면에 꽉 채우고 정중앙에 놓는다. 세로로 들면 90도 돌려 가로로 쓴다.
   *    보통        1280 × 800 고정 (데스크톱 · 태블릿)
   *    폰 가로     높이 540 · 너비는 화면 비율대로(1066–1400) — html.phone
   *                1280×800 을 0.49 배로 줄이면 글자가 9px 가 되고 양옆이 빈다.
   *                높이를 540 으로 낮추면 390 높이 폰에서 0.72 배 — 본문 14px · 대화 17px 안팎,
   *                누르는 곳 62 → 45px (손가락 기준 44px 이상). 남는 너비는 지도가 쓴다.
   *                16:9 처럼 덜 긴 폰은 너비 1066 을 지키려고 높이를 늘린다(667×375 → 600) —
   *                그보다 좁으면 군주 고르기 · 전투 띠 · HUD 가 무너진다.
   *  크기가 바뀌면 'stagesize' 이벤트 — 지도 · 전장이 캔버스를 다시 잡는다.
   * ------------------------------------------------------------------ */
  const view = { s: 1, tx: 0, ty: 0, rot: false, w: 1280, h: 800, phone: false };
  const PHONE_H = 540, PHONE_WMIN = 1066;

  /* 노치 · 카메라 홈 — viewport-fit=cover 라 가로로 든 아이폰은 한쪽이 가린다. 왼쪽 · 오른쪽 · 위 여백만 비킨다
   * (아래 홈 막대 자리는 비키지 않는다 — 높이가 아까운 데다 거기엔 누를 것이 없다) */
  let probe = null;
  function safe() {
    if (!probe) {
      probe = document.createElement('div');
      probe.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;pointer-events:none;' +
        'padding:env(safe-area-inset-top) env(safe-area-inset-right) 0 env(safe-area-inset-left)';
      document.body.appendChild(probe);
    }
    const cs = getComputedStyle(probe);
    return { l: parseFloat(cs.paddingLeft) || 0, r: parseFloat(cs.paddingRight) || 0, t: parseFloat(cs.paddingTop) || 0 };
  }

  function fit() {
    const vv = window.visualViewport, sa = safe();
    const vw = Math.round((vv ? vv.width : window.innerWidth) - sa.l - sa.r);
    const vh = Math.round((vv ? vv.height : window.innerHeight) - sa.t);
    const lw = Math.max(vw, vh), lh = Math.min(vw, vh);
    const phone = QS.get('phone') === '1' || (QS.get('phone') !== '0' && TOUCH && lh <= 560 && lw / lh >= 1.6);
    const H = phone ? Math.max(PHONE_H, Math.round(PHONE_WMIN * lh / lw)) : 800;
    const W = phone ? Math.round(Math.min(1400, Math.max(PHONE_WMIN, H * lw / lh))) : 1280;
    if (W !== view.w || H !== view.h || phone !== view.phone) {
      view.w = W; view.h = H; view.phone = phone;
      stage.style.width = W + 'px'; stage.style.height = H + 'px';
      const ds = document.documentElement.style;
      ds.setProperty('--sw', W + 'px'); ds.setProperty('--sh', H + 'px');
      document.documentElement.classList.toggle('phone', phone);
      document.documentElement.classList.toggle('narrow', phone && W < 1240);
      BAR = phone ? 64 : TOUCH ? 72 : 56;
      RAIL_GAP = phone ? 206 : TOUCH ? 124 : 106;
      window.dispatchEvent(new CustomEvent('stagesize', { detail: { w: W, h: H, phone } }));
    }

    const sFlat = Math.min(vw / W, vh / H);
    const sRot = Math.min(vw / H, vh / W);
    const rot = sRot > sFlat;                      /* 세로 화면이면 돌린다 */
    const s = rot ? sRot : sFlat;

    if (rot) {
      /* rotate(90deg) 뒤 (x,y) → (-y, x) 이므로 오른쪽 위를 원점으로 잡는다 */
      view.tx = (vw + H * s) / 2 + sa.l;
      view.ty = (vh - W * s) / 2 + sa.t;
      stage.style.transform =
        `translate(${view.tx}px,${view.ty}px) rotate(90deg) scale(${s})`;
    } else {
      view.tx = (vw - W * s) / 2 + sa.l;
      view.ty = (vh - H * s) / 2 + sa.t;
      stage.style.transform = `translate(${view.tx}px,${view.ty}px) scale(${s})`;
    }
    view.s = s;
    view.rot = rot;
    stage.classList.add('fitted');
  }
  /* HUD 높이 — CSS 의 #mapwrap top 과 반드시 같아야 한다 (지도 클릭 좌표의 기준). 폰 가로는 fit() 이 바꾼다 */
  let BAR = TOUCH ? 72 : 56;
  let RAIL_GAP = TOUCH ? 124 : 106;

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
  let touched = 0, tStart = null, mDrag = null;
  /* 지도를 훑는다 — 회화 지형(2차)은 화면보다 커서 끌어 옮긴다. 끌었으면 누른 것으로 치지 않는다 */
  const onMap = t => !!(t && t.closest && t.closest('#mapwrap')) && typeof GameMap !== 'undefined' && GameMap.scrollable();
  /* 끌어 훑는 것 — 성 안 그림(js/cityview.js)이 떠 있으면 그것, 아니면 지도 */
  const panner = t => (typeof CityView !== 'undefined' && CityView.owns(t)) ? CityView : onMap(t) ? GameMap : null;
  stage.addEventListener('mousedown', e => {
    if (Date.now() - touched < 700) return;        /* 터치가 만든 가짜 클릭 */
    if (e.button !== 0) return;
    if (isLocal(e.target)) return;
    if (overlay) { overlay.close(); return; }
    const p = toStage(e.clientX, e.clientY);
    const pz = panner(e.target);
    if (pz) { mDrag = { x: p.x, y: p.y, lx: p.x, ly: p.y, moved: false, target: e.target, pz }; return; }
    send({ t: 'click', x: p.x, y: p.y, target: e.target });
  });
  window.addEventListener('mousemove', e => {
    if (!mDrag) return;
    const p = toStage(e.clientX, e.clientY);
    if (!mDrag.moved && Math.hypot(p.x - mDrag.x, p.y - mDrag.y) > 6) { mDrag.moved = true; stage.classList.add('panning'); }
    if (mDrag.moved) { mDrag.pz.pan(p.x - mDrag.lx, p.y - mDrag.ly); mDrag.lx = p.x; mDrag.ly = p.y; }
  });
  window.addEventListener('mouseup', () => {
    const d = mDrag; mDrag = null; stage.classList.remove('panning');
    if (d && !d.moved) send({ t: 'click', x: d.x, y: d.y, target: d.target });
  });
  stage.addEventListener('wheel', e => {
    if (typeof CityView !== 'undefined' && CityView.owns(e.target)) { e.preventDefault(); CityView.pan(-e.deltaX, -e.deltaY); return; }
    if (!onMap(e.target)) return;
    e.preventDefault();
    const p = toStage(e.clientX, e.clientY);
    GameMap.zoomAt(p.x, p.y - BAR, e.deltaY);
  }, { passive: false });
  /* 손가락은 «뗄 때» 누른 것으로 친다 — 목록을 밀어 올리다 잘못 고르지 않도록 */
  stage.addEventListener('touchstart', e => {
    touched = Date.now();
    const t = e.changedTouches[0];
    if (!t) return;
    const tg = t.target || e.target;
    const scroller = tg.closest && tg.closest('.sc, .ls, .menu, #citypane');   /* 폰 가로는 메뉴 · 도시 카드도 안에서 민다 */
    const link = tg.closest && tg.closest('a[href]');                           /* 바깥 링크(타이틀의 개인정보처리방침)는 브라우저가 연다 */
    if (!scroller && !link) e.preventDefault();
    if (isLocal(tg)) { tStart = null; return; }
    tStart = { x: t.clientX, y: t.clientY, target: tg, moved: false };
  }, { passive: false });
  /* 두 손가락으로 지도를 당기고 민다 (회화 지형일 때) — 벌린 비율을 바퀴 값으로 바꿔 zoomAt 에 넘긴다 */
  let pinch = null;
  const pinchOf = e => {
    const [a, b] = [e.touches[0], e.touches[1]], p = toStage((a.clientX + b.clientX) / 2, (a.clientY + b.clientY) / 2);
    return { d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), x: p.x, y: p.y };
  };
  stage.addEventListener('touchmove', e => {
    if (e.touches.length === 2 && onMap(e.touches[0].target)) {
      const q = pinchOf(e);
      if (pinch && q.d > 0 && pinch.d > 0) GameMap.zoomAt(q.x, q.y - BAR, -Math.log(q.d / pinch.d) / .0016);
      pinch = q; if (tStart) tStart.moved = true;
      return;
    }
    pinch = null;
    const t = e.changedTouches[0];
    if (tStart && t && Math.hypot(t.clientX - tStart.x, t.clientY - tStart.y) > 12) tStart.moved = true;
    const pz = tStart && t && tStart.moved ? panner(tStart.target) : null;
    if (pz) {
      const p = toStage(t.clientX, t.clientY), q = toStage(tStart.lx ?? tStart.x, tStart.ly ?? tStart.y);
      pz.pan(p.x - q.x, p.y - q.y); tStart.lx = t.clientX; tStart.ly = t.clientY;
    }
  }, { passive: true });
  stage.addEventListener('touchend', e => {
    touched = Date.now();
    if (e.touches.length < 2) pinch = null;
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

  const HIT = TOUCH ? 30 : 16;      /* 지도에서 도시를 잡는 반경 */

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
    expand: '<path d="M4 9.5V4h5.5M20 9.5V4h-5.5M4 14.5V20h5.5M20 14.5V20h-5.5"/>',
    shrink: '<path d="M9.5 4v5.5H4M14.5 4v5.5H20M9.5 20v-5.5H4M14.5 20v-5.5H20"/>',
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
      <button class="hbtn" data-local="log" title="지난 기록">${ico('scroll')}</button>
      ${FS.button('hbtn')}
      <button class="hbtn sysb" data-cmd="9" title="기능 — 저장 · 불러오기">${ico('gear')}</button>`;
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
      try { localStorage.setItem(FOLD_KEY(), p.classList.contains('folded') ? '1' : '0'); } catch (x) { /* noop */ }
    }
  });

  /* 화면 틀(HUD · 레일 · 대화창)을 켜고 끈다 — 타이틀 · 초기설정에서는 끈다 */
  function chrome(on) {
    $('#hud').classList.toggle('bare', !on);
    $('#cmdbar').classList.toggle('gone', !on);
    if (!on) { $('#citypane').classList.add('hidden'); msg(''); face(null); }
  }

  /* ── 전체 화면 ─────────────────────────────────────────────────────
   *  폰 · 태블릿에서 주소창 · 상태 막대를 걷는다. 단추는 타이틀 오른쪽 위 · HUD · 전투 바 세 곳.
   *  안드로이드는 전체 화면에 들면서 가로로 잠근다(가로 화면 전용 게임).
   *  아이폰 사파리는 영상 말고는 전체 화면을 허락하지 않는다 — 누르면 «홈 화면에 추가» 길을 알려 준다
   *  (index.html 의 apple-mobile-web-app-capable — 홈 화면에서 열면 주소창 없이 꽉 찬다).
   *  홈 화면 앱 · 앱 껍데기(Capacitor) 안에서는 이미 꽉 차 있으므로 단추를 숨긴다 (html.fsable 이 없으면 숨김).
   *  손가락은 stage 의 touchstart 를 막아 두어 click 이 오지 않는다 — «뗄 때»(touchend) 가 사용자 동작으로 인정된다.
   * ---------------------------------------------------------------- */
  const FS = (() => {
    const de = document.documentElement;
    const can = !!(de.requestFullscreen || de.webkitRequestFullscreen) &&
      (document.fullscreenEnabled || document.webkitFullscreenEnabled) !== false;
    const mm = q => !!(window.matchMedia && window.matchMedia(q).matches);
    const inApp = mm('(display-mode: fullscreen)') || mm('(display-mode: standalone)') || navigator.standalone === true ||
      !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
    const ios = /iPhone|iPod/.test(navigator.userAgent);
    const show = QS.get('fs') === '1' || (TOUCH && !inApp && (can || ios));
    de.classList.toggle('fsable', show);
    const cur = () => document.fullscreenElement || document.webkitFullscreenElement || null;
    const button = cls => `<button class="${cls || ''} fsb" data-local="fs" title="전체 화면" aria-label="전체 화면">` +
      `${ico('expand', 'fs-in')}${ico('shrink', 'fs-out')}</button>`;

    function hint() {
      let el = $('#fshint');
      if (el) { el.remove(); return; }
      el = document.createElement('div');
      el.id = 'fshint'; el.className = 'card'; el.setAttribute('data-local', 'fshint');
      el.innerHTML = `<div class="mh">${ico('expand')}전체 화면으로 즐기려면</div>
        <p>아이폰 사파리는 웹 페이지의 전체 화면을 막아 두었습니다.</p>
        <p>사파리 <b>공유</b> 메뉴의 <b>홈 화면에 추가</b>로 아이콘을 만들어 열면 주소창 없이 꽉 찬 화면으로 즐길 수 있습니다.</p>
        <p class="note">홈 화면에서 연 게임은 사파리와 저장 칸을 따로 씁니다.</p>
        <div class="mn">아무 곳이나 눌러 닫기</div>`;
      stage.appendChild(el);
    }
    let last = 0;
    async function toggle() {
      if (Date.now() - last < 600) return;           /* touchend 뒤 click 이 또 와도 한 번만 */
      last = Date.now();
      if (!can) { hint(); return; }
      try {
        if (cur()) { await (document.exitFullscreen ? document.exitFullscreen() : document.webkitExitFullscreen()); return; }
        await (de.requestFullscreen ? de.requestFullscreen({ navigationUI: 'hide' }) : de.webkitRequestFullscreen());
        if (screen.orientation && screen.orientation.lock) screen.orientation.lock('landscape').catch(() => { /* 못 잠그면 화면 맞춤이 돌려 준다 */ });
      } catch (e) { /* 브라우저가 거절하면 그대로 */ }
    }
    const sync = () => { de.classList.toggle('fson', !!cur()); fit(); };
    document.addEventListener('fullscreenchange', sync);
    document.addEventListener('webkitfullscreenchange', sync);
    const hit = e => e.target && e.target.closest && e.target.closest('[data-local="fs"]');
    document.addEventListener('touchend', e => { if (hit(e)) { e.preventDefault(); toggle(); } }, { passive: false });
    document.addEventListener('click', e => { if (hit(e)) toggle(); });
    /* 알림 판은 어디든 누르면 닫힌다 */
    document.addEventListener('pointerdown', e => {
      const h = $('#fshint');
      if (h && !hit(e)) h.remove();
    }, true);
    /* 타이틀 오른쪽 위 */
    const t = $('#title');
    if (t) t.insertAdjacentHTML('beforeend', button('tfs'));
    return { button, toggle };
  })();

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
        ${cmdIcon(i)}<span class="l">${CMDS[i]}</span>${i === 0 ? '<span class="sub">이 도시 마침 ▸</span>' : ''}<span class="n">${i}</span></div>`).join('');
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
  /* 접힘은 PC · 폰 따로 기억한다. 폰은 처음엔 접어 둔다 — 지도가 화면의 주인이다 */
  const FOLD_KEY = () => view.phone ? 'sgk3_fold_p' : 'sgk3_fold';
  function foldPref() {
    try { const v = localStorage.getItem(FOLD_KEY()); return v === null ? view.phone : v === '1'; } catch (e) { return view.phone; }
  }

  /* 이민족 부락의 카드 (js/tribes.js) — 군주도 장수도 없다. 병사 · 누구에게 조공하는가 · 맞닿은 고을 */
  function tribePane(st, id) {
    const p = $('#citypane');
    const { d, tb, lord, tribute, held } = Tribes.info(st, id);
    const mine = lord && lord.id === st.playerClan;
    const wasHidden = p.classList.contains('hidden');
    p.classList.remove('hidden');
    if (wasHidden) p.classList.toggle('folded', foldPref());
    const near = d.near.map(c => {
      const cc = st.cities[c], cl = cc && cc.clan >= 0 ? st.clans[cc.clan] : null;
      return `<span class="g ${cl && cl.id === st.playerClan ? '' : 'done'}">${CITIES[c - 1].name}${cl ? ` · ${cl.ruler}` : ''}</span>`;
    }).join('');
    const state = lord ? `<b class="${mine ? 'me' : ''}">${lord.ruler} 군에 복속</b>${tb.kin ? ' · 같은 겨레' : ''}` : '<b class="foe">홀로 선 부락</b> · 이민족';
    p.innerHTML = `
      <div class="hd"><span class="crest tribe ${lum(lord ? lord.color : d.color) > 0.62 ? 'light' : ''} lg" style="--c:${lord ? lord.color : d.color}">${d.glyph}</span>
        <div class="t"><div class="nm">${d.name}<small>${d.han}</small></div>
          <div class="ow">${state}</div></div>
        <button class="fold" data-local="fold" title="접기"><span class="fl"></span>${ico('up')}</button>
      </div>
      <div class="mini">
        <span>${ico('helmet')}<b>${fmt(tb.troops)}</b></span><span>${ico('coin')}<b>${lord ? '+' + fmt(tribute.gold) : '－'}</b></span>
        <span>${ico('rice')}<b>${lord ? '+' + fmt(tribute.rice) : '－'}</b></span>
        <em>군주도 이름난 장수도 없다</em>
      </div>
      <div class="tribe-note">${d.note}</div>
      <div class="st">
        ${ico('helmet')}<span class="k">병사</span>${gauge(tb.troops, 30000, 'r')}<span class="v">${fmt(tb.troops)}</span>
        <span class="sub">한 철(3달)에 바치는 조공</span>
        ${ico('coin')}<span class="k">금</span>${gauge(lord ? tribute.gold : 0, 600, 'g')}<span class="v">${lord ? fmt(tribute.gold) : '－'}</span>
        ${ico('rice')}<span class="k">군량</span>${gauge(lord ? tribute.rice : 0, 12000, 'a')}<span class="v">${lord ? fmt(tribute.rice) : '－'}</span>
      </div>
      <div class="tribe-how">${lord
        ? (mine ? `철마다(3 · 6 · 9 · 12월) ${held.length ? CITIES[held[0] - 1].name : '맞닿은 고을'}로 조공을 바친다. 맞닿은 고을을 모두 잃거나 부락이 커지면 들고일어난다`
                : `${lord.ruler} 군에 조공한다. 맞닿은 도시에서 출병해 이기면 우리 편으로 돌릴 수 있다`)
        : '맞닿은 도시에서 출병해 이기면 굴복해 철마다 조공을 바친다. 그대로 두면 때때로 이웃 고을을 노략질한다'}</div>
      <div class="gens"><div class="gh"><span>맞닿은 고을</span></div><div class="gl">${near}</div></div>`;
  }
  function cityPane(st, id) {
    const p = $('#citypane');
    if (!id) { p.classList.add('hidden'); return; }
    if (id > 100 && typeof Tribes !== 'undefined') return tribePane(st, id);
    const c = st.cities[id], d = CITIES[id - 1];
    const clan = c.clan >= 0 ? st.clans[c.clan] : null;
    const mine = clan && c.clan === st.playerClan;
    const wasHidden = p.classList.contains('hidden');
    p.classList.remove('hidden');
    if (wasHidden) p.classList.toggle('folded', foldPref());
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
        ${mine && st.cursorCity === id && typeof CityView !== 'undefined' && CityView.available()
          ? `<button class="inside" data-inside="1" title="성 안으로">${ico('castle')}<span>성 안</span></button>` : ''}
        <button class="fold" data-local="fold" title="접기"><span class="fl"></span>${ico('up')}</button>
      </div>
      <div class="mini">
        <span>${ico('helmet')}<b>${fmt(c.troops)}</b></span><span>${ico('coin')}<b>${fmt(c.gold)}</b></span>
        <span>${ico('rice')}<b>${fmt(c.rice)}</b></span><span>${ico('heart')}<b>${c.loyal}</b></span>
        <em>태수 ${c.governor || '－'} · 장수 ${gens.length}${mine ? ` · 행동 <b>${ready}</b>` : ''}</em>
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
    if (mine && st.cursorCity === id && typeof CityView !== 'undefined') CityView.preload(id);
  }

  /* ── 메뉴 ─────────────────────────────────────────────────────────
   *  명령에서 열린 메뉴는 레일의 그 단추 옆에 붙어 펼쳐지고,
   *  그 밖의 메뉴는 가운데 뜬다. 항목마다 한 줄 설명을 단다.
   * ---------------------------------------------------------------- */
  const DESC = {
    징병: '백성을 모아 병사를 늘린다', 훈련: '병사의 훈련도를 높인다 · 군량을 쓴다',
    출병: '이웃한 적 도시나 이민족 부락을 친다', 수송: '이웃한 아군 도시로 물자를 보낸다',
    탐색: '이 고을에 숨은 인재를 찾는다', 등용: '찾아낸 인재나 포로를 설득한다',
    이동: '무장을 이웃 아군 도시로 보낸다', 태수임명: '이 도시를 맡길 사람을 정한다',
    포상: '금을 내려 충성을 높인다', 추방: '무장을 내친다',
    동맹: '예물을 보내 손을 잡자고 청한다', 정전: '한동안 창을 거두자고 청한다', 동맹파기: '맺은 동맹을 깬다',
    도시일람: '천하 46 도시의 형편', 무장일람: '천하 무장의 능력', 세력일람: '세력별 땅과 군세',
    개발상황: '우리 도시들의 개발도', '자기세력 무장': '우리 무장의 능력과 충성',
    열전: '인물의 생애를 읽는다', 연표: '이번 천하에서 일어난 일', 이민족: '오환 · 강 · 산월 · 무릉만 · 남만의 형편',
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

  /* 다음에 열리는 메뉴에서 미리 짚을 항목 이름 — 성 안의 건물(병영 → 징병 …) */
  let presel = null;
  const preselect = name => { presel = name || null; };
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
    if (presel) {                                   /* 성 안의 건물이 고른 항목 (한 번만) */
      const k = P.findIndex(p => strip(p.name) === presel);
      if (k >= 0) sel = k;
      presel = null;
    }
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
      el.style.top = Math.max(BAR + 16, Math.min(view.h - el.offsetHeight - 24, top)) + 'px';   /* 창틀이 바깥으로 7px 나간다 */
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
          if (ev.target.closest && ev.target.closest('[data-inside]')) return { inside: true };   // 도시 카드의 «성 안»
          const t = ev.target.closest && ev.target.closest('[data-cmd]');      // 레일 · 폰 HUD 의 톱니(기능)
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
      <div class="mft"><span class="hint">${TOUCH ? '막대를 끌거나 단추로 고른다' : `<b>숫자</b> 입력 · <b>←→</b> ±${fmt(step)} · <b>↑↓</b> 끝으로`}</span>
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
    const list = CITIES.concat(typeof TRIBES !== 'undefined' ? TRIBES : []).filter(c => !valid || valid(c.id)).map(c => c.id);   /* 부락(101~)도 고를 수 있다 */
    if (!list.length) return null;
    let i = Math.max(0, list.indexOf(start || list[0]));
    const prev = st.cursorCity;
    const cv = typeof CityView !== 'undefined' && CityView.suspend();
    const bar = document.createElement('div');
    bar.className = 'card pickbar';
    center.appendChild(bar);
    $('#dock').style.visibility = 'hidden';
    const show = () => {
      const id = list[i], tribe = id > 100 && typeof Tribes !== 'undefined' ? Tribes.info(st, id) : null;
      const c = tribe ? { clan: -1, troops: tribe.tb.troops, gens: [] } : st.cities[id];
      const cl = c.clan >= 0 ? st.clans[c.clan] : null;
      st.cursorCity = id;
      cityPane(st, id);
      bar.innerHTML = `<div class="p">${prompt}  <span style="color:var(--tx-3)">· 지도를 눌러도 됩니다 (${i + 1}/${list.length})</span></div>
        <div class="row">
          <button class="btn icon" data-key="ArrowLeft">${ico('left')}</button>
          <div class="c">${tribe ? `<span class="crest tribe sm" style="--c:${tribe.lord ? tribe.lord.color : tribe.d.color}">${tribe.d.glyph}</span>` : crestOfClan(cl, 'sm')}
            <div><div class="nm">${placeOf(id).name}</div>
            <div class="ow">${tribe ? `<b>이민족</b> · ${tribe.lord ? tribe.lord.ruler + ' 군에 복속' : '홀로 선 부락'} · 병사 ${fmt(c.troops)}`
              : `${cl ? `<b>${cl.ruler} 군</b>` : '주인 없음'} · 병사 ${fmt(c.troops)} · 장수 ${c.gens.length}`}</div></div></div>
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
      if (cv) CityView.resume();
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
      <div class="mft"><span class="hint">${TOUCH
          ? (opt.multi ? '줄을 누르면 넣고 뺀다' : '한 번 누르면 살펴보고, 한 번 더 누르면 결정')
          : (opt.multi ? '<b>Space</b> 고르기 · <b>Enter</b> 결정' : '<b>↑↓</b> 고르기 · <b>Enter</b> 결정')} · <b>머리글</b>을 누르면 줄 세우기</span>
        <button class="btn" data-key="Escape">닫기 <span class="kbd">Esc</span></button>
        ${opt.multi || twoTap() ? `<button class="btn primary" data-key="Enter">${ico('check')}결정<span class="bn"></span> <span class="kbd">Enter</span></button>` : ''}</div>`);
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
      count();
    };
    /* 고른 수 — 머리 오른쪽과 결정 단추에 (최대가 있으면 «2 / 5») */
    const count = () => {
      const cnt = el.querySelector('.cnt'), bn = el.querySelector('.bn');
      if (cnt) cnt.innerHTML = `선택 <b>${chosen.size}</b>${opt.max ? ` / ${opt.max}` : ''}명`;
      if (bn) bn.textContent = opt.multi && chosen.size ? ` · ${chosen.size}명` : '';
    };
    /* 줄만 바꿀 때는 초상을 다시 그리지 않는다 */
    const mark = () => {
      sc.querySelectorAll('.row').forEach(r => {
        const i = +r.dataset.i;
        r.classList.toggle('sel', i === sel);
        r.classList.toggle('on', chosen.has(order[i]));
      });
      count();
      const cur = sc.querySelector('.row.sel');
      if (cur) cur.scrollIntoView({ block: 'nearest' });
      renderSide();
    };
    /* 마우스를 올리면 오른쪽에 그 무장을 보여 준다 (게임을 깨우지 않는다) */
    if (!TOUCH) sc.addEventListener('mouseover', e => {
      const r = e.target.closest && e.target.closest('.row');
      if (r && +r.dataset.i !== sel) { sel = +r.dataset.i; mark(); }
    });
    /* 최대를 넘으면 넣지 않고 수를 깜빡인다 */
    const toggle = i => {
      const gi = order[i];
      if (chosen.has(gi)) { chosen.delete(gi); return; }
      if (opt.max && chosen.size >= opt.max) {
        const c = el.querySelector('.cnt');
        if (c) { c.classList.remove('full'); void c.offsetWidth; c.classList.add('full'); }
        return;
      }
      chosen.add(gi);
    };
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
      <div class="mft"><span class="hint">${TOUCH ? (opt.pick ? '줄을 누르면 열전 · ' : '') + '<b>머리글</b>을 누르면 줄 세우기'
          : (opt.pick ? '<b>↑↓</b> 고르기 · <b>Enter</b> 열전 · ' : '<b>↑↓</b> 넘기기 · ') + '<b>←→</b> 한 쪽씩 · <b>머리글</b>로 줄 세우기'}</span>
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
  let sceneEl = null, sceneOn = false, sceneSpec = null;
  /* 폰 가로의 무대 틀 — 덮어 깔면 무대 그림의 위 · 아래가 잘린다(높이 540 에 그림 730).
   *  위를 무턱대고 자르면 옥좌의 군주 · 뒷벽의 단역이 머리째 나간다 — 그래서 이 장면에 «설 사람» 으로 잰다:
   *    가장 높은 머리(윗자리 · 미리 정한 자리 · 단역)는 화면 안에(위 10px),
   *    마주 선 두 사람(윗자리 · 맞은편)의 발은 대화창 위에(아래 168px — .vn.staged .box 의 폰 자리).
   *  덮어 깐 크기로 안 들어가면 무대를 줄인다 — 옆에 남는 곳은 흐린 무대 그림(img.fill)이 채운다.
   *  카메라(.cam)는 58% 높이를 원점으로 1.025~1.035 배 당겨 있으니 그 배율까지 넣어 잰다 */
  function phoneFrame(spec, r, h, top, VH) {
    const T = spec.theater, Z = 1.035, O = .58, zs = v => O + (v - O) * Z;
    const P = k => T.pos[k], face = T.order.find(k => k !== T.lead);
    const heads = [T.lead, face, ...Object.values(spec.reserve || {})].filter(P).map(k => P(k).y)
      .concat((T.extras || []).map(e => e.y));
    const feet = [T.lead, face].filter(P).map(k => P(k).y);
    if (!heads.length || !feet.length) return { w: h * r, h, top };
    const head = zs(Math.min(...heads) - T.man * 1.08), foot = zs(Math.max(...feet));   // 1.08 — 관 · 투구는 키 위로 솟는다
    const hi = 10, lo = VH - 168, span = foot - head;
    if (h * span > lo - hi) h = (lo - hi) / span;
    top = Math.min(Math.max(top, hi - h * head), lo - h * foot);
    top = Math.min(0, Math.max(VH - h, top));                                              // 그림 밖(빈 곳)이 위아래로 드러나지 않게
    return { w: h * r, h, top };
  }
  function scene(spec) {
    if (!spec || !spec.img) {
      sceneOn = false; sceneSpec = null; cast.length = 0;
      if (sceneEl) {
        const el = sceneEl; sceneEl = null;
        el.classList.add('out');
        setTimeout(() => el.remove(), 420);
      }
      return;
    }
    sceneOn = true; sceneSpec = spec; cast.length = 0; lastTalker = null;
    if (!sceneEl) {
      sceneEl = document.createElement('div');
      sceneEl.id = 'evstage';
      sceneEl.innerHTML = '<img class="fill" alt=""><div class="set"><div class="cam"><img class="bg" alt=""><div class="lights"></div>' +
        '<div class="figs"></div><canvas class="motes"></canvas></div><div class="fgl"></div></div><div class="vig"></div>';
      stage.insertBefore(sceneEl, center);
      camT0 = 0;
    }
    sceneEl.className = (spec.kind || '') + (spec.theater ? ' th' + (spec.inside ? ' in' : '') : '');
    /* 배우를 무대 빛에 맞춘다 — 어두운 실내에서 흰 옷이 떠 보이지 않게 (STAGE_LOOK.lum · warm) */
    sceneEl.style.setProperty('--lum', spec.lum || 1);
    sceneEl.style.setProperty('--warm', spec.warm == null ? .06 : spec.warm);
    const im = sceneEl.querySelector('img.bg'), set = sceneEl.querySelector('.set'), fill = sceneEl.querySelector('img.fill');
    /* 무대 그림을 화면에 «덮어» 깔되, 단역이 바닥에 붙어 있도록 그림과 같은 틀(.set)에 함께 둔다 */
    const fit = () => {
      const VW = view.w, VH = view.h, r = im.naturalWidth / im.naturalHeight, R = VW / VH;
      let w = r >= R ? VH * r : VW, h = r >= R ? VH : VW / r;
      /* 폰 가로는 위아래가 잘린다 — 명장면 한 장은 얼굴 · 관이 많은 위쪽을 살린다(위 22 : 아래 78 — 아래는 대화창이 덮는 자리).
       *  무대 틀은 선 사람이 다 보이게 자리를 고른다(phoneFrame) — 안 들어가면 무대를 줄이고 옆은 흐린 그림이 채운다 */
      let top = (VH - h) * (!view.phone ? .5 : spec.theater ? .8 : .22);
      if (view.phone && spec.theater) ({ w, h, top } = phoneFrame(spec, r, h, top, VH));
      Object.assign(set.style, { width: w + 'px', height: h + 'px', left: (VW - w) / 2 + 'px', top: top + 'px' });
      sceneEl.classList.toggle('pad', w < VW - 1);
      const c = sceneEl && sceneEl.querySelector('canvas.motes');
      if (c) { c.width = Math.round(w); c.height = Math.round(h); motes.length = 0; }
    };
    if (im.getAttribute('src') !== spec.img) { im.onload = fit; im.src = spec.img; fill.src = spec.img; } else if (im.naturalWidth) fit();
    if (spec.theater) theaterDress(spec.theater);
    else {
      sceneEl.querySelector('.figs').innerHTML = (spec.extras || []).map(e => figHtml(e.img, e.x, e.y, e.h, e.flip, 'extra')).join('');
      sceneEl.querySelectorAll('.fig.extra').forEach((el, i) => relightFig(el, spec.extras[i].img, !!spec.extras[i].flip, spec.extras[i]));
    }
    /* 앞가림 — 카메라에 가장 가까운 기둥 · 난간 · 가지. 흐리고 어둡게, 시차는 크게 */
    sceneEl.querySelector('.fgl').innerHTML = (spec.fg || []).map(f =>
      `<img class="fg${f.flip ? ' flip' : ''}" src="${f.img}" alt="" draggable="false" style="left:${f.x * 100}%;top:${(f.y - f.h) * 100}%;height:${f.h * 100}%">`).join('');
    /* 불빛 — 촛불 · 화로 자리에서 숨 쉬듯 흔들리는 따뜻한 빛 */
    sceneEl.querySelector('.lights').innerHTML = (spec.lights || []).map((l, i) =>
      `<i style="left:${l.x * 100}%;top:${l.y * 100}%;width:${(l.r || .12) * 200}%;--d:${(2.6 + (i % 3) * .7).toFixed(1)}s;--o:${l.o || .55}"></i>`).join('') +
      /* 빛줄기 — 창으로 비스듬히 드는 빛 (색: 낮은 따뜻하게, 달빛은 푸르게) */
      (spec.rays || []).map(r =>
      `<b class="ray${r.moon ? ' moon' : ''}" style="left:${r.x * 100}%;top:${r.y * 100}%;width:${r.w * 100}%;height:${r.h * 100}%;transform:rotate(${r.rot || 0}deg);--o:${r.o || .35}"></b>`).join('');
    motes.length = 0;
    if (!camRaf) camRaf = requestAnimationFrame(camLoop);
    /* 막이 오를 때 이미 서 있는 사람들 — 아직 말하지 않으니 모두 듣는 쪽 */
    (spec.cast || []).forEach(n => castActor(n, true));
  }
  /* 무대 빛으로 다시 칠한 몸 (js/relight.js) — 그림자는 주광 반대쪽으로 눕는다.
   *  칠하는 동안은 원래 그림이 서 있고, 다 되면 바꿔 끼운다. 그새 돌아섰으면 버린다 */
  function relightFig(el, src, flip, sp) {
    if (typeof Relight === 'undefined' || !sceneSpec || /\bs\b/.test(sceneEl.className)) return;
    const L = Relight.lightsFor(sceneSpec, sp);
    el.style.setProperty('--sk', Relight.shadowSide(L) > 0 ? '-42deg' : '42deg');
    const want = src + '|' + flip;
    el.dataset.want = want;
    Relight.url(src, flip, L).then(u => {
      if (el.dataset.want !== want) return;
      const b = el.querySelector('img.body');
      b.src = u; b.classList.remove('flip'); b.classList.add('lit');
    }).catch(() => { /* 원래 그림 그대로 */ });
  }
  /* 무대 위 사람 하나 — 발끝(x, y)에 키 h (무대 그림 기준 비). 접지 그림자 + 바닥에 눕힌 그림자.
   *  발끝을 아래(bottom)에 묶는다 — 앉은 · 꿇은 · 뒷모습 그림으로 키가 바뀌어도 발이 제자리에 남는다.
   *  몸 위에는 «가려진 빛»(.ao) — 옷자락이 바닥 쪽으로 갈수록 어두워져 바닥에 붙는다. 몸 그림을 그대로 가면으로 쓴다 */
  /* 사용자 속성 안의 url() 은 그것을 쓰는 css 파일(css/) 기준으로 풀린다 — 문서 기준 절대 주소로 넘긴다 */
  const absUrl = src => { try { return new URL(src, document.baseURI).href; } catch (e) { return src; } };
  const aoMask = src => `--m:url('${absUrl(src)}')`;
  const figHtml = (src, x, y, h, flip, cls, H) => (H && (h = H),
    `<div class="fig ${cls || ''}" style="left:${x * 100}%;bottom:${(1 - y) * 100}%;height:${h * 100}%;z-index:${Math.round(y * 1000)}">` +
    `<img class="cast${flip ? ' flip' : ''}" src="${src}" alt="" draggable="false"><i class="sh"></i>` +
    `<img class="body${flip ? ' flip' : ''}" src="${src}" alt="" draggable="false">` +
    `<i class="ao${flip ? ' flip' : ''}" style="${aoMask(src)}"></i></div>`);

  /* ── 배우 — 말하는 사람이 처음 입을 열 때 무대에 들어선다 ───────────
   *  전신 그림: 주요 인물은 PAINT.actors[영문키], 나머지는 역할별 공용 몸(장수 · 책사 · 군주 · 원로 …).
   *  자리는 무대마다 STAGE_LOOK.spots, 서로 마주 보게 돌려 세운다. */
  const cast = [];
  const ACTOR_KEY = {
    '제갈량': 'ZHUGELIANG', '유비': 'LIUBEI', '조조': 'CAOCAO', '관우': 'GUANYU', '장비': 'ZHANGFEI', '여포': 'LUBU',
    '손권': 'SUNQUAN', '주유': 'ZHOUYU', '사마의': 'SIMAYI', '동탁': 'DONGZHUO', '원소': 'YUANSHAO', '조운': 'ZHAOYUN',
    '서서': 'XUSHU', '사마휘': 'SIMAHUI', '손책': 'SUNCE', '손견': 'SUNJIAN',
  };
  const LORDS = new Set(['원술', '유표', '유장', '공손찬', '마등', '장로', '도겸', '공손도', '한복', '장수', '공융', '유언', '한수', '사섭', '유요', '왕랑', '엄백호', '헌제', '조비', '유선', '손호', '조예', '사마염', '유우', '손량', '손휴']);
  const SOUTH = new Set(['맹획', '맹우', '축융', '올돌골', '타사대왕', '목록대왕', '사마가', '대래동주', '아회남', '동도나']);
  const LADIES = new Set(['초선', '손상향', '대교', '소교', '견씨', '채문희', '황월영', '축융부인', '미부인', '감부인', '번씨', '변씨']);
  const ROLE_FIG = [[/전령|사자|파발|급보/, 'MESSENGER'], [/병사|군사|장졸|수문|파수|문지기/, 'GUARD_SPEAR'],
    [/백성|농부|노인|촌로|상인|아이/, 'PEASANT'], [/시녀|궁녀/, 'MAID'], [/서기|사관|관리/, 'SCRIBE']];
  function actorArt(name) {
    if (typeof PAINT === 'undefined') return null;
    const A = PAINT.actors || {}, F = PAINT.figures || {};
    if (ACTOR_KEY[name] && A[ACTOR_KEY[name]]) return A[ACTOR_KEY[name]];
    if (LADIES.has(name) && A.GEN_LADY) return A.GEN_LADY;
    if (SOUTH.has(name) && A.GEN_BARBARIAN) return A.GEN_BARBARIAN;
    const s = typeof GENERALS !== 'undefined' && GENERALS[name];
    if (!s) {
      for (const [re, f] of ROLE_FIG) if (re.test(name) && F[f]) return F[f];
      return A.GEN_STRATEGIST_B || null;
    }
    if (LORDS.has(name) && A.GEN_LORD) return A.GEN_LORD;
    const h = [...name].reduce((a, c) => a + c.charCodeAt(0), 0);
    const pick = ks => { const have = ks.filter(k => A[k]); return have.length ? A[have[h % have.length]] : null; };
    if (s[0] >= s[1]) return pick(['GEN_GENERAL_A', 'GEN_GENERAL_B']);
    return pick(['GEN_STRATEGIST_A', 'GEN_STRATEGIST_B', 'GEN_ELDER']);
  }
  function castActor(name, quiet) {
    if (!sceneEl || !sceneSpec || /\bs\b/.test(sceneEl.className)) return;
    if (sceneSpec.theater) return stageActor(name, quiet);
    let a = cast.find(c => c.name === name);
    if (!a) {
      const src = actorArt(name), spots = sceneSpec.spots || [];
      if (!src || !spots.length) return;
      const used = new Set(cast.map(c => c.spot));
      let spot = spots.findIndex((_, i) => !used.has(i));
      if (spot < 0) {                                   // 자리가 다 찼으면 가장 오래 말하지 않은 사람이 물러난다
        const old = cast.slice().sort((p, q) => p.last - q.last)[0];
        old.el.classList.add('leave'); setTimeout(() => old.el.remove(), 500);
        cast.splice(cast.indexOf(old), 1); spot = old.spot;
      }
      const sp = spots[spot], wrap = document.createElement('div');
      wrap.innerHTML = figHtml(src, sp.x, sp.y, sp.h, false, 'actor enter');
      const el = wrap.firstChild;
      sceneEl.querySelector('.figs').appendChild(el);
      a = { name, spot, el, x: sp.x, sp, src, last: 0 };
      cast.push(a);
      setTimeout(() => el.classList.remove('enter'), 30);
    }
    a.last = Date.now();
    /* 서로 마주 보게 — 다른 배우가 있으면 가장 가까운 쪽으로, 혼자면 무대 가운데 쪽으로.
     *  전신 그림은 모두 «왼쪽을 보고» 그렸다 → 오른쪽을 보면 뒤집는다 */
    for (const c of cast) {
      const others = cast.filter(o => o !== c);
      const tx = others.length ? others.reduce((m, o) => Math.abs(o.x - c.x) < Math.abs(m - c.x) ? o.x : m, others[0].x) : .5;
      const right = tx > c.x;
      c.el.querySelectorAll('img').forEach(i => { if (!i.classList.contains('lit')) i.classList.toggle('flip', right); });
      c.el.classList.toggle('talk', c === a && !quiet);
      if (c.el.dataset.want !== c.src + '|' + right) relightFig(c.el, c.src, right, c.sp);
    }
  }

  /* ── 무대 틀(js/theater.js) — 한 카메라 · 한 배율의 무대 ─────────────
   *  배우 그림은 정본 전신(MASTER 029~039)과 그것을 밑그림으로 그린 것(assets/art/cast) —
   *  모두 «오른쪽을 향한 3/4». 상대가 왼쪽이면 뒤집는다. 키는 어느 무대에서나 같다(THEATER.F.man).
   *  소품 · 단역 · 배우는 발끝(바닥에 닿는 점)의 깊이 순서로 겹친다. */
  let lastTalker = null;
  const CAST_KEY = Object.assign({}, ACTOR_KEY, { '맹획': 'MENGHUO' }, {
    /* 군주 31 — 시작 컷씬(js/openings.js)의 주인공. 그림이 없으면 예전처럼 공용 군주 몸(GEN_LORD)으로 내려온다 */
    '공손찬': 'GONGSUNZAN', '유장': 'LIUZHANG', '장로': 'ZHANGLU', '마등': 'MATENG', '유표': 'LIUBIAO', '원술': 'YUANSHU',
    '사섭': 'SHIXIE', '공손강': 'GONGSUNKANG', '왕랑': 'WANGLANG', '이각': 'LIJUE', '김선': 'JINXUAN', '도겸': 'TAOQIAN',
    '공융': 'KONGRONG', '유요': 'LIUYAO', '한수': 'HANSUI', '유선': 'LIUSHAN', '한복': 'HANFU', '유도': 'LIUDU',
    '엄백호': 'YANBAIHU', '조범': 'ZHAOFAN', '장연': 'ZHANGYAN', '장각': 'ZHANGJIAO', '하진': 'HEJIN', '공손탁': 'GONGSUNDU',
    '한현': 'HANXUAN', '마초': 'MACHAO', '조비': 'CAOPI', '조예': 'CAORUI', '사마사': 'SIMASHI', '관구검': 'GUANQIUJIAN', '육항': 'LUKANG',
  }, {
    /* 무대에 자주 서는 신하 — 초상(정본 얼굴)에서 새로 그린 35° 전신(2026-12-30 시범 넷부터) */
    '순욱': 'XUNYU', '육손': 'LUXUN', '여몽': 'LVMENG', '가후': 'JIAXU',
    '곽가': 'GUOJIA', '강유': 'JIANGWEI', '법정': 'FAZHENG', '방통': 'PANGTONG', '노숙': 'LUSU', '진궁': 'CHENGONG', '등애': 'DENGAI', '위연': 'WEIYAN',
    /* 주요 진영의 주요 문무관 48 (2026-12-31) — 앞 · 뒤 */
    '하후돈': 'XIAHOUDUN', '하후연': 'XIAHOUYUAN', '조인': 'CAOREN', '장료': 'ZHANGLIAO', '서황': 'XUHUANG', '장합': 'ZHANGHE',
    '순유': 'XUNYOU', '정욱': 'CHENGYU', '우금': 'YUJIN', '악진': 'YUEJIN', '방덕': 'PANGDE', '전위': 'DIANWEI', '조홍': 'CAOHONG',
    '만총': 'MANCHONG', '종회': 'ZHONGHUI', '조진': 'CAOZHEN',
    '안량': 'YANLIANG', '문추': 'WENCHOU', '전풍': 'TIANFENG', '저수': 'JUSHOU', '심배': 'SHENPEI', '고순': 'GAOSHUN', '진등': 'CHENDENG',
    '황충': 'HUANGZHONG', '마대': 'MADAI', '왕평': 'WANGPING', '관평': 'GUANPING', '마속': 'MASU', '마량': 'MALIANG', '장완': 'JIANGWAN',
    '비의': 'FEIYI', '황권': 'HUANGQUAN', '간옹': 'JIANYONG', '손건': 'SUNQIAN', '미축': 'MIZHU',
    '정보': 'CHENGPU', '황개': 'HUANGGAI', '한당': 'HANDANG', '장소': 'ZHANGZHAO', '감녕': 'GANNING', '태사자': 'TAISHICI', '주태': 'ZHOUTAI',
    '우번': 'YUFAN', '제갈근': 'ZHUGEJIN', '제갈각': 'ZHUGEKE', '능통': 'LINGTONG', '정봉': 'DINGFENG', '장굉': 'ZHANGHONG',
  });
  const ROLE_CAST = [[/전령|사자|파발|급보/, 'MESSENGER'], [/병사|군사|장졸|수문|파수|문지기/, 'SOLDIER'],
    [/아이|동자/, 'SERVANT_BOY'], [/노인|촌로|노옹/, 'VILLAGE_ELDER'], [/백성|농부|노인|촌로|상인/, 'PEASANT'], [/시녀|궁녀/, 'MAID'], [/서기|사관|관리|문관/, 'AIDE']];
  const castArt = k => (typeof PAINT !== 'undefined' && PAINT.cast && PAINT.cast[k]) || null;
  /* 이름 → 배우 그림 열쇠. 같은 공용 몸이 한 무대에 둘 서지 않게 이미 선 것은 피한다 */
  function castKey(name, taken) {
    const ok = k => castArt(k) && !(taken || []).includes(k) ? k : null;
    const pool = ks => { const have = ks.filter(ok); return have.length ? have[[...name].reduce((s, c) => s + c.charCodeAt(0), 0) % have.length] : null; };
    if (CAST_KEY[name] && castArt(CAST_KEY[name])) return CAST_KEY[name];
    if (LADIES.has(name)) return pool(['GEN_LADY']);
    if (SOUTH.has(name)) return pool(['GEN_BARBARIAN', 'MENGHUO']);
    const s = typeof GENERALS !== 'undefined' && GENERALS[name];
    if (!s) {
      for (const [re, f] of ROLE_CAST) if (re.test(name) && ok(f)) return f;
      return pool(['OFFICIAL', 'AIDE', 'GEN_STRATEGIST_B']);
    }
    if (LORDS.has(name)) return pool(['GEN_LORD']) || pool(['OFFICIAL']);
    if (s[0] >= s[1]) return pool(['GEN_GENERAL_A', 'GEN_GENERAL_B']) || pool(['SOLDIER']);
    return pool(['GEN_STRATEGIST_A', 'GEN_STRATEGIST_B', 'GEN_ELDER', 'OFFICIAL', 'AIDE']);
  }
  /* 그림의 키 — 머리 위로 솟은 창 · 깃 · 깃대는 키에 넣지 않는다(meta.top: 몸이 시작하는 높이 비) */
  function castH(key) {
    const M = PAINT.castMeta || {}, m = M[key] || M[key.split('@')[0]] || {};   // 뒷모습(@back)은 제 키를 따로 잰다
    if (m.s) return castH(GEST_RE.test(key) ? key.replace(GEST_RE, (x, b) => b ? '@back' : '') : key.split('@')[0]) * m.s;   // 몸짓 · 앉은 그림 — 바탕 몸 키의 몫
    return sceneSpec.theater.man * (m.k || 1) / (1 - (m.top || 0));
  }
  /* 말하는 사람은 «설명» 자세가 있으면 그것으로 (정본 POSE: 지휘 · 설명 · 보고 읽기 · 생각 · 문서 올리기 · 듣기) */
  const poseOf = (key, talking) => (talking && castArt(key + '@explain')) ? key + '@explain' : key;
  const propHtml = p => `<img class="prop" src="${p.img}" alt="" draggable="false" ` +
    `style="left:${p.x * 100}%;top:${(p.y - p.ay * p.h) * 100}%;height:${p.h * 100}%;z-index:${Math.round(p.y * 1000) - 1}">`;
  function theaterDress(T) {
    const figs = sceneEl.querySelector('.figs');
    const props = T.props.filter(p => PAINT.props && PAINT.props[p.k]).map(p => Object.assign({ img: PAINT.props[p.k] }, p));
    const taken = [];
    const extras = T.extras.map(e => { const k = castArt(e.fig) && !taken.includes(e.fig) ? e.fig : null; if (k) taken.push(k); return k && Object.assign({ key: k }, e); }).filter(Boolean);
    T.busy = extras.map(e => e.k); T.busyKeys = extras.map(e => e.key);
    figs.innerHTML = props.map(propHtml).join('') +
      extras.map(e => figHtml(castArt(e.key), e.x, e.y, 0, facing(e, { wx: 0, wy: 0 }, true).flip, 'extra th', castH(e.key))).join('');   // 단역은 무대 가운데를 본다
  }
  /* 개발용 — 무대 위에 자리(mark)를 점으로 찍는다:  UI.marks() */
  function marks() {
    const T = sceneSpec && sceneSpec.theater; if (!T) return;
    sceneEl.querySelector('.figs').insertAdjacentHTML('beforeend', Object.values(T.pos).map(p =>
      `<i class="mk" style="left:${p.x * 100}%;top:${p.y * 100}%"><b>${p.k}</b></i>`).join(''));
  }
  /* 어느 쪽을 보는가 — 배우 그림 넷(앞 · 앞 뒤집음 · 뒤 · 뒤 뒤집음)은 바닥의 네 축(+x · −y · −x · +y)을 본다(js/theater.js).
   *  보는 상대 쪽에 가장 가까운 축을 고른다. 얼굴이 보이는 앞모습에 조금 더 점수를 줘(FRONT) 비슷하면 앞으로 —
   *  등은 상대가 분명히 안쪽에 있을 때만. 윗사람과 뒷모습 그림이 없는 사람(창 · 활 병사 · 엎드린 관리)은 늘 앞으로 */
  const FRONT = .15;
  /* 탁자 위의 일을 말하는 대사 — 이때 사람들이 탁자를 내려다본다 */
  const FOCUS_LINE = {
    MAP_TABLE: /지도|계책|계략|책략|방책|샛길|길[을로이은]|성[을이은]|성벽|강[을이은]|물길|진[을이]|진영|군량|요충|관문|포위|매복|협공|퇴로|진군|출진|군을 나누|우회|건너|도강|나루|고개|산길|여기|이곳|이쪽|저쪽/,
    DESK: /문서|장부|서신|국서|글[을이]|기록|상소|조서|명부|호적|세금|곡식|둔전|창고|녹봉/,
  };
  let curLine = '';
  const AXES = [{ back: false, flip: false, v: [1, 0] }, { back: false, flip: true, v: [0, -1] },
    { back: true, flip: false, v: [-1, 0] }, { back: true, flip: true, v: [0, 1] }];
  function facing(c, t, noBack) {
    const dx = t.wx - c.wx, dy = t.wy - c.wy, n = Math.hypot(dx, dy) || 1;
    let best = AXES[0], bs = -9;
    for (const a of AXES) {
      if (a.back && noBack) continue;
      const sc = (dx * a.v[0] + dy * a.v[1]) / n + (a.back ? 0 : FRONT);
      if (sc > bs) { bs = sc; best = a; }
    }
    return best;
  }
  /* 탁자 둘레의 자리는 몸의 방향이 정해져 있다(js/theater.js HALF · pos.fv, 2027-01-02 지시) — 말하는 사람을 따라 돌지 않는다.
   *  등을 보일 자리인데 뒷모습 그림이 없는 사람(창 · 활 병사 · 엎드린 관리)과 윗사람은 그 쪽에 가장 가까운 앞모습으로 */
  function fixedFace(c) {
    const p = sceneSpec && sceneSpec.theater && sceneSpec.theater.pos[c.mark], v = p && p.fv;
    if (!v) return null;
    const a = AXES.find(x => x.v[0] === v[0] && x.v[1] === v[1]);
    const lead = c.mark === sceneSpec.theater.lead;
    if (!a.back || (!lead && castArt(c.key + '@back'))) return a;
    return facing(c, { wx: c.wx + v[0], wy: c.wy + v[1] }, true);
  }
  /* 그리기 — 얼굴 방향(c.face) · 말하는가(c.talking) · 몸짓(c.gest)으로 그림 하나를 고른다 */
  function paint(c, fade) {
    const f = c.face || AXES[0];
    let pose = c.seat ? c.key + '@seat' : f.back ? c.key + '@back' : poseOf(c.key, c.talking);
    if (c.look && !c.seat) { const k = c.key + (f.back ? '@back.look' : '@look'); if (castArt(k)) pose = k; }   // 탁자를 내려다본다
    if (c.gest && c.gest.n > 0) { const k = gestKey(c, c.gest.g, c.gest.n); if (castArt(k)) pose = k; }
    const src = castArt(pose), img = c.el.querySelector('img.body'), sh = c.el.querySelector('img.cast'),
      ao = c.el.querySelector('.ao');
    if (img.getAttribute('src') !== src) {
      /* 몸짓이 바뀔 때는 앞 그림을 잠깐 겹쳐 지운다 — 두 장뿐인 동작이 «툭» 바뀌지 않게 */
      if (fade && img.getAttribute('src')) {
        const gh = c.el.cloneNode(true); gh.classList.add('ghost'); gh.classList.remove('enter', 'leave');
        c.el.after(gh); requestAnimationFrame(() => requestAnimationFrame(() => gh.classList.add('out')));
        setTimeout(() => gh.remove(), GEST_FADE + 60);
      }
      img.src = src; sh.src = src; c.el.style.height = (castH(pose) * 100) + '%';
      if (ao) ao.style.setProperty('--m', `url('${absUrl(src)}')`);
    }
    img.classList.toggle('flip', f.flip); sh.classList.toggle('flip', f.flip);
    if (ao) ao.classList.toggle('flip', f.flip);
  }

  /* ── 몸짓 — 대사에 맞춰 두 장(사이 · 끝)으로 짧게, 아주 낮은 프레임으로 ──────────
   *  주먹을 불끈 쥐고 들기(fist) · 무릎 꿇고 아뢰기(kneel) · 팔을 아래로 뻗어 명하기(order) ·
   *  두 손을 모아 허리를 굽히기(bow — 공수 · 읍: 명을 받들 때, 국서 · 예물을 올릴 때).
   *  윗사람이 명을 내리면 곁의 신하들이 함께 읍하여 받는다 — 그 대사가 끝나면 함께 몸을 편다.
   *  그림: KEY@fist1 · KEY@fist2 (사이 · 끝), 등을 보일 때는 KEY@back.kneel1 … — 끝 그림이 없으면 선 그대로.
   *  사이 그림(1)은 없어도 된다 — 그때는 선 모습에서 끝 그림으로 겹쳐 바뀐다(GEST_FADE).
   *  대사 꼬리표(title)나 말에서 고른다. 끝 장을 대사 동안 붙들고, 대사가 끝나면 거꾸로 되돌린다.
   *  무릎 꿇은 사람은 다음에 제가 말할 때까지(또는 막이 내릴 때까지) 꿇은 채 윗사람을 본다. 한 장면에 몸짓 하나는 한 번씩 */
  const GEST_MS = 120, GEST_FADE = 160, GEST_RE = /@(back\.)?(fist|kneel|order|bow)\d$/;
  /* 윗사람의 말이 명령인가 — «…라.» 로 끝나는 줄(…이라 · …더라 · …니라 · …리라는 빼고) · «…하라» · «명한다»
   *  (되짚어 보기 /(?<!…)/ 는 옛 사파리에서 문법 오류라 쓰지 않는다) */
  const ORDER_LINE = /하라|(?:^|[^이더니리])라[.!…」"]*$|명한다|명하노라|봉하노라|임명하노라/m;
  const GEST = [
    ['bow', c => c.mark !== sceneSpec.theater.lead, /국서|예물을 올|혼서|읍하/,
      /명을 받들|받들겠|분부대로|삼가 |감읍|감사드립니다|그대로 아뢰겠|그대로 전하겠/],
    ['kneel', c => c.mark !== sceneSpec.theater.lead && cast.some(o => o.mark === sceneSpec.theater.lead),
      /보고|급보|아뢰|전령|복명/, /아뢰|아룁|급보|보고드|보고합|여쭙|사뢰|복명|분부대로|명을 받들|받들겠/],
    ['order', c => c.mark === sceneSpec.theater.lead, /명령|군령|하명/,
      /하라[!.…]|하라$|진군|출진|전군|명한다|명하노라|봉하노라|임명하노라|물러가라|베어라|쳐라|막아라|돌격/],
    ['fist', () => true, /결의|분노|맹세/,
      /반드시|맹세|기필코|목을 베|원수|용서하지|용서치|싸우겠|이기겠|맡겨 주|선봉|목숨을 걸|두고 보|끝장|결판|쳐부수/],
  ];
  const gestKey = (c, g, n) => `${c.key}@${c.face && c.face.back ? 'back.' : ''}${g}${n}`;
  /* 윗사람이 명을 내릴 때 — 곁의 신하들(앉은 사람 · 꿇은 사람 · 그림이 없는 사람은 빼고)이 읍하여 받는다 */
  function bowAll(lead) {
    for (const o of cast) {
      if (o === lead || o.seat || o.gest || !castArt(gestKey(o, 'bow', 2))) continue;
      o.gest = { g: 'bow', n: 0, grp: true }; gestTo(o, 2);
    }
  }
  function gestTo(c, n, done) {                 // 한 장씩 n 까지
    clearTimeout(c.gt);
    const step = () => {
      if (!cast.includes(c) || !c.gest) return;
      if (c.gest.n === n) { if (done) done(); return; }
      do c.gest.n += c.gest.n < n ? 1 : -1;     // 그림이 없는 사이 장은 건너뛴다
      while (c.gest.n !== n && c.gest.n !== 0 && !castArt(gestKey(c, c.gest.g, c.gest.n)));
      paint(c, true);
      c.gt = setTimeout(step, GEST_MS);
    };
    step();
  }
  function gestEnd(c, then) {
    if (!c.gest) { if (then) then(); return; }
    gestTo(c, 0, () => { c.gest = null; paint(c, true); if (then) then(); });
  }
  /* 대사 하나가 시작될 때 — 말하는 사람의 몸짓을 고른다 */
  function gestLine(name, text, title) {
    const c = sceneSpec && sceneSpec.theater && cast.find(o => o.name === name);
    if (!c || c.seat) return;                  // 옥좌에 앉은 군주는 앉은 채로 말한다
    const t = String(text || '').replace(/<[^>]+>/g, ''), l = String(title || '');
    let g = (GEST.find(([g, who, lre, tre]) => !(c.done || []).includes(g) && who(c)
      && castArt(gestKey(c, g, 2)) && (lre.test(l) || tre.test(t))) || [])[0];
    /* 신하들이 읍하는 명령(ORDER_LINE)이면 윗사람도 명하는 몸짓으로 — «가라. 놓치지 마라.» 에 손바닥만 펴지 않게 */
    if (!g && c.mark === sceneSpec.theater.lead && ORDER_LINE.test(t) && !(c.done || []).includes('order')
      && castArt(gestKey(c, 'order', 2))) g = 'order';
    const go = () => {
      if (!g) return;
      if (g === 'kneel' && !fixedFace(c)) {     // 아뢰는 이는 말을 받는 사람이 아니라 윗사람을 보고 꿇는다(탁자 둘레는 제자리 방향 그대로)
        const lead = cast.find(o => o.mark === sceneSpec.theater.lead);
        if (lead) c.face = facing(c, lead, !castArt(c.key + '@back'));
      }
      c.gest = { g, n: 0 }; (c.done = c.done || []).push(g); gestTo(c, 2);
    };
    if (c.gest) gestEnd(c, go); else go();     // 꿇어 있던 사람이 다시 말하면 먼저 일어선다
    if (c.mark === sceneSpec.theater.lead && (g === 'order' || ORDER_LINE.test(t))) bowAll(c);
  }
  /* 대사가 끝날 때 — 주먹 · 명하기는 되돌리고, 무릎은 그대로 */
  function gestAfter(name) {
    const c = sceneSpec && sceneSpec.theater && cast.find(o => o.name === name);
    if (c && c.gest && c.gest.g !== 'kneel') gestEnd(c);
    if (c && c.mark === sceneSpec.theater.lead) for (const o of cast) if (o.gest && o.gest.grp) gestEnd(o);   // 명이 끝나면 함께 몸을 편다
  }

  /* 대본(Events talk)이 화자를 미리 알려 줄 때 — 막이 오를 때 모두 제자리에 서 있게, 윗사람(군주)은 윗자리에.
   *  이미 무대에 선 사람은 그대로 두고, 새로 설 사람의 자리만 정한다 */
  function prestage(names, head) {
    if (!sceneOn || !sceneSpec || !sceneSpec.theater || typeof Stages === 'undefined' || !Stages.reserve) return;
    const st = typeof Game !== 'undefined' && Game.get ? Game.get() : null;
    const all = cast.map(c => c.name).concat(names.filter(n => !cast.some(c => c.name === n)));
    if (all.length === cast.length) return;
    const r = Stages.reserve(sceneSpec, all, st, head && all.includes(head) ? head : undefined);
    const taken = new Set(cast.map(c => c.mark));
    sceneSpec.reserve = Object.assign({}, r, sceneSpec.reserve || {});
    for (const n of all) if (!cast.some(c => c.name === n) && taken.has(sceneSpec.reserve[n])) delete sceneSpec.reserve[n];
    all.forEach(n => castActor(n, true));
  }

  function stageActor(name, quiet) {
    const T = sceneSpec.theater;
    let a = cast.find(c => c.name === name);
    if (!a) {
      const key = castKey(name, cast.map(c => c.key).concat(T.busyKeys || []));
      if (!key) return;
      const used = new Set(cast.map(c => c.mark).concat(T.busy || []));
      let mk = (sceneSpec.reserve || {})[name];
      if (!mk || used.has(mk)) mk = T.order.find(k => !used.has(k));
      if (!mk) {                                        // 자리가 다 찼으면 가장 오래 말하지 않은 사람이 물러난다
        const old = cast.filter(c => c.mark !== T.lead).sort((p, q) => p.last - q.last)[0];
        if (!old) return;
        old.el.classList.add('leave'); setTimeout(() => old.el.remove(), 500);
        cast.splice(cast.indexOf(old), 1); mk = old.mark;
      }
      /* 옥좌 무대의 군주는 앉은 그림(KEY@seat)이 있으면 옥좌에 앉는다 — 없으면 옥좌 곁에 선다 */
      const seat = mk === T.lead && T.seat && castArt(key + '@seat');
      const p = seat ? T.seat : T.pos[mk], wrap = document.createElement('div');
      wrap.innerHTML = figHtml(castArt(key), p.x, p.y, 0, false, 'actor th enter', castH(key));
      const el = wrap.firstChild;
      sceneEl.querySelector('.figs').appendChild(el);
      a = { name, key, mark: mk, el, x: p.x, y: p.y + (p.z || 0) * T.man / 1.75, wx: p.wx, wy: p.wy, last: 0, seat: !!seat };
      cast.push(a);
      for (const g of ['fist', 'kneel', 'order', 'bow']) for (const v of ['', 'back.']) for (const n of [1, 2]) {
        const u = castArt(`${key}@${v}${g}${n}`); if (u) new Image().src = u;     // 몸짓 그림을 미리 받아 둔다 — 바꿔 낄 때 깜박이지 않게
      }
      setTimeout(() => el.classList.remove('enter'), 30);
    }
    a.last = Date.now();
    const talker = quiet ? null : a;
    /* 바라보기 — 말하는 사람은 앞서 말한 사람(없으면 윗사람)을, 나머지는 말하는 사람을 본다.
     *  막이 오를 때(quiet)는 모두가 윗사람을, 윗사람은 마주 선 사람(짜임의 둘째 자리)을 본다.
     *  시선 규칙(2026-12-27): 대사가 탁자 위의 일 — 지도탁이면 계책 · 길 · 성 · 강, 책상이면 문서 · 장부 — 을 말하면
     *  말하는 사람과 탁자 곁의 사람들은 탁자를 내려다본다(KEY@look 그림이 있으면 그것으로). 윗사람은 남이 계책을 아뢸 때 그 사람을 본다.
     *  윗사람(군주)은 제가 지도를 두고 말할 때도 탁자가 아니라 사람을 보고 명한다(2026-12-27 지시) — 신하들만 탁자를 본다.
     *  가리키는 사람은 한 장면에 하나 — 말하는 사람만(2027-01-01). 탁자 곁의 나머지는 탁자 쪽으로 돌아서되 손은 들지 않는다.
     *  둘이 탁자 건너 서로를 가리키면 다투는 것처럼 읽혔다 */
    const lead = cast.find(c => c.mark === T.lead), face = cast.find(c => c.mark === T.order[1]);
    const focus = T.focus, onTable = !!(focus && talker && (FOCUS_LINE[focus.k] || /$^/).test(curLine));
    const near = c => focus && Math.hypot(c.wx - focus.wx, c.wy - focus.wy) < 2.1;
    for (const c of cast) {
      const others = cast.filter(o => o !== c);
      let t = null;
      c.look = false;
      if (onTable && c === talker && c !== lead) { t = focus; c.look = true; }
      else if (onTable && c !== lead && near(c)) t = focus;
      else if (talker && c !== talker) t = talker;
      else if (talker) t = (lastTalker && lastTalker !== c && cast.includes(lastTalker)) ? lastTalker : (lead && lead !== c ? lead : (face && face !== c ? face : null));
      else t = c === lead ? face || null : lead || null;
      if (!t && others.length) t = others.reduce((m, o) => Math.hypot(o.wx - c.wx, o.wy - c.wy) < Math.hypot(m.wx - c.wx, m.wy - c.wy) ? o : m, others[0]);
      c.talking = c === talker;
      /* 옥좌에 앉은 군주는 돌아앉지 않는다 — 옥좌가 보는 쪽(+x, 앉은 그림의 방향)으로 */
      if (c.seat) c.face = AXES[0];
      else if (fixedFace(c)) c.face = fixedFace(c);
      else if (!(c.gest && c.gest.g === 'kneel')) c.face = t ? facing(c, t, c === lead || !castArt(c.key + '@back')) : AXES[0];
      paint(c);
      c.el.classList.toggle('talk', c.talking);
    }
    if (talker) lastTalker = talker;
  }

  /* ── 카메라 · 공기 — 무대가 깔려 있는 동안만 도는 한 고리 ──────────
   *  층마다 시차가 다르다: 무대 0.5 · 사람 0.75 · 앞가림 1.8. 열릴 때 살짝 밀고 들어간다 */
  let camRaf = 0, camT0 = 0, camLast = 0;
  const mouse = { x: 0, y: 0 }, motes = [];
  stage.addEventListener('mousemove', e => {
    if (!sceneOn) return;
    const p = toStage(e.clientX, e.clientY);
    mouse.x = clamp01(p.x / view.w) * 2 - 1; mouse.y = clamp01(p.y / view.h) * 2 - 1;
  });
  const clamp01 = v => Math.max(0, Math.min(1, v));
  const cmx = { x: 0, y: 0 };
  function camLoop(t) {
    if (!sceneEl) { camRaf = 0; return; }
    if (!camT0) camT0 = t;
    const e = (t - camT0) / 1000, dt = camLast ? Math.min(.05, (t - camLast) / 1000) : .016; camLast = t;
    cmx.x += (mouse.x - cmx.x) * Math.min(1, dt * 2.2); cmx.y += (mouse.y - cmx.y) * Math.min(1, dt * 2.2);
    const push = Math.pow(Math.max(0, 1 - e / 1.8), 2) * .06;
    const z = 1.025 + .01 * Math.sin(e * .19) + push;
    const dx = Math.sin(e * .11) * 9 + cmx.x * 16, dy = Math.cos(e * .15) * 4 + cmx.y * 8;
    const st = sceneEl.style;
    st.setProperty('--z', z.toFixed(4)); st.setProperty('--dx', dx.toFixed(2)); st.setProperty('--dy', dy.toFixed(2));
    stepMotes(dt);
    camRaf = requestAnimationFrame(camLoop);
  }
  /* 먼지(실내) · 꽃가루(낮 바깥) · 반딧불(밤 바깥) · 눈 · 불티 */
  function stepMotes(dt) {
    const c = sceneEl.querySelector('canvas.motes'); if (!c || !c.width) return;
    const g = c.getContext('2d'), W = c.width, H = c.height, k = (sceneSpec && sceneSpec.atmo) || '';
    if (!k) { g.clearRect(0, 0, W, H); return; }
    const N = { dust: 46, pollen: 30, firefly: 22, snow: 120, ember: 50 }[k] || 0;
    while (motes.length < N) motes.push(newMote(k, W, H, motes.length < N * .9 && !motes.seeded));
    motes.seeded = true;
    g.clearRect(0, 0, W, H);
    for (const m of motes) {
      m.t += dt; m.x += (m.vx + Math.sin(m.t * m.w + m.p) * m.sw) * dt; m.y += m.vy * dt;
      const life = m.t / m.life;
      if (life >= 1 || m.y > H + 10 || m.y < -20 || m.x < -20 || m.x > W + 20) { Object.assign(m, newMote(k, W, H)); continue; }
      const a = Math.sin(Math.min(1, life) * Math.PI) * m.a;
      if (k === 'snow') { g.fillStyle = `rgba(240, 244, 250, ${a})`; g.beginPath(); g.arc(m.x, m.y, m.r, 0, 7); g.fill(); continue; }
      const col = k === 'ember' ? `255, ${150 + (m.p * 30 | 0)}, 70` : k === 'firefly' ? '226, 240, 150' : k === 'pollen' ? '250, 236, 196' : '255, 226, 176';
      const gr = g.createRadialGradient(m.x, m.y, 0, m.x, m.y, m.r * 3);
      gr.addColorStop(0, `rgba(${col}, ${a})`); gr.addColorStop(1, `rgba(${col}, 0)`);
      g.fillStyle = gr; g.fillRect(m.x - m.r * 3, m.y - m.r * 3, m.r * 6, m.r * 6);
    }
  }
  function newMote(k, W, H, seed) {
    const R = Math.random;
    const m = { t: 0, p: R() * 6.28, w: .5 + R(), x: R() * W, y: R() * H };
    if (k === 'snow') Object.assign(m, { y: seed ? R() * H : -10, vx: 8 + R() * 10, vy: 30 + R() * 40, sw: 14, r: .8 + R() * 1.8, a: .5 + R() * .4, life: 40 });
    else if (k === 'ember') Object.assign(m, { y: seed ? R() * H : H + 5, vx: 6 - R() * 12, vy: -(26 + R() * 40), sw: 18, r: .8 + R() * 1.4, a: .9, life: 6 + R() * 6 });
    else if (k === 'firefly') Object.assign(m, { vx: R() * 6 - 3, vy: R() * 6 - 3, sw: 10, r: 1.4 + R() * 1.2, a: .85, life: 4 + R() * 5 });
    else Object.assign(m, { vx: (k === 'pollen' ? 6 : 2) + R() * 4, vy: -2 - R() * 4, sw: 5, r: .7 + R() * 1.3, a: k === 'pollen' ? .5 : .42, life: 6 + R() * 8 });
    if (seed) m.t = R() * m.life * .8;
    return m;
  }

  /* ── 이벤트 제목 배너 ───────────────────────────────────────────── */
  /* 출전 표시 — 이 장면이 어디서 왔는가 (Stages.play 가 이벤트를 돌리는 동안 정한다).
   *  정사(正史) 기록과 연의(演義) 장면을 화면에서 바로 구별하게 하는 것이 이 게임의 얼굴이다 */
  const SOURCE = {
    annal: ['正史', '정사의 기록', 'src-annal'], renown: ['正史', '인물평 · 열전', 'src-annal'],
    talent: ['正史', '천거 · 열전', 'src-annal'],
    story: ['演義', '연의의 장면', 'src-story'], world: ['世事', '세상의 일', 'src-world'],
    prologue: ['序', '서막', 'src-world'],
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
          ${(typeof LORE !== 'undefined' && LORE[name]) ? `<div class="lore"><b><i class="seal">正史</i>정사에서는</b>${LORE[name]}</div>` : ''}</div>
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

  /* ── 도원의 세 형제 — 관우 · 장비는 유비를 «형님», 유비는 두 사람을 «아우» 라 부른다 ──────
   *  화자를 그때그때 고르는 대본(Events.talk 의 '@무' · 명령 장면의 사자 · 선봉)에는 «주공» 이 적혀 있다.
   *  그 입이 관우 · 장비이고 섬기는 군주가 손위 형제(유비, 장비에게는 관우도)이면 «형님» 으로 읽는다.
   *  주공 · 주군 · 명공 · 형님 모두 받침으로 끝나 뒤의 조사가 그대로 맞는다.
   *  유비(관우)가 같은 세력의 손아래 형제를 이름으로 부르는 줄머리(«관우, …» «장비는 …»)는 «아우» 로 —
   *  관우 · 장비 · 아우 모두 받침이 없다. */
  const ELDER = { '관우': ['유비'], '장비': ['유비', '관우'] };
  const YOUNGER = { '유비': ['관우', '장비'], '관우': ['장비'] };
  function kinTalk(name, text) {
    if (typeof text !== 'string' || !(ELDER[name] || YOUNGER[name])) return text;
    const st = typeof Game !== 'undefined' && Game.get ? Game.get() : null;
    const g = st && st.gens && st.gens[name];
    const cl = g && g.clan >= 0 ? st.clans[g.clan] : null;
    if (!cl) return text;
    if (ELDER[name] && ELDER[name].includes(cl.ruler)) {
      text = text.replace(/주공(?!근)|주군|명공/g, '형님').replace(new RegExp(`${cl.ruler}님`, 'g'), '형님');
    }
    (YOUNGER[name] || []).filter(b => st.gens[b] && st.gens[b].clan === g.clan).forEach(b => {
      text = text.replace(new RegExp(`(^|\\n)${b}(, |는 )`, 'g'), '$1아우$2');
    });
    return text;
  }

  /* ── 말풍선 이벤트 (원작의 초상화 + 말풍선) ─────────────────────── */
  async function speech(name, text, title) {
    text = kinTalk(name, text);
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
    /* 무대 틀 위에서 회화 초상이 없는 사람(촌로 · 전령 같은 역할 이름)은 이미 무대에 몸으로 서 있다 —
     *  도트 액자를 들이지 않고, 대화창은 초상 있는 사람과 같은 자리에 둔다(말할 때마다 창이 뛰지 않게) */
    const th = !!(sceneEl && /\bth\b/.test(sceneEl.className));
    /* S 급 그림 위에서 회화 초상이 없는 사람(동자 · 전령 같은 역할 이름)은 그림 속에 이미 있다 —
     *  도트 액자를 들이지 않고 이름판만 둔다(반실사 그림 옆 도트 얼굴은 결이 깨진다) */
    const bare = full && !src;
    wrap.className = 'vn staged' + (full ? ' full' : src || th ? ' big' : '') + (bare ? ' bare' : '') + (same ? ' same' : '');
    wrap.innerHTML = `<div class="scrim"></div>
      ${src && !full ? `<div class="hero"><img alt="${name}" src="${src}"></div>` : ''}
      <div class="box">${src && full ? `<img class="medal" alt="${name}" src="${src}">` : ''}<div class="plate"><b>${name}</b>${title && strip(title) !== name ? `<small>${title}</small>` : ''}</div>
        <div class="tx">${text}</div>${tapHint()}</div>`;
    if (!src && !th && !full) wrap.querySelector('.box').appendChild(faceBox(name, 'inbox'));
    curLine = text || '';
    castActor(name);
    if (th) gestLine(name, text, title);
    center.appendChild(wrap);
    lastSpeaker = name;
    remember(`${strip(title || name)} — ${text}`);
    try { await nextInput(); } finally { wrap.remove(); if (th) gestAfter(name); }
  }

  /* 성 안 — 그 자리에서 일하는 사람이 큰 초상과 함께 한마디(js/cityview.js).
   *  무대 대사와 같은 짜임(왼쪽 큰 초상 · 낮은 대화창 · 붓 획 이름판)을 무대 틀 없이 쓴다 */
  async function voice(name, text, title, src) {
    if (!src) return speech(name, text, title);
    const wrap = document.createElement('div');
    wrap.className = 'vn staged big voice';
    wrap.innerHTML = `<div class="scrim"></div><div class="hero"><img alt="${name}" src="${src}"></div>
      <div class="box"><div class="plate"><b>${name}</b>${title ? `<small>${title}</small>` : ''}</div>
        <div class="tx">${text}</div>${tapHint()}</div>`;
    center.appendChild(wrap);
    lastSpeaker = null;
    remember(`${name} — ${text}`);
    try { await nextInput(); } finally { wrap.remove(); }
  }

  /* 해설 — 시작 컷씬의 서막(js/openings.js). 그림 위 가운데 낮게, 이름판 자리에 연호 · 해 */
  async function narrate(text, title) {
    const wrap = document.createElement('div');
    wrap.className = 'vn staged full bare narr' + (sceneOn ? '' : ' noimg');
    wrap.innerHTML = `<div class="scrim"></div>
      <div class="box">${title ? `<div class="plate"><b>${title}</b></div>` : ''}<div class="tx">${text}</div>${tapHint(TOUCH ? '누르면 계속' : '누르면 계속 · Esc 건너뛰기')}</div>`;
    center.appendChild(wrap);
    lastSpeaker = null;
    remember(`${title ? strip(title) + ' — ' : ''}${text}`);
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
      ${tapHint(TOUCH ? '고르면 펼침 · 바깥을 누르면 닫기' : '고르면 펼침 · Esc 닫기')}`);
    const cells = [...el.querySelectorAll('.gi')];
    const mark = () => { cells.forEach((c, i) => c.classList.toggle('sel', i === sel)); cells[sel].scrollIntoView({ block: 'nearest' }); };
    mark();
    /* 펼침 — 한 폭을 화면 가득. ← → 로 본 장면끼리 넘긴다 */
    const seenIdx = items.map((it, i) => it.seen ? i : -1).filter(i => i >= 0);
    const leaf = (v, i) => {
      const it = items[i], k = seenIdx.indexOf(i) + 1;
      v.innerHTML = `<div class="gv"><img src="${it.img}" alt=""></div>
        <div class="cap"><span class="no">畫帖 · 第 ${k} 幅<em>全 ${seenIdx.length}</em></span><b>${it.title}</b></div>
        ${seenIdx.length > 1 ? '<i class="pg l">‹</i><i class="pg r">›</i>' : ''}${tapHint('← → 넘김 · 누르면 닫기')}`;
    };
    const open = async i => {
      if (!items[i].seen) return;
      const v = document.createElement('div');
      v.className = 'galview';
      leaf(v, i);
      center.appendChild(v);
      try {
        while (true) {
          const ev = await nextInput();
          const t = ev.t === 'click' && ev.target && ev.target.closest && ev.target.closest('.pg');
          const d = ev.k === 'ArrowRight' || (t && t.classList.contains('r')) ? 1
            : ev.k === 'ArrowLeft' || (t && t.classList.contains('l')) ? -1 : 0;
          if (!d) return;
          const j = seenIdx[(seenIdx.indexOf(i) + d + seenIdx.length) % seenIdx.length];
          if (j === i) continue;
          i = j; sel = i; mark(); leaf(v, i);
        }
      } finally { v.remove(); }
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
    pickCity, pickGeneral, table, speech, voice, confirm, report, remember, nextInput, isCancel, isOk,
    banner, source, bio, annal, narrate, scene, prestage, gallery, paintedFace, TOUCH, get BAR() { return BAR; }, view, toStage, castActor, actorArt, marks,
    cy, yl, gr, mg, og, rd, $,
    /* 새 화면(main.js)이 같이 쓰는 재료 */
    chrome, hud, ico, crest, crestOfClan, faceBox, fillFaces, faceSlot, modal, tapHint, asKey, fmt, twoTap,
    fsButton: FS.button, preselect,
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
