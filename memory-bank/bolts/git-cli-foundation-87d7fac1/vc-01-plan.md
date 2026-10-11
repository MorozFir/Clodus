---
stage: plan
bolt: git-cli-foundation-87d7fac1
created: 2026-10-09T12:02:54Z
---

# Plan - git-cli

## Objective

Deliver the foundation of `aidlc-git`: the binary with subcommand dispatch, JSON output and its exit-code table; the
validated configuration `memory-bank/git.yaml` (`aidlc-git/v1`); hashed id generation (`id new`) and the uniqueness
check (`id check`); one branch-name builder and classifier; one commit message validator shared with the guards.
Scope change approved during test authoring (FR-21): commit rules come from the `commit:` section, no length limits.
Stories: cli-entrypoint-and-exit-codes, git-config-schema, generate-hashed-ids, check-id-uniqueness,
build-and-validate-branch-names, validate-commit-messages.

## Criteria

Copied verbatim from the story files.

### cli-entrypoint-and-exit-codes

- `cli-entrypoint-and-exit-codes#AC-1`: **Given** `aidlc-git --help`, **When** it runs, **Then** exit 0 and the command list is printed
- `cli-entrypoint-and-exit-codes#AC-2`: **Given** an unknown subcommand or a missing required option, **When** it runs, **Then** exit 2 (usage) with the expected form
- `cli-entrypoint-and-exit-codes#AC-3`: **Given** any command with `--json`, **When** it completes or refuses, **Then** stdout holds one JSON object with `ok`, `command`, `result` or `problems`
- `cli-entrypoint-and-exit-codes#AC-4`: **Given** the package is built, **When** `integrations/specsmd/bin/aidlc-git` is invoked, **Then** it starts `dist/bin/aidlc-git.js` like the existing launchers
- `cli-entrypoint-and-exit-codes#EC-1`: Command run outside a git repository -> exit 3 with the reason

### git-config-schema

- `git-config-schema#AC-1`: **Given** no `memory-bank/git.yaml`, **When** a command loads the configuration, **Then** defaults apply: `base_branch: dev`, `protected_branches: [main, dev]`, `remote: origin`, `worktree_provider: orca`, `bolt_integration: local-merge`, `merge_strategy: no-ff`, `pr_tool: gh`, `name_max_length: 120`, and `commit:` with `convention: conventional-commits`, `types` of A7, `scope: required`, `body_required: false`, `forbidden_patterns: ["Co-[Aa]uthored-[Bb]y:", "[Gg]enerated (with|by)"]` (attribution signatures; no product names in code), `language: en`, `style` = the text of `CLAUDE.md` section 2
- `git-config-schema#AC-2`: **Given** a key with a wrong type or an unknown key, **When** it loads, **Then** exit 7 listing the JSON path of every error
- `git-config-schema#AC-3`: **Given** `merge_strategy` other than `no-ff`, **When** it loads, **Then** exit 7 (only `no-ff` is supported)
- `git-config-schema#AC-4`: **Given** `commit.convention` other than `conventional-commits`, `commit.scope` other than `required`/`optional` or an invalid regular expression in `commit.forbidden_patterns`, **When** it loads, **Then** exit 7 naming the key
- `git-config-schema#AC-5`: **Given** the repository, **When** this bolt completes, **Then** `memory-bank/git.yaml` exists with every key and a bilingual header comment, and its `commit.forbidden_patterns` contains the built-in signature patterns plus the product-name patterns of A8
- Edge cases: `none`

### generate-hashed-ids

- `generate-hashed-ids#AC-1`: **Given** `id new --kind intent --slug git-workflow`, **When** it runs twice, **Then** two different ids matching `^git-workflow-[0-9a-f]{8}$`
- `generate-hashed-ids#AC-2`: **Given** an intent `git-workflow-87d7fac1` in `memory-bank/intents/`, **When** `id new --kind bolt --intent git-workflow-87d7fac1 --unit git-cli --slug naming` runs, **Then** it returns `git-cli-naming-87d7fac1`
- `generate-hashed-ids#AC-3`: **Given** a slug `001-x`, `Foo`, `a--b` or an empty slug, **When** it runs, **Then** exit 2 naming the slug rule
- `generate-hashed-ids#AC-4`: **Given** a legacy intent without hash (`verification-agents`), **When** `id new --kind bolt` targets it, **Then** exit 3: bolts of legacy intents keep the legacy format and are not generated
- `generate-hashed-ids#AC-5`: **Given** `--kind unit` or `--kind story`, **When** it runs, **Then** it returns the validated slug unchanged
- Edge cases: `none`

