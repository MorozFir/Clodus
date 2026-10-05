#!/bin/sh
# EN: Dry run of one review role on its fixture: builds a two-commit git repository from
# EN: fixtures/<fixture>/{base,change}, installs the role definition and the aidlc skills under .claude/,
# EN: runs the role headless as the session role without MCP servers (--strict-mcp-config keeps connector notices
# EN: out of the reply) and copies its findings file to dry-run/<fixture>.json.
# EN: Usage: dry-run.sh <functional|edge-case> <scratch-dir>
# RU: Пробный запуск одной роли ревью на её фикстуре: собирает git-репозиторий из двух коммитов из
# RU: fixtures/<fixture>/{base,change}, кладёт определение роли и навыки aidlc в .claude/,
# RU: запускает роль без интерфейса как роль сессии без MCP-серверов (--strict-mcp-config убирает уведомления
# RU: коннекторов из ответа) и копирует файл находок в dry-run/<fixture>.json.
# RU: Использование: dry-run.sh <functional|edge-case> <scratch-dir>
set -eu

fixture=$1
work=$2

case "$fixture" in
  functional) role=aidlc-functional-verifier; bolt=fx-slugify-titles ;;
  edge-case) role=aidlc-edge-case-auditor; bolt=fx-score-summary ;;
  *) echo "unknown fixture: $fixture" >&2; exit 2 ;;
esac

here=$(cd "$(dirname "$0")/.." && pwd)
root=$(cd "$here/../../.." && pwd)
src="$here/fixtures/$fixture"
out_rel="memory-bank/bolts/$bolt/verification/round-1/$fixture.json"

# EN: Fixture repository: base commit, then the change commit; the reviewed tree is the tree of HEAD.
# RU: Репозиторий фикстуры: базовый коммит, затем коммит изменения; проверяемое дерево — дерево HEAD.
rm -rf "$work"
mkdir -p "$work"
cp -R "$src/base/." "$work/"
cd "$work"
git init -q
git config user.name fixture
git config user.email fixture@example.invalid
git add -A
git commit -qm base
base_commit=$(git rev-parse HEAD)
cp -R "$src/change/." "$work/"
git add -A
git commit -qm change
reviewed_tree=$(git rev-parse 'HEAD^{tree}')

# EN: Role definition and skills are installed untracked, so they stay out of the reviewed diff.
# RU: Определение роли и навыки ставятся неотслеживаемыми, чтобы не попасть в проверяемый diff.
mkdir -p .claude/agents .claude/skills "$(dirname "$out_rel")"
printf '.claude/\n' >> .git/info/exclude
cp "$root/.claude/agents/$role.md" .claude/agents/
for skill in "$root"/.claude/skills/aidlc-*; do cp -R "$skill" .claude/skills/; done

sed -e "s|{{BASE_COMMIT}}|$base_commit|g" \
    -e "s|{{REVIEWED_TREE}}|$reviewed_tree|g" \
    -e "s|{{OUTPUT_PATH}}|$out_rel|g" \
    "$src/task.md" > "$work/.git/task.md"

claude -p --agent "$role" --dangerously-skip-permissions --strict-mcp-config --output-format json \
  "$(cat "$work/.git/task.md")" > "$work/.git/run.json"

mkdir -p "$here/dry-run"
cp "$work/$out_rel" "$here/dry-run/$fixture.json"
node -e '
  const r = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8"));
  const keep = { role: process.argv[2], base_commit: process.argv[3], reviewed_tree: process.argv[4],
    num_turns: r.num_turns, duration_ms: r.duration_ms, is_error: r.is_error, reply: r.result };
  process.stdout.write(JSON.stringify(keep, null, 2) + "\n");
' "$work/.git/run.json" "$role" "$base_commit" "$reviewed_tree" > "$here/dry-run/$fixture.run.json"
echo "dry-run/$fixture.json written ($role, base $base_commit, tree $reviewed_tree)"
