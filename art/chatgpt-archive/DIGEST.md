# ChatGPT 디렉터 방 기록 요약 — STAGE / GENERIC / HERO / POSE / PROP-FX

작성 2026-12-12. 이 폴더의 26개 기록(`transcript.md` + `images.json` + `images/`)을 전부 읽고 정리했다.
MASTER 통합아카이브, UI_EVENT 대화, complete_discussion 3개는 제외했다. 다만 그림이 같은지 대조할 때만 MASTER의 `images/*.webp`를 참조했다.

**표기 방식**
- 표시 없는 문장: 기록(transcript)에 실제로 적혀 있는 내용.
- **[관찰]**: 이번에 이미지를 직접 대조하거나 측정해서 확인한 사실. 기록에는 없다.
- **[불명]**: 기록만으로는 판단할 수 없는 부분.
- 이미지 경로는 아래 별칭을 쓴다. 파일은 모두 `.png`이다.

| 별칭 | 폴더 | 별칭 | 폴더 |
|---|---|---|---|
| S-ROOM | TK_STAGE_STRATEGY_ROOM_001_CANDIDATE_A_review | P-LIB | TK_POSE_LIBRARY_STARTER_SAMPLE_PRODUCTION_LOG |
| S-CAMP | TK_STAGE_CAMP_COMMAND_001_CANDIDATE_A_full_archive | P-EXP / P-CMD / P-LIS | TK_POSE_EXPLAIN / COMMAND / LISTEN_001_… |
| S-LIB | TK_STAGE_LIBRARY_MASTER_INTEGRATION_HANDOFF | P-DOC / P-READ / P-THK | TK_POSE_PRESENT_DOCUMENT / READ_REPORT / THINKING_001_… |
| G-LIB | TK_GENERIC_CHARACTER_STARTER_SAMPLE_PRODUCTION_FULL_LOG | X-LIB | TK_PROP_FX_LIBRARY_Starter_Sample_Production_Record |
| G-OFF / G-MSG / G-SOL | TK_GEN_OFFICIAL / MESSENGER / SOLDIER_001_CANDIDATE_A_전체기록 | X-TBL / X-MAP / X-SCR | TK_PROP_TABLE_STRATEGY / MAP_STRATEGY / SCROLL_SET_001_… |
| H-LIB | TK_HERO_CHARACTER_STARTER_SAMPLE_PRODUCTION_FULL_LOG | X-BRU / X-CDL / X-SCN | TK_PROP_BRUSH_HOLDER / CANDLESTAND / SCREEN_PAINTED_001_… |
| H-CC1 / H-CC2 | TK_HERO_CAOCAO_001_CANDIDATE_A_full_record / _worklog | MASTER | TK_MASTER_ART_DIRECTOR_통합아카이브_20261211 |
| H-ZGL1 / H-ZGL2 | TK_HERO_ZHUGELIANG_001_CANDIDATE_A_full_record / _full_record_b | | |

---

## 0. 먼저 알아야 할 것

1. **잠금(canonical lock)된 자산은 하나도 없다.** 전부 `CANDIDATE_A` 상태이고, 촛대만 `CANDIDATE_A2`까지 갔다. 각 방이 내린 결론도 같다. "더 만들지 말고 MASTER INTEGRATION TEST #1에서 조립해 보고, 문제가 나오면 원인이 된 라이브러리 방으로만 되돌린다."
2. **공통 기준 이미지는 `TK_MASTER_EVENT_SAMPLE_001`이다.** 제갈량 전략 회의 장면으로, 1672×941이고 MASTER `018.webp`와 같은 그림이다. 거의 모든 폴더의 `images/001.png`가 이 그림이다.
3. **⚠ 조조 HERO 후보의 얼굴 기준이 사마의다 [관찰].**
   - H-CC1·H-CC2가 "approved Cao Cao portrait = ABSOLUTE FACE IDENTITY"라며 첨부한 `001.png`는 MASTER `009.webp`(사마의 canonical portrait, 조조로 오인)와 같은 그림이다.
   - H-CC1이 첨부한 이벤트 레퍼런스 `002.png`도 MASTER `019.webp`(두 번째 이벤트 샘플, 실제 인물은 사마의)이다.
   - 그런데 이 초상은 긴 턱수염에 보라·흑색 옷과 흑색 관을 쓰고 있다. 프롬프트가 잠근 조조 특징(턱수염 없음, 진홍 관복, 면류관)과 정면으로 어긋난다.
   - 산출물은 첨부 초상이 아니라 프롬프트 텍스트를 따랐다. 따라서 **조조 후보는 검증된 얼굴 기준이 없는 상태다.**
4. **⚠ POSE 6종은 승인된 HERO·GENERIC 후보에 적용된 결과가 아니다 [관찰·기록].**
   - 6개 방 모두 `TK_MASTER_EVENT_SAMPLE_001`을 캐릭터 레퍼런스로 첨부했다.
   - 그 결과 EXPLAIN·COMMAND·READ_REPORT·THINKING은 이벤트 샘플의 제갈량으로 나왔다. COMMAND와 READ_REPORT는 조조용으로 지정된 포즈였다.
   - LISTEN·PRESENT_DOCUMENT는 이벤트 샘플 오른쪽의 회색 문관으로 나왔다. G-OFF·G-MSG가 아니다.
   - POSE 디렉터의 검수 기록은 없다.
5. 같은 자산을 담은 폴더가 여럿인 경우, 그림이 같은지는 픽셀 대조로 확인했다 [관찰].
   - STAGE 2종, GENERIC 3종, PROP 6종: 개별 방의 산출물과 라이브러리 방이 검수한 이미지가 같다(재인코딩만 다름).
   - HERO: 라이브러리가 검수한 것은 제갈량 `H-ZGL1/003`, 조조 `H-CC1/004`이다. `H-ZGL2/002`, `H-CC2/002·003`은 별도 세션에서 만든 다른 생성본이다.
6. MASTER `031~039.webp`는 GEN 3종과 POSE 6종의 산출물을 검정 배경으로 평탄화한 사본이다(4장 표 참조) [관찰].
7. 출력 규격 [관찰].
   - Stage: 1672×941, 알파 없음.
   - 캐릭터: 1024×1536 또는 1086×1448 RGBA. 인물이 캔버스 높이의 93~98%를 차지하므로, 합성할 때는 **캔버스 크기가 아니라 인물 높이를 기준으로 스케일을 맞춰야 한다.** HERO와 POSE 일부는 위·아래 여백이 9~15px에 불과해, 요구한 "generous margin"을 지키지 못했다.
   - Prop: 1448×1086, 1254×1254, 1086×1448 RGBA.

---

## 공통 규칙 (5개 카테고리에 모두 반복되는 것)

- **상속 순서**: `TK_MASTER_STYLE` → `TK_MASTER_EVENT_SAMPLE_001`(style·staging anchor) → 카테고리 규칙.
  - 샘플은 "그대로 복제하지 말고 자산 단위로 해체·일반화"하는 것이 원칙이다.
  - 똑같은 요소가 필요할 때만 `MASTER ART EXACT RECONSTRUCTION`을 쓴다.
- **샘플에서 계승할 8요소**: quarter-view historical stage composition / portrait+stage+dialogue UI 결합 / painterly historical rendering / dark restrained palette / readable acting zone / 큰 hero portrait와 작은 in-stage actor의 위계 / elegant but restrained prop density / dramatic yet controlled mood.
- **판정 순서**는 어느 방이든 같다. 재사용 → 변형 → 신규. 신규로 판정되면 먼저 canonical 기준본을 만들고, 그다음에야 variation을 만든다.
- **재사용 테스트**: "최소 5개의 서로 다른 이벤트에 자연스럽게 쓰일 수 있는가."
- **우선순위**: A(여러 이벤트에서 공용·핵심) / B(특정 상황군에서 반복) / C(드물거나 특수).
- **생산 흐름**: 라이브러리 디렉터 방이 독립 하위 채팅용 프롬프트를 쓴다 → 별도 방에서 생성한다(응답은 이미지 1장, 설명 없음) → 결과를 라이브러리 방에 올려 검수한다 → MASTER 통합 테스트.
- **공통 금지 목록**: photorealism / 3D-render look / anime proportions / wuxia·xianxia / samurai·일본 건축 / Qing·Ming 궁정의 사치 / 유럽 중세 양식 / fantasy armor·architecture / excessive gold·red-and-gold / glowing elements·magic / dramatic bloom·cinematic spotlight / glossy materials / excessive particles·fog / modern objects / text·logo·UI / "generic AI fantasy concept-art look".
- **투명 자산 공통**: transparent background / 단일 대상 / 잘림 금지(발·관모·소매·무기 포함) / generous margin / 그림자를 배경에 굽지 않음 / 환경 요소 없음.
- **시대 언어**: Eastern Han / Three Kingdoms에서 영감을 받는다. 박물관 수준의 재현보다 프로젝트 내부의 일관성을 우선한다.

---

## 1. STAGE

