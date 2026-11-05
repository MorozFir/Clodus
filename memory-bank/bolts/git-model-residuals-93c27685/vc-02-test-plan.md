---
stage: test
bolt: git-model-residuals-93c27685
created: 2026-11-03T00:15:00Z
---

# Test Plan - git-model

## Summary

Six new test files under `integrations/specsmd/src/git/`, 16 tests: 11 planned red tests linked below (one fast-check
property, three exhaustive "either placement" tests of the deciding record) and 5 regression tests that pass before the
change and are not linked (they guard the fixtures and behaviour that the plan marks already closed). Every planned test
was run with `npx vitest run <file>` against the current topic code and fails on an assertion (exit code, refusal type,
refusal text, listed commits, chosen record); none fails on build, import or a crash. No stubs: every test goes through
existing exports (`IntegrationHistory.read`, `readIntegrationIntent`) or the in-process CLI (`intent finish`, `status`,
`bolt start`, `intent start`). Tests use real temporary repositories with a bare remote; the git runner of the history
tests delegates to `defaultGitRun` and records arguments and output.

## Tests

- `integrations/specsmd/src/git/finish/checks-bolt-branches.test.ts` - `intent finish` reports an unmerged
  `bolt/<bolt-id>` of a bolt of the intent as check `branch` and exits 3 when the record has `git.branch: null` and when
  it names the topic branch (session bolt); regression: the same complete intent without bolt branches exits 0
  (`git-finish-checks-and-scans#AC-1`, f-dd5044302d9f).
- `integrations/specsmd/src/git/state/integration-history.test.ts` - `git log` of `IntegrationHistory.read` gets
  `--grep` filters and lists only commits with a `Bolt` trailer or the integration subject; an `ExecError` with code
  `exec-output-limit` becomes a `RefusalError` (exit 3) naming the ref; property: `find` equals the newest commit with
  the exact trailer or subject (the unrestricted answer) and no plain commit is listed; regression: a non-zero `git log`
  is refused naming the ref, a trailer merge and a historical-subject merge are still found
  (`git-integration-robustness#AC-2`, f-d8ec12211553).
- `integrations/specsmd/src/git/commands/start-scan-enotdir.test.ts` - a regular file `core-file-1a2b3c4d` or
  `core-file` in `memory-bank/bolts` does not stop a session `bolt start` (exit 0, no ENOTDIR, block names the topic
  branch) (`git-integration-robustness#AC-3`, f-387cef3bfbf2).
- `integrations/specsmd/src/git/commands/status-deciding-record.test.ts` - current tree without the record, the main
  work tree and a linked worktree hold it: `status` chooses the v2 record over a v1 record and does not refuse, and among
  two v2 records chooses the one in the worktree named as `topic_worktree`, for both placements;
  `readIntegrationIntent` of a bolt target makes the same choice (`git-integration-robustness#AC-3`, f-b58c0af0edd0).
- `integrations/specsmd/src/git/commands/status-unreadable-record.test.ts` - an unterminated frontmatter of
  `requirements.md` in the current tree and on the topic tip: `status --intent` exits 3 with the convert instruction,
  the file path and the parse error `frontmatter is not terminated by a closing ---`
  (`git-integration-robustness#AC-3`, f-65d4bb85df9a).
- `integrations/specsmd/src/git/commands/start-intent-unconverted.test.ts` - regression only: `intent start` on a v1
  block and on a block without the schema marker exits 3 with the convert instruction and writes nothing
  (f-5a0a9008082e, settled as already closed under `git-integration-robustness#AC-4`).

## Stubs

none (`stub_files` of the plan is empty; no new production interface is needed).

## Traceability

The gates read exactly one fenced block with the info string `yaml aidlc-traceability` from this file, so keep a
single block and keep its keys unchanged. Test ids are `<file>::<full test name>`: the vitest full name joins the
describe and test titles with ` > `; Go uses `TestName/subtest`. Every criterion from `vc-01-plan.md` appears under
`criteria` with either `tests` or a `manual` reason. `criteria` stays a flat map keyed by criterion reference however
many criteria the bolt has; it is not split or paginated. Write `properties: []` when there are no property tests and
`extensions: {}` until the verify loop adds entries.

