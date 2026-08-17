# 인물 삽화 파이프라인

AI 로 원화 초상을 만들어 95×110 도트 초상으로 바꿔 게임에 넣는 흐름 전체.
181명까지 같은 방식으로 넓어진다.

---

## 왜 이렇게 만들었나

게임은 초상을 두 갈래로 그린다 (`js/portrait.js`).

```
js/art.js 에 이름이 있으면  →  95×110 도트 그림을 그대로 뿌린다
없으면                      →  js/faces.js 특징표로 그 자리에서 얼굴을 그린다
```

**두 갈래는 서로를 지우지 않는다.** 한 명을 넣으면 그 사람만 바뀌고 나머지는 그대로다.
그래서 한 명씩 늘려 가도 게임이 깨지지 않는다. 이 파이프라인 전체가 이 성질 위에 서 있다.

그리고 인물 묘사를 지어내지 않는다. `js/faces.js` 특징표와 `docs/faces-notes.md` 의 근거를
영어 묘사로 옮길 뿐이다. **도트 얼굴과 AI 원화가 같은 뿌리에서 나오므로 두 초상이 같은 인물로 보인다.**

---

## 흐름

```
js/faces.js  +  docs/faces-notes.md         ← 이미 있던 자료 (181명 전원)
        │
        │  build_roster.js
        ▼
data/portrait-roster.json                   누구를 먼저 그릴지
        │
        │  build_prompts.js
        ▼
prompts/final/{이름}.txt                    생성기에 넣을 말
        │
        │  generate_batch.js                ← 바깥 생성기 (FLUX 등)
        ▼
candidates/{이름}/{이름}-01..04.png         후보 4장
        │
        │  make_review_sheet.js
        ▼
reports/review-batch-01.html                ★ 사람이 고른다
        │
        │  select.js
        ▼
source/{이름}.png                           선택본
        │
        │  make_pixelize_queue.js
        ▼
reports/pixelize-queue-batch-01.md          ★ 사람이 도트화한다 (tools/pixelize.html)
        │
        ▼
js/art.js                                   게임에 반영
```

**★ 두 곳만 사람이 한다.** 나머지는 명령 한 줄이다.

---

## 빨리 시작하기

```bash
# 1. 명단과 프롬프트 (열쇠 없이 지금 된다 —  이미 만들어져 있다)
node scripts/portraits/build_roster.js
node scripts/portraits/build_prompts.js --all     # 181명 전원. --only S 면 20명만

# 2. 연습 —  무엇을 보낼 셈인지만 적어 둔다
node scripts/portraits/generate_batch.js --batch 01 --only S --dry-run

# 3. 생성기 붙이기  ← 사람이 해야 한다
cp .env.example .env          # 열쇠를 채운다 (docs/flux-mcp-setup.md)
bash scripts/portraits/check-image-provider.sh

# 4. 진짜로 그리기 —  먼저 4명만
node scripts/portraits/generate_batch.js --batch 00 --names 조조,관우,제갈량,장비 --count 2
#    화풍이 맞으면 20명 전체
node scripts/portraits/generate_batch.js --batch 01 --only S --count 4

# 5. 고르기
node scripts/portraits/make_review_sheet.js --batch 01
#    assets/portraits/reports/review-batch-01.html 을 브라우저로 열어 고른다
#    고른 결과를 picks-batch-01.txt 에 적는다
node scripts/portraits/select.js --from assets/portraits/reports/picks-batch-01.txt

# 6. 도트화
node scripts/portraits/make_pixelize_queue.js --batch 01
#    tools/pixelize.html 에 source/ 를 끌어다 놓는다  (docs/pixelize-workflow.md)

# 7. 확인
node scripts/portraits/check_art_coverage.js
```

의존성은 없다. Node 18 이상이면 그대로 돈다 (`fetch` 를 쓴다).

---

## 폴더

