#!/usr/bin/env bash
# EN: Acceptance check for bolt specsmd-vendoring-pristine-import (stories import-pristine-upstream,
# EN: write-provenance-manifest). Usage: verify-pristine-import.sh [--worktree-only]
# EN: Env: NODE_PATH must resolve js-yaml; SPECSMD_PACKAGE_DIR may point to an extracted specsmd@0.1.74 "package" dir
# EN: (otherwise the tarball is fetched with "npm pack" into a temporary directory).
# RU: Приемочная проверка болта specsmd-vendoring-pristine-import (истории import-pristine-upstream,
# RU: write-provenance-manifest). Запуск: verify-pristine-import.sh [--worktree-only]
# RU: Окружение: NODE_PATH должен находить js-yaml; SPECSMD_PACKAGE_DIR может указывать на распакованный каталог
# RU: "package" пакета specsmd@0.1.74 (иначе tarball скачивается через "npm pack" во временный каталог).
set -u

EXPECTED_TREE=f668567c50ee8a072de711bc4b239e97fcb359df
EXPECTED_COMMIT=3a96c7402e3e53803f6e9548fd6cc6f6c41bfdc6
EXPECTED_SHASUM=eae47a4c616d25b360dce8915521148a67ff5925
EXPECTED_FILES=66
PRISTINE=vendor/specsmd/aidlc
MANIFEST=vendor/specsmd/UPSTREAM.yaml

ROOT=$(git rev-parse --show-toplevel) || exit 2
cd "$ROOT" || exit 2

WORKTREE_ONLY=0
[ "${1:-}" = "--worktree-only" ] && WORKTREE_ONLY=1

FAILS=0
pass() { printf 'PASS  %s\n' "$1"; }
fail() { printf 'FAIL  %s\n' "$1"; FAILS=$((FAILS + 1)); }
check() { # check <name> <command...>
  local name=$1
  shift
  if "$@" >/dev/null 2>&1; then pass "$name"; else fail "$name"; fi
}

TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT

# --- import-pristine-upstream ---------------------------------------------------------------

# EN: AC1 - exactly 66 files, including commands/.
# RU: AC1 - ровно 66 файлов, включая commands/.
count_files() { [ -d "$PRISTINE" ] && [ "$(find "$PRISTINE" -type f | wc -l)" -eq "$EXPECTED_FILES" ]; }
check "AC import-1: $PRISTINE has $EXPECTED_FILES files" count_files
check "AC import-1: $PRISTINE/commands exists" test -d "$PRISTINE/commands"

# EN: AC2 - tree id of the working tree (temporary index honours .gitattributes) and of HEAD.
# RU: AC2 - tree id рабочего дерева (временный индекс учитывает .gitattributes) и HEAD.
worktree_tree() {
  [ -d "$PRISTINE" ] || return 1
  GIT_INDEX_FILE="$TMP/index" git add -f -- "$PRISTINE" || return 1
  [ "$(GIT_INDEX_FILE="$TMP/index" git write-tree --prefix="$PRISTINE/")" = "$EXPECTED_TREE" ]
}
check "AC import-2: working tree id of $PRISTINE = $EXPECTED_TREE" worktree_tree
if [ "$WORKTREE_ONLY" -eq 0 ]; then
  head_tree() { [ "$(git rev-parse "HEAD:$PRISTINE")" = "$EXPECTED_TREE" ]; }
  check "AC import-2: git rev-parse HEAD:$PRISTINE = $EXPECTED_TREE" head_tree
fi

# EN: AC3 - byte-identical to the npm tarball package/flows/aidlc.
# RU: AC3 - побайтово совпадает с package/flows/aidlc из npm tarball.
PKG=${SPECSMD_PACKAGE_DIR:-}
if [ -z "$PKG" ]; then
  if (cd "$TMP" && npm pack specsmd@0.1.74 --silent >/dev/null 2>&1 && tar xzf specsmd-0.1.74.tgz); then
    PKG=$TMP/package
  fi
fi
tarball_diff() { [ -n "$PKG" ] && [ -d "$PRISTINE" ] && diff -r "$PKG/flows/aidlc" "$PRISTINE"; }
check "AC import-3: diff -r against npm tarball package/flows/aidlc" tarball_diff

