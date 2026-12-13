/* 앱에 넣을 글꼴을 받아 app/fonts 에 둔다 — 웹은 CDN 에서 읽지만 앱은 오프라인에서도 같아야 한다.
 *
 *   node app/scripts/fetch-fonts.mjs
 *
 * 웹(index.html · css/style.css)이 읽는 것과 같은 출처 · 같은 판:
 *   Noto Serif KR 500 · 700 · 900  — Google Fonts (SIL OFL 1.1)
 *   Pretendard Variable 1.3.9      — jsDelivr / orioncactus/pretendard (SIL OFL 1.1)
 *   Galmuri11 · Galmuri14          — jsDelivr / quiple/galmuri (SIL OFL 1.1) — 지도 · 전장 캔버스의 작은 글씨
 * 유니코드 구간별로 잘린 woff2 를 그대로 받는다 — WebView 가 화면에 나온 글자의 조각만 읽는다.
 * 다 받으면 app/fonts/fonts.css 하나로 묶고, build-www.mjs 가 index.html 의 CDN 링크를 이것으로 바꾼다.
 */
import { mkdirSync, writeFileSync, rmSync, readdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const APP = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(APP, 'fonts');
/* Google Fonts 는 브라우저를 보고 형식을 고른다 — woff2 를 받으려고 일반 크롬 이름을 댄다 */
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36';

const SOURCES = [
  { dir: 'noto-serif-kr', css: 'https://fonts.googleapis.com/css2?family=Noto+Serif+KR:wght@500;700;900&display=swap' },
  { dir: 'pretendard', css: 'https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css' },
  { dir: 'galmuri', css: 'https://cdn.jsdelivr.net/gh/quiple/galmuri/dist/galmuri.css', families: ['Galmuri11', 'Galmuri14'] },
];

async function get(url, type) {
  const r = await fetch(url, { headers: { 'User-Agent': UA } });
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  return type === 'text' ? r.text() : Buffer.from(await r.arrayBuffer());
}

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
const parts = [];
let files = 0;
for (const s of SOURCES) {
  let css = await get(s.css, 'text');
  /* 고른 이름만 — @font-face 단위로 자른다 */
  if (s.families) {
    css = (css.match(/@font-face\s*{[^}]*}/g) || [])
      .filter(b => s.families.some(f => new RegExp(`font-family:\\s*['"]?${f}['"]?\\s*;`).test(b))).join('\n');
  }
  mkdirSync(join(OUT, s.dir), { recursive: true });
  const urls = [...new Set([...css.matchAll(/url\(\s*['"]?([^'")]+)['"]?\s*\)/g)].map(m => m[1]))];
  const map = new Map();
  for (const u of urls) {
    const abs = new URL(u, s.css).href;
    if (!/\.(woff2|woff|ttf|otf)(\?|$)/.test(abs) && !abs.includes('fonts.gstatic.com')) continue;
    const ext = (abs.match(/\.(woff2|woff|ttf|otf)(?:\?|$)/) || [, 'woff2'])[1];
    const name = createHash('sha1').update(abs).digest('hex').slice(0, 12) + '.' + ext;
    writeFileSync(join(OUT, s.dir, name), await get(abs));
    map.set(u, `${s.dir}/${name}`);
    files++;
  }
  css = css.replace(/url\(\s*['"]?([^'")]+)['"]?\s*\)/g, (m, u) => map.has(u) ? `url('${map.get(u)}')` : m);
  /* woff2 만 받았으니 다른 형식 대체 줄은 걷는다 */
  parts.push(`/* ${s.css} */\n${css}`);
}
writeFileSync(join(OUT, 'fonts.css'), `/* 자동 생성 — node app/scripts/fetch-fonts.mjs. 손으로 고치지 않는다 */\n${parts.join('\n\n')}\n`);

let bytes = 0;
(function walk(d) { for (const e of readdirSync(d)) { const p = join(d, e), st = statSync(p); if (st.isDirectory()) walk(p); else bytes += st.size; } })(OUT);
console.log(`fonts: 파일 ${files}개 · ${(bytes / 1048576).toFixed(1)} MB → ${OUT}`);
