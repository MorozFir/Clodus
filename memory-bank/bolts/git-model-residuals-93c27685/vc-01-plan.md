---
stage: plan
bolt: git-model-residuals-93c27685
created: 2026-11-02T01:30:00Z
---

# Plan - git-model

## Objective

Close the residual defects of the git model (FR-8) in two stories: `git-finish-checks-and-scans` (finish checks and
fail-closed scans see unmerged `bolt/<id>` branches and legacy bolts, legacy branch names match exactly) and
`git-integration-robustness` (integrate of isolated bolts tested, history read bounded, ENOTDIR, deterministic deciding
record, refusal reasons name the real cause, settlement of every listed finding).

## Triage of the listed findings (topic branch code)

Every finding id of FR-8 for the unit ends in exactly one state; the final record is written to
`vc-03-implementation-notes.md`.

| Finding | Claim | State | Evidence |
|---------|-------|-------|----------|
| f-0336f767e732 | no test of integrate of an isolated bolt (`bolt/<bolt-id>`) | already closed | `commands/integrate-single-merge.test.ts` "single-merge-integration#AC-2 the merge commit has the subject ... and exactly the trailers Bolt and Intent" |
| f-5e3d88dd1043 | status ignores `base_branch` of a v1 block | already closed | `commands/status-converted-blocks.test.ts` "f-5e3d88dd1043 configurable-target-branch#AC-6 ... refused until its block is converted" |
| f-a57d6bff14e3 | refusal on an unparsable `bolt.md` of a session scan untested | already closed | `commands/start-session-unparsable-record.test.ts` "f-a57d6bff14e3 session-bolt-on-topic#AC-5" |
| f-dd5044302d9f | `intent finish` ignores unmerged `bolt/<id>` | already closed for a recorded branch (`commands/finish-git-state.test.ts` "f-dd5044302d9f a recorded bolt/<bolt-id> ... is reported"); remaining gap (branch not recorded in `git.branch`) is fixed here | new test `finish/checks-bolt-branches.test.ts` |
| f-f2956cc39b06 | session scan skips unreadable records of ids without the hash | already closed | `commands/start-legacy-unreadable.test.ts` "f-f2956cc39b06 session-bolt-on-topic#AC-5" |
| f-11e061bfe38e | branch matcher reads an id out of a branch name | already closed | `ids/check-old-work-branch.test.ts` "f-11e061bfe38e an old work branch without a record does not take the bolt id" |
| f-1b791c22b805 | verify-loop scan skips unreadable records of legacy intents | already closed | `state/verify-loop-legacy.test.ts` "f-1b791c22b805 f-a14bd50653ee upstream-sync-policy#AC-3" |
| f-a14bd50653ee | same, plus a missing `bolt.md` next to an active `state.json` | already closed | `state/verify-loop-legacy.test.ts` "f-a14bd50653ee upstream-sync-policy#AC-3 ..." |
| f-d8ec12211553 | integration history read is unbounded | fixed | new test `state/integration-history.test.ts` |
| f-387cef3bfbf2 | `assertNoActiveSession` fails with ENOTDIR on an identifier-named file | fixed | new test `commands/start-scan-enotdir.test.ts` |
| f-5a0a9008082e | no test of `intent start` on a v1 or unmarked block | already closed by behaviour (`start.ts` refusal, `legacy-intent-refusal.test.ts` for the shared message); a regression test is added in `commands/start-intent-unconverted.test.ts` | the new test passes before the change, so it is not a planned red test |
| f-65d4bb85df9a | status refusal hides the parse error of the record | fixed | new test `commands/status-unreadable-record.test.ts` |
| f-b58c0af0edd0 | deciding record chosen by worktree order | fixed | new test `commands/status-deciding-record.test.ts` |

## Criteria

### git-finish-checks-and-scans

- `git-finish-checks-and-scans#AC-1`: **Given** an unmerged `bolt/<id>` branch, **When** `intent finish` runs its checks, **Then** it is reported and blocks
- `git-finish-checks-and-scans#AC-2`: **Given** bolts of legacy unhashed intents, **When** the fail-closed scans run, **Then** they are included, not skipped
- `git-finish-checks-and-scans#AC-3`: **Given** legacy branch names, **When** matched, **Then** the match is exact
- Edge cases: `none`

### git-integration-robustness

