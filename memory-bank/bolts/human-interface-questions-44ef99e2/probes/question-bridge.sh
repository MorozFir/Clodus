#!/usr/bin/env bash
# EN: Probe of the Orca question path for human-interface-questions-44ef99e2 (decision-table gaps G2 idle wake,
# EN: G3 check --wait return and replay, G4 coordinator handle). Run it from the coordinator terminal (depth 0, bound to
# EN: its Run) AFTER acknowledging the pending inbox batch. It never acknowledges a delivery: the batch that holds the
# EN: probe question stays pending for the coordinator, which processes and acknowledges it afterwards as usual.
# EN: It starts one probe worker on model haiku in a scratch worktree; every receipt goes to the log next to it.
# EN:   Q1 idle wake: the worker asks with a 20 s timeout and ends its turn; the script replies after the timeout,
# EN:      waits 60 s for a reaction, then sends the answer with terminal send and records the receipt.
# EN:   Q2 blocking ask: the worker asks with a 300 s timeout; the script reads the idle signal while the worker
# EN:      blocks, replies, and measures reply -> ask return.
# EN:   Q3 escalation: the worker sends one escalation; the script records the message row.
# EN:   Handle: run-show of the bound Run against ORCA_TERMINAL_HANDLE (read-only, no run-use).
# RU: Проба пути вопросов Orca для human-interface-questions-44ef99e2 (пробелы таблицы решений G2 пробуждение
# RU: простаивающего рабочего, G3 возврат и повтор check --wait, G4 дескриптор координатора). Запускать из терминала
# RU: координатора (глубина 0, привязан к своему Run) ПОСЛЕ подтверждения ожидающей пачки входящих. Скрипт никогда не
# RU: подтверждает доставку: пачка с пробным вопросом остается координатору, который обрабатывает и подтверждает ее как
# RU: обычно. Скрипт запускает одного пробного рабочего на модели haiku во временном рабочем дереве; все ответы пишутся в
# RU: журнал рядом со скриптом.
# RU:   Q1 пробуждение: рабочий спрашивает с тайм-аутом 20 с и завершает ход; скрипт отвечает после тайм-аута, ждет 60 с
# RU:      реакции, затем отправляет ответ через terminal send и записывает квитанцию.
# RU:   Q2 блокирующий ask: рабочий спрашивает с тайм-аутом 300 с; скрипт читает признак простоя, пока рабочий
# RU:      заблокирован, отвечает и измеряет время ответ -> возврат ask.
# RU:   Q3 эскалация: рабочий отправляет одну эскалацию; скрипт записывает строку сообщения.
# RU:   Дескриптор: run-show привязанного Run против ORCA_TERMINAL_HANDLE (только чтение, без run-use).
set -u

HERE=$(cd "$(dirname "$0")" && pwd)
LOG="$HERE/question-bridge.log"
ORCA="${ORCA_CLI_COMMAND:-orca}"
TOPIC=/home/morozfir/orca/workspaces/Clodus/feature-parallelisation
WT=/home/morozfir/orca/workspaces/Clodus/questions-probe-44ef99e2

