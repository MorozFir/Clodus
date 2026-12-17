# Verified construction loop

[Русский](../../ru/verification/loop.md)

## 1. Purpose

This guide explains the test-first verified construction loop of the bolt type `tdd-verified-construction-bolt`: what
happens at each of the five stages, how the loop phases advance, what the red and green gates measure, how the test
lock detects tampering, how review findings move through the findings ledger, when the loop stops, what a human
approves at each checkpoint and how escalations are resolved. The roles that take part are described in
[Verifier and worker roles](roles.md); every configuration key, gate command, exit code and hook rule is listed in
[Configuration reference](configuration.md). The AI-DLC basics (phases, bolts, stages, `bolt-complete.cjs`) are
described in [AI-DLC methodology](../aidlc/methodology.md).

The guide describes the behavior of the built tools on this branch. Where it differs from the technical design of the
intent, the implemented behavior is documented and listed in section 15.

## 2. Components

| Component | Location | Role in the loop |
|-----------|----------|------------------|
| Bolt type definition | `.specsmd/aidlc/templates/construction/bolt-types/tdd-verified-construction-bolt.md` | Stages, activities, checkpoints; loaded by `bolt-start` when `bolt.md` has `type: tdd-verified-construction-bolt` |
| Stage templates | `.specsmd/aidlc/templates/construction/bolt-types/tdd-verified-construction-bolt/` | `vc-01-plan-template.md`, `vc-02-test-plan-template.md`, `vc-03-implementation-notes-template.md`, `vc-04-verification-report-template.md` |
| Gate command | `integrations/specsmd/bin/aidlc-gate` | Deterministic control: loop state, phases, red and green gates, test lock, findings ledger, decisions, completion check |
| Hook command | `integrations/specsmd/bin/aidlc-hook` | Write guard, Bash guard, output check of review roles, stop guard, resume context |
| Hook wiring | `.claude/settings.json` | Connects the four hook entries to the session events |
| Role definition files | `.claude/agents/aidlc-*.md` | Six roles: three verifier roles, the finding refuter, the test author and the implementer |
| Shared knowledge files | `.claude/skills/aidlc-*/SKILL.md` | Review protocol, output format, security checklist, edge-case taxonomy |
| Project configuration | `memory-bank/verification.yaml` | Profiles, thresholds, loop limits, blocking rule, checkpoints, exclusions |
| Runtime state | `memory-bank/bolts/<bolt-id>/verification/` | Loop state, ledger, test lock, conflicts, gate reports, round outputs |

The split follows one rule: decisions that can be computed (round counters, lock hashes, fingerprints, vote tally,
termination) are made by `aidlc-gate` and enforced by `aidlc-hook`; judgment (writing tests, writing code, reviewing,
refuting) is made by the roles. The construction session (the orchestrator) starts the roles, passes paths and runs
the gate commands; it never overrules a gate result.

`aidlc-gate` and `aidlc-hook` are compiled TypeScript. `npm ci` at the repository root builds
`integrations/specsmd/dist/`; without it the launchers print `run "npm ci" at the repository root`.

## 3. Selecting the bolt type

1. `bolt.md` frontmatter `type: tdd-verified-construction-bolt` is the authoritative switch; `bolt-start` loads the
   type file named by `type`.
2. `unit-brief.md` frontmatter `default_bolt_type: tdd-verified-construction-bolt` makes `bolt-plan` assign this type
   to new bolts of the unit. `CLAUDE.md` section 7 makes it the default of every unit that produces source code;
   documentation-only and spike work keep `simple-construction-bolt` and `spike-bolt`.
3. Optional per-bolt overrides live in the `verification:` key of `bolt.md` (see
   [Configuration reference](configuration.md)). They are merged at `aidlc-gate init` and snapshotted in
   `verification/state.json`; later edits of `bolt.md` do not change a running loop.

`aidlc-gate` refuses every other bolt type with exit code `2`, and `aidlc-gate complete-check` returns `0` with
`applicable: false` for them, so the hooks stay inert for upstream bolt types.

## 4. Stages

The bolt type exposes five linear AI-DLC stages. `bolt.md` records them in `stages_completed` as for any upstream bolt
type; the single review round runs inside stage 4, and its position lives in `verification/state.json`.

| # | Stage | Stage id | Executor | Artifacts | Validation |
|---|-------|----------|----------|-----------|------------|
| 1 | Plan | `plan` | orchestrator | `vc-01-plan.md` | CP-A, recommendation record |
| 2 | Test | `test` | test author role, `aidlc-gate red`, `aidlc-gate lock` | tests, stubs, `vc-02-test-plan.md`, `verification/test-lock.json` | CP-B (approve the oracle), recommendation record |
| 3 | Implement | `implement` | implementer role, `aidlc-gate green` | source code, `vc-03-implementation-notes.md` | automatic: green gate (`checkpoints.implement: human` asks a human) |
| 4 | Verify | `verify` | verifier roles, refuter role, gates | `verification/round-1/**`, `verification/findings.json`, `review-findings.md` | automatic, one review round; human on escalation |
| 5 | Report | `report` | orchestrator, `aidlc-gate render`, `aidlc-gate report`, `aidlc-gate complete-check` | `vc-04-verification-report.md` | human checkpoint CP-C (settlement, optional fix pass), then `bolt-complete.cjs` |

Stage 1, Plan. `aidlc-gate init --bolt <id>` creates `verification/` and `state.json` with phase `planning`, records
`base_commit` = `HEAD` and snapshots the resolved configuration with `loop.rule_version: 2` (the single review round).
It refuses (exit code `3`) when production or test files in scope have uncommitted changes, because the reviewed diff
starts at `base_commit`. The plan copies every acceptance criterion verbatim as `<story-slug>#AC-<n>` and every story
edge case as `<story-slug>#EC-<n>`, defines `production_globs`, `test_globs` and `stub_files`, maps each criterion to
planned tests or marks it `manual` with a reason, states invariants as "For any ..., ... SHALL ..." properties, lists
the security surface, states the loop settings (one review round, `max_fix_passes`, justification) in the mandatory
section "Loop settings" and records other overrides with a justification (see section 12).

Stage 2, Test. The test author role writes tests and stubs from the criteria, never from code, and the single
`yaml aidlc-traceability` block of `vc-02-test-plan.md` (criterion -> test ids `<file>::<full test name>`). The red
gate proves that every planned test fails for an accepted reason; the lock freezes the tests (sections 6 and 7).

Stage 3, Implement. The implementer role makes the locked tests pass with a general solution and writes
`vc-03-implementation-notes.md` (files changed, decisions, deviations, no code). When a test contradicts the stories,
it records a conflict instead of working around the test (section 12). The green gate decides (section 8).

Stage 4, Verify. The single review round: parallel review, triage, tally and decision (sections 9 to 11). After it
`decide` goes to the report phase whatever findings are open.

Stage 5, Report. Every finding is settled with a human at CP-C; a CP-C `fix` decision runs the single fix pass
(`aidlc-gate fix-pass`) that turns the selected findings into new failing tests. `review-findings.md` and
`vc-04-verification-report.md` are written, and the completion commands run (section 12).

## 5. Loop phases