- `git-integration-robustness#AC-1`: **Given** an isolated bolt, **When** `integrate` runs in a test, **Then** the merge commit and trailer are verified
- `git-integration-robustness#AC-2`: **Given** a long integration history, **When** read, **Then** the read is bounded
- `git-integration-robustness#AC-3`: **Given** an identifier-named file in a directory path, **When** scanned, **Then** ENOTDIR does not surface; the deciding record is chosen deterministically, not by worktree order; refusal reasons name the real cause
- `git-integration-robustness#AC-4`: **Given** the FR-8 findings, **When** the unit is settled, **Then** every listed finding id ends in exactly one of `fixed` (a repro test that failed before passes after), `already closed` (the closing test is named) or `accepted` (documented limit with rationale), recorded in the implementation notes of the owning bolt
- Edge cases: `none`

## Scope

Profile: `ts`

- `production_globs`: `integrations/specsmd/src/**/*.ts` (profile default); this bolt changes `src/git/finish/checks.ts`, `src/git/state/integration.ts`, `src/git/commands/start.ts`, `src/git/commands/status.ts`, `src/git/commands/status-sources.ts`, `src/git/commands/integrate-resolve.ts`
- `test_globs`: profile defaults (`integrations/specsmd/**/*.test.ts`, `testdata/**`, `test-helpers.*`, `test/**`, `vitest.config.*`)
- `stub_files`: none (no new production module; every test goes through existing exports or the CLI and fails on an assertion)
- Public interfaces touched: `aidlc-git intent finish` (checks), `aidlc-git status` (deciding record, refusal text), `aidlc-git bolt start` (session scan), `IntegrationHistory.read` (arguments of `git log`, refusal on a failed or oversized walk), `readIntegrationIntent` (candidate order)

## Planned Traceability

| Criterion | Planned tests | Notes |
|-----------|---------------|-------|
| `git-finish-checks-and-scans#AC-1` | `finish/checks-bolt-branches.test.ts` :: unmerged `bolt/<id>` of a bolt of the intent whose record has `git.branch: null`; same with a record that names another branch | the recorded-branch case is closed by `finish-git-state.test.ts` (f-dd5044302d9f); the unrecorded case is new |
| `git-finish-checks-and-scans#AC-2` | manual | closed by `finish/checks-legacy-bolt.test.ts` and `state/verify-loop-legacy.test.ts`; shown at CP-C |
| `git-finish-checks-and-scans#AC-3` | manual | closed by `ids/check-old-work-branch.test.ts` and `ids/check.test.ts` (segment equality, no parsing); shown at CP-C |
| `git-integration-robustness#AC-1` | manual | closed by `commands/integrate-single-merge.test.ts` AC-2 (subject and trailers of the isolated bolt merge); shown at CP-C |
| `git-integration-robustness#AC-2` | `state/integration-history.test.ts` :: git log restricted to commits that carry a `Bolt` trailer or the integration subject; failed walk and oversized output refused with exit 3 naming the ref; lookups by trailer and by historical subject unchanged | |
| `git-integration-robustness#AC-3` | `commands/start-scan-enotdir.test.ts` :: regular file with a bolt-id name in `memory-bank/bolts` does not stop a session bolt start; `commands/status-deciding-record.test.ts` :: same choice for either creation order of the worktrees, v2 block preferred over v1; `commands/status-unreadable-record.test.ts` :: refusal names the parse error and file | |
| `git-integration-robustness#AC-4` | manual | the settlement table above is copied into `vc-03-implementation-notes.md`; checked at CP-C |

## Properties

- `git-integration-robustness#AC-3`: For any order of the registered worktrees that hold the record of an intent, `aidlc-git status` SHALL choose the same deciding record.
- `git-integration-robustness#AC-2`: For any history, `IntegrationHistory.find` SHALL return the same integration as the unrestricted walk would.

## Security Surface

- Entry points: `aidlc-git intent finish`, `aidlc-git status`, `aidlc-git bolt start`, `aidlc-git integrate`, `aidlc-git sync` (arguments, ids, branch names)
- Trust boundaries: file names under `memory-bank/bolts`, `bolt.md` and `requirements.md` frontmatter, branch names, commit messages of the history
- Sinks: `git log` arguments (fixed patterns, no user text), refusal messages (include file paths and parse errors from the records), no new writes

## Loop Settings

- Review: one review round after the green gate, at the end of the bolt (`loop.rule_version` 2 of the snapshot)
- `max_fix_passes`: 1 (project default kept)
- Justification: six small behavioural changes in existing modules, six new test files, no new interface; the default pass covers a confirmed finding of the single review.

## Loop Overrides

none

## Prior Decisions

`memory-bank/standards/decision-index.md` does not exist; no prior decisions constrain the bolt. Rules from `CLAUDE.md` apply: bilingual comments, dry commit text, no mention of agents in project artifacts outside the agent locations.