```yaml aidlc-traceability
schema: aidlc-traceability/v1
criteria:
  "git-finish-checks-and-scans#AC-1": { tests: ["integrations/specsmd/src/git/finish/checks-bolt-branches.test.ts::intent finish and unmerged bolt branches not recorded in git.branch > git-finish-checks-and-scans#AC-1 f-dd5044302d9f an unmerged bolt/<bolt-id> of a bolt of the intent whose record has git.branch null is reported as a failure of check branch and exits 3", "integrations/specsmd/src/git/finish/checks-bolt-branches.test.ts::intent finish and unmerged bolt branches not recorded in git.branch > git-finish-checks-and-scans#AC-1 f-dd5044302d9f an unmerged bolt/<bolt-id> of a session bolt whose record names the topic branch is reported as a failure of check branch and exits 3"] }
  "git-finish-checks-and-scans#AC-2": { manual: "already closed on the topic branch: finish/checks-legacy-bolt.test.ts (legacy-path-removal#AC-3), state/verify-loop-legacy.test.ts (f-1b791c22b805, f-a14bd50653ee) and commands/start-legacy-unreadable.test.ts (f-f2956cc39b06) include bolts of legacy unhashed intents in the fail-closed scans and pass before this bolt, so no red test can be written; the closing tests are named in vc-03-implementation-notes.md and shown at CP-C" }
  "git-finish-checks-and-scans#AC-3": { manual: "already closed on the topic branch: ids/check-old-work-branch.test.ts (f-11e061bfe38e) and ids/check.test.ts match legacy branch names by segment equality without reading an id out of a branch name and pass before this bolt; the closing tests are named in vc-03-implementation-notes.md and shown at CP-C" }
  "git-integration-robustness#AC-1": { manual: "already closed on the topic branch: commands/integrate-single-merge.test.ts single-merge-integration#AC-2 verifies the subject and exactly the trailers Bolt and Intent of the merge commit of an isolated bolt (f-0336f767e732) and passes before this bolt; the closing test is named in vc-03-implementation-notes.md and shown at CP-C" }
  "git-integration-robustness#AC-2": { tests: ["integrations/specsmd/src/git/state/integration-history.test.ts::bounded read of the integration history > git-integration-robustness#AC-2 f-d8ec12211553 git log gets --grep filters and lists only the commits with a Bolt trailer or the integration subject", "integrations/specsmd/src/git/state/integration-history.test.ts::bounded read of the integration history > git-integration-robustness#AC-2 f-d8ec12211553 an output of git log over the limit of exec is refused with exit 3 naming the ref", "integrations/specsmd/src/git/state/integration-history.test.ts::bounded read of the integration history, property > git-integration-robustness#AC-2 f-d8ec12211553 for any history find returns the newest commit with the exact trailer or subject, as the unrestricted walk, and no plain commit is listed"] }
  "git-integration-robustness#AC-3": { tests: ["integrations/specsmd/src/git/commands/start-scan-enotdir.test.ts::session bolt start and a file named like a bolt id > git-integration-robustness#AC-3 f-387cef3bfbf2 a regular file core-file-1a2b3c4d with the hash of the intent in memory-bank/bolts does not stop a session bolt start", "integrations/specsmd/src/git/commands/start-scan-enotdir.test.ts::session bolt start and a file named like a bolt id > git-integration-robustness#AC-3 f-387cef3bfbf2 a regular file core-file without a hash in memory-bank/bolts does not stop a session bolt start", "integrations/specsmd/src/git/commands/status-deciding-record.test.ts::status: the deciding record of an intent held only by other worktrees > git-integration-robustness#AC-3 f-b58c0af0edd0 a v2 record in the topic worktree and a v1 record in another worktree: status chooses the v2 record and does not refuse, for either placement", "integrations/specsmd/src/git/commands/status-deciding-record.test.ts::status: the deciding record of an intent held only by other worktrees > git-integration-robustness#AC-3 f-b58c0af0edd0 for either placement of two v2 records, status decides by the record in the worktree named as topic_worktree", "integrations/specsmd/src/git/commands/status-deciding-record.test.ts::integrate: the deciding record of an intent held only by other worktrees > git-integration-robustness#AC-3 f-b58c0af0edd0 for either placement of two v2 records, readIntegrationIntent of a bolt target returns the record in the worktree named as topic_worktree", "integrations/specsmd/src/git/commands/status-unreadable-record.test.ts::status and an intent record that cannot be parsed > git-integration-robustness#AC-3 f-65d4bb85df9a an unparsable requirements.md in every source refuses status with exit 3, the instruction to convert, the file and the parse error"] }
  "git-integration-robustness#AC-4": { manual: "settlement of the FR-8 finding ids is a record, not behaviour: the triage table of vc-01-plan.md is copied into vc-03-implementation-notes.md with each id as fixed (repro test named above), already closed (closing test named; f-5a0a9008082e also guarded by the regression commands/start-intent-unconverted.test.ts) or accepted; checked at CP-C" }
properties:
  - { ref: "git-integration-robustness#AC-2", test: "integrations/specsmd/src/git/state/integration-history.test.ts::bounded read of the integration history, property > git-integration-robustness#AC-2 f-d8ec12211553 for any history find returns the newest commit with the exact trailer or subject, as the unrestricted walk, and no plain commit is listed" }
  - { ref: "git-integration-robustness#AC-3", test: "integrations/specsmd/src/git/commands/status-deciding-record.test.ts::status: the deciding record of an intent held only by other worktrees > git-integration-robustness#AC-3 f-b58c0af0edd0 a v2 record in the topic worktree and a v1 record in another worktree: status chooses the v2 record and does not refuse, for either placement" }
  - { ref: "git-integration-robustness#AC-3", test: "integrations/specsmd/src/git/commands/status-deciding-record.test.ts::status: the deciding record of an intent held only by other worktrees > git-integration-robustness#AC-3 f-b58c0af0edd0 for either placement of two v2 records, status decides by the record in the worktree named as topic_worktree" }
  - { ref: "git-integration-robustness#AC-3", test: "integrations/specsmd/src/git/commands/status-deciding-record.test.ts::integrate: the deciding record of an intent held only by other worktrees > git-integration-robustness#AC-3 f-b58c0af0edd0 for either placement of two v2 records, readIntegrationIntent of a bolt target returns the record in the worktree named as topic_worktree" }
extensions: {}
```

