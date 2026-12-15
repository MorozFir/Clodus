---
stage: test
bolt: autonomous-guard-rules-3bf017c1
created: 2026-12-15T18:20:00Z
---

# Test Plan - autonomous-guard

## Summary

Three new test files with 18 tests, one of them a fast-check property test and three of them the per-level parts of the
exhaustive parity table. The hook tests run `checkGit` on real temporary repositories (branch `feature/x`) with an
intent `requirements.md` (`autonomy:`, `git.target_branch`); the predicate tests call `decidePublish` and
`classifyPublishInvocation` on temporary roots; the parity test runs the hook and `runDecideAllowedCommand` on the same
repository. The callers and the role environment are passed explicitly (`vars`, `env`), so the tests do not depend on the
environment of the test process. One stub file was written: `src/autonomy/publish-policy.ts`.

`push-mr-decision-parity#AC-4` holds already and is checked by existing, unchanged tests at the green gate (see Manual
Criteria); a new test for it could not fail before the implementation.

Red check (development, not the gate): `npx vitest run src/autonomy/publish-policy.test.ts
src/autonomy/push-mr-parity.test.ts src/hook/git-rules-autonomous-publish.test.ts` in `integrations/specsmd`: 3 files,
18 tests, 18 failed, each on an assertion or on `NotImplementedError` of the stub; no build, import or syntax error.

## Tests

- `integrations/specsmd/src/hook/git-rules-autonomous-publish.test.ts` - rule `human-only` for
  `aidlc-git publish --intent <id> --confirm` and `aidlc-git pr merge --intent <id> --confirm`: allowed at `autonomous`
  in every launcher form (also under `AIDLC_ROLE=coordinator`), denied with the level sentence at `supervised` and
  `assisted`, denied with the role-run text for `agentId` and a worker `AIDLC_ROLE`, release/hotfix denied, non-static,
  repeated or missing `--intent` and several commands denied, unreadable level denied naming the reason
  (`autonomous-publish-allowed#AC-1`..`AC-6`). Tests whose denial already holds include an allowed control case on the
  same fixture.
- `integrations/specsmd/src/autonomy/publish-policy.test.ts` - `classifyPublishInvocation` and `classifyCommandLine`
  name the seven push-mr commands (`push-mr-decision-parity#AC-1`); `decidePublish` and `decide-allowed --command`
  delegate only the two intent commands from the main session at `autonomous`, `--kind push-mr` and a worker role stay
  human (`push-mr-decision-parity#AC-2`); target limit: protected target other than the configured one denied and named,
  `dev` and non-protected targets allowed, missing `git:` block and invalid `git.yaml` denied
  (`autonomous-target-limit#AC-1`..`AC-3`); property: worker and role callers denied for any level and target
  (`autonomous-publish-allowed#AC-3`).
- `integrations/specsmd/src/autonomy/push-mr-parity.test.ts` - table level x caller x command x target (3 x 3 x 7 x 3):
  the hook matches the expected answer of the stories and, for the main session and the worker role, `decide-allowed`
  answers `coordinator` exactly when the hook allows; a role run (`agentId`) is hook-only and asserted as a denial
  (`push-mr-decision-parity#AC-3`).

## Stubs

- `integrations/specsmd/src/autonomy/publish-policy.ts` - exports `PublishCaller`, `PublishInvocation`, `PushMrCommand`,
  `PublishRequest`, `PublishDecision`, `classifyPublishInvocation(invocation): PushMrCommand | null` (throws
  `NotImplementedError`) and `decidePublish({ root, caller, invocation }): Promise<PublishDecision>` (rejects with
  `NotImplementedError`).

The tests also rely on the planned changes outside the stub: `GitContext.vars` (passed by the tests to `checkGit`), tool
`glab`, the seven push-mr names of `classifyCommandLine` and `decide-allowed` answering push-mr through `decidePublish`
when `--command` is given (`coordinator autonomous.push-mr`, else `human always-human.push-mr`).