### 1.1 운영 규칙
- **ID**: `TK_STAGE_[CATEGORY]_[NUMBER]`, Priority A/B/C. 승인되면 canonical stage, 파생형은 variation으로 관리한다. 목표는 적은 수의 강력한 canonical stage이다.
- **원칙**: 인물이 서사의 중심이고 배경은 보조다. **배경이 캐릭터보다 주인공처럼 보이면 실패**이다. 무대는 예쁜 그림이 아니라 재사용 가능한 연기 공간이다.
- **카메라**: strict **elevated quarter-view / mild 3/4**.
  - 바닥이 보일 만큼 높고, 서 있는 인물의 몸과 얼굴이 읽힐 만큼 낮게 잡는다.
  - moderate depth, restrained foreshortening, 수직 건축선을 안정되게 유지한다.
  - 금지: top-down / isometric map / bird's-eye / wide-angle 왜곡 / low angle / Dutch angle / 전장 파노라마.
  - 모든 무대가 **같은 카메라 계열**을 써서, 같은 전신 캐릭터 자산을 여러 무대에서 재사용할 수 있어야 한다.
- **스케일 앵커**: 무대에 인물은 그리지 않는다. 중경에 선 성인이 **화면 높이의 28~32%(기준값 30%)** 를 차지하도록 설계한다. canonical 정의 단계에서는 26~34%로 적었다. 문·책상·선반·천막도 이 보이지 않는 인물 스케일에 맞춘다. 과대 건축 금지.
- **Acting zone**: 중앙~중앙우측(막사는 중앙·중앙전면)을 비워 둔 **EMPTY ACTING ZONE**으로 둔다.
  - 지원해야 할 동작: 2~4인 대화, 전령 접근, 두루마리 전달, 절·경례, 테이블 가리키기, 2~3걸음 이동, 칼 뽑기.
  - 테이블·기둥·화로·병풍을 그 안에 두지 않는다. "의도적으로 비운" 느낌이어야 한다.
- **Portrait safe zone**: 화면 왼쪽 **25~30%**. 완전히 비우는 것은 아니다. 더 어둡고, 구조가 단순하고, 대비가 낮아야 한다. 주출입구·핵심 지도·초점은 두지 않는다.
- **Dialogue UI safe zone**: 화면 아래 **18~20%**. 얼굴·출입구·대체 불가 정보 금지. 가구 하단이나 바닥 질감, 전경 프레임은 걸쳐도 된다.
- **출입구**: 주출입구는 오른쪽 또는 오른쪽 뒤(막사는 오른쪽·오른쪽 앞). 들어와 몇 걸음 걸어 acting zone에 닿는 동선이 보여야 한다. 화면 가장자리에서 그냥 튀어나오는 방식은 금지. 막사는 "네 면이 똑같이 열린 구조"를 금지한다.
- **레이어**: BG FAR / BG NEAR(막사는 BG CAMP) / MIDGROUND / FOREGROUND. 움직일 요소(불꽃·연기·깃발·천막 자락·커튼)는 분리할 수 있게 그린다.
- **디테일 위계**: acting zone 바닥과 테이블이 가장 높고, 선반·병풍·천막이 중간, 원경·하늘이 가장 낮다.
- **조명**: base는 **neutral day / overcast**. 주광은 오른쪽 개구부에서 들어오는 차가운 자연광, 따뜻한 등잔·화로 빛은 아주 약한 악센트로만 쓴다. NIGHT로 쉽게 바꿀 수 있어야 한다.
- **소품 밀도**: 기능적인 것만 둔다. 테이블 위 기본 세트는 지도 1, 두루마리 2~3, 문방구, 인장 또는 문진 1, (선택) 등잔 1이다. 막사의 "나쁜 예"는 수십 개의 창, 다수의 방패, 갑옷 행렬, 보급 더미, 전리품이다.
- **역사 언어**: 목조 가구, 어둡거나 옅게 옻칠한 목재, 죽간, 직조 돗자리, 소박한 청동 등잔. 막사는 무거운 직조 천, 나무 기둥, 밧줄, 다진 흙, 목책이다. 몽골 유르트·일본 진영·유럽 천막은 금지한다.

### 1.2 자산 표
| Asset ID | 내용 | 상태 | 최종 후보 이미지 | 핵심 결정 · 검수 의견 |
|---|---|---|---|---|
| TK_STAGE_STRATEGY_ROOM_001_CANDIDATE_A | 전략실·집무실·군사회의 실내(A CORE). 분류: 신규 무대 | **SELECTED FOR MASTER INTEGRATION TEST #1** | `S-ROOM/images/002.png`(=004), `S-LIB/images/003.png` | 왼쪽 뒤 기록 선반, 가운데 뒤 4폭 산수 병풍, 오른쪽 뒤 발코니·회랑, 오른쪽 아래 전략 테이블. 검수: "MASTER SAMPLE 계승력 매우 좋음 / acting zone 명확 / 테이블 위치 적절 / F·M·B 안정 / Portrait+Dialogue 호환 높음". **[관찰]** 이벤트 샘플에서 인물과 UI만 걷어낸 것에 가까울 만큼 배치가 거의 같다. 프롬프트의 "Do NOT copy the exact composition literally"와 어긋나지만 기록상 지적은 없다. 오른쪽 뒤에 용 문양 깃발이 있다. |
| TK_STAGE_CAMP_COMMAND_001_CANDIDATE_A | 야전 지휘막사(A CORE) | **HOLD — SECONDARY STARTER CANDIDATE**(폐기 아님) | `S-CAMP/images/002.png`, `S-LIB/images/002.png` | 검수 긍정: quarter-view 유지, center acting zone 양호, 오른쪽 출입 동선 양호. 지적: **깃발·문양이 특정 세력을 연상시킴**, **왼쪽 무기·상자 밀도**, **오른쪽 외부 밝기·대비**를 줄일 것. 용도: 1차 통합에 성공한 뒤 같은 캐릭터·포즈를 야전으로 옮겨 보는 2차 검증용. |

### 1.3 계획 목록 (원문 그대로)
- **Stage 주요 카테고리(19)**: 궁정/알현실, 집무실/서재, 침실/병실/내실, 저택/안뜰, 정원/누각/연회, 군영/지휘막사, 성문/성벽/관문, 도시 거리/시장, 초가/농가, 산길/숲길, 강변/나루터, 야전/전쟁터, 사당/제단/사찰, 역참/객잔, 황궁 복도/회랑, 비밀 밀담, 감옥/취조, 창고/병기고, 선박/수상 지휘 공간.
- **Variation 판단**
  - Strategy Room: DAY가 base, **NIGHT가 우선순위 높은 variation**, **URGENT COUNCIL은 먼저 dressing set으로 처리**.
  - Camp: DAY/CALM이 base, 이후 NIGHT·URGENT variation.
- **Strategy Room 지원 이벤트**: 군주·책사 정책 논의, 책사의 작전 설명, 전황 보고 수령, 전령의 급보, 책사 간 논쟁, 명령서 검토, 지도 연구, 장수 임명, 출정 전 회의, 승전·패전 후 검토, 1:1 밀담.
- **Camp 지원 이벤트**: 전황 보고, 작전 논의, 군령 하달, 전령 접수, 출전 전 회의, 긴급 회의, 전투 후 분석, 장수 임명, 야간 작전 계획.
- **Modular components**
  - Strategy Room(18): BASE FLOOR, MAIN BACKGROUND ARCHITECTURE, LEFT RECORD SHELVES, CENTER STRATEGY SCREEN, RIGHT CORRIDOR/BALCONY, STRATEGY TABLE, FOREGROUND LEFT FRAME, FOREGROUND RIGHT FRAME, CAMPAIGN MAP, SCROLL SET, WRITING SET, LAMP, BRAZIER, LOW STOOL, OPTIONAL COMMAND BANNER, LAMP FLAME, BRAZIER FIRE, LIGHT SMOKE.
  - Camp(20): BASE CAMP GROUND, MAIN COMMAND TENT, REAR TENT PANEL, LEFT SUPPORT/TENT EDGE, RIGHT SUPPORT/TENT EDGE, COMMAND TABLE, FOREGROUND LEFT FRAME, FOREGROUND RIGHT FRAME, BACKGROUND CAMP LAYER, BACKGROUND TERRAIN, CAMPAIGN MAP, ORDER/SCROLL SET, COMMAND TALLY SET, CRATE SET, OPTIONAL WEAPON RACK, COMMAND BANNER, BRAZIER, BANNER SWAY ELEMENT, BRAZIER FLAME, LIGHT SMOKE.
- **권장 조립 순서**: STRATEGY_ROOM + HERO 후보 + GENERIC 후보 + BASIC POSE(EXPLAIN/REPORT/LISTEN) + STRATEGY TABLE/MAP/SCROLL PROPS + HERO PORTRAIT + DIALOGUE UI → MASTER INTEGRATION TEST #1 → 문제 원인 분리 → 해당 라이브러리 방으로만 반환.
- [불명] 그 밖의 다음 무대 생산 목록(두 번째 웨이브)은 기록에 없다.

### 1.4 재사용 프롬프트 패턴 (승인된 Strategy Room 프롬프트에서)
- "This is not a beautiful standalone concept-art illustration. This is a **reusable acting space for repeated event production**."
- "Use a strict **elevated quarter-view / mild 3/4 perspective**… high enough to reveal usable floor space… low enough that standing characters retain readable bodies and faces."
- "A normal adult standing in the main midground should occupy approximately **28–32% of full image height**… roughly 30% as the primary scale anchor."
- "The left approximately 25–30%… slightly darker, structurally simpler, lower contrast, no indispensable narrative object, no main entrance."
- "Restrained **neutral daytime / overcast daylight base**. Primary light: soft cool-natural daylight entering from the right-side opening. Secondary accents: very subtle warm lamp or brazier light."
- "Use a restrained triangular composition… Avoid perfect symmetry. Functional, inhabited and authoritative without looking royal or luxurious."
- 막사용: "**DAY / CALM MILITARY CONDITION**… Avoid bright blue-sky heroic lighting. Keep the tent interior slightly darker than the exterior."