The phase is stored in `verification/state.json` and changed only by `aidlc-gate`, which validates the preconditions
of every transition. `aidlc-hook pre-tool-use` decides which writes each phase allows.

```mermaid
stateDiagram-v2
  state "test-authoring" as test_authoring
  state "extending-tests" as extending_tests
  state "awaiting-human" as awaiting_human
  [*] --> planning: init
  planning --> test_authoring: CP-A, phase
  test_authoring --> locking: red pass
  locking --> implementing: lock, CP-B
  locking --> test_authoring: checkpoint --reject (CP-B)
  implementing --> verifying: green pass
  verifying --> triaging: ingest
  triaging --> deciding: tally
  deciding --> reporting: decide done (single-round)
  reporting --> extending_tests: fix-pass (CP-C fix)
  extending_tests --> implementing: red findings, lock
  implementing --> reporting: green pass of the fix pass
  deciding --> awaiting_human: decide escalate
  implementing --> awaiting_human: conflict, attempts used up
  awaiting_human --> deciding: resume
  awaiting_human --> aborted: abort
  reporting --> complete: CP-C, complete-check
  complete --> [*]
  aborted --> [*]
```

| Phase | Entered by | Allowed writes |
|-------|------------|----------------|
| `planning` | `aidlc-gate init` | bolt documents |
| `test-authoring` | `aidlc-gate phase --set test-authoring` after CP-A, or `aidlc-gate checkpoint --name tests --reject` (CP-B) | test globs, `stub_files`, bolt documents |
| `locking` | red gate pass | none; `aidlc-gate lock` only |
| `implementing` | `aidlc-gate checkpoint --name tests` (CP-B), or `aidlc-gate lock` of an extension | production globs, `vc-03-implementation-notes.md` |
| `verifying` | green gate pass | the round output of each verifier role |
| `triaging` | `aidlc-gate ingest` | the verdict files of the refuter role |
| `deciding` | `aidlc-gate tally` | none |
| `extending-tests` | `aidlc-gate fix-pass` (CP-C `fix`), or `conflict resolve --as test-wrong` | test globs (additive only at the next lock), bolt documents |
| `awaiting-human` | escalation, conflict, used-up attempts, `checkpoints.implement: human` | none until `aidlc-gate resume` or a resolution command |
| `reporting` | `aidlc-gate decide` with decision `done`, the green gate of the fix pass, or `aidlc-gate phase --set reporting` / a plain `resume` from a stalled `extending-tests` (section 15) | bolt documents |
| `complete` | `aidlc-gate complete-check` pass after CP-C | none |
| `aborted` | `aidlc-gate abort` | none |

Files under `verification/` (`state.json`, `findings.json`, `test-lock.json`, `conflicts.json`, `gates/**`) are written
only by `aidlc-gate`, except the documented hook updates of `state.json` (section 15). Every gate command accepts
`--json` and prints a result object with `exit_code`, `reasons` and `next`; `next` is the command to run next.

## 6. Red gate

`aidlc-gate red --bolt <id>` runs the planned tests with the profile command `test_selected` (or `test`) and reads the
machine report (`vitest --reporter=json`, `go test -json`). Each planned test gets one class:

| Class | Accepted | Meaning |
|-------|----------|---------|
| `assertion` | yes | the test ran and failed on an assertion |
| `not-implemented` | yes | the failure carries the profile sentinel (`NotImplementedError` in TypeScript, `ErrNotImplemented` in Go) |
| `passed` | no | the test passes before any implementation exists |
| `build` | no | build, compile or type error; a suite with no test run |
| `import` | no | module resolution error |
| `panic` | no | panic or uncaught exception other than the sentinel |
| `timeout` | no | the test timed out |
| `missing` | no | the planned test id is absent from the report |

The gate passes (exit code `0`) when every planned test ran and failed with an accepted class, every criterion maps to
a test or is `manual`, and no planned test passes. Otherwise it exits `3` and writes
`verification/gates/red-<round>-<attempt>.json`; the test author gets the report and retries. The attempt that reaches
`loop.max_red_attempts` (default 3) escalates: phase `awaiting-human`, exit code `6`.

In the fix loop `aidlc-gate red --bolt <id> --findings` checks the repro tests linked to findings in the `extensions`
of the traceability block. Every finding of the work set needs a repro test of the new lock epoch. A repro that fails
for an accepted reason links the test to the finding and confirms an `unverified` finding; a repro that passes marks
the finding `not-reproduced` (no longer load-bearing, kept as advisory, shown at CP-C).

## 7. Test lock and tamper detection

`aidlc-gate lock --bolt <id>` writes `verification/test-lock.json` (schema `aidlc-test-lock/v1`): `epoch`, `test_globs`
and, per test file, `sha256`, test names with their source (`names_source`) and the count of titles the static scanner
could not resolve (`unresolved_titles`), assertion count and skip marker count, plus `amendments`. Section 7.1 describes
how the test names are obtained.

| Lock | When | Rule |
|------|------|------|
| epoch 1 | after the red gate of stage 2 | records the approved oracle |
| `extension` | after `red --findings` in the fix loop | additive only: no test file or test name removed (names compared as in 7.2), assertion count per file not lower, skip markers not higher |
| `amendment` | after a conflict resolved as `test-wrong` | the listed test files may change once; the approval is recorded with `approved_by` |
| `upstream` | after the base branch was merged into the bolt branch (`lock --upstream`, section 7.4) | changed test files must equal the merged ref or be explained by its history; a hand-merged file passes the additive check; the approval is recorded with `approved_by` |

The green gate and `aidlc-gate complete-check` recompute the hashes of every file matching `test_globs`. An added,
removed or modified test file since the lock is tamper: exit code `4`, immediate escalation, because a changed locked
test invalidates the oracle. The hook denies writes to test files outside `test-authoring` and `extending-tests`; the
hash lock catches what the hook cannot see (interpreters, scripts, indirect writes).

The green report also carries signals for the functional verifier role. They are evidence, not failures:

| Signal | Detection |
|--------|-----------|
| `special-casing` | a string or number literal of length `>= 6` from a test file appears in changed production code |
| `catch-all-handler` | a test file has more catch-all handlers than at `base_commit` (empty `catch`, promise catches that drop the error; `recover()` and empty `if err != nil` branches in Go) |
| `widened-tolerance` | the widest numeric tolerance of a test file is larger than at `base_commit` (`toBeCloseTo` digits, `delta`/`epsilon`/`tol` options, `InDelta`/`InEpsilon`) |

<a id="test-names-of-the-lock"></a>

### 7.1 Test names of the lock

The locked names are the ids that the red gate, the stability step of the green gate and the traceability block use:
vitest titles joined with ` > `, Go `TestName/subtest` with spaces replaced by `_`. Every locked file records where
its names come from:

| Field | Value | Meaning |
|-------|-------|---------|
| `names_source` | `runner` | names reported by the test runner: `commands.list`, or a `go test -json` run for Go subtests with dynamic names |
| `names_source` | `scan` | names found by the static scanner of the gate |
| `unresolved_titles` | integer `>= 0` | test and suite calls whose title the static scanner could not resolve; `0` for `runner` |

`aidlc-gate lock` obtains the names in this order:

