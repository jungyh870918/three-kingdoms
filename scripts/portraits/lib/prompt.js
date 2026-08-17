/* =========================================================================
 *  프롬프트 조립 —  3층 구조
 *
 *    1층 공통 스타일   assets/portraits/prompts/style_base.txt  (전원 공통)
 *    2층 인물 고정 속성 js/faces.js 특징표를 영어 묘사로 옮긴 것 + 손질(overrides)
 *    3층 출력 제약     흉상·3/4 정면·어두운 배경·축소 견딤·글자 없음
 *
 *  2층이 특징표에서 나오므로 도트 얼굴과 원화가 같은 근거를 공유한다.
 *  특징표를 고치면 프롬프트도 따라 바뀐다 —  두 벌을 따로 관리하지 않는다.
 * ========================================================================= */
'use strict';
const fs = require('fs');
const path = require('path');
const V = require('./vocab');
const { ROMAN, EXTRA, SPECIAL_ROLE, HAT_OVERRIDE } = require('./overrides');
const { ageBand } = require('./roster');

const ROOT = path.join(__dirname, '..', '..', '..');
const PROMPTS = path.join(ROOT, 'assets', 'portraits', 'prompts');

function readLines(file) {
  const p = path.join(PROMPTS, file);
  if (!fs.existsSync(p)) return [];
  return fs.readFileSync(p, 'utf8').split('\n')
    .map(s => s.trim()).filter(s => s && !s.startsWith('#'));
}
const styleBase = () => readLines('style_base.txt');
const negative = () => readLines('negative.txt');

/* 3층 —  출력 제약. 어떤 인물이든 똑같이 붙는다. */
const CONSTRAINTS = [
  'single figure alone, one head only',
  'bust crop: shoulders included, arms and hands out of frame except where noted',
  'no text, no letters, no signature, no watermark, no painted border',
];

/* -------------------------------------------------------------------------
 *  지위 —  능력치와 쓰개에서 읽는다. 문관인지 무장인지가 옷과 자세를 가른다.
 * ---------------------------------------------------------------------- */
const CIVIL_HATS = new Set(['gwan', 'silk', 'crown', 'daoist']);
const HELMETS = new Set(['helm', 'facehelm', 'phoenixhelm']);
function roleOf(row, F) {
  const [mu, ji, jeong] = row.stats || [];
  const civil = CIVIL_HATS.has(F.hat);
  /* 짐작으로 읽으면 안 되는 인물이 먼저다 (의원·은자·도사·문인) */
  if (SPECIAL_ROLE[row.name]) return SPECIAL_ROLE[row.name];
  if (F.hat === 'daoist') return 'a Daoist priest who commands men as well as rites';
  if (row.is_ruler) return civil ? 'a warlord and ruler of men, seated in his own court'
                                 : 'a warlord who still rides at the head of his own army';
  if (civil && ji >= 85) return 'a chief strategist, a civil officer whose weapon is counsel';
  if (civil && jeong >= 78) return 'a senior civil administrator of the Han court';
  if (civil) return 'a civil officer in court service';
  if (mu >= 88) return 'a front-rank general who fights at the head of the charge';
  if (mu >= 70) return 'a field commander of the line';
  return 'an officer in service';
}

/* -------------------------------------------------------------------------
 *  2층 —  특징표 한 벌을 영어 묘사 줄로 편다.
 * ---------------------------------------------------------------------- */