---

## 2. GENERIC

### 2.1 운영 규칙
- **정체성**: Generic은 주인공이 아니라 **functional actor**다. 목표는 "적은 수의 canonical actor에 pose·prop·equipment·color variation을 더해 세계 전체를 표현하는 것"이다.
- **ID**
  - `TK_GEN_[CATEGORY]_[NUMBER]`
  - 포즈 variation: `TK_GEN_OFFICIAL_001_STAND`, `_BOW`, `_KNEEL`, `TK_GEN_SOLDIER_001_GUARD`
  - 색·장비 variation: 별도 suffix
- **변형으로 처리할 범위**: 색, 작은 계급 차이, 무기, 모자·관모, 외투 추가·제거, 계절, 손에 든 소품. "장면 분위기가 다르다"는 이유만으로는 신규를 만들지 않는다.
  - 예: 야간 성문 경비 = SOLDIER_001에서 창을 횃불로 바꾸고 외투를 더한다.
  - 예: 의원 = 신규 `TK_GEN_DOCTOR_001`(B).
- **Hero 위계**: Generic은 Hero보다 단순한 얼굴, 약한 실루엣, 적은 레이어·문양, 낮은 대비·채도, 단순한 관모, 상징 소품 0, 시그니처 제스처 없음, 극적 조명 없음.
  - 핵심 문구: "SAME WORLD, SAME ART QUALITY, LOWER NARRATIVE IMPORTANCE."
  - 판정 기준은 "덜 자세한가"가 아니라 **"덜 중요해 보이는가"** 이다.
- **식별 공식**: 역할 1 + 체형 특징 1 + 얼굴·수염 특징 1 + 색상군 1. 그 이상의 특이 요소는 넣지 않는다.
- **얼굴**: 유명 인물급의 강한 특징, 미남·미녀, 과장된 악당 얼굴, 독특한 흉터, 화려한 수염은 금지한다. 같은 얼굴군을 일부 재사용할 수 있지만, 같은 장면에서 복제인간처럼 보이면 안 된다.
- **체형 4종**: BODY A 보통(문관·시민·시종) / B 마름(노문관·의원·학자) / C 건장(병사·무관·경비) / D 크고 무거움(중갑·친위대장, 제한적으로만).
- **복식 위계**: 하층민 → 도시민·상인 → 하급관리(관모+관복) → 상급 Generic 관리 → 병사 → 무관 → 친위대장(Generic의 상한). Generic이 Hero 장수의 갑옷보다 화려해서는 안 된다.
- **갑옷**: 차이는 coverage·투구·어깨·흉갑 구조·무기로 낸다. giant pauldron, spike, glow, gold trim, 용 모양 갑옷, 판타지 판금은 금지. SOLDIER_001의 **LIGHT–MEDIUM이 일반 병사 갑옷의 상한(ceiling)** 이다.
- **색상군 예**: earth brown, muted blue, desaturated green, gray, dull burgundy, dusty ochre. Hero의 상징색과 겹치면 Generic 쪽 채도·명도를 낮춘다. 색만 바꾼 clone은 남발하지 않는다.
- **표정**: moderately expressive. neutral, attentive, worried, tired, pleased, afraid, angry 범위 안에서만.
- **좌우 방향**: 기본은 자연스러운 3/4. FACE LEFT/RIGHT를 만들 수 있지만, 수평 뒤집기로 복식·무기 배치가 어색해지면 별도 variation으로 만든다.
- **무기·소품**: 본체와 분리하는 구조로 설계한다(창·검·활·두루마리·문서·쟁반·약상자·등·깃발·악기). 손과 소품이 엉키지 않게 한다.
- **Canonical standing 먼저**: 첫 산출물은 중립 전신 기준본 1장으로 제한한다. bow·kneel·run 같은 포즈를 동시에 만들지 않는다.
- **[제갈량 시그니처 금지]**: Generic에는 ivory/white robe + white headcloth + feather fan 조합을 쓰지 않는다.
- **Hero 대비 스케일(stage actor 기준 100)**: Official 94~100 / Messenger 94~98 / Soldier 96~101.
- **Starter 색 분리**: Official은 blue-gray / Messenger는 earth brown·ochre / Soldier는 olive·iron gray.
- **통합 리스크 체크리스트(10)**: 너무 잘생기거나 멋있음 / Official이 제갈량 계열로 변함 / Soldier 갑옷이 Generic ceiling을 넘음 / 단독으로는 좋지만 무대에서 너무 큼 / 모든 Generic의 얼굴 밀도가 같음 / 포즈 적용 시 복식이 붕괴 / 소품이 정체성이 됨 / 비슷한 muted brown NPC만 남음 / 무대 조명과 단독 자산 조명이 충돌 / 세 캐릭터가 다른 게임처럼 보임.

### 2.2 자산 표
| Asset ID | 내용 | 상태 | 최종 후보 이미지 | 핵심 결정 · 검수 의견 |
|---|---|---|---|---|
| TK_GEN_OFFICIAL_001_CANDIDATE_A | 중년 문관(A). 43~52세, BODY A, 중~중상급. muted blue-gray·charcoal blue, 어두운 관모, 짧은 턱수염, Neutral Council Standing(손을 허리 앞에 모음) | **REVISE 후 integration** | `G-OFF/images/002.png` = `G-LIB/images/002.png` = MASTER `033.webp` (1086×1448) | **Hero 위계 리스크가 셋 중 가장 크다.** 얼굴이 개성적이고, 관모 실루엣이 선명하고, 수염이 잘 정리되어 있고, robe layering이 풍부하며, 허리 장식과 깃 문양이 눈에 띈다. 수정: 얼굴 식별력 15~20% 감소, 수염 형태 단순화, 버클 축소, 깃 문양 약화, 관모를 더 평범하게, robe 대비 하향. |
| TK_GEN_MESSENGER_001_CANDIDATE_A | 보고 전령(A). 24~34세, 가벼운 A/C 혼합. earth brown·dusty ochre·muted gray, 천 모자·여행 두건, 허리 문서 주머니, 한 발 앞의 준비 자세, 갑옷 없음 | **PASS → integration 진행** | `G-MSG/images/002.png` = `G-LIB/images/003.png` = MASTER `032.webp` (1024×1536) | 셋 중 Generic의 목적에 **가장 정확하다**. Hero처럼 보이지 않고, "이동하는 실무자"로 읽히며, 짧은 옷과 좁은 소매가 달리기·무릎 꿇기에 적합하다. 주머니는 역할을 암시만 하고 정체성을 독점하지 않는다. 추천 첫 포즈: KNEEL_REPORT, RUN_REPORT, PRESENT_DOCUMENT. |
| TK_GEN_SOLDIER_001_CANDIDATE_A | 일반 병사·경비(A). 25~38세, BODY C, LIGHT–MEDIUM. 소박한 투구, lamellar 흉갑, charcoal brown·olive·iron gray, 맨손 | **MINOR REVISE 후 integration**("PASS에 가까운 REVISE") | `G-SOL/images/001.png`(=003) = `G-LIB/images/004.png` = MASTER `031.webp` (1086×1448) | 긍정: 역할이 즉시 읽히고 판타지화되지 않았다. 무기가 없어 spear·sword·shield로 확장하기 좋다. 지적: Generic 치고 얼굴과 상체 존재감이 강하고, 어깨 갑옷·흉갑 면적이 커서 "하급 무관"처럼 보일 수 있다. 수정: 어깨 갑옷 폭 축소, 눈썹·턱선 카리스마 10~15% 하향, 흉갑 금속 대비를 낮춤. |

- **존재감 수치**: 현재 체감은 Official 100 / Soldier 88 / Messenger 72이다. 목표는 **Official 85 / Soldier 75 / Messenger 65**.
- **세 명의 공통 장점**: 렌더링 밀도·피부 표현·천 질감이 통일되어 있고, saturation 상한이 비슷하며, 한 시대권으로 읽히고, 사실·애니·판타지 쪽으로 튀는 캐릭터가 없다.

### 2.3 계획 목록 (원문 그대로)
- **카테고리 전체**
  - CIVIL OFFICIALS: 젊은 문관, 중년 문관, 노년 문관, 하급 관리, 지방 관리, 서리/기록 담당자
  - MILITARY: 경갑 무관, 중갑 무관, 친위대장, 일반 병사, 창병, 궁병, 방패병, 기병, 성문 수비병, 군영 경비병
  - SUPPORT/SERVICE: 전령, 시종, 하인, 마부, 짐꾼, 수행원
  - CIVILIAN: 상인, 장인, 농민, 도시 시민, 여성 시민, 노인, 청년, 어린이
  - SPECIAL FUNCTION: 의원, 약사, 승려, 도사, 악사, 무희, 연회 시종, 포로, 죄수, 간수, 사절 수행원
