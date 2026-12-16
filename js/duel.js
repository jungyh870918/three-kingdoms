/* =========================================================================
 *  일기토 — 두 장수가 진 앞에서 맞붙는다
 *
 *  세 자세의 맞물림:  강공 > 견제 > 수비 > 강공
 *    이긴 쪽 : 자세의 힘(강공 30 · 견제 24 · 수비 22) × 무력 배율 × (0.85~1.15)
 *    진 쪽   : 5 × 무력 배율          비기면 서로 11 × 무력 배율
 *    무력 배율 = ((제 무력+10) / (상대 무력+10))^1.4  — 무력 차가 크면 몇 합 안에 끝난다
 *  체력 100, 다섯 합. 쓰러뜨리면 KO. 다섯 합 뒤 체력이 15 이상 앞서면 이기고, 아니면 승부 없음.
 *  지력은 «읽는 눈» — 다음 합 전에 상대의 기색이 보인다(지력이 높을수록 자주).
 *  다만 꾀 많은 상대는 기색을 꾸민다(상대 지력이 높을수록 거짓 기색).
 *  필살기 — 이름난 장수(js/duel_moves.js DUEL_HEROES)는 합마다 기세가 오르고(이긴 합 40 · 진 합 30 · 비긴 합 25),
 *  기세가 차면 한 판에 한 번 필살기를 쓴다: 한 번에 크게 치고(40 × 무력 배율), 맞는 쪽은 받아치지 못한다.
 *  쓰면 그 장수의 먹 펜화 키 프레임 셋(준비 · 일격 · 잔상)이 낮은 프레임으로 순식간에 지나간다 — 그것으로 끝.
 *  (2026-12-16 사용자 지시: 수 이름 · 갈래 · 대사 같은 RPG 식 설정 없이, 삼국지 6 의 일기토 필살기 연출처럼)
 *  Duel.fight(a, d, { player }) → { winner, loser, ko, fled }  (승부 없음이면 winner · loser 가 null)
 *  플레이어가 끼면 전장 위에서 두 장수가 대열 앞으로 나와 맞서고(장수 그림을 앞에 세우지 않는다), 아래 판에서 자세를 고른다.
 *  플레이어가 끼지 않으면 셈만 한다.
 * ====================================================================== */
