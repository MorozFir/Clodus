---
stage: report
bolt: git-cli-hardening-87d7fac1
created: 2026-10-11T04:10:00Z
---

# Verification Report - git-cli

Written from `aidlc-gate report --bolt git-cli-hardening-87d7fac1 --json`; the detailed finding list is in
`review-findings.md`.

## Summary

- **Bolt**: git-cli-hardening-87d7fac1
- **Base commit**: 136854384280be5a693359f99ea917cbc4b60666
- **Reviewed tree**: 77001a5c867a8df1f091833679b4d94704ded450 (green-1-1)
- **Rounds**: 2 (extra rounds granted: 1)
- **Last decision**: done (clean)
- **Findings**: 0 OPEN, 2 FIXED, 0 REFUTED, 14 ACCEPTED (13 deferred, 1 accepted)

## Rounds

| Round | Security | Functional | Edge-case | Findings ingested | Load-bearing open | Decision | Reasons |
|-------|----------|------------|-----------|-------------------|-------------------|----------|---------|
| 1 | ok | ok | ok | 12 | 1 | escalate | decision-needed |
| 2 | ok | ok | ok | 4 | 0 | done | clean |

Round 1 escalated for three findings that needed a decision (f-3dc034ae5e1a, f-80a5fd091fbc, f-0e13eb3f24f7); the first
two were accepted, one extra round fixed f-0e13eb3f24f7 and the load-bearing f-57a9a81a9067. Round 2 raised f-3d0cb919d2d6
and f-4b3740765c09 as decisions; both were deferred and the loop decided `done`.

## Gate Results

| Gate | Round | Attempt | Exit code | Result | Report |
|------|-------|---------|-----------|--------|--------|
| red | 0 | 1 | 3 | fail: 54 planned tests `missing` (test ids lacked the `integrations/specsmd/` prefix) | `verification/gates/red-0-1.json` |
| red | 0 | 2 | 3 | fail: same cause, fixed in `vc-02-test-plan.md` afterwards | `verification/gates/red-0-2.json` |
| red | 0 | 3 | 0 | pass: 54 planned tests failed by assertion | `verification/gates/red-0-3.json` |
| green | 0 | 1 | 0 | pass | `verification/gates/green-0-1.json` |
| red | 1 | 1 | 0 | pass: 3 finding tests failed by assertion | `verification/gates/red-1-1.json` |
| green | 1 | 1 | 0 | pass | `verification/gates/green-1-1.json` |

- Changed-line coverage: 0.9053 (344 of 380; threshold 0.8); changed-branch coverage: 0.8455 (104 of 123; threshold 0.75)
- Stability runs: 3 (280 tests), flaky tests: none
- Mutation: skipped (not configured, advisory)
- A first `green` run of round 0 was killed by Claude Code under system memory pressure (not a gate failure); it was rerun
  under the shared gate lock and the memory rule of the coordinator and passed.

## Findings by Status

### OPEN

None.

### FIXED

- f-57a9a81a9067 (low, `ac-not-met`, load-bearing): quoted `+++` header followed by a tab was not decoded; repro tests
  `src/git/finish/hardening-quoted-tab.test.ts` (2), fixed in round 1 (`finish/checks.ts`)
- f-0e13eb3f24f7 (medium): record commit subject of a local-merge integrate refused when `commit.types` lacks `docs`;
  repro test `src/git/commands/hardening-record-type.test.ts`, fixed in round 1 (`commands/integrate.ts`)

### REFUTED

None.

### ACCEPTED

New findings of this bolt (approved by Egor Morozov under the standing delegation of the coordinator):

- f-3dc034ae5e1a (accepted): pre-merge refusal of a missing record file is part of EC-20/EC-21; exit 3 is safer than merge and rollback
- f-80a5fd091fbc (accepted): legacy intent ids without a hash treat every unreadable `bolt.md` as a failure (fail closed)
- f-3d0cb919d2d6 (deferred): generated `docs(...)` stage commits of `aidlc-git commit` are refused when `commit.types` lacks `docs`; follow-up fix bolt: exempt them as merge and record subjects are, name `docs` in the `config init` warning
- f-4b3740765c09 (deferred): `src/hook` tests of other bolts keep attribution literals; follow-up bolt git-guards-repo-hooks-87d7fac1
- f-46d0ba74c562, f-492e5dc60baf, f-62b963bfe791, f-9dcf7bc54e1e, f-a095da03edfb, f-acb747b0dd3b, f-b1558a6d4ca9,
  f-c94be90a99d0, f-e58745d0a53a, f-ea2e5158224e (deferred, low or info): follow-up fix bolt of intent git-workflow-87d7fac1;
  rationales and follow-ups are in the ledger (silent omission for a corrupt tip tree, malformed `git:` block, rollback
  window, merge-base wording, missing tests of EC-20/EC-21/EC-2 boundary/EC-11 throw, pr-mode summary wording, NUL byte
  in the MR/PR body)

### Dispositions of the findings deferred by earlier bolts (AC-4)

Fixed with a test in this bolt (criterion, test file under `integrations/specsmd/src/git/`):