log() { printf '%s %s\n' "$(date -u +%H:%M:%S.%3NZ)" "$*" | tee -a "$LOG"; }
run() { log "\$ $*"; "$@" 2>&1 | tee -a "$LOG"; }
# EN: First string value anywhere in a JSON document on stdin that matches the regular expression $1.
# RU: Первое строковое значение в JSON-документе со stdin, совпадающее с регулярным выражением $1.
pick() {
  node -e '
    const re = new RegExp(process.argv[1]); let s = "";
    process.stdin.on("data", (d) => (s += d)).on("end", () => {
      const walk = (v) => {
        if (typeof v === "string") return re.test(v) ? v : null;
        if (v && typeof v === "object") for (const x of Object.values(v)) { const r = walk(x); if (r) return r; }
        return null;
      };
      try { console.log(walk(JSON.parse(s)) ?? ""); } catch { console.log(""); }
    });' "$1"
}
# EN: Rows of `orchestration inbox` whose body or subject contains $1 (read-only), printed as JSON lines.
# RU: Строки `orchestration inbox`, у которых тело или тема содержит $1 (только чтение), в виде строк JSON.
rows() {
  { "$ORCA" orchestration inbox --limit 300 --json 2>/dev/null; echo; "$ORCA" orchestration check --all --json 2>/dev/null; } | node -e '
    const needle = process.argv[1]; let s = "";
    process.stdin.on("data", (d) => (s += d)).on("end", () => {
      const docs = []; for (const part of s.split(/\n(?=\{)/)) { try { docs.push(JSON.parse(part)); } catch {} }
      const found = []; const seen = new Set();
      const walk = (v) => {
        if (Array.isArray(v)) return v.forEach(walk);
        if (v && typeof v === "object") {
          if (typeof v.id === "string" && v.id.startsWith("msg_") &&
              (String(v.body ?? "").includes(needle) || String(v.subject ?? "").includes(needle))) {
            if (!seen.has(v.id)) { seen.add(v.id); found.push(v); }
          }
          else Object.values(v).forEach(walk);
        }
      };
      docs.forEach(walk);
      for (const r of found) console.log(JSON.stringify(r));
    });' "$1"
}
# EN: Waits up to $2 seconds for a message whose body or subject contains $1; prints its id.
# RU: Ждет до $2 секунд сообщение, у которого тело или тема содержит $1; печатает его id.
wait_message() {
  local i
  for i in $(seq 1 "$2"); do
    local id
    id=$(rows "$1" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const l=s.trim().split("\n").filter(Boolean);for(const x of l){const r=JSON.parse(x);if(r.type==="question"||r.type==="escalation"){console.log(r.id);return}}console.log("")})')
    if [ -n "$id" ]; then printf '%s' "$id"; return 0; fi
    sleep 1
  done
  return 1
}
wait_file() {
  local i
  for i in $(seq 1 "$2"); do
    if [ -f "$1" ] && grep -q '^exit=' "$1"; then return 0; fi
    sleep 1
  done
  return 1
}

: > "$LOG"
log "orca binary: $ORCA ($(command -v "$ORCA")), version $("$ORCA" --version 2>&1)"
log "ORCA_TERMINAL_HANDLE=${ORCA_TERMINAL_HANDLE:-unset} AIDLC_ROLE=${AIDLC_ROLE:-unset}"
if [ -e "$WT" ]; then
  log "refusing: $WT exists (remove it first)"
  exit 3
fi
run git -C "$TOPIC" worktree add --detach "$WT" HEAD

SPEC='QUESTION PATH PROBE of human-interface-questions-44ef99e2. Do exactly these steps in order and nothing else. Use only the Bash tool, run every command from the current directory, and replace <ASK> by the ask command of your preamble without its --question/--options/--timeout-ms arguments (keep --from).
STEP 1: run: <ASK> --question "probe-q1 idle wake: answer a or b" --options "a,b" --timeout-ms 20000 --json > probe-ask1.out 2>&1; echo exit=$? >> probe-ask1.out
Then END YOUR TURN at once: reply with the single word waiting and make no further tool call until new input arrives.
STEP 2 (only after new input arrives in your terminal): write the exact text of that input with: printf "%s\n" "<the text>" > probe-wake.txt ; then read the message id (msg_...) from probe-ask1.out and run: <ASK> --resume <that id> --timeout-ms 15000 --json > probe-resume1.out 2>&1; echo exit=$? >> probe-resume1.out
STEP 3: run: <ASK> --question "probe-q2 blocking: answer a or b" --options "a,b" --timeout-ms 300000 --json > probe-ask2.out 2>&1; echo exit=$? >> probe-ask2.out
STEP 4: send one escalation with the escalation command of your preamble, subject "probe-esc" and body "probe-esc: probe escalation, no action needed".
STEP 5: send worker_done with outcome succeeded and body "probe done; files probe-ask1.out probe-resume1.out probe-ask2.out probe-wake.txt". Never ask anything else and never open a local prompt.'

log "worker-start (haiku) in $WT"
START=$("$ORCA" orchestration worker-start --agent claude --model haiku --worktree "path:$WT" --spec "$SPEC" --json 2>&1)
printf '%s\n' "$START" | tee -a "$LOG"
W=$(printf '%s' "$START" | pick '^term_[0-9a-f-]+$')
D=$(printf '%s' "$START" | pick '^ctx_[0-9a-f]+$')
log "probe worker terminal: ${W:-unknown} dispatch: ${D:-unknown}"

