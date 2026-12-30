# 출시 체크리스트 — 정사 삼국 (안드로이드 · iOS)

voyage(`~/Desktop/Projects/streaming` — `android-release-STATUS.md` · `ios-appstore-STATUS.md`)를 두 스토어에 올린 경험을 이 게임에 맞게 옮겼다.
voyage 와 같은 계정 · 같은 방식을 쓴다: Capacitor 단일 코드베이스, Apple 자동 서명, Play 개인 계정.

## 정해진 것

| 항목 | 값 | 출처 |
|---|---|---|
| Apple 팀 | `29GK27Q49B` (자동 서명) — `ios/App/App.xcodeproj` 에 넣어 둠 | voyage Xcode 프로젝트 |
| 버전 | 1.0.0 (iOS 빌드 1 · 안드로이드 versionCode 1) | |
| 수출 규정 | `ITSAppUsesNonExemptEncryption = false` — 업로드마다 묻지 않는다 (게임은 통신이 없다) | voyage 는 매번 «면제» 신고 |
| 안드로이드 서명 | `android/keystore.properties` 를 읽는 방식 (git 제외) — `app/build.gradle` | voyage 와 같음 |
| 화면 | 가로 고정 · 상태/홈/내비 막대 숨김 | |
| 앱 이름 | **정사 삼국** (正史三國) — «삼국지»는 이름 · 부제 · 키워드에서 뺐다(게임 분야 상표 다툼이 있었던 낱말) | 2026-12-14 사용자 |
| 앱 ID | `com.samgukji.jeongsa` (두 스토어 같음, 첫 업로드 뒤 못 바꿈) | 2026-12-14 사용자 |
| 계정 · 문의 메일 | 두 스토어 로그인과 공개 문의 모두 `jungyh870918@gmail.com` | 2026-12-14 사용자 |
| 개인정보처리방침 | https://jeongsa-samguk.vercel.app/privacy (지원 `/support`, 소개 `/about`, 첫 주소 `/` 는 웹판으로 보냄) — `store/site/` | 배포 끝 |
| 웹판 | https://jeongsa-samguk-play.vercel.app — Vercel 프로젝트 `jeongsa-samguk-play`. 고칠 때: `npm run web` → `cd web && npx vercel deploy --prod --yes` | 2026-12-15 배포 |
| iOS 개인정보 매니페스트 | `ios/App/App/PrivacyInfo.xcprivacy` — 추적 · 수집 없음, UserDefaults `CA92.1`(저장 거울 `@capacitor/preferences`). 없으면 업로드가 ITMS-91053 으로 막힌다 | |
| 글꼴 고지 | `FONTS-LICENSE.txt` → 빌드 때 `www/fonts/LICENSE.txt` 로 들어간다 (OFL 1.1 조건) | |

## 사용자만 할 수 있는 것

- [ ] **Apple 프로그램 사용권 계약(PLA) 동의** — developer.apple.com/account. 지금 아카이브가 «PLA Update available»으로 막혀 있다.
- [ ] 두 콘솔의 로그인 · 2단계 인증, 약관 · 선언 체크
- [ ] Play 비공개 테스트 테스터 12명 모으기 (2026-12 콘솔 기준 — 12명 이상 · 14일 이상)
- [ ] App Store 저작권 칸의 판매자 이름, 심사 연락처(이름 · 전화)
- [ ] (권장) «정사 삼국» 이름으로 KIPRIS 에서 게임(9류 · 41류) 상표 검색

## 안드로이드

1. **릴리스 키** — **만들어 둠**(2026-12-14). 위치 · 비밀번호 · 백업은 `store/README.md` «서명 키». 아래는 처음 만들 때 쓴 방식(기록용).
   ```sh
   cd app/android
   "/Applications/Android Studio.app/Contents/jbr/Contents/Home/bin/keytool" -genkeypair -v \
     -keystore samgukji-release.keystore -alias samgukji -keyalg RSA -keysize 2048 -validity 10000
   ```
   그다음 `app/android/keystore.properties`:
   ```
   storeFile=../samgukji-release.keystore
   storePassword=…
   keyAlias=samgukji
   keyPassword=…
   ```
   **저장소 밖에 백업** (voyage 는 루트 백업본 + SHA-256 대조). 잃어버리면 업데이트를 영영 못 올린다.
2. **AAB** — `npm run android:aab` (JAVA_HOME 은 README) → `android/app/build/outputs/bundle/release/app-release.aab`
3. **Play Console** — 개인 계정이라 **비공개 테스트에 테스터 12명 이상 · 14일 이상(2026-12 콘솔 기준, 예전엔 20명)**을 채워야 프로덕션 신청이 된다.
   가장 긴 병목이니 AAB 가 나오는 대로 비공개 테스트부터 연다.
4. 그래픽 (voyage 함정 메모)
   - 앱 아이콘 512×512 — **알파 없이** 정사각 꽉 채움 (Play 가 둥글게 깎는다) → `store/play-icon-512.png` (됨)
   - 그래픽 이미지 1024×500 (가로)
   - 스크린샷 — 이 게임은 가로라 **16:9 (1920×1080)**. 에뮬레이터 20:9 그대로는 «자르기 필요»로 막힌다
   - **안드로이드 12+ 시작 화면은 OS 가 «단색 배경 + 가운데 둥근 아이콘»만 허락** — 가로로 긴 제목 글씨는 잘린다. 문장(紋章)만 크게
5. 앱 콘텐츠 — 데이터 보안: **수집 없음**(저장은 기기 안), 콘텐츠 등급 설문(역사 전쟁 · 유혈 표현 정도), 대상 연령, 광고 없음
6. versionCode 는 Play 전체에서 올라가기만 한다. 같은 릴리스에 옛 코드가 묶이면 «대체됨» 오류 → 옛 코드를 릴리스에서 뺀다

## iOS

1. App Store Connect 에서 새 앱 — 번들 ID 는 위 «앱 ID», 카테고리 게임 › 전략, 무료
2. `npm run ios:open` → Xcode › Product › Archive → Distribute (자동 서명, 팀 29GK27Q49B)
3. 앱 개인정보: **데이터 수집 안 함**
4. 스크린샷 — 가로. iPhone 6.9" 와, iPad 를 지원하면(지금 `TARGETED_DEVICE_FAMILY = 1,2`) **iPad 13" 도 필요**. iPad 를 빼려면 1 로
5. 심사 메모 — 로그인 없음 · 오프라인 게임 · 저장은 기기 안 (voyage 는 OTP 로그인이라 데모 계정 안내가 필요했지만 이 게임은 없다)

## 남은 제작 일

- [x] 앱 아이콘 · 시작 화면 그림 (로컬 아트 팩토리) → `art/tools/app_icon.py` 가 크기별로 바로 씀 (README «아이콘 · 시작 화면»)
- [x] 스토어 스크린샷 · 그래픽 이미지 → `store/screenshots/` (git 제외) · `store/play-feature-graphic-1024x500.png`
- [x] 등록 문구 · 설문 답안 · 심사 메모 → `store/listing.md` · `store/privacy-and-rating.md` · `store/app-review-notes.md`
- [x] 글꼴 라이선스 고지 (Noto Serif KR · Pretendard · Galmuri — SIL OFL 1.1) → `FONTS-LICENSE.txt`
- [x] 서명된 AAB 확인 (jarsigner verified · 권한 INTERNET 만 · AD_ID 없음)
- [ ] iOS 아카이브 · 업로드 — PLA 동의 뒤
- [ ] 콘솔 등록 — 순서는 `store/README.md` «두 스토어 체크리스트»
