---
stage: plan
bolt: git-skill-wiring-skills-87d7fac1
created: 2026-10-11T01:15:00Z
---

# Plan - git-skill-wiring

## Objective

Replace the prose git instructions of the vendored inception, construction, operations and master skills and of
`bolt-complete.cjs` with the exact `aidlc-git` calls of the real command surface (FR-18, FR-21, R8), make
`master/project-init` ask for the commit rules and call `aidlc-git config init`, and settle the nine findings deferred
by bolt `git-skill-wiring-ordinal-cleanup-87d7fac1`. Covers stories `wire-inception-skills`,
`wire-construction-skills`, `wire-operations-and-master-skills`, `wire-project-init-commit-rules`. Every change of an
upstream-named file is recorded through the `aidlc-sync` patch set; `integrations/specsmd/src` is not changed.

## Criteria

### wire-inception-skills

- `wire-inception-skills#AC-1`: **Given** `intent-create`, **When** it is read, **Then** steps call `id new`, `id check`, `topic start`
- `wire-inception-skills#AC-2`: **Given** `requirements`, `units`, `story-create`, `bolt-plan`, **When** they are read, **Then** `id check` before ids and `aidlc-git commit` at each checkpoint
- `wire-inception-skills#AC-3`: **Given** `review`, **When** it is read, **Then** `integrate --stage inception` after approval
- `wire-inception-skills#AC-4`: **Given** the materialized files, **When** `aidlc-sync verify` and the wiring test run, **Then** pass
- Edge cases: `none`

### wire-construction-skills

- `wire-construction-skills#AC-1`: **Given** `bolt-start` step 6, 9, 10, **When** it is read, **Then** `bolt start`, `aidlc-git commit`, completion commit and `integrate --bolt`
- `wire-construction-skills#AC-2`: **Given** `bolt-complete.cjs` on a bolt with a `git:` block, **When** it completes, **Then** it calls the completion commit and `integrate --bolt` and reports their exit codes
- `wire-construction-skills#AC-3`: **Given** `bolt-replan` splitting or renaming a bolt that has a recorded branch, **When** it is read, **Then** explicit steps: keep the old bolt branch until integrated or abandoned with confirmation; new ids through `id new` / `id check`
- Edge cases: `none`

### wire-operations-and-master-skills

- `wire-operations-and-master-skills#AC-1`: **Given** `operations/build`, **When** it is read, **Then** `stage start --stage operations` and the version tag from `release`
- `wire-operations-and-master-skills#AC-2`: **Given** `master/analyze-context`, `route-request`, **When** they are read, **Then** they read `git:` blocks or `aidlc-git status --json` to report where work lives
- Edge cases: `none`

### wire-project-init-commit-rules

- `wire-project-init-commit-rules#AC-1`: **Given** the patched `project-init` skill, **When** it is read, **Then** it has a step that asks for convention, types, scope, body_required, forbidden_patterns, language and style, showing each default
- `wire-project-init-commit-rules#AC-2`: **Given** the same step, **When** it is read, **Then** it names the exact `aidlc-git config init` call with the chosen options and states that an existing `git.yaml` is kept
- `wire-project-init-commit-rules#AC-3`: **Given** the commit steps of inception and construction skills, **When** they are read, **Then** they instruct to read `git diff --cached` before writing the summary and to follow `commit.style` and `commit.language`
- `wire-project-init-commit-rules#AC-4`: **Given** the materialized files, **When** `aidlc-sync verify` and the wiring test run, **Then** pass
- Edge cases: `none`

### carry-over-findings

Not a story: the nine findings that bolt `git-skill-wiring-ordinal-cleanup-87d7fac1` deferred to this bolt
(`verification/findings.json` of that bolt). The two findings that needed a decision are settled by the standing
delegation: `f-0c05f9ac9848` is fixed in this bolt (`CLAUDE.md` is an owned path), `f-db342c0b9936` takes reading B
(no counter-derived story id example).

