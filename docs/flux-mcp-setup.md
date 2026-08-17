# 그림 생성기 붙이기  —  FLUX MCP 와 그 대안

Claude Code 가 지휘하고 실제 그림은 바깥 생성기가 그린다. 붙이는 길은 두 갈래다.

| | 길 A —  MCP | 길 B —  API 직접 |
|---|---|---|
| 부르는 쪽 | Claude Code 가 도구로 부른다 | `scripts/portraits/generate_batch.js` 가 부른다 |
| 인증 | 브라우저 OAuth 또는 열쇠 | `.env` 의 열쇠 |
| 여러 장 한꺼번에 | 대화 한 번에 몇 장씩 | **181명까지 그대로 확장** |
| 쓸 곳 | 한두 장 시험, 프롬프트 다듬기 | 실제 대량 생산 |

**두 길은 배타적이지 않다.** 프롬프트·저장 위치·manifest 규칙은 같으므로, MCP 로 몇 장 뽑아 화풍을 잡고 배치는 B 로 돌리는 것이 가장 낫다.

---

## 지금 상태

이 기계에는 **아직 아무 생성기도 붙어 있지 않다.**

- `claude` CLI 가 `PATH` 에 없다 (이 세션은 VSCode 확장 안에서 돌고 있다).
- 프로젝트에 `.mcp.json` 이 없다.
- `BFL_API_KEY`·`REPLICATE_API_TOKEN`·`OPENAI_API_KEY` 모두 비어 있다.

그래서 **인증이 필요한 대목은 사람이 해야 한다.** 아래 ①②만 해 주면 나머지는 다 준비되어 있다.

---

## 길 A —  FLUX MCP

Black Forest Labs 가 `https://mcp.bfl.ai` 로 MCP 서버를 연다.

### ① 붙이기  ← **사람이 해야 하는 일**

터미널(VSCode 확장 안이 아니라 보통 터미널)에서:

```bash
claude mcp add --transport http FLUX https://mcp.bfl.ai
```

`claude` 명령이 없다면 Claude Code CLI 를 먼저 깔아야 한다. 또는 대화 중에 `/mcp` 를 쳐서 붙는 화면을 열 수도 있다.

### ② 승인  ← **사람이 해야 하는 일**

붙이고 나서 `/mcp` 를 치면 인증 화면이 뜬다. 브라우저가 열리고 BFL 계정으로 승인하면 된다.

> 이 세션은 대화형이 아니라서 **내가 OAuth 를 대신 밟아 줄 수 없다.** 인증 코드나 토큰을 나에게 붙여 넣지 마세요 —  그럴 필요도 없고, 안전하지도 않습니다.

### ③ 확인

```
/mcp
```
FLUX 가 `connected` 로 보이면 된다. 그러면 나에게 이렇게 시키면 된다.

> `assets/portraits/prompts/final/조조.txt` 를 읽어서 FLUX 로 4장 그리고
> `assets/portraits/candidates/조조/조조-01.png` 부터 저장해 줘.

저장이 끝나면:
```bash
node scripts/portraits/build_manifest.js --names 조조
```

---

## 길 B —  API 직접  (대량 생산용, 권장)

### ① 열쇠 받기  ← **사람이 해야 하는 일**

셋 중 **하나만** 있으면 된다.

| 생성기 | 받는 곳 | 환경변수 |
|---|---|---|
| **BFL (FLUX)** —  권장 | <https://api.bfl.ai> → 로그인 → API Keys | `BFL_API_KEY` |
| Replicate | <https://replicate.com/account/api-tokens> | `REPLICATE_API_TOKEN` |
| OpenAI | <https://platform.openai.com/api-keys> | `OPENAI_API_KEY` |

BFL 을 권하는 까닭 : FLUX 를 만든 곳이라 모델이 가장 먼저 올라오고, 폭 높이를 32의 배수로 자유롭게 줄 수 있다. 우리는 864×1024 를 쓴다 —  95×110 액자 안쪽 83×98 의 비율(0.847)에 가장 가까운 값이다.

### ② 넣기

```bash
cp .env.example .env
# .env 를 열어 열쇠 한 줄을 채운다
```

`.env` 는 `.gitignore` 에 넣어 두었다. 커밋되지 않는다.

### ③ 확인

```bash
bash scripts/portraits/check-image-provider.sh
```

열쇠를 화면에 찍지 않고, 그림도 만들지 않고(돈이 나가지 않게) 인증만 확인한다.

### ④ 돌리기

```bash
# 연습 —  열쇠 없이도 지금 된다. 무엇을 보낼 셈인지만 적어 둔다
node scripts/portraits/generate_batch.js --batch 01 --only S --dry-run

# 진짜 —  1차 20명 × 4장
node scripts/portraits/generate_batch.js --batch 01 --only S --count 4
```

---

## 돈이 얼마나 드는가

정확한 값은 각 생성기의 가격표를 봐야 하지만, 규모를 가늠하려면:

| 범위 | 장수 | 비고 |
|---|---|---|
| 1차 20명 × 4장 | 80장 | 화풍을 잡는 단계. 다시 그리는 몫을 더해 넉넉히 120장쯤 |
| 주요 40명 × 4장 | 160장 | |
| 181명 전원 × 4장 | 724장 | 재생성까지 넣으면 900장쯤 |

**먼저 3~4명만 뽑아 화풍을 확인하고 나머지를 돌리는 것을 권한다.** 프롬프트가 어긋나 있으면 80장을 버리게 된다.

```bash
node scripts/portraits/generate_batch.js --batch 00 --names 조조,관우,제갈량,장비 --count 2
```

조조(문관 관모)·관우(홍안 장수염)·제갈량(백우선 유건)·장비(넓은 얼굴 범수염) 넷이면 화풍의 폭을 거의 다 시험한다.

---

## 막히면

| 증상 | 까닭과 손 볼 곳 |
|---|---|
| `BFL_API_KEY 가 없습니다` | `.env` 가 없거나 비었다. `cp .env.example .env` |
| HTTP 401·403 | 열쇠가 틀렸거나 만료됐다 |
| HTTP 402 | 잔액이 없다 |
| `content_moderated` | 프롬프트가 걸렸다. 대개 `dark`·`glare` 같은 낱말 조합 탓이라 해당 인물 프롬프트를 살짝 고치면 된다 |
| `3분 안에 끝내지 못했습니다` | 생성기가 밀렸다. `--names` 로 몇 명씩 나눠 돌린다 |
| 응답 모양이 예상과 다르다 | API 가 바뀐 것이다. `scripts/portraits/lib/providers.js` 가 원문을 그대로 보여 주니 그걸 보고 고치면 된다 |

`providers.js` 는 응답이 예상과 어긋나면 **원문을 400자까지 그대로 찍는다.** API 명세가 바뀌었을 때 무엇이 달라졌는지 바로 보라고 그렇게 두었다.