## Traceability

```yaml aidlc-traceability
schema: aidlc-traceability/v1
criteria:
  "autonomous-publish-allowed#AC-1":
    tests:
      - "integrations/specsmd/src/hook/git-rules-autonomous-publish.test.ts::autonomous publish: allowed forms (autonomous-publish-allowed AC-1) > autonomous-publish-allowed AC-1 allows publish and pr merge at autonomous in every launcher form"
  "autonomous-publish-allowed#AC-2":
    tests:
      - "integrations/specsmd/src/hook/git-rules-autonomous-publish.test.ts::autonomous publish: lower levels (autonomous-publish-allowed AC-2) > autonomous-publish-allowed AC-2 denies at supervised and assisted with the level sentence"
  "autonomous-publish-allowed#AC-3":
    tests:
      - "integrations/specsmd/src/hook/git-rules-autonomous-publish.test.ts::autonomous publish: role runs and workers (autonomous-publish-allowed AC-3) > autonomous-publish-allowed AC-3 denies a role run and a worker at every level"
      - "integrations/specsmd/src/autonomy/publish-policy.test.ts::callers other than the main session (autonomous-publish-allowed AC-3) > autonomous-publish-allowed AC-3 property: a worker or role caller is denied for any level and target"
  "autonomous-publish-allowed#AC-4":
    tests:
      - "integrations/specsmd/src/hook/git-rules-autonomous-publish.test.ts::autonomous publish: release and hotfix (autonomous-publish-allowed AC-4) > autonomous-publish-allowed AC-4 denies release and hotfix publish at every level"
  "autonomous-publish-allowed#AC-5":
    tests:
      - "integrations/specsmd/src/hook/git-rules-autonomous-publish.test.ts::autonomous publish: intent value and command count (autonomous-publish-allowed AC-5) > autonomous-publish-allowed AC-5 denies a non-static, repeated or missing intent and several commands"
  "autonomous-publish-allowed#AC-6":
    tests:
      - "integrations/specsmd/src/hook/git-rules-autonomous-publish.test.ts::autonomous publish: unreadable level (autonomous-publish-allowed AC-6) > autonomous-publish-allowed AC-6 denies an unreadable level and names the reason"
  "autonomous-target-limit#AC-1":
    tests:
      - "integrations/specsmd/src/autonomy/publish-policy.test.ts::target branch of the intent (autonomous-target-limit) > autonomous-target-limit AC-1 denies a protected target other than the configured one and names it"
  "autonomous-target-limit#AC-2":
    tests:
      - "integrations/specsmd/src/autonomy/publish-policy.test.ts::target branch of the intent (autonomous-target-limit) > autonomous-target-limit AC-2 allows dev and non-protected targets at autonomous"
  "autonomous-target-limit#AC-3":
    tests:
      - "integrations/specsmd/src/autonomy/publish-policy.test.ts::target branch of the intent (autonomous-target-limit) > autonomous-target-limit AC-3 denies an unreadable target"
  "push-mr-decision-parity#AC-1":
    tests:
      - "integrations/specsmd/src/autonomy/publish-policy.test.ts::push-mr commands (push-mr-decision-parity AC-1) > push-mr-decision-parity AC-1 classifies the seven push-mr commands"
      - "integrations/specsmd/src/autonomy/publish-policy.test.ts::push-mr commands (push-mr-decision-parity AC-1) > push-mr-decision-parity AC-1 classifyCommandLine names the seven push-mr commands with kind push-mr"
  "push-mr-decision-parity#AC-2":
    tests:
      - "integrations/specsmd/src/autonomy/publish-policy.test.ts::delegation of the intent commands (push-mr-decision-parity AC-2) > push-mr-decision-parity AC-2 delegates only the two intent commands"
      - "integrations/specsmd/src/autonomy/publish-policy.test.ts::delegation of the intent commands (push-mr-decision-parity AC-2) > push-mr-decision-parity AC-2 the intent commands stay with the human below autonomous"
      - "integrations/specsmd/src/autonomy/publish-policy.test.ts::delegation of the intent commands (push-mr-decision-parity AC-2) > push-mr-decision-parity AC-2 decide-allowed delegates only the intent commands given by --command"
  "push-mr-decision-parity#AC-3":
    tests:
      - "integrations/specsmd/src/autonomy/push-mr-parity.test.ts::push-mr parity of the hook and decide-allowed (push-mr-decision-parity AC-3) > push-mr-decision-parity AC-3 hook and decide-allowed agree over caller x command x target at level supervised"
      - "integrations/specsmd/src/autonomy/push-mr-parity.test.ts::push-mr parity of the hook and decide-allowed (push-mr-decision-parity AC-3) > push-mr-decision-parity AC-3 hook and decide-allowed agree over caller x command x target at level assisted"
      - "integrations/specsmd/src/autonomy/push-mr-parity.test.ts::push-mr parity of the hook and decide-allowed (push-mr-decision-parity AC-3) > push-mr-decision-parity AC-3 hook and decide-allowed agree over caller x command x target at level autonomous"
  "push-mr-decision-parity#AC-4":
    manual: "Raising the level already is a human decision; the behavior is held by existing unchanged tests (integrations/specsmd/src/hook/bash-rules-autonomy.test.ts: worker-human-only-guard AC-9 and AC-3; autonomy/*.test.ts including autonomy-level.test.ts > autonomy set and decide-allowed.test.ts), which pass before the implementation and so cannot be red-gate tests; checked by the green gate run and at CP-C by confirming the bolt diff leaves those files unchanged"
properties:
  - { ref: "autonomous-publish-allowed#AC-3", test: "integrations/specsmd/src/autonomy/publish-policy.test.ts::callers other than the main session (autonomous-publish-allowed AC-3) > autonomous-publish-allowed AC-3 property: a worker or role caller is denied for any level and target" }
  - { ref: "push-mr-decision-parity#AC-3", test: "integrations/specsmd/src/autonomy/push-mr-parity.test.ts::push-mr parity of the hook and decide-allowed (push-mr-decision-parity AC-3) > push-mr-decision-parity AC-3 hook and decide-allowed agree over caller x command x target at level autonomous" }
extensions:
  "f-d0ebadf3e9c5":
    tests:
      - "integrations/specsmd/src/autonomy/push-mr-parity-lines.test.ts::push-mr parity on cd- and assignment-prefixed lines (push-mr-decision-parity AC-3) > push-mr-decision-parity AC-3 decide-allowed answers human for publish after cd as the hook denies it"
      - "integrations/specsmd/src/autonomy/push-mr-parity-lines.test.ts::push-mr parity on cd- and assignment-prefixed lines (push-mr-decision-parity AC-3) > push-mr-decision-parity AC-3 decide-allowed answers human for pr merge after cd as the hook denies it"
      - "integrations/specsmd/src/autonomy/push-mr-parity-lines.test.ts::push-mr parity on cd- and assignment-prefixed lines (push-mr-decision-parity AC-3) > push-mr-decision-parity AC-3 decide-allowed answers human for pr merge with an assignment as the hook denies it"
      - "integrations/specsmd/src/autonomy/push-mr-parity-lines.test.ts::push-mr parity on cd- and assignment-prefixed lines (push-mr-decision-parity AC-3) > push-mr-decision-parity AC-3 decide-allowed answers human for publish with an assignment as the hook denies it"
    epoch: 2
```