- `carry-over-findings#AC-1` (`f-0c05f9ac9848`): **Given** `CLAUDE.md` section 3, **When** it is read, **Then** the work branch pattern is `<type>/<name>--<stage>[--<bolt-segment>]--<intent-id>` with `<bolt-segment>` = bolt id without the intent hash, the hash appears once at the end, and the examples use hashed intent ids
- `carry-over-findings#AC-2` (`f-db342c0b9936`): **Given** `skills/inception/story-create.md`, **When** it is read, **Then** no story id example derived from a counter (`AUTH-001`, `AUTH-002`) remains; story ids are `{story-slug}`
- `carry-over-findings#AC-3` (`f-4d2b073fd134`): **Given** `artifact-validator.cjs --fix` on a file or folder whose name is rejected by the naming rules, **When** it runs, **Then** it does not write that name into the frontmatter `id`
- `carry-over-findings#AC-4` (`f-c432036b6ab4`): **Given** `artifact-validator.cjs --fix` on a memory bank that still has errors it cannot fix (ordinal names, `bolt.story-exists`, `bolt.unit-exists`), **When** it finishes, **Then** the exit code is non-zero
- `carry-over-findings#AC-5` (`f-cca4a635d53e`): **Given** `bolt-complete.cjs` on a bolt with a story file that cannot be found, **When** it runs, **Then** it exits 1 before writing `bolt.md`, so the bolt stays `in-progress` and a rerun is possible
- `carry-over-findings#AC-6` (`f-8081a828b0d7`): **Given** the worked examples of `bolt-template.md` and `bolt-replan.md`, **When** they are read, **Then** bolt ids and intent ids in them follow the format lines of the same files (`{unit-slug}-{bolt-slug}-{intent-hash}`)
- `carry-over-findings#AC-7` (`f-05ad158622f0`): **Given** the skills and `CLAUDE.md` section 4 that instruct an id check, **When** they are read, **Then** they show the full call per kind with its required options
- `carry-over-findings#AC-8` (`f-d9ebf548c8d6`): **Given** `bolt-complete.cjs .` or `..` or any id that is not a kebab-case slug, **When** it runs, **Then** it exits non-zero before building a path
- `carry-over-findings#AC-9` (`f-df3eb13b3dc1`): **Given** `bolt-plan.md` step 2, **When** it is read, **Then** it still tells to check `requires_bolts` and `enables_bolts` of existing bolts for the id, besides `aidlc-git id check`

## Scope

Profile: `ts`

- `production_globs`: `vendor/specsmd/patches/**`, `vendor/specsmd/UPSTREAM.yaml`, `.specsmd/aidlc/**`, `CLAUDE.md` (bolt override in `bolt.md`)
- `test_globs`: profile defaults; new tests in `integrations/specsmd/test/vendored-git-wiring*.test.ts`
- `stub_files`: none. The tests read materialized files and run the vendored scripts as subprocesses; nothing compiles against a stub.
- Public interfaces touched: text contracts of the skills named in the criteria; `bolt-complete.cjs <bolt-id> [--summary <text>]` (exit codes, console report of the two `aidlc-git` calls); `artifact-validator.cjs [--fix]` (exit codes).

Pinned wording that the tests and the implementation share (the real command surface of `aidlc-git --help`):