- **우선순위 예시**: A(일반 문관, 병사, 무관, 시종, 시민, 전령) / B(의원, 상인, 악사, 간수, 승려) / C(특정 직업인, 특수 의식 참가자, 특정 지역 주민)
- **ID 예시**: `TK_GEN_OFFICIAL_001/002`, `TK_GEN_SOLDIER_001`, `TK_GEN_GUARD_001`, `TK_GEN_CIVILIAN_001`, `TK_GEN_SERVANT_001`, `TK_GEN_MERCHANT_001`, `TK_GEN_DOCTOR_001`
- **Starter Core 5인(설계 단계)**
  - `TK_GEN_OFFICIAL_001` 중년 문관(A), `TK_GEN_OFFICIAL_002` 젊은 문관(A), `TK_GEN_MESSENGER_001` 보고 전령(A), `TK_GEN_ATTENDANT_001` 회의 시종(A), `TK_GEN_CLERK_001` 하급 관리·서리(A).
  - 중복 통합 규칙: 지방관·고위관리는 OFFICIAL_001의 변형 / 젊은 참모·비서관은 OFFICIAL_002 / 급사·군령 전달자는 MESSENGER_001의 장비 변형 / 연회 시종·문지기 보조는 ATTENDANT_001의 소품 variation / 기록관·문서 담당은 CLERK_001의 소품 variation.
  - 목표: 5명으로 정치·행정 배역 25~40개를 해결한다.
  - [불명] OFFICIAL_002·ATTENDANT·CLERK의 상세 카탈로그와 프롬프트는 기록에서 "상세히 작성함"으로 생략되어 있다.
- **다음 Generic wave**: 1) `TK_GEN_ATTENDANT_001_CANDIDATE_A` 2) `TK_GEN_CLERK_001_CANDIDATE_A` 3) `TK_GEN_OFFICIAL_002_CANDIDATE_A` 4) `TK_GEN_CIVILIAN_001_CANDIDATE_A` 5) `TK_GEN_GUARD_CAPTAIN_001_CANDIDATE_A`.
- **캐릭터별 포즈 호환 목록**
  - Official: NEUTRAL_STAND, ATTENTIVE_STAND, RESPECTFUL_BOW, KNEEL_REPORT, PRESENT_DOCUMENT, POINT_MAP, LISTEN_WORRIED, SEATED_COUNCIL, WALK_FORMAL
  - Messenger: NEUTRAL_READY, RUN_REPORT, WALK_FAST, KNEEL_REPORT, PRESENT_DOCUMENT, RESPECTFUL_BOW, POINT_DIRECTION, EXHAUSTED_ARRIVAL, WAIT_ATTENTION
  - Soldier: NEUTRAL_GUARD, ATTENTION, SPEAR_GUARD, WEAPON_READY, WALK_PATROL, RUN, KNEEL, SALUTE, RESTRAIN_PRISONER, INJURED, FALLEN
- **캐릭터별 향후 모듈 소품**
  - Official: scroll, bamboo slips, official document, seal box, map pointer
  - Messenger: sealed dispatch, bamboo slips, scroll, official letter, small military dispatch flag, satchel
  - Soldier: spear, sword, shield, bow, torch, banner pole(허리의 작은 빈 칼집은 허용)

### 2.4 재사용 프롬프트 패턴 (PASS를 받은 Messenger와 공통부)
- "2D painterly historical rendering / sophisticated but restrained brushwork / natural anatomy / believable cloth weight / dark restrained palette / non-photorealistic game illustration / moderately textured surfaces"
- "The character must look as if he could naturally appear as **one of the smaller stage actors** inside the attached event sample."
- "Natural full-body 3/4 historical game-character view… No extreme perspective. No frontal fashion-model character sheet. No cinematic low angle."
- "This asset is primarily a MODEL REFERENCE… The objective is: ROLE READABILITY + REUSABILITY + HERO SUBORDINATION."
- "His narrative importance comes from his **FUNCTION, not his appearance**."
- "Neutral Ready Standing… one foot slightly forward to imply readiness… Arms relaxed. Hands empty."
- 병사용: "Generic military characters can easily become too heroic because armor naturally increases silhouette complexity. Prevent this."

---

## 3. HERO

### 3.1 운영 규칙
- **목표**: "멋있는 장수 제작"이 아니라 **identity drift 방지**다. 각 인물이 수십 개의 이벤트와 포즈를 거쳐도 같은 사람으로 유지되어야 한다.
- **요청 분류(4)**: 기존 Canonical Hero 재사용 / 기존 Hero Pose Variation / 기존 Hero Costume·Era Variation / Canonical Hero 신규 제작 필요.
  - Pose Variation일 때 허용되는 변경은 팔·손·중심축·시선뿐이다. 얼굴·체형·복식·색·수염·관모는 LOCK.
- **확정 순서**: Canonical Identity → Full Body → Face → Silhouette → Costume → Neutral Pose. canonical 기준본이 확정되기 전에는 변형 생산을 막는다.
- **레퍼런스 우선순위**: ① 승인 portrait가 **절대적 얼굴 기준** ② `TK_MASTER_EVENT_SAMPLE_001`이 전신·스케일·통합 기준 ③ `TK_MASTER_STYLE`이 렌더링 기준.
- **밀도 규칙**: 전신 event actor는 **portrait 로컬 디테일의 50~65%** 로 그린다. "portrait detail ≠ full-body detail / portrait identity = full-body identity".
  - 줄일 것: 미세 모공, 작은 자수, 과한 주름, 작은 금속 디테일, 관의 구슬 렌더링.
- **금지(사용자 지시)**: portrait를 더 잘생기게, 젊게, 화려하게 재해석하지 말 것. 이벤트 샘플 속 작은 인물을 그대로 확대 복제하지 말 것.
- **ID**: `TK_HERO_[NAME]_[NNN]`. 관리 대상 주요 인물은 유비, 조조, 손권, 관우, 장비, 제갈량, 여포, 동탁, 원소, 주유, 사마의.
- **실루엣 대비(문서화된 원칙)**: 제갈량 = pale, vertical, flowing, slender / 조조 = crimson, compact, structured, solid. "길고 밝고 유연" 대 "짧고 어둡고 단단".
- **통합 테스트에서 볼 것**: portrait와 전신의 동일인물성 / 전신의 과잉 디테일 / 무대 크기에서 얼굴이 뭉개지는지 / 관모가 뭉개지는지 / 소매 간섭 / Hero 위계 / 두 인물의 대비 / portrait가 무대 위 배우보다 여전히 우세한지 / 부채·검·관이 과하게 튀는지.
- [불명] 초기 역할 정의 중 24개 원칙 절(IDENTITY LOCK SYSTEM, CANONICAL ERA VARIANT SYSTEM, SIGNATURE VISUAL CUE 등)은 기록에 제목만 있고 본문이 없다.

### 3.2 자산 표
| Asset ID | 내용 | 상태 | 최종 후보 이미지 | 핵심 결정 · 검수 의견 |
|---|---|---|---|---|
| TK_HERO_ZHUGELIANG_001_CANDIDATE_A | 제갈량 전신 neutral. 얼굴 기준은 `H-ZGL1/images/001.png`(= MASTER `014.webp` 제갈량 canonical portrait) | **PASS → integration 진행 권장**, 추가 재생성 없음 | **`H-ZGL1/images/003.png` = `H-LIB/images/003.png`**(검수본, 1024×1536). 별도 생성본 `H-ZGL2/images/002.png`(=004)는 미검수이며 디자인이 거의 같다 | Lock: 좁고 긴 얼굴, 가는 눈, 뾰족한 턱수염, 밝은 윤건(lunjin), warm ivory·parchment 도포, 회색 단, 백우선을 가슴 아래에 든다. 칭찬: 얼굴 특징·긴 수직 실루엣·우선이 모두 잘 나왔다. **지적: 우선이 약간 크다.** 축소하면 얼굴보다 부채가 먼저 읽힐 위험이 있어 100% / 90% / 80% 비교를 권장했다. |
| TK_HERO_CAOCAO_001_CANDIDATE_A | 조조 전신 neutral. 진홍 구조형 관복, 허리 검집, 흑색 관 | **PASS WITH NOTES → integration 진행 권장** | **`H-CC1/images/004.png` = `H-LIB/images/002.png`**(2차 보정, 검수본, 1086×1448). 1차는 `H-CC1/003.png`. 별도 세션 생성본 `H-CC2/002.png`(1차), `H-CC2/003.png`(2차, 구슬 면류관, worklog가 "현재 후보"로 표시)는 미검수 | 칭찬: 제갈량보다 넓고 단단한 상체, 짧은 사각 얼굴, 좁은 눈, 짧은 콧수염, 턱수염 없음, deep crimson+black, 닫힌 자세, 허리 검. 지적: **A. 관모가 강해 무대 크기에서 검은 덩어리로 읽힐 수 있음. B. 허리 장식·벨트·술·검집·문양 밀도가 제갈량보다 높음. C. 얼굴의 권위감이 portrait와 경쟁할 수 있음.** 방 안 2차 보정 내용: 관의 bead-string 강화, 얼굴을 초상 기준으로 재고정, 금장·장식 밀도 억제. **⚠ 얼굴 기준 오류 — 0장 3번 참조.** |

