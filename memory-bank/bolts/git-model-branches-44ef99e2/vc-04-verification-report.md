---
stage: report
bolt: git-model-branches-44ef99e2
created: 2026-10-19T22:16:00Z
---

# Verification Report - git-model

Written from `aidlc-gate report --bolt git-model-branches-44ef99e2 --json`; the detailed finding list is in
`review-findings.md`, rendered by the gate.

## Summary

- **Bolt**: git-model-branches-44ef99e2
- **Base commit**: 45337f11eda9ad6883c08e1daa1cbf100577d792
- **Reviewed tree**: 3542476de7ffbb68f571d61dd06c80790d996ff2
- **Rounds**: 2 (extra rounds granted: 1, max_rounds 3, max_extra_rounds 1, effective 4)
- **Last decision**: done (clean)
- **Findings**: 0 OPEN, 4 FIXED, 1 REFUTED, 9 ACCEPTED (4 accepted, 5 deferred)
- **CP-C**: approved by Egor Morozov at 2026-10-19T22:17:27Z; `aidlc-gate complete-check` exit 0

## Rounds

| Round | Security | Functional | Edge-case | Findings ingested | Load-bearing open | Decision | Reasons |
|-------|----------|------------|-----------|-------------------|-------------------|----------|---------|
| 1 | ok | ok | ok | 12 | 2 | escalate | decision-needed |
| 2 | ok | ok | ok | 2 | 0 | done | clean |

Round 1 escalated on two findings that needed a decision (f-3903007f9067, f-f21c92d9c8b5). Both were accepted, and
the escalation was resolved with `resume --extra-round --fix f-17ef6e6127d1,f-9b00f85f831a,f-69a49d4b5915,f-55f32264e34a`
(recorded in `selected_for_fix`, round 2, approved by Egor Morozov). The edge-case audit of round 1 was re-run after a
host reboot interrupted the first run; its report was written once and ingested with the other two.

## Gate Results

| Gate | Round | Attempt | Exit code | Result | Report |
|------|-------|---------|-----------|--------|--------|
| red | 0 | 1 | 0 | pass (planned) | `verification/gates/red-0-1.json` |
| green | 0 | 1 | 3 | fail; 1 test (`launcher.test.ts`, bin file mode 775 from the work tree umask) | `verification/gates/green-0-1.json` |
| green | 0 | 2 | 0 | pass | `verification/gates/green-0-2.json` |
| red | 1 | 1 | 0 | pass (findings, 14 tests, not_reproduced empty) | `verification/gates/red-1-1.json` |
| green | 1 | 1 | 0 | pass | `verification/gates/green-1-1.json` |

- Changed-line coverage: 0.9312 (threshold 0.8); changed-branch coverage: 0.8784 (threshold 0.75)
- Stability runs: 3 (121 tests), flaky tests: none, unreported tests: 0
- Mutation (advisory): skipped, not configured

## Findings by Status

### OPEN

None. The two advisory `low` findings of round 2 were deferred at CP-C (see ACCEPTED).

### FIXED

