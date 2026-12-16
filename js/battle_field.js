/* =========================================================================
 *  전장 — 넓게 이어진 회화 지형 위의 육각 격자 (보이는 것만; 규칙은 battle.js)
 *
 *  카메라 : 북쪽을 비스듬히 내려다보는 원근(55°). 땅은 위에서 내려다본 평면 그림을 화면 줄마다 잘라 원근으로 편다.
 *  지형   : 산 칸엔 큰 산(천하 지도와 같은 붓), 숲 칸엔 나무 무리, 물 칸은 이어진 강. 격자 밖에도 같은 땅이 이어진다.
 *  성     : 오른쪽 세 열(WALL_X~)을 두른 낮은 성벽(성벽 그림을 벽면에 붙임) · 성문 · 각루.
 *  부대   : 병사 군집 — 병력만큼의 병사가 칸 안에 대열을 짓는다. 칠 때는 군집이 상대 군집으로 쏟아져 들어가 맞붙고,
 *           쓰러진 만큼 병사가 넘어지며 남은 병사가 대열을 다시 짓는다. 활 · 노는 병사마다 화살을 날린다.
 *  세계 좌표 : 칸의 꼭짓점 반지름 1 (칸 가로 √3, 행 간격 1.5). 홀수 행이 반 칸 오른쪽 (battle.js 와 같다).
 *  PAINT.iso · PAINT.field 에 필요한 그림이 다 있어야 켜진다 (없으면 battle.js 의 평면 전장).
 * ========================================================================= */