### check-id-uniqueness

- `check-id-uniqueness#AC-1`: **Given** an id absent everywhere, **When** `id check` runs, **Then** exit 0 `free`
- `check-id-uniqueness#AC-2`: **Given** an id present in `memory-bank/` of the current tree, in `<remote>/<base>` (`ls-tree`), in a local or remote branch name or in a worktree branch, **When** it runs, **Then** exit 4 `taken` with every location
- `check-id-uniqueness#AC-3`: **Given** `git fetch --prune` fails (no remote reachable), **When** it runs, **Then** the other sources are checked, a warning is logged, exit 5 `incomplete`
- `check-id-uniqueness#AC-4`: **Given** `--kind unit --intent <id>`, **When** it runs, **Then** only `memory-bank/intents/<id>/units/` of the tree, base and branches is searched
- `check-id-uniqueness#AC-5`: **Given** `--kind story --intent <id> --unit <unit>`, **When** it runs, **Then** only the stories directory of that unit is searched
- `check-id-uniqueness#EC-1`: Id appears only inside an unrelated file content -> not reported (paths and ref names only)

### build-and-validate-branch-names

- `build-and-validate-branch-names#AC-1`: **Given** topic `feature/git-workflow`, bolt `git-cli-naming-87d7fac1`, intent `git-workflow-87d7fac1`, **When** the construction name is built, **Then** `feature/git-workflow--construction--git-cli-naming--git-workflow-87d7fac1`
- `build-and-validate-branch-names#AC-2`: **Given** stage inception or operations, **When** the name is built, **Then** `<topic>--inception--<intent-id>` / `<topic>--operations--<intent-id>`
- `build-and-validate-branch-names#AC-3`: **Given** a legacy bolt id without hash, **When** the name is built, **Then** the full bolt id is the segment
- `build-and-validate-branch-names#AC-4`: **Given** a built name longer than `name_max_length`, **When** it is built, **Then** exit 3 naming the ids to shorten; no truncation
- `build-and-validate-branch-names#AC-5`: **Given** names `main`, `feature/x`, `feature/x--construction--a--b-87d7fac1`, `foo/x`, `feature/X`, `feature/x--build--y`, **When** they are validated, **Then** only conforming names pass; the result names the kind (topic, work, release, hotfix, protected)
- Edge cases: `none`

### validate-commit-messages

- `validate-commit-messages#AC-1`: **Given** `docs(git-cli): record stage plan of bolt git-cli-naming-87d7fac1`, **When** it is validated, **Then** pass
- `validate-commit-messages#AC-2`: **Given** a subject without a type or with a type not in `commit.types`, **When** it is validated, **Then** fail naming the rule
- `validate-commit-messages#AC-3`: **Given** a subject or body matching any `commit.forbidden_patterns` entry (built-in defaults `Co-[Aa]uthored-[Bb]y:` and `[Gg]enerated (with|by)`), **When** it is validated, **Then** fail naming the pattern
- `validate-commit-messages#AC-4`: **Given** `Merge branch ...` produced by git for a merge without template, **When** it is validated, **Then** fail; merges use `merge(<scope>): ...`
- `validate-commit-messages#AC-5`: **Given** `commit.scope: required` and a subject without scope, **When** it is validated, **Then** fail naming the rule; with `commit.scope: optional` the same subject passes
- `validate-commit-messages#AC-6`: **Given** `commit.body_required: true` and a message without a body, **When** it is validated, **Then** fail naming the rule
- `validate-commit-messages#AC-7`: **Given** a valid subject and body of any length (for example a 500-character subject), **When** it is validated, **Then** no length rule applies and it passes
- Edge cases: `none`

## Scope

Profile: `ts`