1. Runner list. When the profile sets `commands.list` (`ts`: `npx vitest list --json={out}`), the command runs once
   from the repository root without running tests. Every file of `test_globs` that the list names gets
   `names_source: runner` with the listed names, sorted and without duplicates. Listed files outside `test_globs`
   are ignored.
2. Static fallback per file. A file that the list does not name, and every file when the list is not configured or
   fails (non-zero exit, timeout, missing or invalid output, a report format other than `vitest-json`), is scanned
   statically and gets `names_source: scan`. A list failure prints the warning
   `test names come from the static scan: <reason>`; the reason is one line and, for a failed command, includes the end
   of its output.
3. Conditionally skipped files. `vitest list` leaves out tests that `skipIf` / `runIf` skip. A file absent from a
   successful list whose scanned tests are all conditionally skipped (by their own call or by an enclosing suite)
   is locked as `runner` with no tests and `unresolved_titles: 0`, unless the previous epoch locked it as `scan`; then
   it stays scanned, so the additive check compares its names.
4. Go subtests with dynamic names (profile `report_format: go-test-json`), see below.

Assertion and skip marker counts always come from the static scan, whatever the name source. Two consecutive locks
of an unchanged tree write a byte-identical `files` section. The result of `aidlc-gate lock` counts the locked files
per name source in `names_sources`.

#### Go subtests with dynamic names

`go test -list` reports top-level tests only, so the `go` profile keeps `commands.list: null`, and the lock prints the
warning `test names come from the static scan: commands.list is not configured`. The static scanner finds
`func TestX(t *testing.T)` functions and `t.Run("literal", ...)` subtests. A test function is dynamic when it calls
`<ident>.Run(` with at least two arguments and the first argument is not a single string literal (`tc.name`,
`"case "+tc.name`, `fmt.Sprintf(...)`); `cmd.Run()` and `srv.Run(ctx)` are not dynamic calls.

- Owner ranges. Only `func TestX(<name> *testing.T)` is an entry point; `TestMain(m *testing.M)` is not.
  `Benchmark*`, `Fuzz*` and `Example*` functions bound their own ranges, so a dynamic `b.Run` or `f.Run` inside them is
  ignored. As in `go test`, a prefix names an entry point only when the next character is not a lower-case letter
  (`Testify` and `FuzzyCases` are ordinary functions).
- Package-wide helpers. A dynamic call outside every entry point (in a helper function) makes every test function of
  every `_test.go` file of the same directory dynamic. A non-test `.go` file of `test_globs` with such a helper also
  marks its directory as a utility package: a `_test.go` file that imports a path equal to the directory name or
  ending with `/<directory name>` is dynamic as a whole.
- Run. One `commands.test_selected` run per package directory, with the regex `^(?:TestA|TestB)$` of its dynamic
  functions and the package `./<dir>`, under the command timeout. Unlike the vitest list, this run executes those
  test functions.
- Names. A dynamic function contributes its own name and every reported `<function>/...` name; the file keeps the
  scanned names of its other functions and gets `names_source: runner`, `unresolved_titles: 0`. A dynamic function
  that passes without subtests resolves to its own name. A failing function with reported subtests is locked with
  the names reported.
- Names not obtained. No `test_selected` command, a command that cannot start, a timeout, no report, a build or
  import failure, a panic or an unfinished test, a dynamic function without any reported event, or a dynamic function
  reported `failed` or `skipped` without any subtest (it stopped before its table loop). The file then keeps the
  scanned names with `names_source: scan` and `unresolved_titles` equal to its dynamic calls (plus one for each
  function made dynamic by a helper without a call of its own), and the lock prints the warning
  `<file>: Go subtest names come from the static scan: <reason>`.

#### Static scanner

The scanner names the tests of `scan` files and counts assertions and skip markers of every file. Comments and string
contents are blanked first, so a call inside a string or a comment does not count.

- Calls. `describe`, `suite`, `it` and `test` with the modifiers `.skip`, `.only`, `.todo`, `.concurrent`,
  `.sequential`, `.fails`, `.each`, `.for` and `.skipIf(<condition>)` / `.runIf(<condition>)`. A member call (an
  identifier preceded by `.` or `?.`, such as `regex.test(...)`) is not a test.
- `.each` / `.for` in all forms: an array table `it.each([...])("title", fn)`, a tagged template table
  ``it.each`a | b ...`("title", fn)``, for `it`, `test`, `describe` and `suite`. A literal title without placeholders is
  used as written. A title with vitest placeholders (`%s %d %i %f %j %o %# %$`, `$name`), a template literal with
  substitutions or a non-literal title (identifier, call) cannot be resolved and adds 1 to `unresolved_titles`. A test
  with such a title is left out of the names; a suite keeps its level (the written title, or the title expression
  without comments and with collapsed whitespace), so the names of its inner tests keep the suite level.
- Template titles. ``it(`case ${n}`, ...)`` adds 1 to `unresolved_titles` and is not named.
- Suite bounds. The callback of a suite is searched only inside the arguments of the same call. Regular expression
  literals are lexed for these bounds, so a `)` or `{` inside `/.../` does not end a suite; titles and counts use the
  view without regex detection.
- Go. `TestX` functions and literal `t.Run` names joined with `/`.

The scanner does not emulate vitest title formatting, so names of a `scan` file with `unresolved_titles > 0` can
differ from the names the runner reports.

### 7.2 Compatibility of existing locks

A lock written before name sources existed (no `names_source`, no `unresolved_titles`) is read as
`names_source: scan` and `unresolved_titles: 0`; tamper detection, `complete-check` and the conflict command work
with it unchanged. The additive check of a later epoch compares names per locked file as follows:

| Previous -> new source | File sha256 | Name check |
|------------------------|-------------|------------|
| any | unchanged | names are not compared; a difference is recorded in `unchanged_name_changes` of the epoch entry and printed as the warning `<file>: file is unchanged but its test names differ from the lock; names are not compared` |
| same source | changed | every previous name must remain (`test removed` otherwise); for `runner` -> `runner` a name absent from the new list is exempt only when the static scan of the new content finds it conditionally skipped (`skipIf` / `runIf`) |
| `scan` -> `runner` | changed | names are not compared; the transition is recorded in `source_transitions` of the epoch entry |
| `runner` -> `scan` | changed | refused (fail-closed): `names source changed from runner to scan on a changed file; test names cannot be compared`; only an approved amendment covering the file lets the lock pass |

The assertion and skip marker checks apply to every file, whatever its name source and hash. A `runner` -> `scan`
transition of an unchanged file is recorded in `source_transitions` and printed as the warning
`<file>: names source changed from runner to scan; test names are not compared`.

Skip markers are counted on the compact code view (configuration reference, section 3.2). A file of a running bolt
with a spaced form such as `it.skip (` gets a higher count at its next epoch, which is a skip marker violation; resolve
it through a conflict and an amendment. The default patterns `.skipIf(` and `.runIf(` apply to bolts initialized after
the change; a running bolt keeps the pattern list of its configuration snapshot.

### 7.3 Known limitations

The following cases are known and accepted; most of them fail closed (refused lock, scan fallback with a warning).

