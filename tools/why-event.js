/* 사건 하나가 왜 서지 않는지 달마다 관문을 찍는다 —  node tools/why-event.js <사건 id> <시나리오 번호> [판 수] [달 수]
 *  관문: 이미 섬(flag) · 때(eraOk) · 등급 자물쇠(tierOk) · 조건(cond). 처음 모두 열린 달과, 그 뒤 선 달을 본다 */
const sim = require('./sim')();
const [id, si, rounds = 4, months = 60] = process.argv.slice(2);
const { Events, SCENARIOS } = sim, api = Events.api;
const ev = Events.STORY.find(e => e.id === id);
if (!ev) { console.log('그런 사건이 없다:', id); process.exit(1); }
(async () => {
  for (let r = 0; r < +rounds; r++) {
    const sc = SCENARIOS[+si];
    sim.newGame(+si, r % sc.clans.length);
    const trail = [];
    let open = null;
    for (let mo = 0; mo < +months; mo++) {
      const st = sim.st, ym = `${st.year}.${st.month}`;
      let c = false; try { c = !!ev.cond(st); } catch (e) { c = 'ERR'; }
      const g = { done: !!api.flag(st, id), era: api.eraOk(st, ev), tier: Events.tierOk(st, ev), cond: c };
      const key = `${g.done ? 'D' : '-'}${g.era ? 'E' : '-'}${g.tier ? 'T' : '-'}${g.cond === true ? 'C' : '-'}`;
      if (!trail.length || trail[trail.length - 1][1] !== key) trail.push([ym, key]);
      if (!open && key === '-ETC') open = ym;
      if (g.done) break;
      await sim.month();
      if (st.gameOver) break;
    }
    console.log(`판 ${r} (플레이어 ${sim.st.clans[sim.st.playerClan].ruler}) 처음 모두 열림 ${open || '없음'} · ` + trail.map(([y, k]) => `${y}:${k}`).join(' '));
  }
  console.log('읽는 법: D 이미 섬 · E 때 맞음 · T 등급 자물쇠 열림 · C 조건 맞음 (-는 닫힘)');
  process.exit(0);
})();
