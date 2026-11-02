---
stage: plan
bolt: verification-gate-loop-fixes-93c27685
created: 2026-11-02T01:12:00Z
---

# Plan - verification-gate

## Objective

Remove the verify-loop deadlock (the loop stops in `extending-tests` with no open finding), add a gate command that
amends `verification.stub_files` of a running bolt before red, and make a failing coverage step name the failing test
and its file. Stories: `verify-loop-deadlock`, `stub-files-amend`, `coverage-failure-names-test` (FR-6 of
`parallelisation-followups-93c27685`).

## Triage against the code of the topic branch

- Deadlock sequence recorded in `bolt-execution-wiring-44ef99e2` (legacy snapshot, `verification/state.json` history):
  `decide` -> `fix` -> `extending-tests`; `escalate` (manual) -> `awaiting-human`; `finding accept` for every selected
  finding; `resume` -> `extending-tests` (`escalation.resume_phase`). No OPEN finding is left, `lock_pending` is false,
  and the only exits of `extending-tests` are `lock` (needs `red --findings`, which needs a finding to link) and `abort`.
  `finding accept` is refused in `extending-tests` (`requirePhase(["awaiting-human","reporting"])`).
- The same state is reachable under the single review round: `fix-pass` -> `extending-tests`, `escalate`, accept the
  selected finding, `resume`. `decide` never returns `fix` under rule version 2, so the `decide` leg of the sequence is
  closed there; the resume leg is open for both rules.
- `stub_files` live in `state.config.stub_files` (snapshot at `init`) and are read by the hook (`hook/active.ts`).
  No command changes them after `init`.
- The coverage step of `src/gate/tests/green.ts` records `output_tail` (last 20 lines, 1000 characters) and no reason
  when the coverage command fails; a failing test is visible only when it falls inside the tail.

## Criteria

### verify-loop-deadlock

- `verify-loop-deadlock#AC-1`: **Given** the recorded sequence of bolt-execution-wiring (`decide` before the last disposition), **When** the repro test replays it, **Then** `decide` is refused while a disposition is pending, or the loop advances to the next phase when the last finding is settled
- `verify-loop-deadlock#AC-2`: **Given** a loop with no open finding in `extending-tests`, **When** any gate command runs, **Then** the state is reported as advanceable with the command to run
- Edge cases: `none`

### stub-files-amend

- `stub-files-amend#AC-1`: **Given** a bolt in `planned` or `test-authoring` before red, **When** the amend command is called with a file list, **Then** the snapshot is updated and the change is logged
- `stub-files-amend#AC-2`: **Given** a bolt after red, **When** the amend command is called, **Then** it is refused with the phase named
- Edge cases: `none`

### coverage-failure-names-test

- `coverage-failure-names-test#AC-1`: **Given** a coverage run that fails because one test fails, **When** the gate reports the step, **Then** the report names the test and its file
- `coverage-failure-names-test#AC-2`: **Given** a coverage run that fails for another reason, **When** reported, **Then** the reason is named and no test name is invented
- Edge cases: `none`

## Design decisions

1. **Advance rule** (`advance.ts`, stub): `extensionStalled(state, ledger, conflicts)` returns a record
   `{ reason, command }` when the phase is `extending-tests`, no lock is pending, no test amendment is pending and no
   OPEN finding is left in the extension work (single review round: the selection of the fix pass; legacy snapshot: the
   load-bearing and repro-required sets), else `null`. `command` is `aidlc-gate phase --bolt <id> --set reporting`.
2. **Transition**: `extending-tests -> reporting` is added to the phase table with owner `phase`; `aidlc-gate phase`
   performs it only while `extensionStalled` is non-null and otherwise refuses naming the open findings.
3. **Resume**: a plain `aidlc-gate resume` whose `escalation.resume_phase` is `extending-tests` and whose extension is
   stalled moves to `reporting` instead of returning to the dead end; the history detail names the reason.
4. **Reporting**: `status`, `phase`, `resume` and `red --findings` report `next` = the advance command when the
   extension is stalled (the `reply` of these commands carries the explicit `next`).
5. **`stub-files` command** (`commands-stub-files.ts`, stub): `aidlc-gate stub-files --bolt <id> --files <a,b,...>`
   replaces `config.stub_files` of the snapshot. Allowed in `planning` and in `test-authoring` while no red gate has
   run (`last_red` absent); any other phase, or `test-authoring` after a red attempt, is refused with the phase named.
   Entries are trimmed, deduplicated, repo-relative, no `..`, no absolute path, no control characters. The change is
   logged as history event `stub-files` (`before -> after`). Registered in `gate-cli.ts`.
