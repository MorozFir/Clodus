---
stage: report
bolt: research-installer-setup
created: 2026-10-16T15:30:00Z
---

# Verification Report - research-installer

Values are quoted from `aidlc-gate report --bolt research-installer-setup --json`; the finding list is in `review-findings.md`.

## Summary

- **Bolt**: research-installer-setup
- **Base commit**: 206fd37c9b07b59c74073bc12ab3f71db73ed53e
- **Reviewed tree**: c9be08ca0cd25f7a8bca54d8c2233208428c2e84 (green round 1, attempt 1)
- **Rounds**: 2 (extra rounds granted: 1; limits max_rounds 4, max_extra_rounds 2, effective max 5)
- **Last decision**: done (clean)
- **Findings**: 0 OPEN, 4 FIXED, 1 REFUTED, 16 ACCEPTED (11 deferred, 5 accepted) - severities: 0 critical, 0 high, 1 medium (fixed), 18 low, 2 info

## Rounds

| Round | Security | Functional | Edge-case | Findings ingested | Load-bearing open | Decision | Reasons |
|-------|----------|------------|-----------|-------------------|-------------------|----------|---------|
| 1 | ok | ok | ok | 16 | 0 | escalate | decision-needed |
| 2 | ok | ok | ok | 5 | 0 | done | clean |

Round 1 escalated because three findings needed a decision; the human approved dispositions (fix 4, accept 3, defer the rest) and one extra round fixed the four medium findings. All 47 criteria (18 story criteria and PC-1..PC-29) were rated `compliant` by the functional verifier in both rounds.

## Gate Results

| Gate | Round | Attempt | Exit code | Result | Report |
|------|-------|---------|-----------|--------|--------|
| red | 0 | 1 | 3 | fail; 4 planned tests passed already | `verification/gates/red-0-1.json` |
| red | 0 | 2 | 0 | pass; 165 planned tests, all class assertion | `verification/gates/red-0-2.json` |
| green | 0 | 1 | 3 | fail; changed-line coverage 0.7688 | `verification/gates/green-0-1.json` |
| green | 0 | 2 | 0 | pass | `verification/gates/green-0-2.json` |
| red (findings) | 1 | 2 | 0 | pass; 4 findings linked | `verification/gates/red-1-2.json` |
| green | 1 | 1 | 0 | pass | `verification/gates/green-1-1.json` |

- Changed-line coverage of the last green: 0.892 (1503 of 1685, threshold 0.8); changed-branch coverage: not available in the Go format
- Stability runs: 3, flaky tests: none
- Mutation (advisory): not run (no tool configured)
- Attempts `red-0-3` and the first `red --findings` call were a procedural error (see Residual Risks).

## Findings by Status

### OPEN

None.

### FIXED

- `f-040ca58bce7e` / `f-dc27eab95e09` (medium): relative `--bin-dir` or `CLODUS_BIN_DIR` broke the source build of `install.sh`. Repro test `install_script_relative_test.go::TestInstall_SourceBuildRelativeBinDirResolvesAgainstCallerDir`. Fixed in round 1.
- `f-c1548e0998c7` (medium): relative source directory resolved twice by `StartSearXNG`. Repro `services_relative_test.go::TestStartSearXNG_RelativeSourceResolvesComposeOnce`. Fixed in round 1.
- `f-b61388588fa8` (medium): `MergeCodexTOML` ignored inline-table and dotted-key definitions of `clodus`. Repro `codextoml_extra_test.go::TestMergeCodexTOML_ExistingDefinitionInOtherShapesIsNotDuplicated`. Fixed in round 1.

### REFUTED

- `f-6a8e6169a77e`: weak healthcheck assertion in `deploy_test.go`; not required by the spec.

### ACCEPTED

Accepted (approved by Egor Morozov): `f-3f2f6658f519` (purge applies to providers removed by the current run, PC-22), `f-bd7ea70ed960` (`--check` reads the project SearXNG settings, same trust model as the runtime), `f-3d48b5d38be7` (documented non-secret SearXNG key), `f-69e3baec35c8` (published limits rewritten on every run, PC-9), `f-5637840e1452` (generated `clodus` entry owned by setup, Codex config backed up once).

Deferred (follow-up "installer polish", approved by Egor Morozov): `f-3ead50fd0605` (order of form and MCP entry writes), `f-543c2ebfba9e` (staged data copy in `install.sh`), `f-7d05432d23cc` (symlinked `.clodus/config.yaml`), `f-8c53808eaef5` (tests for unsafe archive members and the `wget` fallback), `f-902e923678a1` (checksum has the same origin as the archive), `f-df11f3fe15d7` (shared TOML header parsing in check), `f-e21de29f7e4d` (keychain consulted before the missing-key warning), `f-7d1392003d98` (SearXNG healthcheck interval), `f-624a95098d56` (`install.sh` should pass `--binary`), `f-9dea44d2aebe` (comments of a comment-only config), `f-d76e53938bdb` (`--check` recognition of the inline Codex form).

### Pre-existing

None.

## Test Lock Epochs and Amendments

| Epoch | Kind | Findings or conflict | Files | Approved by |
|-------|------|----------------------|-------|-------------|
| 1 | initial | - | 308 files | CP-B Egor Morozov |
| 2 | amendment | `c-88b7f71e36b3` | `internal/research/ratelimit_wiring_test.go` | Egor Morozov |
| 3 | amendment | `c-d9ab651e7742` | `internal/setup/apply_test.go` | Egor Morozov |
| 4 | amendment | `c-6a3108ddb5d9` (coverage extension, +87 additive tests) | `internal/setup/graph_test.go` | Egor Morozov |
| 5 | extension | `f-040ca58bce7e`, `f-b61388588fa8`, `f-c1548e0998c7`, `f-dc27eab95e09` | `codextoml_extra_test.go`, `install_script_relative_test.go`, `services_relative_test.go` | gate |

## Residual Risks

- A real `docker compose up` of SearXNG (image tag `2026.10.15-b00212a83` taken from the registry list, not pulled), a real keychain and real `claude` / `codex` installations are not exercised; the gateway-to-client end-to-end belongs to bolt `researcher-agent-integration`.
- `install.sh` does not pass `--binary`; clients are registered with the command `clodus` and need the bin directory on `PATH` (`install.sh` warns when it is not) - deferred `f-624a95098d56`.
- Release archive checksum and archive come from one origin (deferred `f-902e923678a1`).
- Tooling: `aidlc-gate red --findings` called in `extending-tests` without linked findings overwrote the passing `red-0-2.json`; the report was restored from git by the coordinator outside the hook. There is also no gate route from `implementing` to `extending-tests` on a coverage shortfall; a conflict on an existing test file (amendment) was used with the approval of the coordinator.
- The first amendment to `internal/research/ratelimit_wiring_test.go` belongs to a merged bolt: the usage report now lists `searxng` (no rate).

## Manual Criteria

None.

## CP-C Options

1 - **Approve**: record the checkpoint, then `complete-check` and `bolt-complete.cjs`.
2 - **Fix now**: one more extra round for chosen findings.
3 - **Accept** / 4 - **Defer**: dispositions of remaining findings (none are open).