- Shared commit instruction (inception checkpoints, bolt-start step 9): stage the artifacts of the stage with `git add`, read `git diff --cached`, write the summary from the diff following `commit.style` and `commit.language` of `memory-bank/git.yaml`, then call `aidlc-git commit`.
- Id calls: `aidlc-git id new --kind intent --slug <intent-slug>`; `aidlc-git id new --kind bolt --slug <bolt-slug> --unit <unit-slug> --intent <intent-id>`; `aidlc-git id check --kind intent --id <intent-id>`; `aidlc-git id check --kind unit --id <unit-slug> --intent <intent-id>`; `aidlc-git id check --kind story --id <story-slug> --intent <intent-id> --unit <unit-slug>`; `aidlc-git id check --kind bolt --id <bolt-id> --intent <intent-id>`.
- `intent-create`: `id new` and `id check` before `aidlc-git topic start --type <feature|fix|hotfix> --name <topic-name> --intent <intent-id>`; artifacts are created in the inception worktree that `topic start` prints, and the `git:` block of `requirements.md` is kept.
- Inception commits: `aidlc-git commit --intent <intent-id> --stage inception --summary "<summary>"` at Checkpoint 2 (`requirements`), Checkpoint 3 preparation (`units`, `story-create`, `bolt-plan`) and before `review` integrates; `review` after Checkpoint 4: `aidlc-git integrate --intent <intent-id> --stage inception --summary "<summary>"`.
- `bolt-start`: step 6 `aidlc-git bolt start <bolt-id>` (work continues in the printed worktree); step 9 `aidlc-git commit --intent <intent-id> --bolt <bolt-id> --stage <stage-name> --summary "<summary>"`; step 10 states that `bolt-complete.cjs` runs `aidlc-git commit --intent <intent-id> --bolt <bolt-id> --stage complete --summary "<summary>"` and `aidlc-git integrate --intent <intent-id> --bolt <bolt-id> --summary "<summary>"`, reports both exit codes, and skips both for a bolt without a `git:` block.
- `bolt-complete.cjs`: runs the two calls only when `bolt.md` has a `git:` block with `branch`; executable from `AIDLC_GIT_BIN` (default `aidlc-git`), argv-only (`spawnSync` without a shell); prints `aidlc-git commit exit <n>` and `aidlc-git integrate exit <n>`; a non-zero exit of either call makes the script exit 1 after the status updates; default summary text is technical and names the bolt id.
- `bolt-replan` split or rename: new ids through `aidlc-git id new --kind bolt ...` and `aidlc-git id check --kind bolt ...`; an old bolt with a recorded `git.branch` keeps its branch until it is integrated or abandoned with explicit human confirmation; the branch is never deleted or renamed by the skill.
- `operations/build`: `aidlc-git stage start --intent <intent-id> --stage operations` before the build; the version tag comes from `aidlc-git release start --version <semver>` / `aidlc-git release finish --version <semver>`, not from `v{version}-{commit}`.
- `master/route-request`, `master/analyze-context`: read the `git:` blocks of `requirements.md` and `bolt.md` or run `aidlc-git status --json` (optionally `--intent <intent-id>`) to report topic branch, stage branches, bolt branches, worktrees and merge state.
- `master/project-init`: a step "Commit rules" lists convention (`conventional-commits`, the only value), types, scope, body_required, forbidden_patterns, language and style with each default, then calls `aidlc-git config init [--commit-type <type>]... [--scope required|optional] [--body-required] [--forbidden-pattern <regex>]... [--language en|ru|any] [--style "<text>"]`, and states that an existing `memory-bank/git.yaml` is kept (the command exits 3 and changes nothing). Defaults shown are those of the CLI: all 12 types of A7, `required`, no body requirement, `Co-[Aa]uthored-[Bb]y:` and `[Gg]enerated (with|by)`, `en`, the `CLAUDE.md` section 2 text.
- patch id `git-workflow-wiring` (new, appended to `UPSTREAM.yaml`; `aidlc-sync verify` exit 0); `CLAUDE.md` is not vendored and is outside the patch.

## Planned Traceability

