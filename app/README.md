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

## 시험

- 에뮬레이터는 `-gpu host` 로 띄운다. 창 없이(`-no-window`) 기본 소프트웨어 GPU 로 띄우면 화면 일부가 갱신되지 않아
  HUD 글자가 비어 보인다 — 앱 잘못이 아니다 (2026-12-14 확인: 같은 장면이 WebView 렌더로는 멀쩡)
- 디버그 빌드는 원격 디버깅이 열려 있다 — `adb forward tcp:9333 localabstract:webview_devtools_remote_<pid>` 뒤 CDP 로 붙는다

## 스토어 전에 정할 것 — 자세히는 RELEASE.md

- 앱 ID `com.samgukji.jeongsa` (capacitor.config.json · android applicationId · iOS bundle id) — 첫 업로드 뒤에는 못 바꾼다
- 앱 아이콘 · 시작 화면 (지금은 Capacitor 기본 그림)
- 릴리스 서명 키 (안드로이드 keystore — 잃어버리면 업데이트를 못 올린다) · Apple 서명
- 글꼴 라이선스 고지 (Noto Serif KR · Pretendard · Galmuri 모두 SIL OFL 1.1)