- **조조 정의 변화 [불명]**
  - 설계 단계(H-LIB 02) 정의: charcoal / ink black / dark brown-black + restrained crimson, restrained military-political headgear, 검.
  - 생산 단계(H-LIB 03) 정의: deep crimson + aged-gold trim + "approved portrait의 mianguan".
  - 생산 단계 사양이 근거로 든 "approved portrait"가 어느 그림인지는 기록에 없다. 실제로 첨부된 그림은 사마의 초상이다.

### 3.3 계획 목록 (원문 그대로)
- **추천 제작 순서(설계 단계)**: 유비 → 관우 → 장비 → 손권 → 여포 → 주유 → 조운 → 사마의
- **다음 Hero wave(생산 단계)**: `TK_HERO_LIUBEI_001_CANDIDATE_A`, `TK_HERO_GUANYU_001_CANDIDATE_A`, `TK_HERO_ZHANGFEI_001_CANDIDATE_A`, `TK_HERO_SUNQUAN_001_CANDIDATE_A`
- **포즈 호환 목록**
  - 제갈량: neutral, speak, explain, point, command, bow, sit, walk, injured, kneel
  - 조조: neutral, speak, command, point, sit, walk, draw sword, amused, angry, concerned, bow, injured
- **분리 요구**
  - 제갈량: 팔, 부채, 소매, 몸통, 다리
  - 조조: 팔, 소매, 검·검집, 하의, 관 실루엣(망토형 레이어 금지)

### 3.4 재사용 프롬프트 패턴
- "REFERENCE PRIORITY: 1. approved portrait = **ABSOLUTE FACE IDENTITY** source / 2. TK_MASTER_EVENT_SAMPLE_001 = full-body event integration reference / 3. TK_MASTER_STYLE"
- "Do NOT redesign the face. Do NOT make him younger. Do NOT beautify him. Do NOT reinterpret him as a fantasy sage."
- "The full-body event actor must be LESS detailed than the portrait. Target approximately **50–65%** of the portrait's local detail density."
- "The fan is an identity cue, not a magical object… realistically hand-held, moderately sized, layered pale feathers, restrained dark handle."
- "The pose should communicate: **'He has already judged the situation before speaking.'** Do NOT shout. Do NOT point."
- "For full-body stage readability, simplify tiny crown detail if necessary, but do not replace the crown with generic military headwear."
- 스타일 마감: "Painterly historical 2D strategy-game illustration… Controlled painterly brush rendering. Moderate detail. Strong silhouette readability."

---

## 4. POSE

### 4.1 운영 규칙
- **필수 문장**(모든 포즈 프롬프트): **"This is a pose variation of an already approved canonical character, not a redesign."**
- **보존 LOCK**: face, facial proportions, age, body proportions, height, shoulder width, hair, beard, headwear, costume, armor, robe·sleeve 구조, footwear, colors, fabric patterns, rank details, weapon·canonical prop 디자인. 의도한 변경은 포즈뿐이다. **"Any visible identity drift is a failed result."**
- **포즈 원칙**: 연극적 과장 금지 / 손과 팔의 의미가 명확할 것 / 작은 화면에서도 읽힐 것 / full-body silhouette이 핵심 / 캐릭터별 의상은 바뀌지 않음 / 같은 포즈라도 캐릭터 성격에 따라 강도만 조정 / **떠 있는 발, 무게중심 붕괴, 과장된 연극 동작 금지**.
- **Standard vs Signature**
  - COMMAND·READ_LETTER·KNEEL·TOAST 같은 것은 Standard로 둔다.
  - 인물 정체성과 결합된 몸짓(관우가 수염을 쓰다듬는 동작, 제갈량+우선)은 `TK_SIG_[HERO]_[ACTION]_[NN]`으로 관리한다.
  - 승격 조건: 반복성, 인식성, canonical prop 결합성.
- **강도 분할**: 의미는 같고 강도만 다를 때 `_01`·`_02`로 나눈다(예: COMMAND_01 절제된 지시 / COMMAND_02 전장의 강한 지시). 손 각도만 다른 변형을 무한히 늘리지 않는다.
- **Hero vs Generic**: pose skeleton은 같다. HERO는 미세 표정·시선·손가락·소매·소품을 더 쓸 수 있다. GENERIC은 실루엣과 몸 방향을 우선하고 제스처 진폭을 줄인다.
- **포즈 프롬프트 필수 항목**: Pose ID, Pose name, Family, Narrative meaning, Body direction, Hand/arm placement, Head/eye direction, Expression level, Center of gravity, Prop interaction, Silhouette readability, Hero/Generic modulation, Character preservation, Transparent background, Negative.
- **실패 체크리스트**
  - 정체성: 얼굴·수염·헤어라인·체격·어깨폭·키 인상
  - 복식: 깃·소매·갑옷·허리띠·색·문양·관모·신발
  - 포즈: 떠 있는 발, 무게중심, 뒤틀림, 손·팔 비율
  - 서사: EXPLAIN이 COMMAND처럼, COMMAND가 분노처럼, LISTEN이 IDLE처럼, PRESENT_DOCUMENT가 READ_REPORT처럼, THINKING이 걱정처럼 보이는 경우
  - 축소 시 의미 소실 / 소품 융합·변형 / 연극적·애니식 과장
- **승격 순서**: character preservation → silhouette → narrative separation → stage-scale integration → APPROVED.
- **ID 체계 불일치 [관찰]**
  - 설계 단계: `TK_POSE_EXPLAIN_01`, `TK_POSE_COMMAND_02`, `TK_POSE_LISTEN_01`
  - 생산 단계: `TK_POSE_*_001_CANDIDATE_A`
  - GENERIC 방: `KNEEL_REPORT`, `POINT_MAP`, `NEUTRAL_READY`
  - HERO 방: `speak`, `amused`
  - 포즈 이름이 방마다 따로 놀아 통일이 필요하다.

### 4.2 자산 표 (6종 모두 CANDIDATE_A이며 **POSE 디렉터 검수 기록 없음**)
| Pose ID | Family · 강도 · 의미 | 지정된 적용 인물 | 산출 이미지 | 실제 결과와 핵심 결정 |
|---|---|---|---|---|
| TK_POSE_EXPLAIN_001_CANDIDATE_A | COMMUNICATION · LOW-MEDIUM · 차분한 설명(명령·설득·고함 아님) | 제갈량 | `P-EXP/images/002.png` = MASTER `039.webp` | 사양: 한 팔을 허리~가슴 아래 높이에서 손바닥을 위로 펴서 설명하고, 반대 손은 부채를 유지한다. 팔과 몸 사이에 negative space를 둔다. [관찰] 이벤트 샘플의 제갈량이 부채를 들고 다른 손을 펴는 모습으로 사양과 일치한다. 다만 도포에 문양이 들어가 HERO 후보(H-ZGL1/003)와 디자인이 다르다. |
| TK_POSE_COMMAND_001_CANDIDATE_A | AUTHORITY · MEDIUM · 결정 하달(분노·전장 고함 아님) | **조조** | `P-CMD/images/002.png` = MASTER `034.webp` | 사양: 한 팔로 방향선을 만들되, 손가락 하나로 찌르는 현대식 지시는 금지. **기록 주석: "대표 적용 인물은 Cao Cao인데 첨부 기준 이미지는 제갈량"** 이라서 결과가 부채를 든 제갈량이 팔을 뻗는 모습이다. 상하 여백은 약 15px [관찰]. |
| TK_POSE_LISTEN_001_CANDIDATE_A | RECEPTION · LOW · 적극적 경청(IDLE과 구분) | Generic official | `P-LIS/images/002.png` = MASTER `038.webp` | 사양: 하체는 고정하고 상체만 5~10° 화자 쪽으로 돌리며, 턱을 살짝 내리고 손은 몸 앞에 모은다. 팔짱·귀에 손 대기 금지. 기록: **이벤트 샘플 오른쪽의 보고받는 문관을 참고했고, 손에 문서 묶음을 들고 있다.** 사양은 "no props unless already canonical"이었다. [관찰] G-OFF 후보가 아니다(상투머리에 회색 포). |
| TK_POSE_PRESENT_DOCUMENT_001_CANDIDATE_A | DOCUMENT_TRANSFER · LOW · 공손한 문서 제출 | Messenger | `P-DOC/images/002.png` = MASTER `036.webp` (1086×1448) | 사양: 양손으로 상복부~가슴 아래 높이에서 약간 앞으로 내밀고, 문서는 교체 가능한 모듈 소품으로 둔다. [관찰] 결과는 G-MSG(갈색 단의)가 아니라 LISTEN과 같은 회색 포 문관이 죽간 두루마리를 내미는 모습이다. |
| TK_POSE_READ_REPORT_001_CANDIDATE_A | DOCUMENT_REVIEW · LOW · 보고서 열람(얼굴을 가리지 않음) | **조조**(주), 문관(부) | `P-READ/images/002.png` = MASTER `035.webp` | 생성기 캡션 기록: 긴 수염, ivory와 pale blue-gray 도포, 기하학·구름 문양 brocade, 금속 장식 띠, 구슬, 파란 술. [관찰] 제갈량형 인물이 펼친 죽간을 읽는 모습으로 조조가 아니다. HERO 후보보다 장식이 많다. 상하 여백은 약 9px. |
| TK_POSE_THINKING_001_CANDIDATE_A | COGNITIVE · LOW · 절제된 숙고(혼란·불안·슬픔 아님) | 제갈량(주), 문관(부) | `P-THK/images/002.png`(=004) = MASTER `037.webp` | 사양: 한 손을 턱이나 수염 근처에 두되 현대식 턱괴기는 금지하고, 얼굴을 가리지 않는다. [관찰] 제갈량형 인물이 한 손으로 부채를 들고 다른 손을 턱수염에 댄 모습으로 사양과 일치한다. |

