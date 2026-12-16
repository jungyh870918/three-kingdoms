/* =========================================================================
 *  이민족 — 오환 · 강 · 산월 · 무릉만 · 남만 (부락 자료는 js/data.js TRIBES)
 *
 *  부락은 지도 위의 «도시» 하나지만 군주도 이름난 장수도 없다. 세력의 땅이 아니라 통일의 셈에도 들지 않는다.
 *  부락과 맺는 길은 둘뿐이다:
 *    ① 쳐서 굴복시킨다 — 맞닿은 도시에서 출병해 부락 싸움에 이기면 그 세력에 복속해 철마다(3 · 6 · 9 · 12월)
 *       조공(금 · 군량)을 맞닿은 도시로 바친다. 부락은 그대로 남고, 군은 돌아온다.
 *    ② 쳐들어오면 막는다 — 홀로 선 부락은 때때로 맞닿은 고을을 노략질한다. 막지 못하면 금 · 군량 · 백성을
 *       빼앗기지만 성은 잃지 않는다. 막아 내면 부락의 병사가 크게 준다.
 *  복속은 그 세력이 맞닿은 도시를 모두 잃거나, 부락이 다시 커져 들고일어나면 끊어진다.
 *  컴퓨터 세력도 같은 규칙으로 노략질을 당하고, 힘이 넉넉하면 부락을 친다.
 *  플레이어의 성이 노략질을 당할 때만 실제 싸움(Game.tribeRaid)이 열리고, 나머지는 셈으로 가린다.
 * ========================================================================= */