| Area | Limitation | Effect |
|------|------------|--------|
| Go helpers | Utility packages are read only when they match the `go` profile `test_globs` (`**/testutil/**`, `**/testhelpers/**` by default) | A table test whose `t.Run` lives in a helper package outside `test_globs` is locked with the scanned names only, without `unresolved_titles`; add the package to `test_globs` |
| Go helpers | Import paths written as raw string literals (`` import `x/testutil` ``) are not read | The importing test file is not made dynamic |
| Go helpers | Utility packages are matched by the last path element | An unrelated package with the same last element causes one extra `go test` run |
| Go run | A dynamic function that stops partway through its table loop reports some subtests | The reported names are locked; later epochs stay additive over them |
| Go run | One widened function that fails without subtests, or a widened file excluded by build constraints | The whole file falls back to `scan` with a warning |
| Go run | A test output line starting with `panic: ` | The package falls back to `scan` with a warning |
| Scanner | In `.tsx` / `.jsx` files a JSX closing tag `</` is read as the start of a regex literal | Suite bounds of the file can be wrong, so `scan` names can lose a suite level |
| Scanner | A `/` after a postfix `++` or `--` is read as the start of a regex literal | Same as above |
| Scanner | Vitest title formatting (`$name`, `%s`) is not emulated | Such titles count in `unresolved_titles` |
| Skip markers | Skip markers are counted per file, not per test | Moving a marker (`.skip`, `.skipIf(`) from one test to a locked test keeps the count and is not a violation |
| Skip markers | A project pattern with a blank before `(` or around `.` never matches the compact view | Write patterns without blanks |
| Conditional files | The all-conditional rule needs every scanned test to be conditionally skipped; unresolved titles or aliased test functions do not count | A changed runner-listed file of that kind is refused as `runner` -> `scan`; an amendment covers it |

### 7.4 Sync policy and re-lock after merging the base branch

A verify loop needs a stable `base_commit` and a stable test lock. Therefore `aidlc-git sync` merges the target branch into
the topic branch only while no bolt of the intent is in a verify loop; while any loop is in a phase other than `complete` or
`aborted` it is refused with the reason, naming the bolts and phases (see [Git workflow](../git/workflow.md), section 6.5).
A bolt branch (`bolt/<bolt-id>`) never receives a merge of the topic or target branch.

Resolving an integration conflict also waits for the bolt to be complete. When `aidlc-git integrate` exits `6`:

1. Check that the bolt is complete (phase `complete` or `aborted`).
2. In the topic worktree run `git merge --no-ff --no-commit bolt/<bolt-id>`.
3. Resolve the files and stage them with `git add`.
4. Run `aidlc-git integrate --intent <intent-id> --bolt <bolt-id> --continue`.

The procedure below applies only to a bolt started before the policy, whose branch already received a merge of the base
branch. When such a merge adds, changes or removes test files the bolt did not write, the next green gate fails on its
tamper step (exit code `4`, phase `awaiting-human`). `extension` and `amendment` do not cover such changes; the upstream
form of `lock` does.

Procedure:

1. Merge the base branch (for example `dev`) into the branch of the bolt.
2. `aidlc-gate lock --bolt <id> --upstream <ref> --approved-by <name>`, where `<ref>` is the merged ref
   (`dev`, `origin/dev`, a full ref name or a commit id). Allowed in phases `awaiting-human` and `implementing`; the
   phase does not change.
3. After a tamper escalation: `aidlc-gate resume --bolt <id> --approved-by <name>` returns to `implementing`.
4. `aidlc-gate green --bolt <id>` passes the tamper step against the new epoch.

The command compares every test file matching `test_globs` with the previous epoch and checks each changed file against
the commit `<ref>` resolves to:

| Change | Accepted when | Refused message |
|--------|---------------|-----------------|
| added | the file exists in `<ref>` with the same bytes | `added file is absent from <ref>`, `added file differs from <ref>` |
| modified | the file equals `<ref>:<path>`, or (hand-merged) it passes the additive check of the previous epoch (names, assertion count, skip markers, as for `extension`) | the additive messages of the file |
| removed | the file is absent from `<ref>` and its path is known: it exists at `base_commit`, at the commit of an earlier `upstream` entry that lists it, or in the history of `<ref>` | `removed file is present in <ref>`, `removed file does not exist at the base commit <id>` |

One refused file refuses the whole command with one message per file; nothing is written. Other refusals: no changed
test file (`nothing to re-lock`), no lock yet, another phase, `--upstream` without `--approved-by` or the reverse, a ref
that starts with `-` or names no commit (`unknown ref`), and a ref that matches several refs (`ambiguous ref`; give a
full ref name or a commit id). The ambiguity check does not depend on `core.warnAmbiguousRefs` of the repository. Git
runs as an argument array with the command timeout; there is no network access.

On success the command writes only `verification/test-lock.json` and one `lock` history event in `state.json`
(`lock_epoch` set, `updated` kept). The new epoch re-snapshots all test files and appends an entry to `amendments`:

| Field | Value |
|-------|-------|
| `epoch` | previous epoch + 1 |
| `kind` | `upstream` |
| `ref` | `<ref>` as given |
| `commit` | full commit id `<ref>` resolved to |
| `approved_by` | `<name>` |
| `files` | sorted paths of the accepted added, modified and removed files |

Later tamper checks, extensions and upstream epochs compare against this snapshot. The form records a human approval:
`aidlc-hook pre-tool-use` denies it inside role runs (section 12); plain `lock` is unchanged.

Known limitations (deferred to a follow-up fix of the gate):

| Area | Limitation |
|------|------------|
| Guard | The role-run guard matches literal words. A `lock` call is treated as upstream when an argument contains `upstream`, `$` or a backtick, but a `lock` word built by shell expansion (`$'lock'`, `{lock,}`) and `aidlc-gate` started through `env`, `npx`, `sudo` or another launcher are not recognized. The same holds for every human-only command |
| Ref ancestry | `<ref>` is not checked to be an ancestor of `HEAD`, and a ref that contains commits of the bolt branch (for example `HEAD`) lets modified bolt tests through as "equal to the ref" without the additive check |
| Removals | A removal is accepted when the path appears anywhere in the history of `<ref>`, including a bolt test re-created at a path the base branch once had |
| Pathspecs | Paths are passed to `git ls-tree` and `git log` as ordinary pathspecs; glob characters in a test path can widen a match |

## 8. Green gate

`aidlc-gate green --bolt <id>` runs these steps in order and records them in
`verification/gates/green-<round>-<attempt>.json` (schema `aidlc-gate-report/v1`):

1. `tamper`: check of the test lock. Fail: exit code `4`.
2. `build`, `typecheck`, `lint`: the profile commands of the same name. Fail: exit code `3`.
3. `test`: full test suite. Fail: exit code `3` with the failing tests.
4. `stability`: the tests of the bolt run `thresholds.stability_runs` more times (default 3); any flip fails the
   gate. The tests of the bolt are the planned tests (criteria and properties) and the finding-linked tests
   (`extensions`) of the traceability block in `vc-02-test-plan.md` that are present in the lock; other locked tests,
   including test files changed by a merge of the base branch, are covered by the `test` step only. With no such test
   the step is `n/a` with reason `no bolt tests`. A locked id that is absent from every rerun report is not flaky: it is listed under
   `unreported_tests` of the green report with `reason: not-in-report` and the `names_source` of its lock entry, and
   the step fails with `stability: locked tests not reported by the runner: <ids>; re-lock the test names or amend
   them through aidlc-gate conflict`. An id that some reports contain with another status (skipped, pending, failed)
   is flaky; a rerun without a report fails the step with `stability rerun <n> produced no test report`.
