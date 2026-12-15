# Configuration reference

[Русский](../../ru/verification/configuration.md)

## 1. Purpose

This reference lists everything that configures or drives the verified construction loop: every key of
`memory-bank/verification.yaml` with its default, the per-bolt overrides in `bolt.md`, every `aidlc-gate` command with
its options and exit codes, the hook wiring and hook rules, and troubleshooting for deny messages, the fail-closed
behavior and a missing build. The loop itself is described in [Verified construction loop](loop.md), the roles in
[Verifier and worker roles](roles.md).

## 2. Files

| File | Owner | Content |
|------|-------|---------|
| `memory-bank/verification.yaml` | project | Verification configuration, schema `aidlc-verification/v1` |
| `bolt.md`, key `verification:` | bolt | Optional per-bolt overrides, merged at `aidlc-gate init` |
| `memory-bank/bolts/<bolt-id>/verification/state.json` | `aidlc-gate` | Loop state with the resolved configuration snapshot |
| `.claude/settings.json` | project | Hook wiring of `aidlc-hook` |
| `integrations/specsmd/bin/aidlc-gate`, `integrations/specsmd/bin/aidlc-hook` | project | POSIX `sh` launchers; they run `integrations/specsmd/dist/bin/*.js` |
| `integrations/specsmd/src/schema/verification-config.schema.json` | project | JSON Schema of the configuration file |

The configuration is validated when `aidlc-gate init` runs; an invalid file, an unknown profile or a missing tool
command exits with code `5`.

## 3. memory-bank/verification.yaml

### 3.1 Top-level keys

| Key | Type | Default | Effect |
|-----|------|---------|--------|
| `schema` | string | required | Must be `aidlc-verification/v1` |
| `default_profile` | string | none | Profile used when no profile or more than one profile is detected; must name a key of `profiles` |
| `profiles` | mapping | required | Named profiles (section 3.2); this project defines `ts` and `go` |
| `thresholds` | mapping | see 3.4 | Coverage and stability thresholds of the green gate |
| `mutation` | mapping | `mode: advisory` | Mutation step of the green gate |
| `loop` | mapping | see 3.4 | Attempt, round and parallelism limits |
| `blocking` | mapping | see 3.4 | Which confirmed findings are load-bearing by severity and confidence |
| `checkpoints` | mapping | `implement: auto` | Whether a human approves after the first green gate |
| `exclusions` | list | `[]` | Hard exclusions applied by `aidlc-gate ingest` |
| `timeouts` | mapping | `command_ms: 120000` | Timeout of the gate command steps; read at every gate run, see 3.7 |

Profile selection at `init`: the `profile` of the bolt override when given; otherwise the single profile whose `detect`
files all exist; otherwise `default_profile`; otherwise exit code `5` with the message
`no profile detected and no default_profile is set; set default_profile in memory-bank/verification.yaml`. In this
repository both profiles are detected: `ts` by `integrations/specsmd/package.json` and `go` by the root `go.mod`.
Because more than one profile matches, `default_profile: ts` applies unless the bolt explicitly selects a profile.

### 3.2 Profile keys

| Key | Required | Default | Content |
|-----|----------|---------|---------|
| `detect` | no | `[]` | Files whose presence selects the profile |
| `production_globs` | yes | none | Production code; written only in `implementing` (and `stub_files` in test phases) |
| `test_globs` | yes | none | Test files and fixtures; written only in `test-authoring` and `extending-tests`; hashed by the lock |
| `commands` | yes | none | Argument arrays (section 3.3) |
| `report_format` | yes | none | `vitest-json` or `go-test-json` |
| `coverage_format` | yes | none | `lcov` or `go-coverprofile` |
| `mutation_format` | no | `mutation-testing-json` | Report format of the mutation command |
| `sentinel` | yes | none | Error name accepted by the red gate as `not-implemented` (`NotImplementedError`, `ErrNotImplemented`) |
| `assertion_patterns` | no | `assert.`, `require.`, `t.Error`, `t.Fatal`, `expect(` | Substrings counted as assertions by the lock |
| `skip_patterns` | no | `t.Skip`, `.skip(`, `.only(`, `.todo(`, `xit(`, `.skipIf(`, `.runIf(` | Substrings counted as skip markers by the lock, matched on a compact code view (see below) |

`assertion_patterns` and `skip_patterns` are literal substrings counted in the code of a test file with comments and
string contents blanked. Skip markers are counted on a compact view of that code from which whitespace before `.` and
`(` and after `.` is removed, so `it.skipIf (x)`, `it.skipIf/**/(x)` and `it . skipIf(x)` all count as `.skipIf(`. A
project pattern that itself contains a blank before `(` or around `.` therefore never matches; write patterns without
blanks.

