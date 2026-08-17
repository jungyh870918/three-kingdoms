/* =========================================================================
 *  특징표 낱말 → 영어 화상 묘사
 *
 *  js/faces.js 가 쓰는 낱말을 그대로 열쇠로 삼는다. 도트 얼굴과 원화가
 *  같은 근거에서 나와야 두 초상이 같은 인물로 보인다.
 *  낱말이 늘어나면 여기에만 한 줄 더하면 된다 —  181명 전원이 자동으로 따라온다.
 * ========================================================================= */
'use strict';

/* 얼굴형 : js/faces.js 의 face 0~4 */
const FACE = [
  'round full face',
  'long oval face',
  'square blocky face',
  'broad heavy-jawed face',
  'gaunt narrow face',
];

/* 턱 : jaw 0~2 */
const JAW = ['rounded chin', 'angular squared chin', 'pointed tapering chin'];

const EYE = {
  open:    'calm wide-open eyes, steady gaze',
  big:     'large round eyes with a fierce glint',
  thin:    'narrow slit eyes, hooded lids',
  sharp:   'keen sharply-cut eyes, hawk-like',
  gentle:  'soft kindly eyes, warm and unhurried',
  closed:  'eyes almost closed, expression withheld',
  smile:   'crescent smiling eyes',
  glare:   'hard glaring eyes under a low brow',
  sanpaku: 'unsettling eyes showing white beneath the iris',
  sleepy:  'heavy drowsy lids, slack gaze',
  droop:   'downturned weary eyes',
  small:   'small deep-set eyes',
  patch:   'a black leather patch over the left eye, the right eye fierce and undimmed',
};

const BROW = {
  arch:    'gracefully arched brows',
  flat:    'straight level brows',
  raised:  'brows raised at the outer ends',
  drooped: 'brows falling away at the outer ends',
  thick:   'heavy thick brows',
};

const NOSE = {
  straight: 'straight nose',
  hook:     'hooked aquiline nose',
  wide:     'broad flat-bridged nose',
  long:     'long high-bridged nose',
  small:    'small short nose',
};

const MOUTH = {
  closed: 'lips closed evenly',
  firm:   'mouth set in a hard line',
  frown:  'downturned mouth, sour set',
  open:   'mouth open mid-shout',
  smile:  'faint knowing smile',
};

/* 수염 —  실루엣을 가르는 가장 큰 요소라 길이·부피를 분명히 적는다 */
const BEARD = {
  none:      'clean-shaven',
  mustache:  'a trimmed drooping moustache only, chin bare',
  goatee:    'a neat pointed chin beard with thin moustache',
  full:      'a full square-cut beard covering the jaw',
  long:      'a long beard falling onto the chest',
  bushy:     'a wild bristling beard flaring outward',
  whitelong: 'a long snow-white beard falling onto the chest',
  whisker:   'thick sideburns joining a short beard',
};

/* 관·투구 —  95x110 에서도 남는 유일한 실루엋 단서라 가장 자세히 적는다 */
const HAT = {
  crown:       'an imperial mianguan crown: a flat rectangular board over the head with strings of jade beads hanging in front',
  gwan:        'a Han court official\'s black lacquered cap (jinxian guan) with a stepped ridge',
  helm:        'a Han-dynasty iron war helmet with a domed crown and hanging cheek guards',
  facehelm:    'a heavy iron helmet with hinged face-guard plates framing the cheeks',
  phoenixhelm: 'a burnished helmet crowned with two very long pheasant tail plumes sweeping back',
  silk:        'a white silk scholar\'s kerchief (lunjin) folded over the head',
  warcloth:    'a cloth war-turban bound tightly over the head, knotted at the front',
  wrap:        'a plain dark head cloth wrapped close to the skull',
  topknot:     'bare-headed, hair bound into a high topknot',
  daoist:      'a Daoist priest\'s dark cap over coiled hair',
  feather:     'a southern tribal headdress of long feathers and bone ornaments',
  fur:         'a fur-trimmed frontier cap of the northern marches',
  bare:        'bare-headed, coarse hair loose and unbound',
};

const SKIN = {
  tan:    'weathered tan skin',
  bronze: 'sun-darkened bronze skin',
  pale:   'pale indoor complexion',
  dark:   'dark swarthy skin',
  sallow: 'sallow unhealthy complexion',
  red:    'a famously ruddy red complexion',
};

const HAIR = {
  black: 'black hair',
  brown: 'dark brown hair',
  gray:  'greying hair at the temples',
  white: 'white hair',
};

/* 전포 색 —  세력색이 아니라 인물 개인의 옷 색이다 */
const COLOR = {
  crimson: 'deep crimson', red: 'red', black: 'black', blue: 'dark blue',
  teal: 'blue-green teal', white: 'off-white', purple: 'deep purple',
  green: 'dark green', brown: 'earth brown', gold: 'gold', yellow: 'ochre yellow',
  silver: 'silvered', iron: 'dark iron', steel: 'steel grey', bronze: 'bronze',
};

