/* =========================================================================
 *  이벤트 무대 고르기 — art/BIBLE.md §2
 *
 *  EVENT_STAGE (js/stages_map.js) 가 «이 사건은 어디서 벌어지는가» 를 정하고,
 *  PAINT (js/artmap.js) 에 그 그림이 승인돼 있으면 무대를 깐다.
 *    S 급  : 전용 장면 그림 PAINT.scenes[id] — 없으면 그 무대로 내려온다
 *    일반  : 재사용 무대 PAINT.stages[STAGE] (계절·밤 변주가 있으면 그것)
 *  그림이 하나도 없으면 null —  예전처럼 지도 위에서 대사가 흐른다.
 * ========================================================================= */
const Stages = (() => {
  const has = (k, id) => typeof PAINT !== 'undefined' && PAINT[k] && PAINT[k][id];

  function of(ev, st) {
    if (!ev || typeof EVENT_STAGE === 'undefined') return null;
    const row = EVENT_STAGE[ev.id];
    if (!row) return null;
    const [stage, mood, tier] = row;
    const kind = [mood === 'night' || mood === 'dusk' ? 'night' : '', mood === 'fire' ? 'fire' : '', ev.id.startsWith('an_') ? 'tone-annal' : '']
      .filter(Boolean).join(' ');
    const winter = !!(st && st.seasonIdx === 3);
    if (tier === 'S' && has('scenes', ev.id)) return { img: PAINT.scenes[ev.id], kind: kind + ' s', atmo: mood === 'fire' ? 'ember' : winter ? 'snow' : '' };
    /* 새 틀 무대(assets/art/sets) — 한 카메라 · 한 배율. 있으면 이것이 먼저다 (js/theater.js) */
    const th = theaterSpec(stage, mood, winter, kind);
    if (th) return th;
    const dress = img => ({ img, kind, stage, extras: extrasFor(stage), ...look(stage, mood, winter) });
    /* 무대 변주: STAGE_night · STAGE_snow · STAGE_fire 가 있으면 먼저 */
    for (const v of [mood, winter ? 'snow' : null]) {
      if (v && has('stages', `${stage}_${v}`)) return dress(PAINT.stages[`${stage}_${v}`]);
    }
    if (has('stages', stage)) return dress(PAINT.stages[stage]);
    return null;
  }

  /* ── 새 틀 무대 — 무대 그림 · 자리 · 소품 · 단역 · 공기 ─────────────────
   *  변주: STAGE_night · STAGE_snow · STAGE_fire 가 있으면 먼저. 공기(먼지 · 눈 · 불티)는 예전 그대로 */
  const INSIDE = ['COUNCIL', 'THRONE', 'CAMP', 'BANQUET', 'CHAMBER', 'STUDY', 'PRISON', 'SHRINE'];
  function theaterSpec(stage, mood, winter, kind, opts) {
    if (typeof THEATER === 'undefined' || !has('sets', stage)) return null;
    const pick = [mood && `${stage}_${mood}`, winter && `${stage}_snow`, stage].find(k => k && has('sets', k));
    const inside = INSIDE.includes(stage), night = mood === 'night' || mood === 'dusk';
    const atmo = mood === 'fire' ? 'ember' : !inside && (winter || mood === 'snow') ? 'snow' : inside ? 'dust' : night ? 'firefly' : 'pollen';
    const nightPaint = pick !== stage && /_(night|dusk)$/.test(pick);
    return { img: PAINT.sets[pick], kind: (kind || '') + (night && !nightPaint ? ' night' : ''), stage, atmo, inside,
      theater: THEATER.dress(stage, opts && opts.block, opts), lights: [], rays: [], fg: [], lum: 1, warm: inside ? .08 : .03 };
  }

  /* 2.5D 꾸밈 — 배우 자리 · 앞가림(전경) · 불빛 · 공기(먼지 · 눈 · 불티)  (js/stages_map.js STAGE_LOOK) */
  const INDOOR = ['COUNCIL', 'THRONE', 'CAMP', 'BANQUET', 'CHAMBER', 'STUDY', 'PRISON'];
  function look(stage, mood, winter) {
    const L = (typeof STAGE_LOOK !== 'undefined' && STAGE_LOOK[stage]) || {};
    const inside = INDOOR.includes(stage);
    const night = mood === 'night' || mood === 'dusk';
    const atmo = mood === 'fire' ? 'ember' : !inside && (winter || mood === 'snow') ? 'snow'
      : inside ? 'dust' : night ? 'firefly' : 'pollen';
    const fg = (L.fg || []).filter(f => has('fg', f.k)).map(f => Object.assign({}, f, { img: PAINT.fg[f.k] }));
    /* 원근 — 발끝 y 에 따라 키가 정해진다 (scale: [y1, h1, y2, h2] 두 점을 잇는 직선) */
    const [y1, h1, y2, h2] = L.scale || [.74, .34, .5, .26];
    const hAt = y => h1 + (y - y1) * (h2 - h1) / (y2 - y1);
    const spots = (L.spots || DEFAULT_SPOTS).map(p => Object.assign({}, p, { h: p.h || hAt(p.y) }));
    const extras = L.extras ? L.extras.filter(e => has('figures', e.fig))
      .map(e => Object.assign({}, e, { h: hAt(e.y) * (e.k || 1), img: PAINT.figures[e.fig] })) : undefined;
    const out = { spots, fg, lights: L.lights || [], rays: (L.rays || []).filter(r => r.always || (night ? r.moon : !r.moon)), atmo,
      lum: L.lum || (inside ? .86 : 1), warm: L.warm != null ? L.warm : inside ? .16 : .05, inside };
    if (L.key) out.key = L.key;      // 주광 · 테두리 빛을 무대마다 따로 정할 때 (js/relight.js)
    if (L.rim) out.rim = L.rim;
    if (extras) out.extras = extras;
    return out;
  }
  /* 무대마다 따로 정하지 않았을 때 — 초상(왼쪽)과 대화창(아래)을 비켜 가운데 오른쪽 바닥 */
  const DEFAULT_SPOTS = [
    { x: .60, y: .74 }, { x: .80, y: .72 }, { x: .70, y: .60 }, { x: .50, y: .62 },
  ];

  /* 무대의 단역 — STAGE_EXTRAS (js/stages_map.js) 의 자리에, 승인된 단역 그림이 있는 것만.
   *  자리는 무대 그림 기준 정규 좌표: x 가운데, y 발끝, h 키(그림 높이에 대한 비). */
  function extrasFor(stage) {
    if (typeof STAGE_EXTRAS === 'undefined' || !STAGE_EXTRAS[stage]) return null;
    const list = STAGE_EXTRAS[stage].filter(e => has('figures', e.fig))
      .map(e => Object.assign({}, e, { img: PAINT.figures[e.fig] }));
    return list.length ? list : null;
  }

  /* ── 화첩(畫帖) — 본 적 있는 S 급 장면을 판을 넘어 기억한다 (localStorage) ── */
  const SEEN_KEY = 'tk_gallery';
  const seen = () => { try { return new Set(JSON.parse(localStorage.getItem(SEEN_KEY) || '[]')); } catch (e) { return new Set(); } };
  function remember(id) {
    try { const s = seen(); if (!s.has(id)) { s.add(id); localStorage.setItem(SEEN_KEY, JSON.stringify([...s])); } } catch (e) { /* 저장소 없음 */ }
  }
  /* 화첩에 실릴 목록 — 그림이 승인된 S 급 장면만, 연대순(EVENT_STAGE 순서) */
  function gallery() {
    if (typeof EVENT_STAGE === 'undefined') return [];
    const s = seen(), title = {};
    Events.STORY.forEach(e => { title[e.id] = e.title; });
    const pro = typeof Openings !== 'undefined' ? Openings.gallery(s) : [];     // 시작 컷씬의 서막 — 연대순으로 앞에
    return pro.concat(Object.keys(EVENT_STAGE)
      .filter(id => EVENT_STAGE[id][2] === 'S' && has('scenes', id))
      .map(id => ({ id, title: title[id] || id, img: PAINT.scenes[id], seen: s.has(id), annal: id.startsWith('an_') })));
  }

  /* 이벤트 하나를 무대 위에서 돌린다 */
  async function play(ev, st, ...args) {
    /* 남의 일 — 사건의 크기(ev.news) × 소식의 거리로 장면이 아니면 무대를 세우지 않고 효과만(js/events.js showOf · quietRun) */
    const how = typeof Events !== 'undefined' && Events.showOf ? Events.showOf(st, ev) : 'scene';
    if (how !== 'scene') return Events.quietRun(ev, st, args, how);
    const spec = of(ev, st);
    if (spec && spec.theater) { spec.cast = castOf(ev, 4); spec.reserve = reserve(spec, spec.cast, st); }
    else if (spec && spec.spots) spec.cast = castOf(ev);
    if (spec) UI.scene(spec);
    if (spec && /\bs\b/.test(spec.kind)) remember(ev.id);
    const id = (ev && ev.id) || '';
    UI.source(id.startsWith('an_') ? 'annal' : id.startsWith('rn_') ? 'renown' : id.startsWith('tl_') ? 'talent'
      : Events.STORY.includes(ev) ? 'story' : 'world');
    try { return await ev.run(st, ...args); } finally { UI.source(null); if (spec) UI.scene(null); }
  }

  /* 막이 오를 때 이미 무대에 서 있을 사람 — 이벤트 대본에서 이름이 글자로 적힌 화자 (앞에서 n 명) */
  /*  UI.speech('이름', …)  과  scenes([['이름', '대사', …], …])  두 꼴을 대본에 나온 차례대로 읽는다.
   *  배열 꼴은 이름이 아닌 글(선택지 등)도 걸리므로 «사람» 만 — 무장 · 초상이 있는 이 · 역할 이름 */
  const ROLE_NAME = /^(전령|사자|병사|군사|문관|시녀|궁녀|백성|노인|촌로|농부|상인|동자|아이|서기|사관|관리|파발|수문장)/;
  const isPerson = n => (typeof GENERALS !== 'undefined' && GENERALS[n]) || has('portraits', n) || ROLE_NAME.test(n);
  function castOf(ev, n) {
    try {
      const src = String(ev.run), hits = [];
      if (/\btalk\(/.test(src)) return [];          // talk() 대본은 화자를 그 세력에서 골라 스스로 무대에 세운다(UI.prestage)
      for (const m of src.matchAll(/UI\.speech\(\s*'([^'$]+)'/g)) hits.push([m.index, m[1]]);
      for (const m of src.matchAll(/\[\s*'([^'$\n]{1,6})'\s*,\s*['`]/g)) if (isPerson(m[1])) hits.push([m.index, m[1]]);
      const out = [];
      for (const [, nm] of hits.sort((a, b) => a[0] - b[0])) if (!out.includes(nm)) out.push(nm);
      return out.slice(0, n || 2);
    } catch (e) { return []; }
  }
  /* 자리 배정 — 윗사람 자리(head: 주지 않으면 플레이어 세력의 군주, 없으면 첫 화자) · 마주 선 자리(둘째 화자) ·
   *  나머지는 «한 편끼리» — 윗사람과 마주 선 사람이 다른 세력이면, 셋째부터는 제 편 곁(짜임의 side)에 붙고
   *  그 쪽이 차면 남은 자리로. 같은 세력끼리의 회의 · 군영은 말한 차례대로 (js/theater.js LAYOUTS) */
  function reserve(spec, names, st, head) {
    const T = spec.theater, out = {};
    if (!head) {     // 플레이어의 군주 → 무대에 선 다른 세력의 군주(원술 칭제 · 다른 나라 조정) → 첫 화자
      let mine = null, lords = [];
      try {
        mine = st.clans[st.playerClan].ruler;
        lords = Object.values(st.clans).map(c => c && c.ruler).filter(Boolean);
      } catch (e) { /* 없음 */ }
      head = names.includes(mine) ? mine : names.find(n => lords.includes(n)) || names[0];
    }
    if (!head) return out;
    out[head] = T.lead;
    const rest = T.order.filter(k => k !== T.lead), free = k => !Object.values(out).includes(k);
    const others = names.filter(n => n !== head);
    if (!others.length) return out;
    const face = others[0]; if (rest[0]) out[face] = rest[0];
    const clan = n => { const g = st && st.gens && st.gens[n]; return g && g.clan >= 0 ? g.clan : null; };
    const ch = clan(head), cf = clan(face);
    for (const n of others.slice(1)) {
      const c = clan(n);
      const side = ch !== cf && c !== null ? (c === ch ? 'lead' : c === cf ? 'face' : null) : null;
      const mk = (side && T.side && rest.find(k => T.side[side].includes(k) && free(k))) || rest.find(free);
      if (mk) out[n] = mk;
    }
    return out;
  }

  /* 명령 장면 — 지도 위 명령(출병 · 등용 · 개발 · 외교 …)을 무대에 올려 짧게 돌린다.
   *  scene('COUNCIL', ['조조', '순욱', '하후돈'], async () => { await UI.speech(...) }, { mood, block, props, extras })
   *  첫 이름이 윗사람 자리. 무대 그림이 없으면 그냥 fn 만 돌린다(예전처럼 지도 위 대사) */
  async function scene(stage, names, fn, o) {
    o = o || {};
    const st = typeof Game !== 'undefined' && Game.get ? Game.get() : null;
    const spec = theaterSpec(stage, o.mood || 'day', !!(st && st.seasonIdx === 3), '', o);
    if (!spec) return fn();
    spec.cast = names.filter(Boolean);
    spec.reserve = reserve(spec, spec.cast, st, spec.cast[0]);
    UI.scene(spec);
    try { return await fn(); } finally { UI.scene(null); }
  }

  /* 개발용 — 무대 하나를 꾸밈까지 입혀 돌려준다:  UI.scene(Stages.preview('THRONE', 'night')) */
  function preview(stage, mood, names) {
    const th = theaterSpec(stage, mood || 'day', false, mood === 'night' || mood === 'dusk' ? 'night' : '');
    if (th) {      // 새 틀 — names 를 주면 그 사람들이 자리에 선다 (첫 이름이 윗사람)
      th.cast = names || [];
      th.reserve = reserve(th, th.cast, typeof Game !== 'undefined' && Game.get ? Game.get() : null, th.cast[0]);
      return th;
    }
    if (!has('stages', stage)) return null;
    const kind = mood === 'night' || mood === 'dusk' ? 'night' : '';
    return { img: PAINT.stages[stage], kind, stage, extras: extrasFor(stage), ...look(stage, mood || 'day', false) };
  }

  return { of, play, gallery, preview, scene, theaterSpec, remember, reserve };
})();
