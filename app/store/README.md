# 스토어 자료 — 정사 삼국

두 스토어(App Store · Google Play)에 올리는 글 · 그림 · 설문 답안을 모은 곳. 진행 순서와 남은 일은 `app/RELEASE.md`.

## 파일

| 파일 | 무엇 | 다시 만들기 |
|---|---|---|
| `listing.md` | 앱 이름 · 부제 · 프로모션 텍스트 · 키워드 · 간단한/자세한 설명 | 손으로 고친다 → `python3 app/store/count.py` 로 글자 수 확인 |
| `privacy-and-rating.md` | App Privacy · 연령 등급 · Play 데이터 보안 · IARC 답안과 근거 | 손으로 |
| `app-review-notes.md` | App Review 메모(영어) | 손으로 |
| `screenshots/` (git 제외, 78 MB) | 스크린샷 8장 × 3크기 — `ios-6.9in-2868x1320` · `ipad-13in-2752x2064` · `play-16x9-1920x1080` | `uv run app/scripts/store_shots.py` (이름 하나만: `… store_shots.py http://127.0.0.1:8731/ 05_throne_ohoo`) |
| `play-feature-graphic-1024x500.png` | Play 그래픽 이미지 | `feature-graphic.html` 을 고치고 `uv run app/scripts/feature_graphic.py` |
| `play-icon-512.png` | Play 앱 아이콘 (알파 없음) | `art/tools/app_icon.py` |
| `app-store-icon-1024.png` | App Store 아이콘 (알파 없음 — 앱 안 `AppIcon` 과 같은 그림) | `art/tools/app_icon.py` |
| `site/` | 공개 페이지(소개 · 개인정보처리방침 · 고객 지원) | 아래 «공개 페이지» |

스크린샷 · 그래픽은 저장소 뿌리에서 정적 서버(`python3 -m http.server 8731 --bind 127.0.0.1`)를 띄운 채 찍는다. 헤드리스라 화면에 창이 뜨지 않는다.

## 공개 페이지

- 첫 주소 https://jeongsa-samguk.vercel.app/ → 게임 웹판(jeongsa-samguk-play)으로 보낸다(307, `vercel.json redirects`, 2026-12-30 사용자 «초기화면이 소개 페이지로 뜬다»). 소개는 https://jeongsa-samguk.vercel.app/about
- 개인정보처리방침 https://jeongsa-samguk.vercel.app/privacy
- 고객 지원 https://jeongsa-samguk.vercel.app/support
- Vercel 프로젝트 `jeongsa-samguk` (팀 han-jung-mos-projects). 다시 올리기: `cd app/store/site && vercel deploy --prod`
- `vercel link` 가 `.env.local`(토큰)을 만들면 지운다. `.vercelignore` 가 `.env*` · `.gitignore` · `.vercel` 을 막는다.
- 문의 메일: jungyh870918@gmail.com (두 스토어 로그인 계정과 같음)

## 서명 키 (안드로이드)

- 키: `app/android/samgukji-release.keystore` — 별칭 `samgukji`, PKCS12. **git 제외.**
- 설정: `app/android/keystore.properties` — **git 제외.**
- 비밀번호: macOS 키체인 «정사 삼국 Android keystore (com.samgukji.jeongsa)», 계정 `samgukji-release`
  (`security find-generic-password -s "정사 삼국 Android keystore (com.samgukji.jeongsa)" -w` — 화면에 찍히니 남 앞에서 쓰지 않는다)
- 백업: `~/Documents/samgukji-signing/` (두 파일, SHA-256 대조 끝). 외장 · 클라우드 금고에 한 벌 더 두기를 권한다.
- 서명 인증서 SHA-256: `CF:70:92:5A:…:B5:36` (`keytool -list -v` 로 전체 확인)
- Play 앱 서명을 쓰면 이 키는 «업로드 키»가 된다. 잃어버려도 Play 지원으로 업로드 키를 바꿀 수 있지만, 그 전까지 업데이트를 못 올린다.

## 두 스토어 체크리스트

### Google Play Console (개인 계정)