5. `coverage`: the profile `coverage` command writes `lcov` (TypeScript) or a Go cover profile; it is intersected with
   the added and changed lines of `production_globs` since `base_commit`. Thresholds `changed_line_coverage` (default
   0.8) and, where the format has branches, `changed_branch_coverage` (default 0.75). When the step yields no
   coverage data, its detail in the report keeps `timed_out` and `output_tail` and adds a `reason`: `timed out`;
   `tests failed` with `failing_tests` (`<file> > <test path>` pairs read from vitest `FAIL` lines or Go `--- FAIL:`
   lines of the whole bounded output, at most 50, the rest counted in `failing_tests_omitted`); `coverage command exited
   with status <n>`; `coverage command did not report an exit status`; or `no coverage data` (exit `0` and no data file).
6. `mutation`: `mutation.mode` is `advisory` in this project and no mutation command is configured, so the step is
   recorded as `skipped`. With a configured command, surviving mutants on changed files are listed under
   `gate_advisory` of `aidlc-gate report` in `advisory` mode and fail the gate in `gate` mode.
7. `reviewed_tree`: the tree id of the whole work tree, built in a temporary index seeded from `base_commit`, with
   `memory-bank/` kept at its `base_commit` content (bolt documents and runtime artifacts are not reviewed code).
   `git diff <base_commit> <reviewed_tree>` is the diff the verifier roles review.

On a pass the round counter advances and the phase becomes `verifying` (or `awaiting-human` once, when
`checkpoints.implement: human`). On a failure the implementer gets the report and retries; the attempt that reaches
`loop.max_green_attempts` (default 3) escalates with exit code `6`.

The attempt number in a report file name is the next number after the highest existing report of the same gate in
the round, also when `aidlc-gate resume` has reset the attempt counter, so an earlier report is never overwritten.
`aidlc-gate report` lists every red and green attempt of every round.

### Test run serialization

Test runs of parallel bolts are serialized by the scheduler of `aidlc-run`, not by ad-hoc wait loops. A lock slot in
`<git-common-dir>/aidlc/test-run.lock` (further slots `test-run.lock-<n>`) is held for the duration of a test run and is
shared by all worktrees of the repository. The number of slots is `tests.max_parallel_runs` and the worker count of a
run is `tests.max_workers` in `memory-bank/execution.yaml` (defaults 1 and 2; see
[Execution configuration](../execution/configuration.md)). A run that finds no free slot waits and reports that it
waited; a lock whose holder is gone is taken over. Polling loops and private lock files around test commands are not
used.

The gate itself runs under this lock: the test command of the red, green and stability steps and the `coverage` step
take a slot, and a command that runs vitest receives `--maxWorkers=<tests.max_workers>` unless its profile already
passes `--maxWorkers`, `--max-workers` or `--poolOptions*`. A slot reclaimed from a dead or unreadable holder is
logged. A process that runs inside a slot (the holder exports `AIDLC_TEST_RUN_SLOT=<pid>:<common dir>`) takes no second
slot, so nested test runs do not deadlock; a marker of another repository or of a dead holder is ignored. A lock that is
not acquired in time is a configuration error (exit `5`). Outside a git repository there is no shared lock domain and the
command runs without a lock.

## 9. Verify round

A bolt runs a single review round, `r` = 1, after the green gate (a legacy snapshot keeps its rounds, section 12).

1. Phase `verifying`. The orchestrator starts the security verifier, the functional verifier and the edge-case auditor
   in parallel, each with the bolt id, the round, `base_commit`, `reviewed_tree`, the paths of the stories, plan, test
   plan, standards and green report, and its output path `verification/round-<r>/<role>.json`. Each output can be
   registered first with `aidlc-gate expect --bolt <id> --round <r> --role <role> --agent-id <id>`.
2. The `subagent-stop` hook validates each output; a missing or invalid file is sent back once, the second failure
   marks the role `failed` for the round.
3. `aidlc-gate ingest --bolt <id> --round <r>` validates the three reports, applies the exclusions of
   `memory-bank/verification.yaml`, fingerprints and deduplicates findings, compares them with round `r-1`, marks
   FIXED findings, suppresses refuted fingerprints and, from round 2 on, records new `low` and `info` findings as
   advisory. A report that is missing or invalid without a recorded failure exits `7`; `--failed-role <role>` records a
   failure explicitly. Phase `triaging`.
4. `aidlc-gate triage-plan --bolt <id> --json` lists the verdict files to write: findings that are OPEN, introduced,
   unverified and of severity `>= medium` or with a repro. One `independent` verdict by default; three lens verdicts
   (`reachability`, `impact`, `defenses`) for security findings of severity `high` or `critical`. The orchestrator
   starts the refuter role per finding and lens, up to `loop.max_parallel_refuters` (default 4) at a time; each run
   writes `verification/round-<r>/triage/<finding-id>.<lens>.json`. The limit is resolved with the precedence
   `memory-bank/execution.yaml`, the bolt override, `memory-bank/verification.yaml`, the default 4; the effective value
   and its source are printed on stderr (`max_parallel_refuters: <n> (<source>)`) and each conflict warning once per
   process.
5. `aidlc-gate tally --bolt <id> --round <r>` counts the votes (2 of 3 for a lens panel, the single verdict otherwise),
   may only lower severity, and updates the ledger. Phase `deciding`.
6. `aidlc-gate decide --bolt <id>` returns `done` with reason `single-round` or `escalate` (section 11); phase
   `reporting` follows `done`.
7. Fix pass (only after a CP-C `fix` decision, section 12): the test author role writes failing repro tests for the
   selected findings and links them in the `extensions` of the traceability block; then
   `aidlc-gate red --bolt <id> --findings`, `aidlc-gate lock --bolt <id>` (next epoch, phase `implementing`), the
   implementer role and `aidlc-gate green --bolt <id>`, which re-checks the selected findings and returns to
   `reporting` without a new review round.
8. The round reviews the full diff `base_commit..reviewed_tree`.

## 10. Findings ledger

`verification/findings.json` (schema `aidlc-findings-ledger/v1`) is the source of truth for findings;
`review-findings.md` is rendered from it by `aidlc-gate render` and is never edited by hand.

```mermaid
stateDiagram-v2
  [*] --> OPEN: ingest of a role report
  OPEN --> REFUTED: tally, refute majority with cited code
  OPEN --> FIXED: green pass of the fix pass, repro tests pass
  OPEN --> ACCEPTED: human, finding accept (accepted or deferred)
  REFUTED --> [*]
  FIXED --> [*]
  ACCEPTED --> [*]
```

- Statuses are forward-only: OPEN -> FIXED, REFUTED or ACCEPTED, and terminal statuses never change. FIXED is set only
  by the gate: by the green gate of the fix pass for the selected findings (by `aidlc-gate ingest` of the next round
  for a legacy snapshot); ACCEPTED only by `aidlc-gate finding accept` from the main session.