| Criterion | Planned tests | Notes |
|-----------|---------------|-------|
| `wire-inception-skills#AC-1` | `integrations/specsmd/test/vendored-git-wiring-inception.test.ts` :: intent-create calls id new, id check and topic start in that order | skill text, order of the three calls |
| `wire-inception-skills#AC-2` | `integrations/specsmd/test/vendored-git-wiring-inception.test.ts` :: requirements, units, story-create and bolt-plan check ids and commit at their checkpoints | one test per skill |
| `wire-inception-skills#AC-3` | `integrations/specsmd/test/vendored-git-wiring-inception.test.ts` :: review integrates the inception stage after Checkpoint 4 | integrate call after the Checkpoint 4 text |
| `wire-inception-skills#AC-4` | `integrations/specsmd/test/vendored-git-wiring-inception.test.ts` :: patch git-workflow-wiring is listed and aidlc-sync verify exits 0 | runs `bin/aidlc-sync verify` |
| `wire-construction-skills#AC-1` | `integrations/specsmd/test/vendored-git-wiring-construction.test.ts` :: bolt-start step 6, 9 and 10 name the aidlc-git calls | steps located by heading |
| `wire-construction-skills#AC-2` | `integrations/specsmd/test/vendored-git-wiring-construction.test.ts` :: bolt-complete runs the completion commit and integrate and reports their exit codes | temporary memory bank, fake `aidlc-git` through `AIDLC_GIT_BIN` records argv; two more tests: no `git:` block skips both calls, a failing call gives exit 1 |
| `wire-construction-skills#AC-3` | `integrations/specsmd/test/vendored-git-wiring-construction.test.ts` :: bolt-replan keeps the branch of a split or renamed bolt and takes new ids from id new and id check | skill text |
| `wire-operations-and-master-skills#AC-1` | `integrations/specsmd/test/vendored-git-wiring-ops-master.test.ts` :: build starts the operations stage and takes the version tag from release | skill text; old tag format absent |
| `wire-operations-and-master-skills#AC-2` | `integrations/specsmd/test/vendored-git-wiring-ops-master.test.ts` :: analyze-context and route-request read git blocks or aidlc-git status --json | one test per skill |
| `wire-project-init-commit-rules#AC-1` | `integrations/specsmd/test/vendored-git-wiring-project-init.test.ts` :: project-init asks for the seven commit rules and shows each default | defaults compared with the CLI defaults printed by `config init` in a temporary repository |
| `wire-project-init-commit-rules#AC-2` | `integrations/specsmd/test/vendored-git-wiring-project-init.test.ts` :: project-init names the config init call and keeps an existing git.yaml | skill text; the options named by the skill are all accepted by the real CLI |
| `wire-project-init-commit-rules#AC-3` | `integrations/specsmd/test/vendored-git-wiring-project-init.test.ts` :: commit steps of inception and construction skills read git diff --cached and follow commit.style and commit.language | requirements, units, story-create, bolt-plan, bolt-start |
| `wire-project-init-commit-rules#AC-4` | `integrations/specsmd/test/vendored-git-wiring-project-init.test.ts` :: aidlc-sync verify passes with the wiring patch | runs `bin/aidlc-sync verify` |
| `carry-over-findings#AC-1` | `integrations/specsmd/test/vendored-git-wiring-carry-over.test.ts` :: CLAUDE.md section 3 builds work branches with one trailing intent id | section extracted by heading |
| `carry-over-findings#AC-2` | `integrations/specsmd/test/vendored-git-wiring-carry-over.test.ts` :: story-create shows no counter-derived story id | pattern `[A-Z]{2,}-\d{3}` |
| `carry-over-findings#AC-3` | `integrations/specsmd/test/vendored-git-wiring-carry-over.test.ts` :: artifact-validator --fix does not write a rejected name into the id | temporary memory bank |
| `carry-over-findings#AC-4` | `integrations/specsmd/test/vendored-git-wiring-carry-over.test.ts` :: artifact-validator --fix exits non-zero while unfixable errors remain | temporary memory bank |
| `carry-over-findings#AC-5` | `integrations/specsmd/test/vendored-git-wiring-carry-over.test.ts` :: bolt-complete writes nothing when a story file is missing | temporary memory bank, hash of `bolt.md` unchanged |
| `carry-over-findings#AC-6` | `integrations/specsmd/test/vendored-git-wiring-carry-over.test.ts` :: worked examples of bolt-template and bolt-replan use hashed bolt ids | pattern on example ids |
| `carry-over-findings#AC-7` | `integrations/specsmd/test/vendored-git-wiring-carry-over.test.ts` :: id check calls show kind and id options | intent-create, bolt-plan, units, story-create, CLAUDE.md section 4 |
| `carry-over-findings#AC-8` | `integrations/specsmd/test/vendored-git-wiring-carry-over.test.ts` :: bolt-complete rejects dot-only and non-slug bolt ids | ids `.`, `..`, `Bad_Id` |
| `carry-over-findings#AC-9` | `integrations/specsmd/test/vendored-git-wiring-carry-over.test.ts` :: bolt-plan keeps the requires_bolts and enables_bolts check | skill text |

Criteria that pass before any change cannot be planned tests (red gate); none is expected here. If the red gate shows
one, it is marked `manual` and an unplanned regression test covers it, as in the previous bolt.

## Properties

- `carry-over-findings#AC-8`: For any bolt id that is not a kebab-case slug (`^[a-z0-9]+(?:-[a-z0-9]+)*$`), `bolt-complete.cjs` SHALL exit non-zero before it reads or writes a file.
- `carry-over-findings#AC-4`: For any memory bank with at least one error that is not fixable, `artifact-validator.cjs --fix` SHALL exit non-zero.

## Security Surface

- Entry points: `argv` of `bolt-complete.cjs` (bolt id, `--summary` text), `AIDLC_GIT_BIN` environment variable, folder and file names read by `artifact-validator.cjs`, the `git:` block and `intent` of `bolt.md` (values passed to `aidlc-git`).
- Trust boundaries: bolt id and `intent` from files are passed to a subprocess; the summary text is a command argument.
- Sinks: `spawnSync` of the `aidlc-git` executable (argv-only, no shell, no string concatenation into a command line), file writes under `memory-bank/`, console output.
- Not applicable: no network access in the changed code; the skills are text.

## Loop Overrides

| Key | Value | Reason |
|-----|-------|--------|
| `thresholds.changed_line_coverage` | 0 | Production files are markdown, yaml, patches and vendored scripts outside `integrations/specsmd/src/`; line coverage of TypeScript does not apply (set in `bolt.md`) |
| `production_globs` | patches, `UPSTREAM.yaml`, `.specsmd/aidlc/**`, `CLAUDE.md` | The deliverables are not under `src/` (set in `bolt.md`) |

## Prior Decisions

`memory-bank/standards/decision-index.md` is not present: none.
