// js/map.js 의 지리 상수(정규화 좌표)를 JSON 으로 뽑는다 — 지도 가이드 렌더용.
// usage: node art/tools/dump_map_geo.js > art/map/geo.json
const fs = require('fs'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, '../../js/map.js'), 'utf8');
const pick = name => {
  const m = src.match(new RegExp(`const ${name} = (\\[[\\s\\S]*?\\]);\\n`));
  if (!m) throw new Error('no ' + name);
  return Function(`return ${m[1]}`)();
};
const out = {};
for (const k of ['MAINLAND', 'LIAODONG', 'ISLES', 'RIVERS', 'LAKES', 'MOUNTAINS']) out[k] = pick(k);
const data = fs.readFileSync(path.join(__dirname, '../../js/data.js'), 'utf8');
out.CITIES = [...data.matchAll(/\{ id: (\d+),\s+name: '([^']+)',\s+nx: ([\d.]+), ny: ([\d.]+), t: '(\w)', size: (\d)/g)]
  .map(m => ({ id: +m[1], name: m[2], nx: +m[3], ny: +m[4], t: m[5], size: +m[6] }));
console.log(JSON.stringify(out));
