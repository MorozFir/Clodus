---
stage: report
bolt: researcher-agent-definition
created: 2026-10-16T01:05:00Z
---

# Verification Report - researcher-agent

Source: `aidlc-gate report --bolt researcher-agent-definition --json`; the detailed ledger is `review-findings.md`.

## Summary

- **Bolt**: researcher-agent-definition
- **Base commit**: c0f0d38d16b0a5db6271443a128aceea7a82fbff
- **Reviewed tree**: 239976d47a08e3c519859a9d8e77d93cdde2e043
- **Rounds**: 1 (extra rounds granted: 0)
- **Last decision**: done (clean)
- **Findings**: 3 OPEN, 0 FIXED, 3 REFUTED, 2 ACCEPTED (8 total: 2 medium, 6 low)

The loop was initialised twice. The first green attempt failed on changed-line coverage (0.385, non-Go files counted); on the coordinator's decision the loop was aborted and re-initialised with Go-only production globs and 27 added tests (CP-B delta approved).

## Rounds

| Round | Security | Functional | Edge-case | Findings ingested | Load-bearing open | Decision | Reasons |
|-------|----------|------------|-----------|-------------------|-------------------|----------|---------|
| 1 | ok | ok | ok | 8 | 0 | done | clean |

## Gate Results

| Gate | Round | Attempt | Exit code | Result | Report |
|------|-------|---------|-----------|--------|--------|
| red | 0 | 1 | 3 | fail: traceability block not valid YAML | `verification/gates/red-0-1.json` |
| red | 0 | 2 | 3 | fail: traceability block not valid YAML | `verification/gates/red-0-2.json` |
| red | 0 | 3 | 0 | pass; 54 tests, class assertion | `verification/gates/red-0-3.json` |
| green | 0 | 1 | 0 | pass | `verification/gates/green-0-1.json` |

- Changed-line coverage: 0.8159 (threshold 0.8); changed-branch coverage: not available for the Go format (threshold skipped)
- Stability runs: 3, flaky tests: none
- Mutation: advisory, not run

## Findings by Status

### OPEN

- f-0066562f4505 (low, 0.4): `internal/agentdef/render.go:17` comment names the target client product. Remains: the name is the renderer's target client, not an attribution.
- f-c4040d744b81 (low, confirmed): `definition_test.go:138` mixed-citation test checks generic substrings; a swapped pairing in `prompt.md` would pass.
- f-f22c1e725827 (low): `render.go:204` rendered files are written in place and not atomically; a rerun of `render` recovers.

### FIXED

None.

### REFUTED

- f-6fba1e00df15 (low): evidence-wrong.
- f-a218c4208dbd (medium, `check` exits 0 on a missing `agents/` directory): not-required-by-spec.
- f-f4a0e659fdbf (medium, tool in catalog but not in `tools` accepted by Lint): not-required-by-spec.

### ACCEPTED

- f-339a13b6b67d (low, accepted): capability tool names from `agent.yaml` reach the rendered tools grant unchecked. Rationale: `agent.yaml` is a committed, reviewed source file, rendered forms are drift-checked, the trust boundary is the repository. Approved by Egor Morozov.
- f-f43a61bfa5d1 (low, deferred): `agent check` without a name aborts on a non-agent directory under `agents/`. Follow-up: skip directories without `agent.yaml` in check-all (bolt researcher-agent-integration). Approved by Egor Morozov.

### Pre-existing

None.

## Test Lock Epochs and Amendments

| Epoch | Kind | Findings or conflict | Files | Approved by |
|-------|------|----------------------|-------|-------------|
| 1 | initial | - | 213 files | CP-B Egor Morozov |
| 2 | amendment | c-bf337be777c4 (test-wrong) | `internal/agentdef/coverage_lint_render_test.go` | Egor Morozov |

## Residual Risks

- The three OPEN low findings above; none is load-bearing.
- Deviation: `Lint` does not enforce presence of mandatory prompt sections (planned in vc-01 design item 2); the sections are enforced by the content tests on the real definition (`vc-03-implementation-notes.md`).
- Codex form is the skill form `.codex/researcher/SKILL.md`; the project-level Codex layout is not confirmed in vendor documentation and is checked in `researcher-agent-integration`.

## Manual Criteria

- `internal-source-research#AC-1` (runtime part): the audit log has no external call for a repository-answerable question; requires a live client run; checked in `cross-client-e2e` (bolt `researcher-agent-integration`). Instruction content is covered by `TestCanonicalDefinitionInternalFirstStopsExternalSearch`.

## CP-C Options

1 - **Approve**: record `aidlc-gate checkpoint --bolt researcher-agent-definition --name report --approved-by <human>`, then `aidlc-gate complete-check` and `bolt-complete.cjs`.
2 - **Fix now**: one extra round for chosen OPEN findings.
3 - **Accept**: `aidlc-gate finding accept` for the OPEN lows.
4 - **Defer**: `--kind deferred --follow-up <text>`.
