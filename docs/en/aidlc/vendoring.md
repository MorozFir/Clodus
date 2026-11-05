# Vendoring and upgrade of the AI-DLC base

[Русский](../../ru/aidlc/vendoring.md)

## 1. Purpose

The AI-DLC flow of specs.md is not installed with the upstream installer. The repository keeps a pinned, never
edited copy of the upstream flow, a data-driven mapping to the installed layout and an ordered set of recorded
patches. The command line tool `aidlc-sync` proves that the installed files equal "pinned copy + mapping + patches",
restores them, records new local changes as patches and upgrades the base to a new upstream version with a three-way
merge per patch. This guide describes the layout, the manifest, the mapping, every patch, all commands, exit codes,
the upgrade procedure, failure modes and known upstream issues. How the methodology itself works is described in
[AI-DLC methodology](methodology.md).

## 2. Terms

| Term | Meaning |
|------|---------|
| Pristine `P(ref)` | Upstream `src/flows/aidlc` tree at `ref`, stored byte-identical under `third_party/specsmd/aidlc/` |
| Mapping `map()` | Rule list from pristine paths to one or more target paths |
| Materialized base `M(ref)` | `map(P(ref))`: the target tree without patches |
| Patch `p_i` | Unified diff against `M(ref)` plus the patches before it, stored in `third_party/specsmd/patches/<patch-id>.patch` |
| Target `T(ref)` | `M(ref)` plus all patches in order: the expected content of the installed files |
| Working file `W` | The actual file in the work tree |
| Drift | `W` differs from `T(ref)` for a mapped target path (`missing` or `modified`) |
| Overlay | Project-owned files inside the installed directories; never written by `aidlc-sync` |

```mermaid
flowchart LR
  P[pristine copy] -->|mapping| M[materialized base]
  M -->|patches in order| T[expected targets]
  T -->|verify compares| W[work tree files]
  O[overlay files] -.->|never written| W
```

## 3. Layout

```text
third_party/specsmd/
├── aidlc/
├── UPSTREAM.yaml
├── patches/
│   ├── symbolic-ids.patch
│   ├── stale-paths.patch
│   └── agent-frontmatter.patch
└── .lock
.specsmd/
├── manifest.yaml
└── aidlc/
.claude/
├── commands/specsmd-*.md
└── agents/specsmd-*.md
.aidlc-sync/
integrations/specsmd/
├── bin/aidlc-sync
└── src/vendor/
```

| Path | Content | Written by |
|------|---------|------------|
| `third_party/specsmd/aidlc` | Pristine upstream flow, 66 files at `v0.1.74` | `aidlc-sync upgrade` only |
| `third_party/specsmd/UPSTREAM.yaml` | Provenance, file inventory, mapping, patch list, overlay, requirements | `aidlc-sync patch`, `aidlc-sync upgrade` |
| `third_party/specsmd/patches` | One unified diff per patch | `aidlc-sync patch`, `aidlc-sync upgrade` |
| `third_party/specsmd/.lock` | Exclusive lock of a running command (process id and age) | every command, removed on exit |
| `.specsmd/aidlc/` | Installed flow (mapped and patched) plus overlay files | `aidlc-sync materialize`, `aidlc-sync upgrade` |
| `.claude/commands/specsmd-*.md`, `.claude/agents/specsmd-*.md` | Installed command files and their copies | `aidlc-sync materialize`, `aidlc-sync upgrade` |
| `.specsmd/manifest.yaml` | Installed manifest in the upstream format (`flow`, `version`, `installed_at`, `tools`) | `aidlc-sync materialize`, `aidlc-sync upgrade` |
| `.aidlc-sync` | Staging, rollback, backups and the state of an interrupted upgrade; ignored by git | every writing command |
| `integrations/specsmd/bin/aidlc-sync` | Launcher of the built tool | build (`npm ci`) |

`third_party/` lies outside `.specsmd/`, so removing `.specsmd/` cannot destroy the pinned copy or the patches. The directory is not named `vendor/` because the Go toolchain treats a root `vendor/` as the module vendor directory.
`.gitattributes` sets `third_party/specsmd/** -text`, so git never converts line endings of the pinned copy.

## 4. Manifest `third_party/specsmd/UPSTREAM.yaml`