- f-c4f23cce0114, f-028af5b85ef8: AC-1, EC-1, EC-2, `commands/hardening-publish.test.ts`, `finish/publish-plan.test.ts`
- f-e78902014b78, f-f66088d62c97: AC-2, EC-3, EC-4, `commands/hardening-integrate.test.ts`, `commands/hardening-config.test.ts`
- f-c7849be211a8: AC-3, EC-5, literals rewritten in the git tests, scanner test `hardening-literals.test.ts`
- f-6a8f7535d056 (EC-8, `hardening-finish.test.ts`), f-876bbba18851 (EC-9, `finish/checks.test.ts`), f-8bce6f37b1aa and
  f-8dff5da1938a (EC-10, EC-11, `hardening-flow.test.ts`), f-8f3f2499490e (EC-12, `finish/checks.test.ts`), f-fcfd468ec9be
  (EC-13) and f-de8fe9d442ff (EC-14) (`hardening-publish.test.ts`)
- f-002c01c38cf2, f-b9d29ae08e82 (EC-16 rollback), f-59a8d1a5b5e9 (EC-17), f-78bdd1d9c8a9 (EC-18), f-9899c9e15a01 (EC-20),
  f-d27e74b16eb6 (EC-21), f-bc8547cf6577 (EC-22): `commands/hardening-integrate.test.ts`
- f-90f222fd3c26 (EC-19, `commands/hardening-commit.test.ts`), f-c079ed54d236 and f-da6e99d23d11 (EC-23, EC-24,
  `commands/hardening-status.test.ts`)
- Test-only fixes: f-3ac343c88f2d (EC-7, `createExclusive` exported and tested), f-6df4ac868282 (EC-6, assertion of the real
  refusal text), f-deb8946ee8e1 (EC-25, uncommitted-record test in `status-findings-sources.test.ts`)

Already fixed by an earlier bolt:

- f-48679257e9a9 (EC-26): `status` reads `bolt.md` through `SourceReader.document`, which warns with the path; `readBolts`
  no longer exists; two regression tests pass at red (evidence in `vc-02-test-plan.md`)

Accepted with a rationale:

- f-ae35343dd310 (EC-15): `start` commands fetch first by design (EC-2 of release-and-hotfix-flow); the statement in the notes
  of git-cli-delivery-87d7fac1 is wrong, behavior is correct, no code change
- Rerun part of f-002c01c38cf2 and f-b9d29ae08e82: the rollback covers every handled failure between merge and record; a
  run killed by a signal in that window cannot roll back, and the rerun still refuses with "nothing to integrate"; accepted

Not part of the list of the story but carried by the coordinator: f-27b9620de452 of bolt git-skill-wiring-skills-87d7fac1
(the inception stage commit of `aidlc-git commit` does not cover `memory-bank/bolts`) was not planned into a round of this
bolt; it is deferred with the follow-up "extend the inception stage paths of `aidlc-git commit` in a follow-up fix bolt".

### Pre-existing

None.

## Test Lock Epochs and Amendments

| Epoch | Kind | Findings or conflict | Files | Approved by |
|-------|------|----------------------|-------|-------------|
| 1 | initial | - | 247 files | CP-B Egor Morozov |
| 2 | extension | f-0e13eb3f24f7, f-57a9a81a9067 | `commands/hardening-record-type.test.ts`, `finish/hardening-quoted-tab.test.ts` | gate (loop decision) |

Existing tests were amended in place before lock epoch 1 (procedural, listed in `vc-02-test-plan.md` "Amendments of
existing tests"): the argv of the gh call, the docs mirror property test, the weak assertion of EC-6, and the attribution
literals of the git test files (with the renamed test ids listed there).

## Residual Risks

- `src/hook/git-rules.test.ts`, `src/hook/git-rules-findings.test.ts` and `src/hook/bash-rules.test.ts` (other bolt) still add
  attribution literals; `aidlc-git intent finish git-workflow-87d7fac1` reports them until git-guards-repo-hooks rewrites them (f-4b3740765c09)
- Generated `docs(...)` stage commits of `aidlc-git commit` still follow `commit.types` (f-3d0cb919d2d6): a configuration
  written by `config init --commit-type feat --commit-type fix` refuses `commit --stage`
- The local `commit-msg` hook of the repository may still refuse generated `merge(...)` and `docs(...)` subjects under a
  `commit.types` list without those types; that hook belongs to git-guards-repo-hooks
- `publish` accepts commits added after `finish` (tag behind the tip) by design; the MR/PR body describes the tagged diff
- The deferred lows listed above stay open as advisory items

## Manual Criteria

- `deferred-findings-git-cli#AC-3`, `#EC-5`: scanner test `hardening-literals.test.ts` passes; plain grep of `src/git` for the two default patterns is empty; verified by the functional verifier (compliant); hook tests excluded, see residual risks
- `deferred-findings-git-cli#AC-4`: dispositions above; pending CP-C approval
- `deferred-findings-git-cli#EC-6`, `#EC-25`: test-only fixes read by the functional verifier (compliant)
- `deferred-findings-git-cli#EC-15`: accepted, see above
- `deferred-findings-git-cli#EC-26`: already fixed, evidence above

## CP-C Options

1 - **Approve**: record `aidlc-gate checkpoint --bolt git-cli-hardening-87d7fac1 --name report --approved-by <human>`, then run
    `aidlc-gate complete-check --bolt git-cli-hardening-87d7fac1` and `node .specsmd/aidlc/scripts/bolt-complete.cjs git-cli-hardening-87d7fac1`
2 - **Fix now**: one extra round is not left (1 of 1 used)
3 - **Accept**: further accepts with `aidlc-gate finding accept`
4 - **Defer**: further deferrals with `--kind deferred --follow-up`

Recommended: 1 - Approve (no OPEN finding, loop decision `done`, residual risks tracked as follow-ups).