- `production_globs`: profile default `integrations/specsmd/src/**/*.ts`. Files outside the globs that this bolt also
  writes (not covered by the phase guard, reviewed as part of the diff): `integrations/specsmd/bin/aidlc-git`,
  `integrations/specsmd/package.json` (`bin` entry), `integrations/specsmd/src/schema/git-config.schema.json`,
  `memory-bank/git.yaml`.
- `test_globs`: profile defaults (`integrations/specsmd/**/*.test.ts`, `testdata/**`, `**/test-helpers.*`, `test/**`,
  `vitest.config.*`).
- `stub_files`:
  - `integrations/specsmd/src/shared/exit-codes.ts` (add `GIT_EXIT`)
  - `integrations/specsmd/src/bin/aidlc-git.ts`
  - `integrations/specsmd/src/git/cli.ts`
  - `integrations/specsmd/src/git/config/config.ts`
  - `integrations/specsmd/src/git/ids/ids.ts`
  - `integrations/specsmd/src/git/ids/check.ts`
  - `integrations/specsmd/src/git/rules/branch-names.ts`
  - `integrations/specsmd/src/git/rules/commit-message.ts`
- Public interfaces touched:
  - Command `aidlc-git` with `--help`, `--json`, `--log-level`; subcommands `id new`, `id check` (later bolts add more).
  - `GIT_EXIT` = `{ OK: 0, ERROR: 1, USAGE: 2, REFUSED: 3, TAKEN: 4, INCOMPLETE: 5, CONFLICT: 6, CONFIG: 7 }`
    (final numbers; replaces the provisional table of the inception).
  - `gitCliSpec: CliSpec` (`resultSchema: "aidlc-git-result/v1"`); command outcomes put their data under `result` and
    refusals under `problems` (array of strings).
  - `loadGitConfig(root: string): Promise<GitConfig>`, `DEFAULT_GIT_CONFIG`, `GitConfigError` (exit 7).
  - `validateSlug(slug)`, `newIntentId(slug, random?)`, `newBoltId({ root, intent, unit, slug })`,
    `parseIntentId(id)` → `{ slug, hash } | { legacy: true }`, `boltSegment(boltId, intentId)`.
  - `checkId({ root, kind, id, intent?, unit?, config, fetch? })` → `{ status: "free" | "taken" | "incomplete",
    locations: string[], warnings: string[] }`.
  - `buildBranchName(spec, config)`, `classifyBranchName(name, config)` → `{ kind: "topic" | "work" | "release" |
    "hotfix" | "protected" | "invalid", ... }`, `worktreeDirName(branch)`.
  - `validateCommitMessage(text, config)` → `{ ok: boolean, problems: string[] }`.
  - File format `memory-bank/git.yaml`, schema `aidlc-git/v1`.

## Planned Traceability

