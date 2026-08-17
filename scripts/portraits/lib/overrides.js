/* =========================================================================
 *  핵심 인물 손질 —  자동 변환만으로는 부족한 인물에 근거 있는 묘사를 더한다.
 *
 *  규칙 : 여기 적는 모든 줄은 docs/faces-notes.md 의 근거 칸이나 js/bios.js
 *         열전에 이미 있는 내용이어야 한다. 상상해서 덧붙이지 않는다.
 *         source 칸에 그 근거를 그대로 옮겨 적어 두었다 —  나중에 대조할 수 있게.
 *
 *  자동 생성분 뒤에 붙으므로, 겹치는 말은 강조가 되고 어긋나는 말은 넣지 않는다.
 * ========================================================================= */
'use strict';

/* 이름을 그대로 쓰면 생성기가 못 알아듣는다. 서양 표기를 같이 적어 준다.
 * 여기에 없는 인물은 이름 없이 묘사만으로 그린다 (build_prompts.js 참고). */
const ROMAN = {
  /* ── 위 ─────────────────────────────────────────────────────────── */
  조조: 'Cao Cao', 하후돈: 'Xiahou Dun', 하후연: 'Xiahou Yuan', 조인: 'Cao Ren', 조홍: 'Cao Hong',
  악진: 'Yue Jin', 이전: 'Li Dian', 우금: 'Yu Jin', 서황: 'Xu Huang', 장료: 'Zhang Liao',
  서저: 'Xu Zhu', 전위: 'Dian Wei', 순욱: 'Xun Yu', 순유: 'Xun You', 곽가: 'Guo Jia',
  정욱: 'Cheng Yu', 유엽: 'Liu Ye', 만총: 'Man Chong', 방덕: 'Pang De', 장합: 'Zhang He',
  문빙: 'Wen Ping', 조휴: 'Cao Xiu', 조진: 'Cao Zhen', 사마의: 'Sima Yi', 등애: 'Deng Ai',
  종회: 'Zhong Hui', 학소: 'Hao Zhao', 진태: 'Chen Tai', 이통: 'Li Tong', 여건: 'Lü Qian',
  전예: 'Tian Yu', 가후: 'Jia Xu', 하후패: 'Xiahou Ba', 곽회: 'Guo Huai', 문앙: 'Wen Yang',
  조비: 'Cao Pi', 조예: 'Cao Rui', 사마사: 'Sima Shi', 사마소: 'Sima Zhao',
  관구검: 'Guanqiu Jian', 제갈탄: 'Zhuge Dan', 종요: 'Zhong Yao',

  /* ── 촉 ─────────────────────────────────────────────────────────── */
  유비: 'Liu Bei', 관우: 'Guan Yu', 장비: 'Zhang Fei', 조운: 'Zhao Yun', 제갈량: 'Zhuge Liang',
  방통: 'Pang Tong', 황충: 'Huang Zhong', 마초: 'Ma Chao', 마대: 'Ma Dai', 위연: 'Wei Yan',
  강유: 'Jiang Wei', 법정: 'Fa Zheng', 서서: 'Xu Shu', 미축: 'Mi Zhu', 손건: 'Sun Qian',
  간옹: 'Jian Yong', 이적: 'Yi Ji', 요화: 'Liao Hua', 관평: 'Guan Ping', 관흥: 'Guan Xing',
  장포: 'Zhang Bao', 왕평: 'Wang Ping', 오반: 'Wu Ban', 유봉: 'Liu Feng', 맹달: 'Meng Da',
  곽준: 'Huo Jun', 장익: 'Zhang Yi', 마속: 'Ma Su', 장완: 'Jiang Wan', 비의: 'Fei Yi',
  동윤: 'Dong Yun', 유선: 'Liu Shan',

  /* ── 오 ─────────────────────────────────────────────────────────── */
  손견: 'Sun Jian', 손책: 'Sun Ce', 손권: 'Sun Quan', 주유: 'Zhou Yu', 주태: 'Zhou Tai',
  감녕: 'Gan Ning', 태사자: 'Taishi Ci', 황개: 'Huang Gai', 한당: 'Han Dang', 정보: 'Cheng Pu',
  여몽: 'Lu Meng', 육손: 'Lu Xun', 노숙: 'Lu Su', 장소: 'Zhang Zhao', 제갈근: 'Zhuge Jin',
  서성: 'Xu Sheng', 정봉: 'Ding Feng', 반장: 'Pan Zhang', 능통: 'Ling Tong', 여범: 'Lü Fan',
  고옹: 'Gu Yong', 주환: 'Zhu Huan', 주연: 'Zhu Ran', 손유: 'Sun Yu', 제갈각: 'Zhuge Ke',
  육항: 'Lu Kang', 보즐: 'Bu Zhi',

  /* ── 군웅 ───────────────────────────────────────────────────────── */
  동탁: 'Dong Zhuo', 여포: 'Lu Bu', 진궁: 'Chen Gong', 고순: 'Gao Shun', 이유: 'Li Ru',
  이각: 'Li Jue', 곽사: 'Guo Si', 화웅: 'Hua Xiong', 서영: 'Xu Rong', 장제: 'Zhang Ji',
  마등: 'Ma Teng', 한수: 'Han Sui', 원소: 'Yuan Shao', 안량: 'Yan Liang', 문추: 'Wen Chou',
  전풍: 'Tian Feng', 저수: 'Ju Shou', 심배: 'Shen Pei', 곽도: 'Guo Tu', 고람: 'Gao Lan',
  원담: 'Yuan Tan', 원상: 'Yuan Shang', 원희: 'Yuan Xi', 원술: 'Yuan Shu', 기령: 'Ji Ling',
  뇌박: 'Lei Bo', 공손찬: 'Gongsun Zan', 엄강: 'Yan Gang', 전해: 'Tian Kai',
  유표: 'Liu Biao', 채모: 'Cai Mao', 장윤: 'Zhang Yun', 황조: 'Huang Zu', 괴량: 'Kuai Liang',
  괴월: 'Kuai Yue', 유기: 'Liu Qi', 유종: 'Liu Cong', 유장: 'Liu Zhang', 장임: 'Zhang Ren',
  엄안: 'Yan Yan', 오의: 'Wu Yi', 이엄: 'Li Yan', 황권: 'Huang Quan', 장로: 'Zhang Lu',
  양송: 'Yang Song', 양임: 'Yang Ren', 도겸: 'Tao Qian', 조표: 'Cao Bao', 진등: 'Chen Deng',
  진규: 'Chen Gui', 한복: 'Han Fu', 국의: 'Ju Yi', 공융: 'Kong Rong', 왕랑: 'Wang Lang',
  엄백호: 'Yan Baihu', 유요: 'Liu Yao', 장영: 'Zhang Ying', 장연: 'Zhang Yan', 맹획: 'Meng Huo',
  김선: 'Jin Xuan', 한현: 'Han Xuan', 조범: 'Zhao Fan', 유도: 'Liu Du', 사마휘: 'Sima Hui',
  공손탁: 'Gongsun Du', 포신: 'Bao Xin', 왕윤: 'Wang Yun', 허유: 'Xu You', 공손강: 'Gongsun Kang',
  진림: 'Chen Lin', 장각: 'Zhang Jue', 장보: 'Zhang Bao', 장량: 'Zhang Liang',
  황보숭: 'Huangfu Song', 주준: 'Zhu Jun', 노식: 'Lu Zhi', 하진: 'He Jin', 장수: 'Zhang Xiu',
  사섭: 'Shi Xie', 화타: 'Hua Tuo',
};
/* 서양 표기가 겹치는 두 쌍이 있다 —  프롬프트에 지위 설명이 함께 들어가서 갈린다.
 *   장포(張苞, 장비의 아들)  ·  장보(張寶, 황건적)   →  둘 다 Zhang Bao
 *   장익(張翼, 촉의 장수)                            →  Zhang Yi
 * 겹치는 쪽은 SPECIAL_ROLE 이나 EXTRA 로 한 줄 더 붙여 두면 확실해진다. */

