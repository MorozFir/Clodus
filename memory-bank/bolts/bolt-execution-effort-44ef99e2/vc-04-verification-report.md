---
stage: report
bolt: bolt-execution-effort-44ef99e2
created: 2026-10-21T00:10:00Z
---

# Verification Report - bolt-execution

## Summary

- **Bolt**: bolt-execution-effort-44ef99e2
- **Base commit**: 6570a12d01662aac6715b1611a25be26fc874679
- **Reviewed tree**: 3c1cc3774215b83f7b4363eac3cf745fc504bbfd
- **Rounds**: 1 (extra rounds granted: 0)
- **Last decision**: done (clean)
- **Findings**: 0 OPEN, 0 FIXED, 1 REFUTED, 5 ACCEPTED (2 accepted, 3 deferred)

## Rounds

| Round | Security | Functional | Edge-case | Findings ingested | Load-bearing open | Decision | Reasons |
|-------|----------|------------|-----------|-------------------|-------------------|----------|---------|
| 1 | ok | ok | ok | 6 | 0 | done | clean |

## Gate Results

| Gate | Round | Attempt | Exit code | Result | Report |
|------|-------|---------|-----------|--------|--------|
| red | 0 | 1 | 0 | pass; 42 planned tests, class assertion | `verification/gates/red-0-1.json` |
| red | 0 | 2 | 3 | fail; `--findings` run without finding-linked tests (amendment path: lock epoch 2) | `verification/gates/red-0-2.json` |
| green | 0 | 1 | 3 | fail; 21 tests of vendored script suites (root dependencies not installed in the worktree) | `verification/gates/green-0-1.json` |
| green | 0 | 2 | 3 | fail; `cli/discover.test.ts` property test under host load, passes alone | `verification/gates/green-0-2.json` |
| green | 0 | 3 | 3 | fail; coverage step exit 1 under host load, full coverage run by hand: 360 files, 4949 tests passed | `verification/gates/green-0-3.json` |
| green | 0 | 4 | 0 | pass | `verification/gates/green-0-4.json` |

- Changed-line coverage: 0.9933 (threshold 0.8)
- Stability runs: 3, flaky tests: none
- Mutation (advisory): not run

## Findings by Status

### OPEN

None

### FIXED

None

### REFUTED

- f-3d4b222d5261 (low): `on_unavailable: fail` does not fail on an unsupported effort; refuted as not required by the spec.

### ACCEPTED

- f-3fec995eab74 (accepted, low): AC-5 implemented on the client-wide effort map with tier parity; `on_unavailable: fail` and per-model effort lists are outside the criterion. Approved by Egor Morozov.
- f-2a91a240bea7 (accepted, info): declared catalogue stage effort beats the project `effort_by_complexity` map by the approved design. Approved by Egor Morozov.
- f-b593735701bd (deferred, medium): per-model effort lists `clients.<client>.models.<id>.effort` are not consulted in effort substitution. Follow-up: honour them. Approved by Egor Morozov.
- f-b618f51a0048 (deferred, low): doctor fallback row shows no substitution note. Follow-up: report the note. Approved by Egor Morozov.
- f-d26d01b64b6f (deferred, info): `ORPHAN_EXEMPT_KEYS` has no stale-exemption check. Follow-up: remove the entry at integration with the runner bolt. Approved by Egor Morozov.

### Pre-existing

None

## Test Lock Epochs and Amendments

| Epoch | Kind | Findings or conflict | Files | Approved by |
|-------|------|----------------------|-------|-------------|
| 1 | initial | - | 527 files | CP-B Egor Morozov |
| 2 | amendment | c-3ca66a94bdc6 (test-wrong) | `src/models/delegate/command.test.ts` | Egor Morozov |

## Residual Risks

- Per-model effort lists are ignored (f-b593735701bd); impact is rare because discovery builds the client map as the union of model lists.
- `construction.worker` is exempt from the catalogue orphan check until the runner bolt integrates; the exemption and the catalogue entry conflict at merge with the runner's entry (keep `{ tier: standard, effort: medium }`, drop `ORPHAN_EXEMPT_KEYS`).
- `src/models/delegate/command.test.ts` is amended here and deleted by the runner bolt; take the deletion at integration.
- Docs `docs/{en,ru}/model-selection/*` still describe `tier_effort`; handled by methodology-docs-git-guide-44ef99e2.

## Manual Criteria

- `bolt-worker-model-default#AC-3`: pending; the launcher belongs to bolt-execution-runner-44ef99e2 and is checked after its integration.