| Criterion | Planned tests | Notes |
|-----------|---------------|-------|
| `cli-entrypoint-and-exit-codes#AC-1` | `integrations/specsmd/src/git/cli.test.ts` :: `cli-entrypoint-and-exit-codes AC-1` | |
| `cli-entrypoint-and-exit-codes#AC-2` | `integrations/specsmd/src/git/cli.test.ts` :: `cli-entrypoint-and-exit-codes AC-2` | |
| `cli-entrypoint-and-exit-codes#AC-3` | `integrations/specsmd/src/git/cli.test.ts` :: `cli-entrypoint-and-exit-codes AC-3` | |
| `cli-entrypoint-and-exit-codes#AC-4` | `integrations/specsmd/src/git/launcher.test.ts` :: `cli-entrypoint-and-exit-codes AC-4` | |
| `cli-entrypoint-and-exit-codes#EC-1` | `integrations/specsmd/src/git/cli.test.ts` :: `cli-entrypoint-and-exit-codes EC-1` | |
| `git-config-schema#AC-1` | `integrations/specsmd/src/git/config/config.test.ts` :: `git-config-schema AC-1` | |
| `git-config-schema#AC-2` | `integrations/specsmd/src/git/config/config.test.ts` :: `git-config-schema AC-2` | |
| `git-config-schema#AC-3` | `integrations/specsmd/src/git/config/config.test.ts` :: `git-config-schema AC-3` | |
| `git-config-schema#AC-4` | `integrations/specsmd/src/git/config/config.test.ts` :: `git-config-schema AC-4` | |
| `git-config-schema#AC-5` | `integrations/specsmd/src/git/config/project-config.test.ts` :: `git-config-schema AC-5` | |
| `generate-hashed-ids#AC-1` | `integrations/specsmd/src/git/ids/ids.test.ts` :: `generate-hashed-ids AC-1` | |
| `generate-hashed-ids#AC-2` | `integrations/specsmd/src/git/ids/ids.test.ts` :: `generate-hashed-ids AC-2` | |
| `generate-hashed-ids#AC-3` | `integrations/specsmd/src/git/ids/ids.test.ts` :: `generate-hashed-ids AC-3` | |
| `generate-hashed-ids#AC-4` | `integrations/specsmd/src/git/ids/ids.test.ts` :: `generate-hashed-ids AC-4` | |
| `generate-hashed-ids#AC-5` | `integrations/specsmd/src/git/ids/ids.test.ts` :: `generate-hashed-ids AC-5` | |
| `check-id-uniqueness#AC-1` | `integrations/specsmd/src/git/ids/check.test.ts` :: `check-id-uniqueness AC-1` | |
| `check-id-uniqueness#AC-2` | `integrations/specsmd/src/git/ids/check.test.ts` :: `check-id-uniqueness AC-2` | |
| `check-id-uniqueness#AC-3` | `integrations/specsmd/src/git/ids/check.test.ts` :: `check-id-uniqueness AC-3` | |
| `check-id-uniqueness#AC-4` | `integrations/specsmd/src/git/ids/check.test.ts` :: `check-id-uniqueness AC-4` | |
| `check-id-uniqueness#AC-5` | `integrations/specsmd/src/git/ids/check.test.ts` :: `check-id-uniqueness AC-5` | |
| `check-id-uniqueness#EC-1` | `integrations/specsmd/src/git/ids/check.test.ts` :: `check-id-uniqueness EC-1` | |
| `build-and-validate-branch-names#AC-1` | `integrations/specsmd/src/git/rules/branch-names.test.ts` :: `build-and-validate-branch-names AC-1` | |
| `build-and-validate-branch-names#AC-2` | `integrations/specsmd/src/git/rules/branch-names.test.ts` :: `build-and-validate-branch-names AC-2` | |
| `build-and-validate-branch-names#AC-3` | `integrations/specsmd/src/git/rules/branch-names.test.ts` :: `build-and-validate-branch-names AC-3` | |
| `build-and-validate-branch-names#AC-4` | `integrations/specsmd/src/git/rules/branch-names.test.ts` :: `build-and-validate-branch-names AC-4` | |
| `build-and-validate-branch-names#AC-5` | `integrations/specsmd/src/git/rules/branch-names.test.ts` :: `build-and-validate-branch-names AC-5` | |
| `validate-commit-messages#AC-1` | `integrations/specsmd/src/git/rules/commit-message.test.ts` :: `validate-commit-messages AC-1` | |
| `validate-commit-messages#AC-2` | `integrations/specsmd/src/git/rules/commit-message.test.ts` :: `validate-commit-messages AC-2` | |
| `validate-commit-messages#AC-3` | `integrations/specsmd/src/git/rules/commit-message.test.ts` :: `validate-commit-messages AC-3` | |
| `validate-commit-messages#AC-4` | `integrations/specsmd/src/git/rules/commit-message.test.ts` :: `validate-commit-messages AC-4` | |
| `validate-commit-messages#AC-5` | `integrations/specsmd/src/git/rules/commit-message.test.ts` :: `validate-commit-messages AC-5` | |
| `validate-commit-messages#AC-6` | `integrations/specsmd/src/git/rules/commit-message.test.ts` :: `validate-commit-messages AC-6` | |
| `validate-commit-messages#AC-7` | `integrations/specsmd/src/git/rules/commit-message.test.ts` :: `validate-commit-messages AC-7` | |