/* -------------------------------------------------------------------------
 *  지위를 짐작으로 읽으면 안 되는 인물.
 *
 *  지위는 능력치와 쓰개로 짐작한다(lib/prompt.js 의 roleOf). 그래서 화타처럼
 *  지력이 높고 유건을 쓴 인물이 "책사" 로 읽힌다 —  의원인데.
 *  무장도 문관도 아닌 사람은 여기서 바로잡는다. 근거는 faces-notes 와 열전이다.
 * ---------------------------------------------------------------------- */
const SPECIAL_ROLE = {
  화타:   'a physician of legendary skill, holding no office and wearing no armour',   // 마취 수술을 한 신의
  사마휘: 'a recluse living outside every court, the old teacher who names other men great', // 수경선생
  종요:   'a senior minister of state, revered as the father of regular-script calligraphy', // 해서의 아버지
  장각:   'the founder and prophet of a religious uprising, a Daoist preacher turned warlord', // 태평도 교주
  장보:   'a general of the Yellow Turban religious rebellion, brother to its prophet',
  장량:   'a general of the Yellow Turban religious rebellion, youngest of the three brothers',
  장로:   'the third master of a Daoist church that rules its own territory as a state', // 오두미도
  노식:   'a great classical scholar of the Han, teacher to men who became emperors',   // 유비의 스승
  공융:   'a descendant of Confucius, a famed man of letters holding provincial office', // 공자의 후손
  진림:   'a court writer whose proclamations were weapons in themselves',              // 격문
  맹획:   'the king of the southern tribes, no Han official but a chieftain of his own people',
  초선:   null,  // 게임 데이터에 없음 —  docs/portrait-priority.md 참고
};

