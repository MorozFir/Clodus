#!/bin/sh
# EN: Dry run of one worker or refuter role on a fixture of this bolt.
# EN: Usage: run.sh <case> <scratch-dir>; case is refuter-defenses, refuter-execution or test-author-fix-loop.
# EN: The fixture is materialized as a git repository in <scratch-dir> (commit 1 = base, commit 2 = change),
# EN: the role runs headless, and its outputs are copied to dry-run/<case>/.
# RU: Пробный прогон одной роли (исполнитель или опровергатель) на фикстуре этого болта.
# RU: Использование: run.sh <case> <scratch-dir>; case: refuter-defenses, refuter-execution или test-author-fix-loop.
# RU: Фикстура разворачивается git-репозиторием в <scratch-dir> (коммит 1 = base, коммит 2 = change),
# RU: роль запускается без интерфейса, её результаты копируются в dry-run/<case>/.
set -eu

CASE="$1"
SCRATCH="$2"
HERE=$(cd "$(dirname "$0")" && pwd)
BOLT_DIR=$(dirname "$HERE")
ROOT=$(cd "$BOLT_DIR/../../.." && pwd)
FIX="$BOLT_DIR/fixtures/$CASE"
OUT="$HERE/$CASE"

case "$CASE" in
  refuter-defenses | refuter-execution) ROLE=aidlc-finding-refuter ;;
  test-author-fix-loop) ROLE=aidlc-test-author ;;
  *) echo "unknown case: $CASE" >&2; exit 2 ;;
esac

# EN: Fresh repository: role files and shared skills belong to the base commit, so they stay out of the bolt diff.
# RU: Чистый репозиторий: файлы ролей и общие навыки входят в базовый коммит и не попадают в дифф болта.
rm -rf "$SCRATCH"
mkdir -p "$SCRATCH/.claude/agents" "$SCRATCH/.claude/skills"
cp "$ROOT/.claude/agents/$ROLE.md" "$SCRATCH/.claude/agents/"
cp -R "$ROOT/.claude/skills/aidlc-verifier-protocol" "$ROOT/.claude/skills/aidlc-findings-format" "$SCRATCH/.claude/skills/"
cp -R "$FIX/base/." "$SCRATCH/"
git -C "$SCRATCH" init -q -b main
git -C "$SCRATCH" -c user.name=fixture -c user.email=fixture@example.invalid add -A
git -C "$SCRATCH" -c user.name=fixture -c user.email=fixture@example.invalid commit -q -m "chore: base"
BASE=$(git -C "$SCRATCH" rev-parse HEAD)
cp -R "$FIX/change/." "$SCRATCH/"
sed -i "s/{base_commit}/$BASE/g" "$SCRATCH"/memory-bank/bolts/*/verification/state.json 2>/dev/null || true
git -C "$SCRATCH" -c user.name=fixture -c user.email=fixture@example.invalid add -A
git -C "$SCRATCH" -c user.name=fixture -c user.email=fixture@example.invalid commit -q -m "feat: change under review"
TREE=$(git -C "$SCRATCH" rev-parse 'HEAD^{tree}')

if [ -f "$FIX/input/finding.json" ]; then
  mkdir -p "$SCRATCH/verification-input"
  cp "$FIX/input/finding.json" "$SCRATCH/verification-input/"
fi
TASK=$(sed -e "s/{base_commit}/$BASE/g" -e "s/{reviewed_tree}/$TREE/g" "$FIX/input/task.md")

# EN: Project settings only (no user hooks), no MCP servers, no persisted session.
# RU: Только настройки проекта (без пользовательских хуков), без MCP-серверов, без сохранения сессии.
(cd "$SCRATCH" && claude -p --agent "$ROLE" --setting-sources project --strict-mcp-config \
  --no-session-persistence --permission-mode bypassPermissions --output-format json "$TASK") > "$SCRATCH/.run.json"

rm -rf "$OUT"
mkdir -p "$OUT"
node -e 'const r = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8")); process.stdout.write(String(r.result ?? "") + "\n");' "$SCRATCH/.run.json" > "$OUT/reply.txt"
node -e 'const r = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8")); const { num_turns, is_error, subtype } = r; process.stdout.write(JSON.stringify({ num_turns, is_error, subtype }) + "\n");' "$SCRATCH/.run.json" > "$OUT/run-meta.json"
printf '%s\n%s\n' "base_commit $BASE" "reviewed_tree $TREE" > "$OUT/refs.txt"

# EN: Copy every file the role created or changed, keeping repository-relative paths.
# RU: Копирует каждый созданный или изменённый ролью файл с сохранением путей относительно репозитория.
git -C "$SCRATCH" add -A
git -C "$SCRATCH" diff --cached --name-only --diff-filter=ACMR HEAD -- . ':!.run.json' ':!verification-input' | while read -r path; do
  mkdir -p "$OUT/files/$(dirname "$path")"
  cp "$SCRATCH/$path" "$OUT/files/$path"
done
git -C "$SCRATCH" diff --cached --name-status HEAD -- . ':!.run.json' ':!verification-input' > "$OUT/changed-files.txt"
echo "dry run $CASE: outputs in $OUT"
