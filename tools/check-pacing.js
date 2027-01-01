/* =========================================================================
 *  사건 빈도 · 시나리오 맞춤 재기 —  node tools/check-pacing.js [판 수] [달 수]
 *
 *  시나리오마다 판을 여러 번 굴려(세력을 돌아가며) 한 해에 화면을 멈추는 일이 몇 번인지,
 *  무엇이 그 몫을 차지하는지, 고른 시나리오보다 앞선 역사(이미 지난 일)가 다시 터지지 않는지 본다.
 *    ▸ 멈춤 = 눌러야 넘어가는 대사 창 · 장면.  기록 = 아래 줄에만 남는 것
 *    ▸ 지난 일 = 사건의 역사 시점(ev.at, 없으면 events.js PAST 의 같은 이름)이 시나리오 시작보다 앞선 것
 *    ▸ 대표 사건 = 시작에서 두 해 안쪽에 정사의 그 달이 있는 사건(events.js eraNear). 정사의 달과 견줘
 *      제때(석 달 안) · 늦음 · 끝내 안 섬을 센다. 안 선 것은 판이 정사와 갈라져 조건이 안 선 것일 수 있다
 * ========================================================================= */
const sim = require('./sim')();
const ROUNDS = +(process.argv[2] || 6), MONTHS = +(process.argv[3] || 120);
const { Events, SCENARIOS } = sim;
const api = Events.api || null;
const PAST = (api && api.PAST) || {};
const STORY = Events.STORY;
const at = e => (api.atOf ? api.atOf(e) : (e.at || (PAST[e.id] ? [PAST[e.id][0], PAST[e.id][1]] : null)));
const ym = (y, m) => y * 12 + m;