Excerpt of the current manifest (`pristine.files`, `patches` and `installed_manifest.tools` shortened):

```yaml
schema: specsmd-vendor/v1
upstream:
  repository: https://github.com/fabriqaai/specs.md
  package: specsmd
  version: 0.1.74
  ref: v0.1.74
  commit: 3a96c7402e3e53803f6e9548fd6cc6f6c41bfdc6
  subdir: src/flows/aidlc
  tree: f668567c50ee8a072de711bc4b239e97fcb359df
  npm:
    tarball_shasum: eae47a4c616d25b360dce8915521148a67ff5925
    git_head: 3a96c7402e3e53803f6e9548fd6cc6f6c41bfdc6
  fetched_at: 2026-10-05T14:15:14Z
pristine:
  path: third_party/specsmd/aidlc
  files:
    "README.md": { sha256: "a417cd87132188017eca837e63a73aea8805faed7f0a5958fa0dcd8bea7b150b", mode: "100644" }
mapping:
  - from: "commands/{name}.md"
    to:
      - ".claude/commands/specsmd-{name}.md"
      - ".claude/agents/specsmd-{name}.md"
  - from: "{path}"
    to:
      - ".specsmd/aidlc/{path}"
patches:
  - id: symbolic-ids
    file: third_party/specsmd/patches/symbolic-ids.patch
    summary: "Replace ordinal {NNN}/{UUU}/{SSS}/{BBB} naming with symbolic slugs: ..."
    rationale: CLAUDE.md section 4
    targets:
      - .specsmd/aidlc/memory-bank.yaml
    base_sha256: { ".specsmd/aidlc/memory-bank.yaml": "1a9f5586..." }
    result_sha256: { ".specsmd/aidlc/memory-bank.yaml": "8031223e..." }
    upstreamable: false
overlay:
  - ".specsmd/aidlc/templates/construction/bolt-types/tdd-verified-construction-bolt.md"
  - ".specsmd/aidlc/templates/construction/bolt-types/tdd-verified-construction-bolt/**"
installed_manifest:
  path: .specsmd/manifest.yaml
requirements:
  node: ">=20.19"
  script_dependencies:
    - fs-extra
    - js-yaml
```

| Field | Meaning |
|-------|---------|
| `schema` | Manifest format, `specsmd-vendor/v1` |
| `upstream.repository` | Upstream git repository |
| `upstream.package` | Upstream npm package |
| `upstream.version` | Upstream version |
| `upstream.ref` | Tag or commit the pristine copy was taken from |
| `upstream.commit` | Resolved commit id |
| `upstream.subdir` | Upstream directory of the flow, `src/flows/aidlc` |
| `upstream.tree` | Git tree id of `upstream.subdir` at `upstream.commit`; the pristine copy must hash to it |
| `upstream.npm` | npm provenance of the same version |
| `upstream.npm.tarball_shasum` | sha1 of the npm tarball |
| `upstream.npm.git_head` | `gitHead` of the npm package; equals `upstream.commit` |
| `upstream.fetched_at` | Time the pristine copy was fetched |
| `pristine.path` | Location of the pristine copy, `third_party/specsmd/aidlc` |
| `pristine.files` | Inventory: sha256 and git mode of every pristine file, sorted by path |
| `mapping` | Ordered rules `from` -> `to`; the first matching rule wins per pristine file |
| `patches` | Ordered patch list; patches are applied in list order |
| `patches[].id` | Kebab-case patch id, unique |
| `patches[].file` | Patch file path |
| `patches[].summary` | What the patch changes |
| `patches[].rationale` | Why the patch exists |
| `patches[].targets` | Target files the patch owns |
| `patches[].base_sha256` | sha256 of each target before the patch; a mismatch marks the patch as stale |
| `patches[].result_sha256` | sha256 of each target after the patch |
| `patches[].upstreamable` | Whether the change could be proposed upstream |
| `overlay` | Globs over target paths that `aidlc-sync` never writes |
| `installed_manifest.path` | Location of the installed manifest, `.specsmd/manifest.yaml` |
| `installed_manifest.tools` | Tool keys written into `tools` of the installed manifest; the single key selects the `.claude/` layout |
| `requirements.node` | Minimal Node.js version |
| `requirements.script_dependencies` | Packages that must resolve from `.specsmd/aidlc/scripts/` |

