/* =========================================================================
 *  전투 — 16x9 육각 격자 전술전
 *  육각은 «뾰족한 위» 방향, 홀수 행이 반 칸 오른쪽으로 밀린다 (odd-r).
 *
 *  하루(라운드)마다 살아 있는 부대가 «빠른 순서»로 하나씩 움직인다 — 아군 · 적군이 섞여 번갈아.
 *  한 부대의 차례 : 옮기고 치기 / 계략 / 방어(다음 차례까지 받는 피해 −30%) / 대기(이 날의 맨 뒤로).
 *
 *  긴장을 만드는 규칙 (2026-12-13)
 *   총대장  양군에 하나씩(군주 → 태수 → 통솔 높은 이). 총대장이 무너지면 그 군이 진다.
 *           곁(2칸)의 아군은 더 세게 치고, 사기가 덜 꺾이고, 아침마다 사기를 더 찾는다.
 *   군량    공격측은 가져온 군량, 수비측은 성 안 군량으로 버틴다. 아침에 하루치가 모자라면 무너진다.
 *   반격    하루 한 번만. 먼저 친 쪽이 반격을 받고 뒤이어 치면 반격이 없다 — 치는 순서가 곧 전술.
 *   협공    과녁 곁에 붙은 아군 하나마다 +15% (셋까지). 사방이 막혀 무너지면 대개 포로가 된다.
 *   길목    적 곁 칸에 들어서면 멈춘다 — 앞줄이 뒷줄(총대장)을 지킨다.
 *   사기    부대가 무너지면 곁의 아군 사기가 꺾인다. 30 아래는 «동요» — 치지 못하고 반격도 약하다.
 *   계략    화계(바람 따라 번진다) · 혼란(한 차례 묶는다) · 고무(사기를 북돋우고 혼란을 걷는다).
 *   일기토  장수끼리 다섯 합 — 강공 · 견제 · 수비 (js/duel.js).
 * ========================================================================= */
