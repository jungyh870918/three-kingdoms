/* 앱 껍데기(Capacitor)에 넣을 웹 파일을 app/www 로 모은다.
 *
 *   node app/scripts/build-www.mjs        (또는 app 폴더에서 npm run www)
 *
 * 게임은 빌드 단계가 없는 정적 웹이다. 저장소 뿌리에서 «게임이 실제로 읽는 것»만 고른다:
 *   index.html · favicon.png · css/ · js/ · assets/art/ (승인된 그림, 52MB 안팎)
 * 넣지 않는 것: assets/portraits/ (후보 · 원본 · 보고서 — 작업 재료 485MB), art/ (생성 도구 · 원화), docs/ 등.
 * 게임이 읽는 그림 목록은 js/artmap.js (PAINT) 가 정한다 — 거기 없는 파일은 assets/art 안에 있어도 쓰이지 않는다.
 *
 * www 는 매번 지우고 새로 만든다 (git 에 넣지 않는다). 그다음 npx cap sync 가 android/ · ios/ 로 복사한다.
 */
import { cpSync, rmSync, mkdirSync, readFileSync, writeFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = join(dirname(fileURLToPath(import.meta.url)), '..');
const ROOT = join(APP, '..');
const WWW = join(APP, 'www');

const COPY = ['index.html', 'favicon.png', 'css', 'js', 'assets/art'];
const SKIP = new Set(['.DS_Store']);

rmSync(WWW, { recursive: true, force: true });
mkdirSync(WWW, { recursive: true });
for (const p of COPY) {
  const src = join(ROOT, p);
  if (!existsSync(src)) throw new Error('없음: ' + p);
  cpSync(src, join(WWW, p), { recursive: true, filter: s => !SKIP.has(s.split('/').pop()) });
}

/* 글꼴 — 웹은 CDN 에서 받지만 앱은 오프라인에서도 같은 글꼴이어야 한다.
 * app/fonts 에 받아 둔 것이 있으면 그것으로 바꿔 끼운다 (app/scripts/fetch-fonts.mjs) */
const FONTS = join(APP, 'fonts');
if (existsSync(join(FONTS, 'fonts.css'))) {
  cpSync(FONTS, join(WWW, 'fonts'), { recursive: true });
  /* OFL 1.1 — 글꼴을 함께 배포하면 저작권 고지와 라이선스 전문도 같이 실어야 한다 */
  cpSync(join(APP, 'FONTS-LICENSE.txt'), join(WWW, 'fonts/LICENSE.txt'));
  let html = readFileSync(join(WWW, 'index.html'), 'utf8');
  html = html
    .replace(/<link rel="preconnect"[^>]*>\n?/g, '')
    .replace(/<link rel="stylesheet" href="https:\/\/[^"]*"[^>]*>\n?/g, '')
    .replace('<link rel="stylesheet" href="css/style.css">', '<link rel="stylesheet" href="fonts/fonts.css">\n<link rel="stylesheet" href="css/style.css">');
  writeFileSync(join(WWW, 'index.html'), html);
  let css = readFileSync(join(WWW, 'css/style.css'), 'utf8');
  css = css.replace(/@import url\('https:\/\/[^']*'\);\n?/g, '');
  writeFileSync(join(WWW, 'css/style.css'), css);
}

/* 앱 전용 — Capacitor 런타임(registerPlugin) 과 app/native.js (저장 거울 · 뒤로 가기). 게임 스크립트보다 먼저 */
{
  cpSync(join(APP, 'node_modules/@capacitor/core/dist/capacitor.js'), join(WWW, 'capacitor.js'));
  cpSync(join(APP, 'native.js'), join(WWW, 'native.js'));
  const f = join(WWW, 'index.html');
  const html = readFileSync(f, 'utf8');
  const first = '<script src="js/data.js"></script>';
  if (!html.includes(first)) throw new Error('index.html 에서 첫 게임 스크립트를 못 찾음: ' + first);
  writeFileSync(f, html.replace(first, '<script src="capacitor.js"></script>\n<script src="native.js"></script>\n' + first));
}

/* 남은 외부 주소가 있으면 알린다 — 오프라인에서 깨질 자리 */
const ext = [];
for (const f of ['index.html', 'css/style.css']) {
  const s = readFileSync(join(WWW, f), 'utf8');
  for (const m of s.matchAll(/https?:\/\/[^\s"')]+/g)) if (!/railway\.app/.test(m[0])) ext.push(`${f}: ${m[0]}`);
}

let n = 0, bytes = 0;
(function walk(d) {
  for (const e of readdirSync(d)) {
    const p = join(d, e), st = statSync(p);
    if (st.isDirectory()) walk(p); else { n++; bytes += st.size; }
  }
})(WWW);
console.log(`www: 파일 ${n}개 · ${(bytes / 1048576).toFixed(1)} MB`);
if (ext.length) console.log('외부 주소 (오프라인에서 못 읽음):\n  ' + ext.join('\n  '));
