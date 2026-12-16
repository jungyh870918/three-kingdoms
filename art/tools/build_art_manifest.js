// assets/art/ 아래 승인 자산을 훑어 js/artmap.js 를 쓴다 — 게임은 여기 적힌 것만 부른다(404 없음).
// usage: node art/tools/build_art_manifest.js
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../..');
const A = path.join(ROOT, 'assets/art');
const ls = d => fs.existsSync(path.join(A, d)) ? fs.readdirSync(path.join(A, d)).filter(f => /\.(webp|png|jpg)$/.test(f)).sort() : [];
const rel = (d, f) => `assets/art/${d}/${f}`;
const stem = f => f.replace(/\.(webp|png|jpg)$/, '');

const art = { portraits: {}, stages: {}, scenes: {}, map: null, ui: {}, icons: {}, sprites: {}, figures: {}, title: null, battle: {}, iso: {}, actors: {}, fg: {}, field: {}, cast: {}, sets: {}, props: {}, prologue: {}, castMeta: {}, city: {}, cityMeta: {}, duel: {} };
for (const f of ls('portraits')) art.portraits[stem(f)] = rel('portraits', f);
for (const f of ls('stages')) art.stages[stem(f)] = rel('stages', f);
for (const f of ls('scenes')) art.scenes[stem(f)] = rel('scenes', f);
for (const f of ls('ui')) art.ui[stem(f)] = rel('ui', f);
for (const f of ls('icons')) art.icons[stem(f)] = rel('icons', f);
for (const f of ls('battle')) art.battle[stem(f)] = rel('battle', f);
for (const f of ls('sprites')) art.sprites[stem(f)] = rel('sprites', f);
for (const f of ls('figures')) art.figures[stem(f)] = rel('figures', f);
for (const d of ['iso', 'actors', 'fg', 'field', 'cast', 'sets', 'props', 'prologue', 'city', 'duel']) for (const f of ls(d)) art[d][stem(f)] = rel(d, f);
/* 무대 배우의 키 재기 (art/tools/cast_export.py) */
const cm = path.join(A, 'cast/_meta.json');
if (fs.existsSync(cm)) art.castMeta = JSON.parse(fs.readFileSync(cm, 'utf8'));
/* 성 안 그림의 누를 자리 · 이름패 자리 (손으로 잡은 다각형, js/cityview.js) */
const ym = path.join(A, 'city/_meta.json');
if (fs.existsSync(ym)) art.cityMeta = JSON.parse(fs.readFileSync(ym, 'utf8'));
const maps = ls('map');
if (maps.length) {
  const pick = n => maps.find(f => stem(f) === n);
  art.map = { base: pick('china') ? rel('map', pick('china')) : rel('map', maps[0]), seasons: [] };
  ['spring', 'summer', 'autumn', 'winter'].forEach((s, i) => { const f = pick('china_' + s); if (f) art.map.seasons[i] = rel('map', f); });
  /* 2차 — 가까이 보는 회화 지형 (art/tools/map_relief.py). 있으면 게임은 이것을 훑는 지도로 쓴다 */
  if (pick('relief') || pick('relief_spring')) {
    art.map.relief = { base: rel('map', pick('relief') || pick('relief_spring')), seasons: [] };
    ['spring', 'summer', 'autumn', 'winter'].forEach((s, i) => { const f = pick('relief_' + s); if (f) art.map.relief.seasons[i] = rel('map', f); });
  }
}
const t = ls('title');
if (t.length) art.title = rel('title', t[0]);

const out = `/* 자동 생성 — node art/tools/build_art_manifest.js
 * 승인된 회화 자산 목록. 손으로 고치지 않는다. 기준은 art/BIBLE.md */
const PAINT = ${JSON.stringify(art, null, 1)};
`;
fs.writeFileSync(path.join(ROOT, 'js/artmap.js'), out);
console.log('js/artmap.js', Object.fromEntries(Object.entries(art).map(([k, v]) => [k, v && typeof v === 'object' ? Object.keys(v).length : v ? 1 : 0])));
