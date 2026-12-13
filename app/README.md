# 앱 껍데기 — 안드로이드 · iOS (Capacitor 9)

게임 본체는 저장소 뿌리의 정적 웹(index.html · css · js · assets/art)이다. 이 폴더는 그것을 앱으로 감싼다.
웹 쪽을 고치면 아래 «다시 넣기»만 하면 된다 — 앱 쪽 코드를 따로 고칠 일은 거의 없다.

## 처음 한 번

```sh
cd app
npm install                    # Capacitor (node_modules, 27MB 안팎)
node scripts/fetch-fonts.mjs   # 글꼴을 app/fonts 로 (26MB) — 앱은 오프라인에서도 같은 글꼴
```

## 다시 넣기 · 빌드

```sh
npm run sync                   # www 를 새로 모으고 android/ · ios/ 로 복사
```

- **안드로이드 APK (디버그)** — `npm run android:apk` → `android/app/build/outputs/apk/debug/app-debug.apk`
  자바는 Android Studio 안의 것을 쓴다: `export JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home"`
- **안드로이드 AAB (스토어용, 릴리스 서명)** — `npm run android:aab` → `android/app/build/outputs/bundle/release/app-release.aab` (서명 키는 RELEASE.md)
- **iOS** — `npm run ios:open` 으로 Xcode 를 열어 기기 · 시뮬레이터로 실행. 기기 설치 · TestFlight 는 Apple 개발자 계정의 서명이 필요하다.

## www 에 들어가는 것 (scripts/build-www.mjs)

| 넣는다 | 넣지 않는다 |
|---|---|
| index.html · favicon.png · css/ · js/ · assets/art/ (승인된 그림) | assets/portraits/ (후보 · 원본 · 보고서, 485MB) · art/ (생성 도구 · 원화) · docs/ |
| fonts/ (있으면 CDN 링크를 이것으로 바꿔 끼움) | |
| capacitor.js · native.js (앱 전용, 게임 스크립트보다 먼저) | |

## 앱에서만 다른 것

- **가로 고정 · 전체 화면** — 안드로이드: `AndroidManifest.xml` sensorLandscape + `MainActivity.java` 몰입 모드(상태 · 내비게이션 막대 숨김).
  iOS: `Info.plist` 가로만 + `App.swift` 상태 막대 · 홈 막대 숨김. 게임의 전체 화면 단추는 앱 안에서 저절로 숨는다.
- **저장** (`native.js`) — 게임은 localStorage 에 저장한다. 앱에서는 OS 가 WebView 저장소를 지울 수 있어
  게임 키(sgk3_* · tk_*)를 네이티브 저장소(@capacitor/preferences)에도 적고, 켤 때 없는 것은 되살린다.
- **뒤로 가기** (안드로이드, `native.js`) — 게임 안에서는 Esc(취소), 타이틀에서만 앱을 닫는다.
- **시작 화면 붙잡기** (`native.js` ③ · @capacitor/splash-screen `launchAutoHide:false`) — 네이티브 시작 화면을
  타이틀이 다 그려질 때까지 둔다. js/main.js 가 타이틀에서 입력을 기다리기 직전 `tk:ready` 를 쏘면 타이틀 그림을
  풀어 둔 뒤 0.45 초에 걸쳐 걷는다(15 초 안전장치). 그 사이 타이틀 그림 · 글자 연출은 `html.booting` 으로 멈춰 두었다가
  걷힐 때 처음부터 — 걷히는 순간 검은 화면 · 글꼴 갈아 끼움 · 지도 비침이 보이지 않는다.

## 아이콘 · 시작 화면 — `art/tools/app_icon.py`

검은 칠기 바탕 + 금빛 네모 문장(게임 안 `.crest` 와 같은 꼴)에 «史» 를 새긴 것. 글자는 생성기가 아니라 게임 글꼴
(Noto Serif KR 900)로 새긴다 — 한국 명조 꼴이라 파임(㇏) 머리가 작은 갈고리로 갈라진다(글꼴 그대로, 게임 안 `.annal` 의 史 와 같음).