/* 어깨 —  관모 쓴 문관은 court(관복), 나머지는 투구/전포에서 유추한다 */
const SHOULDER = {
  court: 'wide court robes with a stiff collar',
  robe:  'layered silk robes',
  scale: 'scale armour over the shoulders',
  mail:  'iron lamellar armour',
  pauldron: 'broad armoured pauldrons',
  fur:   'a fur mantle over the shoulders',
};

/* 관/투구에서 어깨 차림을 유추한다 (shoulder 가 적히지 않은 인물용) */
const HAT_TO_SHOULDER = {
  crown: 'court', gwan: 'court', silk: 'robe', daoist: 'robe',
  helm: 'scale', facehelm: 'mail', phoenixhelm: 'scale',
  warcloth: 'scale', topknot: 'scale', bare: 'scale', wrap: 'robe',
  fur: 'fur', feather: 'fur',
};

/* 표식 */
const FLAG = {
  scar:     'an old scar across the face',
  fat:      'a heavy fleshy build, thick neck and jowls',
  young:    'visibly young, smooth unlined face',
  irisDark: 'very dark irises, almost black',
  earring:  'a metal ring in one ear',
  ear:      'notably large earlobes',
  fan:      'holding a white crane-feather fan at chest height',
  browBushy:'bushy untamed brows',
};

/* =========================================================================
 *  개인차 —  전원이 같은 그림이 되지 않게 하는 값들.
 *
 *  여기 있는 것은 전부 js/faces.js 에 이미 인물별로 적혀 있던 값이다.
 *  도트 얼굴은 이 값으로 고개를 돌리고 광대를 올리고 배경을 칠하는데,
 *  프롬프트는 그동안 이것을 하나도 쓰지 않아 181명이 같은 각도·같은 빛으로 나왔다.
 *
 *  ※ 얼굴형·턱폭과 달리 이 값들은 "구도" 를 가른다. 그래서 1층(공통 스타일)에서
 *    빼고 2층(인물)으로 옮겼다. 빛의 성질은 공통, 빛의 방향은 개인이다.
 * ========================================================================= */

/* 고개 각도 —  faces.js 의 yaw (-6~+6). 부호가 방향, 크기가 정도다. */
function headTurn(yaw = 0) {
  const a = Math.abs(yaw);
  const side = yaw < 0 ? 'his right' : 'his left';
  if (a <= 1) return 'facing the viewer almost squarely, only the faintest turn of the head';
  if (a <= 3) return `the head turned in three-quarter view toward ${side}, one cheek beginning to recede`;
  return `the head turned well round toward ${side}, close to profile, the far eye only just visible`;
}

/* 조명과 배경 —  faces.js 의 bgStyle 0~5.
 * 도트 초상의 배경 처리와 같은 뜻을 그림의 빛으로 옮긴 것이다. */
const LIGHT = [
  'lit from high above, the brow and cheekbones catching the light while the jaw sinks into shadow',   // 0 위밝음
  'lit low from beneath, the light climbing the jaw and throat, the brow left dark',                    // 1 아래밝음
  'a faint halo of light behind the head separating him from the ground, the face itself in soft shadow', // 2 후광
  'lit sharply from the upper left on a diagonal, a hard division running across the face',             // 3 대각
  'a single band of light across the eyes, the crown of the head and the chest falling away dark',      // 4 가로띠
  'lit hard from one side, half the face in full light and half swallowed by shadow',                   // 5 옆
];

/* 얼굴 폭 —  faces.js 의 headW (38~60). 세로 길이(headH)와 짝을 이룬다. */
function faceWidth(w = 49) {
  if (w <= 43) return 'an unusually narrow face, the temples close together';
  if (w <= 47) return 'a narrow face';
  if (w >= 56) return 'an exceptionally broad face, wide across the temples and cheekbones';
  if (w >= 52) return 'a broad face';
  return null;                       // 보통 폭은 굳이 말하지 않는다
}

/* 눈 간격 —  eyeSpacing (-3~+3) */
function eyeSet(v = 0) {
  if (v <= -2) return 'close-set eyes, crowding the bridge of the nose';
  if (v >= 2) return 'wide-set eyes, far apart across a broad bridge';
  return null;
}

/* 눈썹 높이 —  browHeight (-2~+2) */
function browSet(v = 0) {
  if (v <= -1) return 'brows sitting low and heavy over the eyes';
  if (v >= 1) return 'brows set high above the eyes, leaving a broad lid';
  return null;
}

/* 광대 높이 —  cheekY (-0.04~+0.04) */
function cheekSet(v = 0) {
  if (v <= -0.02) return 'high hard cheekbones';
  if (v >= 0.02) return 'low soft cheeks';
  return null;
}

/* =========================================================================
 *  세력별 배경 —  반신 초상의 뒤를 채운다.
 *
 *  목업(docs/mockups/m3-officer)의 무장 상세 화면은 인물 뒤에 풍경이 깔린다.
 *  세력마다 다른 땅을 두어 화면을 풍성하게 하되, 셋을 못 박아 한 벌로 묶는다 —
 *    ① 언제나 어둡고 채도를 죽인다   ② 초점을 흐려 인물과 다투지 않는다
 *    ③ 인물의 실루엣을 먹지 않는다 (머리·관 뒤는 특히 비워 둔다)
 *  이 셋이 지켜지면 배경이 달라도 한 벌로 보인다.
 * ========================================================================= */