- `f-9b00f85f831a` (medium, configurable-target-branch#AC-7): a `target_branch` that git refuses as a ref name is now
  refused with exit 7 by every command that loads the configuration; repro tests in
  `src/git/config/config-target-refname-findings.test.ts`; fixed in round 2
- `f-17ef6e6127d1` (low, remove-stage-branches#AC-5): the protected-branch refusal of a stage commit names the
  recorded topic branch; repro tests in `src/git/commands/commit-topic-protected-findings.test.ts`; fixed in round 2
- `f-69a49d4b5915` (medium, short-bolt-branches#AC-4): `bolt start` refuses a bolt whose old-form work branch exists;
  repro tests in `src/git/commands/start-legacy-branch-findings.test.ts`; fixed in round 2
- `f-55f32264e34a` (low, session-bolt-on-topic#AC-5): session-bolt exclusivity fails closed on unreadable records of
  hashed bolts of the intent; repro tests in `src/git/commands/start-session-unreadable-findings.test.ts`; fixed in
  round 2

### REFUTED

- `f-422ce6813629` (low): `intent start` on a started intent ignores `--target`; refuted as not required by the spec
  (intent-start-on-current-branch#AC-7 defines the already-started result).

### ACCEPTED

- `f-3903007f9067` (low): accepted; Gitflow hotfix topics merge into `main`, matching the base recorded by the
  previous topic start; approved by Egor Morozov
- `f-f21c92d9c8b5` (info): accepted; AC-6 (branch cannot be a topic) takes precedence over AC-4, exit 3 is the more
  specific refusal; approved by Egor Morozov
- `f-97aabbf448b4` (low): accepted; recoverable, re-running `intent start` without `--type`/`--name` on the created
  branch adopts it; approved by Egor Morozov
- `f-ee95ee95786e` (low, security advisory): accepted; requires an attacker-committed directory symlink, the same
  trust level as repository hooks; the EC-6 file check is met; approved by Egor Morozov
- `f-0336f767e732` (low): deferred; follow-up `git-model-integration-44ef99e2` (integrate test for a bolt started with
  `--isolated`); approved by Egor Morozov
- `f-dd5044302d9f` (low): deferred; follow-up `git-model-integration-44ef99e2` (`intent finish` reports unmerged
  `bolt/<bolt-id>` branches); approved by Egor Morozov
- `f-5e3d88dd1043` (low): deferred; follow-up `git-model-migration-44ef99e2` (v1 `base_branch` read as fallback or
  migrated before `status` compares); approved by Egor Morozov
- `f-a57d6bff14e3` (low, advisory, missing-test): deferred; the fail-closed refusal on a `bolt.md` that cannot be
  parsed at all (`start.ts:620`) has no test; follow-up `git-model-integration-44ef99e2`; approved by Egor Morozov
- `f-f2956cc39b06` (low, advisory, silent-failure): deferred; session-bolt exclusivity still skips unparsable records
  of bolts without the intent hash (`start.ts:601`); follow-up `git-model-migration-44ef99e2` (legacy-path-removal);
  approved by Egor Morozov

### Pre-existing

None

## Test Lock Epochs and Amendments

| Epoch | Kind | Findings or conflict | Files | Approved by |
|-------|------|----------------------|-------|-------------|
| 1 | initial | - | CP-B | Egor Morozov |
| 2 | amendment | c-1a0d0a77ee26 (test-wrong) | `test/vendored-git-wiring-inception.test.ts` | Egor Morozov |
| 3 | extension | f-17ef6e6127d1, f-55f32264e34a, f-69a49d4b5915, f-9b00f85f831a | 4 new `*-findings.test.ts` files | gate (red --findings) |

Lock epoch 3 covers 490 files.

## Residual Risks

- Session bolts can never count as integrated, so they block dependent bolts and `intent finish`; out of scope by the
  plan and owned by `git-model-integration-44ef99e2`.
- Every configuration load, including the hook path, now runs `git check-ref-format` twice (in parallel) to validate
  `target_branch` and `remote`; the green gate passed with this cost, hook latency was not measured separately.
- `methodology-docs-skills-44ef99e2` must drop `integrate --stage inception` from the vendored review skill and revisit
  `test/vendored-git-wiring-inception.test.ts` (conflict c-1a0d0a77ee26).
- The deferred findings above, tracked in `git-model-integration-44ef99e2` and `git-model-migration-44ef99e2`.

## Manual Criteria

None

## CP-C Options

1 - **Approve**: record `aidlc-gate checkpoint --bolt git-model-branches-44ef99e2 --name report --approved-by <human>`,
    then run `aidlc-gate complete-check --bolt git-model-branches-44ef99e2` and
    `node .specsmd/aidlc/scripts/bolt-complete.cjs git-model-branches-44ef99e2`
2 - **Fix now**: grant one extra round (the single extra round is used; `aidlc-gate budget` first)
3 - **Accept**: `aidlc-gate finding accept --bolt git-model-branches-44ef99e2 --finding <f-id> --kind accepted --rationale <text> --approved-by <human>`
4 - **Defer**: `aidlc-gate finding accept --bolt git-model-branches-44ef99e2 --finding <f-id> --kind deferred --follow-up <text> --rationale <text> --approved-by <human>`
