/* =========================================================================
 *  지도 — 절차적 도트 지형(계절별 4종 캐시) + 도시 마커
 *  내부 해상도 640x378, CSS 로 2배 확대(픽셀 유지)
 * ========================================================================= */
const GameMap = (() => {

  const W = 640, H = 378;

  /* 대륙 외곽선(정규화) */
  const MAINLAND = [
    [0.00, 0.00], [0.76, 0.00], [0.800, 0.060], [0.815, 0.115], [0.790, 0.160],
    [0.755, 0.200], [0.775, 0.235], [0.815, 0.260], [0.858, 0.290], [0.872, 0.335],
    [0.828, 0.365], [0.790, 0.378], [0.795, 0.420], [0.830, 0.460], [0.860, 0.500],
    [0.845, 0.545], [0.875, 0.575], [0.860, 0.620], [0.830, 0.660], [0.790, 0.700],
    [0.760, 0.750], [0.720, 0.800], [0.680, 0.860], [0.630, 0.900], [0.570, 0.930],
    [0.500, 0.955], [0.420, 0.965], [0.300, 0.975], [0.150, 0.990], [0.00, 1.00],
  ];
  const LIAODONG = [
    [0.790, 0.000], [1.000, 0.000], [1.000, 0.320], [0.968, 0.325], [0.952, 0.220],
    [0.928, 0.165], [0.888, 0.135], [0.845, 0.075], [0.815, 0.020],
  ];
  const ISLES = [[0.912, 0.700, 0.018, 0.048], [0.652, 0.928, 0.030, 0.022]];   // 대만 · 해남

  const RIVERS = [
    [[0.14, 0.31], [0.20, 0.28], [0.26, 0.255], [0.33, 0.245], [0.395, 0.275],
     [0.455, 0.315], [0.515, 0.305], [0.565, 0.278], [0.625, 0.252], [0.685, 0.243],
     [0.740, 0.252], [0.790, 0.268]],
    [[0.22, 0.455], [0.28, 0.475], [0.34, 0.470], [0.40, 0.490], [0.455, 0.515],
     [0.505, 0.535], [0.555, 0.560], [0.600, 0.575], [0.650, 0.585], [0.700, 0.572],
     [0.755, 0.545], [0.805, 0.522], [0.858, 0.512]],
    [[0.430, 0.400], [0.470, 0.445], [0.515, 0.490], [0.548, 0.528], [0.560, 0.560]],
    [[0.600, 0.700], [0.620, 0.660], [0.630, 0.620], [0.640, 0.588]],
  ];
  const LAKES = [[0.612, 0.640, 0.028, 0.020], [0.700, 0.628, 0.022, 0.016]];

  const MOUNTAINS = [
    [.30,.30],[.26,.35],[.34,.36],[.22,.31],[.18,.36],[.30,.43],[.25,.47],[.33,.50],
    [.27,.55],[.21,.58],[.35,.58],[.30,.64],[.24,.68],[.36,.68],[.20,.74],[.28,.78],
    [.16,.66],[.12,.55],[.42,.42],[.46,.40],[.50,.44],[.54,.48],[.44,.52],[.40,.50],
    [.60,.20],[.58,.26],[.56,.32],[.62,.63],[.66,.69],[.70,.73],[.58,.71],[.54,.77],
    [.62,.81],[.48,.63],[.52,.67],[.44,.73],[.38,.83],[.32,.87],[.72,.61],[.78,.69],
    [.68,.81],[.50,.85],[.14,.42],[.10,.30],[.24,.24],[.36,.24],[.42,.30],[.66,.55],
  ];

  const PAL = {
    0: { land: ['#2c6a24', '#3a8a2c', '#54a83c', '#78c05c'], hi: ['#6a6a3a', '#8a8452', '#a89c6a', '#c4b88a'] },
    1: { land: ['#1e5a1c', '#2c7824', '#409434', '#5cb048'], hi: ['#5c6634', '#7c804c', '#9c9862', '#b8b482'] },
    2: { land: ['#8a6a2a', '#a8843c', '#c29c50', '#d8bc78'], hi: ['#9c7c44', '#b8945c', '#d0b078', '#e4cc98'] },
    3: { land: ['#8c8c94', '#a8a8b0', '#c8c8d0', '#e8e8f0'], hi: ['#88909c', '#a4acb8', '#c4ccd8', '#e8f0f8'] },
  };
  const SEA = { 0: ['#0818a0', '#2040c4', '#4c6ce0'], 1: ['#0818a0', '#2040c4', '#4c6ce0'],
                2: ['#0a1490', '#1c38b4', '#4462d4'], 3: ['#080c68', '#141c8c', '#3448b0'] };

  const BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];

  let land = null, elev = null, dist = null, cache = {}, mtnSprites = null;

  /* ── 노이즈 ─────────────────────────────────────────────────────── */
  function h2(x, y) {
    let n = x * 374761393 + y * 668265263;
    n = (n ^ (n >> 13)) * 1274126177;
    return ((n ^ (n >> 16)) >>> 0) / 4294967296;
  }
  function vnoise(x, y) {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const a = h2(xi, yi), b = h2(xi + 1, yi), c = h2(xi, yi + 1), d = h2(xi + 1, yi + 1);
    return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
  }

  /* ── 마스크 · 고도 · 거리장 ─────────────────────────────────────── */
  function buildMasks() {
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d');
    g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#fff';
    [MAINLAND, LIAODONG].forEach(poly => {
      g.beginPath();
      poly.forEach(([x, y], i) => i ? g.lineTo(x * W, y * H) : g.moveTo(x * W, y * H));
      g.closePath(); g.fill();
    });
    ISLES.forEach(([x, y, rx, ry]) => {
      g.beginPath(); g.ellipse(x * W, y * H, rx * W, ry * H, 0, 0, 7); g.fill();
    });
    const d = g.getImageData(0, 0, W, H).data;
    land = new Uint8Array(W * H);
    for (let i = 0; i < W * H; i++) land[i] = d[i * 4] > 128 ? 1 : 0;

    // 고도 (서고동저 + 산맥 클러스터)
    elev = new Float32Array(W * H);
    const mtn = new Float32Array(W * H);
    MOUNTAINS.forEach(([mx, my]) => {
      const px = mx * W, py = my * H, r = 26;
      for (let y = Math.max(0, py - r) | 0; y < Math.min(H, py + r); y++)
        for (let x = Math.max(0, px - r) | 0; x < Math.min(W, px + r); x++) {
          const t = 1 - Math.hypot(x - px, (y - py) * 1.3) / r;
          if (t > 0) { const i = y * W + x; mtn[i] = Math.max(mtn[i], t * t); }
        }
    });
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x, nx = x / W;
      const n = vnoise(nx * 9, y / H * 6) * 0.5 + vnoise(nx * 20, y / H * 13) * 0.3 + vnoise(nx * 42, y / H * 27) * 0.2;
      const west = Math.max(0, (0.44 - nx)) * 0.9;
      elev[i] = Math.min(1, n * 0.62 + west + mtn[i] * 0.55);
    }

    // 육/해 거리장 (체임퍼 2패스)
    dist = new Int16Array(W * H).fill(9999);
    for (let i = 0; i < W * H; i++) {
      const x = i % W, y = (i / W) | 0;
      let edge = false;
      for (let dy = -1; dy <= 1 && !edge; dy++) for (let dx = -1; dx <= 1; dx++) {
        const xx = x + dx, yy = y + dy;
        const o = (xx < 0 || yy < 0 || xx >= W || yy >= H) ? land[i] : land[yy * W + xx];
        if (o !== land[i]) { edge = true; break; }
      }
      if (edge) dist[i] = 0;
    }
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x; let v = dist[i];
      if (x > 0) v = Math.min(v, dist[i - 1] + 1);
      if (y > 0) v = Math.min(v, dist[i - W] + 1);
      if (x > 0 && y > 0) v = Math.min(v, dist[i - W - 1] + 1);
      dist[i] = v;
    }
    for (let y = H - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--) {
      const i = y * W + x; let v = dist[i];
      if (x < W - 1) v = Math.min(v, dist[i + 1] + 1);
      if (y < H - 1) v = Math.min(v, dist[i + W] + 1);
      if (x < W - 1 && y < H - 1) v = Math.min(v, dist[i + W + 1] + 1);
      dist[i] = v;
    }
  }

  function hex(c) { const n = parseInt(c.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; }

  /* ── 계절 지형 렌더(캐시) ───────────────────────────────────────── */
  function terrain(season) {
    if (cache[season]) return cache[season];
    if (!land) buildMasks();
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d');
    const img = g.createImageData(W, H), o = img.data;
    const pal = PAL[season], sea = SEA[season].map(hex);
    const lp = pal.land.map(hex), hp = pal.hi.map(hex);

    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x, p = i * 4, thr = BAYER[y & 3][x & 3] / 16;
      let col;
      if (land[i]) {
        const e = elev[i];
        const ramp = e > 0.66 ? hp : lp;
        let lv = (e > 0.66 ? (e - 0.66) / 0.34 : e / 0.66) * 3;
        lv = Math.max(0, Math.min(2.999, lv));
        let idx = Math.floor(lv);
        if (lv - idx > thr) idx++;
        col = ramp[Math.min(3, idx)];
        if (dist[i] <= 1) col = ramp[3];
      } else {
        const d = dist[i];
        const n = vnoise(x / 18, y / 14);
        col = d <= 1 ? sea[2] : d < 7 ? (n > 0.5 - thr * 0.4 ? sea[1] : sea[2])
          : (n > 0.62 + thr * 0.2 ? sea[1] : sea[0]);
      }
      o[p] = col[0]; o[p + 1] = col[1]; o[p + 2] = col[2]; o[p + 3] = 255;
    }
    g.putImageData(img, 0, 0);

    /* 강 · 호수 */
    const rc = season === 3 ? '#b8c8e8' : '#4c8ce0';
    const rc2 = season === 3 ? '#8ca0c8' : '#2c5cc0';
    g.lineCap = 'round';
    RIVERS.forEach(r => {
      for (const [w, col] of [[3, rc2], [1.6, rc]]) {
        g.strokeStyle = col; g.lineWidth = w;
        g.beginPath();
        r.forEach(([x, y], i) => i ? g.lineTo(x * W, y * H) : g.moveTo(x * W, y * H));
        g.stroke();
      }
    });
    LAKES.forEach(([x, y, rx, ry]) => {
      g.fillStyle = rc2; g.beginPath(); g.ellipse(x * W, y * H, rx * W, ry * H, 0, 0, 7); g.fill();
      g.fillStyle = rc; g.beginPath(); g.ellipse(x * W, y * H, rx * W - 1.5, ry * H - 1.5, 0, 0, 7); g.fill();
    });

    /* 산 스프라이트 — 봉우리를 4~5개씩 묶어 산맥처럼 */
    MOUNTAINS.forEach(([mx, my], k) => {
      const px = Math.round(mx * W), py = Math.round(my * H);
      const n = 3 + (k % 2);
      for (let i = 0; i < n; i++) {
        const ox = px - 8 + i * 7 + ((k + i) % 3), oy = py + ((k * 3 + i * 5) % 6) - 2;
        peak(g, ox, oy, 6 + ((k + i) % 3), season);
      }
    });
    cache[season] = c;
    return c;
  }

  /* (x,y) = 봉우리 밑변 중앙 */
  function peak(g, x, y, h, season) {
    const P = {
      0: ['#123c10', '#2c6420', '#7cb058'], 1: ['#0c300e', '#20501c', '#68a048'],
      2: ['#4c3410', '#7c5c28', '#c8a058'], 3: ['#4c5468', '#98a4bc', '#ffffff'],
    }[season];
    for (let j = 0; j < h; j++) {
      const w = 1 + 2 * j, yy = y - j;
      g.fillStyle = P[0]; g.fillRect(x - j, yy, w, 1);              // 오른쪽 그늘
      g.fillStyle = P[1]; g.fillRect(x - j, yy, Math.max(1, j), 1); // 왼쪽 사면
    }
    g.fillStyle = P[2];                                             // 능선 · 정상
    for (let j = 0; j < Math.min(4, h); j++) g.fillRect(x - j, y - h + 1 + j, 1, 1);
    g.fillStyle = P[0]; g.fillRect(x - h, y + 1, 2 * h + 1, 1);     // 산자락
  }

  /* ── 도시 스프라이트 ────────────────────────────────────────────── */
  function castle(g, x, y) {
    g.fillStyle = '#301000'; g.fillRect(x - 1, y + 6, 13, 2);
    g.fillStyle = '#f8d040'; g.fillRect(x, y + 2, 11, 5);
    g.fillStyle = '#a86800'; g.fillRect(x, y + 6, 11, 1);
    g.fillStyle = '#e04010'; g.fillRect(x - 1, y + 1, 13, 2);
    g.fillStyle = '#f8f0a0'; g.fillRect(x + 1, y + 3, 2, 2); g.fillRect(x + 8, y + 3, 2, 2);
    g.fillStyle = '#602000'; g.fillRect(x + 4, y + 3, 3, 4);
  }

  function label(g, txt, x, y, col) {
    g.font = '11px Galmuri11, Galmuri14, monospace';
    g.textBaseline = 'top';
    g.fillStyle = '#000';
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) g.fillText(txt, x + dx, y + dy);
    g.fillStyle = col; g.fillText(txt, x, y);
  }

  /* ── 회화 지도 (art/BIBLE.md §3-2) ──────────────────────────────────
   *  같은 폴리곤으로 그린 밑그림에 붓질만 입힌 그림이라 nx·ny 가 그대로 맞는다.
   *  그림이 아직 안 읽혔으면 어둡게 비워 두고(읽히는 대로 다음 장에 그린다), 그림이 아예 없을 때만 도트 지형으로 그린다 —
   *  읽히는 동안 옛 도트 지도(번호 붙은 네모 성)가 타이틀 · 시나리오 화면 뒤로 스쳐 가던 것 */
  const painted = {};
  function paintedMap(season) {
    const A = typeof PAINT !== 'undefined' && PAINT.map;
    if (!A) return null;
    const R = A.relief;
    const src = R ? ((R.seasons && R.seasons[season]) || R.base) : ((A.seasons && A.seasons[season]) || A.base);
    if (!src) return null;
    let im = painted[src];
    if (!im) {
      im = painted[src] = new Image();
      im.src = src;
    }
    return im.complete && im.naturalWidth ? im : null;
  }

  /* 그린 성 조각 (PAINT.sprites.city_s/m/l) — 없으면 아래 fort() 의 실루엣 */
  const SPR = {};
  function citySprite(size) {
    const S = typeof PAINT !== 'undefined' && PAINT.sprites;
    const key = ['city_s', 'city_s', 'city_m', 'city_l'][Math.max(0, Math.min(3, size))];
    if (!S || !S[key]) return null;
    let im = SPR[key];
    if (!im) { im = SPR[key] = new Image(); im.src = S[key]; }
    return im.complete && im.naturalWidth ? im : null;
  }
  /* 이민족 부락 조각 (PAINT.sprites.tribe_<KEY>) — 없으면 아래 camp() 의 천막 */
  function tribeSprite(key) {
    const S = typeof PAINT !== 'undefined' && PAINT.sprites, k = 'tribe_' + key;
    if (!S || !S[k]) return null;
    let im = SPR[k];
    if (!im) { im = SPR[k] = new Image(); im.src = S[k]; }
    return im.complete && im.naturalWidth ? im : null;
  }
  function camp(g, x, y) {                       /* 그림이 없을 때 — 천막 셋 */
    [[-6, 0, 5], [4, -1, 4.4], [-1, -4, 4]].forEach(([dx, dy, r]) => {
      g.fillStyle = 'rgba(20,14,8,.35)'; g.beginPath(); g.ellipse(x + dx + 1, y + dy + 1, r, r * .35, 0, 0, 7); g.fill();
      g.fillStyle = '#b9a98a'; g.strokeStyle = '#3a2c1c'; g.lineWidth = .6;
      g.beginPath(); g.moveTo(x + dx - r, y + dy); g.quadraticCurveTo(x + dx - r * .8, y + dy - r * 1.2, x + dx, y + dy - r * 1.3);
      g.quadraticCurveTo(x + dx + r * .8, y + dy - r * 1.2, x + dx + r, y + dy); g.closePath(); g.fill(); g.stroke();
    });
  }
  /* 부락 깃발 — 성의 네모 깃발과 다르게 끝이 갈라진 세로 깃. 홀로 서면 부락 빛, 복속하면 주인 세력의 빛.
   *  글자는 깃 빛과 상관없이 늘 밝은 둥근 바탕에 먹 글씨 — 어두운 부락 빛 위에서도 성 깃발만큼 읽힌다 */
  function pennant(g, x, y, col, glyph, mine, t) {
    const fx = x + 1.4, fy = y - 18, fw = 9.5, fh = 13.6, cut = 3.4;
    const sway = t != null ? Math.sin(t / 420 + x) * .7 : 0;
    g.strokeStyle = '#2a1e12'; g.lineWidth = 0.9;
    g.beginPath(); g.moveTo(fx, y - 4); g.lineTo(fx, fy - 1.5); g.stroke();
    const path = (ox, oy) => {
      g.beginPath(); g.moveTo(fx + ox, fy + oy); g.lineTo(fx + fw + ox + sway * .4, fy + oy);
      g.lineTo(fx + fw + ox + sway, fy + fh + oy); g.lineTo(fx + fw / 2 + ox + sway * .8, fy + fh - cut + oy);
      g.lineTo(fx + ox + sway * .5, fy + fh + oy); g.closePath();
    };
    g.fillStyle = 'rgba(0,0,0,.32)'; path(.6, .6); g.fill();
    g.fillStyle = col; path(0, 0); g.fill();
    g.strokeStyle = mine ? '#f4d27a' : 'rgba(25,18,10,.85)'; g.lineWidth = mine ? 1.1 : 0.6; g.stroke();
    if (glyph) {
      const cx = fx + fw / 2 + sway * .3, cy = fy + 5.1, r = 4.4;
      g.fillStyle = '#f1e6c9'; g.beginPath(); g.arc(cx, cy, r, 0, 7); g.fill();
      g.strokeStyle = 'rgba(25,18,10,.6)'; g.lineWidth = .45; g.stroke();
      g.fillStyle = '#1b130b';
      g.font = `700 6.9px "Noto Serif KR", serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(glyph, cx, cy + .25);
    }
  }
  function paintedFort(g, x, y, size, im, owned) {
    const w = 17 + size * 5.2, h = w * im.naturalHeight / im.naturalWidth;
    const sh = g.createRadialGradient(x + 1, y + 0.6, 0, x + 1, y + 0.6, w * 0.5);
    sh.addColorStop(0, 'rgba(20,14,8,.30)'); sh.addColorStop(1, 'rgba(20,14,8,0)');
    g.save(); g.translate(x + 1, y + 0.6); g.scale(1, 0.22); g.translate(-x - 1, -y - 0.6);
    g.fillStyle = sh; g.beginPath(); g.arc(x + 1, y + 0.6, w * 0.5, 0, 7); g.fill();
    g.restore();
    if (!owned) g.filter = 'saturate(.55) brightness(.9)';
    g.drawImage(im, x - w / 2, y + 1.6 - h, w, h);
    g.filter = 'none';
  }

  /* 도시 표식 — 성채 실루엣 + 세력 깃발(성씨 한 글자). 논리 좌표(640×378) 단위 */
  function fort(g, x, y, size, ink) {
    const w = 6 + size * 2, h = 3.4 + size * 0.7;
    g.fillStyle = 'rgba(20,14,8,.45)';
    g.beginPath(); g.ellipse(x, y + h * 0.55, w * 0.62, 1.6, 0, 0, 7); g.fill();
    g.fillStyle = ink;
    g.fillRect(x - w / 2, y - h, w, h);                                    // 성벽
    for (let i = 0; i <= size + 1; i++) {                                   // 성가퀴
      const cx = x - w / 2 + (w / (size + 1)) * i;
      g.fillRect(cx - 0.7, y - h - 1.2, 1.4, 1.2);
    }
    g.fillStyle = '#c9b48a';                                                // 성문
    g.fillRect(x - 0.9, y - h * 0.62, 1.8, h * 0.62);
    if (size >= 2) {                                                        // 문루
      g.fillStyle = ink;
      g.beginPath(); g.moveTo(x - 3.2, y - h - 1.2); g.lineTo(x, y - h - 3.6); g.lineTo(x + 3.2, y - h - 1.2); g.fill();
    }
  }
  function flag(g, x, y, col, glyph, mine, t) {
    const fx = x + 1.4, fy = y - 15.5, fw = 9.5, fh = 9.5;
    g.strokeStyle = '#2a1e12'; g.lineWidth = 0.9;
    g.beginPath(); g.moveTo(x + 1.4, y - 4); g.lineTo(x + 1.4, fy - 1); g.stroke();   // 깃대
    if (t != null) {
      /* 비단 깃발 — 세로 띠 여섯을 물결로. 깃대 쪽은 묶여 있고 끝으로 갈수록 크게 */
      const N = 6, sw = fw / N;
      for (let i = 0; i < N; i++) {
        const w0 = Math.sin(t / 380 - i * .9 + x) * .55 * (i / N), w1 = Math.sin(t / 380 - (i + 1) * .9 + x) * .55 * ((i + 1) / N);
        const sh = .86 + .14 * Math.cos(t / 380 - i * .9 + x);
        g.fillStyle = 'rgba(0,0,0,.28)';
        g.beginPath(); g.moveTo(fx + i * sw + .6, fy + w0 + .7); g.lineTo(fx + (i + 1) * sw + .6, fy + w1 + .7);
        g.lineTo(fx + (i + 1) * sw + .6, fy + fh + w1 + .7); g.lineTo(fx + i * sw + .6, fy + fh + w0 + .7); g.fill();
        g.fillStyle = col; g.globalAlpha = 1;
        g.beginPath(); g.moveTo(fx + i * sw, fy + w0); g.lineTo(fx + (i + 1) * sw + .15, fy + w1);
        g.lineTo(fx + (i + 1) * sw + .15, fy + fh + w1); g.lineTo(fx + i * sw, fy + fh + w0); g.fill();
        g.fillStyle = `rgba(${sh > 1 ? '255,255,255' : '0,0,0'},${Math.abs(1 - sh) * 1.6})`; g.fill();
      }
      g.fillStyle = col;
    } else {
      g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(fx + 0.6, fy + 0.6, fw, fh);
      g.fillStyle = col; g.fillRect(fx, fy, fw, fh);
    }
    g.strokeStyle = mine ? '#f4d27a' : 'rgba(25,18,10,.85)'; g.lineWidth = mine ? 1.1 : 0.6;
    g.strokeRect(fx, fy, fw, fh);
    if (glyph) {
      const n = parseInt(col.slice(1), 16);
      const lum = (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
      g.fillStyle = lum > 0.62 ? '#1b130b' : '#fbf3df';
      g.font = `700 ${glyph.length > 1 ? 4.3 : 7.2}px "Noto Serif KR", serif`;
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(glyph, fx + fw / 2, fy + fh / 2 + 0.4);
    }
  }
  function nameTag(g, txt, x, y, hot) {
    g.font = `600 ${hot ? 7 : 6}px "Noto Serif KR", serif`;
    g.textAlign = 'center'; g.textBaseline = 'top';
    g.lineJoin = 'round';
    g.strokeStyle = 'rgba(18,13,8,.82)'; g.lineWidth = 2.2;
    g.strokeText(txt, x, y);
    g.fillStyle = hot ? '#f7dc8f' : '#efe4c9';
    g.fillText(txt, x, y);
  }

  /* ── 카메라 — 2차 회화 지형(PAINT.map.relief)은 화면의 약 3배라 훑어 다닌다 ──────────
   *  cam.x · cam.y 는 화면 가운데의 논리 좌표(640×378), cam.z 는 배율(1 = 전국이 한 화면).
   *  도시를 고르면 그 도시로 미끄러지고, 끌면 옮겨 가고, 바퀴로 당기고 민다. */
  const cam = { x: W / 2, y: H / 2, z: 1, tx: null, ty: null, last: null, arrow: null, init: false };
  /* 보이는 창(논리 = css/2). 보통은 지도와 같은 640×378, 폰 가로(html.phone)는 #mapwrap 크기를 따른다 —
   * 창이 지도보다 넓으면 가장 작게 당겨도 지도가 창을 덮도록 ZMIN 을 올린다 */
  let VW = W, VH = H;
  const ZMAX = 3;
  const zmin = () => Math.max(1, VW / W, VH / H);
  const reliefOn = () => !!(typeof PAINT !== 'undefined' && PAINT.map && PAINT.map.relief);
  /* 지도 위에 얹힌 판 — 왼쪽 도시 카드 · 오른쪽 명령 레일 · 아래 대화창이 가리는 너비(css px).
   * 그만큼 더 끌 수 있어야 가장자리 땅이 판 뒤에 갇히지 않는다. 판이 접히거나 사라지면 0 */
  const NOCOVER = { l: 0, r: 0, b: 0 };
  let coverAt = -1e9, coverV = NOCOVER;
  function cover() {
    const now = typeof performance !== 'undefined' ? performance.now() : 0;
    if (now - coverAt < 250) return coverV;
    coverAt = now;
    const doc = typeof document !== 'undefined' ? document : null;
    const wrap = doc && doc.getElementById('mapwrap');
    if (!wrap || !wrap.offsetWidth) return coverV = NOCOVER;
    const on = el => !!(el && el.offsetWidth && getComputedStyle(el).visibility !== 'hidden');
    const ml = wrap.offsetLeft, mr = ml + wrap.offsetWidth, mb = wrap.offsetTop + wrap.offsetHeight;
    const p = doc.getElementById('citypane'), c = doc.getElementById('cmdbar'), d = doc.getElementById('dialog');
    return coverV = {
      l: on(p) ? Math.max(0, p.offsetLeft + p.offsetWidth - ml) : 0,
      r: on(c) ? Math.max(0, mr - c.offsetLeft) : 0,
      b: on(d) ? Math.max(0, mb - (d.offsetParent ? d.offsetParent.offsetTop : 0) - d.offsetTop) : 0,
    };
  }
  function clampCam() {
    cam.z = Math.max(zmin(), cam.z);
    const hw = VW / (2 * cam.z), hh = VH / (2 * cam.z), o = reliefOn() ? cover() : NOCOVER;
    const l = o.l / 2 / cam.z, r = o.r / 2 / cam.z, b = o.b / 2 / cam.z;     /* css → 논리(/2) → 지도(/배율) */
    cam.x = Math.min(W - hw + r, Math.max(hw - l, cam.x)); cam.y = Math.min(H - hh + b, Math.max(hh, cam.y));
  }
  /* 지도 끝이 화면 안에 들어오면 칼로 자른 듯한 경계 대신 어둠 속으로 스며들게 */
  function edgeFade(g) {
    /* 세기는 끝이 화면 안으로 들어온 만큼 — 평소(끝이 화면 테두리에 딱 붙은 때)는 0 */
    const F = 26, [lx, ty] = S(0, 0), [rx, by] = S(W, H);
    const band = (k, x0, y0, x1, y1, w, h) => {
      if (k <= 0) return;
      k = Math.min(1, k);
      const gr = g.createLinearGradient(x0, y0, x1, y1);
      gr.addColorStop(0, `rgba(5,6,5,${.96 * k})`); gr.addColorStop(.45, `rgba(5,6,5,${.55 * k})`); gr.addColorStop(1, 'rgba(5,6,5,0)');
      g.fillStyle = gr; g.fillRect(Math.min(x0, x1), Math.min(y0, y1), w, h);
    };
    band(lx / F, lx, 0, lx + F, 0, F, VH);
    band((VW - rx) / F, rx, 0, rx - F, 0, F, VH);
    band(ty / F, 0, ty, 0, ty + F, VW, F);
    band((VH - by) / F, 0, by, 0, by - F, VW, F);
  }
  /* 카메라 창을 그림에서 오려 붙인다 — 창이 지도 밖으로 나가면(판 뒤로 민 가장자리) 안쪽만 그린다.
   * 원본 사각형이 그림 밖으로 나가면 브라우저마다 그리지 않기도 해서 직접 자른다 */
  function blitCam(g, src) {
    const s = src.naturalWidth ? src.naturalWidth / W : src.width / W;
    const hw = VW / (2 * cam.z), hh = VH / (2 * cam.z);
    const x0 = cam.x - hw, y0 = cam.y - hh;
    const cx0 = Math.max(0, x0), cy0 = Math.max(0, y0), cx1 = Math.min(W, cam.x + hw), cy1 = Math.min(H, cam.y + hh);
    if (cx1 <= cx0 || cy1 <= cy0) return;
    g.drawImage(src, cx0 * s, cy0 * s, (cx1 - cx0) * s, (cy1 - cy0) * s,
      (cx0 - x0) * cam.z, (cy0 - y0) * cam.z, (cx1 - cx0) * cam.z, (cy1 - cy0) * cam.z);
  }
  /* 논리 좌표 → 화면(css/2 단위 — 1배 지도의 논리 좌표와 같은 눈금) */
  const S = (x, y) => [(x - cam.x) * cam.z + VW / 2, (y - cam.y) * cam.z + VH / 2];
  /* 도시를 화면의 이 자리(css)에 — 왼쪽 도시 패널과 오른쪽 명령 줄을 비킨 가운데 */
  const FOCUS = { x: 800, y: 380 };
  function focus() {                              // 폰 가로: 도시 카드(왼쪽)와 두 줄 명령 레일(오른쪽) 사이 가운데
    return VW === W && VH === H ? FOCUS : { x: (384 + VW * 2 - 206) / 2, y: VH + 10 };
  }
  function aim(x, y) {
    const f = focus();
    cam.tx = x - (f.x / 2 - VW / 2) / cam.z; cam.ty = y - (f.y / 2 - VH / 2) / cam.z;
  }
  function pan(dx, dy) { cam.x -= dx / (2 * cam.z); cam.y -= dy / (2 * cam.z); cam.tx = cam.ty = null; clampCam(); }
  function zoomAt(px, py, dy) {
    if (!reliefOn()) return;
    const lx = cam.x + (px - VW) / (2 * cam.z), ly = cam.y + (py - VH) / (2 * cam.z);
    cam.z = Math.min(ZMAX, Math.max(zmin(), cam.z * Math.exp(-dy * .0016)));
    cam.x = lx - (px - VW) / (2 * cam.z); cam.y = ly - (py - VH) / (2 * cam.z);
    cam.tx = cam.ty = null; clampCam();
  }
  function follow(st) {
    if (!cam.init) { cam.init = true; cam.z = 2.5; const c = placeOf(st.cursorCity || 7); aim(c.nx * W, c.ny * H); cam.x = cam.tx; cam.y = cam.ty; clampCam(); }
    if (st.cursorCity && st.cursorCity !== cam.last) { const c = placeOf(st.cursorCity); aim(c.nx * W, c.ny * H); }
    cam.last = st.cursorCity;
    const ak = st.marchArrow ? st.marchArrow.join('-') : null;
    if (ak && ak !== cam.arrow) {
      const A = placeOf(st.marchArrow[0]), B = placeOf(st.marchArrow[1]);
      aim((A.nx + B.nx) / 2 * W, (A.ny + B.ny) / 2 * H);
    }
    cam.arrow = ak;
    if (cam.tx != null) {
      cam.x += (cam.tx - cam.x) * .14; cam.y += (cam.ty - cam.y) * .14;
      clampCam();
      if (Math.hypot(cam.tx - cam.x, cam.ty - cam.y) < .05) cam.tx = cam.ty = null;
    }
  }

  /* 구름 그늘 — 땅 위로 천천히 흐른다 (2.5D 의 공기) */
  const clouds = Array.from({ length: 9 }, (_, i) => ({ x: (i * 97) % W, y: (i * 61 + 30) % H, r: 26 + (i * 37) % 34, s: .5 + (i % 3) * .18 }));
  let lastT = 0;
  function drawClouds(g, t) {
    const dt = lastT ? Math.min(80, t - lastT) : 16; lastT = t;
    for (const c of clouds) {
      c.x += c.s * dt / 1000 * 2.2; if (c.x - c.r > W) { c.x = -c.r; c.y = (c.y * 1.37 + 71) % H; }
      const [sx, sy] = S(c.x, c.y), r = c.r * cam.z;
      if (sx + r * 1.6 < 0 || sx - r * 1.6 > VW || sy + r < 0 || sy - r > VH) continue;
      const gr = g.createRadialGradient(sx, sy, 0, sx, sy, r);
      gr.addColorStop(0, 'rgba(14,22,30,.13)'); gr.addColorStop(.6, 'rgba(14,22,30,.07)'); gr.addColorStop(1, 'rgba(14,22,30,0)');
      g.fillStyle = gr; g.save(); g.translate(sx, sy); g.scale(1.6, 1); g.translate(-sx, -sy);
      g.beginPath(); g.arc(sx, sy, r, 0, 7); g.fill(); g.restore();
    }
  }

  /* ── 세력 판도 — 땅마다 가장 가까운 도시의 세력으로 칠하고, 세력이 바뀌는 곳에 경계선 ─────
   *  안쪽은 옅게, 경계에 다가갈수록 짙게(테두리 빛), 경계 위에는 세력색 선 + 먹 그림자.
   *  바다 · 강은 회화 지도의 푸른 칸을 읽어 칠하지 않는다. 도시에서 너무 먼 땅은 누구의 것도 아니다.
   *  주인이 바뀔 때만 다시 계산한다. */
  const TERR_W = 2560, TERR_REACH = 64, TERR_EDGE = 26, TERR_WARP = 11;
  let terrKey = null, terrCv = null, seaMask = null, seaSrc = null, cellCity = null;
  function cityCells(TW, TH, N, sx) {
    const pts = CITIES.map(c => [c.nx * W, c.ny * H]);
    /* 경계를 땅결처럼 구불게 — 자리를 노이즈로 비튼 뒤 가장 가까운 도시를 찾는다.
     *  거친 칸(8)마다 가장 가까운 도시를 먼저 알아 두고, 고운 칸은 둘레 칸들의 후보만 견준다 */
    const warp = (wx, wy) => [wx + (vnoise(wx * .045, wy * .045) - .5) * 2 * TERR_WARP + (vnoise(wx * .13 + 9, wy * .13) - .5) * TERR_WARP * .6,
                              wy + (vnoise(wx * .045 + 31, wy * .045 + 17) - .5) * 2 * TERR_WARP + (vnoise(wx * .13, wy * .13 + 9) - .5) * TERR_WARP * .6];
    const near = (wx, wy, cand) => { let best = 1e9, who = -1; for (const k of cand) { const dx = pts[k][0] - wx, dy = pts[k][1] - wy, dd = dx * dx + dy * dy; if (dd < best) { best = dd; who = k; } } return [who, best]; };
    const CS = 8, CW = Math.ceil(TW / CS), CH = Math.ceil(TH / CS), all = pts.map((_, k) => k);
    const coarse = new Int16Array(CW * CH);
    for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++) coarse[y * CW + x] = near(...warp((x + .5) * CS * sx, (y + .5) * CS * sx), all)[0];
    const out = new Int16Array(N).fill(-2);
    for (let cy = 0; cy < CH; cy++) for (let cx = 0; cx < CW; cx++) {
      const cand = new Set();
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
        const xx = cx + dx, yy = cy + dy; if (xx >= 0 && yy >= 0 && xx < CW && yy < CH) cand.add(coarse[yy * CW + xx]);
      }
      for (let y = cy * CS; y < Math.min(TH, cy * CS + CS); y++) for (let x = cx * CS; x < Math.min(TW, cx * CS + CS); x++) {
        const i = y * TW + x;
        if (seaMask[i]) continue;
        const [wx, wy] = warp((x + .5) * sx, (y + .5) * sx);
        const [k, dd] = near(wx, wy, cand);
        if (dd < TERR_REACH * TERR_REACH) out[i] = k;
      }
    }
    return out;
  }
  function territory(st, im) {
    if (!st.clans || !st.cities) return null;
    const key = CITIES.map(c => (st.cities[c.id] ? st.cities[c.id].clan : -1)).join(',') + '|' + st.clans.map(c => c ? c.color : '').join(',');
    if (key === terrKey && terrCv) return terrCv;
    const TW = TERR_W, TH = Math.round(TERR_W * H / W), N = TW * TH, sx = W / TW;
    if (seaSrc !== im.src) {                       /* 바다 · 강 — 푸른 기가 도는 칸 */
      seaSrc = im.src;
      const c = document.createElement('canvas'); c.width = TW; c.height = TH;
      const g = c.getContext('2d'); g.drawImage(im, 0, 0, TW, TH);
      const d = g.getImageData(0, 0, TW, TH).data;
      seaMask = new Uint8Array(N);
      for (let i = 0; i < N; i++) { const r = d[i * 4], gg = d[i * 4 + 1], b = d[i * 4 + 2]; seaMask[i] = b > r + 14 && b > gg - 6 ? 1 : 0; }
      cellCity = null;
    }
    /* 칸마다 어느 도시의 땅인가 — 땅 모양은 주인이 바뀌어도 그대로이므로 한 번만 잰다 */
    if (!cellCity) cellCity = cityCells(TW, TH, N, sx);
    const clanOf = CITIES.map(c => { const city = st.cities[c.id]; return city ? city.clan : -1; });
    const own = new Int16Array(N);                /* -2 물 · 빈 땅, -1 주인 없는 도시의 땅, 0~ 세력 */
    for (let i = 0; i < N; i++) { const k = cellCity[i]; own[i] = k < 0 ? -2 : clanOf[k]; }
    /* 경계까지의 거리(체임퍼) — 이웃 땅이 다른 주인이면 경계. 물가는 경계로 치지 않는다 */
    const dist = new Float32Array(N).fill(99);
    for (let y = 1; y < TH - 1; y++) for (let x = 1; x < TW - 1; x++) {
      const i = y * TW + x, o = own[i];
      if (o < 0) continue;
      for (const j of [i - 1, i + 1, i - TW, i + TW]) { const q = own[j]; if (q !== o && !(q === -2 && seaMask[j])) { dist[i] = 0; break; } }
    }
    for (let y = 1; y < TH; y++) for (let x = 1; x < TW - 1; x++) {
      const i = y * TW + x; if (own[i] < 0) continue;
      dist[i] = Math.min(dist[i], dist[i - 1] + 1, dist[i - TW] + 1, dist[i - TW - 1] + 1.41, dist[i - TW + 1] + 1.41);
    }
    for (let y = TH - 2; y >= 0; y--) for (let x = TW - 2; x > 0; x--) {
      const i = y * TW + x; if (own[i] < 0) continue;
      dist[i] = Math.min(dist[i], dist[i + 1] + 1, dist[i + TW] + 1, dist[i + TW + 1] + 1.41, dist[i + TW - 1] + 1.41);
    }
    /* 세력색은 안료 빛으로 눌러 두었다 — 황토 지도 위에서 영토가 확실히 갈리도록 영토에만 채도를 올려 쓴다 */
    const vivid = ([r, gg, b]) => {
      const mx = Math.max(r, gg, b), mn = Math.min(r, gg, b), m = (mx + mn) / 2;
      const k = mx - mn < 24 ? 1 : 1.32;            /* 회색 · 연백은 그대로 */
      return [r, gg, b].map(v => Math.max(0, Math.min(255, m + (v - m) * k)));
    };
    const cols = st.clans.map(c => c ? vivid(hex(c.color)) : [0, 0, 0]);
    const TS = TW / 1920;                          /* 띠 두께는 1920 기준 칸으로 잰다 */
    const WASH = new Uint8Array(160);              /* 엷어지는 물의 알파 — ¼ 칸 눈금 */
    for (let j = 0; j < WASH.length; j++) WASH[j] = (.09 + .37 * Math.max(0, 1 - (j / 4 - 4.4) / TERR_EDGE) ** 1.6) * 255;
    const ramp = (lo, hi, v) => v <= lo ? 0 : v >= hi ? 1 : (v - lo) / (hi - lo) * (v - lo) / (hi - lo) * (3 - 2 * (v - lo) / (hi - lo));
    const cv = document.createElement('canvas'); cv.width = TW; cv.height = TH;
    const g = cv.getContext('2d'), img = g.createImageData(TW, TH), px = img.data;
    for (let i = 0; i < N; i++) {
      const o = own[i];
      if (o < 0) continue;
      const d = dist[i], c3 = cols[o], r = c3[0], gg = c3[1], b = c3[2];
      /* 경계에서 안으로 : 먹 선 · 세력색 띠 · 그늘 선 · 엷어지는 물 — 층마다 부드러운 비탈로 겹쳐 계단을 지운다 */
      const e = d / TS;
      if (e >= 4.9) { const j = i * 4; px[j] = r; px[j + 1] = gg; px[j + 2] = b; px[j + 3] = WASH[Math.min(WASH.length - 1, e * 4 | 0)]; continue; }
      let a = .09 + .37 * Math.max(0, 1 - (e - 4.4) / TERR_EDGE) ** 1.6, R = r, G = gg, B = b;   /* 물 */
      const over = (al, cr, cg, cb) => { if (al <= 0) return; const na = al + a * (1 - al);
        R = (cr * al + R * a * (1 - al)) / na; G = (cg * al + G * a * (1 - al)) / na; B = (cb * al + B * a * (1 - al)) / na; a = na; };
      over(.5 * ramp(2.6, 3.4, e) * (1 - ramp(4.0, 4.9, e)), r * .3, gg * .3, b * .3);                       /* 그늘 선 */
      over(.96 * (1 - ramp(2.6, 3.4, e)), Math.min(255, r * 1.06 + 22), Math.min(255, gg * 1.06 + 22), Math.min(255, b * 1.06 + 22));  /* 띠 */
      over(.74 * (1 - ramp(.55, 1.35, e)), r * .22, gg * .22, b * .22);                                    /* 먹 선 */
      px[i * 4] = R; px[i * 4 + 1] = G; px[i * 4 + 2] = B; px[i * 4 + 3] = a * 255;
    }
    g.putImageData(img, 0, 0);
    terrKey = key; terrCv = cv;
    return cv;
  }

  /* 작은 지도 — 오른쪽 위, 전국과 지금 보는 자리. 누르거나 끌면 그리로 */
  let mini = null, miniSrc = null, miniBase = null;
  function minimap(st, im) {
    const wrap = typeof document !== 'undefined' && document.getElementById('mapwrap');
    if (!wrap) return;
    if (!mini) {
      mini = document.createElement('canvas'); mini.id = 'minimap'; mini.setAttribute('data-local', 'minimap');
      const RS = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
      mini.width = 240 * RS; mini.height = Math.round(240 * H / W) * RS;
      wrap.appendChild(mini);
      let drag = false;
      const go = e => {
        const r = mini.getBoundingClientRect();
        cam.x = (e.clientX - r.left) / r.width * W; cam.y = (e.clientY - r.top) / r.height * H; cam.tx = cam.ty = null; clampCam();
      };
      mini.addEventListener('pointerdown', e => { drag = true; mini.setPointerCapture(e.pointerId); go(e); e.stopPropagation(); });
      mini.addEventListener('pointermove', e => { if (drag) go(e); });
      mini.addEventListener('pointerup', () => { drag = false; });
    }
    mini.style.display = '';
    if (miniSrc !== im.src) {
      miniSrc = im.src;
      miniBase = document.createElement('canvas'); miniBase.width = mini.width; miniBase.height = mini.height;
      const b = miniBase.getContext('2d'); b.imageSmoothingQuality = 'high';
      b.drawImage(im, 0, 0, mini.width, mini.height);
    }
    const g = mini.getContext('2d'), kx = mini.width / W, ky = mini.height / H;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(miniBase, 0, 0);
    const tv = territory(st, im);
    if (tv) g.drawImage(tv, 0, 0, mini.width, mini.height);
    for (const c of CITIES) {
      const city = st.cities[c.id], cl = city && city.clan >= 0 ? st.clans[city.clan] : null;
      const s2 = (2.2 + c.size * .6) * kx * 2;
      g.fillStyle = 'rgba(16,12,8,.85)'; g.fillRect(c.nx * W * kx - s2 / 2 - 1, c.ny * H * ky - s2 / 2 - 1, s2 + 2, s2 + 2);
      g.fillStyle = cl ? cl.color : '#d8cfb8'; g.fillRect(c.nx * W * kx - s2 / 2, c.ny * H * ky - s2 / 2, s2, s2);
    }
    if (typeof TRIBES !== 'undefined') for (const d of TRIBES) {
      const tb = st.tribes && st.tribes[d.id], lord = tb && tb.lord >= 0 && st.clans ? st.clans[tb.lord] : null;
      const r = 2.4 * kx * 2, x = d.nx * W * kx, y = d.ny * H * ky;
      g.fillStyle = 'rgba(16,12,8,.85)'; g.beginPath(); g.moveTo(x, y - r - 1); g.lineTo(x + r + 1, y); g.lineTo(x, y + r + 1); g.lineTo(x - r - 1, y); g.fill();
      g.fillStyle = lord ? lord.color : d.color; g.beginPath(); g.moveTo(x, y - r); g.lineTo(x + r, y); g.lineTo(x, y + r); g.lineTo(x - r, y); g.fill();
    }
    const hw = VW / (2 * cam.z), hh = VH / (2 * cam.z);
    g.strokeStyle = '#f4d27a'; g.lineWidth = 1.5 * kx * 2;
    g.strokeRect((cam.x - hw) * kx, (cam.y - hh) * ky, hw * 2 * kx, hh * 2 * ky);
  }

  function drawPainted(g, st, im, k) {
    const relief = reliefOn();
    if (relief) follow(st); else { cam.z = 1; cam.x = W / 2; cam.y = H / 2; }
    const t = typeof performance !== 'undefined' ? performance.now() : 0;
    const m = 1 + (cam.z - 1) * .28;            // 표식 배율 — 가까이 볼수록 조금 크게
    g.setTransform(k, 0, 0, k, 0, 0);
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = 'high';
    const hw = VW / (2 * cam.z), hh = VH / (2 * cam.z);
    if (cam.x - hw < 0 || cam.y - hh < 0 || cam.x + hw > W || cam.y + hh > H) {   /* 지도 끝 너머 — 판 뒤의 빈 바다 */
      g.fillStyle = '#050605'; g.fillRect(0, 0, VW, VH);
    }
    blitCam(g, im);
    const tv = territory(st, im);
    if (tv) blitCam(g, tv);
    edgeFade(g);
    if (relief && cam.z > 1.15) drawClouds(g, t);
    const on = (x, y, pad) => x > -pad && x < VW + pad && y > -pad && y < VH + pad;
    const at_ = (x, y, sc2) => g.setTransform(k * sc2, 0, 0, k * sc2, x * k, y * k);

    /* 관문 — 작은 먹빛 마름모 */
    PASSES.forEach(p => {
      const [x, y] = S(p.nx * W, p.ny * H);
      if (!on(x, y, 10)) return;
      at_(x, y, m);
      g.fillStyle = 'rgba(30,22,14,.75)';
      g.beginPath(); g.moveTo(0, -2.6); g.lineTo(2.6, 0); g.lineTo(0, 2.6); g.lineTo(-2.6, 0); g.fill();
      g.strokeStyle = 'rgba(236,222,190,.7)'; g.lineWidth = 0.5; g.stroke();
    });

    /* 진군 화살표 — 붓으로 그은 주홍 */
    if (st.marchArrow) {
      const [a, b] = st.marchArrow;
      const A = placeOf(a), B = placeOf(b);
      const [ax, ay] = S(A.nx * W, A.ny * H), [bx, by] = S(B.nx * W, B.ny * H);
      const ang = Math.atan2(by - ay, bx - ax), L = Math.hypot(bx - ax, by - ay);
      g.setTransform(k, 0, 0, k, 0, 0);
      g.save(); g.translate(ax, ay); g.rotate(ang);
      g.strokeStyle = 'rgba(160,32,20,.9)'; g.lineWidth = 2.4 * m; g.lineCap = 'round';
      g.beginPath(); g.moveTo(4 * m, 0); g.quadraticCurveTo(L / 2, -L * 0.12, L - 9 * m, 0); g.stroke();
      g.fillStyle = 'rgba(160,32,20,.95)'; g.scale(m, m); const Lm = L / m;
      g.beginPath(); g.moveTo(Lm - 4, 0); g.lineTo(Lm - 11, -4); g.lineTo(Lm - 9.5, 0); g.lineTo(Lm - 11, 4); g.fill();
      g.restore();
    }

    /* 도시 */
    const pcl = st.clans && st.clans[st.playerClan];
    /* 세 겹으로 — 성 · 깃발 · 이름. 촘촘한 곳에서도 이름이 이웃 깃발에 가리지 않게 */
    const rows = CITIES.map(c => {
      const city = st.cities[c.id];
      const [x, y] = S(c.nx * W, c.ny * H);
      return { c, x, y, cl: city && city.clan >= 0 ? st.clans[city.clan] : null };
    }).filter(r => on(r.x, r.y, 40)).sort((a, b) => a.y - b.y);
    rows.forEach(({ c, x, y, cl }) => {
      at_(x, y, m);
      const spr = citySprite(c.size);
      if (spr) paintedFort(g, 0, 0, c.size, spr, !!cl);
      else fort(g, 0, 0, c.size, cl ? '#2b2116' : '#4a4238');
    });
    rows.forEach(({ c, x, y, cl }) => {
      at_(x, y, m);
      flag(g, 0, 0, cl ? cl.color : '#8d8577', cl && typeof surnameGlyph === 'function' ? surnameGlyph(cl.ruler) : '', cl && cl === pcl, relief ? t + c.id * 157 : null);
    });
    rows.forEach(({ c, x, y }) => { at_(x, y, m); nameTag(g, c.name, 0, 2.2, st.cursorCity === c.id); });

    /* 이민족 부락 (js/tribes.js) — 부락 조각 · 갈라진 깃 · 이름 */
    if (typeof TRIBES !== 'undefined') TRIBES.forEach(d => {
      const [x, y] = S(d.nx * W, d.ny * H);
      if (!on(x, y, 40)) return;
      const tb = st.tribes && st.tribes[d.id], lord = tb && tb.lord >= 0 && st.clans ? st.clans[tb.lord] : null;
      at_(x, y, m);
      const spr = tribeSprite(d.key);
      if (spr) paintedFort(g, 0, 0, 1.5, spr, true); else camp(g, 0, 0);
      pennant(g, 0, 0, lord ? lord.color : d.color, d.glyph, !!lord && lord === pcl, relief ? t + d.id * 157 : null);
      nameTag(g, d.name, 0, 2.2, st.cursorCity === d.id);
    });

    /* 선택 — 금빛 고리 */
    if (st.cursorCity) {
      const c = placeOf(st.cursorCity);
      const [x, y] = S(c.nx * W, c.ny * H);
      at_(x, y - 4 * m, m);
      g.strokeStyle = st.blink ? 'rgba(247,220,143,.95)' : 'rgba(247,220,143,.45)';
      g.lineWidth = 1.2;
      g.beginPath(); g.ellipse(0, 0, 13, 11, 0, 0, 7); g.stroke();
    }
    g.setTransform(k, 0, 0, k, 0, 0);
    if (relief) minimap(st, im);
    else if (mini) mini.style.display = 'none';
  }

  /* ── 전체 그리기 ────────────────────────────────────────────────── */
  function draw(canvas, st) {
    const g = canvas.getContext('2d');
    const im = paintedMap(st.seasonIdx || 0);
    const cw = canvas.clientWidth, ch = canvas.clientHeight;
    const vw = im && reliefOn() && cw ? cw / 2 : W, vh = im && reliefOn() && ch ? ch / 2 : H;
    if (vw !== VW || vh !== VH) { VW = vw; VH = vh; clampCam(); }
    if (im && reliefOn()) {                       /* 2차 지형은 가까이 보므로 화면 밀도대로 */
      const RS = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
      if (canvas.width !== Math.round(VW * 2 * RS) || canvas.height !== Math.round(VH * 2 * RS)) {
        canvas.width = Math.round(VW * 2 * RS); canvas.height = Math.round(VH * 2 * RS);
      }
    }
    const k = canvas.width / VW;                  /* 캔버스는 논리 해상도의 k 배 (회화 지도는 2) */
    g.setTransform(k, 0, 0, k, 0, 0);
    if (im) { drawPainted(g, st, im, k); return; }
    if (typeof PAINT !== 'undefined' && PAINT.map) {           /* 회화 지도를 받는 중 */
      g.fillStyle = '#0b0c0a'; g.fillRect(0, 0, VW, VH);
      if (mini) mini.style.display = 'none';
      return;
    }
    g.imageSmoothingEnabled = false;
    g.drawImage(terrain(st.seasonIdx), 0, 0);

    /* 관문 · 항구 */
    PASSES.forEach(p => label(g, String(p.id), Math.round(p.nx * W), Math.round(p.ny * H), '#40a0ff'));

    /* 도시 */
    CITIES.forEach(c => {
      const x = Math.round(c.nx * W), y = Math.round(c.ny * H);
      const city = st.cities[c.id];
      const col = city.clan >= 0 ? st.clans[city.clan].color : '#ffffff';
      castle(g, x - 5, y + 1);
      g.fillStyle = '#000'; g.fillRect(x + 3, y - 10, 11, 11);
      g.fillStyle = col; g.fillRect(x + 4, y - 9, 9, 9);
      if (city.clan >= 0 && st.clans[city.clan].isPlayer) {
        g.fillStyle = '#fff'; g.fillRect(x + 3, y - 10, 11, 1); g.fillRect(x + 3, y, 11, 1);
        g.fillRect(x + 3, y - 10, 1, 11); g.fillRect(x + 13, y - 10, 1, 11);
      }
      label(g, String(c.id), x + 1 - (c.id >= 10 ? 12 : 6), y - 10, '#ffffff');
    });

    /* 선택 커서 */
    if (st.cursorCity) {
      const c = placeOf(st.cursorCity);
      const x = Math.round(c.nx * W), y = Math.round(c.ny * H);
      g.fillStyle = st.blink ? '#ffffff' : '#4060ff';
      for (let i = 0; i < 6; i++) g.fillRect(x + 16 + i, y - 8 + Math.abs(i - 3) - 1, 1, 8 - 2 * Math.abs(i - 3) + 2);
    }

    /* 진군 화살표 */
    if (st.marchArrow) {
      const [a, b] = st.marchArrow;
      const A = placeOf(a), B = placeOf(b);
      g.strokeStyle = '#ff2020'; g.lineWidth = 2;
      g.beginPath(); g.moveTo(A.nx * W, A.ny * H); g.lineTo(B.nx * W, B.ny * H); g.stroke();
      g.fillStyle = '#ff2020';
      g.fillRect(B.nx * W - 3, B.ny * H - 3, 6, 6);
    }
  }

  function at(px, py, tol) {   // 화면(css) 좌표 → 도시 id (tol 은 스테이지 픽셀 기준 반경)
    const x = px / 2, y = py / 2, m = 1 + (cam.z - 1) * .28;
    let best = null, bd = (tol === undefined ? 16 : tol) * Math.max(1, m * 1.15);
    CITIES.concat(typeof TRIBES !== 'undefined' ? TRIBES : []).forEach(c => {   /* 부락(101~)도 맞힌다 */
      const [sx, sy] = S(c.nx * W, c.ny * H);
      const d = Math.hypot(sx - x, sy - 5 * m - y);   // 성 그림 가운데쯤 (기준점은 성 밑동)
      if (d < bd) { bd = d; best = c.id; }
    });
    return best;
  }
  const scrollable = () => reliefOn() && !!paintedMap(0);

  return { draw, at, W, H, terrain, pan, zoomAt, scrollable };
})();