Validation rules: `schema` is known; every `pristine.files` entry exists with the recorded sha256 and mode and no
other file exists; patch ids are kebab-case and unique; `targets` are mapped paths; no overlay glob matches a mapped
target path; the mapping is total (every pristine file maps to at least one target) and injective (no two pristine
files map to the same target). A violation stops every command with exit code 5 (or 6 for an overlay collision).

## 5. Mapping

The mapping reproduces the upstream installer for the `.claude/` layout:

| Rule | Pristine path | Target paths |
|------|---------------|--------------|
| 1 | `commands/{name}.md` | `.claude/commands/specsmd-{name}.md` and `.claude/agents/specsmd-{name}.md` |
| 2 | `{path}` | `.specsmd/aidlc/{path}` |

`{name}` matches one path segment, `{path}` matches any depth; the first matching rule wins. The mapping is data: a
change of the upstream layout is handled by editing `UPSTREAM.yaml`, not code. Files below the installed directories
that are neither mapped targets nor overlay are reported as orphans (warning only).

## 6. Patch set

### 6.1 Format and rules

- A patch is a unified diff with paths relative to the repository root (`a/<target>`, `b/<target>`), 3 lines of
  context, LF line endings and no `index` lines.
- Each patch owns a declared set of target files (`targets`). Two patches may change the same file; the list order in
  the manifest is the application order.
- Application is strict: every context and removed line must match at its position, without offset or fuzz.
  `base_sha256` and `result_sha256` detect a stale patch before and after application.
- A change of a file that a later patch also touches is recorded into the last patch that touches the file.

| Order | Patch | File | Targets |
|-------|-------|------|---------|
| 1 | `symbolic-ids` | `third_party/specsmd/patches/symbolic-ids.patch` | 30 files under `.specsmd/aidlc/` |
| 2 | `stale-paths` | `third_party/specsmd/patches/stale-paths.patch` | 9 files: `.claude/commands/specsmd-*.md`, `.claude/agents/specsmd-*.md`, `.specsmd/aidlc/agents/operations-agent.md` |
| 3 | `agent-frontmatter` | `third_party/specsmd/patches/agent-frontmatter.patch` | 4 files: `.claude/agents/specsmd-*.md` |

### 6.2 `symbolic-ids`

Replaces ordinal naming `{NNN}/{UUU}/{SSS}/{BBB}` with symbolic slugs.

- `memory-bank.yaml`: naming block `{intent-slug}`, `{unit-slug}`, `{story-slug}.md`, `{unit-slug}-{bolt-slug}/`
  and the structure comments (captures the local edit that existed before vendoring).
- `skills/inception/bolt-plan.md` section 7.2: symbolic bolt id with the collision check against `memory-bank/`,
  `git branch -a` and `git ls-tree` of `dev`; id rules in `bolt-replan.md` and `intent-create.md`.
- `scripts/artifact-validator.cjs`: naming regex `^[a-z0-9]+(?:-[a-z0-9]+)*$` (legacy names such as `001-name` still
  match) and its messages; `scripts/bolt-complete.cjs`: comments only.
- `inception-agent.md` bolt path and `bolt-template.md` id; numeric example names in skills and templates rewritten to
  symbolic examples; `analyze-context.md` finds bolts by the `unit` frontmatter field instead of the glob
  `bolt-{unit}-*`. ADR numbering (`adr-001-*`) is kept.

Rationale: `CLAUDE.md` section 4 requires symbolic identifiers that can be created in parallel branches without
collisions.

### 6.3 `stale-paths`

Points the command files and their copies at the installed layout:

- `src/flows/aidlc/agents/` -> `.specsmd/aidlc/agents/`
- `.specsmd/skills/` -> `.specsmd/aidlc/skills/`
- `.specsmd/bolt-types/` -> `.specsmd/aidlc/templates/construction/bolt-types/`
- construction "Plan Bolts" entry -> inception skill `bolt-plan`
- `.specsmd/aidlc/agents/operations-agent.md`: menu entry -> `navigator.md`; the rollback row is removed because no
  rollback skill exists

Both copies (`.claude/commands/` and `.claude/agents/`) are patched identically. Rationale: the referenced upstream
paths do not exist in the installed layout, so the command files cannot load their phase definitions, skills and bolt
types.

