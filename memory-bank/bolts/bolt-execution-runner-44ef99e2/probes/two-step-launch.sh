#!/usr/bin/env bash
# EN: Probe of the Orca worker launch forms for bolt-execution-runner-44ef99e2 (decision-table gap G1).
# EN: Run it from the coordinator terminal (depth 0, bound to its Run). It creates two scratch worktrees, starts two
# EN: probe workers on model haiku and writes every receipt to the log next to this script.
# EN:   A: terminal create --command "env AIDLC_ROLE=worker claude ... --permission-mode dontAsk --settings <profile>",
# EN:      then worker-start --terminal <handle> (two-step launch).
# EN:   B: worker-start --agent claude on a worktree whose .claude/settings.local.json sets dontAsk, the allow list and
# EN:      env AIDLC_ROLE=worker (fallback launch).
# EN: Each worker runs printenv AIDLC_ROLE, writes probe-result.txt and sends worker_done; a PreToolUse hook of the
# EN: profile appends the AIDLC_ROLE value it sees to hook-env.txt.
# RU: Проба форм запуска рабочего Orca для bolt-execution-runner-44ef99e2 (пробел G1 таблицы решений).
# RU: Запускать из терминала координатора (глубина 0, привязан к своему Run). Создает два временных рабочих дерева,
# RU: запускает два пробных рабочих на модели haiku и пишет все ответы в журнал рядом со скриптом.
# RU:   A: terminal create --command "env AIDLC_ROLE=worker claude ... --permission-mode dontAsk --settings <профиль>",
# RU:      затем worker-start --terminal <handle> (двухшаговый запуск).
# RU:   B: worker-start --agent claude на рабочем дереве, где .claude/settings.local.json задает dontAsk, список
# RU:      разрешений и env AIDLC_ROLE=worker (резервный запуск).
# RU: Каждый рабочий выполняет printenv AIDLC_ROLE, пишет probe-result.txt и отправляет worker_done; хук PreToolUse
# RU: профиля дописывает видимое ему значение AIDLC_ROLE в hook-env.txt.
set -u

HERE=$(cd "$(dirname "$0")" && pwd)
LOG="$HERE/two-step-launch.log"
ORCA="${ORCA_CLI_COMMAND:-orca}"
TOPIC=/home/morozfir/orca/workspaces/Clodus/feature-parallelisation
BASE=/home/morozfir/orca/workspaces/Clodus
A="$BASE/runner-probe-a-44ef99e2"
B="$BASE/runner-probe-b-44ef99e2"
WAIT_S=240

log() { printf '%s %s\n' "$(date -u +%H:%M:%SZ)" "$*" | tee -a "$LOG"; }
run() { log "\$ $*"; "$@" 2>&1 | tee -a "$LOG"; }

: > "$LOG"
log "orca binary: $ORCA ($(command -v "$ORCA")), version $("$ORCA" --version 2>&1)"
log "ORCA_TERMINAL_HANDLE=${ORCA_TERMINAL_HANDLE:-unset} AIDLC_ROLE=${AIDLC_ROLE:-unset}"

for dir in "$A" "$B"; do
  if [ -e "$dir" ]; then
    log "refusing: $dir exists (remove it first)"
    exit 3
  fi
  run git -C "$TOPIC" worktree add --detach "$dir" HEAD
done

# EN: Settings shared by both variants: allow list, dontAsk and a hook that records the hook environment.
# RU: Настройки обоих вариантов: список разрешений, dontAsk и хук, записывающий окружение хука.
settings() {
  cat <<JSON
{
  "permissions": {
    "defaultMode": "dontAsk",
    "allow": ["Bash(printenv:*)", "Bash(orca:*)", "Bash(pwd)", "Read", "Write", "ToolSearch"],
    "deny": ["Bash(rm:*)", "Bash(git push:*)"]
  },
  $2
  "hooks": {
    "PreToolUse": [
      { "matcher": "Bash", "hooks": [ { "type": "command",
        "command": "printf '%s\\\\n' \"\${AIDLC_ROLE:-unset}\" >> $1/hook-env.txt" } ] }
    ]
  }
}
JSON
}

PROFILE_A="$A/.probe-profile.json"
settings "$A" "" > "$PROFILE_A"
mkdir -p "$B/.claude"
settings "$B" '"env": { "AIDLC_ROLE": "worker" },' > "$B/.claude/settings.local.json"
run cat "$PROFILE_A" "$B/.claude/settings.local.json"

SPEC='TRIVIAL LAUNCH PROBE of bolt-execution-runner-44ef99e2. Do exactly this and nothing else: 1) run the Bash command: printenv AIDLC_ROLE  2) use the Write tool to write the output of step 1 (or the word unset if it printed nothing or was denied) to the file probe-result.txt in the current directory  3) send worker_done with outcome succeeded and the body "AIDLC_ROLE=<value>; denied=<names of denied tool calls or none>". Never ask a question.'

sleep 5
run "$ORCA" worktree list --json

# EN: Variant A: two-step launch.
# RU: Вариант A: двухшаговый запуск.
CMD_A="env AIDLC_ROLE=worker claude --model haiku --permission-mode dontAsk --settings $PROFILE_A"
log "variant A: terminal create"
OUT_A=$("$ORCA" terminal create --worktree "path:$A" --title runner-probe-a --command "$CMD_A" --json 2>&1)
printf '%s\n' "$OUT_A" | tee -a "$LOG"
HANDLE_A=$(printf '%s' "$OUT_A" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{console.log(JSON.parse(s).result.terminal.handle)}catch{console.log("")}})')
log "variant A handle: ${HANDLE_A:-none}"
if [ -n "$HANDLE_A" ]; then
  run "$ORCA" terminal wait --terminal "$HANDLE_A" --for tui-idle --timeout-ms 60000 --json
  log "variant A: worker-start --terminal"
  run "$ORCA" orchestration worker-start --terminal "$HANDLE_A" --worktree "path:$A" --spec "$SPEC" --json
fi

# EN: Variant B: fallback launch with worktree-local settings.
# RU: Вариант B: резервный запуск с локальными настройками рабочего дерева.
log "variant B: worker-start --agent claude"
run "$ORCA" orchestration worker-start --agent claude --model haiku --worktree "path:$B" --spec "$SPEC" --json

for i in $(seq 1 $((WAIT_S / 10))); do
  if [ -f "$A/probe-result.txt" ] && [ -f "$B/probe-result.txt" ]; then
    break
  fi
  sleep 10
done

for dir in "$A" "$B"; do
  log "== results in $dir"
  run cat "$dir/probe-result.txt"
  run cat "$dir/hook-env.txt"
done
if [ -n "$HANDLE_A" ]; then
  log "== terminal A tail"
  "$ORCA" terminal read --terminal "$HANDLE_A" --json 2>&1 | tail -c 4000 | tee -a "$LOG"
fi
run "$ORCA" orchestration worker-list --json

log "done. Cleanup by the coordinator after reading the log: settle/release the two probe Dispatches"
log "(worker-show / worker-release), close terminal ${HANDLE_A:-none}, then:"
log "  git -C $TOPIC worktree remove --force $A; git -C $TOPIC worktree remove --force $B"
