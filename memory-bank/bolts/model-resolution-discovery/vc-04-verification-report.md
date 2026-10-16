---
stage: report
bolt: model-resolution-discovery
created: 2026-10-14T22:45:00Z
---

# Verification Report - model-resolution

Written from `aidlc-gate report --bolt model-resolution-discovery --json`. The detailed finding list is in
`review-findings.md`, rendered by the gate.

## Summary

- **Bolt**: model-resolution-discovery (stories `model-discovery-command`, `availability-probe`,
  `personal-availability-discovery`, `discovery-staleness-check`)
- **Base commit**: `1929d062de054e69da2d997db744ad3fae914a44`
- **Reviewed tree**: `046e54d05357d1ad291491bd86c922d6ade40e68` (green-1-2)
- **Rounds**: 2 (extra rounds granted: 1)
- **Last decision**: done (`clean`)
- **Findings**: 0 OPEN, 8 FIXED, 0 REFUTED, 6 ACCEPTED (3 accepted, 3 deferred)

## Rounds

| Round | Security | Functional | Edge-case | Findings ingested | Load-bearing open | Decision | Reasons |
|-------|----------|------------|-----------|-------------------|-------------------|----------|---------|
| 1 | ok | ok | ok | 10 | 0 | escalate | `decision-needed` |
| 2 | ok | ok | ok | 4 (advisory) | 0 | done | `clean` |

Round 1 escalated with `decision-needed` (10 confirmed findings: 1 medium, 9 low; none load-bearing). Egor Morozov
(delegated) granted the extra round and took decisions D14-D22 (`vc-01-plan.md`); 8 findings were fixed through repro
tests (lock epoch 4), 2 test-strength findings were not reproduced. Round 2 reported all 10 previous findings resolved
and 4 new advisory findings (3 low, 1 info).

## Gate Results

| Gate | Round | Attempt | Exit code | Result | Report |
|------|-------|---------|-----------|--------|--------|
| red | 0 | 1 | 0 | pass; 47 planned tests: 26 `assertion`, 21 `not-implemented` | `verification/gates/red-0-1.json` |
| green | 0 | 1 | 0 | pass | `verification/gates/green-0-1.json` |
| red | 1 | 1 | 0 | pass (`--findings`); 8 linked, 2 `not_reproduced` (`f-65644ce58576`, `f-c98c21b300a4`) | `verification/gates/red-1-1.json` |
| green | 1 | 1 | 3 | fail; step `test`: 6 gate e2e scenarios under `integrations/specsmd/test/e2e/**` (machine load; the same scenario passes alone in 15 s) | `verification/gates/green-1-1.json` |
| green | 1 | 2 | 0 | pass | `verification/gates/green-1-2.json` |

- Changed-line coverage: 0.8737 (green-0-1), 0.8945 (green-1-2); threshold 0.8. Changed-branch coverage: not reported
  in the gate result.
- Stability runs: 3 (47 tests at green-0-1, 60 tests at green-1-2), flaky tests: none
- Mutation (advisory): not run (`not configured`)

## Findings by Status

### OPEN

None.

### FIXED

All fixed in round 1 (decisions D14-D21), repro tests in lock epoch 4
(`src/models/discover/round1-findings.test.ts`, `src/models/cli/discover-round1-findings.test.ts`), confirmed
resolved in round 2:

- `f-0e66bc094d75` (low): an empty `--available` list marked every candidate unavailable (D14)
- `f-252524aad60c` (low): unknown-model warning persisted after discovery was rerun (D15)
- `f-2ae9d9e3cb0a` (low): reserved ids passed candidate checks but broke the profile write (D16)
- `f-5dabfcca150c` (low): unreadable or oversized run record files were skipped without a trace (D17)
- `f-8d9dc187a28a` (low): every spawn failure of a probe was recorded as not-installed (D18)
- `f-b5e4bf60a8f1` (low): writers rejected a comment-only model file that the loaders accept (D19)
- `f-d724d62b5bfc` (low): unknown-model warnings only for the client doctor checks (D20, reading A)
- `f-d771cfc5ecff` (low): overlapping discover runs on the same file lost one update (D21)

### REFUTED

None.

### ACCEPTED

Approved by Egor Morozov (delegated).

- `f-c98c21b300a4` (medium, accepted): not reproduced; the round 1 property test varies probe output text and exit
  code and passes; mapped to `availability-probe#AC-4` in `vc-02-test-plan.md`.