### 6.4 `agent-frontmatter`

Adds the field `name: specsmd-<x>-agent` above the existing `description` in `.claude/agents/specsmd-*.md`; the
command files stay unchanged. Rationale: the loader of `.claude/agents/` definition files requires `name`, and the
upstream copies are byte copies of the command files without it. `aidlc-sync doctor` checks `name` and
`description` in every `.claude/agents/*.md`.

### 6.5 `autonomy-check-on-activation`

Registered after `coordinator-loop-skills`; targets `.specsmd/aidlc/agents/inception-agent.md` and
`.specsmd/aidlc/agents/construction-agent.md`. Both agent definitions gain a step in "On Activation" that runs
`aidlc-run autonomy get --intent <intent-id>` for the intent being worked on and, when the printed source is not `intent`
(the intent has no `autonomy:` key of its own, as with a hand-written `requirements.md`), asks the developer for
`supervised`, `assisted` or `autonomous` before any artifact or bolt work, and records the answer with
`aidlc-run autonomy set --intent`. The `.claude/agents/` and `.claude/commands/` forms only point to these definitions
and are not patched. Rationale: the level was asked only by step 0a of the `create-intent` skill, so an intent created
by hand ran at the project default without a question ([Human interface](../execution/human-interface.md), section 4.1).
After a change of a patch, `aidlc-sync verify` must report no drift.

### 6.6 Known upstream issues not patched

| Issue | Effect | Handling |
|-------|--------|----------|
| `bolt-complete.cjs` reads `--last-stage` as `process.argv['--last-stage']` | The option is always ignored | Do not rely on it; the bolt must be `in-progress` before completion |
| `updateUnitStatus` in `bolt-complete.cjs` matches bolts by `unit` only, not by intent | Wrong unit status when two intents reuse a unit slug | Unit slugs are unique across the repository (id check before creation) |
| Hard-coded bolt type lists in `bolt-plan.md` and `construction-agent.md` | `tdd-verified-construction-bolt` is not proposed unprompted | Selected through `default_bolt_type` in `unit-brief.md` or `type` in `bolt.md` (`CLAUDE.md` section 7) |
| Upstream dashboard and editor extension parse intent folders with `^(\d{3})-(.+)$` | Symbolic intent folders are skipped | Documented limitation; the memory bank is read directly |

### 6.6 Overlay

Overlay files live inside installed directories but belong to the project:
`.specsmd/aidlc/templates/construction/bolt-types/tdd-verified-construction-bolt.md` and the directory
`.specsmd/aidlc/templates/construction/bolt-types/tdd-verified-construction-bolt/`. `aidlc-sync` never writes them;
they are restored from git. An overlay file must not be named `specsmd-*`, because the upstream installer removes such
files (`aidlc-sync doctor` reports it).

## 7. Command reference `aidlc-sync`

### 7.1 Invocation

The tool is built by `npm ci` at the repository root (`prepare` compiles `integrations/specsmd/dist/`). The launcher
`integrations/specsmd/bin/aidlc-sync` resolves the repository root with `git rev-parse --show-toplevel` and runs the
built file; when the build is missing it prints `run "npm ci" at the repository root` and exits with 5.

```sh
npm ci
export PATH="$PWD/integrations/specsmd/bin:$PATH"
aidlc-sync --help
```

```text
$ aidlc-sync --help
Usage: aidlc-sync <command> [options]

Verify, materialize and upgrade the vendored AI-DLC flow

Commands:
  status       Show the pinned upstream version, patches, drift summary and pending upgrade
  verify       Verify pristine integrity, patch applicability, drift and overlay collisions
  doctor       Run verify plus environment checks
  materialize  Write all mapped targets from pristine + patches and the installed manifest
  patch        List, record or drop recorded patches
  upgrade      Rebase every recorded patch onto a new upstream with a three-way merge

Global options:
  --json               Print a JSON result object on stdout
  --log-level <level>  Log level on stderr (default warn)
  -h, --help           Show help
```

Global options of every command and sub-command: `--json` prints one JSON object with `schema: aidlc-sync/v1`,
`command`, `ok`, `exit_code` and the command result on stdout; `--log-level <level>` (`debug`, `info`, `warn`,
`error`, also `AIDLC_LOG_LEVEL`) controls the log on stderr; `-h`, `--help` prints the usage of the command. Results
go to stdout, logs and errors to stderr.