let badPast = 0;
const key = { on: 0, late: 0, never: 0, early: 0, shut: 0 }, keyRows = [];
const total = { story: 0, random: 0, diplo: 0, death: 0, deathLog: 0, deathScroll: 0, speech: 0, years: 0 };
const byId = {};
const rows = [];
(async () => {
  for (let si = 0; si < SCENARIOS.length; si++) {
    const sc = SCENARIOS[si], start = ym(sc.year, sc.month);
    const c = { story: 0, random: 0, diplo: 0, death: 0, deathLog: 0, deathScroll: 0, speech: 0 };
    const pastHits = {}, first = {}, kfire = {}, kn = {}, kshut = {};
    for (let r = 0; r < ROUNDS; r++) {
      sim.newGame(si, r % sc.clans.length);
      const keys = STORY.filter(e => api.eraNear(sim.st, e)), got = {};
      keys.forEach(e => { kn[e.id] = (kn[e.id] || 0) + 1; });
      for (let mo = 0; mo < MONTHS; mo++) {
        const nowM = ym(sim.st.year, sim.st.month);
        const log = await sim.month();
        for (const x of log) if (x.k === 'story' && kn[x.id] && !got[x.id] && keys.some(e => e.id === x.id)) {
          got[x.id] = 1; const a = at(keys.find(e => e.id === x.id)), d = nowM - ym(a[0], a[1]);
          (kfire[x.id] = kfire[x.id] || []).push(d);
          key[d < -3 ? 'early' : d <= 3 ? 'on' : 'late']++;
        }
        /* 컴퓨터 판 짝(ev.ai)으로 선 대표 사건 — 화면은 없지만 세상에서는 일어났다 */
        const by = (sim.st.mem && sim.st.mem.by) || {};
        for (const e of keys) if (!got[e.id] && by[e.id] !== undefined) {
          got[e.id] = 1; const a = at(e), d = nowM - ym(a[0], a[1]);
          (kfire[e.id] = kfire[e.id] || []).push(d); key.ai = (key.ai || 0) + 1;
          key[d < -3 ? 'early' : d <= 3 ? 'on' : 'late']++;
        }
        for (const x of log) {
          if (x.k === 'death') c[x.pop ? 'death' : x.pop === null ? 'deathScroll' : 'deathLog']++;
          else if (x.pop) c[x.k]++;
          if (x.k === 'story' || x.k === 'random') byId[x.id] = (byId[x.id] || 0) + 1;
          if (x.k === 'story') {
            const e = STORY.find(z => z.id === x.id), a = e && at(e);
            if (a && ym(a[0], a[1]) < start - 3) pastHits[x.id] = (pastHits[x.id] || 0) + 1;
            if (mo < 24) first[x.id] = (first[x.id] || 0) + 1;
          }
        }
        if (sim.st.gameOver) break;
      }
      /* 판이 정사와 갈라져 닫힌 사건(void) · 유통기한이 지난 사건(until) — «안 섬»과 따로 */
      const shut = (sim.st.mem && sim.st.mem.closed) || {};
      for (const e of keys) if (!got[e.id] && shut[e.id]) { kshut[e.id] = (kshut[e.id] || 0) + 1; key.shut++; }
    }
    const yrs = ROUNDS * MONTHS / 12;
    Object.keys(c).forEach(k => { total[k] += c[k]; });
    total.years += yrs;
    const per = k => (c[k] / yrs).toFixed(1);
    const stop = (c.story + c.random + c.diplo + c.death + c.speech) / yrs;
    rows.push(`${String(si).padStart(2)} ${sc.year} ${sc.title.padEnd(10, '　')} 멈춤/년 ${stop.toFixed(1).padStart(5)}  ` +
      `사서 ${per('story')} · 임의 ${per('random')} · 사자 ${per('diplo')} · 별세창 ${per('death')} · 그밖 창 ${per('speech')}  (보고 줄 별세 ${per('deathLog')} · 기록만 ${per('deathScroll')})`);
    const ph = Object.entries(pastHits);
    if (ph.length) { badPast += ph.reduce((s, [, v]) => s + v, 0); rows.push('     ✗ 이미 지난 일이 다시: ' + ph.map(([k, v]) => `${k}×${v}`).join(' ')); }
    const f = Object.entries(first).sort((a, b) => b[1] - a[1]).slice(0, 6);
    rows.push('     처음 2년에 잦은 것: ' + (f.map(([k, v]) => `${k}×${v}`).join(' ') || '없음'));
    const kr = Object.keys(kn).map(id => { const v = kfire[id] || [], z = kshut[id] || 0; key.never += kn[id] - v.length - z;
      const med = v.length ? v.slice().sort((p, q) => p - q)[v.length >> 1] : null;
      return `${id} ${v.length}/${kn[id]}` + (med === null ? '' : `(${med >= 0 ? '+' : ''}${med}달)`) + (z ? `닫힘${z}` : ''); });
    rows.push('     대표 사건 — 선 판/판 (정사의 달과 차이, 가운데 값): ' + (kr.join(' · ') || '없음'));
  }
  console.log(`사건 빈도 — 시나리오 ${SCENARIOS.length}종 × ${ROUNDS}판 × ${MONTHS}달 (세력을 돌아가며)\n`);
  rows.forEach(r => console.log(r));
  const y = total.years, all = total.story + total.random + total.diplo + total.death + total.speech;
  console.log(`\n전체 한 해 평균: 멈춤 ${(all / y).toFixed(1)} — 사서 ${(total.story / y).toFixed(1)} · 임의 ${(total.random / y).toFixed(1)} · 사자 ${(total.diplo / y).toFixed(1)} · 별세창 ${(total.death / y).toFixed(1)} · 그밖 ${(total.speech / y).toFixed(1)}  (보고 줄 별세 ${(total.deathLog / y).toFixed(1)} · 기록만 ${(total.deathScroll / y).toFixed(1)})`);
  const top = Object.entries(byId).sort((a, b) => b[1] - a[1]).slice(0, 12);
  console.log('가장 잦은 사건(판 전체): ' + top.map(([k, v]) => `${k} ${(v / y).toFixed(2)}/년`).join(' · '));
  const kt = key.on + key.late + key.never + key.early + key.shut;
  console.log(`대표 사건 ${kt}건 — 제때(정사 ±3달) ${key.on} · 늦음 ${key.late} · 이름 ${key.early} · 닫힘(갈라짐 · 기한) ${key.shut} · 끝내 안 섬 ${key.never}` +
    (key.on + key.late ? ` · 선 것 가운데 제때 ${Math.round(100 * key.on / (key.on + key.late + key.early))}%` : '') + (key.ai ? ` (그 가운데 컴퓨터 판 짝 ${key.ai})` : ''));
  console.log(badPast ? `\n✗ 이미 지난 역사가 다시 터짐 ${badPast}회` : '\n✓ 이미 지난 역사는 다시 터지지 않음');
  process.exit(0);
})();