const FACTION_BG = {
  위: 'far behind him the northern plain in winter — bare wind-bent reeds, a walled watchtower ' +
      'small on the horizon under a cold grey sky, everything drained to slate and pale ochre',
  촉: 'far behind him the mountains of Shu — steep pine ridges stacked in mist, a plank road ' +
      'threading a gorge, everything drained to deep green and grey',
  오: 'far behind him the great river of the south — water haze, the mast and sail of a war junk ' +
      'dissolving in mist, reed banks, everything drained to blue-green and pewter',
  군웅: 'far behind him a burnt-out Han city — broken roof beams, a scorched gate tower, dust ' +
        'hanging in the air, everything drained to brown and smoke grey',
  재야: 'far behind him quiet country — a bamboo stand and a thatched roof half lost in evening ' +
        'haze, everything drained to muted green and grey',
};

/* -------------------------------------------------------------------------
 *  군웅은 한 덩어리로 두면 절반이 같은 배경이 된다. 섬기는 군주로 땅을 나눈다.
 *  열쇠는 roster 의 faction (그 인물이 가장 자주 속한 군주) 이다.
 *  여기 없는 군주는 위의 FACTION_BG 로 떨어진다.
 * ---------------------------------------------------------------------- */
const REGION_BG = {};
const region = (text, ...rulers) => rulers.forEach(r => { REGION_BG[r] = text; });

region('far behind him the plain of Hebei — a sea of dry reeds under a wide flat sky, the earthworks ' +
       'of a siege line low on the horizon, everything drained to straw and grey',
       '원소', '원담', '원상', '원희', '한복', '장연');

region('far behind him Jing province — a slow wide river through willow and reed, the tiled eaves of ' +
       'a river tower in the haze, everything drained to green-grey and pewter',
       '유표', '김선', '한현', '유도', '조범');

region('far behind him the passes of Yi province — a fortified gate wedged between cliffs, plank ' +
       'roads pinned to the rock, everything drained to stone grey and dull green',
       '유장');

region('far behind him Hanzhong — a Daoist shrine roof among bare crags, prayer streamers hanging ' +
       'still, everything drained to ochre and slate',
       '장로');

region('far behind him the Liang frontier — bare loess hills and drifting sand, the felt tents of ' +
       'Qiang tribesmen small in the distance, everything drained to dust yellow and brown',
       '마등', '한수', '마초');

region('far behind him the northern marches — snow on bare birch and a timber palisade, the ground ' +
       'frozen hard, everything drained to white, grey and iron',
       '공손찬', '공손강', '공손탁');

region('far behind him the burning capital — the broken roof beams and scorched gate towers of ' +
       'Luoyang, dust and smoke hanging, everything drained to brown and smoke grey',
       '동탁', '이각', '여포', '하진', '왕윤');

region('far behind him Huainan — full granaries and a gaudy new pavilion raised too quickly, ' +
       'everything drained to dull gold and brown',
       '원술');

region('far behind him a peasant rising — yellow banners and yellow dust, a crowd of straw hats ' +
       'dissolving into the haze, everything drained to ochre and dun',
       '장각');

region('far behind him Xu province — flat farmland and a long low city wall, willows by the moat, ' +
       'everything drained to grey-green and clay',
       '도겸');

region('far behind him the southern jungle — heavy broad leaves and carved wooden posts, wet heat ' +
       'hanging visibly in the air, everything drained to dark green and umber',
       '맹획');

region('far behind him Jiaozhou — a southern harbour, palm and sail, the sea flat and pale beyond, ' +
       'everything drained to washed blue and sand',
       '사섭');

region('far behind him the eastern coast — grey sea, fishing boats drawn up, a low headland, ' +
       'everything drained to pewter and pale grey',
       '공융', '유요', '엄백호', '왕랑');

/* 사람이 읽는 자리(검수 시트·작업표)에 쓰는 우리말 이름.
 * docs/faces-notes.md 가 쓰는 말을 그대로 따랐다. */
const HAT_KO = {
  crown: '면류관', gwan: '관모', helm: '투구', facehelm: '면갑투구',
  phoenixhelm: '봉시투구', silk: '유건', warcloth: '전건', wrap: '두건',
  topknot: '상투', daoist: '도관', feather: '깃털관', fur: '모피관', bare: '맨머리',
};
const BEARD_KO = {
  none: '수염 없음', mustache: '콧수염', goatee: '염소수염', full: '턱수염',
  long: '장수염', bushy: '범수염', whitelong: '백장수염', whisker: '구레나룻',
};

module.exports = { FACE, JAW, EYE, BROW, NOSE, MOUTH, BEARD, HAT, SKIN, HAIR,
                   COLOR, SHOULDER, HAT_TO_SHOULDER, FLAG, HAT_KO, BEARD_KO,
                   headTurn, LIGHT, faceWidth, eyeSet, browSet, cheekSet, FACTION_BG, REGION_BG };