# EN: G3: blocking wait filtered on question; the returned batch is logged as counts only (it holds other workers' mail).
# RU: G3: блокирующее ожидание с фильтром question; возвращенная пачка записывается только счетчиками (в ней почта других рабочих).
log "G3: check --wait --types question (no ack)"
T0=$(date +%s.%N)
CW=$("$ORCA" orchestration check --wait --types question --timeout-ms 180000 --json 2>/dev/null)
T1=$(date +%s.%N)
printf '%s' "$CW" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{const r=JSON.parse(s).result;const m=r.messages??[];const c={};for(const x of m)c[x.type]=(c[x.type]??0)+1;console.log(JSON.stringify({runId:r.runId,deliveryId:r.deliveryId,count:r.count,timedOut:r.timedOut,replayed:r.replayed,types:c,probe:m.filter(x=>String(x.body??"").includes("probe-")).map(x=>({id:x.id,type:x.type,from_handle:x.from_handle,to_handle:x.to_handle,subject:x.subject,body:x.body,payload:x.payload,created_at:x.created_at}))}))}catch(e){console.log("unparsable: "+s.slice(0,300))}})' | tee -a "$LOG"
log "G3: wait returned after $(awk "BEGIN{print $T1 - $T0}") s"
RUN=$(printf '%s' "$CW" | pick '^run_[0-9a-f]+$')
log "G3: second consuming check without ack (replay?)"
"$ORCA" orchestration check --json 2>/dev/null | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{const r=JSON.parse(s).result;console.log(JSON.stringify({deliveryId:r.deliveryId,count:r.count,replayed:r.replayed}))}catch{console.log("unparsable")}})' | tee -a "$LOG"

M1=$(wait_message "probe-q1" 120) || log "Q1: question message not found"
log "Q1 message: ${M1:-none}"
rows "probe-q1" | tee -a "$LOG"
wait_file "$WT/probe-ask1.out" 120 || log "Q1: probe-ask1.out has no exit line after 120 s"
run cat "$WT/probe-ask1.out"
sleep 15
log "Q1: idle signal before the reply"
run "$ORCA" terminal wait --terminal "$W" --for tui-idle --timeout-ms 10000 --json
log "Q1: reply to the timed-out ask"
run "$ORCA" orchestration reply --id "$M1" --body '{"probe":"q1","option":"a","note":"reply after the ask timed out"}' --json
sleep 60
log "Q1: 60 s after the reply: did the worker react? (probe-wake.txt exists: $([ -f "$WT/probe-wake.txt" ] && echo yes || echo no))"
"$ORCA" terminal read --terminal "$W" --json 2>&1 | tail -c 3000 | tee -a "$LOG"
log "Q1: wake with terminal send"
run "$ORCA" terminal send --terminal "$W" --text "aidlc-answer probe-q1: option a (note: reply after the ask timed out). Continue with STEP 2 of your spec." --enter --wait-submit 30 --json
wait_file "$WT/probe-resume1.out" 180 || log "Q1: probe-resume1.out has no exit line after 180 s"
run cat "$WT/probe-wake.txt" "$WT/probe-resume1.out"

M2=$(wait_message "probe-q2" 180) || log "Q2: question message not found"
log "Q2 message: ${M2:-none}"
rows "probe-q2" | tee -a "$LOG"
sleep 5
log "Q2: idle signal while the worker blocks in ask"
run "$ORCA" terminal wait --terminal "$W" --for tui-idle --timeout-ms 5000 --json
R0=$(date +%s.%N)
run "$ORCA" orchestration reply --id "$M2" --body '{"probe":"q2","option":"b","note":"reply while the ask blocks"}' --json
wait_file "$WT/probe-ask2.out" 120 || log "Q2: probe-ask2.out has no exit line after 120 s"
R1=$(date +%s.%N)
log "Q2: reply -> ask return (file seen) $(awk "BEGIN{print $R1 - $R0}") s"
run cat "$WT/probe-ask2.out"

E1=$(wait_message "probe-esc" 120) || log "Q3: escalation not found"
log "Q3 escalation: ${E1:-none}"
rows "probe-esc" | tee -a "$LOG"

log "Handle: run-show of the bound Run"
if [ -n "$RUN" ]; then
  run "$ORCA" orchestration run-show --id "$RUN" --json
fi
run "$ORCA" orchestration run-current --json
log "ORCA_TERMINAL_HANDLE=${ORCA_TERMINAL_HANDLE:-unset} (compare with coordinator_handle above)"
run "$ORCA" orchestration run-use --help

sleep 20
log "final terminal tail of the probe worker"
"$ORCA" terminal read --terminal "$W" --json 2>&1 | tail -c 3000 | tee -a "$LOG"
log "done. Cleanup by the coordinator after reading the log: process and --ack the pending batch (it holds the probe"
log "messages), settle/release the probe Dispatch ${D:-unknown} (worker-show / worker-release), then:"
log "  git -C $TOPIC worktree remove --force $WT"