- `f-65644ce58576` (low, accepted): not reproduced; the round 1 test adds ids with `_`, `/` and a leading `.`, `:`,
  `@` plus a full-pattern property; mapped to `model-discovery-command#AC-3`.
- `f-5cb8f17f454e` (low, accepted): resolved in the bolt document; the traceability block lists both round 1 tests
  under their criteria and as property entries.
- `f-5a8b8fb321e4` (low, deferred): run record `client` reaches doctor output without validation. Follow-up: echo the
  client only when it is a catalogue client key or matches a strict id pattern, else attribute the record to the
  doctor client; strip control characters from repository-derived paths in skipped-run-file warnings.
- `f-a5f5b3af4a35` (low, deferred): empty or malformed run record client; same follow-up as `f-5a8b8fb321e4`.
- `f-d6bb0dd6f96c` (info, deferred): `memory-bank/.lock` survives a killed discover and is not git-ignored. Follow-up:
  an ignore rule for `memory-bank/.lock` (the `.gitignore` entry belongs to the model-config schema owner) or a lock in
  an ignored directory.

### Pre-existing

None.

## Test Lock Epochs and Amendments

| Epoch | Kind | Findings or conflict | Files | Approved by |
|-------|------|----------------------|-------|-------------|
| 1 | initial | - | 428 files | CP-B Egor Morozov |
| 2 | amendment | `c-05913e9da9c0` | `src/models/cli/discover.test.ts` | Egor Morozov |
| 3 | amendment | `c-1598a44bd160` | `src/models/cli/resolve.test.ts` | Egor Morozov (coordinator approval, file outside the owned paths) |
| 4 | extension | `f-0e66bc094d75`, `f-252524aad60c`, `f-2ae9d9e3cb0a`, `f-5dabfcca150c`, `f-65644ce58576`, `f-8d9dc187a28a`, `f-b5e4bf60a8f1`, `f-c98c21b300a4`, `f-d724d62b5bfc`, `f-d771cfc5ecff` | `src/models/cli/discover-round1-findings.test.ts`, `src/models/discover/round1-findings.test.ts` | gate |
| 5 | amendment | `c-0bacb8b3ad95` | `src/models/discover/staleness.test.ts` | Egor Morozov |

Conflicts (all resolved `test-wrong`):

- `c-05913e9da9c0` (`personal-availability-discovery#AC-3`): the test expected `doctor` exit 0 after a personal probe;
  with the fixture project profile the written availability leaves no candidate. Amended to exit not 5.
- `c-1598a44bd160` (`model-discovery-command#AC-1`): the exact command list of bolt `model-resolution-cli` replaced
  with `expect.arrayContaining` of the four commands; identical text for every bolt that adds a command.
- `c-0bacb8b3ad95` (`discovery-staleness-check#AC-2`): run records dated before `discovered_at` contradicted D15; the
  record timestamps were moved after `discovered_at`.

## Residual Risks

- Run record `client` text is printed unvalidated by `doctor` (`f-5a8b8fb321e4`, `f-a5f5b3af4a35`): spoofed warning
  lines or terminal control sequences from a committed `model-runs.jsonl`; doctor warnings never change the exit code
  and run records are written by the project tooling. Tracked as a deferred follow-up.
- A lock file left by a killed discover run can be committed by accident (`f-d6bb0dd6f96c`); the next run breaks the
  stale lock, no data is lost. Tracked as a deferred follow-up.
- The unknown-model run record rule (`outcome: failed` and `failure: unknown-model` or a note starting with
  `unknown-model`) is relayed to bolt `model-delegation-run-records`; a different record shape there would leave AC-2
  of `discovery-staleness-check` without input.
- `available_models` is one list for all clients (D9): personal discovery of one client excludes models of clients
  not yet discovered personally; documented in the command help.

## Manual Criteria

None.

## CP-C Options

1 - **Approve**: record `aidlc-gate checkpoint --bolt model-resolution-discovery --name report --approved-by <human>`,
    then run `aidlc-gate complete-check --bolt model-resolution-discovery` and
    `node .specsmd/aidlc/scripts/bolt-complete.cjs model-resolution-discovery`
2 - **Fix now**: no extra round left (`loop.max_extra_rounds` 1 used)
3 - **Accept**: `aidlc-gate finding accept --bolt model-resolution-discovery --finding <f-id> --kind accepted --rationale <text> --approved-by <human>`
4 - **Defer**: `aidlc-gate finding accept --bolt model-resolution-discovery --finding <f-id> --kind deferred --follow-up <text> --rationale <text> --approved-by <human>`
