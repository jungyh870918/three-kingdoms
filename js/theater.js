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

  /* ── 자리 — C 를 기준으로 한 바닥 거리(m). 화면 가로로 마주 서는 둘(L · R)이 기본 ──
   *  L: 왼쪽에서 오른쪽을 본다   R: 오른쪽에서 왼쪽을 본다 (윗사람 자리)
   *  B · BL · BR: 뒤 줄(탁자 뒤에 셋이 나란히)   L2 · R2: 앞 줄 양 끝   F: 가장 앞   G1 · G2 · G3: 벽가의 시위 · 단역
   *  화면에서 서로 몸이 겹치지 않게 자리 사이를 «화면 가로 0.09 이상» 으로 벌려 두었다 (앞뒤로 선 둘은 그만큼 비껴 선다) */
  const MARKS = {
    R: [.95, .95], L: [-.95, -.95], B: [-.9, .9], BL: [-1.37, .2], BR: [-.33, 1.37],
    R2: [2.37, .89], L2: [-.82, -2.31], F: [.9, -.9], G1: [1.8, 2.1], G2: [-1.7, 1.7], G3: [3.96, .28],
  };

  /* ── 무대마다: 기본 소품 · 자리 고침 · 단 높이 ─────────────────────
   *  props: [소품, dx, dy]   marks: 자리 덮어쓰기 [dx, dy, 높이 z(m)]   lead: 윗사람 자리
   *  marks 덮어쓰기는 «그림이 그 자리에 가구 · 물을 그려 넣은 곳» 을 비켜 준 것 — 무대 그림을 바꾸면 다시 본다 */
  const SETS = {
    COUNCIL:   { props: [['MAP_TABLE', 0, 0], ['CANDLE', 1.7, -.1]], kind: 'council', marks: { G2: [-2.6, -.6] } },
    STUDY:     { props: [['DESK', 0, .1], ['CANDLE', -3.26, 1.04]], kind: 'meet' },   // 촛대는 B 자리와 겹쳤다 — 기둥 왼쪽 빈 바닥으로
    THRONE:    { props: [], kind: 'audience', marks: { T: [-2.3, .7, .6], G1: [.8, 1.4], R2: [2.33, .22] }, lead: 'T' },   // R2 는 청동 등잔대 밑동이었다
    CAMP:      { props: [['MAP_TABLE', 0, 0], ['BRAZIER', 2.0, -.6], ['BANNER_STAND', -2.6, .2]], kind: 'camp', marks: { G1: [3.96, .28], L2: [-.54, -3.1] } },   // L2 는 그림 속 바닥의 두루마리 위였다 — 그 앞으로
    BANQUET:   { props: [], kind: 'meet', marks: { R: [1.5, -.05], B: [-1.1, .05], R2: [2.7, .2] } },   // 상은 그림에 — 주인은 제 상 앞에
    CHAMBER:   { props: [['CANDLE', 1.1, 1.6]], kind: 'meet', marks: { L: [-.6, -1.4], B: [-.24, .91] } },   // B 는 침대 옆 모서리였다 — 침대 오른쪽 앞 바닥으로
    PRISON:    { props: [['BRAZIER', 1.9, -.4]], kind: 'meet' },
    SHRINE:    { props: [['INCENSE', 0, .2]], kind: 'meet', marks: { B: [-.6, .6] } },   // B 는 제단 앞 모서리였다
    GARDEN:    { props: [], kind: 'meet', marks: { R2: [1.5, -.6] } },
    COTTAGE:   { props: [], kind: 'meet' },
    COURTYARD: { props: [], kind: 'meet' },   // 무기대는 그림에 있다
    WALL:      { props: [['BANNER_STAND', -2.4, .8]], kind: 'camp', marks: { R: [1.2, -.2] } },   // 다섯 시드가 모두 R 에 화병 · 장을 그렸다 — 그 왼쪽 앞으로
    FIELD:     { props: [], kind: 'camp', marks: { G2: [-3.3, -1.1], B: [-.33, .14] } },   // 깃발대는 그림에 있다. B 는 큰 나무 줄기 뒤였다 — 줄기 앞으로
    RIVER:     { props: [], kind: 'meet' },
    PASS:      { props: [], kind: 'camp', marks: { G3: [3.31, 1.2] } },   // G3 는 앞쪽 울타리에 걸렸다
    STREET:    { props: [], kind: 'meet', marks: { R: [1.3, .6] } },   // R 은 그림 속 술통 앞으로. 수레(2.6, 2.2)는 화면 밖이라 뺐다
    VILLAGE:   { props: [], kind: 'meet' },
  };

  /* ── 블로킹 — 사건의 종류마다 «누가 어디에 서는가» ──────────────────
   *  lead: 윗사람(군주 · 주인)의 자리   order: 나머지가 말한 차례대로 들어설 자리
   *  extras: 무대를 채우는 단역 [그림, 자리] — 승인된 그림이 있는 것만 선다 */
  const KINDS = {
    council:  { lead: 'R', order: ['L', 'B', 'L2', 'R2', 'BL'], extras: [['GUARD_SPEAR', 'G1'], ['AIDE', 'G2']] },
    audience: { lead: 'T', order: ['L', 'L2', 'F', 'R2'], extras: [['GUARD_HALBERD', 'G1'], ['GUARD_SPEAR', 'G3'], ['OFFICIAL', 'BR']] },
    camp:     { lead: 'R', order: ['L', 'B', 'L2', 'R2', 'BL'], extras: [['SOLDIER', 'G1'], ['ARCHER', 'G2']] },
    meet:     { lead: 'R', order: ['L', 'L2', 'R2', 'B'], extras: [] },
  };

  /* 무대 하나를 꾸민다 — 자리 좌표 · 소품 · 단역. 이벤트가 고른 종류(kind)가 있으면 그것으로 */
  function dress(stage, kind, opts) {
    const S = SETS[stage] || { props: [], kind: 'meet' };
    const K = KINDS[kind || S.kind] || KINDS.meet;
    const pos = {};
    for (const [k, d] of Object.entries(Object.assign({}, MARKS, S.marks || {}))) {
      const [u, v] = at(d[0], d[1], d[2]); pos[k] = { k, x: u, y: v, z: d[2] || 0 };
    }
    const lead = S.lead || K.lead;
    const order = [lead, ...K.order.filter(k => k !== lead && pos[k])];
    const props = (opts && opts.props || S.props).map(([k, dx, dy]) => {
      const [u, v] = at(dx, dy); return { k, x: u, y: v, h: PROP.h, ay: PROP.ay };
    });
    const extras = (opts && opts.extras || K.extras).filter(([, m]) => pos[m]).map(([fig, m]) => ({ fig, ...pos[m] }));
    return { pos, order, lead, props, extras, man: F.man };
  }

  return { at, dress, MARKS, SETS, KINDS, F, PROP };
})();
