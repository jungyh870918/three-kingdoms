/* =========================================================================
 *  무대 조명 — 평평한 전신 그림을 무대의 빛으로 다시 칠한다 (art/BIBLE.md §3-2c)
 *
 *  생성기의 전신은 흰 바탕 앞에서 정면광으로 그려져 «오려 붙인 종이»처럼 보인다.
 *  그래서 그림마다 «부푼 높이»를 만든다: 실루엣을 여러 굵기로 흐린 것을 겹치면
 *  몸 가운데는 높고 가장자리로 갈수록 낮다 — 원통처럼 둥근 몸. 여기에 밝기의 잔결을 조금 더해 옷 주름을 살린다.
 *  그 높이의 기울기가 법선이고, 법선으로 세 빛을 받는다:
 *    key   무대의 주광(촛불 · 해) — 빛 쪽 몸통은 밝고 반대쪽은 그늘로 돌아간다
 *    rim   뒤에서 드는 빛(창 · 달 · 하늘) — 윤곽 한쪽이 가늘게 빛난다
 *    bounce 바닥에서 튀는 빛 — 아래를 향한 면(소매 밑 · 옷자락)이 따뜻해진다
 *  빛 방향은 화면 기준이라 좌우를 뒤집은 그림은 뒤집은 채로 칠한다.
 *  같은 (그림 · 뒤집기 · 빛) 은 한 번만 칠해 둔다.
 * ========================================================================= */