### 4.3 계획 목록 (원문 그대로)
- **표준 포즈 카탈로그(36)**: TK_POSE_ IDLE_01, GREETING_01, BOW_01, EXPLAIN_01, PERSUADE_01, COMMAND_01, POINT_01, OBJECT_01, REJECT_01, ARGUMENT_01, FIST_RAISED_01, SURPRISE_01, FEAR_01, CONCERN_01, THINKING_01, ARMS_CROSSED_01, KNEEL_01, DEEP_BOW_01, WHISPER_01, RECEIVE_LETTER_01, READ_LETTER_01, HAND_DOCUMENT_01, HAND_SEAL_01, HOLD_CUP_01, TOAST_01, DRAW_SWORD_01, THREATEN_01, WALK_01, TURN_BACK_01, SIT_01, COLLAPSE_01, INJURED_01, DYING_01, BEDSIDE_01, LAUGH_01, MOURNING_01
  - 원 요청의 한국어 대응: 읍(formal greeting), 주먹 쥐고 들기, 밀담, 술잔, 건배, 칼 뽑기, 위협, 돌아서기, 쓰러짐, 임종, 병상, 애도 등.
- **Starter 6 분류(설계 단계)**: EXPLAIN_01 기존 Standard 재사용 / COMMAND_02 기존 Standard Variation / LISTEN_01 신규 Standard / PRESENT_DOCUMENT_01 Variation / READ_REPORT_01 Variation / THINKING_01 기존 Standard 재사용
- **다음 Pose wave**
  - A: PERSUADE, OBJECT, REJECT, RECEIVE_DOCUMENT, FORMAL_GREETING, RESPECTFUL_BOW
  - B: ARMS_CROSSED, CONCERN, WHISPER, HAND_SEAL, HOLD_CUP, TOAST
- **Interaction chain**
  - PRESENT_DOCUMENT → RECEIVE_DOCUMENT → READ_REPORT → THINKING
  - LISTEN → EXPLAIN → PERSUADE → OBJECT/REJECT → COMMAND

### 4.4 재사용 프롬프트 패턴
- "This is a pose variation of an already approved canonical character, not a redesign. … preserve the exact character identity and change ONLY the body pose."
- "The explanation hand must clearly separate from the torso. Create visible negative space between arm and body… readable when scaled down to a small stage actor."
- "This must clearly read as **ACTIVE LISTENING, not generic idle**… upper torso turned slightly toward the implied speaker (subtle 5–10 degree engagement)."
- "The document must be treated as a **MODULAR PROP**. Design clear hand contact points. Do not permanently merge the paper, scroll, or slips into the costume."
- "Avoid aggressive modern single-finger pointing… the whole hand or restrained grouped fingers indicate direction."
- **교훈 [관찰]**: 프롬프트가 아무리 정확해도 **첨부 이미지가 결과를 지배했다.** 포즈 방에는 반드시 해당 HERO·GEN 후보 전신 PNG를 첨부해야 한다.

---

## 5. PROP-FX

### 5.1 운영 규칙
- **원칙**: "새로 그리기보다 재사용, 장식보다 사건 전달, 단일 그림보다 독립 레이어." 소품은 사건을 읽게 하는 정보 자산이다. FX는 분위기를 보조할 뿐 인물·무대 앞으로 튀어나오지 않는다.
- **ID**
  - `TK_PROP_[CATEGORY]_[NUMBER]` / `TK_FX_[CATEGORY]_[NUMBER]`
  - 예: `TK_PROP_DOCUMENT_001` 서찰, `TK_PROP_SEAL_001` 옥새, `TK_PROP_WEAPON_003` 장검, `TK_PROP_FURNITURE_002` 군사용 책상, `TK_FX_FIRE_001` 횃불 불꽃, `TK_FX_SMOKE_002` 실내 향연, `TK_FX_WEATHER_003` 약한 비, `TK_FX_TRANSITION_001` 먹번짐 전환
- **Stage Prop vs Library Prop**
  - Stage 쪽: 공간 정체성을 만드는 대형 구조(책장, 병풍, 난간·기둥, 러그, 대형 책상, 원경 안개, 전경 프레이밍).
  - Library 쪽: 다른 무대로 옮겨도 사건 기능이 유지되는 것만 독립시킨다.
  - **책상은 Stage에 남기고, 상판에서 사건을 바꾸는 물건만 Library로 뺀다.** 상판 교체 예: 전략회의 = 지도+죽간 / 밀서 = 서찰+인장 / 군량 보고 = 장부+계산 죽간 / 임명 = 임명문+관인 / 출전 직전 = 지도+군령패.
- **제작 모드 2종**
  - `MASTER ART EXACT RECONSTRUCTION / MINIMAL RECONSTRUCTION`: 장면 종속 자산(TABLE, SCREEN). "Do NOT redesign / beautify / modernize", 가려진 부분은 최소한만 복원한다.
  - `REUSABLE CANONICAL GENERALIZATION`: 범용 자산(MAP, SCROLL, BRUSH, CANDLESTAND). "Do NOT simply crop", 샘플은 스타일과 시점의 앵커로만 쓴다.
- **Hero-linked prop**: 제갈량 백우선은 소유권이 `TK_HERO_CHARACTER`에 있고, PROP 라이브러리는 참조만 한다(`TK_PROP_HERO_ZGL_001`).
- **시점**: 탁상 소품은 **25~35° elevated oblique quarter-view**로 TABLE과 같은 원근을 쓴다. top-down 금지.
- **스케일**: 테이블은 성인 허리 높이로 2~4명이 둘러설 수 있게 / 지도는 상판의 큰 부분을 차지하되 전부 덮지 않게 / 두루마리는 팔뚝 길이 이하 / 붓은 손으로 잡을 수 있는 실제 길이 / **촛대는 실제 높이 20~35cm 느낌**으로 인물 몸통과 경쟁하지 않게 / 병풍은 서 있는 성인보다 높게.
- **레이어 분리**: **촛대(물체) / 불꽃(emissive) / glow(주변광) 3레이어를 합치지 않는다.**
  - 소품에 광원을 굽지 않고, 강한 그림자도 넣지 않는다(이중 그림자 방지).
  - 인물의 손을 굽지 않는다. 촛대는 심지·불꽃 부착점을 명확히 보여야 한다.
- **FX 원칙**: 루프 또는 단순 opacity·position 애니메이션. 가능하면 강도 단계를 둔다. 화려한 파티클 게임처럼 보이면 안 된다. **불꽃보다 주변 명암이 더 중요하다.**
- **FX 수치(카탈로그와 검수에서 확정)**
  - FLAME: 기본 수직, 끝만 흔들림, seamless 불규칙 loop 1.6~2.4초, 심지는 안정·가장자리만 변화. 수정 기준은 **좌우 ±2~3px, 높이 ±4%, 밝기 ±3~5%**, 크기는 현재의 35~50%, 짧고 둥근 심지 불꽃.
  - GLOW: radial로 위쪽으로 약간 확장, opacity 95→100→96→99 breathing, 주기 2.5~4초, 지도·손·책상 가장자리에만 영향. 수정 기준은 **inner 15~22% / middle 8~12% / outer 0%**, 아주 부드러운 falloff, 구름 텍스처 없음.
- **통합 리스크(11)**: 원근 불일치 / 스케일 drift(촛대·붓통이 커짐) / 소품에 조명을 구워 넣음 / 이중 그림자 / 지도·병풍·붓통이 배우보다 강함 / 책상 앞면과 인물 하반신 충돌 / 불꽃·glow 동기화 / FX 과애니메이션(모바일 HUD처럼 보임) / 종이 white-point 불일치 / 장면 종속 자산의 무리한 범용화 / 6개 소품을 한꺼번에 넣어 과밀해짐.
  - 성공 기준: "어떤 레이어도 '나만 따로 생성된 이미지'처럼 튀지 않는 것."