Every command takes the lock `third_party/specsmd/.lock`. Writing commands stage files under `.aidlc-sync/` and move them
into place only when the whole command succeeds; on any error the original files are restored. A stale lock (dead
process) is removed automatically.

### 7.2 `aidlc-sync status`

Shows the pinned version, commit and tree, the patches with their target counts, the drift count, the overlay and a
pending upgrade. Read-only.

```text
$ aidlc-sync status
version: 0.1.74 (v0.1.74)
commit: 3a96c7402e3e53803f6e9548fd6cc6f6c41bfdc6
tree: f668567c50ee8a072de711bc4b239e97fcb359df
patches:
  1. symbolic-ids (30 targets)
  2. stale-paths (9 targets)
  3. agent-frontmatter (4 targets)
drift: 0
overlay: 2 globs, 5 files
pending upgrade: none
```

```sh
aidlc-sync status --json
```

### 7.3 `aidlc-sync verify`

Read-only check for CI, run by `npm run check`:

1. Validates the manifest.
2. Checks the pristine copy: sha256 and mode of every file, the set of files and the git tree id (computed with a
   temporary index) against `upstream.tree`. A mismatch exits with 5.
3. Builds `T` in memory; a patch that does not apply exactly exits with 4 and names the patch.
4. Compares every mapped target with `T`; a missing or modified file is drift (exit 4) with the patches that own the
   file as candidates.
5. Checks that no overlay glob matches a mapped target (exit 6).
6. Checks that the script dependencies resolve from `.specsmd/aidlc/scripts/` (warning only).

```text
$ aidlc-sync verify
pristine: 66 files, tree matches
patch symbolic-ids: ok
patch stale-paths: ok
patch agent-frontmatter: ok
drift: 0
result: OK
```

Drift example after a hand edit and a deleted file:

```text
$ aidlc-sync verify
pristine: 66 files, tree matches
patch symbolic-ids: ok
patch stale-paths: ok
patch agent-frontmatter: ok
drift: 2
  missing .claude/commands/specsmd-master-agent.md (patch candidates: stale-paths)
  modified .specsmd/aidlc/skills/construction/bolt-start.md (patch candidates: symbolic-ids)
result: exit 4
```

Without `node_modules/` the dependency check adds the line
`warning: dependency: fs-extra is not resolvable from .specsmd/aidlc/scripts/ (run "npm ci" at the repository root)`.

### 7.4 `aidlc-sync doctor`

Runs `verify` and checks the environment: Node.js version (`requirements.node`), git version (2.40 or newer, needed
for `git merge-file -p --diff3`), script dependencies (an error here, exit 5), `name` and `description` frontmatter
in every `.claude/agents/*.md` (exit 4) and no overlay file named `specsmd-*` (exit 4). The exit code is the most
severe problem: 5 before 6 before 4.

```text
$ aidlc-sync doctor
node: X.Y.Z (required 20.19)
git: X.Y.Z (required 2.40)
dependency fs-extra: resolvable
dependency js-yaml: resolvable
result: OK
```

`X.Y.Z` stands for the installed versions.

### 7.5 `aidlc-sync materialize`

Writes every mapped target as `T` and writes `.specsmd/manifest.yaml` (`flow: aidlc`, `version`, `installed_at`,
`tools`; rewritten only when its content changes). Overlay and unmapped files are never touched; orphans are reported
as warnings.

| Option | Effect |
|--------|--------|
| `--dry-run` | Prints the planned writes and changes nothing |
| `--force` | Overwrites drifted targets after saving a backup under `.aidlc-sync/backup/` |

Without `--force` a modified target stops the command with exit code 4 before anything is written.

```text
$ aidlc-sync materialize --dry-run
dry run: nothing written
installed manifest: unchanged
```

```text
$ aidlc-sync materialize
create .claude/commands/specsmd-master-agent.md
update .specsmd/aidlc/skills/construction/bolt-start.md
drift: .specsmd/aidlc/skills/construction/bolt-start.md (use --force to overwrite)
written: 0 file(s)
installed manifest: unchanged
$ aidlc-sync materialize --force
create .claude/commands/specsmd-master-agent.md
update .specsmd/aidlc/skills/construction/bolt-start.md
drift: .specsmd/aidlc/skills/construction/bolt-start.md (use --force to overwrite)
written: 2 file(s)
installed manifest: unchanged
```

