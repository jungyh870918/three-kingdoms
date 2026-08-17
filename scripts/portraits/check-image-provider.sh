#!/usr/bin/env bash
# =========================================================================
#  bash scripts/portraits/check-image-provider.sh
#
#  그림을 그려 줄 데가 붙어 있는지 확인한다. 열쇠를 화면에 찍지 않는다.
#  돈이 나가지 않게, 실제 생성은 하지 않고 인증만 확인한다.
# =========================================================================
set -uo pipefail
cd "$(dirname "$0")/../.."

ok=0

say()  { printf '%s\n' "$*"; }
head2() { printf '\n\033[1m%s\033[0m\n' "$*"; }

# .env 읽기 (있으면)
if [ -f .env ]; then
  set -a; . ./.env; set +a
  say ".env 를 읽었습니다."
else
  say ".env 가 없습니다.  cp .env.example .env  로 만들고 열쇠를 채워 주세요."
fi

mask() { local v="$1"; [ -z "$v" ] && return; printf '%s…%s' "${v:0:4}" "${v: -2}"; }

head2 "1. 환경변수"
for k in BFL_API_KEY REPLICATE_API_TOKEN OPENAI_API_KEY; do
  v="${!k:-}"
  if [ -n "$v" ]; then say "  $k = $(mask "$v")  (있음)"; else say "  $k = (없음)"; fi
done

head2 "2. 인터넷"
if curl -s -m 8 -o /dev/null -w '%{http_code}' https://api.bfl.ai >/dev/null 2>&1; then
  say "  나갈 수 있습니다."
else
  say "  바깥으로 나가지 못합니다. 방화벽이나 프록시를 확인해 주세요."
fi

head2 "3. BFL (FLUX) 인증"
if [ -n "${BFL_API_KEY:-}" ]; then
  # 일부러 잘못된 id 를 물어본다 —  그림을 만들지 않고 열쇠만 확인하는 방법
  code=$(curl -s -m 15 -o /tmp/bfl.out -w '%{http_code}' \
        -H "x-key: ${BFL_API_KEY}" "https://api.bfl.ai/v1/get_result?id=00000000-0000-0000-0000-000000000000")
  case "$code" in
    401|403) say "  ✗ 열쇠가 거절당했습니다 (HTTP $code). 열쇠를 다시 확인해 주세요." ;;
    2*|4*)   say "  ✓ 열쇠가 통했습니다 (HTTP $code —  없는 작업번호라 4xx 가 정상입니다)."; ok=1 ;;
    *)       say "  ? 알 수 없는 응답 (HTTP $code). /tmp/bfl.out 을 보세요." ;;
  esac
else
  say "  건너뜀 (BFL_API_KEY 없음)"
fi

head2 "4. Replicate 인증"
if [ -n "${REPLICATE_API_TOKEN:-}" ]; then
  code=$(curl -s -m 15 -o /dev/null -w '%{http_code}' \
        -H "Authorization: Bearer ${REPLICATE_API_TOKEN}" https://api.replicate.com/v1/account)
  if [ "$code" = "200" ]; then say "  ✓ 열쇠가 통했습니다."; ok=1
  else say "  ✗ 거절당했습니다 (HTTP $code)."; fi
else
  say "  건너뜀 (REPLICATE_API_TOKEN 없음)"
fi

head2 "5. OpenAI 인증"
if [ -n "${OPENAI_API_KEY:-}" ]; then
  code=$(curl -s -m 15 -o /dev/null -w '%{http_code}' \
        -H "Authorization: Bearer ${OPENAI_API_KEY}" https://api.openai.com/v1/models)
  if [ "$code" = "200" ]; then say "  ✓ 열쇠가 통했습니다."; ok=1
  else say "  ✗ 거절당했습니다 (HTTP $code)."; fi
else
  say "  건너뜀 (OPENAI_API_KEY 없음)"
fi

head2 "6. 준비물"
command -v node >/dev/null && say "  node $(node -v)" || say "  ✗ node 가 없습니다."

head2 "결론"
if [ "$ok" = "1" ]; then
  say "  그림을 그릴 수 있습니다."
  say "  node scripts/portraits/generate_batch.js --batch 01 --only S --count 4"
else
  say "  아직 붙은 생성기가 없습니다. 연습 모드로는 지금도 돌릴 수 있습니다:"
  say "  node scripts/portraits/generate_batch.js --batch 01 --only S --dry-run"
  say ""
  say "  열쇠를 받는 곳은 docs/flux-mcp-setup.md 에 적어 두었습니다."
fi
printf '\n'
