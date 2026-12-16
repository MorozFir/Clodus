---
stage: report
bolt: installer-package-package-c6e56de3
created: 2026-12-16T15:48:00Z
---

# Verification Report - installer-package

## Summary

- **Bolt**: installer-package-package-c6e56de3
- **Base commit**: a0b474ffd3f52bff4f88f3a4007420596cbec420
- **Reviewed tree**: 6a4f6c1628dd560b27e33f8bc96bedc49859cc89
- **Review round**: 1 (fix passes used: 0 of 1)
- **Recommendation records**: CP-A (`plan`) and CP-B (`tests`), `approved_by: recommendation`, `decided_by: coordinator`, reason `review after bolt end`
- **Last decision**: done (`single-round`)
- **Findings**: 3 OPEN, 0 FIXED, 0 REFUTED, 0 ACCEPTED

## Rounds

| Round | Security | Functional | Edge-case | Findings ingested | Load-bearing open | Decision | Reasons |
|-------|----------|------------|-----------|-------------------|-------------------|----------|---------|
| 1 | ok | ok | not selected | 3 | 1 | done | single-round |

## Gate Results

| Gate | Round | Attempt | Exit code | Result | Report |
|------|-------|---------|-----------|--------|--------|
| red | 0 | 1 | 3 | fail; one property test classified `panic` | `verification/gates/red-0-1.json` |
| red | 0 | 2 | 0 | pass | `verification/gates/red-0-2.json` |
| green | 0 | 1 | 3 | fail; `test command timed out` (600000 ms) | `verification/gates/green-0-1.json` |
| green | 0 | 2 | 0 | pass | `verification/gates/green-0-2.json` |

- Changed-line coverage: 0.2387 (threshold 0.2); changed-branch coverage: not reported by `aidlc-gate report`
- Stability runs: 3 (34 tests), flaky tests: none
- Mutation (advisory): not run (`not configured`)
- Green attempt 2 ran with `verification.timeouts.command_ms: 1800000` in `bolt.md` and waited 600236 ms for a test slot.

## Findings by Status

### OPEN

| Id | Severity | Title | Recommendation |
|----|----------|-------|----------------|
| `f-95c81b486a80` | medium, load-bearing (`template-manifest#AC-1`) | Toolkit license notice `.claude/THIRD_PARTY_NOTICES.md` is not in the manifest | fix pass |
| `f-2c86ea8e2aa0` | low (security) | Package build follows symlinked manifest sources and packs files from outside the repository | defer |
| `f-786428b6cc1e` | low | Install-record clause of `package-layout#AC-3` is deferred to later bolts | defer |

- `f-95c81b486a80`: shipped skill files refer to the notice for their license text, so the package would distribute them
  without it.
- `f-2c86ea8e2aa0`: the build reads only sources of this repository; a symlink would have to be committed to it.
  Follow-up: reject symlinked sources in `buildPackage`.
- `f-786428b6cc1e`: no install records exist yet. Follow-up: the `project-scope` and `system-scope` bolts write
  `packageVersion()` into their records and test it.

### FIXED

None

### REFUTED

None

### ACCEPTED

None

### Pre-existing

None

## Test Lock Epochs and Amendments

| Epoch | Kind | Findings or conflict | Files | Approved by |
|-------|------|----------------------|-------|-------------|
| 1 | initial | - | 728 files | CP-B recommendation |

## Residual Risks

- No real `npm pack` with `prepack` was run; the tarball test uses `npm pack --dry-run --json --ignore-scripts`.
- `package-lock.json` was edited by hand; `npm install` against it has not been run.
- The packed tools and the template YAML files have not been loaded from an installed package.
- The manifest declares no `overlay-dir` entry, because no story or design names an overlay directory.

## Manual Criteria

None

## CP-C Options

1 - **Approve**: record `aidlc-gate checkpoint --bolt installer-package-package-c6e56de3 --name report --approved-by <human>`,
    then `aidlc-gate complete-check` and `bolt-complete.cjs`
2 - **Fix pass**: `aidlc-gate fix-pass --bolt installer-package-package-c6e56de3 --finding f-95c81b486a80 --approved-by <human>`
3 - **Accept**: `aidlc-gate finding accept --bolt installer-package-package-c6e56de3 --finding <f-id> --kind accepted --rationale <text> --approved-by <human>`
4 - **Defer**: `aidlc-gate finding accept --bolt installer-package-package-c6e56de3 --finding <f-id> --kind deferred --follow-up <text> --rationale <text> --approved-by <human>`