### 7.6 `aidlc-sync patch`

`aidlc-sync patch list` prints the patches in application order with their targets (`--json` adds summary, rationale
and hashes):

```text
$ aidlc-sync patch list
1. symbolic-ids: .specsmd/aidlc/agents/inception-agent.md, .specsmd/aidlc/memory-bank.yaml, ...
2. stale-paths: .claude/agents/specsmd-construction-agent.md, ...
3. agent-frontmatter: .claude/agents/specsmd-construction-agent.md, ...
```

`aidlc-sync patch record <patch-id>` records local changes of mapped targets as a patch: the diff between the state
before the patch (pinned copy + mapping + preceding patches) and the work tree.

| Option | Effect |
|--------|--------|
| `--files <target>` | Target file to record; repeatable. Default: for a new patch every modified target, for an existing patch its current targets |
| `--summary <text>` | One-line summary stored in the manifest |
| `--rationale <text>` | Why the patch exists, stored in the manifest |

- A new id is appended at the end of the patch list; an existing id is replaced in place and keeps its position.
- A file that a later patch also touches is refused (exit 2) with the name of the last patch touching it; record the
  change there.
- A deleted target cannot be recorded (exit 2); a recording that would leave an existing patch empty is refused with
  a hint to `patch drop`.

```text
$ aidlc-sync patch record bolt-status-note --files .specsmd/aidlc/skills/construction/bolt-status.md --summary "Add a local note to bolt-status" --rationale "Project rule"
created patch "bolt-status-note" with 1 file(s)
$ aidlc-sync patch record stale-paths --files .claude/agents/specsmd-master-agent.md
error: .claude/agents/specsmd-master-agent.md is touched by later patch "agent-frontmatter"; record the change in the last patch touching the file: agent-frontmatter
```

`aidlc-sync patch drop <patch-id>` removes a patch that no later patch depends on and prints
`run "aidlc-sync materialize --force" to restore the files`; a patch whose files are touched by a later patch is
refused (exit 2).

```text
$ aidlc-sync patch drop bolt-status-note
dropped patch "bolt-status-note"; run "aidlc-sync materialize --force" to restore the files
$ aidlc-sync patch drop stale-paths
error: patch "stale-paths" cannot be dropped: later patches depend on its files (agent-frontmatter)
```

### 7.7 `aidlc-sync upgrade`

Rebases every patch onto a new upstream version.

| Option | Effect |
|--------|--------|
| `--ref <tag\|commit>` | Upstream tag or commit; required to start |
| `--source <git\|npm\|dir>` | `git` (default): shallow sparse clone of `upstream.subdir`; `npm`: `npm pack` with shasum, integrity and `gitHead` checks; `dir`: offline copy |
| `--from <dir>` | Directory with the upstream flow tree; only with `--source dir` |
| `--expect-tree <id>` | Expected git tree id; required with `--source dir` |
| `--allow-drift` | Starts despite drift; drifted files are merged as the local side |
| `--dry-run` | Prints the plan and writes nothing outside `.aidlc-sync/` |
| `--continue` | Continues after the conflicts were resolved |
| `--abort` | Restores every touched file and drops the saved state |

Algorithm:

1. Fetch `P(new)` into `.aidlc-sync/new/` and check its provenance (tree id, npm `gitHead` and checksum). A mismatch
   exits with 5 before anything is written.
2. Refuse to start with drift (exit 4) unless `--allow-drift` is given.
3. Build `M(old)` and `M(new)`; a new upstream file at an overlay path exits with 6.
4. For each patch in order and each of its files run
   `git merge-file -p --diff3 -L patched -L base -L upstream <patched> <base> <upstream>`, where `patched` is the old
   base with the patch, `base` is the old base and `upstream` is the new base with the already rebased patches. A
   patch that becomes empty because upstream made the same change is dropped. An upstream deletion of a patched file
   is a `deleted-upstream` conflict.
5. Unpatched files are replaced by the new upstream version; files added upstream are added, files removed upstream
   are deleted.
6. Without conflicts: the pinned copy, the patch files, the manifest and the installed files are replaced, then
   `verify` runs (exit 0).