Test names start with the criterion reference (`<story> AC-<n>` / `EC-<n>`); a criterion may get several tests. The
CLI tests run the spec in process (`runCli`) against temporary repositories from `src/shared/test-helpers.ts`; the
launcher test runs the built `dist` like `src/shared/launchers.test.ts`. `id check` tests use a bare local remote; the
fetch failure uses an unreachable remote path.

## Properties

- `generate-hashed-ids#AC-1`: For any valid slug, `newIntentId(slug)` SHALL return `<slug>-<8 lowercase hex>` and
  `parseIntentId` of the result SHALL return the same slug.
- `generate-hashed-ids#AC-2`: For any valid unit slug, bolt slug and intent id, `newBoltId` SHALL end with the intent
  hash and `boltSegment(boltId, intentId)` SHALL equal `<unit-slug>-<bolt-slug>`.
- `generate-hashed-ids#AC-3`: For any string that does not match `^[a-z0-9]+(-[a-z0-9]+)*$`, `validateSlug` SHALL
  reject it.
- `build-and-validate-branch-names#AC-1`, `#AC-2`: For any valid topic, stage and ids, `classifyBranchName` of
  `buildBranchName` SHALL return kind `work` with the same parts, and the intent hash SHALL occur exactly once, at the
  end.
- `build-and-validate-branch-names#AC-4`: For any ids whose built name exceeds `name_max_length`, `buildBranchName`
  SHALL refuse and SHALL never return a name longer than the limit.

Property tests use `fast-check` (already a dev dependency).

## Security Surface

- Entry points: CLI arguments (`--slug`, `--id`, `--intent`, `--unit`, `--kind`), `memory-bank/git.yaml`, intent
  directory names and `requirements.md` frontmatter, git ref names and `ls-tree` output.
- Trust boundaries: arguments and repository content are untrusted; ids are validated before any path join or git
  call, so `--intent ../../x` or an id with `/`, `..`, whitespace or a leading `-` never reaches the file system or git
  (path traversal, argument injection into git).
- Sinks: `git` subprocesses (argv only, `--` before ref/path arguments where git accepts it), file reads under
  `memory-bank/`, network through `git fetch --prune` of the configured remote, regular expressions from
  `commit.forbidden_patterns` (compiled once; invalid pattern → configuration error).
- Not applicable: no file writes in this bolt except the committed `memory-bank/git.yaml`.

## Loop Overrides

none

## Interpretations Recorded for CP-A

1. `id check` match rule: a branch name is split on `/` and `--`; an id is taken when a segment equals it. For a bolt
   id with hash, a work branch whose bolt segment equals `boltSegment(...)` and whose last segment equals the owning
   intent id also counts (the hash is not repeated in branch names). When both "taken" and a fetch failure occur,
   `taken` (exit 4) wins over `incomplete`.
2. A slug passed to `id new --kind intent` that itself ends with `-<8 hex>` is rejected, so a hashed id is never
   ambiguous with a legacy id.
3. Legacy intent: an intent id without the `-<8 hex>` suffix. The intent hash is read from the directory name and must
   equal the `intent` key of `requirements.md`; a mismatch is a refusal (exit 3).
4. Commit rules come from the `commit:` section of `git.yaml` (FR-21): subject `<type>(<scope>)[!]: <summary>` with
   `<type>` in `commit.types`; scope required or optional per `commit.scope`; body required per `commit.body_required`;
   no length rule of any kind; `language` and `style` are not validated.
5. `commit.forbidden_patterns` are JavaScript regular expressions matched case-sensitively against subject and body.
   Built-in defaults (code): `Co-[Aa]uthored-[Bb]y:` and `[Gg]enerated (with|by)` only, so attribution signatures are
   forbidden by default and no product name appears in source code or tests (`CLAUDE.md` section 1). The project file
   `memory-bank/git.yaml` adds the product-name patterns of A8. Tests use neutral names (for example `AcmeBot`).
6. Release topic names are `release/<major>.<minor>.<patch>`; hotfix names are `hotfix/<kebab-case>`.
7. JSON output follows `src/shared/cli.ts` (`schema`, `command`, `ok`, `exit_code`); command data is placed under
   `result`, refusals under `problems`.

## Prior Decisions

none (`memory-bank/standards/decision-index.md` does not exist)