const Tribes = (() => {
  const rr = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
  const between = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  /* 받침에 맞춘 조사 — «계가» · «회계를» · «남만이» */
  const jong = w => { const c = String(w).charCodeAt(String(w).length - 1) - 0xAC00; return c >= 0 && c < 11172 && c % 28 !== 0; };
  const ga = w => w + (jong(w) ? '이' : '가'), eul = w => w + (jong(w) ? '을' : '를');

  const T = id => TRIBES.find(t => t.id === id) || null;
  const isTribe = id => id > 100 && !!T(id);
  /* 도시 → 맞닿은 부락 id */
  const nearOf = cid => TRIBES.filter(d => d.near.includes(cid)).map(d => d.id);
  const RAID = [.05, .08, .11, .14];        // 난이도별 — 홀로 선 부락 하나가 한 달에 노략질에 나설 확률 (힘이 차 있을 때)
  const CAP = 1.6;                          // 병사 상한 = 처음 병력 × CAP
  const GROW = .03;                         // 한 달에 처음 병력의 3% 씩 다시 모인다

  function init(st) {
    if (st.tribes) return st.tribes;
    st.tribes = {};
    TRIBES.forEach(d => {
      st.tribes[d.id] = { id: d.id, troops: Math.round(d.troops * between(.85, 1.15) / 100) * 100, lord: -1, cd: rr(2, 6), since: null, kin: false };
    });
    /* 같은 겨레의 군주(남만의 맹획 · 강과 가까운 마등)가 맞닿은 도시를 가졌으면 처음부터 그 편 */
    TRIBES.forEach(d => {
      if (!d.kin) return;
      const cl = st.clans.find(c => c.alive && d.kin.includes(c.ruler) && d.near.some(cid => st.cities[cid] && st.cities[cid].clan === c.id));
      if (cl) Object.assign(st.tribes[d.id], { lord: cl.id, since: [st.year, st.month], kin: true });
    });
    return st.tribes;
  }

  /* 부락이 바치는 한 철치 조공 — 부락의 본디 크기로 정하고, 지금 병사가 적으면 조금 덜 낸다(최소 7할).
   *  1만 2천 부락이면 한 철에 금 300 · 군량 5천 — 한 해로 치면 작은 고을 하나의 살림쯤 */
  const tribute = tb => {
    const d = T(tb.id), f = .7 + .3 * Math.min(1, tb.troops / d.troops);
    return { gold: Math.round((150 + d.troops / 80) * f / 10) * 10, rice: Math.round((2000 + d.troops / 4) * f / 100) * 100 };
  };
  /* 주인 세력이 가진, 부락과 맞닿은 도시 — 조공은 그중 큰 고을로 */
  const lordCities = (st, tid) => {
    const tb = st.tribes[tid];
    return tb.lord < 0 ? [] : T(tid).near.filter(c => st.cities[c] && st.cities[c].clan === tb.lord)
      .sort((a, b) => CITIES[b - 1].size - CITIES[a - 1].size || st.cities[b].troops - st.cities[a].troops);
  };
  const cn = cid => `${cid}.${CITIES[cid - 1].name}`;

  function submit(st, tid, clanIdx) {
    const tb = st.tribes[tid];
    Object.assign(tb, { lord: clanIdx, since: [st.year, st.month], cd: 0, kin: false });
    const cl = st.clans[clanIdx];
    st.hist.push([st.year, st.month, `${T(tid).name}이 ${cl ? cl.ruler + ' 군' : ''}에 굴복`]);
  }
  function release(st, tid) {
    Object.assign(st.tribes[tid], { lord: -1, since: null, cd: rr(3, 7), kin: false });
  }

  /* 싸움터에 나서는 부대 — 이름 없는 병사들. 병과는 부락마다 (기마 부족 · 산악 보병 …) */
  function units(tid, n) {
    const d = T(tid), k = clamp(Math.round(n / 3500), 2, 5), per = Math.floor(n / k);
    return Array.from({ length: k }, (_, i) => ({ name: null, faceless: true, tag: d.unit, troops: per, weapon: d.arms[i % d.arms.length], train: d.train }));
  }
  /* 싸움판에서 부락 쪽의 이름 · 색 (Battle.run 의 atkSide / defSide) */
  const side = tid => ({ ruler: T(tid).name, color: T(tid).color, camp: true });

  /* 세력 하나의 힘 — 셈으로 가리는 싸움에 쓴다 */
  const lead = c => c.gens.length ? Math.max(...c.gens.map(n => (GENERALS[n] || [0, 0, 0, 0, 40])[4])) : 30;

  /* ── 한 달 ──────────────────────────────────────────────────────── */
  async function month(st, lines, mine) {
    init(st);
    const D = typeof Game !== 'undefined' && Game.diff ? Game.diff() : null;
    const di = st.diff == null ? 1 : st.diff;
    const grace = D && typeof Game.monthsIn === 'function' ? Game.monthsIn() < D.grace : false;
    for (const d of TRIBES) {
      const tb = st.tribes[d.id];
      /* 다시 모인다 */
      tb.troops = Math.min(Math.round(d.troops * CAP), tb.troops + Math.round(d.troops * GROW));

      if (tb.lord >= 0) {
        const cl = st.clans[tb.lord], held = lordCities(st, d.id);
        /* 맞닿은 고을을 모두 잃었거나 주인이 망했다 → 복속이 끊어진다 */
        if (!cl || !cl.alive || !held.length) {
          if (tb.lord === st.playerClan) lines.push(`${UI.rd(d.name)}이 복속을 끊었습니다 — 맞닿은 고을을 잃었습니다`);
          release(st, d.id); continue;
        }
        /* 해마다 정월, 부락이 커져 있으면 들고일어난다 (같은 겨레는 그러지 않는다) */
        const guard = Math.max(...held.map(c => st.cities[c].troops));
        if (st.month === 1 && !tb.kin && tb.troops > guard * 1.4 && Math.random() < .25) {
          if (tb.lord === st.playerClan) lines.push(`${UI.rd(d.name)}이 들고일어나 조공을 끊었습니다 — 다시 굴복시키려면 쳐야 합니다`);
          st.hist.push([st.year, st.month, `${d.name}이 ${cl.ruler} 군에 등을 돌림`]);
          release(st, d.id); tb.cd = rr(1, 3); continue;
        }
        /* 철마다 조공 */
        if (st.month % 3 === 0) {
          const t = tribute(tb), to = st.cities[held[0]];
          to.gold += t.gold; to.rice += t.rice;
          if (tb.lord === st.playerClan) lines.push(`${UI.yl(d.name)}이 조공을 바쳤습니다 — ${UI.yl(cn(held[0]))} 금 ${UI.gr('+' + t.gold)} · 군량 ${UI.gr('+' + t.rice)}석`);
        }
        continue;
      }

      /* 홀로 선 부락 — 컴퓨터 세력이 넉넉하면 친다 */
      if (await aiSubdue(st, d, tb, lines)) continue;

      /* 노략질 */
      if (tb.cd > 0) { tb.cd--; continue; }
      const p = RAID[clamp(di, 0, RAID.length - 1)] * clamp(tb.troops / d.troops, .3, 1.3);
      if (Math.random() > p) continue;
      const pool = d.near.filter(cid => {
        const c = st.cities[cid];
        if (!c || c.clan < 0) return false;
        if (c.clan === st.playerClan && grace) return false;      // 시작 직후에는 플레이어를 건드리지 않는다
        return true;
      });
      if (!pool.length) continue;
      /* 가장 약한 고을을 노리되 늘 그렇지는 않다 */
      const cid = pool.slice().sort((a, b) => st.cities[a].troops * between(.7, 1.3) - st.cities[b].troops * between(.7, 1.3))[0];
      tb.cd = rr(5, 10);
      if (st.cities[cid].clan === st.playerClan && mine) await mine(d.id, cid);
      else autoRaid(st, d, tb, cid, lines);
    }
  }

  /* 셈으로 가리는 노략질 (컴퓨터 세력의 고을) — 성벽 밖 들판을 휩쓸고 빠지는 싸움이라
   *  수비는 성의 군세 절반 남짓이 나가 맞고, 성벽은 셈에 넣지 않는다 (컴퓨터 고을이 막아 내는 비율은 반쯤) */
  function autoRaid(st, d, tb, cid, lines) {
    const c = st.cities[cid], cl = st.clans[c.clan];
    const send = Math.round(tb.troops * between(.5, .7));
    const A = send * (1 + d.train / 150) * between(.8, 1.3);
    const Dp = c.troops * .55 * (1 + c.train / 150) * (1 + lead(c) / 300) * between(.85, 1.15) + 1000;
    if (A > Dp) {
      const g = Math.floor(c.gold * .25), r = Math.floor(c.rice * .25), pp = Math.floor(c.pop * .04);
      c.gold -= g; c.rice -= r; c.pop -= pp; c.loyal = clamp(c.loyal - 8, 0, 100);
      c.troops = Math.floor(c.troops * between(.75, .9));
      tb.troops -= Math.round(send * between(.2, .35));
      st.hist.push([st.year, st.month, `${d.name}이 ${eul(cn(cid))} 노략질`]);
      lines.push(`${UI.rd(d.name)}이 ${cl ? cl.ruler + ' 군의 ' : ''}${UI.yl(eul(cn(cid)))} 노략질했습니다`);
    } else {
      tb.troops -= Math.round(send * between(.4, .7));
      c.troops = Math.floor(c.troops * between(.88, .95));
      lines.push(`${UI.yl(ga(cn(cid)))} ${UI.rd(d.name)}의 노략질을 물리쳤습니다`);
    }
    tb.troops = Math.max(1000, tb.troops);
  }

  /* 컴퓨터 세력이 맞닿은 부락을 친다 — 힘이 넉넉할 때 가끔 */
  async function aiSubdue(st, d, tb, lines) {
    for (const cid of d.near) {
      const c = st.cities[cid];
      if (!c || c.clan < 0 || c.clan === st.playerClan || !c.gens.length) continue;
      if (c.troops < tb.troops * 1.8 || c.troops < 15000 || Math.random() > .05) continue;
      const send = Math.floor(c.troops * .6);
      const A = send * (1 + c.train / 150) * (1 + lead(c) / 130) * between(.8, 1.3);
      const Dp = tb.troops * (1 + d.train / 150) * 1.15;
      const cl = st.clans[c.clan];
      if (A > Dp) {
        c.troops -= Math.round(send * between(.15, .3));
        tb.troops = Math.round(tb.troops * between(.45, .6));
        submit(st, d.id, c.clan);
        lines.push(`${UI.gr(cl.ruler + ' 군')}이 ${UI.yl(d.name)}을 굴복시켰습니다`);
      } else {
        c.troops -= Math.round(send * between(.3, .5));
        tb.troops = Math.round(tb.troops * between(.8, .9));
      }
      return true;
    }
    return false;
  }

  /* 정보 카드 · 일람에 쓰는 요약 */
  function info(st, tid) {
    init(st);
    const d = T(tid), tb = st.tribes[tid];
    const cl = tb.lord >= 0 ? st.clans[tb.lord] : null;
    return { d, tb, lord: cl, tribute: tribute(tb), held: lordCities(st, tid) };
  }

  return { init, T, isTribe, nearOf, month, submit, release, units, side, info, tribute, ga, eul };
})();