7. With conflicts: the merged file with markers is written at its target path, the state is saved in
   `.aidlc-sync/state.json` and the command exits with 3. `aidlc-sync upgrade --continue` re-records the pending patch
   from the resolved files and continues with the next patch; `aidlc-sync upgrade --abort` restores every touched file
   from `.aidlc-sync/backup/` and deletes the state.

While a state exists a new upgrade is refused; `--continue` and `--abort` cannot be combined with other upgrade
options; `--continue` is refused when `UPSTREAM.yaml` changed since the interruption.

```sh
aidlc-sync upgrade --ref v0.1.75 --dry-run
aidlc-sync upgrade --ref v0.1.75
aidlc-sync upgrade --ref v0.1.75 --source npm
aidlc-sync upgrade --ref v0.1.75 --source dir --from /mnt/specs.md/src/flows/aidlc --expect-tree 1b32ecfbc3229746b28b2ef9357db8c75ec9ca93
aidlc-sync upgrade --ref v0.1.75 --allow-drift
aidlc-sync upgrade --continue
aidlc-sync upgrade --abort
```

## 8. Exit codes

| Code | Name | Meaning |
|------|------|---------|
| 0 | `OK` | Success, no drift |
| 1 | `ERROR` | Unexpected internal error |
| 2 | `USAGE` | Invalid arguments or invalid patch operation |
| 3 | `CONFLICT` | Upgrade stopped with merge conflicts; state saved |
| 4 | `DRIFT` | Working files differ from pinned copy + patches, a patch no longer applies, or a `.claude/agents/*.md` file lacks `name` or `description` |
| 5 | `PROVENANCE` | Pristine hash, tree or npm checksum mismatch, invalid manifest, missing build or unusable environment |
| 6 | `COLLISION` | An overlay path collides with a mapped upstream path |

## 9. Upgrade procedure

### 9.1 Steps

Run the upgrade in a topic branch created from `dev`, for example `feature/specsmd-v0-1-75`.

1. `aidlc-sync upgrade --ref vX.Y.Z --dry-run`: review the plan (added, removed and changed upstream files, clean or
   conflicting patches).
2. `aidlc-sync upgrade --ref vX.Y.Z`: on exit 3 resolve the conflicts, then run `aidlc-sync upgrade --continue`
   (repeat until exit 0) or give up with `aidlc-sync upgrade --abort`.
3. `aidlc-sync verify && npm run check`, then commit
   `chore(vendor): update specsmd aidlc flow to vX.Y.Z` and open a merge request into `dev`.
4. Review whether new upstream bolt type features should be mirrored into `tdd-verified-construction-bolt`.

### 9.2 Worked example: resolving a conflict

Assume upstream `v0.1.75` extends the `note` of the intent naming in `memory-bank.yaml`, a region that the patch
`symbolic-ids` rewrites, and adds the file `skills/construction/bolt-review.md`. The tree comes from a local copy:

```text
$ aidlc-sync upgrade --ref v0.1.75 --source dir --from /mnt/specs.md/src/flows/aidlc --expect-tree 1b32ecfbc3229746b28b2ef9357db8c75ec9ca93 --dry-run
upgrade to v0.1.75 (dry run)
  added skills/construction/bolt-review.md
  changed memory-bank.yaml
patch symbolic-ids: conflict
  conflict content .specsmd/aidlc/memory-bank.yaml (1 hunk(s))
patch stale-paths: clean
patch agent-frontmatter: clean
conflicts expected; nothing written
$ aidlc-sync upgrade --ref v0.1.75 --source dir --from /mnt/specs.md/src/flows/aidlc --expect-tree 1b32ecfbc3229746b28b2ef9357db8c75ec9ca93
upgrade to v0.1.75
  added skills/construction/bolt-review.md
  changed memory-bank.yaml
patch symbolic-ids: conflict
  conflict content .specsmd/aidlc/memory-bank.yaml (1 hunk(s))
conflict content .specsmd/aidlc/memory-bank.yaml
resolve the conflicts, then run "aidlc-sync upgrade --continue" (or "--abort")
```

`.specsmd/aidlc/memory-bank.yaml` now contains diff3 markers. `patched` is the current file with the patch, `base`
is the old upstream text, `upstream` is the new upstream text:

