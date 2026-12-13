#!/bin/zsh
# 팩토리 대기열 — GPU 하나를 한 작업만 쓴다. mkdir 잠금(원자적)으로 차례를 지킨다.
# usage: art/factory/queue.sh jobs/a.json [jobs/b.json ...]
cd "$(dirname $0)/../.."
LOCK=/private/tmp/claude-501/tk-factory.lock
until mkdir $LOCK 2>/dev/null; do sleep 3; done
trap 'rmdir $LOCK 2>/dev/null' EXIT INT TERM
# 잠금 이전에 띄운 작업이 남아 있으면 기다린다 — 실제 파이썬 실행만 본다(그 문자열을 담은 감시 스크립트에 걸려 멈춘 적이 있다)
while pgrep -f "[Pp]ython[^ ]* art/factory/run[.]py" >/dev/null; do sleep 3; done
~/.local/share/uv/tools/mflux/bin/python art/factory/run.py "$@"