# EN: AC4 - nothing vendored outside src/flows/aidlc.
# RU: AC4 - вне src/flows/aidlc ничего не вендорится.
only_allowed_entries() {
  [ -d vendor/specsmd ] || return 1
  local entry
  for entry in vendor/specsmd/* vendor/specsmd/.[!.]*; do
    [ -e "$entry" ] || continue
    case $(basename "$entry") in aidlc | UPSTREAM.yaml | patches) ;; *) return 1 ;; esac
  done
  [ "$(git ls-files vendor | grep -v -e '^vendor/specsmd/aidlc/' -e '^vendor/specsmd/UPSTREAM.yaml$' -e '^vendor/specsmd/patches/' | wc -l)" -eq 0 ]
}
check "AC import-4: no upstream directory other than aidlc is vendored" only_allowed_entries

# EN: Technical note - .gitattributes preserves bytes.
# RU: Технические заметки - .gitattributes сохраняет байты.
check ".gitattributes contains 'vendor/specsmd/** -text'" grep -qxF 'vendor/specsmd/** -text' .gitattributes

# EN: Edge case - executable bits identical to upstream modes (tree id covers it; checked explicitly).
# RU: Граничный случай - исполняемые биты совпадают с upstream (покрыто tree id; проверяется явно).
modes_match() {
  [ -n "$PKG" ] && [ -d "$PRISTINE" ] || return 1
  local rel
  while IFS= read -r rel; do
    [ "$(stat -c %a "$PKG/flows/aidlc/$rel" | cut -c1)" = "$(stat -c %a "$PRISTINE/$rel" | cut -c1)" ] || return 1
  done < <(cd "$PRISTINE" && find . -type f | sed 's|^\./||')
}
check "Edge: executable bits equal to upstream" modes_match

# --- write-provenance-manifest --------------------------------------------------------------

manifest_check() { # manifest_check <name> <js expression over m (manifest), files (sorted list), ctx>
  local name=$1 expr=$2
  if [ ! -f "$MANIFEST" ]; then fail "$name (no $MANIFEST)"; return; fi
  if MANIFEST=$MANIFEST PRISTINE=$PRISTINE EXPECTED_TREE=$EXPECTED_TREE EXPECTED_COMMIT=$EXPECTED_COMMIT \
    EXPECTED_SHASUM=$EXPECTED_SHASUM EXPECTED_FILES=$EXPECTED_FILES node -e '
      const fs = require("fs"), path = require("path"), crypto = require("crypto");
      const yaml = require("js-yaml");
      const m = yaml.load(fs.readFileSync(process.env.MANIFEST, "utf8"));
      const walk = (d, base = "") => fs.readdirSync(path.join(d, base), { withFileTypes: true }).flatMap((e) =>
        e.isDirectory() ? walk(d, path.posix.join(base, e.name)) : [path.posix.join(base, e.name)]);
      const files = walk(process.env.PRISTINE).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
      const env = process.env;
      const ok = (function () { '"$expr"' })();
      process.exit(ok ? 0 : 1);
    ' 2>/dev/null; then pass "$name"; else fail "$name"; fi
}

manifest_check "AC manifest-1: schema specsmd-vendor/v1 and upstream fields" '
  const u = m.upstream || {};
  return m.schema === "specsmd-vendor/v1" &&
    u.repository === "https://github.com/fabriqaai/specs.md" && u.package === "specsmd" &&
    u.version === "0.1.74" && u.ref === "v0.1.74" && u.commit === env.EXPECTED_COMMIT &&
    u.subdir === "src/flows/aidlc" && u.tree === env.EXPECTED_TREE &&
    u.npm && u.npm.tarball_shasum === env.EXPECTED_SHASUM && u.npm.git_head === env.EXPECTED_COMMIT &&
    typeof u.fetched_at === "string" && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(u.fetched_at) &&
    m.pristine && m.pristine.path === env.PRISTINE;'

manifest_check "AC manifest-2: pristine.files lists exactly the copy, sorted, correct sha256 and mode" '
  const listed = Object.keys(m.pristine.files);
  if (listed.length !== Number(env.EXPECTED_FILES) || JSON.stringify(listed) !== JSON.stringify(files)) return false;
  return files.every((f) => {
    const p = path.join(env.PRISTINE, f);
    const sha = crypto.createHash("sha256").update(fs.readFileSync(p)).digest("hex");
    const mode = (fs.statSync(p).mode & 0o111) ? "100755" : "100644";
    const e = m.pristine.files[f];
    return e.sha256 === sha && e.mode === mode;
  });'

manifest_check "AC manifest-3: mapping is total and injective; commands map to .claude/{commands,agents}/specsmd-{name}.md" '
  const rx = (pat) => new RegExp("^" + pat.replace(/[.*+?^$()|[\]\\]/g, "\\$&")
    .replace(/\{name\}/g, "([^/]+)").replace(/\{path\}/g, "(.+)") + "$");
  const fill = (pat, v) => pat.replace(/\{(name|path)\}/g, v);
  const targets = new Map();
  for (const f of files) {
    const rule = m.mapping.find((r) => rx(r.from).test(f));
    if (!rule) return false;
    const v = rx(rule.from).exec(f)[1];
    for (const t of rule.to.map((p) => fill(p, v))) {
      if (targets.has(t)) return false;
      targets.set(t, f);
    }
    if (f.startsWith("commands/")) {
      const n = f.slice("commands/".length, -3);
      if (f.slice(-3) !== ".md" || !targets.has(".claude/commands/specsmd-" + n + ".md") ||
          !targets.has(".claude/agents/specsmd-" + n + ".md")) return false;
    } else if (rule.to.length !== 1 || targets.get(".specsmd/aidlc/" + f) !== f) return false;
  }
  return files.some((f) => f.startsWith("commands/"));'

manifest_check "AC manifest-4: overlay lists tdd-verified-construction-bolt paths; patches is an empty list" '
  const o = [".specsmd/aidlc/templates/construction/bolt-types/tdd-verified-construction-bolt.md",
             ".specsmd/aidlc/templates/construction/bolt-types/tdd-verified-construction-bolt/**"];
  return JSON.stringify(m.overlay) === JSON.stringify(o) && Array.isArray(m.patches) && m.patches.length === 0;'

manifest_check "Manifest: installed_manifest and requirements sections" '
  const i = m.installed_manifest, r = m.requirements;
  return i && i.path === ".specsmd/manifest.yaml" && JSON.stringify(i.tools) === JSON.stringify(["claude"]) &&
    r && r.node === ">=20.19" && JSON.stringify(r.script_dependencies) === JSON.stringify(["fs-extra", "js-yaml"]);'

echo
if [ "$FAILS" -eq 0 ]; then echo "RESULT: all checks passed"; exit 0; fi
echo "RESULT: $FAILS check(s) failed"
exit 1