function characterLines(row, F, opts = {}) {
  const out = [];
  const name = row.name;
  const roman = ROMAN[name];

  /* 신원 */
  const who = roman
    ? `${roman}, ${roleOf(row, F)}`
    : `a Chinese officer of the Three Kingdoms era, ${roleOf(row, F)}`;
  out.push(opts.noNames && roman ? `a Chinese officer of the Three Kingdoms era, ${roleOf(row, F)}` : who);

  /* 나이 */
  out.push(ageBand(F).text);

  /* 고개 각도와 빛 —  특징표의 yaw·bgStyle 에서 나온다.
   * 이 두 줄이 인물마다 달라야 181장이 같은 그림으로 보이지 않는다. */
  out.push(V.headTurn(F.yaw));
  out.push(V.LIGHT[F.bgStyle] || V.LIGHT[0]);

  /* 골격 —  실루엣의 뿌리. 폭과 길이를 함께 말해야 얼굴형이 갈린다. */
  const face = V.FACE[F.face] || V.FACE[1];
  const jaw = V.JAW[F.jaw] || V.JAW[0];
  const wide = F.jawWidthMul >= 1.10 ? ', a notably wide heavy jaw'
             : F.jawWidthMul <= 0.90 ? ', a notably narrow tapering jaw' : '';
  const tall = F.headH >= 58 ? ', a long vertical face' : F.headH <= 47 ? ', a short compact face' : '';
  out.push([`${face}, ${jaw}${wide}${tall}`, V.faceWidth(F.headW)].filter(Boolean).join(', '));

  /* 피부·머리 */
  out.push([V.SKIN[F.skin], V.HAIR[F.hair]].filter(Boolean).join(', '));

  /* 이목구비 —  배치(간격·높이·광대)까지 말해야 얼굴이 서로 달라진다 */
  const brow = F.browBushy ? V.FLAG.browBushy : (V.BROW[F.brow] || null);
  out.push([brow, V.EYE[F.eye], V.NOSE[F.nose], V.MOUTH[F.mouth]].filter(Boolean).join(', '));
  const set = [V.eyeSet(F.eyeSpacing), V.browSet(F.browHeight), V.cheekSet(F.cheekY)].filter(Boolean);
  if (set.length) out.push(set.join(', '));

  /* 수염 —  길이가 적혀 있으면 살린다 */
  let beard = V.BEARD[F.beard] || V.BEARD.none;
  if (F.beardLen >= 22) beard = beard.replace('falling onto the chest', 'falling to the waist, extraordinarily long');
  out.push(beard);

  /* 쓰개와 어깨 —  축소했을 때 남는 유일한 단서 */
  const shoulderKey = F.shoulder || V.HAT_TO_SHOULDER[F.hat] || 'robe';
  const robeColour = V.COLOR[F.robe] || 'muted';
  out.push(`wearing ${HAT_OVERRIDE[name] || V.HAT[F.hat] || V.HAT.wrap}`);
  out.push(`${V.SHOULDER[shoulderKey] || V.SHOULDER.robe}, in ${robeColour} cloth`);
  /* color 는 쓰개·장식의 색이다. 무엇에 붙은 색인지는 쓰개에 따라 다르다 —
   * 문관에게 "금속 장식" 이라 하면 갑옷을 입혀 놓고,
   * 깃털관을 쓴 맹획에게 "투구 장식" 이라 하면 없는 투구를 씌운다. */
  if (F.color && V.COLOR[F.color] && F.color !== F.robe) {
    const where = HELMETS.has(F.hat) ? 'metal fittings on the helmet'
                : CIVIL_HATS.has(F.hat) ? 'trim and cap ornament'
                : 'ornaments and trim on the headdress';
    out.push(`${V.COLOR[F.color]} ${where}`);
  }

  /* 표식 */
  ['scar', 'fat', 'irisDark', 'earring', 'ear', 'fan'].forEach(k => { if (F[k]) out.push(V.FLAG[k]); });

  /* 세력별 배경은 넣지 않는다.
   * 한때 인물 뒤에 그 세력의 땅을 깔아 보았으나, 배경이 화면을 차지하자 얼굴이
   * 그림의 주인이 아니게 되고 개성이 죽었다. 어휘는 vocab.js 에 남겨 두었다
   * (REGION_BG·FACTION_BG) —  반신 규약으로 돌아갈 때 다시 쓴다. */

  /* 손질 —  근거 있는 덧말 */
  if (EXTRA[name]) out.push(...EXTRA[name].extra);

  return out.filter(Boolean);
}

/* -------------------------------------------------------------------------
 *  최종 프롬프트 —  세 층을 잇는다.
 * ---------------------------------------------------------------------- */
function finalPrompt(row, F, opts = {}) {
  const lines = [...styleBase(), ...characterLines(row, F, opts), ...CONSTRAINTS];
  return lines.join(', ').replace(/\s+/g, ' ').trim();
}

module.exports = { styleBase, negative, characterLines, finalPrompt, CONSTRAINTS, roleOf };
