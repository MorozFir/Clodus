---
stage: report
bolt: git-model-migration-44ef99e2
created: 2026-10-20T23:22:17Z
---

# Verification Report - git-model

Written from `aidlc-gate report --bolt git-model-migration-44ef99e2 --json`; the finding list is in
`review-findings.md`, rendered by the gate. The first loop of this bolt (archived in
`verification.aborted-20261020T131819Z` and `verification.aborted-20261020T134910Z`) was aborted twice: once to declare
the stub files, once for the scope change (human decision: the `aidlc-git migrate` command is dropped). This report
covers the loop of the reduced plan.

## Summary

- **Bolt**: git-model-migration-44ef99e2
- **Base commit**: a07659498be51008bc1e79cd0cc7fd7730b31d4f
- **Reviewed tree**: da62bed51b289188fcaff229be9e4e5701ef9c9e
- **Rounds**: 1 (extra rounds granted: 0)
- **Last decision**: done (clean)
- **Findings**: 0 OPEN, 0 FIXED, 0 REFUTED, 9 ACCEPTED (5 accepted, 4 deferred)

## Rounds

| Round | Security | Functional | Edge-case | Findings ingested | Load-bearing open | Decision | Reasons |
|-------|----------|------------|-----------|-------------------|-------------------|----------|---------|
| 1 | ok | ok | ok | 9 | 0 | escalate, then done | decision-needed; clean after the dispositions |

## Gate Results

| Gate | Round | Attempt | Exit code | Result | Report |
|------|-------|---------|-----------|--------|--------|
| red | 0 | 1 | 0 | pass; 43/43 planned tests class `assertion` | `verification/gates/red-0-1.json` |
| green | 0 | 1 | 3 | fail; step test: "test command exited with status 1", no failing test (host load) | `verification/gates/green-0-1.json` |
| green | 0 | 2 | 3 | fail; step test: "test command timed out" (600 s, load average 50) | `verification/gates/green-0-2.json` |
| green | 0 | 3 | 0 | pass; build, typecheck, lint, test, stability, coverage | `verification/gates/green-0-3.json` |

- Green attempt 3 ran with `VITEST_MAX_FORKS=6`, `VITEST_MAX_THREADS=6` and `AIDLC_GATE_COMMAND_TIMEOUT_MS=1800000`
  inside the shared test slots (coordinator load rule). Between attempts 2 and 3 a direct full run passed (357 files,
  4870 tests, 1 skipped).
- Changed-line coverage: 0.9612 (99/103, threshold 0.8); changed-branch coverage: 0.8727 (48/55, threshold 0.75)
- Stability runs: 3 (43 tests), flaky tests: none
- Mutation (not configured): not run

## Findings by Status

### OPEN

None.

### FIXED

None.

### REFUTED

None.

### ACCEPTED

All approved by Egor Morozov through the coordinator (level autonomous, disposition policy of 2026-10-20 applied).

- `f-fc686a2e597f` (medium, functional), accepted: no property test for "any command accepts legacy ids"; the bolt does
  not change id parsing (`ids.ts` comment only) and AC-6 is covered by examples for `status`, `status --intent`,
  session `bolt start` and `intent finish`.
- `f-2da8c7b5a96a` (low, functional), accepted: the script's unmerged-branch check ignored the top-level
  `work_branch`; the script now checks it for complete bolts (fixture check below).
- `f-553f15217bc6` (low, functional), accepted: the bolt-stage `commit --bolt` reads only the bolt record and is not
  refused; the refusal applies to commands that read the intent block. The note in `vc-03` and constraint 2 of the plan
  are corrected.
- `f-9899c9e15a01` (info, edge-case), accepted: `integrate` in an unconverted tree falls back to another worktree's v2
  record; the topic record is authoritative and `integrate` runs in the topic worktree.
- `f-db1983ae03ab` (low, edge-case), accepted as a documented limit: an old work branch can be created implicitly from
  a remote-tracking branch; no old-form branch exists on the remote (0) or locally (0), and the gap predates the change
  for protected and invalid names.
- `f-5a0a9008082e` (low, functional), deferred: no test of `intent start` refusing a non-v2 block. Follow-up: add the
  test (methodology-docs-skills-44ef99e2 or a later git-model bolt).
- `f-387cef3bfbf2` (low, edge-case), deferred: the session scan refuses on a regular file under `memory-bank/bolts`.
  Follow-up: treat ENOTDIR as an absent record in `assertNoActiveSession`.
- `f-65d4bb85df9a` (low, edge-case), deferred: `status` on an unparsable `requirements.md` shows the convert instruction
  and drops the parse error. Follow-up: separate an unreadable record from a non-v2 block.
- `f-b58c0af0edd0` (low, edge-case), deferred: `status` from a tree without the intent lets a stale pre-conversion
  worktree or branch decide. Follow-up: prefer the topic worktree record.

### Pre-existing

None reported with origin `predates_change`.

## Test Lock Epochs and Amendments

| Epoch | Kind | Findings or conflict | Files | Approved by |
|-------|------|----------------------|-------|-------------|
| 1 | initial | - | 524 files | CP-B Egor Morozov (through the coordinator) |