**진행 상황(2026-12-14 09:53): 비공개 테스트(Alpha) 검토에 제출함** — 대한민국 · 테스터 목록 «비공개 테스터 명단»(44명), versionCode 1, 콘텐츠 등급 끝(한국 15+), AI 애셋 «라벨 지정 안 함». 승인되면 Alpha «테스터» 탭의 참여 링크를 테스터에게 보낸다(사용자). 아래 줄은 그 전의 기록.

진행 상황(2026-12-14 오전, 제출 전): 앱 만듦(`정사 삼국`, 앱 ID 4975942374480963722). 앱 콘텐츠 10개 중 9개 끝 — 남은 것 **콘텐츠 등급**(IARC 설문 = IARC 약관 동의라 사용자 승인 뒤). 스토어 설정(게임 › 전략 · 메일 · 웹사이트) 끝. 기본 등록정보는 글 · 아이콘 · 그래픽 · 휴대전화/7인치/10인치 스크린샷 8장씩 올려 **임시 저장** — 남은 것 «AI 애셋 선언». Play 는 **앱 안에도** 개인정보처리방침 링크를 요구 → 타이틀 오른쪽 아래에 넣음.

1. [ ] 앱 만들기 — 이름 «정사 삼국», 기본 언어 한국어, **게임**, **무료**, 선언 두 개(개발자 프로그램 정책 · 미국 수출법)는 **사용자가 직접 체크**
2. [ ] 앱 콘텐츠 — `privacy-and-rating.md` 의 Play 칸 그대로
3. [ ] 기본 스토어 등록정보 — `listing.md` (간단한/자세한 설명), 아이콘 512, 그래픽 1024×500, 휴대전화 스크린샷 `play-16x9-1920x1080` 8장, 태블릿에도 같은 8장
4. [ ] 앱 카테고리 게임 › 전략, 이메일 · 웹사이트(소개 페이지)
5. [ ] 비공개 테스트 트랙 — `npm run android:aab` 로 만든 `app/android/app/build/outputs/bundle/release/app-release.aab` 올리기, Play 앱 서명 사용
6. [ ] 테스터 **12명 이상 · 14일 이상** (개인 계정 조건, 2026-12 콘솔 기준) — 사용자가 모은다
7. [ ] 14일 뒤 프로덕션 액세스 신청 → 프로덕션 출시

### App Store Connect (팀 29GK27Q49B)

0. [ ] **developer.apple.com/account 에서 새 프로그램 사용권 계약(PLA) 동의 — 사용자가 직접.** 이것 없이는 아카이브 · 업로드가 막힌다.
1. [ ] 새 앱 — 플랫폼 iOS, 이름 «정사 삼국», 기본 언어 한국어, 번들 ID `com.samgukji.jeongsa`(Xcode 자동 서명이 첫 아카이브 때 만든다 — 목록에 없으면 Certificates, IDs & Profiles 에서 먼저 등록), SKU `jeongsa-samguk-ios`
2. [ ] 앱 정보 — 부제, 카테고리 게임 › 전략 / 보조 게임 › 시뮬레이션, 콘텐츠 권한 «아니요», 연령 등급 설문(`privacy-and-rating.md`)
3. [ ] 가격 — 무료, 판매 국가(대한민국부터; 다른 나라는 한국어만이라는 점을 감안해 정한다)
4. [ ] 앱 개인정보 — «데이터를 수집하지 않음», 방침 URL
5. [ ] 1.0 버전 — 스크린샷(iPhone 6.9″ · iPad 13″ 각 8장), 프로모션 텍스트, 설명, 키워드, 지원 URL, 마케팅 URL, 저작권(`2026 판매자 이름`)
6. [ ] 아카이브 · 업로드 — `cd app && node scripts/build-www.mjs && npx cap sync ios` → `xcodebuild … archive` → 업로드 (PLA 동의 뒤)
7. [ ] 빌드 선택 → 심사 메모(`app-review-notes.md`), 로그인 필요 없음, 연락처 → 심사 제출

키워드 칸: 한도는 100자. `count.py` 가 UTF-8 바이트 수도 함께 보여 준다 — 콘솔이 바이트로 세어 막으면 끝에서부터 덜어 낸다.
