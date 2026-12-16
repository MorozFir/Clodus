---
stage: report
bolt: installer-package-package-c6e56de3
created: 2026-12-16T15:48:00Z
---

# Verification Report - installer-package

## Summary

- **Bolt**: installer-package-package-c6e56de3
- **Base commit**: a0b474ffd3f52bff4f88f3a4007420596cbec420
- **Reviewed tree**: 44a2164fd6204c7d41d684db9e5869f5c30bbc81
- **Review round**: 1 (fix passes used: 1 of 1)
- **Recommendation records**: CP-A (`plan`) and CP-B (`tests`), `approved_by: recommendation`, `decided_by: coordinator`, reason `review after bolt end`
- **CP-C**: approved by the coordinator (intent level autonomous, rule `autonomous.checkpoint`)
- **Last decision**: done (`single-round`)
- **Findings**: 0 OPEN, 1 FIXED, 0 REFUTED, 2 ACCEPTED (deferred)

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
| red (findings) | 1 | 1 | 0 | pass; two repro tests fail on assertion | `verification/gates/red-1-1.json` |
| green | 1 | 1 | non-zero | fail; test step exit status 1 with no readable report (environment: temporary directory full, per the coordinator) | `verification/gates/green-1-1.json` |
| green | 1 | 2 | 0 | pass; run by the coordinator with `TMPDIR` on disk | `verification/gates/green-1-2.json` |

- Changed-line coverage: 0.2384 (threshold 0.2); changed-branch coverage: 0.9231 (threshold 0.2)
- Stability runs: 3 (36 tests), flaky tests: none
- Mutation (advisory): not run (`not configured`)
- Green runs from round 0 attempt 2 on used `verification.timeouts.command_ms: 1800000` of `bolt.md`.

## Findings by Status

### OPEN

None

### FIXED

| Id | Severity | Title | Fix |
|----|----------|-------|-----|
| `f-95c81b486a80` | medium (`template-manifest#AC-1`) | Toolkit license notice `.claude/THIRD_PARTY_NOTICES.md` is not in the manifest | managed entry added to `manifest.json`; two repro tests |

The build check does not scan files directly under `.claude/`; removal of the entry is detected by the repro tests only.

### REFUTED

None

### ACCEPTED

| Id | Severity | Title | Follow-up |
|----|----------|-------|-----------|
| `f-2c86ea8e2aa0` | low (security) | Package build follows symlinked manifest sources | deferred: reject symlinked manifest sources in `buildPackage` |
| `f-786428b6cc1e` | low | Install-record clause of `package-layout#AC-3` | deferred: verify the version in install records in the `system-scope` and `project-scope` bolts |

### Pre-existing

None

## Test Lock Epochs and Amendments

| Epoch | Kind | Findings or conflict | Files | Approved by |
|-------|------|----------------------|-------|-------------|
| 1 | initial | - | 728 files | CP-B recommendation |
| 2 | extension | `f-95c81b486a80` | 729 files | fix pass approved by the coordinator |

## Residual Risks

- No real `npm pack` with `prepack` was run; the tarball test uses `npm pack --dry-run --json --ignore-scripts`.
- `package-lock.json` was edited by hand; `npm install` against it has not been run.
- The packed tools and the template YAML files have not been loaded from an installed package.
- The manifest declares no `overlay-dir` entry, because no story or design names an overlay directory.

## Manual Criteria

None

## CP-C Decision

Approved by the coordinator after the fix pass. Dispositions of the deferred findings are recorded in
`verification/findings.json`.