const BattleField = (() => {
  const COLS = 20, ROWS = 11, SQ = Math.sqrt(3);     // js/battle.js 의 판과 같아야 한다
  const WALL_X = COLS - 3, CY0 = 1, CY1 = ROWS - 2, MID = (ROWS - 1) >> 1;   // 성벽 열 · 성의 위아래 행 · 성문 행
  let W = 1280, H = 800;                               // 화면(논리) — 폰 가로는 UI.view 를 따른다 (start)
  const RS = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
  const NEED = ['g_grass', 'g_forest', 'g_rock', 'g_water', 'g_paving', 'wallface', 'tree_pine', 'tree_broad',
    'u_spear_f', 'u_bow_f', 'u_xbow_f', 'u_cav_f', 'f_meadow', 'f_loess', 'm_ridge_1', 'm_hillg_1'];
  const UNIT = { '보병': 'spear', '노궁': 'bow', '강노': 'xbow', '기마': 'cav' };
  const MAN_H = { spear: .82, bow: .74, xbow: .72, cav: .94 };     // 병사 그림 높이 (세계 단위)
  const HOUSES = [['houses', 1], ['houses_row', .9], ['houses_shop', .62], ['houses_hall', 1.3]];   // 성 안 집 [그림, 높이 배율] — 없는 그림은 건너뛴다

  const mk = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const ease = t => t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
  const hash = (x, y, k = 0) => { let h = (x * 374761393 + y * 668265263 + k * 2246822519) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const Sx = () => (typeof Sfx !== 'undefined' && B && B.playerSide ? Sfx : null);

  /* ── 그림 ─────────────────────────────────────────────────────── */
  const IM = {};
  let onArt = null;
  const srcOf = k => typeof PAINT !== 'undefined' && ((PAINT.field && PAINT.field[k]) || (PAINT.iso && PAINT.iso[k]));
  function img(k) {
    const s = srcOf(k); if (!s) return null;
    if (!IM[k]) { const im = new Image(); im.onload = () => { for (const q in SPR) if (q.startsWith(k)) SPR[q] = null; if (onArt) onArt(); }; im.src = s; IM[k] = im; }
    return IM[k].complete && IM[k].naturalWidth ? IM[k] : null;
  }
  const ready = () => NEED.every(k => img(k));
  const SPR = {};
  function spr(k) {                                   // 투명 여백을 걷은 판 + 회색(행동 끝) 판
    if (SPR[k]) return SPR[k];
    const im = img(k); if (!im) return null;
    const w = im.naturalWidth, h = im.naturalHeight, s = Math.min(1, 320 / Math.max(w, h));
    const c = mk(w * s, h * s), x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(im, 0, 0, c.width, c.height);
    const d = x.getImageData(0, 0, c.width, c.height).data;
    let x0 = c.width, y0 = c.height, x1 = 0, y1 = 0;
    for (let j = 0; j < c.height; j++) for (let i = 0; i < c.width; i++) if (d[(j * c.width + i) * 4 + 3] > 24) {
      if (i < x0) x0 = i; if (i > x1) x1 = i; if (j < y0) y0 = j; if (j > y1) y1 = j;
    }
    if (x1 < x0) { x0 = 0; y0 = 0; x1 = c.width - 1; y1 = c.height - 1; }
    const box = { x: x0 / s, y: y0 / s, w: (x1 - x0 + 1) / s, h: (y1 - y0 + 1) / s };
    const gray = mk(box.w * s, box.h * s), gx = gray.getContext('2d');
    gx.filter = 'grayscale(.75) brightness(.74)';
    gx.drawImage(im, box.x, box.y, box.w, box.h, 0, 0, gray.width, gray.height);
    return (SPR[k] = { im, box, gray, ar: box.w / box.h });
  }
  /* 병사 판에 세력 빛을 얹는다 (갑옷이 어두워 군집이 묻히지 않게) */
  function tinted(k, col) {
    const key = k + col; if (SPR[key]) return SPR[key];
    const s = spr(k); if (!s) return null;
    const c = mk(s.gray.width, s.gray.height), x = c.getContext('2d');
    x.filter = 'brightness(1.18) saturate(1.05)';
    x.drawImage(s.im, s.box.x, s.box.y, s.box.w, s.box.h, 0, 0, c.width, c.height); x.filter = 'none';
    x.globalCompositeOperation = 'source-atop'; x.globalAlpha = .17; x.fillStyle = col; x.fillRect(0, 0, c.width, c.height);
    return (SPR[key] = { im: c, box: { x: 0, y: 0, w: c.width, h: c.height }, gray: s.gray, ar: s.ar });
  }
  /* 맞은 순간 번쩍 — 판 모양 그대로의 흰 실루엣 */
  function white(k) {
    const key = k + '#w'; if (SPR[key]) return SPR[key];
    const s = spr(k); if (!s) return null;
    const c = mk(s.gray.width, s.gray.height), x = c.getContext('2d');
    x.drawImage(s.im, s.box.x, s.box.y, s.box.w, s.box.h, 0, 0, c.width, c.height);
    x.globalCompositeOperation = 'source-in'; x.fillStyle = '#fff6e0'; x.fillRect(0, 0, c.width, c.height);
    return (SPR[key] = c);
  }
  function stand(g, k, x, y, h, o = {}) {             // 판 하나를 발끝 (x, y) 에 높이 h(px) 로
    const s = o.tint ? tinted(k, o.tint) : spr(k); if (!s) return 0;
    const w = h * s.ar;
    g.save();
    if (o.alpha != null) g.globalAlpha *= o.alpha;
    g.translate(x, y);
    if (o.rot) g.rotate(o.rot);
    if (o.sway) g.transform(1, 0, o.sway, 1, 0, 0);
    if (o.flip) g.scale(-1, 1);
    if (o.gray) g.drawImage(s.gray, -w / 2, -h, w, h);
    else g.drawImage(s.im, s.box.x, s.box.y, s.box.w, s.box.h, -w / 2, -h, w, h);
    if (o.flash > 0) { const wh = white(k); if (wh) { g.globalAlpha *= Math.min(1, o.flash); g.drawImage(wh, -w / 2, -h, w, h); } }
    g.restore();
    return w;
  }

  /* ── 세계 · 카메라 ───────────────────────────────────────────────── */
  const hexC = (x, y) => [SQ * (x + .5 + .5 * (y & 1)), 1.5 * y + 1];
  const FW = SQ * (COLS + .5), FH = 1.5 * (ROWS - 1) + 2;
  const PITCH = 55 * Math.PI / 180, ct = Math.cos(PITCH), st = Math.sin(PITCH);
  const F0 = 1500;
  const DIST = FW * F0 / 1236 + FH / 2 * ct;            // 앞 가장자리가 화면 폭에 맞게 (1280×800 기준)
  /* 폰 가로(높이 540)는 카메라는 그대로 두고 초점 거리만 화면 높이에 맞춰 줄인다 — 전장 전체가 들어오고 남는 옆은 땅이 잇는다 */
  let F = F0, CX = W / 2, CY = 402;
  let PS = '';                                         // 이름패 배율 — 폰 가로는 전장이 작아져 패를 키운다
  function viewport() {
    const v = typeof UI !== 'undefined' && UI.view, w = v ? v.w : 1280, h = v ? v.h : 800;
    if (w === W && h === H) return;
    homeNow();
    W = w; H = h; F = F0 * H / 800; CX = W / 2; CY = 402 * H / 800;
    const wide = W / H > 1.7;
    PS = wide ? ' scale(1.12)' : '';
    GX0 = wide ? -15 : -9; GX1 = FW + (wide ? 15 : 9); GY0 = wide ? -18 : -12;
  }
  const CAM = [FW / 2, FH / 2 + DIST * ct, DIST * st];
  /* 세계 (X 동, Y 남, Z 위) → 화면 [x, y, 세계 1 의 화면 길이] */
  function proj(X, Y, Z = 0) {
    const vx = X - CAM[0], vy = Y - CAM[1], vz = Z - CAM[2];
    const s = F / (-vy * ct - vz * st);
    return [CX + vx * s, CY + (vy * st - vz * ct) * s, s];
  }
  /* 화면 → 땅 (Z=0) */
  function unproj(sx, sy) {
    const dx = (sx - CX) / F, dy = (sy - CY) / F;
    const t = CAM[2] / (st + ct * dy);
    return [CAM[0] + t * dx, CAM[1] + t * (-ct + st * dy)];
  }
  /* 땅 그림의 범위 (세계) — 화면 네 귀퉁이를 덮는다 */
  let GX0 = -9, GX1 = FW + 9, GY0 = -12;                // 폰 가로는 옆 · 먼 곳이 더 보여 넓힌다 (viewport)
  const GY1 = FH + 6, T = 64;

  /* ── 상태 ─────────────────────────────────────────────────────── */
  let B = null, api = null, cv = null, ctx = null, raf = 0, last = 0, now = 0;
  let stat = null, props = [], walls = [], plates = null, fx = [], clouds = [], seed = 1;
  let quake = { t0: 0, until: 0, amp: 0 }, duelMark = null, gcache = null, camBase = null;
  /* 카메라 — 일기토 때 두 장수 쪽으로 다가간다. z: 배율, (X, Y): 이 세계 점을 화면 (W/2, H·.4) 에 둔다. z = 1 이면 제자리 */
  function camera(z, X, Y) {
    if (!camBase) camBase = { F, CX, CY };
    const b = camBase; F = b.F; CX = b.CX; CY = b.CY;
    if (z !== 1) { const [px, py] = proj(X, Y, .4); F = b.F * z; CX = W / 2 + (b.CX - px) * z; CY = H * .4 + (b.CY - py) * z; }
    else camBase = null;
    stat = null; kick();
  }
  /* 장면 바꾸기 — 잠깐 어두워졌다가 (그 사이 바닥을 다시 편다) */
  async function cut(fn) {
    if (!cv) return fn();
    cv.classList.add('cut'); await sleep(200);
    fn(); await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    cv.classList.remove('cut'); await sleep(220);
  }
  /* ── 다가가는 카메라 (폰 가로) ───────────────────────────────────────
   *  폰은 전장 전체를 한 화면에 담아 부대 · 효과가 작다(육각 한 칸이 손톱만 하다). 공격 · 계략 동안 그 자리로 다가갔다가 돌아온다.
   *  일기토(camera · cut)처럼 화면을 끊지 않고 미끄러지듯 — 원근 카메라의 배율은 화면에서 2D 확대 하나와 같으니,
   *  움직이는 동안은 지금 그림(전장 · 이름패 · 글자 층)을 CSS 로 키우고, 다 오면 그 카메라로 바꿔 그린다.
   *  다가갈 자리의 땅 그림(stat)은 떠나기 전에 만들고, 제자리 땅 그림은 버리지 않는다 — 바꿔 끼울 때 멈칫하지 않게.
   *  상태: 제자리 / 다가가는 중(카메라는 제자리, CSS 가 키운다) / 다가가 있음(카메라가 그 자리) / 돌아오는 중 */
  const ZOOM = { max: 1.8, min: 1.15, ms: 300, fy: .46 };
  const K1 = { s: 1, tx: 0, ty: 0 };
  let home = null, statHome = null, near = null, atNear = false, glide = null, curK = K1, letGo = 0;
  let fxc = null, fxg = null, fxDirty = false;             // 글자 층 — 이름패 위 (피해 숫자 · 계략 글자가 패 밑에 깔리지 않게)
  const zoomOk = () => !!(B && cv && B.playerSide && !camBase && typeof UI !== 'undefined' && UI.view && UI.view.phone);
  function setCss(k) {
    const t = k && k !== K1 ? `translate(${k.tx.toFixed(2)}px, ${k.ty.toFixed(2)}px) scale(${k.s.toFixed(4)})` : '';
    for (const el of [cv, plates, fxc]) if (el && el.style.transform !== t) { el.style.transformOrigin = '0 0'; el.style.transform = t; }
  }
  /* 다가가 있으면 카메라를 제자리로 되돌리되, 보이는 것은 그대로(CSS 로 같은 만큼 키워 둔다) */
  function backHome() {
    if (!atNear || !home) return;
    F = home.F; CX = home.CX; CY = home.CY; stat = statHome || null; atNear = false;
    curK = near.K; setCss(curK);
  }
  /* 세계 (X, Y) 를 화면 (W/2, H·fy) 에 두고 z 배로 — 그 카메라 값과, 지금 그림에 걸 같은 크기의 CSS 확대 */
  function aim(X, Y, z) {
    const [px, py] = proj(X, Y, .4), qx = W / 2, qy = H * ZOOM.fy;
    return { F: F * z, CX: qx + (CX - px) * z, CY: qy + (CY - py) * z, K: { s: z, tx: qx - px * z, ty: qy - py * z } };
  }
  /* 두 자리(세계)가 함께 들어오게 다가간다 — hold ms 뒤 저절로 돌아온다(release 를 못 받아도) */
  function focusOn(ax, ay, bx, by, hold) {
    if (!zoomOk()) return Promise.resolve();
    clearTimeout(letGo); letGo = setTimeout(release, hold || 4000);
    backHome();
    if (!home) { home = { F, CX, CY }; statHome = stat; }
    const [x0, y0] = proj(ax, ay, .4), [x1, y1] = proj(bx, by, .4);
    const z = clamp(Math.min(ZOOM.max, W * .62 / (Math.abs(x1 - x0) + 150), H * .44 / (Math.abs(y1 - y0) + 120)), 1, ZOOM.max);
    if (z < ZOOM.min) { release(); return Promise.resolve(); }
    const T = aim((ax + bx) / 2, (ay + by) / 2, z);
    const keep = { F, CX, CY };                               // 다가갈 자리의 땅 그림 — 지금 만들어 둔다
    F = T.F; CX = T.CX; CY = T.CY; T.stat = buildStatic(); F = keep.F; CX = keep.CX; CY = keep.CY;
    near = T;
    const ws = document.getElementById('warscreen'); if (ws) ws.classList.add('focus');
    return new Promise(res => { glide = { from: curK, to: T.K, t0: performance.now(), ms: ZOOM.ms, arrive: true, res }; kick(); });
  }
  /* ms 뒤에 제자리로 */
  function release(ms) {
    clearTimeout(letGo);
    if (ms) { letGo = setTimeout(release, ms); return; }
    letGo = 0;
    if (!near && !glide) return;
    backHome(); near = null;
    const ws = document.getElementById('warscreen'); if (ws) ws.classList.remove('focus');
    if (glide && glide.res) glide.res();
    glide = { from: curK, to: K1, t0: performance.now(), ms: ZOOM.ms, arrive: false }; kick();
  }
  /* 곧장 제자리로 — 일기토 · 화면 크기 바뀜 · 싸움 끝 */
  function homeNow() {
    clearTimeout(letGo); letGo = 0;
    if (glide && glide.res) glide.res();
    if (atNear && home) { F = home.F; CX = home.CX; CY = home.CY; stat = statHome || null; }
    home = null; statHome = null; near = null; atNear = false; glide = null; curK = K1; setCss(K1);
    const ws = document.getElementById('warscreen'); if (ws) ws.classList.remove('focus');
  }
  /* 매 프레임 — 미끄러지는 중이면 CSS 확대를 옮기고, 다 오면 그 카메라로 바꿔 그린다 */
  function glideStep(t) {
    if (!glide) return;
    const p = clamp((t - glide.t0) / glide.ms, 0, 1), e = p < .5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
    const a = glide.from, b = glide.to;
    curK = { s: a.s + (b.s - a.s) * e, tx: a.tx + (b.tx - a.tx) * e, ty: a.ty + (b.ty - a.ty) * e };
    if (p >= 1) {
      const g0 = glide; glide = null;
      if (g0.arrive && near) { F = near.F; CX = near.CX; CY = near.CY; stat = near.stat; atNear = true; }
      else if (!g0.arrive) home = null;                       // 제자리 — 다음에 다가갈 때 다시 잰다(제자리 땅 그림은 stat 그대로)
      curK = K1;
      if (g0.res) g0.res();
    }
    setCss(curK);
  }
  /* 화면 흔들림 — 큰 타격 · 돌격이 맞닿는 순간 */
  function shake(amp, ms) { const t = performance.now(); if (amp >= quake.amp * Math.max(0, (quake.until - t) / Math.max(1, quake.until - quake.t0))) quake = { t0: t, until: t + ms, amp }; }
  /* 흙먼지 · 불똥 무더기 (세계 좌표) */
  function dustBurst(X, Y, n, spread = .6, big = 1) {
    const t = performance.now();
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.28, r = Math.random() * spread;
      fx.push({ k: 'dust', t0: t + i * 18, dur: 1000 + Math.random() * 600, X: X + Math.cos(a) * r, Y: Y + Math.sin(a) * r * .7, vx: Math.cos(a) * .7 * big, r: (.24 + Math.random() * .16) * big, up: .4 + Math.random() * .35 });
    }
  }
  function sparkBurst(X, Y, Z, n, slash) {
    const t = performance.now();
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.28, sp = 1.2 + Math.random() * 2.2;
      fx.push({ k: 'spk', t0: t, dur: 280 + Math.random() * 260, X: X + (Math.random() - .5) * .2, Y: Y + (Math.random() - .5) * .2, Z, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * .5, vz: 1.2 + Math.random() * 2.6 });
    }
    fx.push({ k: 'glow', t0: t, dur: 170, X, Y, Z, r: .55 });
    if (slash) fx.push({ k: 'slash', t0: t, dur: 210, X, Y, Z: Z + .1, a: Math.random() * 6.28, r: .42 + Math.random() * .18 });
  }

  /* 칸 → 지형. 격자 밖도 이어진다: 성은 오른쪽으로, 강은 위아래로, 둘레엔 멀수록 산이 많다 */
  const sm = v => v * v * (3 - 2 * v);
  function noise(x, y, k) {
    const x0 = Math.floor(x), y0 = Math.floor(y), fx_ = sm(x - x0), fy = sm(y - y0);
    const a = hash(x0, y0, k + seed), b = hash(x0 + 1, y0, k + seed), c = hash(x0, y0 + 1, k + seed), d = hash(x0 + 1, y0 + 1, k + seed);
    return a + (b - a) * fx_ + (c - a) * fy + (a - b - c + d) * fx_ * fy;
  }
  const inField = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;
  function terr(x, y) {
    if (inField(x, y)) return B.grid[y][x];
    if (y >= CY0 && y <= CY1 && x >= COLS && x < COLS + 4) return 4;
    if (B.river) {
      const r = y < 0 ? B.river[0] + Math.round(Math.sin(y * .9 + seed) * .8) : y >= ROWS ? B.river[1] + Math.round(Math.sin(y * .8 + seed) * .8) : null;
      if (r != null && (x === r || x === r + 1)) return 3;
    }
    if (x >= COLS && y >= 0 && y < ROWS) return hash(x, y, 3) < .3 ? 1 : 0;   // 성 앞뒤의 빈 땅
    const out = Math.max(-x, x - COLS + 1, -y, y - ROWS + 1);
    const n = noise(x / 2.6, y / 2.1, 11);
    if (n > .66 - Math.min(.22, out * .05) - (y < 0 ? .08 : 0)) return 2;      // 멀리 · 북쪽일수록 산줄기
    if (noise(x / 2.2, y / 2.2, 17) > .6) return 1;
    return 0;
  }
  const RANGE_X = [-6, COLS + 5], RANGE_Y = [-8, ROWS + 3];

  /* ── 땅 그림 (위에서 내려다본 평면) ───────────────────────────── */
  const gp = (X, Y) => [(X - GX0) * T, (Y - GY0) * T];
  function hexPoly(g, x, y, r = 1) {
    const [cx, cy] = hexC(x, y);
    g.beginPath();
    for (let i = 0; i < 6; i++) { const a = Math.PI / 180 * (60 * i - 30), [px, py] = gp(cx + Math.cos(a) * r, cy + Math.sin(a) * r); i ? g.lineTo(px, py) : g.moveTo(px, py); }
    g.closePath();
  }
  /* 이음매 없는 바둑판 — 반 칸 밀린 사본 위에, 가장자리로 갈수록 엷어지는 원본을 얹는다 (뒤집어 붙이면 데칼코마니가 보인다) */
  const TILES = {};
  function seamTile(k, s) {
    const key = k + s; if (TILES[key]) return TILES[key];
    const im = img(k), c = mk(s, s), x = c.getContext('2d'), h = s / 2;
    for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) x.drawImage(im, dx ? -h : h, dy ? -h : h, s, s);
    const m = mk(s, s), mx = m.getContext('2d');
    mx.drawImage(im, 0, 0, s, s);
    mx.globalCompositeOperation = 'destination-in';
    for (const v of [0, 1]) {
      const gr = v ? mx.createLinearGradient(0, 0, 0, s) : mx.createLinearGradient(0, 0, s, 0);
      gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(.3, 'rgba(0,0,0,1)'); gr.addColorStop(.7, 'rgba(0,0,0,1)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      mx.fillStyle = gr; mx.fillRect(0, 0, s, s);
    }
    x.drawImage(m, 0, 0);
    return (TILES[key] = c);
  }
  function groundCanvas() {
    const GW = (GX1 - GX0) * T, GH = (GY1 - GY0) * T;
    const c = mk(GW, GH), g = c.getContext('2d');
    /* 바탕 — 풀밭에 황토 얼룩 (큰 무늬로 들판 같게) */
    g.fillStyle = g.createPattern(seamTile('f_meadow', T * 5), 'repeat'); g.fillRect(0, 0, GW, GH);
    const lo = mk(GW, GH), lg = lo.getContext('2d');
    for (let y = 0; y < GH; y += T) for (let x = 0; x < GW; x += T) {
      const n = noise(x / T / 4.5, y / T / 3.6, 31);
      if (n > .52) { lg.fillStyle = `rgba(255,255,255,${clamp((n - .52) * 4, 0, 1)})`; lg.fillRect(x, y, T, T); }
    }
    const lo2 = mk(GW, GH), l2 = lo2.getContext('2d');
    l2.filter = `blur(${T * 1.2}px)`; l2.drawImage(lo, 0, 0); l2.filter = 'none';
    l2.globalCompositeOperation = 'source-in'; l2.fillStyle = l2.createPattern(seamTile('f_loess', T * 5), 'repeat'); l2.fillRect(0, 0, GW, GH);
    g.globalAlpha = .7; g.drawImage(lo2, 0, 0); g.globalAlpha = 1;
    g.globalCompositeOperation = 'multiply'; g.fillStyle = g.createPattern(seamTile('g_grass', T * 3), 'repeat');
    g.globalAlpha = .35; g.fillRect(0, 0, GW, GH); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    /* 지형별 — 칸 모양을 흐려 자연스럽게 섞는다 (성 포석만 또렷하게) */
    const TEX = { 1: 'g_forest', 2: 'f_loess', 3: 'g_water', 4: 'g_paving' };
    for (const t of [3, 1, 2, 4]) {
      const m = mk(GW, GH), mg = m.getContext('2d');
      mg.fillStyle = '#fff';
      let any = false;
      for (let y = RANGE_Y[0]; y < RANGE_Y[1]; y++) for (let x = RANGE_X[0]; x < RANGE_X[1]; x++) {
        if (terr(x, y) !== t) continue;
        any = true; hexPoly(mg, x, y, t === 4 ? 1.02 : t === 3 ? 1.05 : 1.12); mg.fill();
      }
      if (!any) continue;
      if (t !== 4) { const b = mk(GW, GH), bg = b.getContext('2d'); bg.filter = `blur(${T * (t === 3 ? .3 : .42)}px)`; bg.drawImage(m, 0, 0); mg.clearRect(0, 0, GW, GH); mg.drawImage(b, 0, 0); }
      if (t === 3) {                                  // 물가 — 젖은 흙 테두리를 먼저, 물은 조금 안쪽
        const bank = mk(GW, GH), bk = bank.getContext('2d');
        bk.filter = `blur(${T * .35}px)`; bk.drawImage(m, 0, 0); bk.filter = 'none';
        bk.globalCompositeOperation = 'source-in'; bk.fillStyle = 'rgba(58, 46, 28, .8)'; bk.fillRect(0, 0, GW, GH);
        g.drawImage(bank, 0, 0);
      }
      mg.globalCompositeOperation = 'source-in';
      mg.fillStyle = mg.createPattern(seamTile(TEX[t], T * (t === 4 ? 1.6 : 3)), 'repeat');
      mg.fillRect(0, 0, GW, GH);
      if (t === 1) { mg.globalCompositeOperation = 'source-atop'; mg.fillStyle = 'rgba(12, 22, 8, .3)'; mg.fillRect(0, 0, GW, GH); }
      if (t === 2) { mg.globalCompositeOperation = 'source-atop'; mg.fillStyle = 'rgba(70, 52, 30, .32)'; mg.fillRect(0, 0, GW, GH); }
      g.drawImage(m, 0, 0);
    }
    /* 흙길 — 집결지에서 성문으로 굽이쳐 간다 */
    const [gx0, gy0] = gp(-6, 1.5 * MID + 1.5), [gx1, gy1] = gp(SQ * WALL_X, 1.5 * MID + 1);
    g.save(); g.strokeStyle = 'rgba(150, 120, 78, .5)'; g.lineWidth = T * .42; g.lineCap = 'round'; g.filter = `blur(${T * .08}px)`;
    g.beginPath(); g.moveTo(gx0, gy0);
    g.bezierCurveTo(gx0 + (gx1 - gx0) * .35, gy0 - T * 2.2, gx0 + (gx1 - gx0) * .65, gy1 + T * 2.4, gx1, gy1); g.stroke(); g.restore();
    /* 격자 밖은 조금 가라앉힌다 */
    const dim = mk(GW, GH), dg = dim.getContext('2d');
    dg.fillStyle = 'rgba(16, 13, 8, .3)'; dg.fillRect(0, 0, GW, GH);
    dg.globalCompositeOperation = 'destination-out'; dg.fillStyle = '#000';
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) { hexPoly(dg, x, y, 1.01); dg.fill(); }
    const dimB = mk(GW, GH), db = dimB.getContext('2d'); db.filter = `blur(${T * .3}px)`; db.drawImage(dim, 0, 0);
    g.drawImage(dimB, 0, 0);
    /* 육각 격자 — 옅은 흰 선 */
    g.strokeStyle = 'rgba(255, 248, 228, .2)'; g.lineWidth = 2.2;
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) { hexPoly(g, x, y, .985); g.stroke(); }
    /* 햇빛 — 왼쪽 위에서 */
    const sun = g.createLinearGradient(0, 0, GW, GH);
    sun.addColorStop(0, 'rgba(255, 226, 170, .1)'); sun.addColorStop(.6, 'rgba(255, 226, 170, 0)'); sun.addColorStop(1, 'rgba(10, 14, 30, .16)');
    g.fillStyle = sun; g.fillRect(0, 0, GW, GH);
    return c;
  }

  /* ── 서 있는 것: 산 · 나무 · 집 ───────────────────────────────── */
  const MOUNT = { s: ['snow_1', 'snow_2', 'red_1', 'red_2', 'karst_1', 'ridge_1', 'ridge_2'], p: ['ridge_1', 'ridge_2', 'hillg_1', 'hillg_2', 'hillo_1', 'hillo_2', 'red_1'] };
  function hexProps(x, y, t, field) {
    const out = [], [cx, cy] = hexC(x, y);
    if (t === 2) {
      const set = B.cityT === 's' || !field ? MOUNT.s : MOUNT.p;
      let k = 'm_' + set[Math.floor(hash(x, y, 21) * set.length)];
      if (!img(k)) k = 'm_ridge_1';
      const big = field ? 1 : 1.25 + hash(x, y, 23) * .5;
      const ww = (3 + hash(x, y, 22) * .7) * big;
      out.push({ X: cx + (hash(x, y, 24) - .5) * .5, Y: cy - (field ? .12 : 0), k, ww, flip: hash(x, y, 25) < .5, big: 1 });
    }
    if (t === 1) {
      const spots = field ? [[-.62, -.42], [.6, -.45], [0, -.78], [-.72, .25], [.72, .22], [-.28, .62], [.34, .64]]
        : [[-.5, -.4], [.5, -.4], [0, 0], [-.55, .4], [.5, .45], [0, -.8], [0, .8]];
      spots.forEach(([ox, oy], i) => {
        if (hash(x, y, i) < .22) return;
        const k = hash(x, y, i + 9) < .55 ? 'tree_pine' : 'tree_broad';
        out.push({ X: cx + ox + (hash(x, y, i + 4) - .5) * .2, Y: cy + oy, k, hh: (k === 'tree_pine' ? 1.05 : .9) * (.82 + hash(x, y, i + 3) * .36), flip: hash(x, y, i + 5) < .5, tree: 1, tk: x + ',' + y });
      });
    }
    return out;
  }
  /* 판 하나 — 세계 크기(ww 폭 또는 hh 높이)를 화면으로 */
  function drawProp(g, p, a = 1) {
    const [sx, sy, s] = proj(p.X, p.Y);
    const sp = spr(p.k); if (!sp) return;
    const burnt = p.tk && B && B.burnt && B.burnt.has(p.tk), hot = p.tk && B && B.fire && B.fire.has(p.tk);
    const h = (p.hh ? p.hh * s : p.ww * s / sp.ar) * (burnt ? .78 : 1);
    if (!p.big) shadow(g, sx, sy, h * .34, h * .08, .28 * a);
    stand(g, p.k, sx, sy, h, { flip: p.flip, alpha: a * (burnt ? .75 : 1), sway: p.tree ? wind(sx) * (hot ? 3 : 1) : 0, gray: burnt || hot });
  }
  function shadow(g, x, y, rx, ry, a = .32) {
    g.save(); g.fillStyle = `rgba(12, 9, 5, ${a})`;
    g.beginPath(); g.ellipse(x + rx * .2, y - ry * .1, rx, ry, 0, 0, Math.PI * 2); g.fill(); g.restore();
  }

  /* ── 정적 층: 원근으로 편 땅 · 격자 밖 풍경 · 공기 ──────────────── */
  function buildStatic() {
    const c = mk(W * RS, H * RS), g = c.getContext('2d');
    g.fillStyle = '#a7a28c'; g.fillRect(0, 0, c.width, c.height);
    const gc = gcache || (gcache = groundCanvas());     // 땅 그림은 한 번만 — 카메라가 다가갈 때는 펴기만 다시
    g.imageSmoothingQuality = 'high';
    for (let j = 0; j < c.height; j++) {                 // 줄마다 — 같은 화면 줄은 같은 깊이(Y)
      const sy = (j + .5) / RS, [X0, Y] = unproj(0, sy), [X1] = unproj(W, sy), [, Y2] = unproj(0, sy + 1 / RS);
      const u0 = (X0 - GX0) * T, u1 = (X1 - GX0) * T, v0 = (Y - GY0) * T, dv = Math.max(.6, (Y2 - Y) * T);
      if (v0 < 0 || v0 > gc.height) continue;
      g.drawImage(gc, u0, v0, u1 - u0, dv, 0, j, c.width, 1.6);
    }
    g.setTransform(RS, 0, 0, RS, 0, 0);
    /* 격자 밖의 산 · 숲 · 성 안 집 (뒤에서 앞으로) */
    const far = [];
    for (let y = RANGE_Y[0]; y < RANGE_Y[1]; y++) for (let x = RANGE_X[0]; x < RANGE_X[1]; x++) {
      if (inField(x, y)) continue;
      const t = terr(x, y); if (t !== 1 && t !== 2) continue;
      const [hx, hy] = hexC(x, y);
      if (hy > FH - .2 && (t === 2 || hy < FH + .9)) continue;              // 판 앞은 비운다 (높은 산이 아래 줄을 가리지 않게)
      if (hx < 0 && hx > -2.6 && hy > -1 && hy < FH + 1) continue;           // 집결지 왼쪽도
      far.push(...hexProps(x, y, t, false));
    }
    const town = HOUSES.filter(([k]) => img(k));          // 성 안 집 — 몇 가지 묶음을 섞어 같은 집이 줄지어 서지 않게
    if (town.length) for (let y = CY0; y <= CY1; y++) for (let x = COLS; x < COLS + 4; x++) {   // 격자 밖 성 안 — 집이 빽빽한 시가
      const [hx, hy] = hexC(x, y);
      for (const k of [0, 1]) {
        const [key, hm] = town[Math.floor(hash(x, y, 46 + k) * town.length) % town.length];
        far.push({ X: hx + .25 + (k - .5) * .8 + (hash(x, y, 40 + k) - .5) * .3, Y: hy + (k ? .35 : -.3), k: key, hh: (.85 + hash(x, y, 42 + k) * .3) * hm, flip: hash(x, y, 44 + k) < .5, big: 1 });
      }
    }
    if (img('camp')) for (const [X, Y] of [[-2.4, 3.2], [-2.6, 11.4]]) far.push({ X, Y, k: 'camp', hh: 1.25, flip: Y > 6, big: 1 });
    far.sort((a, b) => a.Y - b.Y);
    for (const p of far) drawProp(g, p);
    /* 대기 원근 — 먼 곳(위)일수록 엷은 빛 */
    const hz = g.createLinearGradient(0, 0, 0, H * .42);
    hz.addColorStop(0, 'rgba(206, 198, 172, .55)'); hz.addColorStop(1, 'rgba(206, 198, 172, 0)');
    g.fillStyle = hz; g.fillRect(0, 0, W, H * .42);
    /* 위 · 아래 가장자리를 흐리게 (먼 곳은 초점 밖) */
    const b = mk(c.width, c.height), bg = b.getContext('2d');
    bg.filter = `blur(${2.6 * RS}px)`; bg.drawImage(c, 0, 0); bg.filter = 'none';
    bg.globalCompositeOperation = 'destination-in';
    const m = bg.createLinearGradient(0, 0, 0, c.height);
    m.addColorStop(0, 'rgba(0,0,0,1)'); m.addColorStop(.2, 'rgba(0,0,0,0)'); m.addColorStop(.88, 'rgba(0,0,0,0)'); m.addColorStop(1, 'rgba(0,0,0,.8)');
    bg.fillStyle = m; bg.fillRect(0, 0, c.width, c.height);
    g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(b, 0, 0);
    g.setTransform(RS, 0, 0, RS, 0, 0);
    const v = g.createRadialGradient(W / 2, H * .5, H * .4, W / 2, H * .5, W * .74);
    v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(6, 4, 2, .45)');
    g.fillStyle = v; g.fillRect(0, 0, W, H);
    return c;
  }

  /* 격자 안의 산 · 나무 (매 프레임 — 뒤에 부대가 가려지면 옅게) */
  function buildProps() {
    props = [];
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) props.push(...hexProps(x, y, B.grid[y][x], true));
  }

  /* ── 성벽 — 성 칸(WALL_X 열부터 오른쪽, CY0~CY1 행, 격자 밖 오른쪽까지)의 바깥 변을 따라 두른 두꺼운 담 ──
   *  육각 판이라 서쪽 벽은 톱니처럼 꺾인다. MID 행 서쪽 변이 성문. 변 i: 꼭짓점 i → i+1 (60i−30°) */
  const WALL_H = .78, WALL_T = .4;
  const EDGE_NB = [[[1, 0], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1]], [[1, 0], [1, 1], [0, 1], [-1, 0], [0, -1], [1, -1]]];
  const isCastle = (x, y) => y >= CY0 && y <= CY1 && x >= WALL_X && x < COLS + 4;
  const corner = (x, y, i, r = 1) => { const [cx, cy] = hexC(x, y), a = Math.PI / 180 * (60 * i - 30); return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]; };
  let GATE = null, TOWERS = [];
  function buildWalls() {
    walls = []; TOWERS = [];
    for (let y = CY0; y <= CY1; y++) for (let x = WALL_X; x < COLS + 4; x++) for (let i = 0; i < 6; i++) {
      const [dx, dy] = EDGE_NB[y & 1][i];
      if (isCastle(x + dx, y + dy)) continue;
      if (x === WALL_X && y === MID && i === 3) continue;            // 성문
      const p = corner(x, y, i), q = corner(x, y, (i + 1) % 6);
      const p2 = corner(x, y, i, 1 - WALL_T), q2 = corner(x, y, (i + 1) % 6, 1 - WALL_T);   // 안쪽(칸 가운데 쪽)
      for (let k = 0; k < 2; k++) {
        const L = (A, B_, t) => [A[0] + (B_[0] - A[0]) * t, A[1] + (B_[1] - A[1]) * t];
        const a = L(p, q, k / 2), b = L(p, q, (k + 1) / 2), a2 = L(p2, q2, k / 2), b2 = L(p2, q2, (k + 1) / 2);
        walls.push({ a, b, a2, b2, i: x * 31 + y * 7 + i * 2 + k, Y: Math.max(a[1], b[1], a2[1], b2[1]) - .02 });
      }
    }
    const g0 = corner(WALL_X, MID, 3), g1 = corner(WALL_X, MID, 4);
    GATE = [(g0[0] + g1[0]) / 2 + .12, (g0[1] + g1[1]) / 2 + .42];
    TOWERS = [corner(WALL_X, CY0, 4), corner(WALL_X, CY1, 2)].map(([X, Y]) => [X + .2, Y + .25]);
  }
  function wallFace(g, p, q, z0, z1, shade, u0) {               // 벽면 한 장 (p→q, 높이 z0→z1) 에 성벽 그림
    const wf = img('wallface');
    const A0 = proj(p[0], p[1], z0), B0 = proj(q[0], q[1], z0), A1 = proj(p[0], p[1], z1), B1 = proj(q[0], q[1], z1);
    g.beginPath(); g.moveTo(A1[0], A1[1]); g.lineTo(B1[0], B1[1]); g.lineTo(B0[0], B0[1]); g.lineTo(A0[0], A0[1]); g.closePath();
    if (wf) {
      g.save(); g.clip();
      const sw = wf.naturalWidth * .22, sh = wf.naturalHeight * .5;
      g.setTransform(RS * (B1[0] - A1[0]) / sw, RS * (B1[1] - A1[1]) / sw, RS * (A0[0] - A1[0]) / sh, RS * (A0[1] - A1[1]) / sh, RS * A1[0], RS * A1[1]);
      g.drawImage(wf, u0 * wf.naturalWidth * .7, wf.naturalHeight * .42, sw, sh, 0, 0, sw, sh);
      g.restore();
    } else { g.fillStyle = '#7a6e5a'; g.fill(); }
    if (shade) { g.fillStyle = `rgba(10, 7, 4, ${shade})`; g.fill(); }
  }
  function quad(g, pts, z, fill) {
    g.beginPath(); pts.forEach(([x, y], i) => { const [sx, sy] = proj(x, y, z); i ? g.lineTo(sx, sy) : g.moveTo(sx, sy); }); g.closePath();
    g.fillStyle = fill; g.fill();
  }
  function drawWall(g, w) {
    const u0 = hash(w.i, Math.round(w.a[1] * 3), 9);
    /* 카메라에 가까운 면이 나중에 — 먼 면, 걷는 길, 가까운 면 */
    const d1 = Math.hypot((w.a[0] + w.b[0]) / 2 - CAM[0], (w.a[1] + w.b[1]) / 2 - CAM[1]);
    const d2 = Math.hypot((w.a2[0] + w.b2[0]) / 2 - CAM[0], (w.a2[1] + w.b2[1]) / 2 - CAM[1]);
    const [far, near] = d1 > d2 ? [[w.a, w.b], [w.a2, w.b2]] : [[w.a2, w.b2], [w.a, w.b]];
    const side = Math.abs(w.a[0] - w.b[0]) < .01;          // 세로 변은 옆으로 비껴 보인다 → 조금 어둡게
    g.save();
    wallFace(g, far[0], far[1], 0, WALL_H, .3, u0);
    wallFace(g, near[0], near[1], 0, WALL_H, side ? .2 : .04, u0);
    quad(g, [w.a, w.b, w.b2, w.a2], WALL_H, '#8d8270');
    /* 여장 — 바깥 가장자리에 돌 머리 */
    const out = [w.a, w.b], inn = [w.a2, w.b2];
    for (let k = .06; k < 1; k += .3) {
      const L = (t, e) => [out[0][0] + (out[1][0] - out[0][0]) * t + (inn[0][0] - out[0][0]) * e, out[0][1] + (out[1][1] - out[0][1]) * t + (inn[0][1] - out[0][1]) * e];
      const box = [L(k, 0), L(k + .16, 0), L(k + .16, .22), L(k, .22)];
      quad(g, box, WALL_H + .14, '#a39782');
      wallFace(g, box[1], box[0], WALL_H, WALL_H + .14, .12, u0);
    }
    g.strokeStyle = 'rgba(28, 20, 12, .45)'; g.lineWidth = 1;
    const p = proj(near[0][0], near[0][1], WALL_H), q = proj(near[1][0], near[1][1], WALL_H);
    g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(q[0], q[1]); g.stroke();
    g.restore();
  }

  /* ── 부대 — 병사 군집 ───────────────────────────────────────────── */
  function squad(u) {
    if (!u._v) {
      const [x, y] = hexC(u.x, u.y);
      u._v = { x, y, shown: u.troops, lock: false, fade: 1, men: [], faceR: u.side === 'A', shake: 0, rush: null, brace: null };
    }
    const v = u._v, cav = u.weapon === '기마';
    if (!v.lock) v.shown += (Math.max(0, u.troops) - v.shown) * Math.min(1, (now - last) / 260 || 0);
    const alive = u.alive || v.lock;
    const want = alive ? clamp(Math.ceil(v.shown / (cav ? 420 : 260)), 2, cav ? 9 : 16) : 0;
    const live = v.men.filter(m => !m.die);
    if (live.length < want) {
      for (let i = live.length; i < want; i++) v.men.push({ ph: Math.random() * 6.28, jx: (Math.random() - .5) * .07, jy: (Math.random() - .5) * .06, px: null, py: null, die: 0 });
    } else if (live.length > want) {
      /* 앞줄에서 쓰러진다 — 무작위로 섞어서 */
      live.filter(m => !(v.champ && v.champ.m === m)).slice(0, Math.max(want + 2, Math.ceil(live.length * .6))).sort(() => Math.random() - .5).slice(0, live.length - want)
        .forEach(m => { m.die = now; m.kx = (v.faceR ? -1 : 1) * (.12 + Math.random() * .18); });
    }
    v.men = v.men.filter(m => !m.die || now - m.die < 900);
    return v;
  }
  function squadItems(u, list, dt) {
    const v = squad(u);
    const [tx, ty] = hexC(u.x, u.y);
    const d = Math.hypot(tx - v.x, ty - v.y), step = dt / 1000 * 7;            // 칸 사이를 걸어서 (초당 7)
    if (d > 0) { const k = Math.min(1, step / d); v.x += (tx - v.x) * k; v.y += (ty - v.y) * k; }
    if (!u.alive && !v.lock) v.fade = Math.max(0, v.fade - dt / 700);
    /* 걸을 때 이는 흙먼지 — 기마는 더 짙게 */
    if (d > .05 && v.fade > .5 && Math.random() < dt / (u.weapon === '기마' ? 45 : 110))
      fx.push({ k: 'dust', t0: now, dur: 900 + Math.random() * 500, X: v.x + (Math.random() - .5) * .9, Y: v.y + (Math.random() - .5) * .6, vx: (tx > v.x ? -1 : 1) * .25, r: u.weapon === '기마' ? .2 : .14, up: .25 });
    if (v.fade <= 0) return;
    const kind = UNIT[u.weapon] || 'spear', cav = kind === 'cav', fwd = v.faceR ? 1 : -1;
    const live = v.men.filter(m => !m.die), n = live.length;
    const files = cav ? Math.min(3, n) : Math.min(4, Math.max(2, Math.ceil(Math.sqrt(n * 1.1))));
    const spX = cav ? .46 : .32, spY = cav ? .38 : .29;
    const ranks = Math.ceil(n / files);
    const k = img(`u_${kind}_f`) ? `u_${kind}_f` : 'u_spear_f';
    const hgt = MAN_H[kind], flip = v.faceR;                   // _f 는 왼쪽 아래를 본다 → 오른쪽을 보면 뒤집는다
    const ka = 1 - Math.exp(-dt / 110), col = u.side === 'A' ? B.atkColor : B.defColor;
    const done = u.acted && u.alive;                                  // 오늘 이미 움직인 부대는 회색
    live.forEach((m, i) => {
      const r = Math.floor(i / files), f = i % files;
      const ox = fwd * ((ranks - 1) / 2 - r) * spX + m.jx, oy = (f - (files - 1) / 2) * spY + (r % 2 ? spY * .5 : 0) * (files > 1 ? 1 : 0) + m.jy;
      let gx = v.x + ox, gy = v.y + oy;
      if (v.champ) {                                                        // 일기토 — 장수가 대열 앞으로 나서고, 병사들은 한 걸음 물러나 둘러선다
        if (v.champ.m === m) { gx = v.champ.X; gy = v.champ.Y; }
        else { gx -= v.champ.ux * .5; gy -= v.champ.uy * .5; }
      }
      if (m.px == null) { m.px = gx; m.py = gy; }
      m.px += (gx - m.px) * ka; m.py += (gy - m.py) * ka;
      m.rank = r;
    });
    const T0 = now;
    for (const m of v.men) {
      if (m.px == null) continue;
      let X = m.px, Y = m.py, rot = 0, a = v.fade, lift = 0;
      /* 돌격 — 앞줄부터 상대 군집 속으로 쏟아져 들어갔다 돌아온다 */
      if (v.rush && !m.die) {
        const R = v.rush, p = (T0 - R.t0 - (m.rank || 0) * 40 - (m.ph % 1) * 50) / R.dur;
        if (p > 0 && p < 1) {
          const go = p < .32 ? ease(p / .32) : p < .74 ? 1 : 1 - ease((p - .74) / .26);
          const reach = 1 - (m.rank || 0) * .12;
          X += R.dx * go * reach + (p > .32 && p < .74 ? Math.sin(T0 / 55 + m.ph * 3) * .05 : 0);
          Y += R.dy * go * reach + Math.cos(m.ph * 5) * .12 * go;
          lift = p < .32 ? Math.abs(Math.sin(p * 30 + m.ph)) * .04 : 0;
        }
      }
      if (v.brace && !m.die) { const p = (T0 - v.brace.t0) / v.brace.dur; if (p > 0 && p < 1) { const k2 = Math.sin(p * Math.PI); X += v.brace.dx * k2; Y += v.brace.dy * k2; } }
      const champ = v.champ && v.champ.m === m;
      if (champ) for (const L of [v.champ.lunge, v.champ.knock]) {
        if (!L) continue;
        const p = (T0 - L.t0) / L.dur;
        if (p > 0 && p < 1) { const go = p < .35 ? ease(p / .35) : p < .6 ? 1 : 1 - ease((p - .6) / .4); X += L.dx * go; Y += L.dy * go; lift = Math.max(lift, Math.sin(p * Math.PI) * .03); }
      }
      if (m.die) {                                             // 쓰러진다 — 뒤로 밀리며 눕고 흐려진다
        const p = clamp((T0 - m.die) / 900, 0, 1);
        X += (m.kx || 0) * ease(Math.min(1, p * 2.5)); rot = (v.faceR ? -1 : 1) * 1.35 * ease(Math.min(1, p * 2.2));
        a *= 1 - clamp((p - .55) / .45, 0, 1);
      }
      const [sx, sy0, s] = proj(X, Y, lift);
      const shake = v.shake > T0 ? Math.sin(T0 / 22 + m.ph) * 1.6 : 0;
      const moving = Math.hypot(v.x - tx, v.y - ty) > .05;
      const bob = moving ? Math.abs(Math.sin(T0 / 90 + m.ph)) * 1.6 : Math.sin(T0 / 300 + m.ph) * .5;
      const sy = sy0 - (m.die ? 0 : bob);
      const fs = champ ? v.champ.flash : v.champ ? 0 : v.flash, fl = fs ? 1 - (T0 - fs) / 170 : 0;
      const hh = hgt * s * (champ ? 1.2 : 1);
      list.push({
        y: sy0, draw: g => {
          shadow(g, sx + shake, sy0, (cav ? .2 : .12) * s * (champ ? 1.3 : 1), (cav ? .06 : .045) * s, .34 * a);
          stand(g, k, sx + shake, sy, hh, { flip, gray: done && !champ, alpha: a, rot, tint: col, flash: fl > 0 && !m.die ? fl * .85 : 0 });
        },
      });
    }
    /* 깃발 — 뒷줄 가운데 */
    const [fx_, fy_, fs] = proj(v.x - fwd * (ranks / 2 + .2) * spX, v.y - .06);
    list.push({ y: fy_ - .5, draw: g => flag(g, u, fx_, fy_, fs, v.fade) });
    v.screen = proj(v.x, v.y);
    { const [px, py, ps] = v.screen; v.top = [px, py - ps * (cav ? 1.3 : 1.18)]; }   // 이름패는 깃발 위
  }
  function flag(g, u, x, y, s, a) {
    const col = u.side === 'A' ? B.atkColor : B.defColor;
    const ch = (!u.faceless && typeof HANJA !== 'undefined' && HANJA[u.name]) ? HANJA[u.name][0] : (u.faceless ? '兵' : u.name[0]);
    const big = u.cmd ? 1.3 : 1, top = y - s * 1.05 * big, fw = s * .48 * big, fh = s * .34 * big;
    g.save(); g.globalAlpha *= a;
    g.strokeStyle = '#2b2016'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x, y); g.lineTo(x, top); g.stroke();
    g.fillStyle = '#c9a860'; g.beginPath(); g.arc(x, top - 1, 1.8, 0, 7); g.fill();
    const N = 6;
    for (let i = 0; i < N; i++) {
      const t0 = i / N, w0 = Math.sin(now / 170 - i * .9) * 1.6 * t0;
      g.fillStyle = col; g.globalAlpha = a * (i % 2 ? .95 : 1);
      g.fillRect(x + fw * t0, top + 1 + w0, fw / N + .6, fh);
    }
    g.globalAlpha = a;
    if (u.cmd) {                                            // 총대장 — 금빛 테두리 깃발
      g.strokeStyle = '#e8c878'; g.lineWidth = 1.6; g.strokeRect(x + .5, top + 1, fw, fh);
      g.fillStyle = '#f1d38a'; g.beginPath(); g.moveTo(x - 2.4, top - 1); g.lineTo(x, top - 5.5); g.lineTo(x + 2.4, top - 1); g.fill();
    }
    g.font = `700 ${Math.round(fh * .7)}px "Noto Serif KR", serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = lum(col) > .6 ? '#2a1e12' : '#f6ecd2';
    g.fillText(ch, x + fw / 2, top + 1 + fh / 2 + Math.sin(now / 170 - 3) * .8);
    g.restore();
  }
  function lum(hex) {
    const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})/i.exec(hex || '#888'); if (!m) return .5;
    return (parseInt(m[1], 16) * .3 + parseInt(m[2], 16) * .59 + parseInt(m[3], 16) * .11) / 255;
  }
  const hexA = (hex, a) => { const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})/i.exec(hex || '#fff'); return m ? `rgba(${parseInt(m[1], 16)},${parseInt(m[2], 16)},${parseInt(m[3], 16)},${a})` : hex; };

  /* ── 칸 표시 (이동 · 공격 · 선택 · 가리킴) — 원근 육각 ─────────── */
  function hexScreen(g, x, y, r) {
    const [cx, cy] = hexC(x, y);
    g.beginPath();
    for (let i = 0; i < 6; i++) { const a = Math.PI / 180 * (60 * i - 30), [px, py] = proj(cx + Math.cos(a) * r, cy + Math.sin(a) * r); i ? g.lineTo(px, py) : g.moveTo(px, py); }
    g.closePath();
  }
  function cell(g, x, y, fill, line, r = .92, lw = 1.4) {
    hexScreen(g, x, y, r);
    if (fill) { g.fillStyle = fill; g.fill(); }
    if (line) { g.strokeStyle = line; g.lineWidth = lw; g.stroke(); }
  }
  function marks(g) {
    const pulse = .5 + .5 * Math.sin(now / 240);
    /* 다 탄 자리 — 검게 그을린 땅 */
    if (B.burnt) for (const k of B.burnt) { const [x, y] = k.split(',').map(Number); cell(g, x, y, 'rgba(22, 16, 10, .5)', null, .96); }
    /* 타는 칸 — 땅이 달아오른 빛 (불꽃은 깊이 순서로 따로) */
    if (B.fire) for (const k of B.fire.keys()) {
      const [x, y] = k.split(',').map(Number), [cx, cy] = hexC(x, y), [sx, sy, s] = proj(cx, cy);
      const fl = .75 + .25 * Math.sin(now / 90 + x * 3 + y) * Math.sin(now / 57 + y);
      g.save(); g.globalCompositeOperation = 'lighter';
      const gr = g.createRadialGradient(sx, sy, 0, sx, sy, s * 1.5);
      gr.addColorStop(0, `rgba(255, 150, 50, ${.5 * fl})`); gr.addColorStop(.5, `rgba(220, 70, 20, ${.22 * fl})`); gr.addColorStop(1, 'rgba(120, 20, 0, 0)');
      g.fillStyle = gr; g.beginPath(); g.ellipse(sx, sy, s * 1.5, s * 1.5 * .58, 0, 0, 7); g.fill();
      g.restore();
      cell(g, x, y, 'rgba(40, 14, 4, .32)', null, .95);
    }
    /* 적이 닿는 곳 (살펴보기 · 적 범위) */
    if (B.zone) B.zone.forEach((v, k) => { const [x, y] = k.split(',').map(Number); cell(g, x, y, `rgba(196, 40, 22, ${.13 + .05 * pulse})`, 'rgba(255, 120, 90, .42)', .88, 1.2); });
    /* 계략의 과녁 */
    if (B.tacTargets) B.tacTargets.forEach(k => { const [x, y] = k.split(',').map(Number); cell(g, x, y, `rgba(150, 110, 255, ${.14 + .1 * pulse})`, 'rgba(214, 196, 255, .85)', .9, 1.6); });
    if (B.pend && B.pend.fx != null) cell(g, B.pend.fx, B.pend.fy, `rgba(255, 228, 150, ${.3 + .2 * pulse})`, '#fff4d0', 1, 3.2);
    if (B.mode === 'move' && B.sel) B.reach.forEach(k => { const [x, y] = k.split(',').map(Number); cell(g, x, y, `rgba(255, 232, 170, ${.17 + .06 * pulse})`, 'rgba(250, 220, 150, .8)', .9, 1.5); });
    if ((B.mode === 'attack' || B.mode === 'move') && B.sel) (B.targets || []).forEach(u => cell(g, u.x, u.y, `rgba(210, 46, 26, ${.18 + .14 * pulse})`, 'rgba(250, 110, 80, .9)', .94, 2));
    for (const u of B.units) {
      if (!u.alive) continue;
      cell(g, u.x, u.y, hexA(u.side === 'A' ? B.atkColor : B.defColor, .12), hexA(u.side === 'A' ? B.atkColor : B.defColor, .55), .84, 1.6);
    }
    if (B.sel) cell(g, B.sel.x, B.sel.y, `rgba(245, 220, 156, ${.14 + .1 * pulse})`, '#f5dc9c', .97, 2.2);
    if (B.hoverTile) { const [x, y] = B.hoverTile; cell(g, x, y, 'rgba(255,255,255,.08)', 'rgba(255, 248, 230, .8)', .98, 1.6); }
    /* 손가락의 첫 누름 — «여기로?» · «이 적을?» (js/battle.js humanTurn) */
    if (B.pend) {
      const [x, y] = B.pend.u ? [B.pend.u.x, B.pend.u.y] : [B.pend.x, B.pend.y];
      cell(g, x, y, B.pend.u ? `rgba(235, 60, 36, ${.3 + .2 * pulse})` : `rgba(255, 228, 150, ${.3 + .2 * pulse})`, '#fff4d0', 1, 3.2);
    }
  }
  /* 불꽃 — 칸마다 혀 아홉 개. 바깥 불꽃(주황→붉음) 위에 속불(흰 노랑), 바람 쪽으로 눕는다 */
  const WIND_ANG = [0, 180, 60, 120, 300, 240];
  const windX = () => B && B.wind != null ? Math.cos(WIND_ANG[B.wind] * Math.PI / 180) : 0;
  function tongue(g, x, y, w, h, lean, core) {
    const gr = g.createLinearGradient(x, y, x + lean, y - h);
    if (core) { gr.addColorStop(0, 'rgba(255, 252, 228, .95)'); gr.addColorStop(.45, 'rgba(255, 214, 120, .65)'); gr.addColorStop(1, 'rgba(255, 160, 60, 0)'); }
    else { gr.addColorStop(0, 'rgba(255, 176, 64, .8)'); gr.addColorStop(.4, 'rgba(244, 96, 22, .55)'); gr.addColorStop(1, 'rgba(150, 26, 8, 0)'); }
    g.fillStyle = gr;
    g.beginPath(); g.moveTo(x - w, y);
    g.bezierCurveTo(x - w, y - h * .45, x + lean - w * .25, y - h * .72, x + lean, y - h);
    g.bezierCurveTo(x + lean + w * .25, y - h * .72, x + w, y - h * .45, x + w, y);
    g.quadraticCurveTo(x, y + w * .4, x - w, y);
    g.fill();
  }
  function flames(g, x, y) {
    const [cx, cy] = hexC(x, y), wx = windX();
    g.save(); g.globalCompositeOperation = 'lighter';
    const spots = [];
    for (let i = 0; i < 9; i++) spots.push([cx + (hash(x, y, 60 + i) - .5) * 1.25, cy + (hash(x, y, 70 + i) - .5) * 1.05, i]);
    spots.sort((a, b) => a[1] - b[1]);
    for (const [X, Y, i] of spots) {
      const [sx, sy, s] = proj(X, Y);
      const ph = now / 150 + i * 1.7 + hash(x, y, 80 + i) * 6;
      const h = s * (.62 + .22 * Math.sin(ph) + .1 * Math.sin(ph * 2.3)) * (.75 + hash(x, y, 90 + i) * .55);
      const w = s * (.15 + .04 * Math.sin(ph * 1.3));
      const lean = wx * h * .32 + Math.sin(ph * .7) * w * .4;
      tongue(g, sx, sy, w, h, lean, false);
      tongue(g, sx, sy - h * .04, w * .48, h * .52, lean * .55, true);
    }
    g.restore();
  }
  /* 물빛 — 물 칸 위로 가는 빛줄이 천천히 흐른다 */
  function water(g) {
    if (!B.hasWater) return;
    g.save(); g.strokeStyle = 'rgba(230, 240, 236, .26)'; g.lineWidth = 1.2;
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) if (B.grid[y][x] === 3) for (let k = 0; k < 3; k++) {
      const [cx, cy] = hexC(x, y), ph = (now / 2600 + hash(x, y, k)) % 1;
      const [sx, sy, s] = proj(cx - .55 + ph * 1.1, cy - .5 + k * .5);
      g.globalAlpha = Math.sin(ph * Math.PI);
      g.beginPath(); g.moveTo(sx - s * .2, sy); g.quadraticCurveTo(sx, sy - 2, sx + s * .2, sy); g.stroke();
    }
    g.restore();
  }

  /* ── 효과: 화살 · 먼지 · 불티 · 피해 숫자 (세계 좌표) ─────────────── */
  function drawFx(g) {
    fx = fx.filter(f => now - f.t0 < f.dur);
    for (const f of fx) {
      const p = (now - f.t0) / f.dur;
      if (p < 0 || f.k === 'num') continue;                  // 글자는 이름패 위 글자 층에서 (drawText)
      if (f.k === 'arrow') {
        const at = t => proj(f.x0 + (f.x1 - f.x0) * t, f.y0 + (f.y1 - f.y0) * t, f.z0 + (f.z1 - f.z0) * t + Math.sin(t * Math.PI) * f.arc);
        const t = clamp(p, 0, 1), [x, y] = at(t), [x2, y2] = at(clamp(t - .09, 0, 1));
        g.strokeStyle = 'rgba(30, 22, 12, .95)'; g.lineWidth = 1.6;
        g.beginPath(); g.moveTo(x2, y2); g.lineTo(x, y); g.stroke();
        g.strokeStyle = 'rgba(240, 230, 205, .8)'; g.lineWidth = 2;                 // 깃
        const fx2 = x2 + (x - x2) * .25, fy2 = y2 + (y - y2) * .25;
        g.beginPath(); g.moveTo(x2, y2); g.lineTo(fx2, fy2); g.stroke();
      } else if (f.k === 'dust') {                             // 흙먼지 — 부풀며 떠올라 흩어진다
        const e = 1 - Math.pow(1 - p, 2), r0 = f.r || .14;
        const [x, y, s] = proj(f.X + f.vx * e, f.Y, e * (f.up || .25));
        const r = s * (r0 + e * r0 * 2.6);
        const gr = g.createRadialGradient(x, y, 0, x, y, r);
        const a = (1 - p) * .72 * Math.min(1, p * 8);
        gr.addColorStop(0, `rgba(198, 172, 128, ${a})`); gr.addColorStop(.55, `rgba(176, 150, 108, ${a * .6})`); gr.addColorStop(1, 'rgba(160, 136, 98, 0)');
        g.fillStyle = gr; g.beginPath(); g.ellipse(x, y, r, r * .62, 0, 0, 7); g.fill();
      } else if (f.k === 'spk') {                              // 불똥 — 튀어 올랐다 떨어지는 짧은 금줄
        const t = p * f.dur / 1000, t2 = Math.max(0, t - .06);
        const at = tt => proj(f.X + f.vx * tt, f.Y + f.vy * tt, Math.max(0, f.Z + f.vz * tt - 9 * tt * tt));
        const [x, y, s] = at(t), [x2, y2] = at(t2);
        g.save(); g.globalCompositeOperation = 'lighter';
        g.strokeStyle = `rgba(255, ${235 - p * 90 | 0}, ${170 - p * 120 | 0}, ${1 - p * .8})`; g.lineWidth = Math.max(1.6, s * .045); g.lineCap = 'round';
        g.beginPath(); g.moveTo(x2, y2); g.lineTo(x, y); g.stroke(); g.restore();
      } else if (f.k === 'glow') {                             // 맞닿는 점의 번쩍임
        const [x, y, s] = proj(f.X, f.Y, f.Z), r = s * f.r * (1 + p);
        g.save(); g.globalCompositeOperation = 'lighter';
        const gr = g.createRadialGradient(x, y, 0, x, y, r);
        gr.addColorStop(0, `rgba(255, 250, 230, ${(1 - p) * .95})`); gr.addColorStop(.4, `rgba(255, 210, 140, ${(1 - p) * .5})`); gr.addColorStop(1, 'rgba(255, 180, 90, 0)');
        g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.restore();
      } else if (f.k === 'slash') {                            // 칼날이 지나간 흰 초승달
        const [x, y, s] = proj(f.X, f.Y, f.Z), r = s * f.r, a0 = f.a + p * .9;
        g.save(); g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
        for (let i = 0; i < 3; i++) {
          g.strokeStyle = `rgba(255, 248, 225, ${(1 - p) * (.9 - i * .28)})`; g.lineWidth = (3.2 - i) * (1 - p * .5);
          g.beginPath(); g.ellipse(x, y, r * (1 + i * .06), r * .55 * (1 + i * .06), 0, a0 - 1.1 + i * .12, a0 + .2 * (1 - p)); g.stroke();
        }
        g.restore();
      } else if (f.k === 'spark') {
        const [x, y, s] = proj(f.X, f.Y, f.Z);
        g.strokeStyle = `rgba(255, 228, 164, ${1 - p})`; g.lineWidth = 1.5;
        for (let i = 0; i < 4; i++) {
          const a = f.a + i * 1.57, r0 = s * (.05 + p * .3), r1 = r0 + s * .1;
          g.beginPath(); g.moveTo(x + Math.cos(a) * r0, y + Math.sin(a) * r0 * .7); g.lineTo(x + Math.cos(a) * r1, y + Math.sin(a) * r1 * .7); g.stroke();
        }
      } else if (f.k === 'smoke') {                            // 연기 — 바람 따라 흘러가며 부푼다
        const [x, y, s] = proj(f.X + windX() * p * 1.6, f.Y - p * .4, .5 + p * 2.6);
        const r = s * (f.r + p * .7);
        const gr = g.createRadialGradient(x, y, 0, x, y, r);
        gr.addColorStop(0, `rgba(58, 52, 46, ${(1 - p) * .34 * Math.min(1, p * 6)})`); gr.addColorStop(1, 'rgba(58, 52, 46, 0)');
        g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
      } else if (f.k === 'rock') {                             // 낙석 — 비탈에서 튀며 굴러떨어지는 돌덩이
        const e = clamp(p, 0, 1), X = f.x0 + (f.x1 - f.x0) * e, Y = f.y0 + (f.y1 - f.y0) * e;
        const Z = f.z0 * (1 - e) + Math.abs(Math.sin(e * Math.PI * f.hops)) * .5 * (1 - e);
        const [x, y, s] = proj(X, Y, Z), [sx, sy] = proj(X, Y, 0), r = Math.max(2, s * f.r);
        g.fillStyle = 'rgba(0, 0, 0, .28)'; g.beginPath(); g.ellipse(sx, sy, r * 1.1, r * .45, 0, 0, 7); g.fill();
        g.save(); g.translate(x, y); g.rotate(f.a + e * 9);
        g.fillStyle = '#5e554b'; g.strokeStyle = 'rgba(20, 14, 8, .85)'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(-r, -r * .3); g.lineTo(-r * .4, -r); g.lineTo(r * .7, -r * .7); g.lineTo(r, r * .2); g.lineTo(r * .3, r); g.lineTo(-r * .8, r * .6); g.closePath(); g.fill(); g.stroke();
        g.fillStyle = 'rgba(210, 200, 182, .45)'; g.beginPath(); g.moveTo(-r * .4, -r); g.lineTo(r * .7, -r * .7); g.lineTo(r * .1, -r * .1); g.closePath(); g.fill();
        g.restore();
        if (Z < .35 && Math.random() < .3) fx.push({ k: 'dust', t0: now, dur: 650, X, Y, vx: 0, r: .14, up: .15 });     // 땅에 닿을 때만 먼지
      } else if (f.k === 'ember') {                            // 불티
        const [x, y, s] = proj(f.X + windX() * p * .8 + Math.sin(f.ph + p * 9) * .08, f.Y, .3 + p * 1.8);
        g.save(); g.globalCompositeOperation = 'lighter';
        g.fillStyle = `rgba(255, ${190 - p * 90 | 0}, 90, ${1 - p})`; g.beginPath(); g.arc(x, y, Math.max(.8, s * .025), 0, 7); g.fill(); g.restore();
      } else if (f.k === 'orb') {                              // 계략 — 시전자에게서 과녁으로 날아가는 빛
        const e = ease(clamp(p, 0, 1));
        const [x, y, s] = proj(f.x0 + (f.x1 - f.x0) * e, f.y0 + (f.y1 - f.y0) * e, .7 + Math.sin(e * Math.PI) * 1.6);
        const [r0, g0, b0] = f.col;
        g.save(); g.globalCompositeOperation = 'lighter';
        const gr = g.createRadialGradient(x, y, 0, x, y, s * .45);
        gr.addColorStop(0, 'rgba(255, 255, 240, .95)'); gr.addColorStop(.35, `rgba(${r0}, ${g0}, ${b0}, .75)`); gr.addColorStop(1, `rgba(${r0}, ${g0}, ${b0}, 0)`);
        g.fillStyle = gr; g.beginPath(); g.arc(x, y, s * .45, 0, 7); g.fill(); g.restore();
        if (Math.random() < .6) fx.push({ k: 'ember', t0: now, dur: 500, X: f.x0 + (f.x1 - f.x0) * e, Y: f.y0 + (f.y1 - f.y0) * e, ph: Math.random() * 6 });
      } else if (f.k === 'ring') {                             // 퍼지는 고리
        const [x, y, s] = proj(f.X, f.Y, .05), [r0, g0, b0] = f.col;
        g.save(); g.globalCompositeOperation = 'lighter';
        g.strokeStyle = `rgba(${r0}, ${g0}, ${b0}, ${(1 - p) * .85})`; g.lineWidth = 2.6 * (1 - p) + .6;
        g.beginPath(); g.ellipse(x, y, s * (.2 + p * 1.1), s * (.2 + p * 1.1) * .58, 0, 0, 7); g.stroke(); g.restore();
      } else if (f.k === 'rise') {                             // 솟는 빛 알갱이 (고무)
        const [x, y, s] = proj(f.X, f.Y, .1 + p * 1.6), [r0, g0, b0] = f.col;
        g.save(); g.globalCompositeOperation = 'lighter';
        g.fillStyle = `rgba(${r0}, ${g0}, ${b0}, ${Math.sin(p * Math.PI) * .9})`; g.beginPath(); g.arc(x, y, Math.max(1, s * .035), 0, 7); g.fill(); g.restore();
      }
    }
  }
  /* 글자 층 — 피해 숫자 · 계략 글자 · 일기토 자세. 이름패(DOM) 위에 따로 그려 패 밑에 깔리지 않게 (#warfx) */
  function drawText(ox, oy) {
    if (!fxg) return;
    const texts = fx.filter(f => f.k === 'num' && now >= f.t0);
    if (!texts.length && !fxDirty) return;
    const g = fxg;
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, fxc.width, fxc.height);
    fxDirty = texts.length > 0;
    if (!fxDirty) return;
    g.setTransform(RS, 0, 0, RS, ox * RS, oy * RS);
    /* 먼저 뜬 글자부터 놓고, 겹치면 나중 글자를 위로 올린다 — 붙어 선 두 부대의 피해 · 반격 숫자가 «−12640» 처럼 붙어 읽히지 않게 */
    const boxes = [];
    for (const f of texts.sort((a, b) => a.t0 - b.t0)) {
      const p = (now - f.t0) / f.dur;
      const [x, y0] = proj(f.X, f.Y, f.Z != null ? f.Z : 1.1);
      let y = y0 - ease(clamp(p * 1.6, 0, 1)) * 26;
      const pop = p < .08 ? .6 + p / .08 * .7 : p < .16 ? 1.3 - (p - .08) / .08 * .3 : 1;      // 툭 튀어나왔다 가라앉는다
      const fs = (f.big ? 32 : 25), hw = g.measureText ? (g.font = `800 ${fs}px "Noto Serif KR", serif`, g.measureText(f.text).width / 2 + 3) : fs, hh = fs * .62;
      for (let k = 0; k < 6 && boxes.some(b => Math.abs(b.x - x) < b.hw + hw && Math.abs(b.y - y) < b.hh + hh); k++) y -= hh * 1.15;
      boxes.push({ x, y, hw, hh });
      g.save(); g.globalAlpha = p < .75 ? 1 : (1 - p) / .25;
      g.font = `800 ${Math.round(fs * pop)}px "Noto Serif KR", serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.lineWidth = 4.5; g.strokeStyle = 'rgba(12, 8, 4, .9)'; g.lineJoin = 'round'; g.strokeText(f.text, x, y);
      g.fillStyle = f.col || '#ff7a5c'; g.fillText(f.text, x, y);
      g.restore();
    }
  }
  function drawClouds(g, dt) {
    if (!clouds.length) for (let i = 0; i < 3; i++) clouds.push({ x: Math.random() * W, y: 200 + Math.random() * 460, r: 280 + Math.random() * 180 });
    for (const c of clouds) {
      c.x += dt * .012; if (c.x - c.r > W) { c.x = -c.r; c.y = 200 + Math.random() * 460; }
      const gr = g.createRadialGradient(c.x, c.y, 0, c.x, c.y, c.r);
      gr.addColorStop(0, 'rgba(18, 20, 26, .13)'); gr.addColorStop(1, 'rgba(18, 20, 26, 0)');
      g.fillStyle = gr; g.beginPath(); g.ellipse(c.x, c.y, c.r, c.r * .5, 0, 0, 7); g.fill();
    }
  }

  /* ── 이름패 (DOM) — 초상 · 이름 · 병력 · 사기 ───────────────────── */
  function platesInit() {
    plates = document.getElementById('fieldplates');
    if (!plates) { plates = document.createElement('div'); plates.id = 'fieldplates'; cv.after(plates); }
    plates.innerHTML = '';
    B.units.forEach((u, i) => {
      const el = document.createElement('div');
      const col = u.side === 'A' ? B.atkColor : B.defColor;
      const face = !u.faceless && typeof PAINT !== 'undefined' && PAINT.portraits && PAINT.portraits[u.name];
      el.className = 'uplate ' + u.side + (face ? '' : ' noface') + (u.cmd ? ' cmd' : '');
      el.dataset.u = i;
      el.style.setProperty('--clan', col);
      el.innerHTML = `${face ? `<img src="${face}" alt="" draggable="false">` : ''}<b>${u.faceless ? (u.tag || '병사') : u.name}</b><i>${Math.max(0, Math.round(u.troops))}</i><s><u></u></s><em class="bd"></em>`;
      plates.appendChild(el);
      u._plate = { el, troops: -1, morale: -1, cls: '', ox: 0, oy: 0 };
    });
  }
  /* 이름패 자리 — 붙어 선 부대끼리 패가 겹치지 않게 한 장씩 놓는다.
   *  앞(화면 아래)의 부대 · 지금 차례 · 고른 부대부터. 제자리 → 바로 위 → 작은 패 → 옆으로 비켜 순으로 빈 곳을 찾고,
   *  비켜 선 패는 가는 선으로 제 깃발을 가리킨다. 자리는 몇 프레임에 걸쳐 미끄러져 옮겨 간다 */
  /* 놓아 볼 자리 — [큰 패 f · 작은 패 m, 가로(패 폭 단위), 세로(패 높이 단위)]. 가까운 자리부터, 위쪽을 조금 더 반기고, 작은 패는 조금 덜 반긴다 */
  const SPOTS = (() => {
    const out = [];
    for (const m of ['f', 'm']) for (let i = -3; i <= 3; i++) for (let j = -4; j <= 4; j++) {
      const kx = i * .56, ky = j * .55;
      if (Math.abs(kx) > 1.7 || (m === 'f' && Math.abs(i) > 2)) continue;
      const c = Math.hypot(kx * 1.7, ky < 0 ? -ky : ky * 2.2) + (m === 'm' ? .42 : 0);
      out.push([m, kx, ky, c]);
    }
    return out.sort((a, b) => a[3] - b[3]);
  })();
  function plateSize(p) {
    if (!p.w) {                                     // 처음 한 번 — 큰 패 · 작은 패 크기를 재 둔다
      const was = p.el.classList.contains('mini');
      p.el.classList.remove('mini'); p.w = p.el.offsetWidth; p.h = p.el.offsetHeight;
      p.el.classList.add('mini'); p.wm = p.el.offsetWidth; p.hm = p.el.offsetHeight;
      p.el.classList.toggle('mini', was);
      if (!p.w) { p.w = 0; return null; }           // 아직 화면에 없다
    }
    return p;
  }
  /* 화면 판(위 띠 · 차례 줄 · 할 일 단추 · 부대 정보)이 덮는 자리 — 이름패도 그 밑으로는 숨지 않게. 몇 프레임에 한 번만 잰다 */
  let hudRects = [], hudAt = -1e9;
  function hudObstacles() {
    if (now - hudAt < 250) return hudRects;
    hudAt = now; hudRects = [];
    const P = plates.getBoundingClientRect(), k = P.width / (plates.offsetWidth || P.width || 1);
    for (const id of ['warbar', 'warq', 'waract', 'warhud']) {
      const el = document.getElementById(id); if (!el) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 2 || r.height < 2 || getComputedStyle(el).visibility === 'hidden' || getComputedStyle(el).opacity === '0') continue;
      hudRects.push({ x0: (r.left - P.left) / k, x1: (r.right - P.left) / k, y0: (r.top - P.top) / k, y1: (r.bottom - P.top) / k });
    }
    return hudRects;
  }
  function platesLayout() {
    const sc = PS ? 1.12 : 1, pad = 2, placed = hudObstacles().slice();
    const over = r => placed.reduce((a, q) => a + Math.max(0, Math.min(r.x1, q.x1) - Math.max(r.x0, q.x0) + pad) * Math.max(0, Math.min(r.y1, q.y1) - Math.max(r.y0, q.y0) + pad), 0);
    const pri = u => (u === B.cur ? 4 : 0) + (u === B.sel ? 3 : 0) + (u === B.hover ? 2 : 0);
    const us = B.units.filter(u => u._plate && u._v && u._v.top && u._v.fade > 0 && plateSize(u._plate)).sort((a, b) => pri(b) - pri(a) || b._v.screen[1] - a._v.screen[1]);
    for (const u of us) {
      const p = u._plate, [ax, ay] = u._v.top, keep = pri(u) > 0;
      const at = (m, kx, ky) => {
        const w = (m === 'm' ? p.wm : p.w) * sc, h = (m === 'm' ? p.hm : p.h) * sc;
        const ox = kx * w, oy = ky * h * (ky < 0 ? 1.04 : 1);
        const r = { x0: ax + ox - w / 2 - (u.cmd ? 7 : 0), x1: ax + ox + w / 2 + (p.bd ? 5 : 0), y0: ay + oy - h - (u.cmd || p.bd ? 8 : 0), y1: ay + oy };   // 帥 · 상태 딱지가 삐져나온 만큼
        if (r.x0 < 0 || r.x1 > W || r.y0 < 0 || r.y1 > H) return null;
        return { m, kx, ky, ox, oy, r, o: over(r) };
      };
      /* 제자리가 비면 제자리로, 아니면 지난번 자리가 아직 비어 있는 한 그대로 (부대가 움직이는 동안 패가 자리를 맞바꾸며 춤추지 않게) */
      let best = at('f', 0, 0);
      if (!(best && best.o <= 0)) {
        const was = p.lay && p.lay.kx != null && !(keep && p.lay.m === 'm') ? at(p.lay.m, p.lay.kx, p.lay.ky) : null;
        if (was && was.o <= 0) best = was;
        else for (const [m, kx, ky] of SPOTS) {
          if (keep && m === 'm') continue;          // 지금 차례 · 고른 부대는 큰 패 그대로
          const c = at(m, kx, ky); if (!c) continue;
          if (!best || c.o < best.o) best = c;
          if (c.o <= 0) break;
        }
      }
      if (!best) { const w = p.w * sc, h = p.h * sc; best = { m: 'f', ox: 0, oy: 0, r: { x0: ax - w / 2, x1: ax + w / 2, y0: ay - h, y1: ay } }; }
      p.lay = best; placed.push(best.r);
    }
  }
  let leads = [];
  function platesUpdate() {
    platesLayout(); leads = [];
    const sc = PS ? 1.12 : 1;
    B.units.forEach(u => {
      const p = u._plate, v = u._v; if (!p || !v || !v.top) return;
      if (v.fade <= 0) { p.el.style.display = 'none'; return; }
      const [x, y] = v.top, L = p.lay || { m: 'f', ox: 0, oy: 0 };
      const mini = L.m === 'm';
      if (mini !== !!p.mini) { p.mini = mini; p.el.classList.toggle('mini', mini); }
      p.ox += (L.ox - p.ox) * .25; p.oy += (L.oy - p.oy) * .25;            // 새 자리로 미끄러진다
      if (Math.abs(L.ox - p.ox) < .3) p.ox = L.ox; if (Math.abs(L.oy - p.oy) < .3) p.oy = L.oy;
      p.el.style.transform = `translate(${(x + p.ox).toFixed(1)}px, ${(y + p.oy).toFixed(1)}px) translate(-50%, -100%)${PS}`;
      /* 비켜 선 패 — 패 밑동(깃발 아래로 내려간 패는 윗변) 가운데에서 깃발까지 선을 긋는다. 선은 전장 그림에 그려 모든 패 밑에 깔린다 */
      if (Math.hypot(p.ox, p.oy) > 6) {
        const h = (mini ? p.hm : p.h) * sc;
        leads.push({ x0: x + p.ox, y0: y + p.oy - (p.oy > 0 ? h : 0), x1: x, y1: y, a: v.fade });
      }
      p.el.style.opacity = v.fade;
      p.el.style.zIndex = Math.round(v.screen[1]);
      const tr = Math.max(0, Math.round(v.shown));
      if (p.troops !== tr) {
        p.troops = tr; p.el.querySelector('i').textContent = tr;
        if (String(tr).length !== p.digits) { p.digits = String(tr).length; p.w = 0; }      // 자릿수가 바뀌면 패 크기를 다시 잰다
      }
      if (p.morale !== u.morale) {
        p.morale = u.morale;
        const bar = p.el.querySelector('u');
        bar.style.width = clamp(u.morale, 0, 100) + '%';
        bar.style.background = u.morale > 60 ? '#7fc98a' : u.morale > 30 ? '#e0c060' : '#e0604a';
      }
      const done = u.acted && u.alive;
      const cls = (u === B.sel ? ' sel' : '') + (done ? ' acted' : '') + (u === B.hover ? ' hov' : '') + (u === B.cur ? ' cur' : '');
      if (cls !== p.cls) { p.cls = cls; p.el.classList.toggle('sel', u === B.sel); p.el.classList.toggle('acted', done); p.el.classList.toggle('hov', u === B.hover); p.el.classList.toggle('cur', u === B.cur); }
      /* 상태 한 가지 — 혼란 > 도발 > 동요 > 방어 > 불 */
      const fire = B.fire && B.fire.has(u.x + ',' + u.y);
      const bd = u.confused ? 'cnf' : u.taunt ? 'tnt' : u.morale < 30 ? 'shk' : u.defend ? 'def' : fire ? 'fire' : '';
      if (bd !== p.bd) {
        p.bd = bd; const e = p.el.querySelector('.bd');
        e.className = 'bd ' + bd; e.textContent = { cnf: '혼란', tnt: '도발', shk: '동요', def: '방어', fire: '불' }[bd] || '';
      }
    });
  }

  /* ── 매 프레임 ─────────────────────────────────────────────────── */
  function frame(t) {
    raf = 0;
    if (!B || !cv || !document.getElementById('warscreen').classList.contains('on')) return;
    now = t; const dt = last ? Math.min(60, t - last) : 16;
    glideStep(t);                                                // 다가가는 카메라 — 다 왔으면 이번 프레임부터 그 카메라로
    if (!stat) { stat = buildStatic(); buildProps(); buildWalls(); if (!atNear) statHome = stat; }
    const g = ctx;
    let ox = 0, oy = 0;
    if (t < quake.until) {                                       // 흔들림 — 빠르게 잦아든다
      const k = quake.amp * Math.pow((quake.until - t) / (quake.until - quake.t0), 1.6);
      ox = Math.sin(t / 19) * k; oy = Math.cos(t / 23) * k * .7;
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
    if (ox || oy) { g.fillStyle = '#0b0a08'; g.fillRect(0, 0, cv.width, cv.height); }
    g.drawImage(stat, ox * RS, oy * RS);
    g.setTransform(RS, 0, 0, RS, ox * RS, oy * RS);
    water(g);
    marks(g);
    if (duelMark) {                                              // 일기토 — 두 장수가 맞서는 자리에 빛 고리
      const [x, y, s] = proj(duelMark.X, duelMark.Y), a = Math.min(1, (t - duelMark.t0) / 400);
      g.save(); g.globalCompositeOperation = 'lighter';
      const gr = g.createRadialGradient(x, y, 0, x, y, s * 1.1);
      gr.addColorStop(0, `rgba(255, 214, 140, ${.22 * a})`); gr.addColorStop(1, 'rgba(255, 214, 140, 0)');
      g.fillStyle = gr; g.beginPath(); g.ellipse(x, y, s * 1.1, s * .62, 0, 0, 7); g.fill();
      g.strokeStyle = `rgba(255, 220, 150, ${.55 * a})`; g.lineWidth = 1.5;
      g.beginPath(); g.ellipse(x, y, s * .95, s * .54, 0, 0, 7); g.stroke(); g.restore();
    }
    const list = [];
    for (const u of B.units) if (u.alive || (u._v && u._v.fade > 0)) squadItems(u, list, dt);
    /* 앞의 산 · 나무가 뒤의 부대를 가리면 옅게 */
    const ub = B.units.filter(u => u._v && u._v.screen && u._v.fade > 0).map(u => u._v.screen);
    for (const p of props) {
      const [px, py, s] = proj(p.X, p.Y), sp = spr(p.k); if (!sp) continue;
      const ph = p.hh ? p.hh * s : p.ww * s / sp.ar, pw = ph * sp.ar * .5;
      let a = 1;
      for (const [ux, uy] of ub) if (uy < py - 2 && uy > py - ph * .92 && Math.abs(ux - px) < pw) { a = p.big ? .5 : .45; break; }
      if (duelMark) {                          // 일기토 — 두 장수 둘레의 나무 · 바위는 걷어 내듯 옅게 (숲속 일기토에서도 둘이 보이게)
        const d = Math.hypot(p.X - duelMark.X, (p.Y - duelMark.Y) * 1.25), k = Math.min(1, (t - duelMark.t0) / 500);
        if (d < 2.8) a = Math.min(a, 1 - k * (d < 1.5 ? .9 : .9 * (2.8 - d) / 1.3));
      }
      list.push({ y: py, draw: g2 => drawProp(g2, p, a) });
    }
    for (const w of walls) { const [, wy] = proj(w.a[0], w.Y); list.push({ y: wy, draw: g2 => drawWall(g2, w) }); }
    if (B.fire) for (const k of B.fire.keys()) {
      const [x, y] = k.split(',').map(Number), [cx, cy] = hexC(x, y);
      list.push({ y: proj(cx, cy + .45)[1], draw: g2 => flames(g2, x, y) });
      if (Math.random() < dt / 160) fx.push({ k: 'smoke', t0: t, dur: 2800 + Math.random() * 1400, X: cx + (Math.random() - .5) * 1.2, Y: cy + (Math.random() - .5) * .9, r: .25 + Math.random() * .25 });
      if (Math.random() < dt / 70) fx.push({ k: 'ember', t0: t, dur: 900 + Math.random() * 700, X: cx + (Math.random() - .5) * 1.2, Y: cy + (Math.random() - .5) * .9, ph: Math.random() * 6 });
    }
    if (img('gate') && GATE) { const [gx, gy, s] = proj(GATE[0], GATE[1]); list.push({ y: gy, draw: g2 => stand(g2, 'gate', gx, gy, 1.75 * s, { flip: true }) }); }
    if (img('tower')) for (const [X, Y] of TOWERS) { const [tx, ty, s] = proj(X, Y); list.push({ y: ty, draw: g2 => stand(g2, 'tower', tx, ty, 1.7 * s) }); }
    list.sort((a, b) => a.y - b.y);
    for (const it of list) it.draw(g);
    drawFx(g);
    drawClouds(g, dt);
    platesUpdate();
    drawText(ox, oy);
    const wsc = document.getElementById('warscreen').classList;
    if (leads.length && !wsc.contains('clash') && !wsc.contains('focus')) {
      g.setTransform(RS, 0, 0, RS, 0, 0); g.lineCap = 'round';
      for (const l of leads) {
        g.strokeStyle = `rgba(8, 5, 2, ${.7 * l.a})`; g.lineWidth = 3; g.beginPath(); g.moveTo(l.x0, l.y0); g.lineTo(l.x1, l.y1); g.stroke();
        g.strokeStyle = `rgba(245, 220, 156, ${.85 * l.a})`; g.lineWidth = 1.3; g.beginPath(); g.moveTo(l.x0, l.y0); g.lineTo(l.x1, l.y1); g.stroke();
        g.fillStyle = `rgba(245, 220, 156, ${l.a})`; g.beginPath(); g.arc(l.x1, l.y1, 2.4, 0, 7); g.fill();
      }
    }
    last = t;
    raf = requestAnimationFrame(frame);
  }
  const wind = x => -(.016 + .014 * Math.sin(now / 1400 - x * .011) + .006 * Math.sin(now / 470 + x * .07));
  const kick = () => { if (!raf) raf = requestAnimationFrame(frame); };

  /* ── 고르기: 화면 → 칸 ──────────────────────────────────────────── */
  function pick(ev) {
    if (ev.target && ev.target.closest) {
      const pl = ev.target.closest('.uplate');
      if (pl) { const u = B.units[+pl.dataset.u]; if (u && u.alive) return [u.x, u.y]; }
    }
    return tileAt(ev.x, ev.y);
  }
  function tileAt(sx, sy) {
    const [X, Y] = unproj(sx, sy);
    const ry = Math.round((Y - 1) / 1.5);
    let best = null, bd = 1e9;
    for (let y = ry - 1; y <= ry + 1; y++) for (let x = Math.floor(X / SQ) - 2; x <= Math.floor(X / SQ) + 1; x++) {
      if (!inField(x, y)) continue;
      const [cx, cy] = hexC(x, y), d = Math.hypot(X - cx, Y - cy);
      if (d < bd) { bd = d; best = [x, y]; }
    }
    return bd < 1.05 ? best : null;
  }

  /* ── 공격 — 군집이 군집으로 (battle.js 가 결과를 정한 뒤 기다린다) ──
   *  o: { aBefore, dBefore, dmg, rd, ranged, quick } — 병력 숫자는 맞붙는 동안 before → 지금 값으로 깎인다 */
  function face(u, o) { const v = squad(u), [ax] = hexC(u.x, u.y), [bx] = hexC(o.x, o.y); if (Math.abs(bx - ax) > .1) v.faceR = bx > ax; }
  function bleed(v, from, to, ms) {
    const t0 = performance.now();
    return new Promise(res => {
      const tick = () => { const p = clamp((performance.now() - t0) / ms, 0, 1); v.shown = from + (to - from) * ease(p); if (p < 1) setTimeout(tick, 30); else res(); };
      tick();
    });
  }
  async function attack(a, d, o = {}) {
    if (!B) return;
    const va = squad(a), vd = squad(d);
    /* 막 움직였으면 제자리에 닿을 때까지 */
    for (let i = 0; i < 50; i++) { const [tx, ty] = hexC(a.x, a.y); if (Math.hypot(va.x - tx, va.y - ty) < .06) break; await sleep(30); }
    if (!o.quick) await focusOn(...hexC(a.x, a.y), ...hexC(d.x, d.y), 6000);     // 폰 — 싸우는 자리로 다가간다
    face(a, d); face(d, a);
    va.lock = vd.lock = true;
    const ws = document.getElementById('warscreen'); if (ws) ws.classList.add('clash');     // 맞붙는 동안 이름표를 옅게
    va.shown = o.aBefore != null ? o.aBefore : va.shown; vd.shown = o.dBefore != null ? o.dBefore : vd.shown;
    const dur = o.slow || (o.quick ? .5 : 1), sfx = Sx();   // slow: 개발용 느린 재생
    const [ax, ay] = hexC(a.x, a.y), [dx_, dy_] = hexC(d.x, d.y);
    const heavy = clamp((o.dmg || 0) / Math.max(1, o.dBefore || d.troops || 1) * 5, .4, 1.6);   // 큰 피해일수록 세게 흔든다
    if (o.ranged) {
      /* 병사마다 화살 한 대씩 — 높은 포물선(활) · 낮고 빠르게(노) */
      const shooters = va.men.filter(m => !m.die && m.px != null), tg = vd.men.filter(m => !m.die && m.px != null);
      const xb = a.weapon === '강노', T0 = performance.now();
      shooters.forEach((m, i) => {
        const t = tg[(Math.random() * tg.length) | 0] || { px: dx_, py: dy_ };
        for (let k = 0; k < 2; k++) fx.push({ k: 'arrow', t0: T0 + (i * 24 + k * 120) * dur, dur: (xb ? 420 : 640) * dur, x0: m.px, y0: m.py, z0: .42, x1: t.px + (Math.random() - .5) * .3, y1: t.py + (Math.random() - .5) * .3, z1: .1, arc: xb ? .35 : 1.5 });
      });
      if (sfx) { sfx.whoosh(0, 1); sfx.whoosh(.08, .8); sfx.whoosh(.16, .7); if (xb) sfx.thud(0, .35); }
      await sleep((xb ? 460 : 680) * dur);
      vd.shake = performance.now() + 380; vd.flash = performance.now();
      shake(1.6 * heavy, 220);
      tg.slice(0, 8).forEach((m, i) => setTimeout(() => fx.push({ k: 'dust', t0: performance.now(), dur: 700, X: m.px + (Math.random() - .5) * .2, Y: m.py, vx: (Math.random() - .5) * .3, r: .09, up: .2 }), i * 35));
      if (sfx) { sfx.thunk(0, 6, .9); sfx.thunk(.12, 4, .7); }
      await Promise.all([bleed(vd, vd.shown, Math.max(0, d.troops), 520 * dur), o.rd ? bleed(va, va.shown, Math.max(0, a.troops), 520 * dur) : null]);
    } else {
      /* 근접 — 공격 군집이 흙먼지를 일으키며 달려들어 맞붙는다.
       *  맞닿는 순간: 쿵 · 화면 흔들림 · 맞은 쪽 번쩍. 그 뒤 칼이 빠르게 오가며 챙챙챙 — 소리마다 불똥 · 칼날 궤적 */
      const RUSH = 1500 * dur, L = Math.hypot(dx_ - ax, dy_ - ay);
      const reach = Math.max(0, L - .55) / L, cav = a.weapon === '기마';
      va.rush = { t0: performance.now(), dur: RUSH, dx: (dx_ - ax) * reach, dy: (dy_ - ay) * reach };
      vd.brace = { t0: performance.now() + RUSH * .2, dur: RUSH * .55, dx: (ax - dx_) * .1, dy: (ay - dy_) * .1 };
      dustBurst(ax - (dx_ - ax) * .15, ay - (dy_ - ay) * .15, cav ? 9 : 5, .55, cav ? 1.3 : 1);     // 박차고 나간다
      if (sfx) { if (cav) sfx.hooves(0, .55 * dur, 1.1); else sfx.march(0, .45 * dur, 1); sfx.roar(0, .9, .8); }
      const trail = setInterval(() => {                                 // 달려가는 길의 먼지
        const p = (performance.now() - va.rush.t0) / RUSH; if (p > .32) return;
        fx.push({ k: 'dust', t0: performance.now(), dur: 1000, X: ax + (dx_ - ax) * reach * ease(p / .32) + (Math.random() - .5) * .7, Y: ay + (dy_ - ay) * reach * ease(p / .32) + (Math.random() - .5) * .5, vx: (ax - dx_) * .12, r: cav ? .22 : .15, up: .3 });
      }, cav ? 30 : 55);
      await sleep(RUSH * .3);
      clearInterval(trail);
      const mx = (ax + dx_) / 2 + (dx_ - ax) * .18, my = (ay + dy_) / 2 + (dy_ - ay) * .18;
      /* 맞닿는다 */
      vd.shake = performance.now() + RUSH * .45; vd.flash = performance.now();
      shake((cav ? 5.5 : 4) * heavy, 300);
      dustBurst(mx, my, cav ? 16 : 12, .9, 1.3);
      sparkBurst(mx, my, .4, 14, true);
      fx.push({ k: 'ring', t0: performance.now(), dur: 520, X: mx, Y: my, col: [214, 190, 150] });     // 맞닿는 충격이 둥글게 퍼진다
      if (sfx) sfx.impact(0, cav ? 1.2 : 1);
      /* 챙챙챙 — 두세 번의 짧은 칼부림 (박자마다 불똥 · 궤적, 맞는 쪽이 번쩍) */
      const beats = [.1, .18, .25, .45, .53, .6, .68].map(b => b * RUSH * .9), clashT0 = performance.now(), timers = [];
      beats.forEach((b, i) => timers.push(setTimeout(() => {
        const X = mx + (Math.random() - .5) * .8, Y = my + (Math.random() - .5) * .9;
        sparkBurst(X, Y, .3 + Math.random() * .25, 6, true);
        if (sfx) { sfx.swish(-.03, .45); sfx.clang(0, i === 0 || i === 3 ? 1 : .8, i % 2 ? .84 : 1.08); }   // 챙 — 박자마다 한 번
        if (i === 3) { vd.flash = performance.now(); shake(2.2 * heavy, 160); if (sfx) sfx.impact(0, .6); }
        if (Math.random() < .5) fx.push({ k: 'dust', t0: performance.now(), dur: 900, X, Y, vx: (Math.random() - .5) * .5, r: .16, up: .3 });
      }, b)));
      await Promise.all([bleed(vd, vd.shown, Math.max(0, d.troops), RUSH * .4), bleed(va, va.shown, Math.max(0, a.troops), RUSH * .4)]);
      await sleep(Math.max(0, RUSH * .44 - (performance.now() - clashT0)));
      await sleep(RUSH * .26);
      timers.forEach(clearTimeout);
      va.rush = null; vd.brace = null;
    }
    /* 피해 숫자 */
    if (o.dmg) fx.push({ k: 'num', t0: performance.now(), dur: 1300, X: dx_, Y: dy_, text: '−' + o.dmg, big: o.dmg >= 400 });
    if (o.rd) fx.push({ k: 'num', t0: performance.now() + 120, dur: 1300, X: ax, Y: ay, text: '−' + o.rd, big: o.rd >= 400, col: '#f0b060' });
    va.lock = vd.lock = false;
    if (ws) ws.classList.remove('clash');
    release(650);                                               // 숫자를 읽을 틈을 두고 제자리로
    await sleep(160 * dur);
  }
  /* 떠오르는 글자 — 부대 위 · 칸 위 */
  function float(u, text, col, big) {
    if (!B) return;
    const [X, Y] = u._v ? [u._v.x, u._v.y] : hexC(u.x, u.y);
    fx.push({ k: 'num', t0: performance.now(), dur: 1500, X, Y, text, col, big }); kick();
  }
  function floatAt(x, y, text, col, big) {
    if (!B) return;
    const [X, Y] = hexC(x, y);
    fx.push({ k: 'num', t0: performance.now(), dur: 1500, X, Y, text, col, big }); kick();
  }
  /* 계략 — 빛이 날아가 과녁에서 고리로 퍼진다 (고무는 빛 알갱이가 솟는다) */
  function cast(u, kind, x, y, ok, from) {
    if (!B) return;
    const [ax, ay] = u._v ? [u._v.x, u._v.y] : hexC(u.x, u.y), [bx, by] = hexC(x, y), t0 = performance.now();
    { const [fx0, fy0] = from && kind === 'rock' ? hexC(from[0], from[1]) : [ax, ay]; focusOn(fx0, fy0, bx, by, 2300); }
    const col = kind === 'fire' ? [255, 150, 50] : kind === 'confuse' ? [196, 160, 255] : kind === 'taunt' ? [255, 110, 80] : kind === 'rock' ? [200, 160, 110] : [250, 214, 120];
    if (kind === 'rock') {                    // 바위는 빛이 아니라 산비탈 높은 곳에서 튀며 굴러 내려온다
      const [mx, my] = from ? hexC(from[0], from[1]) : [ax, ay];
      const L = Math.hypot(bx - mx, by - my) || 1, ux = (bx - mx) / L, uy = (by - my) / L;
      dustBurst(mx, my, 6, .5, .9);
      for (let i = 0; i < 9; i++) {
        const j = (Math.random() - .5) * 1.1, k = (Math.random() - .5) * .7, short = ok ? 0 : .8 + Math.random() * .6;
        fx.push({ k: 'rock', t0: t0 + i * 60, dur: 640 + Math.random() * 200, x0: mx + j * .4, y0: my + k * .4, x1: bx + j * .8 - ux * short, y1: by + k * .8 - uy * short,
          z0: 2.4 + Math.random() * 1.2, r: .22 + Math.random() * .16, hops: 2 + (Math.random() * 2 | 0), a: Math.random() * 6 });
      }
      setTimeout(() => {
        if (!B) return;
        if (ok) { dustBurst(bx, by, 18, 1, 1.5); shake(7, 420); fx.push({ k: 'ring', t0: performance.now(), dur: 700, X: bx, Y: by, col: [220, 190, 140] }); }
        else dustBurst(bx - ux * 1.1, by - uy * 1.1, 8, .6);
      }, 640);
      kick(); return;
    }
    fx.push({ k: 'orb', t0, dur: 520, x0: ax, y0: ay, x1: bx, y1: by, col });
    if (kind === 'taunt') fx.push({ k: 'num', t0, dur: 1400, X: ax, Y: ay, Z: 3.9, text: '나와라!', col: '#ffb09a', big: true });
    if (ok) {
      for (let i = 0; i < 3; i++) fx.push({ k: 'ring', t0: t0 + 480 + i * 150, dur: 900, X: bx, Y: by, col });
      if (kind === 'rally') for (let i = 0; i < 18; i++) fx.push({ k: 'rise', t0: t0 + 480 + i * 45, dur: 1200, X: bx + (Math.random() - .5) * 1, Y: by + (Math.random() - .5) * .8, col });
      if (kind === 'fire') for (let i = 0; i < 14; i++) fx.push({ k: 'ember', t0: t0 + 480 + i * 20, dur: 900, X: bx + (Math.random() - .5) * .8, Y: by + (Math.random() - .5) * .6, ph: Math.random() * 6 });
    } else fx.push({ k: 'ring', t0: t0 + 480, dur: 600, X: bx, Y: by, col: [190, 186, 176] });
    kick();
  }
  /* 날 바뀜 — 캔버스에 그리면 위쪽 띠 · 차례 줄 · 이름패 밑에 깔렸다. 판(DOM)으로 차례 줄 바로 아래에 띄운다 */
  function dawn(n) {
    if (!B) return;
    const ws = document.getElementById('warscreen'); if (!ws) return;
    ws.querySelectorAll('.dayban').forEach(e => e.remove());
    const q = document.getElementById('warq'), bar = document.getElementById('warbar');
    const under = el => el && el.offsetHeight && getComputedStyle(el).display !== 'none' ? el.offsetTop + el.offsetHeight : 0;
    const el = document.createElement('div');
    el.className = 'dayban'; el.textContent = `${n}일째`;
    el.style.top = Math.max(H * .2 - 34, under(q) + 26, under(bar) + 14) + 'px';
    ws.appendChild(el);
    setTimeout(() => el.remove(), 1600);
  }
  /* 다른 곳(일기토 등)에서 병력이 깎일 때의 숫자 */
  function hit(u, n, opts = {}) {
    if (!B || !u._v) return;
    fx.push({ k: 'num', t0: performance.now(), dur: 1200, X: u._v.x, Y: u._v.y, text: '−' + n, big: n >= 400, col: opts.col });
  }

  /* ── 일기토 — 두 부대에서 장수가 대열 앞으로 나와 맞선다 (규칙 · 판은 js/duel.js) ─────
   *  duelOpen: 나서기 · duelTag: 자세 글자 · duelClash: 한 합(달려들어 챙챙챙, 진 쪽이 밀린다) · duelClose: 쓰러지거나 돌아간다 */
  function duelOpen(a, d) {
    if (!B) return Promise.resolve();
    homeNow();
    const va = squad(a), vd = squad(d);
    face(a, d); face(d, a);
    const [ax, ay] = hexC(a.x, a.y), [dx, dy] = hexC(d.x, d.y);
    const mx = (ax + dx) / 2, my = (ay + dy) / 2, L = Math.hypot(dx - ax, dy - ay) || 1, ux = (dx - ax) / L, uy = (dy - ay) / L;
    const front = v => v.men.filter(m => !m.die && m.px != null).sort((p, q) => Math.hypot(p.px - mx, p.py - my) - Math.hypot(q.px - mx, q.py - my))[0];
    va.champ = { m: front(va), X: mx - ux * .34, Y: my - uy * .34, ux, uy };
    vd.champ = { m: front(vd), X: mx + ux * .34, Y: my + uy * .34, ux: -ux, uy: -uy };
    duelMark = { X: mx, Y: my, t0: performance.now() };
    return (async () => {
      await cut(() => camera(UI.view && UI.view.phone ? 2.3 : 2.6, mx, my));     // 두 장수 쪽으로 다가간다
      dustBurst(mx, my, 6, .7);
      await sleep(600);
    })();
  }
  function duelTag(u, text, col) {
    const v = u && u._v; if (!v || !v.champ) return;
    fx.push({ k: 'num', t0: performance.now(), dur: 1900, X: v.champ.X - v.champ.ux * .45, Y: v.champ.Y - v.champ.uy * .3, Z: 1.55, text, col, big: true }); kick();
  }
  /* o: { win: 'a' | 'd' | null, crit, dA, dD } — dA · dD: 이 합에 각자 잃은 기력 */
  async function duelClash(a, d, o = {}) {
    const va = a && a._v, vd = d && d._v; if (!B || !va || !vd || !va.champ || !vd.champ) return;
    const ca = va.champ, cd = vd.champ, t0 = performance.now(), sfx = Sx();
    const lw = o.win === 'a', rw = o.win === 'd';
    ca.lunge = { t0, dur: 900, dx: ca.ux * (rw ? .16 : .3), dy: ca.uy * (rw ? .16 : .3) };
    cd.lunge = { t0, dur: 900, dx: cd.ux * (lw ? .16 : .3), dy: cd.uy * (lw ? .16 : .3) };
    if (sfx) { sfx.hooves(0, .3, .6); sfx.swish(.18, .8); }
    await sleep(270);
    const mx = (ca.X + cd.X) / 2, my = (ca.Y + cd.Y) / 2, n = o.win ? 4 : 3;
    for (let i = 0; i < n; i++) setTimeout(() => {
      sparkBurst(mx + (Math.random() - .5) * .25, my + (Math.random() - .5) * .2, .55 + Math.random() * .3, 8, true);
      if (sfx) { sfx.swish(-.03, .5); sfx.clang(0, 1, i % 2 ? .84 : 1.1); }
    }, i * 100);
    shake(2, 160);
    await sleep(n * 100);
    if (o.win) {
      const lv = lw ? vd : va, lc = lv.champ;
      lc.flash = performance.now();
      lc.knock = { t0: performance.now(), dur: 520, dx: -lc.ux * (o.crit ? .45 : .26), dy: -lc.uy * (o.crit ? .45 : .26) };
      shake(o.crit ? 7 : 3.5, o.crit ? 420 : 240);
      sparkBurst(lc.X, lc.Y, .7, o.crit ? 16 : 8, true);
      dustBurst(lc.X, lc.Y, o.crit ? 8 : 4, .4);
      if (sfx) sfx.impact(0, o.crit ? 1.3 : .8);
    }
    if (o.dD) fx.push({ k: 'num', t0: performance.now(), dur: 1200, X: cd.X - cd.ux * .35, Y: cd.Y, Z: 1.15, text: '−' + o.dD, big: o.dD >= 20, col: lw ? '#ff6a4a' : '#f0b070' });
    if (o.dA) fx.push({ k: 'num', t0: performance.now() + 80, dur: 1200, X: ca.X - ca.ux * .35, Y: ca.Y, Z: 1.15, text: '−' + o.dA, big: o.dA >= 20, col: rw ? '#ff6a4a' : '#f0b070' });
    await sleep(520);
    ca.lunge = cd.lunge = ca.knock = cd.knock = null;
  }
  async function duelClose(a, d, loser, ko, fled) {
    const va = a && a._v, vd = d && d._v; if (!B || !va || !vd) return;
    const lv = loser && loser._v;
    if (lv && lv.champ && ko) {                                      // 쓰러진다
      const m = lv.champ.m; m.die = performance.now(); m.kx = (lv.faceR ? -1 : 1) * .35;
      shake(5, 320); dustBurst(lv.champ.X, lv.champ.Y, 6, .3);
      const sfx = Sx(); if (sfx) { sfx.thud(.15, 1.2); sfx.roar(.2, 1.2, .9); }
      await sleep(1000);
    } else if (lv && lv.champ && fled) {                              // 말머리를 돌린다
      lv.champ.knock = { t0: performance.now(), dur: 900, dx: -lv.champ.ux * .6, dy: -lv.champ.uy * .6 };
      const sfx = Sx(); if (sfx) sfx.hooves(0, .6, .8);
      await sleep(700);
    } else await sleep(250);
    await cut(() => { va.champ = vd.champ = null; duelMark = null; camera(1); });
  }

  /* ── 켜고 끄기 ─────────────────────────────────────────────────── */
  let hoverBound = false;
  function start(b, hooks) {
    B = b; api = hooks || {}; hudAt = -1e9;
    B.hasWater = B.grid.some(r => r.includes(3));
    const r0 = B.grid[0].indexOf(3), r1 = B.grid[ROWS - 1].indexOf(3);
    B.river = B.hasWater && (r0 >= 0 || r1 >= 0) ? [r0 >= 0 ? r0 : r1, r1 >= 0 ? r1 : r0] : null;
    seed = (Math.random() * 1000) | 0;
    viewport();
    cv = document.getElementById('warmap'); ctx = cv.getContext('2d');
    cv.width = W * RS; cv.height = H * RS;
    document.getElementById('warscreen').classList.add('field');
    homeNow();
    if (camBase) { F = camBase.F; CX = camBase.CX; CY = camBase.CY; }
    stat = null; gcache = null; camBase = null; fx = []; clouds = []; last = 0; duelMark = null; quake = { t0: 0, until: 0, amp: 0 };
    B.units.forEach(u => { u._v = null; });
    onArt = () => { stat = null; gcache = null; statHome = null; };
    platesInit();
    /* 글자 층 — 이름패 바로 위 (화면 판들 아래) */
    fxc = document.getElementById('warfx');
    if (!fxc) { fxc = document.createElement('canvas'); fxc.id = 'warfx'; }
    plates.after(fxc);
    fxc.width = W * RS; fxc.height = H * RS; fxg = fxc.getContext('2d'); fxDirty = true;
    if (!hoverBound) {
      hoverBound = true;
      document.getElementById('warscreen').addEventListener('mousemove', e => {
        if (!B || !UI.toStage) return;
        const p = UI.toStage(e.clientX, e.clientY), t = tileAt(p.x, p.y);
        const pl = e.target.closest && e.target.closest('.uplate');
        const u = pl ? B.units[+pl.dataset.u] : t ? B.units.find(o => o.alive && o.x === t[0] && o.y === t[1]) : null;
        const key = t ? t.join(',') : '';
        if (key !== (B.hoverTile ? B.hoverTile.join(',') : '') || u !== B.hover) {
          B.hoverTile = t; B.hover = u || null;
          if (api.onHover) api.onHover();
        }
      });
      document.getElementById('warscreen').addEventListener('mouseleave', () => { if (B) { B.hoverTile = null; B.hover = null; } });
    }
    kick();
  }
  function stop() {
    if (raf) cancelAnimationFrame(raf); raf = 0;
    homeNow();
    if (fxg) { fxg.setTransform(1, 0, 0, 1, 0, 0); fxg.clearRect(0, 0, fxc.width, fxc.height); }
    const ws = document.getElementById('warscreen'); if (ws) ws.classList.remove('field');
    if (plates) plates.innerHTML = '';
    if (cv) { cv.width = 1280; cv.height = 648; }
    B = null; stat = null;
  }
  function load(ms = 2500) {
    if (typeof PAINT === 'undefined' || !PAINT.iso || !PAINT.field) return Promise.resolve(false);
    if (ready()) return Promise.resolve(true);
    return new Promise(res => {
      const t0 = Date.now(), tick = () => ready() ? res(true) : Date.now() - t0 > ms ? res(false) : setTimeout(tick, 60);
      tick();
    });
  }
  /* 싸우는 중에 화면 크기가 바뀌면(폰을 돌리거나 창을 바꿈) 캔버스와 땅을 다시 잡는다 */
  window.addEventListener('stagesize', () => {
    if (!B || !cv) return;
    viewport(); cv.width = W * RS; cv.height = H * RS; stat = null; statHome = null;
    if (fxc) { fxc.width = W * RS; fxc.height = H * RS; fxDirty = true; }
    kick();
  });
  setTimeout(() => { try { ready(); ['m_snow_1', 'm_snow_2', 'm_red_1', 'm_red_2', 'm_karst_1', 'm_ridge_2', 'm_hillg_2', 'm_hillo_1', 'm_hillo_2', 'gate', 'tower', 'camp', ...HOUSES.map(h => h[0])].forEach(img); } catch (e) { /* 그림 없음 */ } }, 1200);

  return { ready, load, start, stop, pick, attack, hit, float, floatAt, cast, dawn, kick, shake, duelOpen, duelTag, duelClash, duelClose, peek: () => B, spot: (x, y) => proj(...hexC(x, y)).map(Math.round) };   // peek · spot: 개발용
})();
