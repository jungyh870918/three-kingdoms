/* =========================================================================
 *  성 안(城內) — 도시에 «들어가» 보는 화면
 *
 *  도시 카드의 «성 안» 을 누르면 지도 자리에 그 도시의 성 안 그림이 깔린다.
 *  관아 · 병영 · 저자 · 창고 … 건물을 누르면 거기에 맞는 명령이 열린다
 *  (병영 → 군사 · 징병, 저자 → 상인, 성벽 → 개발 · 축성 …). 레일 · 숫자키도 그대로 된다.
 *  한 번 들어가면 «지도로» 를 누를 때까지 도시마다 성 안에서 명령한다.
 *
 *  건물 이름패에는 그 자리의 수치(병사 · 훈련, 군량, 상업 …)와 이번 달 거기서 일한
 *  무장의 얼굴이 붙는다(game.js 가 명령마다 st.gens[n].did 를 적는다).
 *  건물을 누르면 그 자리 사람(교관 · 석공 · 상인 · 백성 …)이 초상과 함께 형편을 아뢴 뒤 명령이 열린다(VOICE).
 *
 *  그림 · 누를 자리: assets/art/city/<KIND>.webp + _meta.json (손으로 잡은 다각형, 그림 좌표)
 *    → js/artmap.js PAINT.city · PAINT.cityMeta. 그리는 법은 art/factory/build_bfl_city.py
 *  성은 땅마다 셋 — 평야성(PLAIN) · 강변성(RIVER, 물문 · 강둑 · 나루) · 산성(MOUNT, 계단 단 · 계곡).
 *    그림에 없는 자리는 _meta 에서 빠지고(이름패도 안 뜬다), 그 명령은 레일로 그대로 한다.
 *    _meta 자리에 nm · han 이 있으면 그 성에서만 이름을 바꾼다(강변성의 성문 → 물문 …).
 * ========================================================================= */