### 5.2 자산 표
| Asset ID | 내용 · 모드 | 상태 | 최종 후보 이미지 | 핵심 결정 · 검수 의견 |
|---|---|---|---|---|
| TK_PROP_TABLE_STRATEGY_001_CANDIDATE_A | 전략회의 목책상. Scene-specific, EXACT RECON. 통합용 A, 일반용 B | **PASS — Integration 직행**(8개 중 가장 먼저 잠정 승인 가능) | `X-TBL/images/002.png`(=004) = `X-LIB/images/002.png` (1448×1086) | 칭찬: quarter-view가 명확하고, 상판이 넓고, 장식이 절제되어 있으며, 다리가 합성을 방해하지 않고, 원본의 어두운 목재 언어와 맞는다. 단점: 원본보다 조금 깨끗해서 "가구 카탈로그" 같은 느낌. |
| TK_PROP_MAP_STRATEGY_001_CANDIDATE_A | 펼친 군사 지도. Reusable generalization, A | **CONDITIONAL PASS**(현재 것으로 테스트하되 A2 권장) | `X-MAP/images/002.png` = `X-LIB/images/003.png` | 문제: **현대 게임 지도처럼 정돈됨.** 도로망이 지나치게 명확하고, 도시 아이콘이 규격화되어 있고, 빨간 경로선과 깃발이 전략게임 UI를 연상시키며, 산이 완성형 지형 일러스트이고, 원본보다 밝고 정보가 많다. 수정: 정보 25~35% 감소, 성채 수 감소, 빨간 선 절반 이하, 깃발 최소화, 산 묘사 약화, 손으로 급히 표시한 느낌 강화, 가장자리 낡음 감소. |
| TK_PROP_SCROLL_SET_001_CANDIDATE_A | 말린 문서 3개 세트. Reusable, A | **A2 재생성 권장**(미실행) | `X-SCR/images/002.png` = `X-LIB/images/004.png` (1254²) | 문제: 산수화 두루마리, 죽간, 종이 문서가 섞여 "고대 중국 소품 3종 패키지"처럼 보이고 디테일이 과하다. 산수화는 장식화로 읽힌다. 수정: 종이 2 + 죽간 1, 산수화 제거, 겉면 표시 최소화, 끈 간소화, 밝기·낡음 감소, 약간 축소. |
| TK_PROP_BRUSH_HOLDER_001_CANDIDATE_A | 붓통과 붓 세트. Reusable, A | **CONDITIONAL PASS**(구조는 채택, A2 variation 권장) | `X-BRU/images/002.png` = `X-LIB/images/005.png` (1254²) | 문제: 크고 화려해서 현대 고급 서예세트처럼 보인다. 금속 테두리가 강조되고, 붓 4자루가 크고 제각각이며, 붓끝이 풍성하고, 붓받침까지 붙어 세트 상품 같다. 수정: 디테일 30% 감소, 붓 3자루, 굵기 차이 축소, 통 장식 간소화, 금속 반사 약화, 받침 제거 또는 별도 자산화. |
| TK_PROP_CANDLESTAND_001_CANDIDATE_A | 탁상 등화 받침, 불꽃·glow 없음. Reusable, A | **REJECT → "reference failure"로 보관** | `X-CDL/images/002.png`(=004) = `X-LIB/images/006.png` (1086×1448) | **8개 중 가장 문제가 크다.** "의식용 청동 제기 + 거대한 등잔 받침"처럼 보인다. 너무 높고, 받침이 넓고, 문양이 많고, 금속 하이라이트가 강하고, 상부가 물그릇 같고, 비율이 웅장하다. 재생성 지시: 높이 체감 40% 감소, 받침 폭 축소, 장식 50% 감소, 더 단순한 청동·흑동, 상부는 작은 기름 그릇이나 심지 홀더, 가벼운 실루엣. |
| TK_PROP_CANDLESTAND_001_CANDIDATE_A2 | 촛대 재생성 | **생성됨, 재검수 기록 없음** | `X-LIB/images/010.png`에만 있음 (1086×1448) | 불꽃과 glow 없이 독립 등화 PROP으로 만들었다. [관찰] 기둥이 짧아지고 문양이 줄었으며, 주둥이가 달린 기름 접시와 심지 홀더 형태다. [불명] A2 생성 프롬프트는 기록에 없다. |
| TK_PROP_SCREEN_PAINTED_001_CANDIDATE_A | 4폭 산수 병풍. Scene-specific, EXACT RECON, B | **PASS — Integration 직행**(약수정은 선택) | `X-SCN/images/002.png` = `X-LIB/images/007.png` (1448×1086) | 칭찬: 4폭 리듬, 적당한 프레임 밝기, 산수가 배경으로 읽힘, 인물 뒤에 두기 좋음, 실루엣 안정. 단점: 박물관에 전시된 복원품처럼 깨끗하다. 선택 수정: saturation 10~15% 하향, 내부 그림 대비 15~20% 하향, 붉은 표식 약화. |
| TK_FX_CANDLE_FLAME_001_CANDIDATE_A | 소형 등화 불꽃, A | **A2 재생성 권장**(미실행) | `X-LIB/images/008.png`에만 있음 (1254²) | 너무 커서 촛대 불꽃이 아니라 횃불이나 큰 초의 불꽃으로 읽힌다. 수정 수치는 5.1 참조. |
| TK_FX_INTERIOR_WARM_GLOW_001_CANDIDATE_A | 촛불 주변 국소 warm light, A | **A2 재생성 권장**(미실행) | `X-LIB/images/009.png`에만 있음 (1254²) | 광원 FX라기보다 **주황색 구름·안개 덩어리**처럼 보인다. "주황색 원을 올렸다"가 아니라 "왠지 이 주변만 조금 따뜻하다"가 되어야 한다. 수정 수치는 5.1 참조. |

- **권장 작업 순서(기록)**: ① 촛대 → ② 불꽃 → ③ Glow → ④ 두루마리만 A2. 그 뒤 지도·붓통·테이블·병풍까지 넣어 통합 테스트를 한 장 조립하고, 지도와 붓통의 수정 여부는 그 결과를 보고 정한다.
  - 실제로는 사용자가 "촛대만 재생성하자"고 해서 촛대만 했다. 불꽃·glow·두루마리 A2는 실행하지 않았다.
- **[불명]** FLAME·GLOW 하위 채팅방 기록이 없어 두 FX의 실제 생성 프롬프트 원문이 남아 있지 않다. 카탈로그 사양만 남아 있다.
- **ID 변경 [관찰·추정]**: 설계 단계 ID와 생산 단계 ID가 다르다.
  - MAP_001 → MAP_STRATEGY_001, DOCUMENT_001 → SCROLL_SET_001, WRITING_001 → BRUSH_HOLDER_001, LIGHT_001 → CANDLESTAND_001, FURNITURE_001 → TABLE_STRATEGY_001, SCREEN_001 → SCREEN_PAINTED_001, FX_FIRE_001 → FX_CANDLE_FLAME_001, FX_LIGHT_001 → FX_INTERIOR_WARM_GLOW_001.
  - 대응 관계는 설명 문구로 추정한 것이다. SEAL_001은 생산되지 않았다.

### 5.3 계획 목록 (원문 그대로)
- **PROP 카테고리 예**: 서찰, 죽간, 두루마리, 지도, 전략 지도판, 옥새/관인, 술잔, 술병, 상, 책상, 의자, 병풍, 침상, 관, 제단, 향로, 촛대, 등불, 횃불, 군기, 깃발, 창, 검, 활, 화살통, 갑옷 거치대, 보물함, 수레, 말 장구, 장례용 물품, 의약품, 악기.
- **FX 카테고리 예**: 불, 연기, 먼지, 안개, 비, 눈, 낙엽, 번개, 불티, 횃불 흔들림용 광원, 피격 먼지, 충격 효과, 먹번짐 전환, 붓터치 전환, 회상용 흐림, 강조 광원, 긴장감용 암전 그라데이션.
- **Starter PROP list(설계 단계)**
  - MAP_001 펼친 지도 A / DOCUMENT_001 말린 두루마리 세트 A / WRITING_001 붓·붓꽂이·먹·벼루 A / SEAL_001 관인 A / LIGHT_001 탁상 등화 A / DOCUMENT_002 펼친 서찰·보고문 A / BAMBOO_001 묶인 죽간 A
  - CONTAINER_001 문서용 목함 B / FURNITURE_001 전략 목책상(Exact Recon) B / SCREEN_001 산수 병풍(Exact Recon) C / HERO_ZGL_001 백우선(HERO 연계)
- **Starter FX list(설계 단계)**
  - FIRE_001 소형 등화 불꽃 A / LIGHT_001 warm glow A
  - SMOKE_001 얇은 등화 연기 B / ATMO_001 실내 미세 먼지 B / HAZE_001 산악 원경 안개 B / VIGNETTE_001 긴장용 가장자리 암부 B / LIGHT_002 지도·책상 국소 강조광 B
  - FIRE_002 강한 흔들림 등화 C
- **첫 우선 제작 7**: MAP_001, DOCUMENT_001, WRITING_001, SEAL_001, LIGHT_001, FX_FIRE_001, FX_LIGHT_001. 이것만으로 낮→밤, 회의→밀담, 전략회의→명령서 작성, 평온→긴장 전환을 무대 재제작 없이 처리할 수 있다.
- **Wave 2(추천, 착수 금지 상태)**: 1) `TK_PROP_LETTER_OPEN_001_CANDIDATE_A` 2) `TK_PROP_BAMBOO_SLIP_BUNDLE_001_CANDIDATE_A` 3) `TK_PROP_OFFICIAL_SEAL_001_CANDIDATE_A` 4) `TK_PROP_DOCUMENT_BOX_001_CANDIDATE_A` 5) `TK_PROP_WINE_CUP_001_CANDIDATE_A` 6) `TK_PROP_WINE_FLASK_001_CANDIDATE_A` 7) `TK_FX_INCENSE_SMOKE_001_CANDIDATE_A` 8) `TK_FX_TENSION_VIGNETTE_001_CANDIDATE_A`.