- `verification.status` records triage: `unverified` (no decisive verdict yet), `confirmed`, `refuted`, `predates`
  (the defect exists at `base_commit`; advisory, never load-bearing) and `not-reproduced` (the repro test passed before
  the fix; advisory, needs a human disposition at CP-C).
- `fingerprint` = sha256 of category, file, symbol and the whitespace-normalized snippet; the finding id is `f-` plus
  its first 12 hex digits. Line numbers are excluded, so ids survive edits. The same fingerprint from several roles
  becomes one record with several `reporters`.
- A FIXED fingerprint reported again creates a new OPEN record with `regression_of` and triggers `oscillation`. A
  REFUTED fingerprint reported again is suppressed.
- Load-bearing (`LB`): OPEN, introduced, `confirmed` and one of: severity `critical` or `high` with confidence
  `>= 0.7` (the `blocking` rule), category `ac-not-met`, a quoted standards violation, a failing repro test.
- Repro-required (`RR`): OPEN, introduced, non-advisory, `unverified` findings of severity `>= medium` that need no
  human decision. They are settled at CP-C (for a legacy snapshot their repro test settles them in the fix rounds).
- Severity can only be lowered by verdicts; `severity_reported` keeps the reported level.

## 11. Termination rules

`aidlc-gate decide --bolt <id>` evaluates the rows in order; the first match wins. The rule is selected only by
`loop.rule_version` of the snapshot in `verification/state.json`. With `rule_version: 2` (every bolt initialised after
the single review round was introduced):

| # | Condition | Decision | Reason code | Exit code |
|---|-----------|----------|-------------|-----------|
| 1 | an open spec/test conflict | escalate | `conflict` | `6` |
| 2 | a verifier role `failed` in the review round | escalate | `verifier-failure` | `6` |
| 3 | otherwise, whatever findings are open (load-bearing, unverified, needing a decision) | done | `single-round` | `0` |

`decide` never returns `fix` for such a bolt; the open findings are settled at CP-C. A legacy snapshot (no
`rule_version`) keeps the table of its loop: conflict, decision-needed, verifier failure, oscillation, clean, round
budget, no progress, fix (section 12, "Legacy snapshots").

`done` sets phase `reporting`; `escalate` sets `awaiting-human`. In `awaiting-human`, `decide` only evaluates and
writes nothing.

## 12. Checkpoints and escalation

Every bolt runs a single review round. CP-A, CP-B, gate resumes and procedural conflicts are recorded by
recommendation (`--recommendation`, reason `review after bolt end`); CP-C, spec-wrong conflicts, scope changes, abort
and the other human decisions are recorded with `--approved-by <name>` by the main session. `aidlc-hook pre-tool-use`
denies `checkpoint`, `resume`, `budget`, `abort`, `finding accept`, `conflict resolve`, `lock --upstream` and
`fix-pass` inside role runs and workers, except the recommendation records.

| Checkpoint | Stage | What is decided | Command |
|------------|-------|-----------------|---------|
| CP-A | Plan | criteria list, scope globs, planned traceability, manual criteria, overrides | `aidlc-gate checkpoint --bolt <id> --name plan --recommendation` |
| CP-B | Test | test list, red evidence per test, traceability, manual criteria: the tests become the acceptance oracle | `aidlc-gate checkpoint --bolt <id> --name tests --recommendation` |
| CP-C | Report | verification report, settlement of every finding, optional fix pass | `aidlc-gate checkpoint --bolt <id> --name report --approved-by <name>` |

A human may still record CP-A and CP-B with `--approved-by <name>`. "Need changes" at a checkpoint is recorded with
`aidlc-gate checkpoint --bolt <id> --name plan|tests --reject --reason <text> --recommendation` or
`aidlc-gate checkpoint --bolt <id> --name plan|tests|report --reject --reason <text> --approved-by <name>`; `--reason`
is required. Every rejection appends a history entry `checkpoint-rejected` with
`detail: "<name> rejected by <approver>: <reason>"`, and the checkpoint stays unrecorded, so a later approval is
possible.

| Checkpoint | Phase required | Effect of the reject |
|------------|----------------|----------------------|
| CP-A | `planning` | phase stays `planning` |
| CP-B | `locking`, CP-B not recorded | phase `test-authoring`; `verification/test-lock.json` moved to `verification/gates/test-lock-rejected-<round>-<n>.json` (next free `<n>`; no archive when `lock` has not run); lock epoch 0; the red run behind the rejected lock counts as a used attempt, so the next `red` gets a new attempt number, no red report is rewritten, and `loop.max_red_attempts` includes it |
| CP-C | `reporting` | phase stays `reporting` |

In any other phase the reject exits `2` naming the required phase and changes nothing.

### Loop settings and the rule version

The plan of a bolt contains the section "Loop settings": one review round after the green gate and `max_fix_passes`
(project default 1) with a justification that follows from the size, risk and number of criteria. A different value
is written to the `verification.loop` override in `bolt.md` before `aidlc-gate init`:

```yaml
verification:
  loop: { max_fix_passes: 1 }
```

`init` snapshots the merged configuration in `verification/state.json` and adds `loop.rule_version: 2`, the marker of
the single review round; it is never a configuration key, and `loop.rule_version` in `verification.yaml` or in
`bolt.md` fails with a named error. Later edits of `bolt.md` or `verification.yaml` do not change a running loop. The
removed keys `loop.max_rounds` and `loop.max_extra_rounds` fail with a named error that points to `loop.max_fix_passes`,
and a top-level `review` key in `bolt.md` fails with a named error that tells to delete it.

### Fix pass: `aidlc-gate fix-pass`

After the review round, `aidlc-gate resume --fix`, the grant of another round and `aidlc-gate budget` are refused with
exit code `2` and a message that names the single review round and `aidlc-gate fix-pass`; nothing is written. When
CP-C decides `fix` for a confirmed `high`/`critical` security finding (confidence `>= 0.7`) or a load-bearing
`ac-not-met` finding, `aidlc-gate fix-pass --bolt <id> --finding <f-id>[,<f-id>...] --approved-by <name>` runs the fix
pass. It is valid in phase `reporting`, at most `loop.max_fix_passes` times (`fix_passes_used` in `state.json`); every
id must be an OPEN finding of that set, otherwise the command exits `2` naming the finding and the reason. It records
the selection in `selected_for_fix` and moves the bolt to `extending-tests`. The repro tests, `red --findings` (repro
tests only for the selected findings), `lock` and `green` follow. The passing green gate re-checks the selected
findings by their repro tests (FIXED by the gate), returns the bolt to `reporting` and keeps the round; a second fix
pass beyond the limit exits `2` with `fix pass already used`. The command is a human decision (kind `disposition`).

```sh
aidlc-gate fix-pass --bolt indexer-core-chunking --finding f-879cd561a67e,f-75e2002d0700 \
  --approved-by "Jane Doe"
```

### Recommendation records: `--recommendation`

