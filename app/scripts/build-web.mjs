/* 웹 배포(Vercel)에 올릴 파일을 app/web 으로 모은다.
 *
 *   node app/scripts/build-web.mjs        (또는 app 폴더에서 npm run web)
 *   cd app/web && npx vercel deploy --prod --yes
 *
 * 고르는 것은 앱 껍데기와 같다 (build-www.mjs 참고): index.html · favicon.png · css/ · js/ · assets/art/
 * 앱과 다른 점 — 글꼴은 저장소 뿌리처럼 CDN 에서 받고, Capacitor 런타임 · native.js 는 넣지 않는다.
 * 저장은 브라우저 localStorage 그대로.
 *
 * 매번 비우고 새로 만들되 .vercel (배포 프로젝트 연결) 은 남긴다. app/web 은 git 에 넣지 않는다.
 */
import { cpSync, rmSync, mkdirSync, existsSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = join(dirname(fileURLToPath(import.meta.url)), '..');
const ROOT = join(APP, '..');
const WEB = join(APP, 'web');

const COPY = ['index.html', 'favicon.png', 'css', 'js', 'assets/art'];
const SKIP = new Set(['.DS_Store']);

mkdirSync(WEB, { recursive: true });
for (const e of readdirSync(WEB)) if (e !== '.vercel') rmSync(join(WEB, e), { recursive: true, force: true });
for (const p of COPY) {
  const src = join(ROOT, p);
  if (!existsSync(src)) throw new Error('없음: ' + p);
  cpSync(src, join(WEB, p), { recursive: true, filter: s => !SKIP.has(s.split('/').pop()) });
}
/* vercel link 가 .env.local (OIDC 토큰) 을 만들어 둔다 — 위에서 지워지지만, 혹시 남아도 올라가지 않게 */
writeFileSync(join(WEB, '.vercelignore'), '.env*\n');

let n = 0, bytes = 0;
(function walk(d) {
  for (const e of readdirSync(d)) {
    if (e === '.vercel') continue;
    const p = join(d, e), st = statSync(p);
    if (st.isDirectory()) walk(p); else { n++; bytes += st.size; }
  }
})(WEB);
console.log(`web: 파일 ${n}개 · ${(bytes / 1048576).toFixed(1)} MB`);