const Relight = (() => {
  const prepCache = new Map(), outCache = new Map(), loading = new Map();
  const hex = s => { const n = parseInt(s.slice(1), 16); return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };
  const norm = v => { const l = Math.hypot(...v) || 1; return v.map(x => x / l); };

  function load(src) {
    if (loading.has(src)) return loading.get(src);
    const p = new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = src; });
    loading.set(src, p);
    return p;
  }

  /* 그림 하나의 법선 · 두께 — 뒤집기마다 따로 */
  function prep(im, flip) {
    const key = im.src + '|' + flip;
    if (prepCache.has(key)) return prepCache.get(key);
    const w = im.naturalWidth, h = im.naturalHeight, N = w * h;
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d', { willReadFrequently: true });
    const draw = blur => {
      g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, h); g.filter = blur ? `blur(${blur}px)` : 'none';
      if (flip) { g.translate(w, 0); g.scale(-1, 1); }
      g.drawImage(im, 0, 0); g.filter = 'none';
      return g.getImageData(0, 0, w, h).data;
    };
    const px = draw(0);
    const H = new Float32Array(N);
    /* 실루엣 높이 — 가는 흐림은 가장자리를 둥글리고, 굵은 흐림은 몸통 전체를 부풀린다 */
    for (const [r, k] of [[w * .018, .30], [w * .05, .34], [w * .12, .24], [w * .26, .12]]) {
      const d = draw(r);
      for (let i = 0; i < N; i++) H[i] += d[i * 4 + 3] / 255 * k;
    }
    /* 옷 주름 — 밝기의 잔결(가는 흐림과의 차). 어두운 골은 들어가고 밝은 등은 나온다 */
    const fine = draw(1.6);
    for (let i = 0; i < N; i++) {
      const j = i * 4, a = px[j + 3] / 255;
      if (!a) continue;
      const L0 = (px[j] * .3 + px[j + 1] * .59 + px[j + 2] * .11) / 255;
      const fa = fine[j + 3] / 255 || 1;
      const L1 = (fine[j] * .3 + fine[j + 1] * .59 + fine[j + 2] * .11) / 255 / fa;
      H[i] += (L0 - L1) * .09 * a + L0 * .025 * a;
    }
    /* 법선 */
    const nx = new Float32Array(N), ny = new Float32Array(N), nz = new Float32Array(N);
    const S = 15, st = 2;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (!px[i * 4 + 3]) continue;
      const xl = Math.max(0, x - st), xr = Math.min(w - 1, x + st), yu = Math.max(0, y - st), yd = Math.min(h - 1, y + st);
      const dx = (H[y * w + xr] - H[y * w + xl]) * S, dy = (H[yd * w + x] - H[yu * w + x]) * S;
      const l = Math.hypot(dx, dy, 1);
      nx[i] = -dx / l; ny[i] = -dy / l; nz[i] = 1 / l;
    }
    const out = { w, h, px, nx, ny, nz };
    prepCache.set(key, out);
    return out;
  }

  /* 빛을 받아 칠한다 → canvas */
  function shade(P, L) {
    const { w, h, px, nx, ny, nz } = P;
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d');
    const img = g.createImageData(w, h), o = img.data;
    const k = norm(L.key.dir), kz = Math.max(.2, k[2]), hk = norm([k[0], k[1], k[2] + 1]);
    const kc = hex(L.key.col), ki = L.key.k, ac = hex(L.amb.col), ai = L.amb.k;
    const r = L.rim ? norm([L.rim.dir[0], L.rim.dir[1], 0]) : null, rc = L.rim ? hex(L.rim.col) : null, ri = L.rim ? L.rim.k : 0;
    const bc = hex(L.bounce ? L.bounce.col : '#c08850'), bi = L.bounce ? L.bounce.k : .12;
    const lum = L.lum || 1;
    for (let y = 0; y < h; y++) {
      const fy = y / h;
      const ao = 1 - .22 * Math.max(0, (fy - .84) / .16);                    // 발치는 바닥에 묻힌다
      const top = 1 + .06 * Math.max(0, 1 - fy / .25);                        // 머리 · 어깨는 위의 빛을 조금 더
      for (let x = 0; x < w; x++) {
        const i = y * w + x, j = i * 4, a = px[j + 3];
        if (!a) continue;
        const Nx = nx[i], Ny = ny[i], Nz = nz[i];
        /* 주광 — 정면을 향한 면이 원래 밝기(1)가 되도록 맞춘다 */
        const nd = Nx * k[0] + Ny * k[1] + Nz * k[2];
        const dif = Math.min(1.5, Math.max(0, (nd + .12) / 1.12) / ((kz + .12) / 1.12));   // 조금 감싸는 빛 — 명암 경계가 부드럽게
        const hv = Nx * hk[0] + Ny * hk[1] + Nz * hk[2], spec = hv > 0 ? Math.pow(hv, 22) * .22 : 0;
        /* 테두리 빛 — 화면과 거의 나란한 면(윤곽)에서, 빛 쪽만 */
        let rim = 0;
        if (r) { const f = 1 - Nz; rim = Math.pow(f, 1.6) * Math.max(0, Nx * r[0] + Ny * r[1]) * ri; }
        const bnc = Math.max(0, Ny) * bi * fy;
        for (let ch = 0; ch < 3; ch++) {
          const base = px[j + ch] / 255;
          let v = base * (ac[ch] * ai + kc[ch] * ki * dif) * ao * top * lum;
          v += bnc * bc[ch] * base * 1.4;
          v += rim * rc[ch] * (.35 + base * .9);
          v += spec * kc[ch] * (.3 + base);
          o[j + ch] = Math.max(0, Math.min(255, v * 255));
        }
        o[j + 3] = a;
      }
    }
    g.putImageData(img, 0, 0);
    return c;
  }

  /* 무대의 빛 → 이 자리의 배우가 받는 빛
   *  spec: 무대(STAGE_LOOK 에서 온 lights · rays · kind · key · rim), spot: 발끝 (x, y) 와 키 h (무대 그림 비) */
  function lightsFor(spec, spot) {
    const kind = spec.kind || '', night = /night/.test(kind), fire = /fire/.test(kind), inside = !!spec.inside;
    const cx = spot.x, cy = spot.y - spot.h * .6;                           // 가슴께
    const L = { lum: 1 };
    /* 주광 — 정해 두었으면 그것, 아니면 가장 가까운 불빛, 그것도 없으면 하늘 */
    if (spec.key) L.key = { dir: spec.key.dir, col: spec.key.col || '#ffe6c4', k: spec.key.k || .9 };
    else if ((spec.lights || []).length) {
      const l = spec.lights.slice().sort((p, q) => Math.hypot(p.x - cx, p.y - cy) - Math.hypot(q.x - cx, q.y - cy))[0];
      const dx = l.x - cx, dy = (l.y - cy) * .7;
      const near = Math.hypot(dx, dy);
      L.key = { dir: [dx / (near || 1) * .9, dy / (near || 1) * .9, .36 + Math.min(.4, near)], col: '#ffc68a', k: .98 };
    } else L.key = { dir: [-.6, -.62, .5], col: night ? '#c8d4f0' : '#fff0da', k: night ? .7 : .92 };
    /* 그늘의 빛깔 — 실내는 따뜻한 어둠, 밤은 푸른 어둠, 불난 밤은 붉은 어둠 */
    L.amb = fire ? { col: '#7a4a3a', k: .42 } : night ? { col: '#5a6488', k: .4 } : inside ? { col: '#7a6656', k: .4 } : { col: '#8a8c98', k: .46 };
    /* 테두리 빛 — 창 · 달빛 줄기가 있으면 그쪽에서, 아니면 주광 반대편 하늘에서 */
    const ray = (spec.rays || [])[0];
    if (spec.rim) L.rim = { dir: spec.rim.dir, col: spec.rim.col || '#ffe8c0', k: spec.rim.k || 1 };
    else if (ray) {                                     // 창이 바로 뒤에 있으면 주광 반대편으로 돌아 들어온다
      const dx = ray.x + ray.w / 2 - cx, side = Math.abs(dx) > .12 ? Math.sign(dx) : -Math.sign(L.key.dir[0]) || 1;
      L.rim = { dir: [side, -.35], col: ray.moon ? '#9fc0ff' : '#ffe6b8', k: ray.moon ? 1.7 : 1.3 };
    }
    else if (fire) L.rim = { dir: [-Math.sign(L.key.dir[0]) || 1, -.2], col: '#ff8a40', k: 1.3 };
    else L.rim = { dir: [-Math.sign(L.key.dir[0]) || 1, -.5], col: night ? '#8fb0ff' : '#fff4dc', k: night ? 1.4 : 1.1 };
    L.bounce = { col: inside ? '#b07848' : '#a89070', k: inside ? .16 : .1 };
    L.lum = spec.lum || 1;
    return L;
  }

  /* src 를 (뒤집기 · 빛)으로 칠한 그림의 주소 — 비동기 */
  async function url(src, flip, L) {
    const key = src + '|' + flip + '|' + JSON.stringify(L);
    if (outCache.has(key)) return outCache.get(key);
    const im = await load(src);
    const c = shade(prep(im, flip), L);
    const u = await new Promise(res => c.toBlob(b => res(URL.createObjectURL(b)), 'image/png'));
    outCache.set(key, u);
    return u;
  }

  /* 그림자가 눕는 쪽 — 주광 반대편 (+1: 오른쪽으로) */
  const shadowSide = L => (L.key.dir[0] <= 0 ? 1 : -1);

  return { url, lightsFor, shadowSide };
})();
