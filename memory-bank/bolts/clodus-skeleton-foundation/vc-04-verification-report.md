---
stage: report
bolt: clodus-skeleton-foundation
created: 2026-10-10T00:00:00Z
---

# Verification Report - clodus-skeleton

Values are quoted from `aidlc-gate report --bolt clodus-skeleton-foundation --json`; the finding list is in `review-findings.md`.

## Summary

- **Bolt**: clodus-skeleton-foundation
- **Base commit**: ed2da7344b3f35834536d197e9dc411ef8af7e74
- **Reviewed tree**: 6e57ac0c009257c694aed46b29570dd16de50f4e (last passing green gate, round 3 attempt 1)
- **Rounds**: 4 (extra rounds granted: 1)
- **Last decision**: done (clean)
- **Findings**: 0 OPEN, 7 FIXED, 0 REFUTED, 40 ACCEPTED (accepted or deferred)

## Rounds

| Round | Security | Functional | Edge-case | Load-bearing open | Decision | Reasons |
|-------|----------|------------|-----------|-------------------|----------|---------|
| 1 | ok | ok | ok | 1 | fix | open-load-bearing, repro-required |
| 2 | ok | ok | ok | 2 | escalate | no-progress (extra round granted by the human) |
| 3 | ok | ok | ok | 1 | fix | open-load-bearing |
| 4 | ok | ok | ok | 0 | done | clean |

## Gate Results

| Gate | Round | Attempt | Exit code | Result | Report |
|------|-------|---------|-----------|--------|--------|
| red | 0 | 1 | 0 | pass; 50 of 50 planned tests class `assertion` | `verification/gates/red-0-1.json` (overwritten by later red runs of the same name in a reinitialised loop; earlier run archived in `verification.aborted-20261009T130115Z`) |
| green | 0 | 1 | 3 | fail; step `stability` (60 tests of the nested `bench/search` module counted as changed locked tests) | `verification/gates/green-0-1.json` (first run; file reused by later loop numbering) |
| green | 0 | 2 | 3 | fail; step `coverage`, changed-line 0.6042 < 0.8 | `verification/gates/green-0-2.json` |
| green | 0 | 3 | 6 (escalate) | fail; step `lint` in the added coverage tests | `verification/gates/green-0-3.json` |
| green | 0 | 1 (after resume) | 0 | pass; changed-line coverage 0.9011 | `verification/gates/green-0-1.json` |
| red (findings) | 1 | 1, 2 | 0 | pass | `verification/gates/red-1-1.json`, `red-1-2.json` |
| green | 1 | 1 | 0 | pass; changed-line coverage 0.8852 | `verification/gates/green-1-1.json` |
| red (findings) | 2 | 1 | 0 | pass | `verification/gates/red-2-1.json` |
| green | 2 | 1 | 0 | pass; changed-line coverage 0.8838 | `verification/gates/green-2-1.json` |
| red (findings) | 3 | 1 | 0 | pass | `verification/gates/red-3-1.json` |
| green | 3 | 1 | 0 | pass; changed-line coverage 0.8659 | `verification/gates/green-3-1.json` |

- Changed-line coverage: 0.8659 (threshold 0.8); changed-branch coverage: not available for `go-coverprofile` (branch threshold skipped)
- Stability runs: 3, flaky tests: none in the passing runs
- Mutation (advisory): not run (no tool configured)
- `make check` (manual criterion `go-module-scaffold#AC-1`) run by the orchestrator on the final tree: exit code 0 (`go vet ./...`, `golangci-lint run` 0 issues, `go test -race ./...` all packages ok)

## Findings by Status

### OPEN

None.

### FIXED

- `f-177a1e396562` (medium): Two processes opening a fresh state.db race on applying migrations - spec `audit-log-and-state#AC-4`; fixed by gate in round 2
- `f-1a3609573936` (medium): clodus start never opens the state store or audit log - spec `audit-log-and-state#AC-3`; fixed by gate in round 2
- `f-b3bcf80c6475` (medium): Keychain lookups ignore ctx and can block forever on an unlock prompt - spec `config-and-credentials#EC-1`; fixed by gate in round 3
- `f-ef6d39e6ce89` (medium): make check runs an unpinned golangci-lint from PATH - spec `go-module-scaffold#AC-1`; fixed by gate in round 3
- `f-2b73f15109cc` (low): Audit log opened and chmodded through a symlink under cwd-relative .clodus - spec `audit-log-and-state#AC-1`; fixed by gate in round 4
- `f-56ac788ae3aa` (low): make lint/check ignore the pinned golangci-lint version - spec `go-module-scaffold#AC-1`; fixed by gate in round 2
- `f-6cc884678146` (low): No bound on in-flight calls when stdin closes or SIGTERM arrives - spec `mcp-stdio-server#EC-1`; fixed by gate in round 2

