---
intent: gate-test-scan-each
phase: inception
status: complete
created: 2026-10-09T20:03:24Z
updated: 2026-10-09T20:13:03Z
git:
  schema: aidlc-git-state/v2
  topic_branch: null
  target_branch: dev
  topic_worktree: null
---

# Requirements: gate-test-scan-each

## Intent Overview

The test scanner of `aidlc-gate` (`integrations/specsmd/src/gate/tests/test-scan.ts`) derives the test names that the
test lock records and that the stability step of the green gate re-runs. It does not recognise parametrised vitest
calls (`describe.each(...)(...)`, `it.each(...)(...)`, `test.each(...)(...)`) and skips titles built from template
literals with substitutions. As a result a `describe.each` level is missing from the locked names of the tests it
contains, and `it.each`/`test.each` tests are missing from the lock. The stability step then searches for names the
runner never reports and classifies those tests as flaky (observed in bolt `model-config-schema`, green-0-2: 7 tests
of `scales.test.ts`).

## Business Goals

| Goal | Success Metric | Priority |
|------|----------------|----------|
| Locked test names match the names the runner reports | no planned, locked or stability id is reported missing for parametrised tests | Must |

## Functional Requirements

### FR-1: Runner-listed test names in the lock
- **Description**: When `aidlc-gate lock` snapshots a test file, the recorded `tests` are the names the test runner
  itself lists for that file, obtained without executing the tests through a new optional profile command `list`
  (ts profile: `npx vitest list --json={out}`; `{out}` filled by the gate). Names follow the existing id convention
  (vitest: titles joined with ` > `; Go: `TestName/subtest`).
- **Acceptance Criteria**:
  - For a vitest file containing `describe.each(...)(...)`, `it.each(...)(...)`, `test.each(...)(...)` and `it`/`test`
    titles built from template literals with substitutions, the locked names equal the names in the vitest JSON
    report of a run of that file, as a set.
  - Every planned test id of `vc-02-test-plan.md` that the red gate accepted is present in the lock after `lock`.
  - The list command runs as an argument array with the configurable command timeout of the gate; its failure or
    timeout does not abort the lock (see FR-3).
- **Priority**: Must

### FR-2: Go subtests with dynamic names
- **Description**: For the go profile, names of subtests created with `t.Run(<expression>, ...)` whose name is not a
  string literal (table-driven tests) are taken from the runner, so that `TestX/<case_name>` ids match `go test -json`
  output. `go test -list` reports top-level tests only; subtest names come from a `go test -json` run of the
  test functions that contain dynamic `t.Run` calls, or from the latest red or green report that ran them.
- **Acceptance Criteria**:
  - For a Go fixture with a table-driven test (`for _, tc := range cases { t.Run(tc.name, ...) }`), the locked names
    contain `TestX/<case_name>` for every case, with spaces replaced by `_` as `go test` reports them.
  - When subtest names cannot be obtained, the file falls back to FR-3.
- **Priority**: Must

### FR-3: Static fallback with recorded source
- **Description**: When the runner cannot list a file (no `list` command in the profile, command failure, timeout,
  a file the runner does not load), the lock uses the static scanner for that file and records the source of its
  names (`names_source: runner | scan`). The static scanner recognises parametrised calls and template titles: it
  keeps the enclosing `describe.each` level instead of dropping it, and counts calls whose titles it cannot resolve
  (`unresolved_titles`).
- **Acceptance Criteria**:
  - A lock file written by the fixed gate has `names_source` for every scanned test file; `unresolved_titles` is
    greater than 0 for a scanned file that contains `.each` calls or template titles with substitutions.
  - Locks written before the fix (no `names_source`) are read as `names_source: scan`; tamper detection,
    `complete-check` and the conflict command keep working with them.
- **Priority**: Must

### FR-4: Explicit signal for names the runner does not report
- **Description**: The stability step of the green gate (and any step that matches locked ids against a report)
  distinguishes a locked id that is absent from the report from a test that ran with a different outcome.
- **Acceptance Criteria**:
  - A locked id absent from every stability rerun report is listed under `unreported_tests` of the green report with
    the reason `not-in-report` and its `names_source`; it is not listed under `flaky_tests`.
  - The stability step fails with a message naming the unreported ids and the hint to re-lock or amend, so the
    failure cannot be mistaken for flakiness.
- **Priority**: Must

### FR-5: Additive check across name sources
- **Description**: The additive check of a later lock epoch compares test names only between epochs whose
  `names_source` for the file is the same. When the source changes (`scan` -> `runner`), names of the previous epoch
  that are absent in the new one are not violations if the file hash is unchanged; if the file changed, the
  assertion and skip-marker checks still apply and the transition is noted in the lock entry.
  For a file whose hash is unchanged, names are not compared regardless of the source (they can differ only by the
  scanner or the runner); the event is noted in the lock entry (`unchanged_name_changes`) and as a warning
  (change approved by Egor Morozov on 2026-10-09 during bolt lock-test-names-runner-list).
- **Acceptance Criteria**:
  - Re-locking an unchanged file whose epoch-1 names came from the scanner and whose new names come from the runner
    produces no "test removed" violation.
  - Removing a test from a file whose both epochs come from the runner is still a violation.
- **Priority**: Must

### FR-6: Documentation
- **Description**: `docs/en/verification/` and `docs/ru/verification/` describe the `list` profile command, the
  name sources of the lock, `unresolved_titles`, `unreported_tests` and the compatibility of existing locks, with
  identical content in both languages.
- **Acceptance Criteria**: both language trees updated in the same files with the same sections; the configuration
  key table lists `commands.list` for both profiles.
- **Priority**: Must

---

## Non-Functional Requirements

### Performance
| Requirement | Metric | Target |
|-------------|--------|--------|
| Lock listing time | wall time of the `list` command for the current repository | <= 30 s (measured 19 s for 2168 tests) |
| No extra full test run | test executions added by the fix to `lock` for the ts profile | 0 |

### Reliability
| Requirement | Metric | Target |
|-------------|--------|--------|
| Determinism | two consecutive locks of an unchanged tree | byte-identical `files` section |
| Compatibility | existing locks of in-progress bolts (`model-config-schema`) | verify, green and complete-check work unchanged |

### Security
| Requirement | Metric | Target |
|-------------|--------|--------|
| Command execution | the `list` command | argument array from `verification.yaml`, no shell, configurable timeout |

---

## Constraints

- Depends on `fix/gate-checkpoint-reject` for the configurable command timeout (`timeouts.command_ms`); this intent
  is merged after it or rebased onto it.
- The root `vitest.config.ts` comes from `fix/gate-checkpoint-reject` (bolt checkpoint-reject-vitest-root); the
  `list` command relies on it when run from the repository root.
- Schema `integrations/specsmd/src/schema/test-lock.schema.json` changes are backward compatible (new optional keys).

## Out of Scope

- Static emulation of vitest title formatting (`$name`, `%s`, pretty-format).
- Command timeout and root runner configuration (delivered by `fix/gate-checkpoint-reject`).
- Runners other than vitest and `go test`.