/* -------------------------------------------------------------------------
 *  쓰개를 특징표와 다르게 그릴 인물.
 *
 *  vocab.HAT 은 faces.js 의 hat 값을 그대로 옮긴다. 그림에서만 달리 하고 싶을 때
 *  여기에 적으면 그 줄을 대신 쓴다. 덧말(EXTRA)로 부정하면 앞뒤가 부딪히므로
 *  아예 갈아 끼우는 편이 낫다.
 *
 *  ※ 여기 적은 인물은 도트 얼굴(faces.js)과 원화가 어긋난다.
 *    맞추려면 js/faces.js 의 hat 값도 같이 고쳐야 한다 —  게임 코드라 손대지 않았다.
 * ---------------------------------------------------------------------- */
const HAT_OVERRIDE = {
  /* 지금은 비어 있다.
   *
   * 조운에게서 깃을 빼 본 적이 있다. 봉시투구를 쓰는 인물이 넷(손책·여포·마초·조운)이라
   * 축소하면 서로 섞이기 때문이었는데, 깃을 빼자 장수가 아니라 병졸로 보였다.
   * 깃은 장식이 아니라 계급 표식이다 —  실루엣을 가르려고 계급을 지우면 안 된다.
   * 넷을 가르는 일은 깃의 수·색이나 갑옷 색으로 풀어야 한다. */
};