```sh
uv run art/tools/app_icon.py build app/art-src/icon-plaque.png --bg app/art-src/icon-bg.png \
  --splash-bg app/art-src/splash-bg.png --font app/fonts/noto-serif-kr --app app [--preview 검토판.png]
```

| 쓰는 곳 | 무엇 |
|---|---|
| iOS `AppIcon.appiconset/AppIcon-512@2x.png` | 1024, 알파 없음 |
| iOS `Splash.imageset/splash.png` | 2732 한 벌(단일 배율) — LaunchScreen.storyboard 가 aspect-fill. 칠기 산수 + 문장(위 44%) |
| 안드로이드 `mipmap-<밀도>/ic_launcher_{foreground,background,monochrome}.png` | 적응형 108dp 층 그대로(inset 없음). 문장 한 변 .40 → 대각선 61dp < 보장 원 66dp. monochrome = 테마 아이콘(13+) |
| 안드로이드 `drawable-<밀도>/splash_icon.png` | 288dp — 시작 화면 가운데(지름 192dp 원 안). 바탕색은 `values/colors.xml` splash_background |
| `store/play-icon-512.png` · `store/app-store-icon-1024.png` | 스토어 올림용, 알파 없음 |

- 시작 화면 테마는 `values/styles.xml` 하나(androidx core-splashscreen) — 8 ~ 15 모두 «바탕색 + 문장». 12+ 는 OS 가
  꽉 찬 그림을 허락하지 않아 산수 그림은 iOS 에만 있다. 12+ 시작 화면의 상태 표시줄은 OS 가 그린다(게임 화면에선 숨음).
- `@capacitor/assets` 는 쓰지 않는다 — 적응형 층을 48dp 로 만들어 inset 으로 1.5 배 늘이고(흐림),
  iOS 시작 그림을 똑같은 10MB 짜리 6 벌(60MB)로 만든다.
- 원화 `app/art-src/` (로컬 아트 팩토리 — `art/factory/jobs/app_icon_01.json` · `app_icon_02.json`):
  - `icon-bg.png` — TK_APP_ICONBG_101 s4 를 (62,74)-(972,984) 로 잘라 1024
  - `icon-plaque.png` — `app_icon.py plaque icon-bg.png` 로 빈 금패를 얹은 밑그림(side .56)에 TK_APP_ICONGOLD_101 img2img .3 → s3.
    금패 위아래 x≈503–514 의 세로 이음매를 옆 줄무늬로 덮음
  - `splash-bg.png` — TK_APP_SPLASHBG_101 s1, 가장자리 14px 잘라내고 9% 아래로(위는 거울), x≈782–794 이음매 덮음

## 시험

- 에뮬레이터는 `-gpu host` 로 띄운다. 창 없이(`-no-window`) 기본 소프트웨어 GPU 로 띄우면 화면 일부가 갱신되지 않아
  HUD 글자가 비어 보인다 — 앱 잘못이 아니다 (2026-12-14 확인: 같은 장면이 WebView 렌더로는 멀쩡)
- 디버그 빌드는 원격 디버깅이 열려 있다 — `adb forward tcp:9333 localabstract:webview_devtools_remote_<pid>` 뒤 CDP 로 붙는다

## 스토어 전에 정할 것 — 자세히는 RELEASE.md

- 앱 ID `com.samgukji.jeongsa` (capacitor.config.json · android applicationId · iOS bundle id) — 첫 업로드 뒤에는 못 바꾼다
- 릴리스 서명 키 (안드로이드 keystore — 잃어버리면 업데이트를 못 올린다) · Apple 서명
- 글꼴 라이선스 고지 (Noto Serif KR · Pretendard · Galmuri 모두 SIL OFL 1.1)
