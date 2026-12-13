/* =========================================================================
 *  소리 — 파일 없이 WebAudio 로 그 자리에서 만든다 (2026-12-12)
 *  북 · 쇠 부딪는 소리 · 화살 · 말발굽 · 쓰러짐 · 함성 비슷한 바람.
 *  첫 입력(클릭 · 키) 뒤에야 소리가 난다 — 브라우저 자동 재생 규칙.
 *  끄기: localStorage tk_sound = '0'
 * ========================================================================= */
const Sfx = (() => {
  let ac = null, master = null, noiseBuf = null;
  const on = () => { try { return localStorage.getItem('tk_sound') !== '0'; } catch (e) { return true; } };
  function ctx() {
    if (!on()) return null;
    if (!ac) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ac = new AC();
      master = ac.createGain(); master.gain.value = .32;
      const comp = ac.createDynamicsCompressor();
      master.connect(comp); comp.connect(ac.destination);
      noiseBuf = ac.createBuffer(1, ac.sampleRate * 1.5, ac.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ac.state === 'suspended') ac.resume();
    return ac;
  }
  const env = (g, t, a, peak, dec) => { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec); };
  function noise(t, dur, type, freq, q, peak, dec, dest) {
    const s = ac.createBufferSource(); s.buffer = noiseBuf;
    const f = ac.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = ac.createGain(); env(g, t, .004, peak, dec);
    s.connect(f); f.connect(g); g.connect(dest || master);
    s.start(t, Math.random() * .5, dur);
    return f;
  }
  function tone(t, type, f0, f1, peak, dec) {
    const o = ac.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(f0, t); if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + dec);
    const g = ac.createGain(); env(g, t, .003, peak, dec);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + dec + .05);
  }
  /* 큰북 — 낮게 울리는 몸통 + 가죽 치는 잡음 */
  function drum(when = 0, big = 1) {
    if (!ctx()) return; const t = ac.currentTime + when;
    tone(t, 'sine', 120 * big, 42, .9, .55);
    noise(t, .2, 'lowpass', 900, .7, .35, .12);
  }
  /* 쇠붙이 «챙» — 날 끝이 부딪는 딱 소리(높은 잡음 한 점) + 어긋난 배음 여럿이 길게 운다.
   *  pitch: 1 이 보통, 높으면 가벼운 칼 · 낮으면 무거운 창 */
  function clang(when = 0, k = 1, pitch = 1) {
    if (!ctx()) return; const t = ac.currentTime + when;
    const base = (1500 + Math.random() * 700) * pitch;
    noise(t, .03, 'highpass', 5200, .7, .5 * k, .022);                       // 딱
    noise(t, .05, 'bandpass', base * 2.2, 6, .22 * k, .05);
    [1, 2.31, 3.79, 5.12, 6.93].forEach((m, i) =>
      tone(t, i % 2 ? 'triangle' : 'sine', base * m, base * m * (.995 - i * .002), (.2 / (i + 1.2)) * k, .16 + .5 / (i + 1.5)));
  }
  /* 챙챙챙 — 칼이 빠르게 몇 번 오간다. 높낮이를 번갈아(두 자루) · 사이는 조금씩 어긋나게 */
  function clash(when = 0, n = 3, k = 1) {
    if (!ctx()) return;
    let t = when;
    for (let i = 0; i < n; i++) {
      swish(t - .035, .5 * k);
      clang(t, k * (.75 + Math.random() * .35), i % 2 ? .82 : 1.08);
      t += .075 + Math.random() * .05;
    }
  }
  /* 칼바람 — 휘두를 때 짧게 휙 */
  function swish(when = 0, k = 1) {
    if (!ctx()) return; const t = ac.currentTime + Math.max(0, when);
    const f = noise(t, .16, 'bandpass', 2200, 2.2, .2 * k, .11);
    f.frequency.setValueAtTime(3400, t); f.frequency.exponentialRampToValueAtTime(900, t + .12);
  }
  /* 묵직한 부딪침 — 대열이 맞부딪는 쿵 + 갑옷 · 방패가 우그러지는 잡음 */
  function impact(when = 0, k = 1) {
    if (!ctx()) return; const t = ac.currentTime + when;
    tone(t, 'sine', 110, 38, .75 * k, .32);
    noise(t, .2, 'lowpass', 700, .8, .5 * k, .18);
    noise(t + .01, .12, 'bandpass', 1600, 1.2, .22 * k, .09);
  }
  /* 화살이 꽂힌다 — 짧은 «턱» 여럿 */
  function thunk(when = 0, n = 5, k = 1) {
    if (!ctx()) return;
    for (let i = 0; i < n; i++) {
      const t = ac.currentTime + when + Math.random() * .22;
      noise(t, .03, 'bandpass', 900 + Math.random() * 500, 2.5, .3 * k, .03);
      tone(t, 'sine', 220 + Math.random() * 60, 120, .12 * k, .06);
    }
  }
  /* 행군 — 수많은 발이 땅을 밟는 낮은 웅웅거림 (기마는 hooves) */
  function march(when = 0, dur = .8, k = 1) {
    if (!ctx()) return;
    for (let i = 0, t0 = ac.currentTime + when; i < dur / .14; i++) {
      const t = t0 + i * .14 + Math.random() * .03;
      noise(t, .09, 'lowpass', 260 + Math.random() * 80, .9, .18 * k * (.7 + Math.random() * .3), .08);
    }
  }
  /* 고르기 — 나무 패를 톡 */
  function tick(when = 0, k = 1) {
    if (!ctx()) return; const t = ac.currentTime + when;
    tone(t, 'triangle', 1250, 900, .09 * k, .05);
    noise(t, .02, 'bandpass', 3000, 3, .06 * k, .015);
  }
  /* 화살 — 잡음이 높은 데서 낮은 데로 휙 */
  function whoosh(when = 0, k = 1) {
    if (!ctx()) return; const t = ac.currentTime + when;
    const f = noise(t, .5, 'bandpass', 2600, 1.4, .22 * k, .32);
    f.frequency.setValueAtTime(3800, t); f.frequency.exponentialRampToValueAtTime(700, t + .35);
  }
  /* 쓰러짐 · 둔탁한 타격 */
  function thud(when = 0, k = 1) {
    if (!ctx()) return; const t = ac.currentTime + when;
    tone(t, 'sine', 160, 55, .5 * k, .22);
    noise(t, .15, 'lowpass', 500, .7, .3 * k, .14);
  }
  /* 말발굽 — 낮은 잡음을 빠르게 두드린다 */
  function hooves(when = 0, dur = 1.2, k = 1) {
    if (!ctx()) return;
    for (let i = 0, t0 = ac.currentTime + when; i < dur / .09; i++) {
      const t = t0 + i * .09 + (i % 4 === 3 ? .03 : 0) + Math.random() * .012;
      noise(t, .06, 'lowpass', 380 + Math.random() * 120, 1, .28 * k * (0.6 + Math.random() * .4), .05);
    }
  }
  /* 함성 — 걸러 낸 잡음이 부풀었다 가라앉는다 (사람 목소리 대신 «웅성거림») */
  function roar(when = 0, dur = 1.2, k = 1) {
    if (!ctx()) return; const t = ac.currentTime + when;
    const s = ac.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
    const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 520; f.Q.value = .9;
    const f2 = ac.createBiquadFilter(); f2.type = 'peaking'; f2.frequency.value = 1100; f2.gain.value = 6;
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(.32 * k, t + dur * .35);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(f2); f2.connect(g); g.connect(master);
    s.start(t); s.stop(t + dur + .05);
  }
  /* 징 — 결과를 알릴 때 */
  function gong(when = 0) {
    if (!ctx()) return; const t = ac.currentTime + when;
    [1, 1.48, 2.1, 2.9].forEach((m, i) => tone(t, 'sine', 196 * m, 196 * m * .985, .22 / (i + 1), 1.6 - i * .2));
  }
  /* 불길 — 낮게 웅웅거리는 바람 소리 위로 탁탁 튀는 소리 (화계) */
  function flame(when = 0, dur = 1.4, k = 1) {
    if (!ctx()) return; const t = ac.currentTime + when;
    const f = noise(t, dur, 'lowpass', 420, .6, .3 * k, dur * .8);
    f.frequency.setValueAtTime(300, t); f.frequency.linearRampToValueAtTime(900, t + dur * .4);
    for (let i = 0; i < dur * 22; i++) noise(t + Math.random() * dur, .02, 'highpass', 2400 + Math.random() * 2400, 1, (.08 + Math.random() * .12) * k, .015);
  }
  /* 첫 입력에서 깨운다 */
  ['pointerdown', 'keydown', 'touchstart'].forEach(ev => window.addEventListener(ev, () => { if (ac && ac.state === 'suspended') ac.resume(); }, { passive: true }));
  return { drum, clang, clash, swish, impact, thunk, march, tick, whoosh, thud, hooves, roar, gong, flame, on, wake: () => ctx() };
})();