/* 인물별 덧말. extra 는 프롬프트에 붙고, source 는 근거 기록이다. */
const EXTRA = {
  조조: {
    source: 'faces-notes: 키 작고 눈매 가늘며 수염이 아름다웠다는 기록 / bios: "치세의 능신, 난세의 간웅"',
    extra: [
      'a short compact man, not tall, but carrying absolute authority',
      'famously beautiful moustache, carefully combed and drooping past the mouth',
      'narrow appraising eyes that seem to be measuring the viewer, a faint cold amusement',
      'the imperial crown worn by a man who took the throne\'s power without the throne',
    ],
  },
  유비: {
    source: 'faces-notes: 귀가 어깨에 닿았다는 묘사 → 큰 귀·어진 눈 / bios: 돗자리를 팔던 한실 종친',
    extra: [
      'famously long earlobes, unmistakably large, hanging low beside the jaw',
      'a gentle patient face that invites trust, sorrow held behind the eyes',
      'a thin well-kept chin beard, nothing showy about the man',
    ],
  },
  손권: {
    source: 'faces-notes: 자줏빛 수염에 푸른 눈 → 큰 눈·자주색 전포',
    extra: [
      'the famous purple-tinged beard, a reddish violet cast in the whiskers',
      'blue-green eyes, unusual and striking, large and level',
      'deep purple robes, the colour of the Sun house',
      'a young ruler\'s face, square and broad-jawed, already used to being obeyed',
    ],
  },
  관우: {
    source: 'faces-notes: 붉은 얼굴에 두 자 수염, 봉안 → 홍안·긴 얼굴·장수염 24·녹색 두건',
    extra: [
      'the legendary ruddy crimson complexion, the face of a red-faced god of war',
      'a magnificent beard two feet long, silken and combed, falling well past the chest',
      'phoenix eyes — long narrow lids sweeping upward at the outer corners, half-lowered',
      'thick caterpillar brows, a green cloth war-turban above them',
    ],
  },
  장비: {
    source: 'faces-notes: 표범 머리 고리눈 → 최대급 폭·고리눈·범수염',
    extra: [
      'a leopard\'s head — enormously broad and blunt, the widest face of any man here',
      'round staring ring-eyes, whites showing all around the iris, glaring',
      'a tiger\'s beard bristling straight outward in stiff spikes, not combed',
      'roaring temperament barely contained, jaw thrust forward',
    ],
  },
  여포: {
    source: 'faces-notes: "사람 중엔 여포" → 봉시투구·날카로운 눈·크게 돌린 고개',
    extra: [
      'the finest warrior alive and aware of it, arrogance in the set of the mouth',
      'a tall helmet crowned with two enormous pheasant tail plumes sweeping far back',
      'the head turned sharply, chin lifted, looking down the line of the cheekbone',
    ],
  },
  제갈량: {
    source: 'faces-notes: 윤건에 학창의, 백우선 → 마른 긴 얼굴·실눈·백우선·흰 유건',
    extra: [
      'a white silk scholar\'s kerchief and a plain crane-feather robe, no armour, no ornament',
      'holding a white crane-feather fan raised near the chest',
      'a long thin serene face, eyes narrowed in unhurried calculation',
    ],
  },
  사마의: {
    source: 'faces-notes: 낭고상(狼顧相), 노회함 → 크게 돌린 고개·실눈·매부리코·회색 장수염',
    extra: [
      'the wolf-look — shoulders squared away from the viewer while the head turns far back over them to stare straight out, a posture said to mark a man who would devour his master',
      'a hooked nose and grey beard falling long over the chest',
      'narrow lidded eyes giving nothing away, patient beyond patience',
    ],
  },
  주유: {
    source: 'faces-notes: 풍채 당당한 미장부 → 갸름한 턱·아치 눈썹·콧수염만',
    extra: [
      'strikingly handsome, the finest-looking man in the south, but composed rather than soft',
      'a slender tapering jaw, high arched brows, only a trimmed moustache',
      'a commander in his early thirties, silk over light armour',
    ],
  },
  동탁: {
    source: 'faces-notes: 미오에 곡식을 쌓아둔 비대한 폭군 → 최대 폭·살찜·고리눈·면류관',
    extra: [
      'grossly fat, a thick neck swallowing the jaw, heavy jowls sagging',
      'small cruel eyes set in the fleshy face, glaring out',
      'an imperial crown worn by a butcher, gaudy and undeserved',
    ],
  },
  조운: {
    source: 'lore: 유비의 주기(主騎)로 시작한 근위 장수. "진짜 미덕은 무용보다 절제였다 — ' +
            '기곡에서 물러설 때 손실을 가장 적게 낸 장수가 그였다" / ' +
            'bios: 온몸이 담덩어리. 장판파에서 아두를 품에 안고 뚫었다. 평생 사사로운 재물을 탐하지 않았다',
    extra: [
      'a guard commander before ever a field general — the one man trusted to carry his lord\'s infant son out of a lost battle',
      'a plain steady soldier\'s face, sober and unadorned, disciplined rather than beautiful',
      'level watchful eyes that take in the whole field before anything else, the look of a man who counts the cost before he moves',
      'the mouth closed and quiet, no boast anywhere in him',
      'clean-shaven, hair drawn back tight and correct, armour plain and scrupulously kept with no ornament at all',
      'courage without recklessness — an officer who holds the line, follows the plan, and brings his men back',
    ],
  },
  마초: {
    source: 'bios: 서량의 비단 장수 —  비단은 갑옷이지 얼굴이 아니다 / ' +
            'lore: 관중에서 먼저 거병해 일족이 몰살당했다. 위수에서 조조를 궁지에 몰았다 / ' +
            'faces-notes: 젊은 얼굴·날카로운 눈·꿩깃 투구',
    extra: [
      'a young frontier warlord at the very height of his vigour, commanding a great host of Liang cavalry and Qiang tribesmen who called him a god of war',
      'the man who drove Cao Cao to the far bank of the Wei and made him cut off his own beard and throw away his robe to escape',
      'his grandmother was a Qiang woman and it shows plainly in the bone — a deep heavy brow ridge, high hard cheekbones set wide, a strong straight nose and a squarer heavier jaw than any Han courtier carries',
      'a big-boned masculine face, broad through the temples and the jaw, nothing fine-featured about it',
      'open-hearted and swaggering, chin up and shoulders squared, grinning at the odds — a young man who has never once doubted himself',
      'bright bold eyes full of dash and appetite, alight with the pleasure of a fight he expects to win',
      'high wind-burnt colour across the cheekbones from desert sun, the skin roughened but young and taut, no lines of age anywhere',
      'a thick strong neck and heavy square shoulders, the build of a man raised on horseback since boyhood',
      'the splendour of "Splendid Ma Chao" is in the brocade and silver of his armour and in his bearing, not in a pretty face',
    ],
  },
  황충: {
    source: 'faces-notes: 늙어서도 활을 당긴 노장 → 흰 수염·매부리코·투구',
    extra: [
      'an old bowman past sixty, deeply weathered, still hard as rope',
      'a broad white beard and a hooked nose under an iron helmet',
    ],
  },
  하후돈: {
    source: 'faces-notes: 화살에 왼눈을 잃음 → 안대 / bios: 그 눈알을 삼키며 물러서지 않았다',
    extra: [
      'a black leather patch covering the lost left eye, the strap crossing the brow',
      'the remaining right eye fierce and wide, unflinching',
      'a heavy squared jaw, thick untamed brows',
    ],
  },
  손책: {
    source: 'faces-notes: 소패왕, 스물여섯의 젊음 → 갸름한 턱·수염 없음·웃는 입',
    extra: [
      'the Little Conqueror, barely twenty-six, clean-shaven and grinning with confidence',
      'a bright open face that men followed cheerfully, plumed helmet',
    ],
  },
  원소: {
    source: 'faces-notes: 사세삼공의 명문, 겉으로 너그러움 → 긴 얼굴·아치 눈썹·어진 눈·면류관',
    extra: [
      'four generations of ministers behind him and every inch of it in his bearing',
      'a long handsome face, arched brows, a mild generous expression that hides indecision',
    ],
  },
  원술: {
    source: 'faces-notes: 옥새를 품고 칭제한 사치 → 살찐 얼굴·졸린 눈·처진 눈썹·면류관',
    extra: [
      'soft and fat from luxury, heavy drooping lids, a petulant downturned mouth',
      'wearing an emperor\'s crown he had no right to, over-decorated silks',
    ],
  },
  장료: {
    source: 'faces-notes: 오자양장의 으뜸, 합비의 위엄 → 긴 얼굴에 날카로운 눈·덥수룩한 눈썹',
    extra: [
      'the first of the Five Elite Generals, a long severe face',
      'sharp eyes under heavy shaggy brows, a full beard, veteran iron helm',
    ],
  },
  왕윤: {
    source: 'faces-notes: 연환계로 동탁을 제거한 사도 → 백장수염·일자 눈썹·째려보는 눈·관복',
    extra: [
      'an aged Han minister in full court dress, the last honest man in a rotten capital',
      'a long white beard, level brows, a hard unforgiving stare',
    ],
  },
  육손: {
    source: 'faces-notes: 서생이라 얕보인 젊은 도독 → 최소급 폭·아치 눈썹·수염 없음',
    extra: [
      'young enough to be dismissed as a bookish scholar, and calmly aware of it',
      'a narrow beardless face, arched brows, scholar\'s cap rather than a helmet',
    ],
  },
};

module.exports = { ROMAN, EXTRA, SPECIAL_ROLE, HAT_OVERRIDE };