`--recommendation` (without `--approved-by` and `--decided-by`) records a decision by the recommendation of the
coordinator for `checkpoint --name plan|tests` (also with `--reject --reason`), `resume` without options and
`conflict resolve --as test-wrong|implementation-wrong`, at every autonomy level and under `AIDLC_ROLE=worker`. The
record carries `approved_by: recommendation`, `decided_by: coordinator`, the level, the rule
`single-review.recommendation` and the reason `review after bolt end` in `state.json` and in the `decision` line of
`events.jsonl`; no question event is written. It is refused (exit code `2`) for CP-C, `conflict resolve --as
spec-wrong`, `abort`, `finding accept`, `budget`, `fix-pass`, `lock --upstream`, `resume --extra-round` and for a legacy
snapshot; together with `--approved-by` it is a usage error.

```sh
aidlc-gate checkpoint --bolt indexer-core-chunking --name plan --recommendation
```

Escalation options (phase `awaiting-human`; the summary comes from `aidlc-gate decide --bolt <id> --json`):

1. Resume a procedural escalation: `aidlc-gate resume --bolt <id> --recommendation` (or `--approved-by <name>`).
2. Accept or defer findings: `aidlc-gate finding accept --bolt <id> --finding <f-id> --kind accepted --rationale <text> --approved-by <name>`
   or `--kind deferred --follow-up <text>`; a `critical` finding also needs `--force-critical`.
3. Resolve a conflict: `aidlc-gate conflict resolve --bolt <id> --conflict <c-id> --as test-wrong|implementation-wrong --recommendation`;
   `--as spec-wrong` is a question to the human at once, recorded with `--approved-by <name>`.
4. Raise the round budget: refused for a bolt of the single review round (exit code `2`).
5. Stop the bolt: `aidlc-gate abort --bolt <id> --reason <text> --approved-by <name>` sets phase `aborted` and
   `status: blocked` in `bolt.md`; route to `bolt-replan` or inception. `aidlc-gate init --bolt <id> --reinit` starts
   again and keeps the old directory as `verification.aborted-<timestamp>/`.

Conflict channel. When a locked test contradicts the stories or the design, the implementer role runs
`aidlc-gate conflict --bolt <id> --test <test-id> --ref <criterion> --reason <text>` and stops; the phase becomes
`awaiting-human`. Resolutions:

| Resolution | Effect |
|------------|--------|
| `test-wrong` | phase `extending-tests` with an amendment right for the test file; the next lock records an `amendment` |
| `spec-wrong` | the bolt is aborted; the next step is `bolt-replan` or inception |
| `implementation-wrong` | phase `implementing`; the test stays |

Stage 5 settles every finding at CP-C: accepted (advisory), deferred with follow-up text, or fixed in the fix pass.
Completion requires CP-C and `aidlc-gate complete-check` with exit code `0`: phase `reporting`, last decision
`done`, last green passed and its `reviewed_tree` equals the tree computed now, no OPEN load-bearing finding, no OPEN
finding that needs a decision, every OPEN medium or `not-reproduced` finding disposed by a human, no open conflict,
lock intact. Only then `node .specsmd/aidlc/scripts/bolt-complete.cjs <bolt-id>` runs; the hook denies it while
`complete-check` fails.

### Disposition policy

The recommendation presented at CP-C follows these rules:

1. A finding reported only by the `edge-case` role with severity `low` is never selected for `aidlc-gate fix-pass`. It
   is settled at CP-C as `accepted` (advisory) or `deferred` with follow-up text.
2. A low edge-case finding that is also reported by `security` or `functional`, that is load-bearing (`ac-not-met`),
   that is a regression of an earlier fix, or whose fix touches the scope of several roles is handled as a normal
   finding. An explicit request of the developer to fix a low finding overrides the policy.
3. A `security` or `edge-case` finding that is a bypass of a text guard (the denylist over command lines) and needs
   deliberate obfuscation, while the tool-level enforcement exists or is planned, is recommended as `accepted` as a
   documented limit, with the enforcement point named in the rationale. Without an enforcement point it is a normal
   finding.

The policy applies to the recommendation only; the gate is not changed, and `blocking.severities` already keeps low
findings from blocking `decide`.

### Tool-level enforcement

A restriction on an action is enforced by the program that performs the action. Example: `aidlc-gate` refuses the
human-only commands under `AIDLC_ROLE=worker` and for subagents, whatever shell line carried the call. A guard that
parses command text (the `aidlc-hook pre-tool-use` denylist over Bash lines) is a defense-in-depth layer: its
obfuscation-only bypasses (variable indirection, encoding, `eval`) are documented limits, not fix-round findings, while
the tool-level enforcement exists or is planned. A unit or bolt that introduces an access restriction plans the
tool-level enforcement point in the same bolt; the text guard may ship with it but never alone. The same principle is
recorded in the coding standards of the project.

### Legacy snapshots

A bolt whose `verification/state.json` was written before the single review round has a snapshot without
`loop.rule_version`, with the round limits of its loop and `extra_rounds_used`. The current `aidlc-gate` finishes such
a bolt under its snapshot and never applies the single review round to it:

1. `decide` uses the table of its loop: `decision-needed`, `oscillation`, `clean`, the round `budget` and
   `no-progress` rows and the decision `fix`, which opens the next round.
2. `aidlc-gate resume --extra-round [--fix <f-id>[,<f-id>...]]` grants the extra rounds of the snapshot, and
   `aidlc-gate budget --add-rounds <n> --add-extra-rounds <m>` raises its limits; both record `--approved-by <name>`.
3. `aidlc-gate fix-pass` and `--recommendation` are refused with exit code `2` and a message that names the legacy
   rule.

Only the snapshot selects the rule: editing `bolt.md` or `verification.yaml` of a running bolt never changes it.

## 13. Runtime artifacts

```text
memory-bank/bolts/<bolt-id>/
  bolt.md
  vc-01-plan.md  vc-02-test-plan.md  vc-03-implementation-notes.md  vc-04-verification-report.md
  review-findings.md
  verification/
    .lock
    state.json  findings.json  test-lock.json  conflicts.json
    gates/red-<round>-<attempt>.json  gates/green-<round>-<attempt>.json
    round-<r>/security.json  round-<r>/functional.json  round-<r>/edge-case.json
    round-<r>/triage/<finding-id>.<lens>.json
```

`stages_completed[].artifact` is `vc-01-plan.md`, `vc-02-test-plan.md`, `vc-03-implementation-notes.md`,
`review-findings.md` and `vc-04-verification-report.md` for the five stages.

## 14. End-to-end example

This example follows the single review round with one fix pass: one finding of the functional verifier role in the
review round (an acceptance criterion not met for empty input) is confirmed, CP-C decides `fix`, and the fix pass
reproduces it by a new test in lock epoch 2 and fixes it. The bolt is `indexer-core-chunking` of unit `indexer-core`.

1. Plan the bolt in inception and set the type in `bolt.md` (or inherit it from `default_bolt_type`):

```yaml
---
id: indexer-core-chunking
unit: indexer-core
intent: rag-indexing
type: tdd-verified-construction-bolt
status: planned
stories: [chunk-markdown-files]
---
```

2. Start construction in the work branch of the bolt and commit any pending change in scope:

```sh
npm ci
git status --short
```

```text
/specsmd-construction-agent --unit=indexer-core --bolt-id=indexer-core-chunking
```