### 5.4 재사용 프롬프트 패턴 (PASS를 받은 TABLE·SCREEN과 범용 소품 공통부)
- "PRODUCTION MODE: **MASTER ART EXACT RECONSTRUCTION / MINIMAL RECONSTRUCTION**… Do NOT reinterpret it into a new furniture design. Do NOT beautify it."
- "Where hidden tabletop or leg areas must be reconstructed, reconstruct only the minimum needed… Do not invent new decorative structures."
- "Preserve restrained material shading, but remove scene-specific candle glow… It must accept separate lighting FX later."
- "Designed to sit BEHIND characters. Do not increase contrast or visual detail so much that the screen competes with hero portraits or stage actors."
- "Quarter-view tabletop perspective, approximately **25–35 degrees elevated oblique view**… Do NOT use perfect top-down perspective."
- "**PHYSICAL LIGHTING PROP ONLY. ABSOLUTELY NO FLAME. ABSOLUTELY NO GLOW.** … Clearly show the wick/flame attachment point." (A는 이 문구가 있었는데도 형태에서 실패했다.)
- 지도: "Leave enough visually calm map area for a character finger, hand, or pointer to later indicate locations." 검수 이후에는 "less information, hand-marked, fewer red routes/flags"를 더해야 한다.

---

## 6. 디렉터가 알아야 할 교정·반려 사유 모음 (중복 제거)

### 6.1 기록된 교정·반려 (사람 또는 상위·라이브러리 디렉터)
| # | 대상 | 판정 | 사유 → 교정 지시 |
|---|---|---|---|
| 1 | STAGE CAMP_COMMAND | HOLD | 깃발·문양이 특정 세력을 연상시키고, 왼쪽 무기·상자가 밀집되어 있고, 오른쪽 외부가 너무 밝고 대비가 강하다 → 모두 줄인다. 첫 조립용으로는 Strategy Room이 더 적합하다(샘플과 가장 가까운 family, 스케일 문제를 따로 진단하기 쉬움). |
| 2 | GEN OFFICIAL | REVISE | Hero 위계 리스크가 가장 크다. 얼굴이 개성적이고 관모·수염·layering·허리 장식·깃 문양이 강하다 → 얼굴 식별력 15~20% 감소, 수염 단순화, 버클·깃 문양 약화, 평범한 관모, 대비 하향. |
| 3 | GEN SOLDIER | MINOR REVISE | 얼굴·상체 존재감이 강하고 갑옷 면적이 커서 "하급 무관"처럼 보인다 → 어깨 폭 축소, 눈썹·턱선 카리스마 10~15% 하향, 흉갑 금속 대비 하향. |
| 4 | GEN 전체 | 수치 목표 | 존재감 현재 100 / 88 / 72 → 목표 85 / 75 / 65(Official / Soldier / Messenger). |
| 5 | HERO ZHUGELIANG | PASS(주의) | 우선이 약간 커서 무대 축소 시 얼굴보다 먼저 읽힌다 → 통합 테스트에서 100 / 90 / 80% 비교. |
| 6 | HERO CAOCAO | PASS WITH NOTES | 관모가 검은 덩어리로 읽히고, 허리 주변 디테일이 제갈량보다 많고, 얼굴의 권위감이 portrait와 경쟁한다. 방 안 2차 보정: 구슬 관 언어 강화, 얼굴 재고정, 금장·장식 억제. |
| 7 | PROP MAP | 조건부 | 현대 전략게임의 UI 지도 같다 → 정보 25~35% 감소, 빨간 선 절반 이하, 깃발 최소화, 손으로 표시한 느낌. "고대 장수가 실제 펼쳐놓은 지도"여야 한다. |
| 8 | PROP SCROLL_SET | A2 권장 | 3종이 섞여 기념품 패키지처럼 보이고, 산수화가 장식화로 읽힌다 → 종이 2 + 죽간 1, 산수화 제거, 밝기·낡음·크기 하향. |
| 9 | PROP BRUSH_HOLDER | 조건부 | 크고 화려하며 현대 고급 서예세트 느낌이다 → 디테일 30% 감소, 붓 3자루, 금속 반사 약화, 받침은 제거하거나 따로 분리. |
| 10 | PROP CANDLESTAND A | **반려**(reference failure) | 의식용 청동 제기처럼 크고 웅장하다 → 높이 40% 감소, 장식 50% 감소, 받침 폭 축소, 작은 기름 그릇 상부. A2를 재생성했다. |
| 11 | PROP SCREEN | PASS(선택 수정) | 복원된 박물관 전시품처럼 깨끗하다 → 채도 10~15%, 내부 대비 15~20% 하향, 붉은 표식 약화. |
| 12 | PROP TABLE | PASS(메모) | 원본보다 깨끗해 가구 카탈로그 같은 느낌이 있다. 수정 지시는 없다. |
| 13 | FX CANDLE_FLAME | A2 권장 | 크기 때문에 횃불처럼 보인다 → 35~50%로 축소, 짧고 둥근 불꽃, ±2~3px / ±4% / ±3~5%. |
| 14 | FX WARM_GLOW | A2 권장 | 주황색 안개 덩어리처럼 보인다 → inner 15~22 / middle 8~12 / outer 0%, 구름 텍스처 제거. |
| 15 | 생산 프로세스(전 방 공통) | 중단 지시 | 사용자가 "더 생성해야 하나?"라고 물었을 때 PROP 방은 "추가 생성보다 MASTER에서 재조립, **Wave 2로 넘어가면 안 된다**"고 답했다. STAGE·GENERIC·HERO 방도 같은 결론이다(샘플을 더 만들지 말 것, 새 Generic을 추가하기 전에 실제 크기로 합성할 것, Hero는 재생성 없이 투입할 것). |
| 16 | 규칙 차원의 교정(사용자 지시) | 금지 | HERO: portrait를 미화·젊게·화려하게 재해석하지 말고, 샘플 속 작은 인물을 확대 복제하지 말 것. STAGE: 배경이 주인공처럼 보이면 실패, acting zone을 충분히 비울 것. POSE: 떠 있는 발·무게중심 붕괴·연극 동작 금지. GENERIC: Hero와 경쟁하면 실패. 모든 방: canonical lock 금지. |

### 6.2 기록에 판정이 없는 리스크 (기록·이미지를 대조해 확인한 사실, 디렉터 판정 아님)
- **R1 조조의 얼굴 기준 오류**: 첨부된 "승인 조조 초상"은 MASTER 009(사마의)이고, 이벤트 레퍼런스는 MASTER 019(사마의 샘플)이다. 초상(긴 턱수염·보라흑의·흑관)과 프롬프트의 lock(턱수염 없음·진홍·면류관)이 서로 모순된다. HERO 검수는 이 문제를 모른 채 PASS WITH NOTES를 줬다. → 진짜 조조 초상을 확정한 뒤 다시 만들어야 한다.
- **R2 POSE의 레퍼런스 오류**: 6종 모두 이벤트 샘플을 첨부했다. 그래서 COMMAND와 READ_REPORT(조조 지정)가 제갈량으로 나왔고, PRESENT_DOCUMENT(전령 지정)는 회색 포 문관으로, LISTEN(G-OFF 지정)은 다른 문관이 문서를 든 모습으로 나왔다. 이 6장은 "포즈 문법 참고용"이지 HERO·GEN 후보의 variation이 아니다.
- **R3 제갈량 디자인 2갈래**: HERO 후보(H-ZGL1/003)는 무늬가 적은 ivory 도포다. POSE 결과(EXPLAIN·COMMAND·READ·THINKING)는 문양과 blue-gray 단이 들어간 도포라서 identity drift의 소지가 있다.
- **R4 Strategy Room이 샘플과 거의 같은 구도**: 재사용 무대로서 "다른 게임 장면처럼 보이지 않는다"는 장점이 있지만, 모든 전략실 이벤트가 샘플과 똑같아 보일 위험이 있다.
- **R5 여백과 스케일**: 캐릭터 PNG는 인물이 캔버스 높이의 93~98%를 차지하고, HERO와 일부 POSE는 상하 여백이 9~15px이다. 합성 스케일은 인물 바운딩박스 기준으로 정규화해야 한다.
- **R6 미완 작업**: 촛대 A2 재검수, 불꽃·glow·두루마리 A2, 지도·붓통 A2, Official·Soldier REVISE가 모두 미실행 또는 미기록이다.
- **R7 이름 체계 혼재**: 포즈 이름(4.1)과 PROP·FX ID(5.2)가 설계 단계와 생산 단계, 방마다 다르다. 통일이 필요하다.

---

## 부록 — 폴더별 이미지 한눈에 보기
- 모든 폴더의 `images/001.png`(일부는 002·003도)는 `TK_MASTER_EVENT_SAMPLE_001`이다. 예외: H-CC1·H-CC2 `001`은 사마의 초상(MASTER 009), H-CC1 `002`는 MASTER 019, H-ZGL1·H-ZGL2 `001`은 제갈량 초상(MASTER 014).
- 폴더 안의 "비교" 섹션 이미지는 앞에 나온 이미지의 사본이다: S-ROOM 003·004, X-TBL 003·004, X-CDL 003·004, P-THK 003·004, H-ZGL2 003·004, H-CC2 004·005.
- `X-LIB/images.json`의 `after` 캡션은 한 칸씩 밀려 있다(다음 자산 이름이 붙음). `alt` 값이 맞다.
- S-ROOM 폴더명에 "review"가 있지만 검수 내용은 없다. Stage 검수 기록은 S-LIB에만 있다.
