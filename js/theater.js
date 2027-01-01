/* =========================================================================
 *  무대 틀 — 모든 이벤트 무대가 «한 카메라 · 한 배율» 로 선다  (art/BIBLE.md §2-1)
 *
 *  무대 그림(assets/art/sets)은 모두 art/tools/stage_blockout.py 의 같은 정사영 카메라
 *  (35° 내려다봄 · 45° 돌림 · 가로 9.2 m)로 세운 밑그림 위에 그렸다. 그래서
 *    · 바닥의 한 점 (X, Y) m 가 화면 어디에 오는지 한 식으로 안다 (at)
 *    · 사람 키는 무대 어디에 서도, 어느 무대에서도 같다 — 화면 높이의 0.249 (1.75 m)
 *  무대는 바닥 가운데(연기 자리 C)를 비워 두고, 그 둘레에 «자리(mark)» 를 정해 둔다.
 *  이벤트는 사건의 종류(회의 · 알현 · 만남 · 군영)에 따라 사람을 자리에 배정한다 — 블로킹.
 *  좌표는 모두 무대 그림 기준 0~1 (u 가로 · v 세로, 발끝).
 * ========================================================================= */
const THEATER = (() => {
  /* art/stage/frame/frame.json */
  const F = { u: [.0768, .0768, -.167], v: [.0706, -.0705, .8104], man: .2493 };
  const C = [3.9, 6.6];
  const M = F.man / 1.75;                               // 1 m 높이 → 화면 세로
  const at = (dx, dy, z) => {
    const X = C[0] + dx, Y = C[1] + dy;
    return [+(F.u[0] * X + F.u[1] * Y + F.u[2]).toFixed(4), +(F.v[0] * X + F.v[1] * Y + F.v[2] - (z || 0) * M).toFixed(4)];
  };
  /* 소품 그림(1024², 같은 각도 · 3.4 m 폭) — 무대 높이에 대한 크기, 바닥 원점의 세로 자리 */
  const PROP = { h: 1024 / 301.2 * M, ay: .6445 };

  /* ── 바라보는 방향과 자리 ─────────────────────────────────────────
   *  배우 그림은 네 가지뿐이다: 앞 3/4 (그대로 · 뒤집음) · 뒤 3/4 (그대로 · 뒤집음).
   *  카메라가 45° 돌아 있어 이 넷은 바닥의 네 축과 꼭 맞는다 —
   *    앞 그대로 +x (화면 오른쪽 아래) · 앞 뒤집음 −y (왼쪽 아래) · 뒤 그대로 −x (왼쪽 위) · 뒤 뒤집음 +y (오른쪽 위).
   *  그래서 마주 보는 둘은 «한 축 위» 에 세운다: 안쪽(화면 위) 사람은 얼굴을, 앞쪽(화면 아래) 사람은 등을 보인다 — 견본 018.
   *  화면 가로로 나란히 세우면(예전 L · R) 둘 다 객석 쪽으로 45° 비껴 서서 서로를 보지 않는 것처럼 읽혔다.
   *  윗사람(H · T)은 늘 안쪽 끝에 — 등을 보이지 않는다. 셋째부터는 안쪽 줄(U, 얼굴)을 먼저, 앞쪽 줄(D, 등)은 나중에.
   *  자리는 C 기준 바닥 거리(m) [dx, dy, 높이 z]. 무대마다 그림 속 가구 · 병풍 · 벽을 1 m 남짓 비켜 고친다(SETS[].fix) */
  const LAYOUTS = {
    /* 지도탁(2.3 × 1.2 m, 긴 쪽이 +x) — 윗사람은 탁자 머리(−x 끝)에서 탁자를 따라 내려다보고, 맞은편은 탁자 발에서 등을 보인다.
     *  긴 변의 사람은 탁자 끝이 아니라 탁자를 본다: 안쪽(U)은 얼굴, 앞쪽(D)은 등(HALF · faceAxis) */
    table: { lead: 'H', order: ['F', 'U1', 'U2', 'D1', 'D2'], side: { lead: ['U1', 'D1'], face: ['U2', 'D2'] },
      marks: { H: [-1.85, 0], F: [1.85, -.3], U1: [-.55, 1.4], U2: [.64, 1.11], D1: [-.6, -1.45], D2: [.5, -1.5] } },
    /* 책상 · 찻상 · 향로상(1.5 × .8 m) — 같은 짜임을 좁게 */
    desk: { lead: 'H', order: ['F', 'U1', 'D1', 'U2'], side: { lead: ['U1', 'D1'], face: ['U2'] },
      marks: { H: [-1.35, .05], F: [1.4, -.15], U1: [-.3, 1.2], U2: [.8, 1.35], D1: [-.4, -1.25] } },
    /* 빈 바닥 — 둘이 +x 축 위에서 2 m 남짓 떨어져 마주 선다. 곁사람은 안쪽 오른쪽(U) · 앞쪽(D).
     *  그림 속 벽가 가구에서 떨어지게 가운데보다 조금 앞(화면 아래)으로 */
    open: { lead: 'H', order: ['F', 'U1', 'U2', 'D1', 'D2'], side: { lead: ['U1', 'D1'], face: ['U2', 'D2'] },
      marks: { H: [-.78, -.32], F: [1.35, -.31], U1: [-.92, .88], U2: [.47, 1.47], D1: [-.09, -1.93], D2: [2.57, .29] } },
    /* 옥좌 무대 — 용상은 비워 두고, 군주는 단 아래 깔개 위에 내려와 서서 신하들과 이야기한다(2026-12-27 지시).
     *  군주는 용상을 등지고 +x(화면 오른쪽 아래)를 본다. 마주 선 이(P)는 같은 축 앞쪽에서 등을, 곁의 신하(U)는 단 아래 안쪽에서 얼굴을,
     *  앞줄(D)은 깔개 아래쪽에서 등을 보인다 */
    throne: { lead: 'T', order: ['P', 'U1', 'U2', 'U3', 'D1'], side: { lead: ['U1', 'U2'], face: ['U3', 'D1'] },
      marks: { T: [-1.3, -1.2], P: [.55, -1.25], U1: [-.2, -.1], U2: [.85, .1], U3: [1.75, -.45], D1: [-.2, -2.55] } },
  };
  /* 탁자 크기의 반(m) — 탁자 둘레의 자리는 몸이 탁자를 향해 고정된다(2027-01-02 지시).
   *  자리에서 탁자 가장자리의 가장 가까운 점 쪽 축: 탁자 머리(H)는 +x(앞), 맞은편 끝(F)은 −x(등 — 군주와 마주 보며 탁자를),
   *  안쪽 긴 변(U)은 −y(앞 뒤집음 — 얼굴), 앞쪽 긴 변(D)은 +y(등 뒤집음). 말하는 사람을 따라 돌지 않고, 그 방향 안에서 읍 · 가리키기를 한다 */
  const HALF = { table: [1.15, .6], desk: [.75, .4] };
  const faceAxis = (wx, wy, cx, cy, [hx, hy]) => {
    const dx = Math.max(cx - hx, Math.min(cx + hx, wx)) - wx, dy = Math.max(cy - hy, Math.min(cy + hy, wy)) - wy;
    if (!dx && !dy) return null;
    return Math.abs(dx) >= Math.abs(dy) ? [Math.sign(dx), 0] : [0, Math.sign(dy)];
  };
  /* 벽가의 단역 자리(시위 · 시종) — 사람 자리와 겹치지 않는 둘레 */
  const GUARDS = { G1: [1.8, 2.1], G2: [-1.7, 1.7], G3: [3.96, .28] };
  /* 가운데 소품이 자리 짜임을 정한다 */
  const TABLE = { MAP_TABLE: 'table', DESK: 'desk', WINE_TABLE: 'desk', INCENSE: 'desk' };

  /* ── 무대마다: 기본 소품 · 짜임 · 자리 고침 ─────────────────────
   *  props: [소품, dx, dy]   fix: { '짜임.자리' 또는 '자리': [dx, dy, z] } — 그림 속 가구 · 병풍 · 물을 비켜 준 것.
   *  무대 그림을 바꾸면 다시 본다(scratchpad 의 survey: 자리 점 · 사람 세워 찍기) */
  const SETS = {
    /* 촛대는 탁자 안쪽 왼쪽 모서리(견본 018) — 탁자 발(맞은편 자리)에 서 있었다.
     *  U2 는 탁자 안쪽 긴 변, 병풍 앞 1 m(2027-01-02) — 탁자 발 바깥([2.4, .57])에 두면 탁자를 향할 때 맞은편 곁에서 등을 보였다 */
    COUNCIL:   { props: [['MAP_TABLE', 0, 0], ['CANDLE', -1.4, .9]], kind: 'council', fix: { G2: [-2.6, -.6], 'table.U2': [.7, 1.05] } },
    STUDY:     { props: [['DESK', 0, .1], ['CANDLE', -3.26, 1.04]], kind: 'meet' },
    /* 옥좌 무대 — 시위는 왼쪽 기둥 앞, 관리는 오른쪽 신하 줄 끝. 둘 다 병풍에서 떼었다 */
    THRONE:    { props: [], kind: 'audience', layout: 'throne', fix: { G1: [-2.15, -3.99], G2: [2.59, .58] },
                 /* 옛 자리 — 옥좌 발받침 위에 앉은 군주(KEY@seat). 용상을 비워 두기로 해 쓰지 않는다:  seat: [-1.98, -.32, .9] */
               },
    /* 화로는 탁자 발(맞은편 자리) 위에 놓여 있었다 — 오른쪽 궤짝 앞 거적으로.
     *  U2 는 탁자 안쪽 긴 변, 궤짝 왼쪽 앞(2027-01-02) — 탁자 발 바깥([1.76, .9])에서는 탁자를 향하면 등을 보였다 */
    CAMP:      { props: [['MAP_TABLE', 0, 0], ['BRAZIER', 2.41, .76], ['BANNER_STAND', -2.6, .2]], kind: 'camp',
      fix: { G1: [3.96, .28], 'table.U1': [-.54, 1.17], 'table.U2': [.45, 1.05] } },
    /* 주인의 상 · 병풍 · 침상 · 정자 · 제단이 화면 위쪽에 크게 그려진 무대 — 자리를 앞(화면 아래)으로 더 끌어낸다.
     *  1 m 남짓 떨어져도 서 있는 몸이 그림 속 상 · 침상 모서리를 가리면 «붙어 선» 것으로 읽힌다 — 머리까지 비키게 */
    BANQUET:   { props: [], kind: 'meet', fix: { H: [-.07, -1.4], F: [2.03, -1.4], U1: [-.44, -.15], U2: [1.79, .67], D1: [-.22, -2.41], D2: [2.78, -.83] } },
    CHAMBER:   { props: [['CANDLE', 1.1, 1.6]], kind: 'meet', fix: { H: [.27, -.86], F: [2.37, -.87], U1: [.08, .55], U2: [2.6, .77], D2: [3.21, -.6] } },
    PRISON:    { props: [['BRAZIER', 3.4, -.03]], kind: 'meet' },   // 화로가 맞은편 자리에 겹쳐 오른쪽 앞 기둥가로
    /* 사당 — 그림의 제단에 촛불 · 위패가 있어 바닥 가운데 향로상은 뺐다(사람을 제단에 밀어붙였다) */
    SHRINE:    { props: [], kind: 'meet', fix: { H: [-.53, -.68], F: [1.58, -.65], U1: [.8, 1.05], U2: [2.22, .65], D2: [-.07, -2.97] } },
    GARDEN:    { props: [], kind: 'meet', fix: { 'open.H': [-.68, -.93], 'open.F': [1.4, -.88] } },
    COTTAGE:   { props: [], kind: 'meet' },
    COURTYARD: { props: [], kind: 'meet' },
    WALL:      { props: [['BANNER_STAND', -2.4, .8]], kind: 'camp' },
    FIELD:     { props: [], kind: 'camp', fix: { G2: [-3.3, -1.1] } },
    RIVER:     { props: [], kind: 'meet' },
    PASS:      { props: [], kind: 'camp', fix: { G3: [3.31, 1.2] } },
    STREET:    { props: [], kind: 'meet' },
    VILLAGE:   { props: [], kind: 'meet' },
  };

  /* ── 사건의 종류 — 무대를 채우는 단역 [그림, 자리] (승인된 그림이 있는 것만 선다) ── */
  const KINDS = {
    council:  { extras: [['GUARD_SPEAR', 'G1'], ['AIDE', 'G2']] },
    audience: { extras: [['GUARD_HALBERD', 'G1'], ['GUARD_SPEAR', 'G3'], ['OFFICIAL', 'G2']] },
    camp:     { extras: [['SOLDIER', 'G1'], ['ARCHER', 'G2']] },
    meet:     { extras: [] },
  };

  /* 무대 하나를 꾸민다 — 자리 좌표 · 소품 · 단역. 이벤트가 고른 종류(kind)가 있으면 그것으로 */
  function dress(stage, kind, opts) {
    const S = SETS[stage] || { props: [], kind: 'meet' };
    const K = KINDS[kind || S.kind] || KINDS.meet;
    const propList = (opts && opts.props) || S.props;
    const mid = propList.find(([k, dx, dy]) => TABLE[k] && Math.abs(dx) < .4 && Math.abs(dy) < .4);
    const layout = S.layout || (mid ? TABLE[mid[0]] : 'open'), L = LAYOUTS[layout];
    const fix = {};
    for (const [k, d] of Object.entries(S.fix || {})) {
      const [a, b] = k.includes('.') ? k.split('.') : [null, k];
      if (!a || a === layout) fix[b] = d;
    }
    const pos = {};
    for (const [k, d] of Object.entries(Object.assign({}, GUARDS, L.marks, fix))) {
      const [u, v] = at(d[0], d[1], d[2]); pos[k] = { k, x: u, y: v, z: d[2] || 0, wx: d[0], wy: d[1] };
      if (mid && HALF[layout] && L.marks[k]) { const fv = faceAxis(d[0], d[1], mid[1], mid[2], HALF[layout]); if (fv) pos[k].fv = fv; }
    }
    const order = [L.lead, ...L.order.filter(k => pos[k])];
    const props = propList.map(([k, dx, dy]) => {
      const [u, v] = at(dx, dy); return { k, x: u, y: v, h: PROP.h, ay: PROP.ay };
    });
    const extras = (opts && opts.extras || K.extras).filter(([, m]) => pos[m]).map(([fig, m]) => ({ fig, ...pos[m] }));
    const seat = S.seat && (([dx, dy, z]) => { const [u, v] = at(dx, dy, z); return { k: 'seat', x: u, y: v, z, wx: dx, wy: dy }; })(S.seat);
    /* 시선이 머무를 곳 — 가운데 지도탁 · 책상(바닥 좌표). 대사가 그 위의 일(계책 · 문서)을 말할 때 사람들이 내려다본다(js/ui.js 시선 규칙) */
    const focus = mid && (mid[0] === 'MAP_TABLE' || mid[0] === 'DESK') ? { k: mid[0], wx: mid[1], wy: mid[2] } : null;
    return { pos, order, lead: L.lead, side: L.side, layout, props, extras, seat, focus, man: F.man };
  }

  return { at, dress, LAYOUTS, GUARDS, SETS, KINDS, F, PROP };
})();