## Residual Risks

- Live repository after integration: every `aidlc-git` command that reads the v1 block of `parallelisation-44ef99e2`
  exits 3 until the conversion script has run on the topic worktree (constraint D1: the coordinator runs it right
  after integrating this bolt, commits the result, and reruns it after each later integration of an old-tooling bolt).
- The conversion script has no locked tests (human decision); its behaviour is shown by the manual checks below.
  Script changes after round 1: top-level `work_branch` checked (f-2da8c7b5a96a), refusal of symlinked
  `memory-bank`, `memory-bank/intents` or `memory-bank/bolts` (security unknown), refusal of an old block with unknown
  keys and of block values that YAML reads as numbers or booleans (edge-case unknown; a digits-only commit id was
  written back as `1.11e+39` before the fix), the error of a failed write names the files already converted.
- Skill texts that still describe a `legacy` status state (`.specsmd/aidlc/skills/master/route-request.md`,
  `analyze-context.md`) are updated by `methodology-docs-skills-44ef99e2` (story out of scope).
- `src/metrics/git-metrics.ts` reads `inception_branch` / `operations_branch` of intent blocks, which the conversion
  removes (D3, note for `process-metrics-report-44ef99e2`).
- Environment: the launchers under `integrations/specsmd/bin/` were checked out with mode 0775 (umask 002, also in the
  topic worktree), which fails `src/shared/launchers.test.ts` and `src/models/cli/launcher.test.ts` (expect 0755); they
  were set to 0755 locally (git records only the executable bit).

## Manual Criteria

- `legacy-path-removal#AC-7`: green attempt 3 passed build, typecheck, lint and the full suite (`npm run check`
  equivalent of the gate).
- `legacy-path-removal#EC-1`: `bolt start` of a planned bolt without a block is covered by a locked regression test in
  `legacy-id-accepted.test.ts` (passes, not a red test because the base already behaves so); the script gives a
  planned bolt no block (fixture check "AC-4 planned bolt untouched": pass).
- `legacy-path-removal#EC-3`: `src/gate/**` is not changed by the bolt; the gate tests pass in the green suite.
- `git-block-migration` AC-1..AC-8, EC-1..EC-6, checked with
  `memory-bank/bolts/git-model-migration-44ef99e2/scripts/convert-git-blocks.mjs` (final version) on fixture
  repositories with the record shapes of this repository: 61/61 checks pass.
  - AC-1: dry run exit 0, one `removed/added` line per changed file (11), `git status --porcelain` empty afterwards.
  - AC-2: blocks of every stage-key shape, without `topic_worktree`, are `{schema, topic_branch, target_branch: <old
    base_branch>, topic_worktree, provider}` with absent keys absent; the rest of the file byte-identical.
  - AC-3: bolt blocks `{schema, provider, branch, worktree, base_commit}` (also a v2 block with leftover
    `integrated_commit`); rest byte-identical; top-level `work_branch` kept.
  - AC-4: intent without block (status `units-defined`) gets the null block with the project `target_branch`; complete
    bolts without block get the null block; planned bolt untouched.
  - AC-5: exit 3 naming the bolt for a wrong `integrated_commit`, for a recorded value without a derivable integration,
    and for an unmerged local old work branch of a complete bolt (top-level `work_branch`); the dry run refuses too;
    nothing written.
  - AC-6: second run exit 0 "0 files changed", byte-identical; dry run on the converted tree lists no file.
  - AC-8: an uncommitted file to convert gives exit 3 naming it, nothing written; the dry run does not refuse it.
  - EC-1: v2 block with an unknown key left unchanged with a warning. EC-2: empty `base_branch` gives the project
    target. EC-3: unparsable frontmatter exit 3 naming the file. EC-4: symlinked `bolt.md` exit 3. EC-5: complete
    bolt without integration listed "not integrated". EC-6: the shape of this intent converted.
  - AC-7 on real data: temporary clone of `feature/parallelisation` at 6570a12: dry run exit 0, 96 files would change,
    porcelain clean; conversion exit 0, 96 changed, 0 not integrated, 0 warnings; second run "0 files changed",
    byte-identical; every converted `base_commit` / `integrated_commit` is a 40-hex id or null; `aidlc-git status`
    (this bolt's build) exit 0, no warnings, 11 intents, 87 bolts each once, all 87 `integrated` with a merge commit
    whose subject is `integrate bolt <bolt-id>`, no `legacy` entry.

## CP-C Options

1 - **Approve**: record `aidlc-gate checkpoint --bolt git-model-migration-44ef99e2 --name report --approved-by <human>`,
    then run `aidlc-gate complete-check --bolt git-model-migration-44ef99e2`; the coordinator runs
    `bolt-complete.cjs` and integrates
2 - **Fix now**: grant one extra round with `aidlc-gate resume --bolt git-model-migration-44ef99e2 --extra-round --approved-by <human>`
    for the listed medium finding
3 - **Accept**: already recorded for all nine findings
4 - **Defer**: already recorded for four findings