const Duel = (() => {
  const ST = {
    atk: { nm: '강공', key: '1', desc: '견제를 꺾는다 · 수비에 막힌다', pow: 30 },
    fei: { nm: '견제', key: '2', desc: '수비를 흔든다 · 강공에 꺾인다', pow: 24 },
    grd: { nm: '수비', key: '3', desc: '강공을 받아친다 · 견제에 흔들린다', pow: 22 },
  };
  const KS = ['atk', 'fei', 'grd'];
  const BEATS = { atk: 'fei', fei: 'grd', grd: 'atk' };
  const TELL = {
    atk: ['칼을 높이 치켜든다 — 크게 내려칠 기세다', '말 배를 걷어차며 단숨에 거리를 좁힌다', '이를 악물고 어깨에 힘을 싣는다'],
    fei: ['창끝이 가볍게 흔들린다 — 떠보려는 수다', '몸을 옆으로 틀며 틈을 엿본다', '말머리를 이리저리 돌리며 간을 본다'],
    grd: ['고삐를 당기고 자세를 낮춘다 — 받아칠 셈이다', '무기를 몸 앞에 세우고 숨을 고른다', '말을 세운 채 이쪽이 먼저 오기를 기다린다'],
  };
  const MAX = 5, WIN_GAP = 15;
  const KI_GAIN = { win: 40, lose: 30, tie: 25 };
  const SP_POW = 40;
  const moveOf = u => (typeof DUEL_HEROES !== 'undefined' && u && DUEL_HEROES[u.name]) || null;   // 그림 열쇠(필살기가 있으면)
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const ratio = (p, q) => Math.pow((p.war + 10) / (q.war + 10), 1.4);
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const sfx = (f, ...a) => { if (typeof Sfx !== 'undefined' && Sfx[f]) Sfx[f](...a); };

  /* 한 합의 셈 — 두 자세 → 서로 받는 피해 */
  function exchange(p, q, sp, sq) {
    const rp = ratio(p, q), rq = ratio(q, p);
    let dp = 0, dq = 0, crit = null;                    // dp: p 가 받는 피해
    if (sp === sq) { dp = 11 * rq * rnd(.85, 1.15); dq = 11 * rp * rnd(.85, 1.15); }
    else if (BEATS[sp] === sq) {
      dq = ST[sp].pow * rp * rnd(.85, 1.15); dp = 5 * rq;
      if (sp === 'atk' && Math.random() < clamp(.1 + (p.war - 80) / 150, .04, .24)) { dq *= 1.5; crit = p; }
    } else {
      dp = ST[sq].pow * rq * rnd(.85, 1.15); dq = 5 * rp;
      if (sq === 'atk' && Math.random() < clamp(.1 + (q.war - 80) / 150, .04, .24)) { dp *= 1.5; crit = q; }
    }
    return { dp: Math.round(dp), dq: Math.round(dq), crit };
  }

  /* 필살기가 낀 한 합 — 쓴 쪽은 한 번에 크게 치고, 맞는 쪽은 받아치지 못한다. 둘 다 쓰면 둘 다 맞는다 */
  function special(p, q, sp, sq) {
    const hit = (me, foe) => SP_POW * ratio(me, foe) * rnd(.9, 1.1);
    return { dp: Math.round(sq === 'sp' ? hit(q, p) : 0), dq: Math.round(sp === 'sp' ? hit(p, q) : 0), crit: null };
  }
  const round = (p, q, sp, sq) => (sp === 'sp' || sq === 'sp') ? special(p, q, sp, sq) : exchange(p, q, sp, sq);
  /* 기세 — 이름난 장수만. 이긴 합 · 진 합 · 비긴 합 */
  function gainKi(ki, side, won, lost) {
    if (ki[side] == null || ki[side] < 0) return;
    ki[side] = Math.min(100, ki[side] + (won ? KI_GAIN.win : lost ? KI_GAIN.lose : KI_GAIN.tie));
  }
  /* 컴퓨터가 필살기를 쓰나 — 기세가 찼으면 대개 쓰고, 몰렸거나 끝낼 수 있으면 반드시 */
  const aiSpecial = (hpMe, hpFoe) => hpMe < 45 || hpFoe < 40 || Math.random() < .55;

  /* 컴퓨터의 자세 — 힘이 세면 강공을, 몰리면 수비를. 같은 자세를 거듭 쓰는 상대는 받아친다 */
  function aiStance(me, foe, hpMe, hist) {
    const r = ratio(me, foe);
    const w = { atk: 1 + (r - 1) * .9 + (hpMe > 60 ? .15 : 0), fei: 1, grd: 1 + (hpMe < 40 ? .45 : 0) + (r < .9 ? .25 : 0) };
    const n = hist.length;
    if (n >= 2 && hist[n - 1] === hist[n - 2] && BEATS[hist[n - 1]] && Math.random() < .3 + me.int / 250) {
      const counter = KS.find(k => BEATS[k] === hist[n - 1]);
      return counter;
    }
    let s = KS.reduce((t, k) => t + Math.max(.1, w[k]), 0) * Math.random();
    for (const k of KS) { s -= Math.max(.1, w[k]); if (s <= 0) return k; }
    return 'fei';
  }
  /* 기색 — 읽는 쪽 지력이 높을수록 자주 보이고, 꾸미는 쪽 지력이 높을수록 거짓이 섞인다 */
  function tellOf(reader, foe, real) {
    if (Math.random() > clamp((reader.int - 30) / 100 + .15, .15, .75)) return null;
    const honest = Math.random() < clamp(.82 + (reader.int - foe.int) / 120, .5, .95);
    const k = honest ? real : pick(KS.filter(x => x !== real));
    return { k, text: pick(TELL[k]) };
  }

  /* ── 셈만 — 컴퓨터끼리 ─────────────────────────────────────────── */
  function auto(a, d) {
    const hp = { a: 100, d: 100 }, hist = { a: [], d: [] };
    const ki = { a: moveOf(a) ? 0 : null, d: moveOf(d) ? 0 : null };
    for (let i = 0; i < MAX; i++) {
      let sa = aiStance(a, d, hp.a, hist.d), sd = aiStance(d, a, hp.d, hist.a);
      if (ki.a >= 100 && aiSpecial(hp.a, hp.d)) sa = 'sp';
      if (ki.d >= 100 && aiSpecial(hp.d, hp.a)) sd = 'sp';
      hist.a.push(sa); hist.d.push(sd);
      const r = round(a, d, sa, sd);
      if (sa === 'sp') ki.a = -1; if (sd === 'sp') ki.d = -1;
      hp.a -= r.dp; hp.d -= r.dq;
      gainKi(ki, 'a', r.dq > r.dp, r.dp > r.dq); gainKi(ki, 'd', r.dp > r.dq, r.dq > r.dp);
      if (hp.a <= 0 || hp.d <= 0) {
        const aWin = hp.a > hp.d;
        return { winner: aWin ? a : d, loser: aWin ? d : a, ko: true, fled: false, hp };
      }
      for (const [me, foe, k] of [[a, d, 'a'], [d, a, 'd']]) {
        if (hp[k] < 22 && hp[k] < (k === 'a' ? hp.d : hp.a) - 30 && Math.random() < .35 - me.war / 500)
          return { winner: foe, loser: me, ko: false, fled: true, hp };
      }
    }
    if (Math.abs(hp.a - hp.d) < WIN_GAP) return { winner: null, loser: null, ko: false, fled: false, hp };
    const aWin = hp.a > hp.d;
    return { winner: aWin ? a : d, loser: aWin ? d : a, ko: false, fled: false, hp };
  }

  /* ── 화면 — 전장 위에서 (그림을 앞에 세우지 않는다) ─────────────────
   *  두 부대에서 장수가 대열 앞으로 나와 맞서고(js/battle_field.js duel*), 아래에 낮은 판 하나:
   *  양쪽 이름 · 무력 · 기력 막대, 가운데 «제N합», 기색 한 줄, 자세 단추 넷 */
  const SCOL = { atk: '#f39a74', fei: '#f3d27a', grd: '#9cc4f0', sp: '#e8c27a' };
  function panel(L, R, cols, mL, mR) {
    const el = document.createElement('div');
    el.id = 'duelbar'; el.className = 'panel' + (mL ? ' has-sp' : '');
    const side = (u, cls, m) => `<div class="fx ${cls}" style="--clan:${cols[u.side] || '#c9a860'}"><b>${u.name}</b>` +
      `<small>무력 <i>${u.war}</i> · 지력 <i>${u.int}</i></small><em class="hp">100</em><s><u></u><q></q></s>` +
      (m ? `<p class="ki"><span>기세</span><i><u></u></i></p>` : '') + `</div>`;
    const sp = mL ? `<button class="ds sp" data-k="sp" style="--c:${SCOL.sp}" disabled><b>필살기</b><small>기세가 차면 한 번 · 받아치지 못한다</small>${UI.TOUCH ? '' : '<kbd>4</kbd>'}</button>` : '';
    el.innerHTML =
      `<div class="dh">${side(L, 'L', mL)}<div class="rd"><small>一騎討</small><b>제1합</b></div>${side(R, 'R', mR)}</div>` +
      `<div class="tell"></div>` +
      `<div class="dact">${KS.map(k => `<button class="ds ${k}" data-k="${k}" style="--c:${SCOL[k]}"><b>${ST[k].nm}</b><small>${ST[k].desc}</small>${UI.TOUCH ? '' : `<kbd>${ST[k].key}</kbd>`}</button>`).join('')}` +
      sp + `<button class="ds run" data-k="run"><b>물러난다</b><small>지고 물러난다</small>${UI.TOUCH ? '' : '<kbd>Esc</kbd>'}</button></div>`;
    const host = UI.$('#warscreen') || UI.$('#center') || document.body;
    host.appendChild(el); host.classList.add('duel');
    requestAnimationFrame(() => el.classList.add('on'));
    return el;
  }
  function setHp(el, s, hp) {
    const f = el.querySelector(`.fx.${s}`), v = clamp(Math.round(hp), 0, 100);
    f.querySelector('u').style.width = v + '%';
    f.querySelector('.hp').textContent = v;
    f.classList.toggle('low', v <= 30);
    setTimeout(() => { f.querySelector('q').style.width = v + '%'; }, 420);
  }
  /* 기세 막대 — 차면 빛나고, 쓰고 나면 꺼진다(-1) */
  function setKi(el, s, v) {
    const k = el.querySelector(`.fx.${s} .ki`); if (!k || v == null) return;
    k.querySelector('u').style.width = (v < 0 ? 0 : v) + '%';
    k.classList.toggle('full', v >= 100); k.classList.toggle('spent', v < 0);
    if (s === 'L') { const b = el.querySelector('.ds.sp'); if (b) b.disabled = !(v >= 100); }
  }
  const line = (el, html) => { el.querySelector('.tell').innerHTML = html; };

  async function choose(el, me, foe, tell, canSp) {
    line(el, tell && tell.raw ? tell.raw : `<span class="eye">읽는 눈 · 지력 ${me.int}</span>` + (tell ? `${foe.name} — ${tell.text}` : `${foe.name}의 속을 알 수 없다`));
    el.querySelectorAll('.ds').forEach(b => b.classList.remove('picked'));
    el.classList.add('ask');
    while (true) {
      const ev = await UI.nextInput();
      let k = null;
      if (ev.t === 'key') k = { 1: 'atk', 2: 'fei', 3: 'grd', 4: 'sp', Escape: 'run' }[ev.k] || null;
      else if (ev.t === 'click' && ev.target && ev.target.closest) { const b = ev.target.closest('#duelbar [data-k]'); if (b) k = b.dataset.k; }
      if (!k || (k === 'sp' && !canSp)) continue;
      el.classList.remove('ask');
      const b = el.querySelector(`.ds[data-k="${k}"]`); if (b) b.classList.add('picked');
      if (typeof Sfx !== 'undefined') Sfx.tick();
      return k;
    }
  }

  /* ── 필살기 컷인 — 그 장수의 먹 펜화 키 프레임 셋(준비 · 일격 · 잔상)이 낮은 프레임으로 순식간에 지나간다 ──
   *  그림: assets/art/duel/<KEY>_1 · _2 · _3.webp (PAINT.duel). 모든 장은 «오른쪽으로 친다» — 상대(R)의 컷인은 뒤집어 왼쪽으로.
   *  글자 · 수 이름 없음. 그림이 아직 없는 장수는 컷인 없이 친다. 누르면 건너뛴다 */
  const FRAMES = [[1, 560], [2, 420], [3, 300]];          // [장, 머무는 ms]
  async function cutin(u, key, side) {
    const P = typeof PAINT !== 'undefined' && PAINT.duel || {};
    const fr = FRAMES.filter(([n]) => P[`${key}_${n}`]);
    if (!fr.length) return;
    const host = UI.$('#warscreen') || document.body;
    const el = document.createElement('div');
    el.className = `duelcut ${side}`;
    el.innerHTML = `<div class="band">${fr.map(([n]) => `<img class="f${n}" alt="" src="${P[`${key}_${n}`]}">`).join('')}</div>`;
    host.appendChild(el); host.classList.add('cutting');
    const imgs = [...el.querySelectorAll('img')];
    await Promise.race([Promise.all(imgs.map(i => i.complete ? 1 : new Promise(r => { i.onload = i.onerror = r; }))), sleep(700)]);
    let skipped = false, wake = null;
    const go = () => { skipped = true; if (wake) wake(); };
    const onKey = e => { if (!['F5', 'F12'].includes(e.key) && !e.metaKey && !e.ctrlKey) go(); };
    el.addEventListener('pointerdown', go); window.addEventListener('keydown', onKey, true);
    const wait = ms => new Promise(r => { wake = r; setTimeout(r, ms); });
    sfx('swish', 0); sfx('drum', 0, 1.2);
    el.classList.add('on');
    for (let i = 0; i < fr.length && !skipped; i++) {
      imgs.forEach((im, k) => im.classList.toggle('cur', k === i));
      if (fr[i][0] === 2) { sfx('clash', 0, 3, 1); el.classList.add('hit'); setTimeout(() => el.classList.remove('hit'), 90); }
      await wait(fr[i][1]);
    }
    el.removeEventListener('pointerdown', go); window.removeEventListener('keydown', onKey, true);
    el.classList.add('off'); host.classList.remove('cutting');
    await sleep(160);
    el.remove();
  }

  async function show(a, d, player, cols, field) {
    const L = a.side === player ? a : d, R = L === a ? d : a;
    const F = field && typeof BattleField !== 'undefined' ? BattleField : null;
    const mL = moveOf(L), mR = moveOf(R);
    const el = panel(L, R, cols || {}, mL, mR);
    const hp = { L: 100, R: 100 }, hist = { L: [], R: [] };
    const ki = { L: mL ? 0 : null, R: mR ? 0 : null };
    const toA = (dl, dr) => ({ dA: a === L ? dl : dr, dD: d === L ? dl : dr });
    const tag = s => s === 'sp' ? '필살기' : ST[s].nm;
    sfx('drum', 0, 1.2); sfx('drum', .3, 1); sfx('roar', .2, 1.4, .7);
    line(el, `<b class="hy">${L.name}</b>　대　<b class="hy">${R.name}</b> — 진 앞에서 맞선다`);
    if (F) await F.duelOpen(a, d); else await sleep(700);
    let res = null;
    for (let i = 0; i < MAX && !res; i++) {
      el.querySelector('.rd b').textContent = `제${i + 1}합`;
      let sR = aiStance(R, L, hp.R, hist.L);
      if (ki.R >= 100 && aiSpecial(hp.R, hp.L)) sR = 'sp';
      const tell = sR === 'sp' ? (Math.random() < clamp(.35 + L.int / 200, .35, .85) ? { text: '눈빛이 달라졌다 — 크게 노린다' } : null)
        : tellOf(L, R, sR);
      const sL = await choose(el, L, R, tell, ki.L >= 100);
      if (sL === 'run') {
        line(el, `${L.name}, 말머리를 돌린다`);
        if (F) await F.duelClose(a, d, L, false, true); else await sleep(700);
        res = { winner: R, loser: L, ko: false, fled: true };
        break;
      }
      hist.L.push(sL); hist.R.push(sR);
      const spL = sL === 'sp', spR = sR === 'sp';
      if (spL) { ki.L = -1; setKi(el, 'L', -1); }
      if (spR) { ki.R = -1; setKi(el, 'R', -1); }
      if (spL || spR) {                                 // 컷인 — 판을 잠시 가린다
        el.classList.add('hush');
        if (spL) await cutin(L, mL, 'L');
        if (spR) await cutin(R, mR, 'R');
        el.classList.remove('hush');
      }
      line(el, `<b style="color:${SCOL[sL]}">${L.name} · ${tag(sL)}</b>　대　<b style="color:${SCOL[sR]}">${R.name} · ${tag(sR)}</b>`);
      if (F) { F.duelTag(L, tag(sL), SCOL[sL]); F.duelTag(R, tag(sR), SCOL[sR]); }
      await sleep(spL || spR ? 300 : 550);
      const r = round(L, R, sL, sR);
      const sp = spL || spR;
      const lw = sp ? r.dq > r.dp : BEATS[sL] === sR, rw = sp ? r.dp > r.dq : BEATS[sR] === sL, win = lw ? L : rw ? R : null;
      if (F) await F.duelClash(a, d, Object.assign({ win: win === a ? 'a' : win === d ? 'd' : null, crit: !!r.crit || spL || spR }, toA(r.dp, r.dq)));
      else { sfx('clash', 0, 3, 1); await sleep(600); }
      hp.L -= r.dp; hp.R -= r.dq;
      setHp(el, 'L', hp.L); setHp(el, 'R', hp.R);
      gainKi(ki, 'L', r.dq > r.dp, r.dp > r.dq); gainKi(ki, 'R', r.dp > r.dq, r.dq > r.dp);
      setKi(el, 'L', ki.L); setKi(el, 'R', ki.R);
      line(el, spL && spR ? `<b class="crit">필살기</b>　둘이 동시에 크게 친다`
        : spL ? `<b class="crit">필살기</b>　${L.name}의 일격 — ${R.name}은(는) 받아치지 못했다`
        : spR ? `<b class="crit">필살기</b>　${R.name}의 일격 — ${L.name}은(는) 받아치지 못했다`
        : (r.crit ? '<b class="crit">일격!</b>　' : '') + (lw ? `${L.name}의 ${ST[sL].nm} — ${R.name}의 ${ST[sR].nm}을(를) 꺾었다`
        : rw ? `${R.name}의 ${ST[sR].nm} — ${L.name}의 ${ST[sL].nm}을(를) 꺾었다` : `둘 다 ${ST[sL].nm} — 칼끝이 맞부딪친다`));
      await sleep(sp ? 1000 : 700);
      if (hp.L <= 0 || hp.R <= 0) {
        const lWin = hp.L > hp.R, W = lWin ? L : R, X = lWin ? R : L;
        line(el, `<b class="hy">${W.name}</b>, ${X.name}을(를) 쓰러뜨리다!`);
        sfx('gong', .3);
        if (F) await F.duelClose(a, d, X, true); else await sleep(900);
        res = { winner: W, loser: X, ko: true, fled: false };
        break;
      }
      if (hp.R < 22 && hp.R < hp.L - 30 && Math.random() < .35 - R.war / 500) {     // 몰린 상대는 달아나기도 한다
        line(el, `${R.name}, 말머리를 돌려 달아난다`);
        if (F) await F.duelClose(a, d, R, false, true); else await sleep(800);
        res = { winner: L, loser: R, ko: false, fled: true };
      }
    }
    if (!res) {
      const gap = hp.L - hp.R;
      if (Math.abs(gap) < WIN_GAP) { line(el, '다섯 합 — 승부를 가리지 못했다'); res = { winner: null, loser: null, ko: false, fled: false }; }
      else {
        const W = gap > 0 ? L : R, X = gap > 0 ? R : L;
        line(el, `<b class="hy">${W.name}</b>, ${X.name}을(를) 밀어붙이다`);
        res = { winner: W, loser: X, ko: false, fled: false };
      }
      sfx('gong', 0);
      if (F) await F.duelClose(a, d, null, false); 
      await sleep(1100);
    } else await sleep(500);
    el.classList.remove('on');
    if (el.parentNode) el.parentNode.classList.remove('duel');
    await sleep(250);
    el.remove();
    return res;
  }

  async function fight(a, d, opt = {}) {
    const p = opt.player;
    if (p && (a.side === p || d.side === p) && typeof document !== 'undefined') return show(a, d, p, opt.colors, opt.field);
    const r = auto(a, d);
    return { winner: r.winner, loser: r.loser, ko: r.ko, fled: r.fled };
  }

  return { fight, auto, exchange, special, cutin, ST };
})();