## Properties

- `autonomous-publish-allowed#AC-3`: For any level and target, a role run or worker caller SHALL be denied -
  `integrations/specsmd/src/autonomy/publish-policy.test.ts::callers other than the main session (autonomous-publish-allowed AC-3) > autonomous-publish-allowed AC-3 property: a worker or role caller is denied for any level and target`;
  generator: fast-check over level {supervised, assisted, autonomous} x target {dev, main, feature/umbrella} x caller
  {worker, role} x command {publish, pr merge}, 30 runs; before the property a control call asserts that the main
  session is allowed `publish` at `autonomous` with target `dev`, so the denials come from the caller (and the red run
  fails on the `NotImplementedError` sentinel rather than on the fast-check wrapper).
- `push-mr-decision-parity#AC-3`: For any level, caller, push-mr command and target, the hook SHALL deny exactly when
  `decide-allowed` answers `human` -
  `integrations/specsmd/src/autonomy/push-mr-parity.test.ts::push-mr parity of the hook and decide-allowed (push-mr-decision-parity AC-3) > push-mr-decision-parity AC-3 hook and decide-allowed agree over caller x command x target at level autonomous`
  (with its `supervised` and `assisted` siblings); generator: exhaustive enumeration of the finite domain, level (3) x
  caller {main, worker, role} x the seven push-mr commands x target {dev, main, feature/umbrella}.