## Properties

- `git-integration-robustness#AC-2`: For any history, `IntegrationHistory.find` SHALL return the same integration as
  the unrestricted walk would - `integrations/specsmd/src/git/state/integration-history.test.ts::bounded read of the integration history, property > git-integration-robustness#AC-2 f-d8ec12211553 for any history find returns the newest commit with the exact trailer or subject, as the unrestricted walk, and no plain commit is listed`;
  generator: linear histories of 1..6 commits drawn from plain, `Bolt` trailer of the bolt, trailer of another bolt,
  integration subject, subject of another intent, lowercase `bolt:` key; oracle: newest commit with the exact trailer or
  subject (the answer of the unrestricted walk); also asserts no plain commit is in the `git log` output; 12 runs.
- `git-integration-robustness#AC-3`: For any order of the registered worktrees that hold the record of an intent,
  `aidlc-git status` SHALL choose the same deciding record - the two `status` tests and the `readIntegrationIntent`
  test of `integrations/specsmd/src/git/commands/status-deciding-record.test.ts` listed above; generator: exhaustive
  over both placements (main work tree, first in `git worktree list`, or the linked worktree) of the topic record, with
  a v1 copy or a divergent v2 copy in the other tree.

## Manual Criteria

- `git-finish-checks-and-scans#AC-2`: already closed by `finish/checks-legacy-bolt.test.ts`,
  `state/verify-loop-legacy.test.ts` and `commands/start-legacy-unreadable.test.ts`, which pass before this bolt; no red
  test is possible; checked at CP-C.
- `git-finish-checks-and-scans#AC-3`: already closed by `ids/check-old-work-branch.test.ts` and `ids/check.test.ts`;
  checked at CP-C.
- `git-integration-robustness#AC-1`: already closed by `commands/integrate-single-merge.test.ts`
  (single-merge-integration#AC-2); checked at CP-C.
- `git-integration-robustness#AC-4`: settlement record in `vc-03-implementation-notes.md`, every FR-8 id in exactly one
  state; checked at CP-C.

## Extensions

none yet.
