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
    if (tier === 'S' && has('scenes', ev.id)) return { img: PAINT.scenes[ev.id], kind: kind + ' s' };
    /* 무대 변주: STAGE_night · STAGE_snow · STAGE_fire 가 있으면 먼저 */
    for (const v of [mood, st && st.seasonIdx === 3 ? 'snow' : null]) {
      if (v && has('stages', `${stage}_${v}`)) return { img: PAINT.stages[`${stage}_${v}`], kind, extras: extrasFor(stage) };
    }
    if (has('stages', stage)) return { img: PAINT.stages[stage], kind, extras: extrasFor(stage) };
    return null;
  }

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
    return Object.keys(EVENT_STAGE)
      .filter(id => EVENT_STAGE[id][2] === 'S' && has('scenes', id))
      .map(id => ({ id, title: title[id] || id, img: PAINT.scenes[id], seen: s.has(id), annal: id.startsWith('an_') }));
  }

  /* 이벤트 하나를 무대 위에서 돌린다 */
  async function play(ev, st, ...args) {
    const spec = of(ev, st);
    if (spec) UI.scene(spec);
    if (spec && /\bs\b/.test(spec.kind)) remember(ev.id);
    const id = (ev && ev.id) || '';
    UI.source(id.startsWith('an_') ? 'annal' : id.startsWith('rn_') ? 'renown'
      : Events.STORY.includes(ev) ? 'story' : 'world');
    try { return await ev.run(st, ...args); } finally { UI.source(null); if (spec) UI.scene(null); }
  }

  return { of, play, gallery };
})();