## Manual Criteria

- `push-mr-decision-parity#AC-4`: the behavior already holds, so a new test would pass before the implementation and
  fail the red gate; it is held by the existing unchanged tests
  `integrations/specsmd/src/hook/bash-rules-autonomy.test.ts::worker-human-only-guard AC-9 raising the level with aidlc-run autonomy set is denied for every caller and lowering is allowed to the coordinator`,
  `integrations/specsmd/src/hook/bash-rules-autonomy.test.ts::worker-human-only-guard AC-3 a worker is denied aidlc-run answer, inbox and autonomy set and may ask and read`
  and the `autonomy/*.test.ts` suite; checked by the green gate run and at CP-C (bolt diff leaves those files unchanged).

## Extensions

Tests added in the verify loop, one entry per load-bearing finding. Record the same links in the `extensions` map of
the traceability block with the lock epoch that included them.

- `f-d0ebadf3e9c5` (epoch 2, `push-mr-decision-parity#AC-3`; same cause as `f-ad519d9366ec`): decide-allowed delegates
  cd- or assignment-prefixed publish lines the hook denies - new file
  `integrations/specsmd/src/autonomy/push-mr-parity-lines.test.ts`, level `autonomous`, target `dev`, main session, each
  test with a bare-form control (hook allows, decide-allowed `coordinator`), then the hook denies the prefixed line and
  decide-allowed must answer `human`:
  - `integrations/specsmd/src/autonomy/push-mr-parity-lines.test.ts::push-mr parity on cd- and assignment-prefixed lines (push-mr-decision-parity AC-3) > push-mr-decision-parity AC-3 decide-allowed answers human for publish after cd as the hook denies it`
  - `integrations/specsmd/src/autonomy/push-mr-parity-lines.test.ts::push-mr parity on cd- and assignment-prefixed lines (push-mr-decision-parity AC-3) > push-mr-decision-parity AC-3 decide-allowed answers human for pr merge after cd as the hook denies it`
  - `integrations/specsmd/src/autonomy/push-mr-parity-lines.test.ts::push-mr parity on cd- and assignment-prefixed lines (push-mr-decision-parity AC-3) > push-mr-decision-parity AC-3 decide-allowed answers human for pr merge with an assignment as the hook denies it`
  - `integrations/specsmd/src/autonomy/push-mr-parity-lines.test.ts::push-mr parity on cd- and assignment-prefixed lines (push-mr-decision-parity AC-3) > push-mr-decision-parity AC-3 decide-allowed answers human for publish with an assignment as the hook denies it`

  Repro check: `npx vitest run src/autonomy/push-mr-parity-lines.test.ts` in `integrations/specsmd`: 1 file, 4 tests,
  4 failed, each on the assertion `decide-allowed <line>: expected 'coordinator' to be 'human'`.