### 3.3 Commands

Commands are argument arrays, never shell lines; `null` disables a step. Only `test` is required.

| Command | Used by | Placeholders |
|---------|---------|--------------|
| `build` | green gate step `build` | none |
| `typecheck` | green gate step `typecheck` | none |
| `lint` | green gate step `lint` | none |
| `test` | green gate full suite; red gate when `test_selected` is `null` | `{out}` report file |
| `test_selected` | red gate, stability re-runs | `{out}`, `{regex}` test name pattern, `{packages}` Go packages (whole argument only) |
| `coverage` | green gate step `coverage` | `{dir}` or `{out}` |
| `mutation` | green gate step `mutation` | `{out}`; the changed files are passed in `AIDLC_CHANGED_FILES` (one path per line) |
| `list` | `aidlc-gate lock`: test names of the lock without running tests ([loop, 7.1](loop.md#test-names-of-the-lock)); optional, absent equals `null` | `{out}` list file |

The `ts` profile of this repository:

```yaml
ts:
  detect: [integrations/specsmd/package.json]
  production_globs: ["integrations/specsmd/src/**/*.ts"]
  test_globs:
    - "integrations/specsmd/**/*.test.ts"
    - "integrations/specsmd/testdata/**"
    - "integrations/specsmd/**/test-helpers.*"
    - "integrations/specsmd/test/**"
    - "integrations/specsmd/vitest.config.*"
  commands:
    build: [npm, run, build, -w, integrations/specsmd]
    typecheck: [npm, run, typecheck, -w, integrations/specsmd]
    lint: [npm, run, lint, -w, integrations/specsmd]
    test: [npx, vitest, run, --reporter=json, "--outputFile={out}"]
    test_selected: [npx, vitest, run, --reporter=json, "--outputFile={out}", -t, "{regex}"]
    coverage: [npx, vitest, run, --coverage, --coverage.reporter=lcov, "--coverage.reportsDirectory={dir}"]
    mutation: null
    list: [npx, vitest, list, "--json={out}"]
  report_format: vitest-json
  coverage_format: lcov
  sentinel: NotImplementedError
```

`commands.list` per profile:

| Profile | `commands.list` | Names of the lock |
|---------|-----------------|-------------------|
| `ts` | `[npx, vitest, list, "--json={out}"]` | the names `vitest list` reports for every test file it loads, without running tests; files it does not list are scanned statically |
| `go` | `null` | `go test -list` reports top-level tests only, so the profile has no list command: names come from the static scan, and subtests with a dynamic `t.Run` name come from a `go test -json` run of `test_selected` ([loop, 7.1](loop.md#test-names-of-the-lock)) |

The list command is run from the repository root, once per `aidlc-gate lock`, as an argument array with the command
timeout of section 3.7. It must exit `0` and write a JSON array of entries with string `name` and `file` to `{out}`;
entries whose file lies outside the repository are dropped. Only the `vitest-json` report format supports it. A
missing tool, a non-zero exit, a timeout, a missing or invalid output file do not abort the lock: every file is
scanned statically and the lock prints a warning with the reason. The `ts` command relies on the root
`vitest.config.ts` of the repository.

Test support files (helpers, harnesses) and the configuration of the test runner belong to `test_globs`: they decide
what the tests prove, so they are written only in the test phases and are hashed by the lock together with the tests.

### 3.4 Thresholds, mutation, loop, blocking, checkpoints

| Key | Default | Effect |
|-----|---------|--------|
| `thresholds.changed_line_coverage` | `0.8` | Minimum coverage of added and changed production lines since `base_commit` |
| `thresholds.changed_branch_coverage` | `0.75` | Minimum branch coverage of those lines where the format has branches |
| `thresholds.stability_runs` | `3` | Re-runs of tests added or changed in the bolt; any flip fails the gate |
| `mutation.mode` | `advisory` | `off` skips the step; `advisory` lists surviving mutants under `gate_advisory`; `gate` fails the gate on survivors |
| `loop.max_fix_passes` | `1` | Fix passes (`aidlc-gate fix-pass`) after a CP-C `fix` decision; every bolt runs one review round. Replaces the removed `loop.max_rounds` and `loop.max_extra_rounds`, which fail with a named error |
| `loop.max_red_attempts` | `3` | Red gate attempts per round before escalation |
| `loop.max_green_attempts` | `3` | Green gate attempts per round before escalation |
| `loop.max_fix_attempts` | `2` | Fix attempts per finding before decision `no-progress` |
| `loop.max_parallel_refuters` | `4` | Refuter runs started at the same time; `max_parallel_refuters` of `memory-bank/execution.yaml` wins over the bolt override, which wins over this file; `aidlc-gate` prints the effective value with its source and a warning for each conflict |
| `loop.refuter_votes.default` | `1` | Verdicts per finding |
| `loop.refuter_votes.security_high` | `3` | Verdicts (lenses) per security finding of severity `high` or `critical` |
| `blocking.severities` | `[critical, high]` | Severities that make a confirmed finding load-bearing |
| `blocking.min_confidence` | `0.7` | Minimum confidence of such a finding |
| `checkpoints.implement` | `auto` | `human`: the first green pass enters `awaiting-human` and waits for `resume` |

This repository sets `changed_line_coverage` and `changed_branch_coverage` to `0.2` in `memory-bank/verification.yaml`;
the value applies to bolts initialized after the change, because `aidlc-gate init` snapshots the thresholds.

Answers of the inception review that shaped these defaults: mutation testing is advisory; `max_fix_attempts` 2 (the
round limits of that answer were replaced by the single review round); hidden holdout tests are off; stage 3 is
validated automatically on a green gate. `aidlc-gate init` writes `loop.rule_version: 2` into the snapshot of a new
bolt; `rule_version` is not a configuration key and fails with a named error, and a snapshot without it (written
before the single review round) keeps its round limits.

### 3.5 Exclusions

| Field | Content |
|-------|---------|
| `id` | Rule id, recorded as `excluded:<id>` in `suppressed` of the ledger |
| `role` | Role the rule applies to (`security`, `functional`, `edge-case`); all roles when absent |
| `category` | Regular expression over the finding category |
| `claim` | Regular expression over the finding claim |

This project defines `{ id: dos-volume, role: security, category: "^(dos|rate-limit)" }`.

<a id="trust-model-of-commands"></a>

### 3.6 Trust model of commands

Every command in `memory-bank/verification.yaml` (`build`, `typecheck`, `lint`, `test`, `test_selected`, `coverage`,
`mutation`, `list`) and every command set by the `verification:` overrides of a `bolt.md` is trusted repository input.
`aidlc-gate` runs these commands with the rights of the user who starts it, without a sandbox. Commands are argument
arrays and are not passed to a shell, which prevents quoting mistakes but does not limit what the started program does.

Review guidance:

- Review a change to `memory-bank/verification.yaml` or to the `verification:` key of a `bolt.md` like a change to
  executable code: it decides which programs run on the next `aidlc-gate init`, `red`, `lock`, `green` or `checkpoint tests`.
- Read these files before running `aidlc-gate` in a repository or branch that you did not author.
- Keep commands to tools that the project already uses; avoid commands that download or install software, and avoid
  absolute paths to programs outside the repository.
- Treat a change of `test_globs` or `production_globs` in the same way: it changes which files the loop protects.

### 3.7 Command timeout

`timeouts.command_ms` is the timeout in milliseconds of every command step that `aidlc-gate red` and
`aidlc-gate green` run (build, typecheck, lint, test, stability, coverage, mutation), and of the commands that
`aidlc-gate lock` runs to obtain test names (`list`, and `test_selected` for Go subtests). It is an execution environment
setting, not a verification rule: the gate reads it at every run and does not store it in the configuration snapshot
taken at `init`, so a change applies to running loops.

| Source | Precedence |
|--------|------------|
| Environment variable `AIDLC_GATE_COMMAND_TIMEOUT_MS` | 1 (highest) |
| `verification.timeouts.command_ms` in `bolt.md` | 2 |
| `timeouts.command_ms` in `memory-bank/verification.yaml` | 3 |
| Built-in default `120000` | 4 |

A value that is not a positive integer is a configuration error (exit code `5`) naming the key or the variable. This
repository sets `600000`, because the full test suite takes longer than 120 s on a loaded machine; a step that exceeds
the timeout fails with `test command timed out` (or the name of the step).

## 4. Bolt overrides

Optional `verification:` frontmatter in `bolt.md` overrides the project configuration for one bolt. It is merged at
`aidlc-gate init --bolt <id>` and snapshotted in `verification/state.json`; later edits of `bolt.md` do not change a
running loop. Give a reason for each override in `vc-01-plan.md`. Commands set here are trusted repository input as
well, see [3.6](#trust-model-of-commands).

| Key | Effect |
|-----|--------|
| `profile` | Profile name from `profiles` |
| `production_globs`, `test_globs` | Replace the globs of the selected profile |
| `stub_files` | Production files the test author may write in test phases |
| `loop`, `thresholds`, `mutation`, `blocking`, `checkpoints`, `profiles`, `exclusions` | Deep-merged over the project sections |
| `timeouts.command_ms` | Timeout of the gate command steps for this bolt; read at every gate run (3.7) |
| `max_fix_passes`, `max_red_attempts`, `max_green_attempts`, `max_fix_attempts`, `max_parallel_refuters`, `refuter_votes` | Shorthand for the same key under `loop` |
| `changed_line_coverage`, `changed_branch_coverage`, `stability_runs` | Shorthand for the same key under `thresholds` |

Any other key fails `init` with `override: unknown key "<key>"` (exit code `5`). The removed `max_rounds` and
`max_extra_rounds` (under `loop` or as shorthand) and `rule_version` fail with a named error; a top-level `review` key
in `bolt.md` fails with a named error that tells to delete it, because every bolt gets one review round.

```yaml
verification:
  profile: ts
  max_fix_passes: 1
  stub_files: ["integrations/specsmd/src/index/chunker.ts"]
  checkpoints: { implement: human }
  thresholds: { changed_line_coverage: 0.9 }
```

## 5. aidlc-gate

### 5.1 Invocation

```text
integrations/specsmd/bin/aidlc-gate <command> [options]

Global options:
  --json               Print a JSON result object on stdout
  --log-level <level>  Log level on stderr (default warn)
  -h, --help           Show help
```

- Results go to stdout (with `--json` a single object of schema `aidlc-gate-result/v1` with `command`, `bolt`, `ok`,
  `exit_code`, `phase`, `reasons`, `next`, `artifacts`); logs go to stderr. Log levels: `debug`, `info`, `warn`,
  `error`; the level comes from `--log-level`, then `AIDLC_LOG_LEVEL`, then `warn`.
- Every command validates the bolt id as a kebab-case slug and works only for bolts with
  `type: tdd-verified-construction-bolt`; other types exit `2` (`complete-check` returns `0` with `applicable: false`).
- Writes are atomic (temporary file and rename) and serialized by `verification/.lock`. A command waits for the lock up
  to `AIDLC_GATE_LOCK_TIMEOUT_MS` milliseconds (default 10000), then exits `1` with
  `lock <path> is held by pid <pid>; gave up after <ms> ms`. Red and green gates hold the lock while the tests run. A
  stale lock (dead process) is removed automatically.

### 5.2 Commands

| Command | Options | Allowed in phase | Effect |
|---------|---------|------------------|--------|
| `aidlc-gate init` | `--bolt <id>`, `--reinit` | no state yet; `--reinit` only in `aborted` | Creates `verification/`, `state.json` (`planning`, `base_commit`, configuration snapshot); `--reinit` keeps the old directory as `verification.aborted-<timestamp>/` |
| `aidlc-gate status` | `--bolt <id>` | any | Phase, round, attempts, escalation and the next command |
| `aidlc-gate phase` | `--bolt <id>`, `--set <phase>` | transitions without an owning command | `planning -> test-authoring` (after CP-A), `deciding -> extending-tests` and `extending-tests -> reporting` (only when the extension is stalled, loop guide section 15); other transitions exit `2` naming the owning command; the current phase is a no-op |
| `aidlc-gate stub-files` | `--bolt <id>`, `--files <path>[,<path>...]` | `planning`; `test-authoring` before the red gate | Replaces `verification.stub_files` of the snapshot; exit `2` after red or in another phase |
| `aidlc-gate checkpoint` | `--bolt <id>`, `--name <plan\|tests\|report>`, `--approved-by <name>` or `--recommendation` (plan, tests), optional `--reject` with `--reason <text>` | `planning`, `locking`, `reporting` | Records CP-A, CP-B (sets `implementing`) or CP-C; with `--reject` records a rejection (CP-B: back to `test-authoring`, see loop guide section 12) |
| `aidlc-gate red` | `--bolt <id>`, `--findings` | `test-authoring`; `extending-tests` with `--findings` | Red gate; writes `gates/red-<round>-<attempt>.json` |
| `aidlc-gate lock` | `--bolt <id>` | `locking` (after a red pass), `extending-tests` | Epoch 1, extension or amendment of `test-lock.json`; extension and amendment set `implementing`; the result has `warnings` (also printed as `warning:` lines) and `names_sources` (count of locked files per name source) |
| `aidlc-gate green` | `--bolt <id>` | `implementing` | Green gate; writes `gates/green-<round>-<attempt>.json`; pass sets `verifying`, or in the fix pass re-checks the selected findings and sets `reporting` in the same round |
| `aidlc-gate conflict` | `--bolt <id>`, `--test <test-id>`, `--ref <criterion>`, `--reason <text>` | `implementing` | Records a spec/test conflict in `conflicts.json`; sets `awaiting-human` |
| `aidlc-gate conflict resolve` | `--bolt <id>`, `--conflict <c-id>`, `--as <test-wrong\|spec-wrong\|implementation-wrong>`, `--approved-by <name>` or `--recommendation` (test-wrong, implementation-wrong) | `awaiting-human` | `test-wrong`: `extending-tests` with an amendment right; `spec-wrong`: abort, next step `bolt-replan`; `implementation-wrong`: `implementing` |
| `aidlc-gate expect` | `--bolt <id>`, `--round <n>`, `--role <security\|functional\|edge-case\|refuter>`, `--agent-id <id>`, `--finding <f-id>`, `--lens <independent\|reachability\|impact\|defenses>` | `verifying`, `triaging` | Registers the output path a role run must write (`pending_outputs`); `--finding` and `--lens` for the refuter |
| `aidlc-gate ingest` | `--bolt <id>`, `--round <n>`, `--failed-role <security\|functional\|edge-case>` (repeatable) | `verifying` | Validates the three reports, updates the ledger, marks FIXED findings; sets `triaging` |
| `aidlc-gate triage-plan` | `--bolt <id>` | `triaging` | Lists finding, lens and verdict path for each verdict to write |
| `aidlc-gate tally` | `--bolt <id>`, `--round <n>` | `triaging` | Counts the verdicts, updates the ledger; sets `deciding` |
| `aidlc-gate decide` | `--bolt <id>` | `deciding`; read-only in `awaiting-human` | Termination table of the snapshot: `done` (`single-round`) or `escalate` for `rule_version: 2`; sets `reporting` or `awaiting-human` (a legacy snapshot may also set `extending-tests`) |
| `aidlc-gate escalate` | `--bolt <id>`, `--reason <text>` | any phase except `awaiting-human`, `complete`, `aborted` | Hands the loop to a human: `awaiting-human` |
| `aidlc-gate resume` | `--bolt <id>`, `--approved-by <name>` or `--recommendation`, `--extra-round` and `--fix` (legacy snapshot only) | `awaiting-human`; `reporting` with `--extra-round` | Returns to the phase recorded in the escalation; `--extra-round` and `--fix` are refused for the single review round (exit `2`, naming `aidlc-gate fix-pass`) and add one round to a legacy snapshot |
| `aidlc-gate fix-pass` | `--bolt <id>`, `--finding <f-id>[,<f-id>...]`, `--approved-by <name>` | `reporting` (`rule_version: 2`) | The single fix pass of a CP-C `fix` decision, at most `loop.max_fix_passes`; every id is an OPEN confirmed `high`/`critical` security finding or load-bearing `ac-not-met` finding; records `selected_for_fix`, `fix_passes_used` and sets `extending-tests` |
| `aidlc-gate budget` | `--bolt <id>`, `--add-rounds <n>`, `--add-extra-rounds <m>`, `--reason <text>`, `--approved-by <name>` | any phase except `complete`, `aborted` | Raises the round limits of a legacy snapshot; refused for the single review round (exit `2`) |
| `aidlc-gate finding accept` | `--bolt <id>`, `--finding <f-id>`, `--kind <accepted\|deferred>`, `--rationale <text>`, `--approved-by <name>`, `--follow-up <text>`, `--force-critical` | `awaiting-human`, `reporting` | Sets an OPEN finding ACCEPTED (`accepted` or `deferred` with a follow-up); a `critical` finding needs `--force-critical` |
| `aidlc-gate render` | `--bolt <id>` | any | Writes `review-findings.md` from the ledger |
| `aidlc-gate report` | `--bolt <id>` | any | Data for `vc-04-verification-report.md`: rounds, gate results, findings by status, lock epochs and amendments, `gate_advisory` |
| `aidlc-gate complete-check` | `--bolt <id>` | any; passes only in `reporting` or `complete` | Checks every completion condition; on pass sets `complete` |
| `aidlc-gate abort` | `--bolt <id>`, `--reason <text>`, `--approved-by <name>` | any phase except `complete`, `aborted` | Sets `aborted` and `status: blocked` in `bolt.md` |

`checkpoint`, `resume`, `abort`, `budget`, `fix-pass`, `finding accept` and `conflict resolve` record human decisions;
the hook denies them inside role runs, except the recommendation records (`--recommendation`) of `checkpoint plan|tests`,
`resume` and `conflict resolve test-wrong|implementation-wrong`.

### 5.3 Exit codes

| Code | Name | Meaning |
|------|------|---------|
| `0` | `PASS` | Success; `decide` = `done`; `complete-check` passed |
| `1` | `ERROR` | Unexpected internal error; lock wait timed out |
| `2` | `USAGE` | Invalid arguments, unknown or wrongly typed bolt, repeated `init`, transition not allowed, blank approver |
| `3` | `FAIL` | Gate condition not met: red, green, `complete-check`, lock not additive, uncommitted changes in scope at `init`; `decide` = `fix` |
| `4` | `TAMPER` | Locked test file changed, or a state or lock file unreadable |
| `5` | `CONFIG` | Missing or invalid `memory-bank/verification.yaml`, unknown profile, tool command not found, not inside a git work tree, `dist/` missing |
| `6` | `ESCALATE` | `decide` = `escalate`; red or green attempts used up; oscillation detected by `ingest` |
| `7` | `INVALID-INPUT` | Role output or verdict missing or not valid against its schema |

## 6. Hooks

### 6.1 Wiring

`.claude/settings.json`:

```json
{
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "Edit|Write|MultiEdit|NotebookEdit|Bash|Agent",
        "hooks": [
          {
            "type": "command",
            "command": "\"$CLAUDE_PROJECT_DIR\"/integrations/specsmd/bin/aidlc-hook pre-tool-use",
            "timeout": 15
          }
        ]
      }
    ],
    "SubagentStop": [
      {
        "hooks": [
          {
            "type": "command",
            "command": "\"$CLAUDE_PROJECT_DIR\"/integrations/specsmd/bin/aidlc-hook subagent-stop",
            "timeout": 30
          }
        ]
      }
    ],
    "Stop": [
      {
        "hooks": [
          {
            "type": "command",
            "command": "\"$CLAUDE_PROJECT_DIR\"/integrations/specsmd/bin/aidlc-hook stop",
            "timeout": 15
          }
        ]
      }
    ],
    "SessionStart": [
      {
        "matcher": "resume|compact|clear",
        "hooks": [
          {
            "type": "command",
            "command": "\"$CLAUDE_PROJECT_DIR\"/integrations/specsmd/bin/aidlc-hook session-start",
            "timeout": 15
          }
        ]
      }
    ]
  }
}
```

| Entry | Event | Purpose |
|-------|-------|---------|
| `aidlc-hook pre-tool-use` | `PreToolUse` | Allow or deny a write tool call or a Bash command; complete or deny the model and effort of an `aidlc-*` role spawned with `Agent` while a bolt is active (model selection) |
| `aidlc-hook subagent-stop` | `SubagentStop` | Keep a read-only role from finishing without a valid output file |
| `aidlc-hook stop` | `Stop` | Keep the main session from stopping silently in an automatic phase |
| `aidlc-hook session-start` | `SessionStart` | Inject the loop state of the active bolt into a resumed, compacted or cleared session |

The hook reads one JSON object from stdin and finds the work tree from its `cwd` field, so each worktree is judged by
its own bolts. The root is the outermost ancestor of the nearest `.git` that holds a bolt state, so a repository created
inside the work tree does not move it; when `cwd` lies inside `CLAUDE_PROJECT_DIR`, the search stops at that directory.
The launcher `bin/aidlc-hook` applies the same rule. Active bolts are the `memory-bank/bolts/*/verification/state.json` files whose phase is not `complete`
or `aborted`; with several active bolts the rules of all of them apply. With no active bolt every entry allows and
prints nothing. A decision is printed on stdout with exit code `0`; the hook never uses exit code `2`.

### 6.2 `pre-tool-use`: write tools

For `Edit`, `Write`, `MultiEdit` and `NotebookEdit` the target path is made relative to the work tree.

| Rule | Decision |
|------|----------|
| path under `verification/` of an active bolt, caller is not the role that owns this output | deny |
| path is the output of the calling read-only role for the current round, in `verifying` (verifiers) or `triaging` (refuter) | allow |
| caller is a read-only role and the path is not its output | deny |
| path matches `test_globs` and the phase is not `test-authoring` or `extending-tests` | deny |
| path matches `production_globs`, not `test_globs` and not `stub_files`, and the phase is `test-authoring` or `extending-tests` | deny |
| otherwise | allow |

### 6.3 `pre-tool-use`: Bash

| Rule | Decision |
|------|----------|
| `bolt-complete.cjs <id>` for a verified bolt whose `complete-check` fails | deny with the failing conditions |
| `aidlc-gate checkpoint`, `resume`, `abort`, `finding accept`, `conflict resolve` with `agent_id` present in the event | deny |
| write-like command (`>`, `>>`, `>&` and `<>` with a file, `tee`, `sed -i`, `perl -pi`, `rm`, `mv`, `cp`, `truncate`, `git checkout --`, `git restore`) whose path operands hit a guarded path of the phase | deny |
| tree-wide command (`git stash`, `git reset --hard`, `git clean`, `git apply`, `patch` without an operand, `find -delete`, `xargs rm`) while any verified bolt is active | deny |
| read-only role running a command outside the allowlist (`git diff\|log\|show\|blame\|grep\|rev-parse`, `rg`, `grep`, `ls`, `cat`, `head`, `tail`, `wc`, profile test commands with exactly the arguments of the template, `aidlc-gate status`) | deny |
| otherwise | allow |

The Bash guard is a heuristic: interpreter one-liners, variable expansion in paths and sourced scripts are not
detected. After a `cd` with a target that is not static (a variable, a substitution, `~`, `-`, no target), the working
directory is unknown and a relative write target is denied when it is guarded in any directory of the work tree. The hash lock of `aidlc-gate green` and `complete-check` is the backstop.

### 6.4 `subagent-stop`, `stop`, `session-start`

- `subagent-stop`: for a read-only role (recognized by `agent_type`) the expected output is taken from
  `pending_outputs` of `state.json` (registered by `aidlc-gate expect`) or derived from role and round. A missing or
  schema-invalid output blocks the stop once with the expected path and the schema errors; the second stop (or
  `stop_hook_active`) is allowed and the role is marked `failed` for the round. Other roles are not checked.
- `stop`: while an active bolt is in `implementing`, `verifying`, `triaging`, `deciding` or `extending-tests`, the stop
  of the main session is blocked once per phase entry with the next command and the escalation alternative.
- `session-start`: adds context with bolt, phase, round, open load-bearing count, pending human decision and next step.
- State writes: `subagent-stop` and `stop` record their counters, the `failed` mark, the stop marker and a history
  entry in `state.json` under `verification/.lock` with atomic writes. A hook that cannot take the lock within 3
  seconds writes nothing and allows the stop.

### 6.5 Failure policy

| Situation | Behavior |
|-----------|----------|
| No active bolt, any error | allow (fail-open) |
| Active bolt, internal error while judging a write tool call | deny the write tool call (fail-closed); other tools allowed |
| Active bolt, internal error while judging a Bash command | allow; the hash lock remains the backstop |
| `state.json` of a bolt is not valid JSON | only the `verification/` directory of that bolt is guarded |
| `integrations/specsmd/dist/` missing | the launcher prints `aidlc-hook: run "npm ci" at the repository root` on stderr; with an active bolt, `pre-tool-use` denies write tools, everything else is allowed |

Latency target: p95 below 300 ms per hook call, excluding `complete-check`.

### 6.6 `pre-tool-use`: MCP tools and grants

`.claude/settings.json` routes every MCP call to `aidlc-hook pre-tool-use` through the matcher `^mcp__`. A tool that only reads
is listed in `memory-bank/mcp-policy.yaml` (schema `aidlc-mcp-policy/v1`, validated by
`integrations/specsmd/src/schema/mcp-policy.schema.json`):

```yaml
schema: aidlc-mcp-policy/v1
read_only:
  - "mcp__clodus__research_web_search"
  - "mcp__clodus__research_fetch"
```

Entries are full tool names or patterns over `mcp__<server>__<tool>`, including the scoped forms
`mcp__plugin_<plugin>_<server>__<tool>` and `mcp__claude_ai_<server>__<tool>`. The shipped file lists the read tools of the
`clodus` research server and leaves out `research_save_report`.

| Case | Decision |
|------|----------|
| The tool matches an entry of `read_only` | no decision; the normal permission flow applies |
| The tool is not listed (it counts as a write tool) and a live grant exists, in the main session | allow once; the grant is consumed |
| The tool is not listed, no grant, or the caller is a worker or a subagent | deny; the reason names the tool and prints the command to grant it |
| The policy file is missing, unreadable or invalid, the project root is unknown, or the rule fails | deny; the reason names the file and the error |

The hook returns `deny` and never `ask` for an MCP tool, so the rule holds in every permission mode, including
`bypassPermissions` and `dontAsk`, in the main session, in subagents and in workers.

A human allows one denied call from the terminal, with the `!` prefix in a session:

```sh
aidlc-run mcp grant --tool mcp__<server>__<tool>
```

The grant is written to the git-ignored `.clodus/mcp-grants.json`, allows exactly one call of that tool in the main session
and expires after 15 minutes. It never applies to a worker or a subagent. The command is refused (exit `3`) under the worker
role, and the hook refuses it when an agent runs it. The grant and its use are appended with tool, developer and time to the
git-ignored `.clodus/audit.log`. A tool that should always pass is added to `read_only` through a reviewed change.

### 6.7 Check configuration protection

A call with a worker marker is denied a native write, a Bash output redirect or a `tee` operand that changes `.golangci.yml`
(also `.yaml`, `.toml`, `.json`), ESLint configuration (`eslint.config.*`, `.eslintrc*`) or `tsconfig*.json`, unless
`owned_paths` of its bolt covers the path. `vitest.config.*` stays under the test lock. Other ways of writing from Bash are not
detected by the hook: `aidlc-git intent finish` lists every such change of the topic branch in the MR/PR file
([Command reference](../git/cli.md), section 3.9).

## 7. Troubleshooting

| Message | Cause | Action |
|---------|-------|--------|
| `bolt <id>: <path> is managed by aidlc-gate; change it only through aidlc-gate commands` | a direct write to `verification/` | use the gate command that owns the file |
| `bolt <id>: <path> is a locked test file in phase <phase>; tests change only in test-authoring and extending-tests` | a test file write outside the test phases | if the test contradicts the stories, run `aidlc-gate conflict --bolt <id> --test <test-id> --ref <criterion> --reason <text>` |
| `bolt <id>: <path> is a production file; in phase <phase> only declared stub files (stub_files) may change` | production code written while tests are authored | add the file to `stub_files` in the plan and the bolt override, or wait for `implementing` |
| `bolt <id>: the <role> role may write only its own output file (round report or verdict of the current round); <path> is not it` | a read-only role writes elsewhere | pass the correct output path in the task |
| `aidlc-gate <command> records a human decision; a role run does not record it, the main session does after the human approves` | a human-only command inside a role run | run it in the main session after the human answers |
| `"<command>" is not on the read-only allowlist` | a read-only role ran a command outside the allowlist | use an allowlisted read-only command |
| `bolt <id> is a verified bolt and aidlc-gate complete-check fails: <conditions>` | `bolt-complete.cjs` before completion | run `aidlc-gate complete-check --bolt <id> --json` and resolve the listed conditions |
| `bolt <id>: <command> can rewrite locked test files and files managed by aidlc-gate; it is not allowed while a verified bolt is active` | a tree-wide git or file command | use a path-specific command, or finish or abort the bolt first |
| `Write the <role> output before finishing: expected <path>. ...` | a read-only role stopped without a valid output | write the file in the published schema; a second stop marks the role `failed` |
| `Bolt <id> is in phase <phase> (round <r>), which runs without a human. Continue with: <command>.` | the main session tried to stop in an automatic phase | run the named command, or `aidlc-gate escalate --bolt <id> --reason <text>` |
| `verification hooks are not built: run "npm ci" at the repository root` | `dist/` missing while a bolt is active | run `npm ci` at the repository root |
| `aidlc-gate: run "npm ci" at the repository root` (exit code `5`) | `dist/` missing | run `npm ci` at the repository root |
| `bolt <id> has type simple-construction-bolt; aidlc-gate works only with tdd-verified-construction-bolt` (exit code `2`) | gate command on an upstream bolt type | set `type: tdd-verified-construction-bolt` before the bolt starts |
| `lock <path> is held by pid <pid>; gave up after <ms> ms` (exit code `1`) | a red or green gate holds `verification/.lock` | wait for the running gate or raise `AIDLC_GATE_LOCK_TIMEOUT_MS` |
| `warning: test names come from the static scan: <reason>` (`aidlc-gate lock`) | `commands.list` is not configured, failed, timed out or wrote no valid output | expected for the `go` profile; otherwise fix the list command (run it by hand from the repository root) and lock again while the phase allows it |
| `warning: <file>: Go subtest names come from the static scan: <reason>` (`aidlc-gate lock`) | the `go test -json` run for dynamic `t.Run` names failed, or a dynamic test reported no subtests | fix the build or the test that stops before its table loop; until then the file is locked with `names_source: scan` and `unresolved_titles` |
| `<file>: names source changed from runner to scan on a changed file; test names cannot be compared` (exit code `3`) | a changed locked file lost its runner names (list failure, file no longer listed) | restore the list command and lock again, or record a conflict so that an amendment covers the file |
| `stability: locked tests not reported by the runner: <ids>; re-lock the test names or amend them through aidlc-gate conflict` (exit code `3`) | locked ids absent from every stability rerun report (`unreported_tests`) | re-lock the names (an extension in the fix loop) or record a conflict for an amendment; this is not flakiness |

General checks:

```sh
npm ci
node integrations/specsmd/dist/bin/aidlc-gate.js --help
node integrations/specsmd/dist/bin/aidlc-hook.js --help
integrations/specsmd/bin/aidlc-gate status --bolt indexer-core-chunking --json
AIDLC_LOG_LEVEL=debug integrations/specsmd/bin/aidlc-gate complete-check --bolt indexer-core-chunking --json
```

## 8. Related documents

- [Verified construction loop](loop.md)
- [Verifier and worker roles](roles.md)
- [AI-DLC methodology](../aidlc/methodology.md)
- [Project overview](../../../README.md)
- [Verifier registry and selection](registry.md)
