/* =========================================================================
 *  명령 장면 — 지도 위 명령을 «무대» 에 올린다 (전략 회의 · 인재 영입 · 내정 회의 · 군영)
 *
 *  이벤트 장면이 드물게 한 번 지나가는 것이 아니라, 군주가 내리는 명령 하나하나가
 *  같은 틀(js/theater.js — 한 카메라 · 한 배율 · 정본 배우)의 짧은 장면이 된다.
 *  풍성함은 몸짓이 아니라 «무대 · 소품 · 사람의 자리 · 대사» 에서 온다.
 *  대사는 상황(병력 차 · 포로인가 · 무엇을 개발했나)에 따라 고르고, 같은 말이 되풀이되지 않게 섞는다.
 * ========================================================================= */
const Council = (() => {
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const n0 = v => Math.round(v).toLocaleString('ko-KR');
  const S = n => (typeof GENERALS !== 'undefined' && GENERALS[n]) || [40, 40, 40, 40, 40, 40, 5, 1];
  const stage = (set, names, fn, o) => (typeof Stages !== 'undefined' ? Stages.scene(set, names, fn, o) : fn());
  /* 받침 — 마지막 글자에 받침이 있으면 첫째, 없으면 둘째 (이/가 · 은/는 · 을/를 · 으로/로) */
  const jong = w => { const c = String(w).charCodeAt(String(w).length - 1) - 0xAC00; return c >= 0 && c <= 11171 && c % 28 !== 0; };
  /* 숫자 뒤 으로/로 — 끝자리를 읽는 소리로 (일 · 이 · 사 · 오 · 칠 · 팔 · 구 → 로, 영 · 삼 · 육 · 십 · 백 · 천 → 으로) */
  const numRo = v => { v = Math.round(Math.abs(+v) || 0); const d = v % 10;
    return v === 0 || (d === 0 ? true : [3, 6].includes(d)) ? '으로' : '로'; };
  /* 같은 무대도 무슨 일이냐에 따라 소품을 바꿔 깐다 — 풍성함은 몸짓이 아니라 무대 · 소품 · 자리 · 대사.
   *  자리 [dx, dy] 는 js/theater.js 의 자리(LAYOUTS)를 비켜 둔 곳만 쓴다: 가운데(탁자) · 탁자 안쪽 왼쪽 모서리(촛대) · 왼쪽 벽가 · 오른쪽 뒤 */
  const PROPS = {
    war:    [['MAP_TABLE', 0, 0], ['CANDLE', -1.4, .9], ['BANNER_STAND', -.6, 2.4]],
    ledger: [['DESK', 0, .1], ['CHEST', -2.6, -1.0], ['CANDLE', -1.4, .9]],
    report: [['DESK', 0, .1], ['CANDLE', -2.0, 1.6]],
    tea:    [['WINE_TABLE', 0, 0]],
    muster: [['WEAPON_RACK', -2.6, -1.0], ['CHEST', 1.2, 1.9], ['BANNER_STAND', -.6, 2.4]],
  };
  const ga = w => w + (jong(w) ? '이' : '가'), eun = w => w + (jong(w) ? '은' : '는'), ro = w => w + (jong(w) && (String(w).charCodeAt(String(w).length - 1) - 0xAC00) % 28 !== 8 ? '으로' : '로');

  /* ── 출병 → 전략 회의 ──────────────────────────────────────────────
   *  윗사람(군주 · 태수)이 오른쪽, 책사가 왼쪽에서 적정을 아뢰고, 선봉이 나선다 */
  async function march(o) {
    const { lead, advisor, vanguard, from, to, mine, foe, foeGen, tribe } = o;
    /* 마지막 한마디 — 누가 누구를 치는가 · 지난 일 · 이 판의 싸움 기록 (js/rivals.js) */
    const rv = !tribe && typeof Rivals !== 'undefined' && typeof Game !== 'undefined'
      ? Rivals.line(Game.get(), { ac: o.ac, dc: o.dc, to: o.toId, from: o.fromId, lead }, 'march') : null;
    /* 판세의 말 — 이 판이 지금 어떤 때인가(시나리오에 깔린 사정 · 정사의 계책) (js/seeds.js).
     *  말할 이가 책사면 병력 이야기 대신 그 말을, 다른 사람이면 책사 다음에 나와서 한다 */
    const sd = !tribe && typeof Seeds !== 'undefined' && typeof Game !== 'undefined'
      ? Seeds.line(Game.get(), { ac: o.ac, dc: o.dc, to: o.toId, from: o.fromId, lead, vanguard }) : null;
    const r = mine / Math.max(1, foe);
    const names = [lead, advisor !== lead ? advisor : null, vanguard !== lead && vanguard !== advisor ? vanguard : null].filter(Boolean);
    if (sd && !names.includes(sd.who)) names.splice(names.length > 2 ? 2 : names.length, 0, sd.who);
    /* 이민족 부락 — 성을 빼앗는 싸움이 아니라 굴복시키는 싸움 (js/tribes.js) */
    if (tribe) return stage('COUNCIL', names, async () => {
      if (advisor && advisor !== lead) {
        await UI.speech(advisor, `${to}의 무리는 ${n0(foe)}. 이름난 장수는 없으나 땅이 험하고 날랩니다.\n` +
          (r >= 1.5 ? pick(['한 번 크게 꺾어 놓으면 스스로 무릎을 꿇을 것입니다.', '힘을 보여 주면 저들은 따릅니다. 이기면 철마다 조공을 받을 수 있습니다.'])
            : pick(['저들의 땅에서 싸우는 것입니다. 깊이 쫓지 마십시오.', '수가 비슷합니다. 무리하면 오히려 노략질을 부릅니다.'])), '전략 회의');
      }
      if (vanguard && vanguard !== lead && vanguard !== advisor) {
        await UI.speech(vanguard, pick(['선봉은 제가 맡겠습니다. 저들의 기세부터 꺾어 놓겠습니다!', '변경을 어지럽히는 무리, 이번에 버릇을 고쳐 놓겠습니다.',
          '산길이든 들판이든 길은 제가 열겠습니다.']));
      }
      await UI.speech(lead, pick([`${eun(to)} 오늘로 굴복시킨다. 전군, 출진하라!`, `변경을 지키는 일이다. ${ro(to)} 나아가라!`,
        `${to}에 우리의 힘을 보여 주어라. 북을 울려라!`]), '출진 명령');
    }, { block: 'council', props: PROPS.war });
    return stage('COUNCIL', names, async () => {
      const head = `${to}의 병사는 ${n0(foe)}. ` + (foeGen ? `성은 ${ga(foeGen)} 지키고 있습니다.` : '지키는 장수는 없습니다.');
      if (advisor && advisor !== lead && sd && sd.who === advisor) await UI.speech(advisor, head + '\n' + sd.text, '전략 회의');
      else if (advisor && advisor !== lead) {
        await UI.speech(advisor, head + '\n' +
          (r >= 2 ? pick(['병력이 저들의 두 배가 넘습니다. 단숨에 밀어붙이면 됩니다.', '수로는 우리가 크게 앞섭니다. 다만 방심은 금물입니다.'])
            : r >= 1 ? pick(['엇비슷한 싸움이 될 것입니다. 장수들의 기량에 달렸습니다.', '쉽지는 않겠으나 해볼 만한 싸움입니다.', '성을 치는 쪽은 늘 더 많이 잃습니다. 진을 단단히 하십시오.'])
            : pick(['저들의 수가 더 많습니다. 성을 치기엔 무리일 수 있습니다.', '병력이 모자랍니다. 그래도 가시겠다면, 기습뿐입니다.'])), '전략 회의');
      }
      if (sd && sd.who !== advisor) await UI.speech(sd.who, sd.text, '전략 회의');
      if (vanguard && vanguard !== lead && vanguard !== advisor && !(sd && sd.who === vanguard)) {
        await UI.speech(vanguard, pick(['선봉은 제가 맡겠습니다. 반드시 성문을 열겠습니다!', '제게 맡겨 주십시오. 적장의 목을 베어 오겠습니다.',
          '오래 기다렸습니다. 출진 명을 내려 주십시오!', `${to}까지 하루면 닿습니다. 길은 제가 열겠습니다.`]));
      }
      await UI.speech(lead, rv ? rv.text : pick([`좋다. ${ro(to)} 진군하라!`, `${eun(to)} 우리 손에 넣는다. 전군, 출진하라!`,
        `결정했다. 북을 울려라 — ${ro(to)} 간다.`, `${from}의 군사들이여, ${ro(to)} 나아가라!`]), '출진 명령');
    }, { block: 'council', props: PROPS.war });
  }

  /* ── 탐색 → 인재 보고 ─────────────────────────────────────────────── */
  async function found(o) {
    const { lead, actor, who, city } = o;
    const s = S(who), top = s.slice(0, 4).indexOf(Math.max(...s.slice(0, 4)));
    const trait = ['무예가 출중하다는 소문입니다.', '학식이 깊어 따르는 선비가 많다 합니다.', '고을을 다스리는 재주가 남다르다 합니다.', '인품이 훌륭해 사람들이 우러른다 합니다.'][top];
    return stage(pick(['COUNCIL', 'STUDY']), [lead, actor !== lead ? actor : null].filter(Boolean), async () => {
      await UI.speech(actor, `${city} 땅에 ${UI.mg(who)}${jong(who) ? '이라는' : '라는'} 인물이 숨어 지낸다 합니다.\n${trait}`, `${actor} 보고`);
      if (lead !== actor) await UI.speech(lead, pick(['귀한 사람이다. 예를 갖춰 청해 보아라.', '한번 찾아가 보아야겠군.', '그런 인물을 초야에 두어서는 안 된다.']));
    }, { block: 'meet', props: PROPS.report });
  }

  /* ── 등용 → 인재 영입 — 포로면 옥, 재야면 저잣거리 · 초가 · 서재 가운데 하나 ── */
  async function recruit(o) {
    const { actor, who, ruler, prisoner, ok } = o;
    const set = prisoner ? 'PRISON' : pick(['STREET', 'COTTAGE', 'STUDY', 'GARDEN']);
    const props = { COTTAGE: PROPS.tea, GARDEN: PROPS.tea, STUDY: PROPS.report }[set];   // 옥 · 저잣거리는 무대 기본(화로 · 수레)
    return stage(set, [actor, who], async () => {
      await UI.speech(actor, prisoner
        ? pick([`싸움은 끝났소. ${ruler}님께서는 그대의 재주를 아끼시오.`, '목숨을 버리기는 쉽소. 그 재주를 세상을 위해 쓰지 않겠소?'])
        : pick([`${ruler}님께서는 덕으로 백성을 다스리시는 분입니다. 함께 천하를 바로잡지 않겠습니까?`,
          `그대 같은 인재가 초야에 묻혀 있기는 아깝습니다. ${ruler}님께서 기다리십니다.`,
          `${ruler}님의 뜻이 그대의 재주를 만나면 천하가 달라질 것입니다.`]), `${actor} 설득`);
      if (ok) {
        await UI.speech(who, pick([`이 한 몸 ${ruler}님께 바치겠습니다.`, `알겠습니다. ${ruler}님을 따르겠습니다.`, '그 말씀에 마음이 움직였습니다. 힘을 보태겠습니다.']), `${who} 등용`);
        await UI.speech(actor, pick(['잘 오셨소. 주공께서 크게 기뻐하실 것이오.', '이제 한 식구요. 잘 부탁하오.']));
      } else {
        await UI.speech(who, prisoner ? pick(['차라리 죽여 주시오.', '두 주인을 섬길 수는 없소.', '…할 말이 없소.'])
          : pick(['아직 때가 아닌 것 같습니다.', '과분한 말씀이나, 저는 이곳이 편합니다.', '조금 더 지켜보고 싶습니다.']), `${who} 말하길`);
      }
    }, { block: 'meet', props });
  }

  /* ── 개발 → 내정 회의 — 맡은 이가 결과를 아뢴다 ─────────────────────── */
  const DEV = {
    개간: ['새로 일군 논밭에 물이 들었습니다.', '버려진 땅을 갈아엎고 씨를 뿌렸습니다.'],
    치수: ['둑을 높이고 물길을 텄습니다.', '큰물이 들던 곳에 제방을 쌓았습니다.'],
    상업: ['시전을 넓히고 상인들을 불러들였습니다.', '길을 닦고 세를 낮추니 장사꾼이 늘었습니다.'],
    기술: ['장인들을 모아 공방을 세웠습니다.', '쇠를 다루는 법을 새로 익혔습니다.'],
    축성: ['성벽을 높이 쌓아 올렸습니다.', '무너진 성가퀴를 고치고 해자를 팠습니다.'],
    순찰: ['고을을 돌며 백성들의 이야기를 들었습니다.', '억울한 송사를 풀어 주었습니다.'],
  };
  async function develop(o) {
    const { lead, actor, what, label, before, after } = o;
    const rep = actor === lead ? '문관' : actor;
    return stage(pick(['STUDY', 'COUNCIL']), [lead, rep], async () => {
      await UI.speech(rep, `${pick(DEV[what] || ['일을 마쳤습니다.'])}\n${ga(label)} ${UI.yl(before)}에서 ${UI.yl(after)}${numRo(after)} 올랐습니다.`, '내정 보고');
      await UI.speech(lead, pick(['수고했다. 백성이 곧 나라의 근본이다.', '잘했다. 이대로 계속하라.', '좋다. 고을이 날로 나아지는구나.', '그대 덕에 근심을 덜었다.']));
    }, { block: 'meet', props: PROPS.ledger });
  }

  /* ── 징병 · 훈련 → 군영 ─────────────────────────────────────────── */
  async function drill(o) {
    const { lead, actor, kind, n, train } = o;
    return stage(kind === 'draft' ? 'COURTYARD' : 'CAMP', [lead, actor !== lead ? actor : null].filter(Boolean), async () => {
      await UI.speech(actor, kind === 'draft'
        ? pick([`모병 방을 붙이자 장정 ${UI.yl(n0(n))}명이 모였습니다.`, `새로 ${UI.yl(n0(n))}명이 창을 들었습니다.`])
        : pick([`병사들을 조련했습니다. 훈련도가 ${UI.yl(train)}에 이르렀습니다.`, `진법을 다시 익혔습니다. 이제 훈련도 ${UI.yl(train)}입니다.`]), kind === 'draft' ? '징병' : '훈련');
      if (lead !== actor) await UI.speech(lead, kind === 'draft' ? pick(['좋다. 훈련을 게을리하지 마라.', '병사는 많을수록 좋다. 먹일 쌀도 챙겨라.'])
        : pick(['훌륭하다. 이 군사라면 어디든 갈 수 있다.', '수고했다. 실전에서도 이처럼 하라.']));
    }, { block: 'camp', props: kind === 'draft' ? PROPS.muster : undefined });
  }

  /* ── 외교 → 사자를 보낸다 — 내 조정에서 명을 받고, 상대의 옥좌 앞에서 청한다 ──────────
   *  첫 장면: 윗사람이 명을 내리고(곁의 신하들은 읍하여 받는다) 사자가 명을 받든다.
   *  둘째 장면: 상대 군주가 옥좌에, 내 사자가 깔개 위에, 상대의 책사가 곁에서 아뢴 뒤 군주가 답한다. */
  async function embassy(o) {
    const { lead, actor, advisor, kind, foe, foeAdvisor, gift, ok, ruler } = o;
    const what = kind === 'ally' ? '동맹' : '정전';
    const aside = advisor && advisor !== lead && advisor !== actor ? advisor : null;
    await stage('COUNCIL', [lead, actor !== lead ? actor : null, aside].filter(Boolean), async () => {
      if (aside) await UI.speech(aside, kind === 'ally'
        ? pick([`${foe}와 손을 잡으면 한쪽 국경을 비워 둘 수 있습니다.`, `${ga(foe)} 우리를 어떻게 보는지 떠보는 것도 이롭습니다.`])
        : pick(['싸움이 길어 군사도 백성도 지쳤습니다. 숨을 고를 때입니다.', `${foe}와 창을 거두면 다른 쪽에 힘을 모을 수 있습니다.`]), '외교 회의');
      if (actor !== lead) {
        await UI.speech(lead, pick([`${actor}, ${foe}에게 가서 ${what}을 청하라.`, `${eun(actor)} ${foe}에게 다녀오라. ${what}의 뜻을 전하라.`]) +
          (gift ? `\n예물로 금 ${UI.yl(n0(gift))}을 가져가라.` : ''), '외교 명령');
        await UI.speech(actor, pick(['삼가 명을 받들겠습니다.\n반드시 좋은 소식을 가지고 돌아오겠습니다.', '명을 받들겠습니다.\n주공의 뜻을 그대로 전하겠습니다.']));
      } else {
        await UI.speech(lead, `${foe}에게는 내가 직접 글을 써 보내겠다.\n${what}의 뜻을 전하라.`, '외교 명령');
      }
    }, { block: 'council', props: PROPS.report });
    const envoy = actor !== lead ? actor : '사자';
    return stage('THRONE', [foe, envoy, foeAdvisor && foeAdvisor !== foe ? foeAdvisor : null].filter(Boolean), async () => {
      await UI.speech(envoy, `${ruler}의 명을 받들어 왔습니다.\n` + (kind === 'ally'
        ? '두 집안이 손을 잡아 함께 천하를 도모하기를 청하십니다.'
        : '창을 거두고 두 나라 백성을 쉬게 하기를 청하십니다.') + (gift ? '\n작은 예물을 함께 올립니다.' : ''), `${ruler}의 사자 ${envoy}, 국서를 올리며`);
      if (foeAdvisor && foeAdvisor !== foe) await UI.speech(foeAdvisor, ok
        ? pick([`${ga(ruler)} 먼저 손을 내민 것입니다. 받아 두시면 이롭습니다.`, '지금 적을 하나 더 만들 까닭은 없습니다.'])
        : pick([`${ruler}의 속셈을 알 수 없습니다. 서두르실 일이 아닙니다.`, '저들이 다급하니 청하는 것입니다. 들어줄 까닭이 없습니다.']), `${foeAdvisor}, 아뢰기를`);
      await UI.speech(foe, ok ? (kind === 'ally' ? `좋소. 돌아가 ${ruler} 공께 전하시오.\n함께 천하를 도모합시다.` : '알겠소. 잠시 창을 거두지요.')
        : '그 청은 받아들일 수 없소.\n돌아가 그리 전하시오.', `${foe} 답하길`);
      await UI.speech(envoy, ok ? pick(['주공께서 크게 기뻐하실 것입니다.', '그대로 전하겠습니다. 너그러우신 뜻에 감사드립니다.']) : '…그리 전하겠습니다.');
    }, { block: 'audience' });
  }

  return { march, found, recruit, develop, drill, embassy };
})();