```text
  intents:
<<<<<<< patched
    format: "{intent-slug}"
    example: "rag-indexing"
    note: "kebab-case, unique across all branches"
||||||| base
    format: "{NNN}-{intent-name}"
    example: "001-user-authentication"
    note: "3-digit prefix indicates order, kebab-case name"
=======
    format: "{NNN}-{intent-name}"
    example: "001-user-authentication"
    note: "3-digit prefix indicates order, kebab-case name, max 40 characters"
>>>>>>> upstream
```

Comparing `base` with `upstream` shows the upstream change (the length limit); comparing `base` with `patched` shows
the purpose of the patch (symbolic naming). The resolution keeps the purpose of the patch and adopts the upstream
change; all markers are removed:

```text
  intents:
    format: "{intent-slug}"
    example: "rag-indexing"
    note: "kebab-case, unique across all branches, max 40 characters"
```

`aidlc-sync status` shows the pending upgrade until it is finished. `--continue` exits with 3 again while markers
remain; after the resolution it re-records the patch and finishes the upgrade:

```text
$ aidlc-sync upgrade --continue
upgrade to v0.1.75
  added skills/construction/bolt-review.md
  changed memory-bank.yaml
drift modified .specsmd/aidlc/memory-bank.yaml
patch symbolic-ids: clean
patch stale-paths: clean
patch agent-frontmatter: clean
verify: exit 0
```

The upgrade changed `third_party/specsmd/aidlc/`, `third_party/specsmd/UPSTREAM.yaml`,
`third_party/specsmd/patches/symbolic-ids.patch`, `.specsmd/manifest.yaml` and the installed files; they are committed together in one commit.

## 10. Failure modes

| Failure | Detection | Handling |
|---------|-----------|----------|
| `npx specsmd install` was run | `verify`: drift on patched files (patches reverted) | `aidlc-sync materialize --force` restores the targets; do not use the installer |
| `npx specsmd uninstall` was run | `.specsmd/` is missing: drift `missing` | `aidlc-sync materialize`; overlay files are restored from git |
| Hand edit of an installed upstream file | drift `modified` | `aidlc-sync patch record <patch-id>` or revert the file |
| Upstream rewrote a patched region | merge conflict during `upgrade` (exit 3) | resolve the markers, `upgrade --continue` or `upgrade --abort` |
| Upstream deleted a patched file | `deleted-upstream` conflict | `upgrade --continue` drops the change of that file from the patch; keep the file as an overlay when it is still needed |
| Upstream added a file at an overlay path | exit 6 | rename the overlay file and update `overlay` in the manifest |
| Network unavailable | fetch error | `--source dir --from <dir> --expect-tree <id>` |
| Tag moved or npm tarball differs from git | tree or `gitHead` mismatch, exit 5 | nothing is written; check the upstream release |
| Interrupted run | `third_party/specsmd/.lock` and the staging directory | a stale lock is removed after the process check; staging is discarded; the work tree is untouched |
| Line ending or mode change in the pinned copy | sha256 or mode mismatch, exit 5 | `.gitattributes` sets `third_party/specsmd/** -text`; restore the file from git |
| Build missing | launcher message `run "npm ci" at the repository root`, exit 5 | `npm ci` |
| Script dependencies missing | `verify` warning, `doctor` exit 5 | `npm ci` at the repository root |

## 11. Operational notes

- Never run `npx specsmd install` or `npx specsmd uninstall` in this repository. The installer overwrites patched
  files without merge and the uninstaller deletes `.specsmd/` with all overlay files; use `aidlc-sync materialize`
  instead.
- Never edit files under `third_party/specsmd/aidlc/`; never edit installed files without recording the change as a patch.
- `npm run check` runs the package checks and `aidlc-sync verify`; a drift fails the check.
- Requirements: Node.js 20.19 or newer, git 2.40 or newer; `aidlc-sync doctor` checks both.
- The network is used only by `aidlc-sync upgrade` with `--source git` or `--source npm`.
- An upgrade is one commit in its own topic branch; patch changes are separate commits with a `vendor` scope.

## 12. Related documents

- [AI-DLC methodology](methodology.md)
- [Verified construction loop](../verification/loop.md)
- [Project rules](../../../CLAUDE.md)
