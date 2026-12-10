---
stage: report
bolt: commit-scans-secrets-6d7e2dab
created: 2026-12-10T17:45:10Z
---

# Verification Report - commit scans

## Fix pass 1 (current state; supersedes the pre-fix values below)

- Approved by morozfir at CP-C: fix `f-f43f32ee44e6`; accept the two info findings; defer `f-40ab08d4b990`,
  `f-e66b38bc5074` and the low findings with follow-up.
- Red (`gates/red-1-1.json`) and lock epoch 5 passed. Green (`gates/green-1-1.json`) passed: reviewed tree
  f6f5af2a6dc561aa18332ce8f04b365637525bf4, changed-line coverage 0.839, changed-branch coverage 0.7391, no failing
  or flaky tests.
- `f-f43f32ee44e6`: FIXED. The configuration is passed with `--config` from a temporary file.
- Real gitleaks 8.24.2 check repeated with all nine cases as intended, including excluded path and a repository
  allow-all `.gitleaks.toml`.
- `f-40ab08d4b990`: the `.gitleaks.toml` part is resolved. The `.gitleaksignore` part is not: 8.24.2 always loads
  `<source>/.gitleaksignore`. The built-in rules are not affected.
- Test author and implementer of the fix pass: separate `sonnet` subagents.
- Report checkpoint: pending.

## Summary

- **Bolt**: commit-scans-secrets-6d7e2dab
- **Base commit**: 402e06cb3d8f709ab4c76aa005c9866ae46b7db3
- **Reviewed tree**: c024cc75beb76a5b88336dfbbec9ea590b72c5ab
- **Review round**: 1 (fix passes used: 0 of 1)
- **Recommendation records**: CP-A, CP-B, three procedural conflicts (test-wrong), gate resumes after two escalations
- **Last decision**: done (single-round)
- **Findings**: 15 OPEN, 0 FIXED, 0 REFUTED, 0 ACCEPTED

## Rounds

| Round | Security | Functional | Edge-case | Findings ingested | Load-bearing open | Decision | Reasons |
|-------|----------|------------|-----------|-------------------|-------------------|----------|---------|
| 1 | ok | ok | ok | 15 | 1 | done | single-round |

## Execution and independence

- Codex Sol models are unavailable; the developer chose Claude workers. The bolt pins `sonnet` and the assignment was
  re-frozen for `claude-code`.
- Security verifier: `opus`, because the project floor `min_tier: deep` drops the sonnet pin for that role.
- Functional verifier and four refuters: `sonnet`, run sequentially.
- Edge-case report: written by the implementing worker session (Claude Sonnet 5.5), after reading the other two reports.
  It is not an independent review and covers only input boundaries of the staged scan.
- Implementation: written by the same worker session; no separate implementer run.

## Gate Results

| Gate | Round | Attempt | Exit code | Result | Report |
|------|-------|---------|-----------|--------|--------|
| red | 0 | 1 | 0 | pass | `verification/gates/red-0-1.json` |
| green | 0 | 1 | 0 | pass | `verification/gates/green-0-1.json` |

- Changed-line coverage: 0.8351 (threshold 0.2); changed-branch coverage: 0.7244 (threshold 0.2)
- Stability runs: 3 configured, flaky tests: none
- Mutation (advisory): not run

## Findings by Status

### OPEN

Load-bearing:

- `f-f43f32ee44e6`, high: gitleaks 8.24.2 does not read `GITLEAKS_CONFIG_TOML`, so an excluded path is refused
  (staged-secret-refused#AC-4 not met when gitleaks is installed). Reproduced with a real binary.

Needs decision:

- `f-e66b38bc5074`, medium: exclusions are read from the index, so a commit can add its own exclusion.

Advisory:

- `f-40ab08d4b990`, medium: same cause as `f-f43f32ee44e6`; a repository `.gitleaks.toml` silences the optional scan.
- `f-06e9de7af198`, low: a staged diff over 64 MiB refuses the commit.
- `f-54b0056ee90b`, low: quadratic matching on long token runs.
- `f-b0a2c287fc26`, low: UTF-16 text is not matched.
- `f-6f12cebeede3`, low: a staged path that is not UTF-8 refuses the commit.
- `f-d4ecb78b7fe5`, low: `git am` and plumbing commits are not scanned.
- `f-f19dabc76d2a`, low: a git timeout message can print a staged path with a secret shape.
- `f-f3ff36721925`, low: no gitleaks notice for a deletion-only commit (notes corrected).
- `f-d04ebc316bde`, `f-ddd9b0df7c57`, `f-f7c40f48be67`, low: test gaps (line number in modified files, pinned clean
  result, production Go rule set).
- `f-688077b6b928`, info: untyped errors in the scan modules.
- `f-6f8c16c94e87`, info: the shared fixtures hold literal secret shapes outside the allow-list.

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
| 1 | initial | - | 706 files | CP-B recommendation |
| 2 | amendment | c-da303cc2cc60 | `git-hook-local-settings.test.ts` | recommendation |
| 3 | amendment | c-8e2ba6c4581e | `git-hook-local-settings.test.ts` | recommendation |
| 4 | amendment | c-2d399b0ec8b5 | `scans/mixed-test-harness.test.ts` | recommendation |

The coverage thresholds of the snapshot were lowered to 0.2 by developer decision
(`recovery-and-threshold-decision.md`).

## Residual Risks

- The optional gitleaks step is unreliable until `f-f43f32ee44e6` is fixed; the built-in rules are not affected.
- The real binary check used a build of tag v8.24.2, not an official release asset.

## Manual Criteria

- `staged-secret-refused#AC-3`: manual for red only; both regression tests pass in the green run. CP-C acknowledgement
  pending.

## CP-C Options

Recommendation: fix pass for `f-f43f32ee44e6` (pass the configuration with `--config` from a temporary file, which also
resolves `f-40ab08d4b990`); defer `f-e66b38bc5074` and the low findings with follow-up; accept the two info findings.

1 - **Approve**: `aidlc-gate checkpoint --bolt commit-scans-secrets-6d7e2dab --name report --approved-by <human>`
2 - **Fix pass**: `aidlc-gate fix-pass --bolt commit-scans-secrets-6d7e2dab --finding f-f43f32ee44e6 --approved-by <human>`
3 - **Accept**: `aidlc-gate finding accept --bolt commit-scans-secrets-6d7e2dab --finding <f-id> --kind accepted --rationale <text> --approved-by <human>`
4 - **Defer**: the same command with `--kind deferred --follow-up <text>`