6. **Coverage failure naming** (`failing-tests.ts`, stub): `parseFailingTests(output)` extracts `{ file, name }` pairs
   from vitest lines `FAIL  <file> > <test path>` and Go lines `--- FAIL: <name>` (file = the package of the following
   `FAIL <package>` line, empty when absent); nothing is invented for output without such lines. `runStep` returns the
   bounded full output; the coverage step records `detail.reason` (`tests failed`, `timed out`,
   `coverage command exited with status <n>`, `no coverage data`) and, only when parsing found them,
   `detail.failing_tests`.

## Scope

Profile: `ts`

- `production_globs`: `integrations/specsmd/src/**/*.ts` (changes confined to `integrations/specsmd/src/gate/**`)
- `test_globs`: profile defaults (`**/*.test.ts`, `testdata/**`, `**/test-helpers.*`, `test/**`, `vitest.config.*`)
- `stub_files`: `integrations/specsmd/src/gate/loop/advance.ts`, `integrations/specsmd/src/gate/loop/commands-stub-files.ts`,
  `integrations/specsmd/src/gate/tests/failing-tests.ts`
- Public interfaces touched: CLI `aidlc-gate stub-files` (new), `aidlc-gate phase --set reporting` from
  `extending-tests`, `next` of `status`/`phase`/`resume`/`red`, `GateStep.detail` of the coverage step
  (`reason`, `failing_tests`), `transitionOwner` / `nextCommand` of `phases.ts`

## Planned Traceability

| Criterion | Planned tests | Notes |
|-----------|---------------|-------|
| `verify-loop-deadlock#AC-1` | `src/gate/loop/verify-loop-deadlock.test.ts` :: replay of the recorded sequence (legacy and single-round) ends in `reporting` after `resume`; `phase --set reporting` from a settled `extending-tests`; refused with open findings named | repro fails before the change |
| `verify-loop-deadlock#AC-2` | `src/gate/loop/verify-loop-deadlock.test.ts` :: `status`, `phase`, `red --findings` report the advance command in a stalled `extending-tests`; not reported while a finding is open or a lock is pending | |
| `stub-files-amend#AC-1` | `src/gate/loop/stub-files-amend.test.ts` :: amend in `planning` and in `test-authoring` before red updates `config.stub_files` and logs `stub-files`; invalid entries refused | |
| `stub-files-amend#AC-2` | `src/gate/loop/stub-files-amend.test.ts` :: refused in `locking`, `implementing`, and in `test-authoring` after a red attempt, naming the phase; state unchanged | |
| `coverage-failure-names-test#AC-1` | `src/gate/tests/failing-tests.test.ts`, `src/gate/tests/coverage-failure-names-test.test.ts` :: vitest and Go output parsing; green gate with a failing test under coverage names test and file | |
| `coverage-failure-names-test#AC-2` | `src/gate/tests/coverage-failure-names-test.test.ts` :: non-zero exit without a failing test, timeout, missing coverage data name the reason and carry no `failing_tests` | |

## Properties

- `coverage-failure-names-test#AC-2`: For any coverage output that contains no `FAIL` test line, `parseFailingTests`
  SHALL return an empty list.
- `stub-files-amend#AC-1`: For any list of valid entries, amending twice with the same list SHALL leave the snapshot
  equal to the list (deduplicated, order kept).

## Security Surface

- Entry points: `aidlc-gate stub-files --files` (CLI argument), output of the coverage command (untrusted test output).
- Trust boundaries: the file list reaches `state.json`, which the hook reads to allow writes of production files in
  `test-authoring`; test output reaches the gate report and the console.
- Sinks: `verification/state.json` (`config.stub_files`), the green report JSON (`failing_tests`), console lines.
- Controls: entries are validated as repo-relative paths without `..`, absolute prefix or control characters; a
  declared stub widens the writable set, so the command is refused after red and is a plain gate command (not a
  recommendation record); parsing of test output uses linear patterns and bounded input.

## Loop Settings

- Review: one review round after the green gate, at the end of the bolt (`loop.rule_version` 2 of the snapshot)
- `max_fix_passes`: 1 (project default kept)
- Justification: three stories, six criteria, changes confined to the gate loop and the green step; the default single
  fix pass is sufficient.

## Loop Overrides

none

## Prior Decisions

`memory-bank/standards/decision-index.md` does not exist; no decisions constrain this bolt beyond
`memory-bank/standards/coding-standards.md` (bilingual comments, gate-written files only through `aidlc-gate`).
