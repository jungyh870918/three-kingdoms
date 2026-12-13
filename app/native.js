/* =========================================================================
 *  앱 껍데기(Capacitor) 안에서만 하는 일 — app/scripts/build-www.mjs 가 www/index.html 에만 끼운다.
 *  (웹 배포본에는 들어가지 않는다. 들어가더라도 네이티브가 아니면 아무것도 하지 않는다.)
 *
 *  ① 저장 — 게임은 localStorage 에 저장한다. 앱 안 WebView 저장소는 기기 공간이 모자라면 OS 가
 *     지울 수 있으므로, 게임 키(sgk3_* · tk_*)를 네이티브 저장소에도 똑같이 적는다
 *     (@capacitor/preferences — iOS UserDefaults · 안드로이드 SharedPreferences).
 *     켤 때 localStorage 에 없는 키는 거기서 되살린다. js/main.js 는 window.__storeReady 를 기다린다.
 *  ② 뒤로 가기(안드로이드) — 기본은 앱을 닫는다. 게임 안에서는 Esc(취소)로, 타이틀에서만 앱을 닫는다.
 *  ③ 시작 화면 — 네이티브 시작 화면(@capacitor/splash-screen, launchAutoHide:false)을 타이틀이 다 그려질
 *     때까지 붙잡아 둔다. 그 사이 WebView 의 검은 화면 · 글꼴 갈아 끼움이 보이지 않는다. js/main.js 가
 *     타이틀에서 입력을 기다리기 직전 'tk:ready' 를 쏘면, 타이틀 그림을 다 풀어 둔 뒤 걷는다.
 *     타이틀 등장 연출(css #title 의 fadein · rise)은 html.booting 동안 멈춰 두었다가 걷을 때 처음부터 튼다.
 * ========================================================================= */
(() => {
  const C = window.Capacitor;
  if (!(C && C.isNativePlatform && C.isNativePlatform() && C.registerPlugin)) return;
  document.documentElement.classList.add('native');

  /* ① 저장 */
  const P = C.registerPlugin('Preferences');
  const GAME = k => typeof k === 'string' && /^(sgk3_|tk_)/.test(k);
  const proto = Storage.prototype, set = proto.setItem, rem = proto.removeItem;
  const warn = e => console.warn('[native] 저장 거울 실패', e);
  proto.setItem = function (k, v) {
    set.call(this, k, v);                                   /* 실패(용량)면 여기서 던져 게임이 알린다 */
    if (this === window.localStorage && GAME(k)) P.set({ key: k, value: String(v) }).catch(warn);
  };
  proto.removeItem = function (k) {
    rem.call(this, k);
    if (this === window.localStorage && GAME(k)) P.remove({ key: k }).catch(warn);
  };
  window.__storeReady = (async () => {
    try {
      const { keys } = await P.keys();
      for (const k of keys) {
        if (!GAME(k) || localStorage.getItem(k) !== null) continue;
        const { value } = await P.get({ key: k });
        if (value !== null && value !== undefined) set.call(localStorage, k, value);
      }
      /* 거꾸로 — localStorage 에만 있는 것(거울을 달기 전의 기록)은 네이티브로 올린다 */
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (GAME(k) && !keys.includes(k)) await P.set({ key: k, value: localStorage.getItem(k) });
      }
    } catch (e) { warn(e); }                                 /* 못 읽으면 localStorage 만으로 간다 */
  })();

  /* ③ 시작 화면 */
  const root = document.documentElement;
  root.classList.add('booting');
  const S = C.registerPlugin('SplashScreen');
  let lifted = false;
  const lift = () => {
    if (lifted) return; lifted = true;
    root.classList.remove('booting');
    S.hide({ fadeOutDuration: 450 }).catch(() => { /* 플러그인이 없으면 이미 걷혀 있다 */ });
  };
  const decoded = url => new Promise(res => {
    const im = new Image(); im.onload = im.onerror = res; im.src = url;
  }).then(() => null);
  window.addEventListener('tk:ready', async () => {
    try {
      const art = getComputedStyle(document.getElementById('stage') || root).getPropertyValue('--titleart');
      const m = /url\(["']?([^"')]+)/.exec(art || '');
      await Promise.race([Promise.all([document.fonts.ready, m ? decoded(m[1]) : null]), new Promise(r => setTimeout(r, 4000))]);
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    } catch (e) { /* 그대로 걷는다 */ }
    lift();
  }, { once: true });
  setTimeout(lift, 15000);                                   /* 무엇이 막혀도 시작 화면에 갇히지 않는다 */

  /* ② 뒤로 가기 */
  const A = C.registerPlugin('App');
  A.addListener('backButton', () => {
    const t = document.getElementById('title');
    if (t && !t.classList.contains('hidden')) { A.exitApp(); return; }
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
  }).catch(() => { /* 플러그인이 없으면 기본 동작 */ });
})();