const Battle = (() => {

  /* 판 — 촘촘한 칸 (2026-12-13: 16×9 → 20×11). js/battle_field.js 의 COLS · ROWS 와 같아야 한다.
   *  성: WALL_X 열이 성벽, 그 오른쪽이 성 안, 1 ~ ROWS-2 행. 성 한가운데 = 성 안 두 열 × MID±1 행 */
  const COLS = 20, ROWS = 11, TW = 32, TH = 29;
  const WALL_X = COLS - 3, IN_X = COLS - 2, MID = (ROWS - 1) >> 1, CY0 = 1, CY1 = ROWS - 2;
  const S = n => GENERALS[n] || [50, 50, 50, 50, 50, 50, 5, 1];
  const rr = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
  const rnd = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  /* 지형 0평지 1삼림 2산 3물 4성 */
  const TCOL = {
    0: ['#3c7a2c', '#4e9438'], 1: ['#1e5c22', '#2c7028'], 2: ['#7c6440', '#98805c'],
    3: ['#2c50c0', '#4470e0'], 4: ['#a8a090', '#c8c0b0'],
  };
  const TDEF = { 0: 1, 1: 1.2, 2: 1.4, 3: 0.75, 4: 1.45 };
  const TCOST = { 0: 1, 1: 2, 2: 3, 3: 3, 4: 1 };
  const WSPEED = { '기마': 6, '보병': 4, '노궁': 4, '강노': 3 };
  const WRANGE = { '기마': 1, '보병': 1, '노궁': 2, '강노': 3 };
  const WATK = { '기마': 1.3, '보병': 1.0, '노궁': 1.05, '강노': 1.15 };
  const WINIT = { '기마': 9, '보병': 6, '노궁': 5, '강노': 4 };          // 행동 순서 — 빠른 병종이 먼저
  const RANGED = w => w === '노궁' || w === '강노';
  const EAT = 25;                       // 병사 25명이 하루에 쌀 1석
  const MAX_DAYS = 20;                  // 스무 날 안에 성을 떨어뜨리지 못하면 공격측이 진다
  const DMG = 10.5;                     // 한 번 칠 때의 무게 — 평지에서 병사의 1/8 안팎
  const SHAKEN = 30;                    // 사기가 이 아래면 동요
  /* 불 — 지형별 [타는 날, 이웃으로 번질 확률]. 산 · 물 · 성은 타지 않는다 */
  const BURN = { 0: [2, .2], 1: [3, .42] };
  /* 바람 — NB 의 여섯 방향(동 · 서 · 북동 · 북서 · 남동 · 남서)을 따른다. 이름은 «불어오는 쪽» */
  const WIND_ANG = [0, 180, 60, 120, 300, 240];
  const WIND_ARROW = ['→', '←', '↗', '↖', '↘', '↙'];
  const WIND_NAME = ['서풍', '동풍', '남서풍', '남동풍', '북서풍', '북동풍'];

  /* 계략 — need: 지력 하한 · range: 시전 거리 */
  const TACTICS = [
    { k: 'fire', nm: '화계', need: 65, range: 4, desc: '숲 · 들에 불을 놓는다 — 바람을 타고 번진다' },
    { k: 'confuse', nm: '혼란', need: 60, range: 4, desc: '적 부대를 어지럽혀 한 차례 묶는다' },
    { k: 'rally', nm: '고무', need: 50, range: 3, desc: '아군의 사기를 북돋우고 혼란을 걷는다' },
    { k: 'taunt', nm: '도발', need: 70, stat: 'war', range: 3, desc: '적장을 욕보여 꾀어낸다 — 다음 차례에 이 부대를 치러 나온다' },
    { k: 'rock', nm: '낙석', need: 55, range: 2, desc: '산 위 · 산 곁에서만 — 바위를 굴려 적을 친다' },
  ];
  /* 계략에 쓰는 능력 — 도발은 무력, 나머지는 지력. 낙석은 산 위나 산 곁에 서 있어야 한다 */
  const statOf = (u, t) => t.stat === 'war' ? u.war : u.int;
  const onHill = u => B.grid[u.y][u.x] === 2 || nbrs(u.x, u.y).some(([a, b]) => inGrid(a, b) && B.grid[b][a] === 2);
  const tacOk = (u, t) => statOf(u, t) >= t.need && (t.k !== 'rock' || onHill(u));

  let B = null;   // 전투 상태

  /* ── 육각 격자 — 이웃 여섯 · 거리 ─────────────────────────────── */
  const NB = [[[1, 0], [-1, 0], [0, -1], [-1, -1], [0, 1], [-1, 1]],     // 짝수 행
              [[1, 0], [-1, 0], [1, -1], [0, -1], [1, 1], [0, 1]]];      // 홀수 행
  const nbrs = (x, y) => NB[y & 1].map(([dx, dy]) => [x + dx, y + dy]);
  const cube = (x, y) => { const q = x - (y - (y & 1)) / 2; return [q, y, -q - y]; };
  const hexDist = (ax, ay, bx, by) => { const a = cube(ax, ay), b = cube(bx, by); return Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]), Math.abs(a[2] - b[2])); };
  const inGrid = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;
  const key = (x, y) => x + ',' + y;
  const unkey = k => k.split(',').map(Number);

  /* ── 지형 생성 ──────────────────────────────────────────────────── */
  /* 산은 줄기로, 숲은 덩이로, 강은 한 줄기로 — 칸마다 따로 뽑지 않고 부드러운 잡음의 높은 곳부터 채운다.
   *  비율은 예전과 같다 (산지 도시: 산 28% · 숲 22% / 물가: 물 ≈20% · 숲 14% / 평지: 숲 12% · 산 6%) */
  function makeField(cityId) {
    const t = placeOf(cityId).t;
    const seed = (Math.random() * 1e9) | 0;
    const hsh = (x, y, k) => { let h = (x * 374761393 + y * 668265263 + (seed + k * 2246822519)) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
    const sm = v => v * v * (3 - 2 * v);
    const noise = (x, y, k) => {                       // 값 잡음 (격자 보간)
      const x0 = Math.floor(x), y0 = Math.floor(y), fx = sm(x - x0), fy = sm(y - y0);
      const a = hsh(x0, y0, k), b = hsh(x0 + 1, y0, k), c = hsh(x0, y0 + 1, k), d = hsh(x0 + 1, y0 + 1, k);
      return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
    };
    const g = Array.from({ length: ROWS }, () => Array(COLS).fill(0));
    /* 수비측 성 (오른쪽) : WALL_X 열이 성벽, 그 오른쪽이 성 안 · 공격측 집결지 0~2열 */
    const reserved = (x, y) => (x >= WALL_X && y >= CY0 && y <= CY1) || x < 3;
    for (let y = CY0; y <= CY1; y++) for (let x = WALL_X; x < COLS; x++) g[y][x] = 4;
    /* 강 — 물가 도시: 위에서 아래로 굽이치는 한 줄기, 여울 두 곳은 비운다 */
    if (t === 'w') {
      let x = rr(6, 11);
      const fords = new Set([rr(1, 3), rr(5, 6), rr(8, 9)]);
      for (let y = 0; y < ROWS; y++) {
        x = clamp(x + (Math.random() < .5 ? 0 : Math.random() < .5 ? -1 : 1), 4, WALL_X - 3);
        if (fords.has(y)) continue;
        g[y][x] = 3;
        if (Math.random() < .55 && !reserved(x + 1, y)) g[y][x + 1] = 3;
      }
      /* 강가의 늪 · 못 하나 */
      const lx = rr(4, WALL_X - 4), ly = rr(0, ROWS - 1);
      [[lx, ly], ...nbrs(lx, ly)].forEach(([a, b]) => { if (a >= 3 && b >= 0 && a < WALL_X - 1 && b < ROWS && Math.random() < .5) g[b][a] = 3; });
    }
    const free = [];
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) if (!reserved(x, y) && g[y][x] === 0) free.push([x, y]);
    const P = t === 's' ? { m: .28, f: .22 } : t === 'w' ? { m: .03, f: .14 } : { m: .06, f: .12 };
    const take = (frac, k, sx, sy, v) => {
      const n = Math.round(COLS * ROWS * frac);
      free.filter(([x, y]) => g[y][x] === 0 && !(v === 2 && nbrs(x, y).some(([a, b]) => g[b] && g[b][a] === 4)))   // 성벽 앞엔 산을 두지 않는다
        .map(([x, y]) => [x, y, noise(x / sx, y / sy, k) * .82 + hsh(x, y, k + 5) * .18])
        .sort((a, b) => b[2] - a[2]).slice(0, n).forEach(([x, y]) => { g[y][x] = v; });
    };
    take(P.m, 1, 3.4, 2.2, 2);          // 산줄기 — 옆으로 길게
    take(P.f, 2, 2.6, 2.6, 1);          // 숲 덩이
    return g;
  }

  /* ── 부대 배치 ──────────────────────────────────────────────────────
   *  총대장은 뒤 가운데, 나머지는 그 앞 · 옆. 수비측은 성 안(14~15열)과 성벽(13열) 위.
   *  prefer : 총대장 후보 이름 순서 (군주 · 태수) — 없으면 통솔 + 무력/2 가 가장 높은 이 */
  const SLOTS = { A: [[1, MID], [2, MID - 1], [2, MID + 1], [2, MID - 3], [2, MID + 3]],
                  D: [[COLS - 1, MID], [IN_X, MID - 1], [IN_X, MID + 1], [WALL_X, MID - 2], [WALL_X, MID + 2]] };
  function place(units, side, prefer) {
    const arr = units.map(u => {
      const bo = u.bonus || {};
      const st = u.name ? S(u.name) : null;
      const lead = (st ? st[4] : 40) + (bo.l || 0);
      const navy = (st ? st[5] : 40) + (bo.n || 0);
      const mo = clamp(58 + (u.train || 50) / 3 + (st ? st[3] / 10 : 0) + (side === 'D' ? 3 : 0), 20, 100);
      return {
        side, name: u.name, faceless: !u.name, tag: u.tag || null,      /* tag — 이름 없는 부대의 이름표(이민족 «오환 기병» …) */
        troops: u.troops, max: u.troops, morale: Math.round(mo),
        train: u.train || 50, weapon: u.weapon || '보병',
        lead, navy, bonus: bo,
        war: (st ? st[0] : 45) + (bo.w || 0),
        int: (st ? st[1] : 40) + (bo.i || 0),
        /* 네임드 — 무력 80 · 지력 85 · 통솔 80 가운데 하나라도 넘는 이름난 사람(무장 225 중 124). 싸움터에서 좀처럼 죽지 않는다 */
        fame: !!st && (st[0] >= 80 || st[1] >= 85 || st[4] >= 80),
        x: 0, y: 0, acted: false, alive: true,
        jit: Math.random(), countered: false, defend: false, confused: 0, waited: false, cmd: false,
      };
    });
    const named = arr.filter(u => !u.faceless);
    let cmd = null;
    for (const n of prefer || []) { cmd = named.find(u => u.name === n); if (cmd) break; }
    if (!cmd && named.length) cmd = named.slice().sort((a, b) => (b.lead + b.war / 2) - (a.lead + a.war / 2))[0];
    if (cmd) cmd.cmd = true;
    const order = cmd ? [cmd, ...arr.filter(u => u !== cmd)] : arr;
    order.forEach((u, i) => {
      const s = SLOTS[side][i] || [side === 'A' ? 1 + i % 2 : COLS - 1 - (i % 2), (1 + i * 2) % ROWS];
      if (!cmd && side === 'D' && i === 0) { u.x = IN_X; u.y = MID; return; }     // 장수 없는 성 — 성문 안쪽
      [u.x, u.y] = s;
    });
    arr.forEach(u => {                                 // 겹침 정리
      while (arr.some(o => o !== u && o.x === u.x && o.y === u.y)) u.y = (u.y + 1) % ROWS;
    });
    return arr;
  }

  /* ── 렌더 ───────────────────────────────────────────────────────── */
  /*  캔버스는 1280x648, 논리 좌표는 640x324 그대로 (마우스 · 격자 계산은 그대로).
   *  승인된 전장 그림(PAINT.battle)이 모두 있으면 회화 전장, 하나라도 없으면 도트 전장. */
  const TKEY = ['tex_plain', 'tex_forest', 'tex_mountain', 'tex_water', 'tex_castle'];
  const UKEY = { '보병': 'unit_infantry', '노궁': 'unit_archer', '강노': 'unit_crossbow', '기마': 'unit_cavalry' };
  const BIMG = {};
  function bimg(k) {
    if (typeof PAINT === 'undefined' || !PAINT.battle || !PAINT.battle[k]) return null;
    if (!BIMG[k]) {
      const im = new Image();
      im.onload = () => { if (B && B.fieldCache !== undefined) { B.fieldCache = null; drawField(); } };
      im.src = PAINT.battle[k];
      BIMG[k] = im;
    }
    return BIMG[k].complete && BIMG[k].naturalWidth ? BIMG[k] : null;
  }
  const paintedReady = () => TKEY.every(k => bimg(k)) && Object.values(UKEY).every(k => bimg(k));

  function drawField() {
    if (B && B.field) return BattleField.kick();      // 전장 그림은 매 프레임 스스로 그린다
    const cv = UI.$('#warmap'), g = cv.getContext('2d');
    const painted = paintedReady();
    cv.classList.toggle('painted', painted);
    g.setTransform(cv.width / (COLS * TW), 0, 0, cv.width / (COLS * TW), 0, 0);
    if (painted) return drawPainted(g);
    g.imageSmoothingEnabled = false;
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
      const t = B.grid[y][x], [c0, c1] = TCOL[t];
      g.fillStyle = c0; g.fillRect(x * TW, y * TH, TW, TH);
      g.fillStyle = c1;
      for (let j = 0; j < TH; j += 2) for (let i = ((j >> 1) & 1) * 2; i < TW; i += 4) g.fillRect(x * TW + i, y * TH + j, 2, 2);
      if (t === 2) { g.fillStyle = '#5c4828'; g.beginPath(); g.moveTo(x * TW + 8, y * TH + 28); g.lineTo(x * TW + 20, y * TH + 8); g.lineTo(x * TW + 32, y * TH + 28); g.fill(); g.fillStyle = '#c8b890'; g.fillRect(x * TW + 18, y * TH + 10, 4, 4); }
      if (t === 1) { g.fillStyle = '#123c14'; for (let k = 0; k < 3; k++) { const ox = x * TW + 6 + k * 11, oy = y * TH + 12 + (k % 2) * 8; g.fillRect(ox, oy, 8, 8); g.fillRect(ox + 3, oy + 8, 2, 4); } }
      if (t === 4) {
        const px = x * TW, py = y * TH;
        g.fillStyle = '#b0a894'; g.fillRect(px, py, TW, TH);
        g.fillStyle = '#8c8474';                                  // 석재 줄눈
        for (let j = 0; j < TH; j += 6) g.fillRect(px, py + j, TW, 1);
        for (let j = 0; j < TH; j += 12) for (let i = ((j / 6) & 1) * 10; i < TW; i += 20) g.fillRect(px + i, py, 1, TH);
        if (x === WALL_X) {                                       // 성벽 총안
          g.fillStyle = '#6c6454'; g.fillRect(px, py, 6, TH);
          g.fillStyle = '#e4dcc4';
          for (let j = 0; j < TH; j += 9) g.fillRect(px, py + j, 4, 5);
        }
        if (x === IN_X && y === MID) {                             // 성루 · 깃발
          g.fillStyle = '#7c2c14'; g.fillRect(px + 6, py + 8, TW - 12, TH - 12);
          g.fillStyle = '#c85028'; g.fillRect(px + 6, py + 8, TW - 12, 4);
          g.fillStyle = '#f8d040'; g.fillRect(px + 14, py + 2, 3, 8);
          g.fillStyle = B ? B.defColor : '#fff'; g.fillRect(px + 17, py + 2, 8, 5);
        }
      }
      g.strokeStyle = 'rgba(0,0,0,0.22)'; g.lineWidth = 1;
      g.strokeRect(x * TW + 0.5, y * TH + 0.5, TW - 1, TH - 1);
    }
    /* 이동 가능 표시 */
    if (B.mode === 'move' && B.sel) {
      g.fillStyle = 'rgba(255,255,255,0.22)';
      B.reach.forEach(k => { const [x, y] = k.split(',').map(Number); g.fillRect(x * TW + 2, y * TH + 2, TW - 4, TH - 4); });
    }
    if (B.mode === 'attack' && B.sel) {
      g.fillStyle = 'rgba(255,60,60,0.3)';
      B.targets.forEach(u => g.fillRect(u.x * TW + 2, u.y * TH + 2, TW - 4, TH - 4));
    }
    /* 부대 */
    B.units.filter(u => u.alive).forEach(u => {
      const px = u.x * TW, py = u.y * TH;
      const col = u.side === 'A' ? B.atkColor : B.defColor;
      g.fillStyle = '#000'; g.fillRect(px + 5, py + 6, 30, 20);
      g.fillStyle = col; g.fillRect(px + 6, py + 7, 28, 18);
      g.fillStyle = 'rgba(0,0,0,0.45)'; g.fillRect(px + 6, py + 21, 28, 4);
      g.fillStyle = u.morale > 60 ? '#40e040' : u.morale > 30 ? '#f8f000' : '#f04040';
      g.fillRect(px + 6, py + 21, Math.round(28 * u.morale / 100), 4);
      /* 병종 표식 */
      g.fillStyle = '#000';
      g.font = '11px Galmuri11, monospace'; g.textBaseline = 'top';
      const mark = { '기마': '騎', '보병': '步', '노궁': '弓', '강노': '弩' }[u.weapon] || '步';
      g.fillText(mark, px + 8, py + 9);
      g.fillStyle = '#fff';
      const nm = nameOf(u);
      const cl = (t, w) => Math.max(1, Math.min(640 - w, t));
      outline(g, nm, cl(px + 20 - nm.length * 5.5, nm.length * 11), py - 3, '#fff');
      const ts = String(u.troops);
      outline(g, ts, cl(px + 20 - ts.length * 3, ts.length * 6), py + 26, '#ffe080');
      if (u === B.sel) { g.strokeStyle = '#fff'; g.lineWidth = 2; g.strokeRect(px + 3, py + 4, 34, 24); }
      if (u.acted) { g.fillStyle = 'rgba(0,0,0,0.4)'; g.fillRect(px + 6, py + 7, 28, 18); }
    });
    /* 커서 */
    if (B.cursor) {
      g.strokeStyle = B.blink ? '#ffff00' : '#ff8000'; g.lineWidth = 2;
      g.strokeRect(B.cursor[0] * TW + 1, B.cursor[1] * TH + 1, TW - 2, TH - 2);
    }
  }

  /* 지형 층 — 평지를 깔고 숲 · 산 · 물 · 성을 부드러운 가장자리로 얹는다 (한 번 그려 둔다) */
  function fieldLayer() {
    if (B.fieldCache) return B.fieldCache;
    const W = COLS * TW * 2, H = ROWS * TH * 2;
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d');
    const tile = (gg, t, pad) => {
      for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++)
        if (B.grid[y][x] === t) gg.fillRect(x * TW * 2 - pad, y * TH * 2 - pad, TW * 2 + pad * 2, TH * 2 + pad * 2);
    };
    /* 지형 그림은 이음매 없는 타일이 아니라 한 장의 풍경 — 반복하지 않고 판 전체를 덮게 한 번 깐다.
     *  zoom 은 덮은 뒤 더 당겨 보는 배율 (지형마다 결이 겹쳐 보이지 않게 조금씩 다르게) */
    const tex = (gg, k, zoom) => {
      const im = bimg(k), iw = im.naturalWidth || im.width, ih = im.naturalHeight || im.height;
      const s = Math.max(W / iw, H / ih) * zoom, dw = iw * s, dh = ih * s;
      gg.drawImage(im, (W - dw) / 2, (H - dh) / 2, dw, dh);
    };
    tex(g, 'tex_plain', 1);
    for (const t of [3, 1, 2, 4]) {
      if (!B.grid.some(r => r.includes(t))) continue;
      const m = document.createElement('canvas'); m.width = W; m.height = H;
      const mg = m.getContext('2d');
      mg.filter = t === 4 ? 'blur(2px)' : 'blur(9px)';
      mg.fillStyle = '#fff'; tile(mg, t, t === 4 ? 0 : 4);
      mg.filter = 'none';
      mg.globalCompositeOperation = 'source-in';
      tex(mg, TKEY[t], t === 2 ? 1.25 : 1.1);
      if (t === 2 || t === 1) {           // 숲 · 산은 그늘을 조금 — 높이가 읽히게
        mg.globalCompositeOperation = 'source-atop';
        mg.fillStyle = 'rgba(20, 16, 8, .12)'; mg.fillRect(0, 0, W, H);
      }
      if (t === 3) {                       // 물은 조금 깊게, 물결 몇 줄
        mg.globalCompositeOperation = 'source-atop';
        mg.fillStyle = 'rgba(28, 58, 70, .28)'; mg.fillRect(0, 0, W, H);
        mg.strokeStyle = 'rgba(235, 240, 232, .35)'; mg.lineWidth = 1.6;
        for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
          if (B.grid[y][x] !== 3) continue;
          for (let k = 0; k < 2; k++) {
            const wx = x * TW * 2 + 14 + ((x * 7 + y * 13 + k * 29) % 40), wy = y * TH * 2 + 20 + k * 28;
            mg.beginPath(); mg.arc(wx, wy + 10, 12, Math.PI * 1.15, Math.PI * 1.85); mg.stroke();
          }
        }
      }
      g.drawImage(m, 0, 0);
    }
    /* 숲 · 산 표식 — 지도와 같은 그림(나무 무리 · 언덕 · 봉우리)을 칸마다, 위 줄부터 */
    const stamp = [];
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
      const t = B.grid[y][x], h = (x * 73856093 ^ y * 19349663) >>> 0;
      const jx = (h % 17) - 8, jy = ((h >> 5) % 9) - 4;
      if (t === 1) stamp.push(['spr_forest', x, y, 100 + (h % 3) * 8, jx, jy, h & 1]);
      if (t === 2) stamp.push(h % 3 === 0 ? ['spr_peak', x, y, 86, jx, jy, h & 1] : ['spr_hill', x, y, 128, jx, jy, h & 1]);
    }
    for (const [k, x, y, w, jx, jy, flip] of stamp) {
      const im = bimg(k); if (!im) continue;
      const h = w * im.naturalHeight / im.naturalWidth;
      const cx = x * TW * 2 + TW + jx, by = y * TH * 2 + TH * 2 - 6 + jy;
      g.save();
      g.fillStyle = 'rgba(10, 8, 4, .22)';
      g.beginPath(); g.ellipse(cx + 4, by - 2, w * .42, h * .14, 0, 0, Math.PI * 2); g.fill();
      g.translate(cx, by); if (flip) g.scale(-1, 1);
      g.drawImage(im, -w / 2, -h, w, h);
      g.restore();
    }
    /* 성벽 — 승인된 성벽 그림(spr_wall: 모서리 각루 둘 · 가운데 성문루)이 있으면 성벽 열에 세운다 */
    const wallIm = bimg('spr_wall');
    if (wallIm) {
      const y0 = CY0 * TH * 2 - 10, y1 = (CY1 + 1) * TH * 2 + 10, wh = y1 - y0, ww = wh * wallIm.naturalWidth / wallIm.naturalHeight;
      const cx = WALL_X * TW * 2 + 12;
      g.fillStyle = 'rgba(8, 6, 3, .30)'; g.fillRect(cx - ww / 2 + 10, y0 + 8, ww, wh);
      g.drawImage(wallIm, cx - ww / 2, y0, ww, wh);
    } else drawVectorWall();
    function drawVectorWall() {
    /* 성벽 — 성벽 열을 흙벽과 총안으로, 성 안 가운데에 성루 */
    g.save(); g.scale(2, 2);
    const wx = WALL_X * TW, wy0 = CY0 * TH, wy1 = (CY1 + 1) * TH;
    g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(wx - 3, wy0 + 4, 12, wy1 - wy0);
    const wall = g.createLinearGradient(wx, 0, wx + 12, 0);
    wall.addColorStop(0, '#6d5a40'); wall.addColorStop(.5, '#8f7a58'); wall.addColorStop(1, '#5a4a34');
    g.fillStyle = wall; g.fillRect(wx, wy0, 12, wy1 - wy0);
    g.fillStyle = '#4a3c2a';
    for (let y = wy0; y < wy1; y += 9) g.fillRect(wx - 2, y, 5, 5);
    g.strokeStyle = 'rgba(30,22,12,.6)'; g.lineWidth = 1; g.strokeRect(wx + .5, wy0 + .5, 11, wy1 - wy0 - 1);
    const tx = IN_X * TW + 6, ty = MID * TH + 2;
    g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(tx + 3, ty + 6, 30, 28);
    g.fillStyle = '#5e4a32'; g.fillRect(tx, ty + 14, 28, 18);
    g.fillStyle = '#7a2a1a'; g.fillRect(tx + 3, ty + 16, 22, 14);
    g.fillStyle = '#2a2018';
    g.beginPath(); g.moveTo(tx - 5, ty + 16); g.quadraticCurveTo(tx + 14, ty + 2, tx + 33, ty + 16); g.closePath(); g.fill();
    g.restore();
    }
    /* 격자 — 아주 옅게, 가장자리 그늘 */
    g.strokeStyle = 'rgba(20, 14, 6, .16)'; g.lineWidth = 1;
    for (let x = 1; x < COLS; x++) { g.beginPath(); g.moveTo(x * TW * 2 + .5, 0); g.lineTo(x * TW * 2 + .5, H); g.stroke(); }
    for (let y = 1; y < ROWS; y++) { g.beginPath(); g.moveTo(0, y * TH * 2 + .5); g.lineTo(W, y * TH * 2 + .5); g.stroke(); }
    const v = g.createRadialGradient(W / 2, H / 2, H * .35, W / 2, H / 2, W * .62);
    v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(10,6,2,.45)');
    g.fillStyle = v; g.fillRect(0, 0, W, H);
    return (B.fieldCache = c);
  }

  function drawPainted(g) {
    g.imageSmoothingEnabled = true;
    g.drawImage(fieldLayer(), 0, 0, COLS * TW, ROWS * TH);
    const box = (x, y, fill, line) => {
      g.fillStyle = fill; g.fillRect(x * TW + 1.5, y * TH + 1.5, TW - 3, TH - 3);
      g.strokeStyle = line; g.lineWidth = 1; g.strokeRect(x * TW + 1.5, y * TH + 1.5, TW - 3, TH - 3);
    };
    if (B.mode === 'move' && B.sel) B.reach.forEach(k => { const [x, y] = k.split(',').map(Number); box(x, y, 'rgba(255, 240, 200, .16)', 'rgba(240, 210, 140, .55)'); });
    if (B.pend) { const [x, y] = B.pend.u ? [B.pend.u.x, B.pend.u.y] : [B.pend.x, B.pend.y]; box(x, y, B.pend.u ? 'rgba(230, 60, 40, .35)' : 'rgba(255, 230, 160, .4)', '#fff2c8'); }
    if (B.mode === 'attack' && B.sel) B.targets.forEach(u => box(u.x, u.y, 'rgba(200, 40, 24, .26)', 'rgba(240, 90, 60, .8)'));
    if (B.zone) B.zone.forEach((v, k) => { const [x, y] = k.split(',').map(Number); box(x, y, 'rgba(200, 40, 24, .14)', 'rgba(240, 90, 60, .35)'); });
    if (B.tacTargets) B.tacTargets.forEach(k => { const [x, y] = k.split(',').map(Number); box(x, y, 'rgba(180, 140, 255, .2)', 'rgba(210, 190, 255, .7)'); });
    if (B.fire) B.fire.forEach((v, k) => { const [x, y] = k.split(',').map(Number); box(x, y, 'rgba(255, 120, 30, .45)', 'rgba(255, 200, 120, .9)'); });

    /* 부대 — 아래 줄부터 그려 앞뒤가 맞게 */
    const alive = B.units.filter(u => u.alive).sort((a, b) => a.y - b.y);
    for (const u of alive) {
      const cx = u.x * TW + TW / 2, by = u.y * TH + TH - 3;
      const col = u.side === 'A' ? B.atkColor : B.defColor;
      /* 그림자 · 세력색 받침 */
      g.fillStyle = 'rgba(0,0,0,.42)';
      g.beginPath(); g.ellipse(cx, by, 17, 5, 0, 0, Math.PI * 2); g.fill();
      g.strokeStyle = col; g.lineWidth = 2;
      g.beginPath(); g.ellipse(cx, by - 1, 16, 4.6, 0, 0, Math.PI * 2); g.stroke();
      if (u === B.sel) { g.strokeStyle = '#f5dc9c'; g.lineWidth = 1.4; g.beginPath(); g.ellipse(cx, by - 1, 19.5, 6.2, 0, 0, Math.PI * 2); g.stroke(); }
      /* 부대 그림 — 수비측은 왼쪽을 보게 뒤집는다 */
      const im = bimg(UKEY[u.weapon] || 'unit_infantry'), sz = 50;
      g.save();
      if (u.acted) g.filter = 'grayscale(.75) brightness(.72)';
      g.translate(cx, by + 2);
      if (u.side === 'D') g.scale(-1, 1);
      g.drawImage(im, -sz / 2, -sz + 2, sz, sz);
      g.restore();
      /* 깃발 */
      const fx = cx + (u.side === 'A' ? -16 : 16), fy = by - 42;
      g.strokeStyle = '#2a1f14'; g.lineWidth = 1; g.beginPath(); g.moveTo(fx, fy); g.lineTo(fx, fy + 18); g.stroke();
      g.fillStyle = col; g.fillRect(u.side === 'A' ? fx : fx - 8, fy, 8, 6);
      /* 이름 · 병력 */
      const nm = nameOf(u);
      g.font = '700 9px "Noto Serif KR", serif'; g.textBaseline = 'middle'; g.textAlign = 'center';
      const w = g.measureText(nm).width + 10, ny = u.y * TH - 1;
      const nx = clamp(cx, w / 2 + 1, COLS * TW - w / 2 - 1);
      g.fillStyle = 'rgba(14, 10, 7, .82)'; g.fillRect(nx - w / 2, ny - 5.5, w, 11);
      g.fillStyle = col; g.fillRect(nx - w / 2, ny - 5.5, 2, 11);
      g.fillStyle = '#f1e3c0'; g.fillText(nm, nx + 1, ny + .5);
      const bw = 26, bx = cx - bw / 2, bb = by + 3;
      g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(bx - .5, bb - .5, bw + 1, 3);
      g.fillStyle = u.morale > 60 ? '#7fc98a' : u.morale > 30 ? '#e0c060' : '#e0604a';
      g.fillRect(bx, bb, bw * u.morale / 100, 2);
      g.font = '600 7.5px "Noto Serif KR", serif';
      g.lineWidth = 2; g.strokeStyle = 'rgba(0,0,0,.85)'; g.strokeText(String(u.troops), cx, bb + 7);
      g.fillStyle = '#f5dc9c'; g.fillText(String(u.troops), cx, bb + 7);
      g.textAlign = 'start';
    }
    /* 커서 — 금빛 모서리 */
    if (B.cursor) {
      const x = B.cursor[0] * TW + 1, y = B.cursor[1] * TH + 1, w = TW - 2, h = TH - 2, k = 8;
      g.strokeStyle = B.blink ? '#f5dc9c' : '#c89a4a'; g.lineWidth = 1.6;
      g.beginPath();
      g.moveTo(x, y + k); g.lineTo(x, y); g.lineTo(x + k, y);
      g.moveTo(x + w - k, y); g.lineTo(x + w, y); g.lineTo(x + w, y + k);
      g.moveTo(x + w, y + h - k); g.lineTo(x + w, y + h); g.lineTo(x + w - k, y + h);
      g.moveTo(x + k, y + h); g.lineTo(x, y + h); g.lineTo(x, y + h - k);
      g.stroke();
    }
  }

  function outline(g, txt, x, y, col) {
    g.font = '11px Galmuri11, monospace'; g.textBaseline = 'top';
    g.fillStyle = '#000';
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) g.fillText(txt, x + dx, y + dy);
    g.fillStyle = col; g.fillText(txt, x, y);
  }

  /* 소리 켜고 끄기 — 전투 바의 작은 단추와 M 키 (js/sfx.js) */
  const optOn = k => { try { return localStorage.getItem(k) !== '0'; } catch (e) { return true; } };
  function toggleOpt() {
    try { localStorage.setItem('tk_sound', optOn('tk_sound') ? '0' : '1'); } catch (e) { /* 저장 못 하면 그대로 */ }
    if (typeof Sfx !== 'undefined' && optOn('tk_sound')) Sfx.drum(0, .8);
    drawHud();
  }
  function optButtons() {
    if (typeof Sfx === 'undefined' || !B.playerSide) return '';
    return `<span class="wopts" data-local="opts">` +
      `<button class="obtn${optOn('tk_sound') ? ' on' : ''}" data-opt="sound" title="소리 (M)">소리</button>` +
      UI.fsButton('obtn') + `</span>`;
  }

  /* ── 셈 도우미 ─────────────────────────────────────────────────── */
  const dist = (a, b) => hexDist(a.x, a.y, b.x, b.y);
  const unitAt = (x, y) => B.units.find(u => u.alive && u.x === x && u.y === y);
  const alive = side => B.units.filter(u => u.alive && (!side || u.side === side));
  const foesOf = u => B.units.filter(o => o.alive && o.side !== u.side);
  const other = side => side === 'A' ? 'D' : 'A';
  const sum = side => alive(side).reduce((s, u) => s + Math.max(0, u.troops), 0);
  const shaken = u => u.morale < SHAKEN;
  const nameOf = u => u.faceless ? (u.tag || '병사') : u.name;
  const cmdOf = side => B.units.find(u => u.cmd && u.side === side && u.alive);
  const nearCmd = (u, at) => {
    const c = cmdOf(u.side); if (!c || c === u) return false;
    const [x, y] = at || [u.x, u.y]; return hexDist(x, y, c.x, c.y) <= 2;
  };
  const inCenter = u => u.x >= IN_X && Math.abs(u.y - MID) <= 1;
  const burning = (x, y) => B.fire.has(key(x, y));
  const eat = side => Math.ceil(sum(side) / EAT);
  const daysLeft = side => { const s = B.supply[side]; if (!isFinite(s.rice)) return Infinity; const e = eat(side); return e ? Math.floor(s.rice / e) : 99; };
  const rangeOf = u => WRANGE[u.weapon] || 1;
  const initOf = u => WINIT[u.weapon] + u.lead / 25 + (u.cmd ? .4 : 0) + u.jit * .3;

  /* ── 이동 범위 — 적 곁 칸(길목)에 들어서면 멈춘다 · 불붙은 칸은 못 간다 ─── */
  function reachable(u) {
    const spd = WSPEED[u.weapon] || 3;
    const zoc = (x, y) => nbrs(x, y).some(([a, b]) => { const o = inGrid(a, b) && unitAt(a, b); return o && o.side !== u.side; });
    const seen = { [key(u.x, u.y)]: 0 }, q = [[u.x, u.y, 0]], out = new Set();
    while (q.length) {
      const [x, y, c] = q.shift();
      for (const [nx, ny] of nbrs(x, y)) {
        if (!inGrid(nx, ny) || burning(nx, ny)) continue;
        const t = B.grid[ny][nx];
        const nc = c + TCOST[t] + (t === 4 && u.side === 'A' ? 2 : 0);
        if (nc > spd) continue;
        const k = key(nx, ny);
        if (seen[k] !== undefined && seen[k] <= nc) continue;
        if (unitAt(nx, ny)) continue;
        seen[k] = nc; out.add(k);
        if (!zoc(nx, ny)) q.push([nx, ny, nc]);
      }
    }
    return out;
  }
  /* side 가 맞을 수 있는 칸 — 적이 다음 차례에 옮겨 가서 닿는 곳 전부 (only: 그 한 부대만) */
  function threatOf(side, only) {
    const out = new Map();
    for (const e of (only ? [only] : B.units.filter(o => o.alive && o.side !== side))) {
      if (e.confused || (!only && shaken(e))) continue;
      const r = rangeOf(e);
      for (const s of [key(e.x, e.y), ...reachable(e)]) {
        const [sx, sy] = unkey(s);
        for (let y = Math.max(0, sy - r); y <= Math.min(ROWS - 1, sy + r); y++)
          for (let x = Math.max(0, sx - r - 1); x <= Math.min(COLS - 1, sx + r + 1); x++) {
            const d = hexDist(sx, sy, x, y);
            if (d >= 1 && d <= r) { const k = key(x, y); out.set(k, Math.max(out.get(k) || 0, e.troops)); }
          }
      }
    }
    return out;
  }

  /* ── 치기 셈 — 예측과 실제가 같은 식을 쓴다 ─────────────────────────
   *  from: 치는 자리 · r1: 주사위(.85–1.15) · r2: 반격 주사위(.8–1.1) · mr: 사기 덧손실(1–4) */
  /* 무력 — 맨 앞에서 베는 장수가 센 부대는 더 세다 (활 · 노 부대는 덜) */
  const warK = u => RANGED(u.weapon) ? .85 + u.war / 400 : .65 + u.war / 200;
  function calc(a, d, from, r1, r2, mr) {
    const [fx, fy] = from;
    const t = B.grid[d.y][d.x], at = B.grid[fy][fx], water = t === 3;
    const lead = water ? d.navy : d.lead, alead = water ? a.navy : a.lead;
    const D = hexDist(fx, fy, d.x, d.y);
    let atk = a.troops / 100 * (1 + alead / 70) * WATK[a.weapon] * (a.morale / 100) * (0.5 + a.train / 100) * warK(a);
    if (a.weapon === '기마' && (t === 1 || t === 2)) atk *= 0.7;
    const blocked = RANGED(a.weapon) && D === 1;              // 붙은 활 · 노는 힘을 못 쓴다
    if (blocked) atk *= 0.6;
    const flank = Math.min(3, B.units.filter(o => o.alive && o !== a && o.side === a.side && !o.confused && hexDist(o.x, o.y, d.x, d.y) === 1).length);
    const aura = nearCmd(a, from);
    const mods = (1 + .15 * flank) * (aura ? 1.1 : 1) * (d.defend ? .7 : 1);
    const dmg = Math.max(30, Math.round(atk * DMG * r1 * mods / TDEF[t] / (1 + lead / 200)));
    const mdmg = Math.round((dmg / Math.max(1, d.max) * 90 * (1 + .25 * flank) + mr) * (d.cmd || nearCmd(d) ? .8 : 1));
    const left = d.troops - dmg, dm = d.morale - mdmg;
    const broke = left <= d.max * .08 || dm <= 0;
    let back = 0;
    if (!broke && D === 1 && !d.countered && !d.confused) {
      let ratk = left / 100 * (1 + (at === 3 ? d.navy : d.lead) / 70) * WATK[d.weapon] * (clamp(dm, 0, 100) / 100) * (0.5 + d.train / 100) * warK(d);
      if (dm < SHAKEN) ratk *= .5;
      if (d.defend) ratk *= 1.2;
      if (RANGED(d.weapon)) ratk *= .6;
      back = Math.max(20, Math.round(ratk * DMG * .5 * r2 / TDEF[at]));
    }
    return { dmg, mdmg, back, broke, flank, aura, blocked, D };
  }
  function forecast(a, d, from) {
    from = from || [a.x, a.y];
    const lo = calc(a, d, from, .85, .95, 1), hi = calc(a, d, from, 1.15, .95, 4), mid = calc(a, d, from, 1, .95, 2.5);
    return { lo: lo.dmg, hi: hi.dmg, mid: mid.dmg, back: mid.back, sure: lo.broke, maybe: hi.broke,
      flank: mid.flank, aura: mid.aura, blocked: mid.blocked, countered: d.countered && mid.D === 1 };
  }
  function forecastText(a, d, from) {
    const f = forecast(a, d, from), tags = [];
    if (f.flank) tags.push(`협공 +${f.flank * 15}%`);
    if (f.aura) tags.push('총대장 곁 +10%');
    if (d.defend) tags.push('적 방어 중 −30%');
    if (f.blocked) tags.push('붙어서 쏘는 활 −40%');
    if (d.cmd) tags.push('적 총대장 — 무너뜨리면 이긴다');
    return `${d.faceless ? '적' : UI.yl(d.name)} 병사 ${UI.rd('−' + f.lo + '~' + f.hi)}` +
      (f.back ? `　반격 ${UI.og('−' + f.back)} 안팎` : f.countered ? '　반격 없음 (오늘 이미 반격함)' : '　반격 없음') +
      (f.sure ? `　${UI.rd('궤멸')}` : f.maybe ? `　${UI.og('궤멸 가능')}` : '') +
      (tags.length ? `<br><small class="wtags">${tags.join(' · ')}</small>` : '');
  }

  /* ── 공격 ───────────────────────────────────────────────────────── */
  async function attack(a, d, log) {
    const aBefore = a.troops, dBefore = d.troops;
    const r = calc(a, d, [a.x, a.y], rnd(.85, 1.15), rnd(.8, 1.1), rr(1, 4));
    d.troops -= r.dmg;
    d.morale = clamp(d.morale - r.mdmg, 0, 100);
    log.push(`${nameOf(a)} → ${nameOf(d)} : ${UI.rd(r.dmg)}명 손실${r.flank ? ` · 협공 ${r.flank}` : ''}`);
    if (r.back) {
      a.troops -= r.back;
      a.morale = clamp(a.morale - Math.round(r.back / Math.max(1, a.max) * 70 * (a.cmd || nearCmd(a) ? .8 : 1)), 0, 100);
      d.countered = true;
      log.push(`${nameOf(d)}의 반격 : ${UI.rd(r.back)}명 손실`);
    }
    /* 결과를 먼저 정하고, 군집끼리 맞붙는 모습으로 보여 준다 (병력 숫자는 맞붙는 동안 깎인다) */
    if (B.field) await BattleField.attack(a, d, { aBefore, dBefore, dmg: r.dmg, rd: r.back, ranged: r.D > 1, quick: !B.playerSide });
    [d, a].forEach(u => { if (u.alive && (u.troops <= u.max * .08 || u.troops <= 0 || u.morale <= 0)) rout(u, log, undefined, u === d ? a : d); });
  }

  /* ── 무너짐 — 운명(전사 · 포로 · 퇴각)과 사기의 연쇄 ─────────────── */
  /* by — 이 부대를 무너뜨린 적 부대(맞붙어 싸운 때만). 불 · 낙석 · 사기의 연쇄 · 달아남에는 없다 */
  function rout(u, log, why, by) {
    if (!u.alive) return;
    u.alive = false; u.troops = Math.max(0, u.troops);
    const nm = nameOf(u);
    const boxed = nbrs(u.x, u.y).every(([x, y]) => { if (!inGrid(x, y) || burning(x, y)) return true; const o = unitAt(x, y); return o && o.side !== u.side; });
    if (u.faceless) log.push(`${nm} 부대가 궤멸했습니다`);
    else {
      const r = Math.random();
      let [pd, pc] = why === 'duel' ? [.25, .6] : boxed ? [.14, .84] : why === 'flee' ? [.04, .3] : [.16, .55];
      /* 이름난 장수는 장수 없는 병졸 · 불 · 낙석 · 무너지는 사기에는 좀처럼 목숨을 잃지 않는다 — 정사에서 장수가 싸움터에서 죽은 일은
       *  대개 이름난 적장에게 꺾였을 때(정군산의 하후연 — 황충, 번성의 방덕 — 관우). 무력이 높을수록 몸을 빼낸다. 일기토는 그대로 */
      /* 네임드는 더 드물게(2027-01-01 사용자 «전투 후에 장수가 너무 쉽게 죽는다 · 네임드는 잘 죽지 않게»):
       *  이름난 적장에게 꺾여도 죽는 일은 다섯에 하나꼴로, 병졸 · 불 · 사기에는 거의 없이 — 대신 사로잡히거나 빠져나간다.
       *  일기토에서 진 네임드도 절반으로. 하후연(무력 89)이 황충에게 꺾여 죽을 확률 .16 → 약 .02 */
      if (why !== 'duel') {
        const named = !!(by && !by.faceless), cap = pc - pd;
        pd *= (u.fame ? (named ? .2 : .06) : (named ? 1 : .25)) * (u.war >= 90 ? .45 : u.war >= 80 ? .65 : u.war >= 65 ? .85 : 1);
        pc = pd + cap * (named ? 1 : .7);
      } else if (u.fame) pd *= .5;
      if (r < pd) { u.fate = 'dead'; log.push(`${UI.rd(nm + ' 전사')}!`); }
      else if (r < pc) { u.fate = 'captured'; log.push(`${UI.og(nm)}가 ${boxed ? '퇴로가 막혀 ' : ''}붙잡혔습니다`); }
      else { u.fate = 'fled'; log.push(`${nm} 부대가 퇴각했습니다`); }
    }
    if (B.field) BattleField.float(u, u.fate === 'dead' ? '전사' : u.fate === 'captured' ? '포로' : '궤멸', '#ff8a6a', true);
    if (u.cmd) { B.cmdDown = u.side; log.push(UI.rd(`총대장 ${nm}이(가) 무너졌다 — 전군이 흩어진다!`)); return; }
    /* 곁의 아군은 사기가 꺾이고(총대장 곁은 덜), 곁의 적은 기세가 오른다 */
    const shook = [];
    for (const o of B.units) {
      if (!o.alive) continue;
      const dd = hexDist(o.x, o.y, u.x, u.y);
      if (o.side === u.side && dd <= 2) { o.morale = clamp(o.morale - (o.cmd || nearCmd(o) ? 5 : 9), 0, 100); shook.push(o); }
      if (o.side !== u.side && dd === 1) o.morale = clamp(o.morale + 4, 0, 100);
    }
    shook.filter(o => o.alive && o.morale <= 0).forEach(o => rout(o, log));
  }

  /* ── 불 ─────────────────────────────────────────────────────────── */
  /* gen — 몇 다리 건너 붙은 불인가. 멀리 번진 불일수록 약해져 며칠 안에 사그라든다 */
  function ignite(x, y, gen = 0) {
    if (!inGrid(x, y)) return false;
    const t = B.grid[y][x], k = key(x, y);
    if (!BURN[t] || B.fire.has(k) || B.burnt.has(k)) return false;
    B.fire.set(k, BURN[t][0]); B.fireGen.set(k, gen); return true;
  }
  function scorch(u, log, k = 1) {
    if (!u.alive) return;
    const n = Math.max(20, Math.round(u.troops * rnd(.08, .13) * k));
    u.troops -= n; u.morale = clamp(u.morale - Math.round(10 * k), 0, 100);
    log.push(`${nameOf(u)} 부대가 불길에 휩싸였습니다 : ${UI.rd(n)}명 손실`);
    if (B.field) BattleField.hit(u, n, { col: '#ffb15a' });
    if (u.troops <= u.max * .08 || u.morale <= 0) rout(u, log);
  }
  /* 아침마다 — 불 속의 부대가 타고, 바람 아래로 번지고, 다 탄 칸은 재가 된다 */
  function fireTick(log) {
    if (!B.fire.size) return;
    const next = new Map(), spread = [];
    for (const [k, left] of B.fire) {
      const [x, y] = unkey(k), gen = B.fireGen.get(k) || 0;
      const u = unitAt(x, y); if (u) scorch(u, log);
      NB[y & 1].forEach(([dx, dy], j) => {
        const nx = x + dx, ny = y + dy; if (!inGrid(nx, ny)) return;
        const t = B.grid[ny][nx]; if (!BURN[t]) return;
        const d = Math.abs(((WIND_ANG[j] - WIND_ANG[B.wind]) % 360 + 540) % 360 - 180);
        const f = d === 0 ? 2.2 : d === 60 ? 1.3 : d === 120 ? .5 : .2;
        if (Math.random() < BURN[t][1] * f * Math.pow(.6, gen)) spread.push([nx, ny, gen + 1]);
      });
      if (left > 1) next.set(k, left - 1); else { B.burnt.add(k); B.fireGen.delete(k); }
    }
    B.fire = next;
    let n = 0;
    for (const [x, y, g] of spread) if (ignite(x, y, g)) { n++; const u = unitAt(x, y); if (u) scorch(u, log, .7); }
    if (n) log.push(`불길이 ${WIND_NAME[B.wind]}을 타고 번집니다`);
  }

  /* ── 계략 ───────────────────────────────────────────────────────── */
  const canTac = u => !u.faceless && TACTICS.some(t => tacOk(u, t));
  function tacTargets(u, t) {
    const out = new Set();
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
      const d = hexDist(u.x, u.y, x, y); if (d > t.range) continue;
      const o = unitAt(x, y), k = key(x, y);
      if (t.k === 'fire' && d >= 1 && BURN[B.grid[y][x]] && !B.fire.has(k) && !B.burnt.has(k) && !(o && o.side === u.side)) out.add(k);
      if (t.k === 'confuse' && o && o.side !== u.side && !o.confused && !(o.calm >= B.round)) out.add(k);   // 막 깨어난 부대는 하루 동안 다시 걸리지 않는다
      if (t.k === 'rally' && o && o.side === u.side) out.add(k);
      if (t.k === 'taunt' && o && o.side !== u.side && !o.taunt && !o.confused) out.add(k);
      if (t.k === 'rock' && o && o.side !== u.side && d >= 1) out.add(k);
    }
    return out;
  }
  function tacChance(u, t, x, y) {
    const o = unitAt(x, y), forest = B.grid[y][x] === 1;
    if (t.k === 'fire') return Math.round(o ? clamp(55 + (u.int - o.int) + (forest ? 15 : 0), 10, 95) : clamp(62 + (u.int - 65) / 2 + (forest ? 15 : 0), 30, 95));
    if (t.k === 'confuse') return Math.round(clamp(45 + (u.int - o.int) * 1.3 - (o.cmd ? 10 : 0), 5, 90));
    if (t.k === 'taunt') return Math.round(clamp(45 + (u.war - o.int) * .9 - (o.cmd ? 15 : 0), 5, 90));    // 무력으로 꾀고, 지력으로 참는다
    if (t.k === 'rock') return Math.round(clamp(60 + (u.int - o.int) / 2 + (B.grid[u.y][u.x] === 2 ? 10 : 0), 25, 95));
    return Math.round(clamp(70 + u.int / 5, 70, 97));
  }
  const rallyAmt = u => 12 + Math.floor(u.int / 6);
  function tacText(u, t, x, y) {
    const o = unitAt(x, y), p = UI.yl(tacChance(u, t, x, y) + '%');
    if (t.k === 'fire') return `${t.nm} — ${o ? UI.yl(nameOf(o)) + ' 부대 위' : (B.grid[y][x] === 1 ? '숲' : '들')}에 불 · 성공 ${p}　${WIND_NAME[B.wind]} ${WIND_ARROW[B.wind]} 쪽으로 번진다`;
    if (t.k === 'confuse') return `${t.nm} — ${UI.yl(nameOf(o))} (지력 ${o.int}) 을 한 차례 묶는다 · 성공 ${p}`;
    if (t.k === 'taunt') return `${t.nm} — ${UI.yl(nameOf(o))} (지력 ${o.int}) 를 꾀어낸다 · 성공 ${p}${B.grid[o.y][o.x] === 4 ? '　성 밖으로 끌어낸다' : ''}`;
    if (t.k === 'rock') return `${t.nm} — ${UI.yl(nameOf(o))} 병사 ${UI.rd('−' + Math.round(o.troops * .09) + '~' + Math.round(o.troops * .13))} · 사기 −8 · 성공 ${p}`;
    return `${t.nm} — ${UI.yl(nameOf(o))} 사기 +${rallyAmt(u)}${o.confused ? ' · 혼란을 걷는다' : ''} · 성공 ${p}`;
  }
  async function pickTactic(u) {
    const list = TACTICS.map(t => {
      const low = statOf(u, t) < t.need, hill = t.k === 'rock' && !onHill(u), none = !low && !hill && !tacTargets(u, t).size;
      return { label: t.nm, dis: low || hill || none, desc: t.desc,
        meta: low ? `${t.stat === 'war' ? '무력' : '지력'} ${t.need}` : hill ? '산 곁에서만' : none ? '과녁 없음' : `${t.range}칸` };
    });
    const i = await UI.menu(list, { title: `${u.name}의 계략<small style="font-size:.6em;opacity:.72;margin-left:.6em;font-weight:400">지력 ${u.int} · 무력 ${u.war}</small>`, center: true, width: 420 });
    return i === null || list[i].dis ? null : TACTICS[i];
  }
  async function doTactic(u, t, x, y, log) {
    const o = unitAt(x, y), p = tacChance(u, t, x, y), ok = Math.random() * 100 < p;
    const nm = nameOf(u), slow = B.playerSide ? 1 : 0;
    let from = null;                          // 낙석은 시전자 곁의 산 가운데 과녁에 가장 가까운 산에서 굴러 내려온다
    if (t.k === 'rock') from = [[u.x, u.y], ...nbrs(u.x, u.y)].filter(([a, b]) => inGrid(a, b) && B.grid[b][a] === 2).sort((p, q) => hexDist(p[0], p[1], x, y) - hexDist(q[0], q[1], x, y))[0] || null;
    if (B.field) BattleField.cast(u, t.k, x, y, ok, from);
    if (typeof Sfx !== 'undefined' && B.playerSide) {
      if (t.k === 'fire' && ok) Sfx.flame(.15, 1.8); else if (t.k === 'rally' && ok) Sfx.drum(0, 1.1);
      else if (t.k === 'taunt') { Sfx.roar(0, 1, .9); Sfx.drum(.1, .8); } else if (t.k === 'rock' && ok) { Sfx.impact(.4, 1.3); Sfx.thud(.5, 1); Sfx.impact(.62, .9); } else Sfx.whoosh(0, .7);
    }
    await sleep(520 * slow);
    if (!ok) {
      const seen = o && o.side !== u.side && o.int >= u.int + 15;
      if (seen) u.morale = clamp(u.morale - 5, 0, 100);
      log.push(`${nm}의 ${t.nm} — ${seen ? UI.og(nameOf(o) + '에게 간파당했습니다') : '실패했습니다'}`);
      if (B.field) BattleField.floatAt(x, y, seen ? '간파' : '실패', '#cfc6ae');
      await sleep(600 * slow);
      return;
    }
    if (t.k === 'fire') {
      ignite(x, y);
      const [dx, dy] = NB[y & 1][B.wind];                   // 바람 아래 한 칸도 함께 붙기 쉽다
      if (Math.random() < .6) ignite(x + dx, y + dy);
      log.push(`${nm}의 ${UI.og('화계')}! 불길이 오릅니다`);
      if (B.field) BattleField.floatAt(x, y, '화계', '#ffb15a', true);
      await sleep(650 * slow);
      for (const [a, b] of [[x, y], [x + dx, y + dy]]) { const v = inGrid(a, b) && burning(a, b) && unitAt(a, b); if (v) scorch(v, log, 1.3); }
    } else if (t.k === 'confuse') {
      o.confused = 1; o.defend = false;
      log.push(`${nm}의 ${UI.og('혼란')}! ${nameOf(o)} 부대가 갈팡질팡합니다`);
      if (B.field) BattleField.floatAt(x, y, '혼란', '#d2b8ff', true);
    } else if (t.k === 'taunt') {
      o.taunt = u;
      log.push(`${nm}의 ${UI.og('도발')}! ${nameOf(o)} 부대가 분을 못 이겨 달려들 기세입니다`);
      if (B.field) BattleField.floatAt(x, y, '도발', '#ff9a7a', true);
    } else if (t.k === 'rock') {
      const n = Math.max(30, Math.round(o.troops * rnd(.09, .13)));
      o.troops -= n; o.morale = clamp(o.morale - 8, 0, 100); o.defend = false;
      log.push(`${nm}의 ${UI.og('낙석')}! ${nameOf(o)} 부대 위로 바위가 쏟아집니다 : ${UI.rd(n)}명 손실`);
      if (B.field) { BattleField.hit(o, n, { col: '#e0b080' }); BattleField.shake(5, 360); }
      if (o.troops <= o.max * .08 || o.morale <= 0) rout(o, log);
    } else {
      const n = rallyAmt(u); o.morale = clamp(o.morale + n, 0, 100); o.confused = 0;
      log.push(`${nm}의 ${UI.gr('고무')} — ${nameOf(o)} 사기 +${n}`);
      if (B.field) BattleField.floatAt(x, y, '사기 +' + n, '#a8e89a', true);
    }
    await sleep(650 * slow);
  }

  /* ── 일기토 — 맞수가 피하면 그 군의 사기만 꺾이고 그대로 친다 ────── */
  async function duelFlow(a, d, log, asked) {
    if (!asked && d.side !== B.playerSide) {
      const flee = d.war < a.war - 8 ? .5 : .1;
      if (Math.random() < flee) {
        d.morale = clamp(d.morale - 12, 0, 100);
        log.push(`${d.name}는 일기토를 피했습니다 — 사기가 꺾입니다`);
        await say(`${UI.yl(d.name)}는 일기토를 피했다 — ${d.side === 'A' ? B.atkName : B.defName} 군의 사기가 꺾인다`);
        return 'refused';
      }
    }
    const r = await Duel.fight(a, d, { player: B.playerSide, colors: { A: B.atkColor, D: B.defColor }, field: B.field });
    const { winner: win, loser: lose } = r;
    if (r.ko) {
      log.push(`${UI.gr(win.name)}가 일기토에서 ${lose.name}를 꺾었습니다!`);
      win.morale = clamp(win.morale + 20, 0, 100);
      B.units.forEach(o => { if (o.alive && o.side === win.side && o !== win && hexDist(o.x, o.y, win.x, win.y) <= 2) o.morale = clamp(o.morale + 6, 0, 100); });
      rout(lose, log, 'duel');
    } else if (win) {
      const cut = Math.round(lose.troops * .06);
      win.morale = clamp(win.morale + 12, 0, 100); lose.morale = clamp(lose.morale - 18, 0, 100); lose.troops -= cut;
      log.push(`${UI.gr(win.name)}가 일기토에서 ${r.fled ? `물러난 ${lose.name}를 몰아붙였습니다` : `${lose.name}를 눌렀습니다`}`);
      if (B.field) BattleField.hit(lose, cut);
      if (lose.morale <= 0) rout(lose, log);
    } else log.push(`${a.name}와 ${d.name} — 승부를 가리지 못했습니다`);
    drawField(); await showLog(log);
    return 'done';
  }
  async function strike(a, d, log) {
    const near = dist(a, d) === 1 && !a.faceless && !d.faceless && typeof Duel !== 'undefined';
    if (near && a.side === B.playerSide && a.war >= 60) {
      const i = await UI.menu([{ label: '1 공격', desc: '부대끼리 맞붙는다' }, { label: '2 일기토', desc: `${d.name}(무력 ${d.war})에게 겨루기를 청한다 — 피하면 그 군의 사기가 꺾인다` }],
        { title: '어떻게 합니까', center: true, width: 420 });
      if (i === null) return false;
      if (i === 1 && await duelFlow(a, d, log) === 'done') return true;
    } else if (near && d.side === B.playerSide && a.war >= 75 && a.war >= d.war - 5 && Math.random() < .35) {
      const i = await UI.menu([{ label: '1 받아들인다', desc: `${d.name}(무력 ${d.war})가 나선다` }, { label: '2 피한다', desc: '사기가 꺾인 채 부대끼리 맞붙는다' }],
        { title: `${a.name}(무력 ${a.war})이(가) 일기토를 청한다`, center: true, width: 440, noCancel: true });
      if (i === 0) { await duelFlow(a, d, log, true); return true; }
      d.morale = clamp(d.morale - 12, 0, 100); log.push(`${d.name}는 일기토를 피했습니다 — 사기가 꺾입니다`);
    } else if (near && !B.playerSide && a.war >= 80 && a.war >= d.war && Math.random() < .25) {
      await duelFlow(a, d, log, true); return true;
    }
    await attack(a, d, log);
    return true;
  }

  /* ── 적 AI — 할 수 있는 일을 다 셈해 가장 나은 것을 한다 ──────────────
   *  치기 : 기대 피해 × (총대장 2.2 · 성 한가운데의 적 1.8) + 무너뜨릴 몫 − 반격 + 자리값
   *  계략 : 성공률 × 기대 효과 · 옮기기 : 목표(적 총대장 · 성 · 가까운 적)로 · 총대장은 위협 칸을 피한다 */
  function tileVal(u, x, y, threat) {
    const t = B.grid[y][x];
    const out = u.side === 'D' && B.sally;                  // 성 밖으로 나설 때는 성벽에 덜 매인다
    let v = (TDEF[t] - 1) * 140 * (out ? .3 : 1);
    if (u.side === 'D' && t === 4 && !out) v += 60;
    if (u.side === 'A' && !u.cmd && x >= IN_X && Math.abs(y - MID) <= 1) v += B.push ? 320 : 140;   // 성 한가운데 — 아침까지 버티면 성이 떨어진다
    if (nbrs(x, y).some(([a, b]) => inGrid(a, b) && B.fire.has(key(a, b)))) v -= 90;
    const th = threat.get(key(x, y)) || 0;
    /* 총대장은 «제 병력에 견줘 센» 적의 손이 닿는 칸을 피한다 — 약한 적 곁이면 몸소 싸운다 */
    if (u.cmd && th) v -= (u.side === 'A' && B.allIn ? .15 : 1) * 520 * clamp(th / Math.max(1, u.troops) - .25, 0, 1.2);
    else if (th && shaken(u)) v -= 120;
    return v;
  }
  function aiGoal(u) {
    const foes = foesOf(u); if (!foes.length) return null;
    const near = foes.slice().sort((a, b) => dist(u, a) - dist(u, b))[0];
    if (u.side === 'A') {
      if (u.cmd && !B.allIn) {
        const own = alive('A').filter(o => o !== u);
        if (!own.length) return [IN_X, MID];
        const front = own.slice().sort((a, b) => b.x - a.x)[Math.min(1, own.length - 1)];
        return [Math.max(0, front.x - 2), front.y];
      }
      if (B.push && dist(u, near) > 2) return [IN_X, MID];          // 군량이 달리거나 수비가 얇으면 성 한가운데로
      if (dist(u, near) <= 4) return [near.x, near.y];
      const ec = cmdOf('D');
      return ec ? [ec.x, ec.y] : [IN_X, MID];
    }
    if (u.cmd) return [COLS - 1, MID];
    const intruder = foes.find(inCenter);
    if (!intruder && B.sally) { const ac = cmdOf('A'); if (ac) return [ac.x, ac.y]; }   // 크게 앞서면 성 밖으로 나가 적 총대장을 친다
    if (intruder) return [intruder.x, intruder.y];
    if (dist(u, near) <= (RANGED(u.weapon) ? 3 : 4)) return RANGED(u.weapon) ? [u.x, u.y] : [near.x, near.y];
    return [u.x, u.y];
  }
  async function aiAct(u, log) {
    B.sel = u;
    drawField(); drawHud(`${UI.yl(nameOf(u))} 부대가 움직입니다`);
    await sleep(B.playerSide ? 380 : 0);
    const threat = threatOf(u.side);
    const spots = [[u.x, u.y], ...[...reachable(u)].map(unkey)];
    const foes = foesOf(u);
    /* 모든 수는 «제자리에서 버틴다(0)» 에 견준 이득으로 센다 — 자리값 · 목표까지의 거리도 지금 자리와의 차이 */
    const here = tileVal(u, u.x, u.y, threat);
    let best = { sc: 0, k: 'stay' };
    const consider = (sc, plan) => { if (sc > best.sc) best = Object.assign({ sc }, plan); };
    if (!shaken(u)) for (const s of spots) for (const f of foes) {
      if (hexDist(s[0], s[1], f.x, f.y) > rangeOf(u)) continue;
      const fc = forecast(u, f, s);
      let sc = fc.mid * (f.cmd ? 2.2 : inCenter(f) && u.side === 'D' ? 1.8 : 1) + (fc.sure ? f.troops * .9 : fc.maybe ? f.troops * .35 : 0) - fc.back * (u.cmd ? 1.8 : .75);
      sc += (tileVal(u, s[0], s[1], threat) - here) * .6 - (s[0] !== u.x || s[1] !== u.y ? 5 : 0);
      consider(sc, { k: 'attack', s, f });
    }
    if (!u.faceless) for (const t of TACTICS) {
      if (!tacOk(u, t)) continue;
      for (const k of tacTargets(u, t)) {
        const [x, y] = unkey(k), o = unitAt(x, y), p = tacChance(u, t, x, y) / 100;
        let v = 0;
        if (t.k === 'fire') {
          const near = [[x, y], ...nbrs(x, y)].filter(([a, b]) => inGrid(a, b)).map(([a, b]) => unitAt(a, b)).filter(Boolean);
          const foeHit = near.filter(n => n.side !== u.side).reduce((s2, n) => s2 + n.troops * (n.x === x && n.y === y ? .11 : .03), 0);
          const ownHit = near.filter(n => n.side === u.side).reduce((s2, n) => s2 + n.troops * .12, 0);
          v = (foeHit * (B.grid[y][x] === 1 ? 1.5 : 1.1) - ownHit * 1.6) * (o ? 1 : .4);
        } else if (t.k === 'confuse') {             // 곧 우리를 칠 수 있는 적을 묶을 때만 값지다
          const menace = alive(u.side).some(m => hexDist(o.x, o.y, m.x, m.y) <= (WSPEED[o.weapon] || 3) + rangeOf(o));
          v = (o.troops * .08 + (o.cmd ? 150 : 0)) * (menace ? 1 : .25) * (o.acted ? .5 : 1);
        }
        else if (t.k === 'taunt') {                 // 성벽 위 · 성 안의 적을 끌어내면 값지다 (약한 우리 부대가 맞을 일이면 덜)
          v = ((B.grid[o.y][o.x] === 4 && u.side === 'A' ? 300 : 110) + (o.cmd ? 160 : 0)) * clamp(u.troops / Math.max(1, o.troops), .3, 1.4);
        } else if (t.k === 'rock') v = o.troops * .11 * (o.cmd ? 1.6 : 1.1);
        else v = Math.max(0, 50 - o.morale) * 14 + (o.confused ? 380 : 0);
        if (v <= 0) continue;
        consider(p * v - 30, { k: 'tac', t, x, y });
      }
    }
    const goal = aiGoal(u);
    const gd = (x, y) => goal ? hexDist(x, y, goal[0], goal[1]) * 32 : 0;
    const safe = (x, y) => u.cmd && foes.length ? Math.min(4, Math.min(...foes.map(f => hexDist(x, y, f.x, f.y)))) * 22 : 0;
    /* 대열 — 적의 손이 닿는 칸에 홀로 뛰어들지 않는다. 곁(3칸)에 아군 둘이 없으면 기다렸다 함께 간다 */
    const pals = alive(u.side).filter(o => o !== u);
    const lonely = (x, y) => !B.push && threat.get(key(x, y)) && pals.filter(o => hexDist(x, y, o.x, o.y) <= 3).length < Math.min(2, pals.length) ? 170 : 0;
    for (const s of spots) {
      if (s[0] === u.x && s[1] === u.y) continue;
      const sc = tileVal(u, s[0], s[1], threat) - here + gd(u.x, u.y) - gd(s[0], s[1]) + safe(s[0], s[1]) - safe(u.x, u.y) - lonely(s[0], s[1]);
      consider(sc - 6, { k: 'move', s });
    }
    if (best.k === 'attack' || best.k === 'move') {
      const [x, y] = best.s;
      if (x !== u.x || y !== u.y) { u.x = x; u.y = y; drawField(); await sleep(B.playerSide ? 480 : 0); }
    }
    if (best.k === 'attack' && best.f.alive) await strike(u, best.f, log);
    else if (best.k === 'tac') await doTactic(u, best.t, best.x, best.y, log);
    else if (threat.has(key(u.x, u.y)) || u.cmd) u.defend = true;
    if (inCenter(u) && u.side === 'A' && u.alive) log.push(UI.og(`${nameOf(u)} 부대가 성 한가운데에 들어섰습니다 — 아침까지 버티면 성이 떨어집니다`));
    drawField(); drawHud(log.slice(-2).join('　'));
    await sleep(B.playerSide ? 260 : 0);
  }

  /* ── 도발당한 부대 — 꾀어낸 적장에게 곧장 달려든다 (플레이어 부대도 이 차례만은 말을 듣지 않는다) ── */
  async function tauntAct(u, log) {
    const foe = u.taunt; u.taunt = null;
    if (!foe || !foe.alive) return u.side === B.playerSide ? humanAct(u, log) : aiAct(u, log);
    B.sel = u;
    log.push(UI.og(`${nameOf(u)} 부대가 도발에 넘어가 ${nameOf(foe)}에게 달려듭니다`));
    drawField(); drawHud(log[log.length - 1]);
    if (B.field) BattleField.float(u, '분노', '#ff9a7a');
    await sleep(B.playerSide ? 700 : 0);
    const r = rangeOf(u);
    if (dist(u, foe) > r) {
      let best = null, bd = 1e9;
      for (const k of reachable(u)) { const [x, y] = unkey(k), d = hexDist(x, y, foe.x, foe.y); if (d < bd) { bd = d; best = [x, y]; } }
      if (best && bd < dist(u, foe)) { u.x = best[0]; u.y = best[1]; drawField(); await sleep(B.playerSide ? 480 : 0); }
    }
    if (dist(u, foe) <= r && !shaken(u)) await attack(u, foe, log);
    drawField();
  }

  /* ── 플레이어의 차례 ─────────────────────────────────────────────────
   *  손가락은 두 번 눌러 정한다 — 첫 누름은 «여기로?» · «이 적을?» · «이 과녁에?» 를 보이고(B.pend), 같은 곳을 또 누르면 한다.
   *  멀리 있는 적을 누르면 닿는 자리로 다가가 친다. 닿지 않는 적을 누르면 그 적이 칠 수 있는 곳을 보인다. */
  function approach(u, o) {
    const r = rangeOf(u);
    let best = null, bs = -1e9;
    for (const k of B.reach) {
      const [x, y] = unkey(k), d = hexDist(x, y, o.x, o.y);
      if (d > r) continue;
      const sc = (RANGED(u.weapon) ? d * 50 : 0) + (TDEF[B.grid[y][x]] - 1) * 100 - hexDist(x, y, u.x, u.y) * 4;
      if (sc > bs) { bs = sc; best = [x, y]; }
    }
    return best;
  }
  function humanHint(u, moved) {
    const touch = UI.TOUCH;
    if (B.pend) {
      if (B.pend.tac) return tacText(u, B.tac, B.pend.x, B.pend.y) + `　<b class="hy">한 번 더 누르면 시행</b>`;
      if (B.pend.u) return forecastText(u, B.pend.u, B.pend.fx != null ? [B.pend.fx, B.pend.fy] : null) + `　<b class="hy">한 번 더 누르면 ${B.pend.fx != null ? '다가가 ' : ''}공격</b>`;
      return `<b class="hy">한 번 더 누르면 이곳으로</b>　다른 칸을 누르면 바꾼다`;
    }
    if (B.tac) return `<b class="hy">${B.tac.nm}</b> — ${B.tac.desc}<br>${touch ? '빛나는 칸에서 과녁을 누르시오' : '빛나는 칸에서 과녁을 고르시오 · Esc 취소'}`;
    if (B.inspect) return `${UI.yl(nameOf(B.inspect))} — 붉은 칸이 이 부대가 다음 차례에 칠 수 있는 곳`;
    if (!touch && B.hover && B.hover.alive && B.hover.side !== u.side && !shaken(u)) {
      if (dist(u, B.hover) <= rangeOf(u)) return forecastText(u, B.hover);
      const from = !moved && approach(u, B.hover);
      if (from) return forecastText(u, B.hover, from) + '　(다가가 친다)';
    }
    if (shaken(u)) return UI.og('동요 — 이 부대는 칠 수 없다') + '　옮기거나 방어하시오';
    if (!moved) return touch ? '빈 칸: 이동 · 적: 공격 (멀면 다가가 친다) · 제 부대: 방어하고 마침'
      : '빈 칸: 이동 · 적: 공격 (멀면 다가가 친다)　<b>T</b> 계략 · <b>G</b> 방어 · <b>W</b> 대기 · <b>R</b> 적 범위';
    return touch ? '적을 누르면 공격 · 제 부대를 누르면 방어하고 마침' : '적: 공격　<b>T</b> 계략 · <b>G</b> 방어하고 마침';
  }
  function actionBar(u, moved) {
    const el = UI.$('#waract'); if (!el) return;
    const can = canTac(u), wait = !moved && !u.waited && B.queue.some(o => o.alive);
    const kb = k => UI.TOUCH ? '' : `<kbd>${k}</kbd>`;
    el.innerHTML =
      `<button class="wa${can ? '' : ' off'}${B.tac ? ' on' : ''}" data-act="tac"><b>계략</b>${kb('T')}</button>` +
      `<button class="wa" data-act="guard"><b>방어</b>${kb('G')}</button>` +
      `<button class="wa${wait ? '' : ' off'}" data-act="wait"><b>대기</b>${kb('W')}</button>` +
      `<button class="wa sm${B.showThreat ? ' on' : ''}" data-act="threat"><b>적 범위</b>${kb('R')}</button>`;
    el.classList.add('on');
  }
  const hideActions = () => { const el = UI.$('#waract'); if (el) el.classList.remove('on'); };

  async function humanAct(u, log) {
    const touch = UI.TOUCH;
    let moved = false;
    const fresh = () => {
      B.sel = u; B.mode = moved ? 'attack' : 'move'; B.reach = moved ? new Set() : reachable(u);
      B.targets = shaken(u) ? [] : foesOf(u).filter(o => dist(u, o) <= rangeOf(u));
      B.pend = null; B.tac = null; B.tacTargets = null;
    };
    const same = (p, q) => !!p && !!q && Object.keys(q).length === Object.keys(p).length && Object.keys(q).every(k => p[k] === q[k]);
    fresh(); B.inspect = null;
    B.hintFn = () => humanHint(u, moved);
    if (typeof Sfx !== 'undefined') Sfx.drum(0, .6);
    while (true) {
      B.zone = B.inspect ? threatOf(other(B.inspect.side), B.inspect) : B.showThreat ? threatOf(u.side) : null;
      actionBar(u, moved);
      drawField(); drawHud(humanHint(u, moved));
      let ev = await UI.nextInput();
      if (ev.t === 'click' && ev.target && ev.target.closest) {
        const b = ev.target.closest('[data-act]');
        if (b) ev = { t: 'key', k: b.dataset.act };
        else if (ev.target.closest('#warbar, #warq, #warhud')) continue;
      }
      if (ev.t === 'key') {
        const k = ev.k && ev.k.length === 1 ? ev.k.toLowerCase() : ev.k;
        if ((k === 't' || k === 'tac') && canTac(u)) {
          const t = await pickTactic(u);
          if (t) { B.tac = t; B.tacTargets = tacTargets(u, t); B.pend = null; B.mode = 'tac'; B.inspect = null; }
        } else if (k === 'g' || k === 'guard' || k === 'Enter') { u.defend = true; if (B.field) BattleField.float(u, '방어', '#cfe0ff'); return; }
        else if ((k === 'w' || k === 'wait') && !moved && !u.waited && B.queue.some(o => o.alive)) { u.waited = true; return 'wait'; }
        else if (k === 'r' || k === 'threat') { B.showThreat = !B.showThreat; B.inspect = null; }
        else if (k === 'm') toggleOpt();
        else if (k === 'Escape') {
          if (B.pend) B.pend = null;
          else if (B.tac) { B.tac = null; B.tacTargets = null; B.mode = moved ? 'attack' : 'move'; }
          else B.inspect = null;
        }
        continue;
      }
      let gx, gy;
      if (B.field) { const t = BattleField.pick(ev); if (!t) continue; [gx, gy] = t; }
      else { gx = Math.floor(ev.x / 2 / TW); gy = Math.floor((ev.y - 44) / 2 / TH); }
      if (!inGrid(gx, gy)) continue;
      const o = unitAt(gx, gy), k = key(gx, gy);
      if (B.tac) {                                         // 계략의 과녁
        if (!B.tacTargets.has(k)) { B.pend = null; continue; }
        const p = { tac: 1, x: gx, y: gy };
        if (touch && !same(B.pend, p)) { B.pend = p; continue; }
        const t = B.tac; B.pend = null; B.tac = null; B.tacTargets = null; B.zone = null;
        await doTactic(u, t, gx, gy, log); return;
      }
      if (o && o.side !== u.side) {
        if (!shaken(u) && dist(u, o) <= rangeOf(u)) {
          const p = { u: o };
          if (touch && !same(B.pend, p)) { B.pend = p; B.inspect = null; continue; }
          B.pend = null; B.inspect = null; B.zone = null;
          if (await strike(u, o, log)) return;
          continue;
        }
        const from = !moved && !shaken(u) ? approach(u, o) : null;
        if (from) {
          const p = { u: o, fx: from[0], fy: from[1] };
          if (touch && !same(B.pend, p)) { B.pend = p; B.inspect = null; continue; }
          B.inspect = null; B.zone = null;
          u.x = from[0]; u.y = from[1]; moved = true; fresh(); drawField();
          if (await strike(u, o, log)) return;
          continue;
        }
        B.inspect = B.inspect === o ? null : o; B.pend = null;
        continue;
      }
      if (o === u) { u.defend = true; if (B.field) BattleField.float(u, '방어', '#cfe0ff'); return; }
      if (o) { B.inspect = null; B.pend = null; continue; }
      if (!moved && B.reach.has(k)) {
        const p = { x: gx, y: gy };
        if (touch && !same(B.pend, p)) { B.pend = p; B.inspect = null; continue; }
        u.x = gx; u.y = gy; moved = true; fresh(); B.inspect = null;
        if (inCenter(u) && u.side === 'A') log.push(UI.og(`${nameOf(u)} 부대가 성 한가운데에 들어섰습니다 — 아침까지 버티면 성이 떨어집니다`));
        if (!B.targets.length && !canTac(u)) return;
        continue;
      }
      B.pend = null; B.inspect = null;
    }
  }

  /* ── 판 · 띠 ───────────────────────────────────────────────────────
   *  위 띠 : 날 · 양군 병력과 군량 · 바람.  그 아래 : 오늘의 차례(빠른 순).  아래 판 : 부대 정보 + 안내/예측 */
  const fmtDays = side => {
    const d = daysLeft(side);
    if (!isFinite(d) || d >= 60) return '<small>군량 넉넉</small>';
    return `<small class="${d <= 3 ? 'low' : ''}">군량 ${d}일</small>`;
  };
  function drawQueue() {
    const q = UI.$('#warq'); if (!q) return;
    const P = typeof PAINT !== 'undefined' && PAINT.portraits || {};
    const list = [B.cur, ...B.queue].filter((u, i, a) => u && u.alive && a.indexOf(u) === i).slice(0, UI.view && UI.view.phone ? 7 : 10);
    q.innerHTML = list.map((u, i) => {
      const face = !u.faceless && P[u.name];
      const col = u.side === 'A' ? B.atkColor : B.defColor;
      return `<span class="qc ${u.side}${i === 0 ? ' cur' : ''}${u.cmd ? ' cmd' : ''}${u.side === B.playerSide ? ' me' : ''}" style="--clan:${col}">` +
        `${face ? `<img src="${face}" alt="" draggable="false">` : `<em>${u.faceless ? '兵' : u.name[0]}</em>`}<b>${nameOf(u)}</b></span>`;
    }).join('');
  }
  function unitCard(u) {
    if (!u) return '<span class="hi">—</span>';
    const tags = [];
    if (u.cmd) tags.push('<em class="tg cmd">총대장</em>');
    if (u.defend) tags.push('<em class="tg def">방어</em>');
    if (u.confused) tags.push('<em class="tg cnf">혼란</em>');
    if (u.taunt) tags.push(`<em class="tg tnt">도발당함 → ${nameOf(u.taunt)}</em>`);
    if (shaken(u)) tags.push('<em class="tg shk">동요</em>');
    if (burning(u.x, u.y)) tags.push('<em class="tg fire">불</em>');
    const head = u.faceless ? `<span class="hy">${nameOf(u)}</span>`
      : `<span class="hy">${u.name}</span>　무력 ${u.war}　지력 ${u.int}　통솔 ${u.lead}` + (u.bonus && Object.keys(u.bonus).length ? ' <span class="ho">＊보물</span>' : '');
    return `${head} ${tags.join('')}<br>병사 <span class="hy">${Math.max(0, u.troops)}</span>　사기 <span class="${shaken(u) ? 'hr' : 'hg'}">${u.morale}</span>　${u.weapon} (사거리 ${rangeOf(u)})`;
  }
  function drawHud(msg) {
    if (msg === undefined) msg = B.hintFn ? B.hintFn() : B.msg; else B.msg = msg;
    const bar = UI.$('#warbar');
    if (!bar.dataset.opts) {
      bar.dataset.opts = '1';
      /* 손가락은 stage 가 touchstart 를 막아 click 이 오지 않는다 — 뗄 때(touchend)도 받는다 */
      let tOpt = 0;
      const onOpt = e => {
        const o = e.target.closest && e.target.closest('[data-opt]');
        if (!o) return;
        if (e.type === 'touchend') { e.preventDefault(); tOpt = Date.now(); } else if (Date.now() - tOpt < 700) return;
        toggleOpt();
      };
      bar.addEventListener('click', onOpt);
      bar.addEventListener('touchend', onOpt, { passive: false });
    }
    const who = B.cur ? (B.cur.side === B.playerSide ? '<span class="hi">지휘하시오</span>' : B.playerSide ? '<span class="hr">적군 행동 중</span>' : '<span class="hi">관전</span>') : '';
    bar.innerHTML =
      `<span class="hy day">${Math.max(1, B.round)}일째</span>` +
      `<span class="sd" style="--clan:${B.atkColor}"><i></i>${B.atkName} 군 <b>${sum('A')}</b> ${fmtDays('A')}</span>` +
      `<span class="sd" style="--clan:${B.defColor}"><i></i>${B.defName} 군 <b>${sum('D')}</b> ${fmtDays('D')}</span>` +
      `<span class="wind" title="바람 — 불이 이쪽으로 번진다">${WIND_NAME[B.wind]} <b>${WIND_ARROW[B.wind]}</b></span>` + who + optButtons();
    drawQueue();
    const u = B.inspect || (B.hover && B.hover.alive ? B.hover : null) || B.sel || B.cur;
    UI.$('#warhud').innerHTML = `<div class="col">${unitCard(u)}</div><div class="col">${msg || ''}</div>`;
  }

  /* ── 하루 ───────────────────────────────────────────────────────────
   *  아침 : 성 한가운데를 지킨 공격 부대가 있으면 성이 떨어진다 → 바람 → 불 → 군량 → 사기 → 오늘의 차례 */
  async function dawn(log) {
    B.round++;
    if (B.round > B.maxRound) return;
    if (alive('A').some(inCenter)) { B.castleTaken = true; return; }
    if (B.round > 1 && Math.random() < .2) B.wind = [[2, 4], [3, 5], [0, 3], [2, 1], [0, 5], [1, 4]][B.wind][rr(0, 1)];
    fireTick(log);
    for (const sd of ['A', 'D']) {
      const s = B.supply[sd]; if (!isFinite(s.rice)) continue;
      const need = eat(sd);
      if (s.rice < need) { s.out = true; s.rice = 0; } else s.rice -= need;
    }
    for (const u of B.units) if (u.alive) {
      u.acted = false; u.waited = false; u.countered = false;
      u.morale = clamp(u.morale + 1 + (u.cmd || nearCmd(u) ? 3 : 0), 0, 100);
    }
    /* 기세 — 크게 밀리는 군, 총대장만 남은 군은 아침마다 사기가 빠진다 (끝없는 버티기를 막는다) */
    for (const sd of ['A', 'D']) {
      const mine = alive(sd), lone = mine.length === 1 && mine[0].cmd, low = sum(sd) < sum(other(sd)) * .35;
      if (!lone && !low) continue;
      mine.forEach(u => { u.morale = clamp(u.morale - (lone ? 8 : 0) - (low ? 5 : 0), 0, 100); });
      log.push(UI.og(`${sd === 'A' ? B.atkName : B.defName} 군이 ${lone ? '총대장만 남아 흔들립니다' : '기세에 눌립니다'}`));
      mine.filter(u => u.morale <= 0).forEach(u => rout(u, log, 'flee'));
    }
    B.push = isFinite(daysLeft('A')) && daysLeft('A') <= 6 || alive('D').length <= 2 || B.round >= B.maxRound - 8;
    B.sally = sum('D') > sum('A') * 1.5 || alive('A').length <= 2;
    B.allIn = isFinite(daysLeft('A')) && daysLeft('A') <= 3 || B.round >= B.maxRound - 4;     // 공격측 총대장도 몸소 나선다
    B.queue = alive().sort((a, b) => initOf(b) - initOf(a));
    let note = `${UI.yl(B.round + '일째')} 아침`;
    const dA = daysLeft('A'), dD = daysLeft('D');
    if (isFinite(dA) && dA <= 3) note += `　${UI.rd(`${B.atkName} 군 군량 ${dA}일분`)}`;
    if (isFinite(dD) && dD <= 3) note += `　${UI.rd(`성 안 군량 ${dD}일분`)}`;
    if (log.length && B.fire.size) note += `　${log[log.length - 1]}`;
    B.cur = null; drawField(); drawHud(note);
    if (B.field) BattleField.dawn(B.round);
    if (typeof Sfx !== 'undefined' && B.playerSide) Sfx.drum(0, 1);
    await sleep(B.playerSide ? 900 : 0);
  }

  const sleep = ms => ms > 0 ? new Promise(r => setTimeout(r, ms)) : Promise.resolve();

  /* ── 종료 판정 ──────────────────────────────────────────────────── */
  function over() {
    if (B.cmdDown) { B.why = 'cmd'; return other(B.cmdDown); }
    if (!alive('D').length) { B.why = 'wipe'; return 'A'; }
    if (!alive('A').length) { B.why = 'wipe'; return 'D'; }
    if (B.castleTaken) { B.why = 'castle'; return 'A'; }
    if (B.supply.A.out) { B.why = 'riceA'; return 'D'; }
    if (B.supply.D.out) { B.why = 'riceD'; return 'A'; }
    if (B.round > B.maxRound) { B.why = 'time'; return 'D'; }
    return null;
  }
  function endText(w) {
    const t = endText0(w);
    return B.camp ? t.replace(/성을 지켜냈습니다/g, '부락을 지켜냈습니다').replace('성 안 군량', '부락의 먹을거리').replace('성문을 열었습니다', '무릎을 꿇었습니다') : t;
  }
  function endText0(w) {
    const A = B.atkName + ' 군', D = B.defName + ' 군', down = B.units.find(u => u.cmd && !u.alive);
    switch (B.why) {
      case 'cmd': return `총대장 ${UI.yl(down ? down.name : '')}이(가) 무너져 ${w === 'A' ? D : A}이 흩어졌습니다 — ${UI.yl((w === 'A' ? A : D) + '의 승리')}`;
      case 'castle': return B.camp ? `${UI.yl(A)}이 부락 한가운데를 차지했습니다 — ${UI.yl(D.replace(/ 군$/, '') + '이 무릎을 꿇었습니다')}`
        : B.raid ? `${UI.rd(A.replace(/ 군$/, ' 무리'))}가 성 안으로 뛰어들어 노략질했습니다`
        : `${UI.yl(A)}이 성 한가운데를 지켜 내 성이 떨어졌습니다`;
      case 'riceA': return `${UI.rd(A)}은 군량이 떨어져 물러났습니다 — ${UI.cy(D + '이 성을 지켜냈습니다')}`;
      case 'riceD': return `성 안 군량이 떨어져 ${UI.rd(D)}이 성문을 열었습니다 — ${UI.yl(A + '의 승리')}`;
      case 'time': return `${UI.cy(D + '이 끝내 성을 지켜냈습니다')}`;
      default: return w === 'A' ? UI.yl(`${A}이 승리했습니다`) : UI.cy(`${D}이 성을 지켜냈습니다`);
    }
  }

  async function say(text) {
    drawField();
    drawHud(text + '<span class="wtap"><i>▼</i>누르면 계속</span>');
    if (!B.playerSide) return;
    await UI.nextInput();
  }
  async function showLog(log) {
    const tail = log.slice(-3);
    if (!tail.length) return;
    drawHud(tail.join('　'));
    await sleep(B.playerSide ? 420 : 0);
  }

  /* ── 메인 ─────────────────────────────────────────────────────────
   *  o: { atkClan, defClan, toCity, atkUnits, defUnits, playerSide, atkRice?, defRice?, defGov? }
   *     이민족(js/tribes.js) : atkSide / defSide = { ruler: 이름, color, camp } 가 세력 대신 선다 · raid = 노략질(성을 빼앗지 않는다)
   *     toCity 는 부락 id(101~)일 수도 있다 — 자리는 placeOf
   *  돌려줌: { winner, survivors, dead, captured, riceA, riceD, days, why } */
  async function run(st, o) {
    const atkClan = o.atkSide || st.clans[o.atkClan], defClan = o.defSide || (o.defClan >= 0 ? st.clans[o.defClan] : null);
    B = {
      grid: makeField(o.toCity), cityT: placeOf(o.toCity).t, raid: !!o.raid, camp: !!(o.defSide && o.defSide.camp),
      units: [...place(o.atkUnits, 'A', [atkClan.ruler]), ...place(o.defUnits, 'D', [defClan && defClan.ruler, o.defGov].filter(Boolean))],
      round: 0, maxRound: MAX_DAYS, queue: [], cur: null, sel: null, hover: null, phase: null,
      mode: 'select', reach: new Set(), targets: [], pend: null, tac: null, tacTargets: null, inspect: null, zone: null, showThreat: false,
      fire: new Map(), fireGen: new Map(), burnt: new Set(), wind: rr(0, 5),
      supply: { A: { rice: o.atkRice != null ? o.atkRice : Infinity }, D: { rice: o.defRice != null ? o.defRice : Infinity } },
      blink: true, fieldCache: null, cmdDown: null, castleTaken: false, hintFn: null,
      playerSide: o.playerSide,
      atkColor: atkClan.color, defColor: defClan ? defClan.color : '#ffffff',
      atkName: atkClan.ruler, defName: defClan ? defClan.ruler : '무주공산',
    };
    const scr = UI.$('#warscreen');
    for (const id of ['warq', 'waract']) if (!UI.$('#' + id)) { const el = document.createElement('div'); el.id = id; scr.appendChild(el); }
    hideActions();
    scr.classList.add('on');
    UI.msg('');
    /* 전장 그림이 다 있으면 원근 전장으로 (불러오는 동안 잠깐 기다린다) */
    if (typeof BattleField !== 'undefined' && await BattleField.load()) { B.field = true; BattleField.start(B, { onHover: () => drawHud() }); }
    const log = [];
    const ca = cmdOf('A'), cd = cmdOf('D');
    await say((B.camp ? `${UI.yl(B.atkName + ' 군')}이 ${UI.yl(B.defName)}의 부락을 칩니다 — 이기면 굴복시킨다<br>`
      : B.raid ? `${UI.rd(B.atkName + ' 무리')}가 ${UI.yl(placeOf(o.toCity).name)}을 노략질하러 왔습니다 — 막아 내라<br>`
      : `${UI.yl(B.atkName + ' 군')}이 ${UI.yl(placeOf(o.toCity).name)}의 ${UI.yl(B.defName + ' 군')}을 공격합니다<br>`) +
      `<small class="wtags">총대장 ${ca ? ca.name : '없음'} 대 ${cd ? cd.name : '없음'} — 총대장이 무너지면 진다 · 공격측 군량 ${isFinite(daysLeft('A')) ? daysLeft('A') + '일분' : '넉넉'}</small>`);

    let result = null;
    while (!(result = over())) {
      await dawn(log);
      if ((result = over())) break;
      while (B.queue.length) {
        const u = B.queue.shift();
        if (!u.alive) continue;
        B.cur = u; u.defend = false;
        if (u.confused > 0) {
          u.confused--; u.acted = true; if (!u.confused) u.calm = B.round + 1;
          log.push(`${nameOf(u)} 부대는 혼란에 빠져 움직이지 못합니다`);
          if (B.field) BattleField.float(u, '혼란', '#d2b8ff');
          drawField(); drawHud(log[log.length - 1]); await sleep(B.playerSide ? 700 : 0);
          continue;
        }
        const r = u.taunt ? await tauntAct(u, log) : u.side === B.playerSide ? await humanAct(u, log) : await aiAct(u, log);
        hideActions(); B.hintFn = null; B.sel = null; B.mode = 'select'; B.pend = null; B.tac = null; B.tacTargets = null; B.inspect = null; B.zone = null;
        if (r === 'wait') { B.queue.push(u); continue; }
        u.acted = true;
        if (log.length) await showLog(log.splice(0));
        if ((result = over())) break;
      }
      if (result) break;
    }

    /* 결과 정리 */
    const winner = result;
    B.cur = null;
    const survivors = { A: [], D: [] }, dead = { A: [], D: [] }, captured = [];
    B.units.forEach(u => {
      if (u.alive) { survivors[u.side].push({ name: u.name, troops: Math.max(0, u.troops) }); return; }
      if (u.faceless) return;
      if (u.fate === 'dead') dead[u.side].push(u.name);
      else if (u.fate === 'captured' && u.side !== winner) captured.push(u.name);
    });
    if (typeof Sfx !== 'undefined' && B.playerSide) Sfx.gong(0);
    await say(endText(winner));
    if (B.field) BattleField.stop();
    hideActions();
    scr.classList.remove('on');
    const rice = s => isFinite(B.supply[s].rice) ? Math.max(0, Math.round(B.supply[s].rice)) : null;
    return { winner, survivors, dead, captured, riceA: rice('A'), riceD: rice('D'), days: B.round, why: B.why };
  }

  return { run, peek: () => B, TACTICS };
})();