### REFUTED

None.

### ACCEPTED

Human decisions of Egor Morozov. Accepted: `f-cc905d8f1860` (duplicate of `f-1a3609573936`, closed by its fix), `f-e8cac222511d` (literal credential rejected at typed-section decode; `config --check` coverage as follow-up), `f-0dbcd0d52c66` (stdin close cancels handlers by SDK design; follow-up in research-gateway-routing), `f-b65bde96367a` (any symlinked `.clodus` is refused by design). Deferred with follow-up "revisit in research-gateway-routing or a follow-up hardening bolt": all other entries below. Deferred with a fix performed in a later round: `f-aa3bd14b7ce3`, `f-d2f13bd9adfc`, `f-990b99e72e59`, `f-67e1dd49587c` (the ledger cannot hold a fix intent for a needs-decision finding; the fixes are covered by additive tests and verified resolved by the round reports).

Medium findings:

- `f-67e1dd49587c`: Every command, including version and help, now needs a writable .clodus in cwd - spec `go-module-scaffold#AC-2`
- `f-c71c12af1fe6`: Output encoding failure returns 'details are in the server log' but logs nothing - spec `mcp-stdio-server#AC-3`
- `f-cc905d8f1860`: Binary never constructs config, audit log or state store at start - spec `audit-log-and-state#EC-1`
- `f-d57d919614d0`: Input schema validated on a decoded map while the handler re-decodes raw bytes - spec `mcp-stdio-server#AC-2`

The remaining 36 entries are low or info findings; the full list with locations is in `review-findings.md`, section "Accepted/Deferred".

### Pre-existing

None.

## Test Lock Epochs and Amendments

| Epoch | Kind | Findings or conflict | Files | Approved by |
|-------|------|----------------------|-------|-------------|
| 1 | initial | - | 105 files | CP-B Egor Morozov |
| 2 | amendment | c-d04b6a404628 (stale `vendor/` precondition) | `cmd/clodus/tooling_test.go` | Egor Morozov |
| 3 | extension (via conflict) | c-adf982592a9a (changed-line coverage 0.60 < 0.80) | 9 new test files | Egor Morozov |
| 4 | amendment | c-cac9fac127c3 (lint issues in the added tests) | `internal/mcp/registry_test.go`, `internal/config/walk_test.go` | Egor Morozov |
| 5 | extension | round 1 findings | 6 new test files | gate |
| 6 | amendment | c-63eef5c86965 (canceled context writes the record) | `internal/audit/lifecycle_test.go` | Egor Morozov |
| 7 | extension | round 2 findings | 4 new test files | gate |
| 8 | amendment | c-d65b0125a8e0 (storage-free `version`) | `internal/app/store_startup_test.go` | Egor Morozov |
| 9 | extension | round 3 finding f-2b73f15109cc | 2 new test files | gate |

## Residual Risks

- A symlink created between the `Lstat` check and the open is not covered (time-of-check/time-of-use); acceptable for a local single-user CLI, tracked as follow-up.
- Tool calls in flight are cancelled by the MCP SDK when stdin closes; `mcp-stdio-server#EC-1` is met with a bounded drain (2 s). Revisit when the first real tools are registered.
- `Run` builds the dependency graph twice; a future module whose command or `fx.Invoke` needs the store in the first build would re-open storage for storage-free commands (`f-2c9faa38a0cf`).
- Committed `.clodus/state.db` and `.clodus/audit.log` regular files are trusted; relevant once later units read state content.
- `make check` needs the pinned `golangci-lint` installed (`make tools`).
- Process notes: `aidlc-gate` has no route from `implementing` back to `extending-tests` on a coverage shortfall (conflict channel used), and `red --findings` rejects extensions keyed by a conflict id; the root `go.work` was added by escalation decision so that tests of the nested `bench/search` module are selectable.

## Manual Criteria

- `go-module-scaffold#AC-1`: `make check` run on the final tree, exit code 0; Makefile and `.golangci.yml` content covered by automated tests.

## CP-C Options

1 - **Approve**: record `aidlc-gate checkpoint --bolt clodus-skeleton-foundation --name report --approved-by <human>`, then `aidlc-gate complete-check` and `bolt-complete.cjs`
2 - **Fix now**: one extra round (`max_extra_rounds` already used: 1 of 1)
3 - **Accept**: `aidlc-gate finding accept ... --kind accepted`
4 - **Defer**: `aidlc-gate finding accept ... --kind deferred`