3. Stage 1: the loop is initialized (snapshot with `loop.rule_version: 2`), `vc-01-plan.md` is written and CP-A is
   recorded by recommendation:

```sh
aidlc-gate init --bolt indexer-core-chunking
aidlc-gate checkpoint --bolt indexer-core-chunking --name plan --recommendation
aidlc-gate phase --bolt indexer-core-chunking --set test-authoring
```

4. Stage 2: the test author role writes the tests and `vc-02-test-plan.md`; the red gate passes, the tests are locked
   (epoch 1) and CP-B is recorded by recommendation, which sets phase `implementing`:

```sh
aidlc-gate red --bolt indexer-core-chunking
aidlc-gate lock --bolt indexer-core-chunking
aidlc-gate checkpoint --bolt indexer-core-chunking --name tests --recommendation
```

5. Stage 3: the implementer role writes the code; the green gate passes and opens round 1:

```sh
aidlc-gate green --bolt indexer-core-chunking
```

6. Stage 4, the review round: the three verifier roles write their reports; the functional report contains one
   finding of category `ac-not-met`. Ingest, triage (one `independent` verdict: `confirm`), tally and decide:

```sh
aidlc-gate ingest --bolt indexer-core-chunking --round 1
aidlc-gate triage-plan --bolt indexer-core-chunking --json
aidlc-gate tally --bolt indexer-core-chunking --round 1
aidlc-gate decide --bolt indexer-core-chunking --json
```

`decide` returns decision `done`, reason `single-round`, exit code `0`, and sets phase `reporting`; the confirmed
finding stays OPEN for CP-C.

7. CP-C decides `fix` for the load-bearing finding; the fix pass moves the bolt to `extending-tests`, where the hook
   allows test files and denies production files:

```sh
aidlc-gate fix-pass --bolt indexer-core-chunking --finding f-879cd561a67e --approved-by hana
```

8. Fix pass: the test author role adds a failing repro test for empty input and links it under `extensions` with
   `epoch: 2`; the red gate in findings mode proves it fails, the lock writes epoch 2 (`kind: extension`), the
   implementer role fixes the code, and the green gate re-checks the finding (FIXED, `resolution.by: gate`) and returns
   the bolt to `reporting` in round 1:

```sh
aidlc-gate red --bolt indexer-core-chunking --findings
aidlc-gate lock --bolt indexer-core-chunking
aidlc-gate green --bolt indexer-core-chunking
aidlc-gate status --bolt indexer-core-chunking --json
```

9. Stage 5: render the ledger, write `vc-04-verification-report.md` from the report data, approve at CP-C and
   complete:

```sh
aidlc-gate render --bolt indexer-core-chunking
aidlc-gate report --bolt indexer-core-chunking --json
aidlc-gate checkpoint --bolt indexer-core-chunking --name report --approved-by hana
aidlc-gate complete-check --bolt indexer-core-chunking
node .specsmd/aidlc/scripts/bolt-complete.cjs indexer-core-chunking
```

The commands use the launcher name `aidlc-gate`; from the repository root it is
`integrations/specsmd/bin/aidlc-gate`.

## 15. Operational notes

- Resuming: run `aidlc-gate status --bolt <id> --json` and follow `next`. The `session-start` hook injects the same
  summary (bolt, phase, round, open load-bearing count, next step) after a resume, compaction or clear.
- The `stop` hook blocks the main session from stopping once per phase entry while a bolt is in an automatic phase
  (`implementing`, `verifying`, `triaging`, `deciding`, `extending-tests`) and names the next command or
  `aidlc-gate escalate --bolt <id> --reason <text>`. A coordinator session (no worker marker `AIDLC_ROLE`) is not
  blocked by an isolated bolt: one whose `git:` block in `bolt.md` records a `bolt/` branch and a worktree other than the
  session root (`CLAUDE_PROJECT_DIR`, else the work tree root of the hook `cwd`), even when the hook `cwd` lies in that
  bolt worktree. A worker session and a session that runs a session bolt on the topic branch are still blocked. An
  unreadable `bolt.md` or a recorded worktree that does not resolve writes one line to stderr and the bolt counts as run
  by the session.
- Hooks are inert when no verified bolt is active in the work tree of the session.
- The Bash guard is best effort; the hash lock is the backstop for test files.
- Behavior that differs from or extends the technical design of the intent and is documented here as implemented:
  1. `aidlc-hook` also writes `state.json` (stop counter and `failed` mark in `pending_outputs`, the stop marker, a
     history entry) under the same lock `verification/.lock` with atomic writes; a hook that cannot take the lock
     within 3 seconds writes nothing and allows the stop.
  2. `reviewed_tree` covers the whole work tree with `memory-bank/` kept at `base_commit`.
  3. Reason code `single-round` of the single review round; for a legacy snapshot the reason code `repro-required`
     and the work set `W` = `LB` + `RR` of its termination table.
  4. `decide` is read-only in `awaiting-human`; for a legacy snapshot it sets `extending-tests` itself on `fix`.
  5. Mutation is advisory and not configured; surviving mutants would appear under `gate_advisory`, not in the ledger.
  6. Command options beyond the design: `init --reinit`, `ingest --failed-role`, `finding accept --force-critical`,
     `expect --role refuter`, `fix-pass`, `--recommendation`.
  7. A verifier failure of the single review round escalates with `verifier-failure`; the round cannot be repeated,
     and `decide` escalates again after `resume`, so such a bolt is stopped with `abort` and started again with
     `init --reinit`.
- Stalled extension: a bolt in `extending-tests` with no pending lock, no unconsumed test-wrong amendment and no OPEN
  finding in the extension work (in the fix pass: the OPEN findings of the latest selection) has nothing left to do.
  `aidlc-gate status` reports it as `advanceable` with the reason and the command; `aidlc-gate phase --set reporting`
  performs the transition `extending-tests -> reporting` and records the reason, and a plain `resume` whose resume phase
  is a stalled extension goes to `reporting`. `aidlc-gate phase --set reporting` in an extension that still has work
  exits `2` and names the holds (open finding ids, a pending lock, a pending amendment). `red --findings` in a stalled
  extension does not run the gate, counts no attempt and exits `2` with `next` set to the advance command.
- Stub files: `aidlc-gate stub-files --bolt <id> --files <path>[,<path>...]` replaces `verification.stub_files` of the
  snapshot (the list the hook reads; `bolt.md` is not rewritten) in `planning`, and in `test-authoring` while no red
  report exists; later it exits `2` naming the phase. Entries are trimmed, deduplicated with their order kept, and
  refused when they hold control characters, an absolute prefix (`/`, `\` or a drive letter), `..`, `.` or empty
  segments. An unchanged list writes nothing; a change records the history event `stub-files`.
- Calibration of the verifier roles against seeded defects is described in [Verifier and worker roles](roles.md).

## 16. Related documents

- [Verifier and worker roles](roles.md)
- [Configuration reference](configuration.md)
- [Parallel bolt execution](../execution/guide.md)
- [Human interface and autonomy levels](../execution/human-interface.md)
- [AI-DLC methodology](../aidlc/methodology.md)
- [Vendoring and upgrade](../aidlc/vendoring.md)
- [Project overview](../../../README.md)