```
assets/portraits/
  prompts/
    style_base.txt        1층 공통 스타일 —  여기를 고치면 181명이 따라온다
    negative.txt          네거티브를 받는 생성기용
    characters/{이름}.txt 2층 인물 속성 —  사람이 고쳐도 되는 곳
    final/{이름}.txt      1+2+3층 합본 —  생성기에 넣는 것 (자동 생성)
  candidates/{이름}/      후보 그림
  source/{이름}.png       고른 원화 —  이것만 도트로 간다
  manifests/{이름}.json   인물별 기록 (프롬프트·모델·씨앗·상태)
  references/             화풍 기준 샘플 (사람이 넣는다)
  reports/                묶음 리포트 · 검수 시트 · 도트화 작업표

scripts/portraits/
  lib/gamedata.js         js/*.js 읽기
  lib/vocab.js            특징표 낱말 → 영어 묘사
  lib/roster.js           세력·비중·나이대 계산
  lib/overrides.js        서양 표기 이름 + 핵심 인물 손질
  lib/prompt.js           3층 조립
  lib/providers.js        생성기 붙이기 (bfl · replicate · openai · dryrun)
  build_roster.js         명단
  build_prompts.js        프롬프트
  generate_batch.js       생성
  build_manifest.js       기록
  make_review_sheet.js    검수 시트
  select.js               고른 것 확정
  make_pixelize_queue.js  도트화 작업표
  check_art_coverage.js   진행 현황
  refine_prompt.js        검수 반영
  check-image-provider.sh 생성기 연결 확인

data/
  portrait-roster.json           181명 전원 + 상태
  portrait-priority-top40.json   주요 40명 + 선정 이유
```

---

## 문서

| 문서 | 무엇 |
|---|---|
| `docs/portrait-pipeline-audit.md` | 지금 구조 조사 · 위험한 대목 · 세운 가정 |
| `docs/portrait-priority.md` | 누구를 먼저 그리는가와 그 까닭 |
| `docs/portrait-style-guide.md` | 화풍 규약 —  **화풍이 어긋나면 여기부터** |
| `docs/flux-mcp-setup.md` | 생성기 붙이기 (MCP · API) |
| `docs/pixelize-workflow.md` | 도트화 순서 |
| `docs/prompt-refinement-guide.md` | 검수 한마디를 프롬프트로 옮기기 |
| `docs/portrait-roadmap.md` | 20 → 40 → 100 → 181 |
| `docs/faces-notes.md` | **이미 있던 자료.** 181명 외형 결정 근거 |

---

## 몇 가지 성질

**다시 돌려도 안전하다.** 모든 스크립트는 사람이 해 둔 작업을 지우지 않는다.
`build_roster.js` 는 진행 상태를 이어받고, `build_prompts.js` 는 사람이 고친 프롬프트를 살리며,
`build_manifest.js` 는 선택 결과와 메모를 남긴다.

**같은 명령은 같은 그림을 낸다.** 씨앗을 이름으로 정하기 때문이다.
프롬프트 한 줄만 바꾸고 다시 돌리면 그 한 줄이 무엇을 바꿨는지 정확히 보인다.

**게임 코드를 고치지 않는다.** `js/faces.js`·`js/portrait.js`·`js/data.js` 는 읽기만 한다.
`js/art.js` 는 `tools/pixelize.html` 이 덮어쓰는 파일이라 스크립트가 직접 쓰지 않는다.

**열쇠는 코드에 없다.** `.env` 에서만 읽고, `.env` 는 `.gitignore` 에 있다.

---

## 손댄 기존 파일

`tools/pixelize.html` 한 곳뿐이다.

`js/art.js 내려받기` 단추에 `onclick` 이 붙어 있지 않았고, 파일을 만드는 함수에도
`return` 뒤에 죽은 코드가 있었다 (없는 변수 `body` 참조). **변환한 그림을 밖으로 꺼낼 길이 없었다.**
파이프라인의 마지막 칸이라 고쳤다 (`tools/pixelize.html:306-330`). 변환 알고리즘은 손대지 않았다.