const CityView = (() => {
  const $ = s => document.querySelector(s);

  /* 자리 → 이름 · 명령(0~9) · 미리 고를 항목 · 이름패 아래 한 줄 */
  const PLACES = {
    gwanah:      { nm: '관아', han: '官衙', cmd: 2, line: (c, n) => `태수 ${c.governor || '－'} · 장수 ${n}` },
    byeongyeong: { nm: '병영', han: '兵營', cmd: 1, item: '징병', line: c => `병사 ${f(c.troops)} · 훈련 ${c.train}` },
    changgo:     { nm: '창고', han: '倉庫', cmd: 1, item: '수송', line: c => `군량 ${f(c.rice)}` },
    mangru:      { nm: '고루', han: '鼓樓', cmd: 4, line: () => '천하의 형편' },
    gongbang:    { nm: '공방', han: '工房', cmd: 5, item: '기술', line: c => `기술 ${c.tech}` },
    julu:        { nm: '주루', han: '酒樓', cmd: 2, item: '탐색', line: () => '숨은 인재를 찾는다' },
    sijang:      { nm: '저자', han: '市', cmd: 7, line: c => `상업 ${c.comm} · 금 ${f(c.gold)}` },
    minga:       { nm: '민가', han: '民家', cmd: 5, item: '순찰', line: c => `인구 ${f(c.pop)} · 민충 ${c.loyal}` },
    seongmun:    { nm: '성문', han: '城門', cmd: 1, item: '출병', line: () => '출병 · 이웃 땅으로' },
    seongbyeok:  { nm: '성벽', han: '城壁', cmd: 5, item: '축성', line: c => `성벽 ${c.wall}` },
    haeja:       { nm: '해자', han: '垓字', cmd: 5, item: '치수', line: c => `치수 ${c.flood}` },
    yeokcham:    { nm: '역참', han: '驛站', cmd: 3, line: () => '사신을 보낸다' },
    deulyeok:    { nm: '들녘', han: '田野', cmd: 5, item: '개간', line: c => `농업 ${c.agri}` },
  };
  /* 그 자리 사람의 한마디 — 건물을 누르면 거기서 일하는 사람이 초상과 함께 형편을 아뢴다(UI.voice).
   *  수치(0~100)는 80 이상 넉넉(上) · 50~79 보통(中) · 50 아래 모자람(下). 창고는 군량이 몇 달 가는지로.
   *  한 달에 자리마다 한 번만 — 같은 달 다시 누르면 바로 명령으로. 초상: assets/art/portraits/<사람>.webp */
  const grade = v => v >= 80 ? 2 : v >= 50 ? 1 : 0;
  const VOICE = {
    byeongyeong: { who: '교관', lab: '훈련', v: c => c.train, say: [
      '훈련이 부족합니다. 창 쥐는 법도 서툰 자가 태반이라, 이대로 싸움터에 내보내면 쉽게 무너집니다.',
      '훈련은 그럭저럭입니다. 조금만 더 다그치면 제법 쓸 만한 군사가 되겠습니다.',
      '군사들의 손발이 척척 맞습니다. 명만 내리시면 언제든 나아가겠습니다.'],
      more: c => c.troops < 5000 ? ' 다만 머릿수가 모자랍니다 — 징병이 필요합니다.' : '' },
    seongbyeok: { who: '석공', lab: '성벽', v: c => c.wall, say: [
      '증축이 필요합니다. 벽이 낮고 곳곳이 허물어져, 적이 사다리만 걸쳐도 넘어오겠습니다.',
      '성벽은 버틸 만합니다만, 큰 군세가 몰려오면 장담하기 어렵습니다. 조금 더 쌓아 두시지요.',
      '성벽이 높고 단단합니다. 웬만한 군세로는 어림도 없습니다.'] },
    sijang: { who: '상인', lab: '상업', v: c => c.comm, say: [
      '개발이 필요합니다. 길이 험하고 장이 작아 손님이 통 없습니다. 이래서야 세금 낼 돈도 안 모입니다.',
      '장사는 그럭저럭 됩니다. 길을 조금만 더 닦아 주시면 사람이 더 모일 겁니다.',
      '장이 북적입니다! 먼 곳 상인들까지 몰려와 돈이 잘 돕니다.'] },
    minga: { who: '백성', lab: '민충', v: c => c.loyal, say: [
      '민심이 흉흉합니다. 다들 떠날 궁리만 하고 있어요. 돌봐 주시지 않으면 무슨 일이 날지 모릅니다.',
      '그럭저럭 살 만합니다. 그래도 살림이 빠듯하다는 말이 돕니다.',
      '다들 편히 삽니다. 아이 울음소리가 늘었어요.'] },
    haeja: { who: '둑지기', lab: '치수', v: c => c.flood, say: [
      '둑이 약합니다. 큰물 한 번이면 터져서 논밭이 다 잠기겠습니다. 치수가 급합니다.',
      '둑은 버티고 있습니다만, 여름 장마가 걱정입니다. 손봐 두시지요.',
      '둑이 튼튼합니다. 큰물이 와도 끄떡없겠습니다.'] },
    deulyeok: { who: '농부', lab: '농업', v: c => c.agri, say: [
      '땅이 메말랐습니다. 묵은 밭이 많아 거둘 게 없어요. 개간이 필요합니다.',
      '농사는 그럭저럭입니다. 밭을 조금 더 일구면 소출이 늘겠습니다.',
      '들녘이 누렇게 물들었습니다. 올해는 풍년이겠습니다.'] },
    gongbang: { who: '대장장이', lab: '기술', v: c => c.tech, say: [
      '연장이 낡고 솜씨 좋은 장인이 없습니다. 기술을 길러 주셔야 쓸 만한 병기가 나옵니다.',
      '쓸 만한 물건은 나옵니다. 조금만 더 밀어 주시면 더 좋은 병기를 내겠습니다.',
      '화덕 불이 꺼질 날이 없습니다. 어디 내놓아도 빠지지 않는 병기를 만들고 있습니다.'] },
    changgo: { who: '곳간지기', lab: '군량', v: c => months(c), cut: [6, 12], unit: '달', say: [
      '곳간이 비어 갑니다. 이대로면 {m}달도 못 버팁니다. 군량을 들이셔야 합니다.',
      '군량은 {m}달쯤 버틸 만큼 있습니다. 넉넉하다고는 못 하겠습니다.',
      '곳간이 그득합니다. 한 해는 너끈히 먹입니다.'] },
  };
  /* 군량이 몇 달 가는가 — game.js 달마다 먹는 양(병사 /20 + 백성 /1500)으로 */
  const months = c => { const eat = Math.floor(c.troops / 20) + Math.floor(c.pop / 1500); return eat > 0 ? Math.floor(c.rice / eat) : 99; };
  const heard = new Set();
  async function voiceOf(k) {
    const vo = VOICE[k], c = st && st.cities[cid];
    if (!vo || !c || typeof UI === 'undefined' || !UI.voice) return;
    const src = UI.paintedFace(vo.who);
    if (!src) return;                                    // 초상이 없으면 말없이 명령으로
    const id = `${st.year}.${st.month}.${cid}.${k}`;
    if (heard.has(id)) return;
    heard.add(id);
    const v = vo.v(c), g = vo.cut ? (v >= vo.cut[1] ? 2 : v >= vo.cut[0] ? 1 : 0) : grade(v);
    const text = vo.say[g].replace('{m}', v) + (vo.more ? vo.more(c) : '');
    const nm = (meta.places[k] && meta.places[k].nm) || PLACES[k].nm;
    const val = vo.unit ? `${f(c.rice)} · ${v >= 99 ? '넉넉' : `약 ${v}${vo.unit}`}` : v;
    el.classList.add('cv-voice');                       // 말하는 동안 이름패는 걷는다(대화창 뒤로 비치지 않게)
    try { await UI.voice(vo.who, text, `${nm} · ${vo.lab} ${val}`, src); } finally { el.classList.remove('cv-voice'); }
  }
  const CMD_NM = ['휴양', '군사', '인사', '외교', '정보', '개발', '계략', '상인', '특별', '기능'];
  /* 성의 생김 — 도시의 땅(t)에 따라. 그림이 아직 없는 땅은 평야성으로 */
  const KIND_OF = { p: 'PLAIN', w: 'RIVER', s: 'MOUNT' };
  const ZOOM = 1.1;                  // 화면보다 이만큼 크게 깔아 끌어 훑는다

  const f = v => (typeof UI !== 'undefined' ? UI.fmt(v) : v);
  let el = null, imgEl = null, svg = null, tagBox = null, headEl = null;
  let on = false, shown = false, suspended = false;
  let st = null, cid = null, kind = null, meta = null, keys = [];
  let sc = 1, px = 0, py = 0, focus = -1, hot = null;
  const lastPan = {};                // 그림마다 마지막으로 본 자리

  function available() {
    return typeof PAINT !== 'undefined' && PAINT.city && PAINT.city.PLAIN && PAINT.cityMeta && PAINT.cityMeta.PLAIN;
  }
  /* 도시 카드에 «성 안» 단추가 처음 뜰 때 그림을 미리 받아 둔다 (2560×1440 · 0.8MB) */
  const pre = {};
  function preload(id) {
    if (!available()) return;
    const k = kindOf(id);
    if (!pre[k]) { pre[k] = new Image(); pre[k].decoding = 'async'; pre[k].src = PAINT.city[k]; }
  }
  function kindOf(id) {
    const d = CITIES[id - 1], k = KIND_OF[d && d.t] || 'PLAIN';
    return PAINT.city[k] && PAINT.cityMeta[k] ? k : 'PLAIN';
  }

  function build() {
    if (el) return;
    el = document.createElement('div');
    el.id = 'cityview';
    el.className = 'hidden';
    el.innerHTML = `<div class="cv-art"><img alt="" draggable="false"></div>
      <svg class="cv-hot" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="none"></svg>
      <div class="cv-tags"></div><div class="cv-tint"></div>
      <div class="cv-head card"></div>`;
    $('#mapwrap').after(el);
    imgEl = el.querySelector('img'); svg = el.querySelector('.cv-hot');
    tagBox = el.querySelector('.cv-tags'); headEl = el.querySelector('.cv-head');
    /* 마우스를 올린 건물을 밝힌다 (끄는 중이 아닐 때) */
    el.addEventListener('mousemove', e => {
      if (UI.TOUCH || e.buttons) return;
      const p = UI.toStage(e.clientX, e.clientY);
      setHot(placeAt(p.x, p.y));
    });
    el.addEventListener('mouseleave', () => { if (!UI.TOUCH) setHot(null); });
    window.addEventListener('stagesize', () => { if (shown) layout(); });
  }

  /* ── 그림 깔기 · 끌기 ─────────────────────────────────────────── */
  function viewSize() { return { w: el.clientWidth, h: el.clientHeight }; }
  /* 오른쪽 명령 레일이 가리는 폭 — 처음 자리는 그 왼쪽 가운데에 그림 한가운데가 오게 */
  const railW = () => { const b = $('#cmdbar'); return b && !b.classList.contains('gone') ? b.offsetWidth + 18 : 0; };
  function clamp() {
    const v = viewSize();
    px = Math.min(0, Math.max(v.w - meta.w * sc, px));
    py = Math.min(0, Math.max(v.h - meta.h * sc, py));
  }
  function layout() {
    const v = viewSize();
    /* 폰 가로는 키가 낮아 더 당기지 않는다(그래도 위아래로 민다) */
    sc = Math.max(v.w / meta.w, v.h / meta.h) * (UI.view.phone ? 1 : ZOOM);
    const lp = lastPan[kind];
    if (lp) { px = -lp.u * meta.w * sc; py = -lp.v * meta.h * sc; }
    else { px = (v.w - railW()) / 2 - meta.w * sc / 2; py = -(meta.top || 0) * sc; }   /* 처음엔 관아 지붕부터 */
    clamp(); place();
  }
  function place() {
    const W = meta.w * sc, H = meta.h * sc;
    const box = el.querySelector('.cv-art');
    box.style.transform = `translate(${px}px,${py}px)`;
    box.style.width = W + 'px'; box.style.height = H + 'px';
    svg.style.transform = `translate(${px}px,${py}px)`;
    svg.style.width = W + 'px'; svg.style.height = H + 'px';
    tagBox.querySelectorAll('.cv-tag').forEach(t => {
      const p = meta.places[t.dataset.k];
      t.style.transform = `translate(${px + p.tag[0] * sc}px,${py + p.tag[1] * sc}px) translate(-50%,-50%)`;
    });
    lastPan[kind] = { u: -px / W, v: -py / H };
  }
  function pan(dx, dy) { if (!shown) return; px += dx; py += dy; clamp(); place(); }
  /* 이 화면이 끌기를 받는가 — 머리판 · 단추 · 이름패 위에서 끌어도 그림을 민다 */
  function owns(t) { return !!(shown && t && t.closest && t.closest('#cityview') && !t.closest('.cv-head, .cv-close')); }

  /* ── 누른 자리 찾기 ───────────────────────────────────────────── */
  function inPoly(x, y, P) {
    let c = false;
    for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
      const [xi, yi] = P[i], [xj, yj] = P[j];
      if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c;
    }
    return c;
  }
  const area = P => Math.abs(P.reduce((s, [x, y], i) => { const [u, v] = P[(i + 1) % P.length]; return s + x * v - u * y; }, 0)) / 2;
  /* 스테이지 좌표 → 자리 이름. 겹치면 작은 쪽(더 구체적인 건물) */
  function placeAt(sx, sy) {
    const x = (sx - el.offsetLeft - px) / sc, y = (sy - el.offsetTop - py) / sc;
    let best = null, ba = Infinity;
    for (const k of keys) for (const P of meta.places[k].poly) {
      if (inPoly(x, y, P)) { const a = area(P); if (a < ba) { ba = a; best = k; } }
    }
    return best;
  }

  /* ── 이름패 · 머리판 ──────────────────────────────────────────── */
  function workers(k) {
    const c = st.cities[cid];
    return (c.gens || []).filter(n => st.gens[n] && st.gens[n].did === k);
  }
  function tagHtml(k) {
    const d = PLACES[k], mp = meta.places[k], c = st.cities[cid];
    const who = workers(k);
    const lead = k === 'gwanah' && c.governor ? [c.governor] : [];
    const faces = [...lead, ...who.filter(n => !lead.includes(n))];
    const shownFaces = faces.slice(0, 3).map(n => UI.faceSlot(n, false, 'cvf')).join('') +
      (faces.length > 3 ? `<em class="more">+${faces.length - 3}</em>` : '');
    const go = CMD_NM[d.cmd] + (d.item ? ` · ${d.item}` : '');
    return `<div class="pl"><b>${mp.nm || d.nm}</b><small>${mp.han || d.han}</small></div>
      <div class="ln">${d.line(c, (c.gens || []).length)}</div>
      <div class="go">${UI.ico('right')}${go}</div>
      ${faces.length ? `<div class="fc">${shownFaces}</div>` : ''}`;
  }
  function headHtml() {
    const c = st.cities[cid], d = CITIES[cid - 1];
    const clan = c.clan >= 0 ? st.clans[c.clan] : null;
    const ready = (c.gens || []).filter(n => st.gens[n] && !st.gens[n].acted).length;
    return `${UI.crestOfClan(clan, 'lg')}<div class="t"><div class="nm">${d.name}<small>城內</small></div>
        <div class="mi"><span>${UI.ico('helmet')}${f(c.troops)}</span><span>${UI.ico('coin')}${f(c.gold)}</span>
        <span>${UI.ico('rice')}${f(c.rice)}</span><span>${UI.ico('heart')}${c.loyal}</span></div>
        <div class="gs">장수 ${(c.gens || []).length} · 행동 가능 <b>${ready}</b></div></div>
      <button class="cv-close" data-cvclose="1" title="지도로 (Esc)">${UI.ico('left')}<span>지도로</span></button>`;
  }
  function render() {
    const c = st.cities[cid];
    keys = Object.keys(meta.places).filter(k => PLACES[k]);
    svg.setAttribute('viewBox', `0 0 ${meta.w} ${meta.h}`);
    svg.innerHTML = keys.map(k => meta.places[k].poly.map(P =>
      `<polygon data-k="${k}" points="${P.map(p => p.join(',')).join(' ')}"/>`).join('')).join('');
    tagBox.innerHTML = keys.map(k => `<div class="cv-tag" data-k="${k}">${tagHtml(k)}</div>`).join('');
    UI.fillFaces(tagBox, 'cvf');
    headEl.innerHTML = headHtml();
    /* 계절 — 그림은 늦봄 아침. 철에 따라 빛만 살짝 바꾼다 (css #cityview[data-season]) */
    el.dataset.season = st.seasonIdx || 0;          /* 1~3월 봄 · 4~6 여름 · 7~9 가을 · 10~12 겨울 (game.js) */
    el.classList.toggle('foe', c.clan !== st.playerClan);
    setHot(null); focus = -1;
  }
  function setHot(k) {
    if (hot === k) return;
    hot = k;
    svg.querySelectorAll('polygon').forEach(p => p.classList.toggle('on', p.dataset.k === k));
    tagBox.querySelectorAll('.cv-tag').forEach(t => t.classList.toggle('on', t.dataset.k === k));
    el.classList.toggle('hovering', !!k);
  }

  /* ── 보이기 · 숨기기 ──────────────────────────────────────────── */
  function show(s, id) {
    build();
    const k = kindOf(id);
    st = s; cid = id;
    if (k !== kind) { kind = k; meta = PAINT.cityMeta[k]; imgEl.src = PAINT.city[k]; }
    el.classList.remove('hidden');
    $('#stage').classList.add('cv-on');
    shown = true; suspended = false;
    render(); layout();
  }
  function hide() {
    if (!el) return;
    el.classList.add('hidden');
    $('#stage').classList.remove('cv-on');
    shown = false;
  }
  /* 지도에서 도시를 골라야 하는 명령(출병 · 수송 · 계략 …) 동안 잠시 비킨다 */
  function suspend() { if (shown) { hide(); suspended = true; return true; } return false; }
  function resume() { if (suspended && st) { suspended = false; el.classList.remove('hidden'); $('#stage').classList.add('cv-on'); shown = true; render(); place(); } }
  function refresh() { if (shown) { render(); place(); } }

  /* ── 명령 고르기 ─────────────────────────────────────────────────
   *  → { cmd, item, place } · { map: true }(지도로 나감) · null(아무 일 없음)
   * ---------------------------------------------------------------- */
  async function open(s, id, prompt) {
    on = true;
    show(s, id);
    UI.msg(prompt, true);
    const bar = $('#cmdbar');
    bar.classList.add('live');
    const pick = k => {
      const d = PLACES[k];
      return { cmd: d.cmd, item: d.item || null, place: k };
    };
    try {
      while (true) {
        const ev = await UI.nextInput();
        if (ev.t === 'click') {
          const t = ev.target;
          if (t.closest && t.closest('[data-cvclose]')) { on = false; hide(); return { map: true }; }
          const r = t.closest && t.closest('[data-cmd]');
          if (r) { const i = +r.dataset.cmd; if (i) UI.cmdbar(i); return { cmd: i }; }
          if (t.closest && t.closest('#cityview')) {
            const tg = t.closest('.cv-tag');
            const k = tg ? tg.dataset.k : placeAt(ev.x, ev.y);
            if (!k) { setHot(null); continue; }
            if (UI.twoTap() && hot !== k) { setHot(k); focus = keys.indexOf(k); continue; }   /* 손가락: 처음엔 밝히기만 */
            await voiceOf(k);
            UI.cmdbar(PLACES[k].cmd);
            return pick(k);
          }
          continue;
        }
        const k = ev.k;
        if (/^[0-9]$/.test(k)) { const i = +k; if (i) UI.cmdbar(i); return { cmd: i }; }
        if (UI.isCancel(ev)) { on = false; hide(); return { map: true }; }
        if (['ArrowRight', 'ArrowDown', 'Tab', 'ArrowLeft', 'ArrowUp'].includes(k)) {
          const back = k === 'ArrowLeft' || k === 'ArrowUp';
          focus = focus < 0 ? (back ? keys.length - 1 : 0) : (focus + (back ? -1 : 1) + keys.length) % keys.length;
          setHot(keys[focus]);
          continue;
        }
        if (UI.isOk(ev) && hot) { const k = hot; await voiceOf(k); UI.cmdbar(PLACES[k].cmd); return pick(k); }
      }
    } finally { bar.classList.remove('live'); }
  }

  return {
    available, preload, open, hide, suspend, resume, refresh, pan, owns,
    get on() { return on; }, set on(v) { on = !!v; if (!on) hide(); },
    get shown() { return shown; },
    PLACES,
  };
})();
