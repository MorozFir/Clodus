---
stage: test
bolt: human-interface-stop-hook-coordinator-93c27685
created: 2026-11-05T14:50:00Z
---

# Test Plan - human-interface

## Summary

One test file, `integrations/specsmd/src/hook/stop-hook-coordinator.test.ts`, holds 15 tests in two describe blocks,
one for each criterion. AC-1 has 8 tests: 5 from a table over the automatic phases, 2 example tests and 1 property test
(fast-check, run with `fc.check` and asserted with `expect` so that a counterexample fails an assertion). AC-2 has 7
tests: 4 from a table over records that name no worktree, plus 3 example tests. The tests call the existing export
`mainStop` of `session.ts` and use `discoverActive` of `active.ts` only as a precondition in the property. The plan adds
no interfaces, so no stubs were written.

Fixture: `makeHookRepo` creates the coordinator repository (the topic worktree), and the session runs in it
(`CLAUDE_PROJECT_DIR` is stubbed to its real path). An isolated bolt gets a real linked worktree on `bolt/<bolt>`
(`git worktree add`) in a separate temp directory. Its `bolt.md` in the coordinator has a `git:` block of schema
`aidlc-git-state/v2` with `provider`, `branch`, `worktree` and `base_commit`. A session bolt records the session root as
`worktree`.

Expected behavior, taken from the story and the interpretation in `vc-01-plan.md`:

- A bolt is isolated when the real path of its recorded `worktree` differs from the real path of the work tree root of
  the session. For an isolated bolt in an automatic phase, the stop is allowed and nothing changes: `state.json` keeps
  the same bytes, no file is added to `verification/`, and the verification lock is not taken.
- A bolt whose recorded worktree has the same real path as the session root is a session bolt. A bolt without a
  readable `git:` block is treated the same way. Such a bolt still blocks once per phase entry, and the reason names that
  bolt.

All 15 tests fail on the current code with an `AssertionError`. The cause is always the same: `mainStop` blocks on the
first active bolt in an automatic phase, whatever its worktree is.

- AC-1 tests get `block` where `allow` is expected. The lock test gets the message "cannot take the verification lock".
- Every AC-2 test also has an isolated bolt `alpha-worker-bolt`, which sorts before the session bolt
  `beta-session-bolt`. The current code therefore blocks on the isolated bolt and names it in the reason.

A test with a single session bolt would pass today. The existing `session.test.ts` already covers that case
("blocks once in phase %s with the next command"), so it is not repeated here.

## Tests

- `integrations/specsmd/src/hook/stop-hook-coordinator.test.ts`, `stop-hook-coordinator-session#AC-1`, 8 tests:
  - For each automatic phase (`implementing`, `verifying`, `triaging`, `deciding`, `extending-tests`): two stops of the
    coordinator are both allowed, `state.json` keeps its bytes and the `verification/` listing does not change.
  - The recorded worktree is a symlink outside the root whose target is the bolt worktree: the stop is allowed and the
    state keeps its bytes. The comparison is by real path, and the target differs from the root.
  - The verification lock of the isolated bolt is held, as a worker gate command would hold it: the stop is allowed and
    nothing about the lock is reported. This shows that the hook does not try to take the lock or write the state.
  - Property: for any automatic phase and round 0..50, the stop is allowed and the state keeps its bytes.
- `integrations/specsmd/src/hook/stop-hook-coordinator.test.ts`, `stop-hook-coordinator-session#AC-2`, 7 tests:
  - Phase-entry cycle of a session bolt whose recorded worktree is the session root, with an isolated bolt also
    active: block (the reason names the session bolt), allow, then block and allow again after the loop re-enters
    `verifying`. That gives 2 `stop-blocked` events, and the state of the isolated bolt keeps its bytes.
  - Records that name no worktree: no `bolt.md`, a `bolt.md` without a `git:` block, a `git:` block without `worktree`,
    and a frontmatter that is not valid YAML. Each one blocks for that bolt with 1 `stop-blocked` event, and the
    isolated bolt is not touched.
  - Mixed session: the stop comes from the subdirectory `docs/` of the root. The session bolt (in `deciding`) blocks,
    and the reason does not name the isolated bolt. This test shows that the session root is the work tree root, not
    `cwd` itself.
  - The session bolt records a symlink whose target is the session root: it blocks, because the real paths are equal.

## Stubs

None. `stub_files` in the plan is `[]`, and the tests use only existing exports.

## Traceability

```yaml aidlc-traceability
schema: aidlc-traceability/v1
criteria:
  "stop-hook-coordinator-session#AC-1":
    tests:
      - "integrations/specsmd/src/hook/stop-hook-coordinator.test.ts::coordinator stop with an isolated bolt (stop-hook-coordinator-session#AC-1) > allows the stop and mutates no state for an isolated bolt in phase implementing"
      - "integrations/specsmd/src/hook/stop-hook-coordinator.test.ts::coordinator stop with an isolated bolt (stop-hook-coordinator-session#AC-1) > allows the stop and mutates no state for an isolated bolt in phase verifying"
      - "integrations/specsmd/src/hook/stop-hook-coordinator.test.ts::coordinator stop with an isolated bolt (stop-hook-coordinator-session#AC-1) > allows the stop and mutates no state for an isolated bolt in phase triaging"
      - "integrations/specsmd/src/hook/stop-hook-coordinator.test.ts::coordinator stop with an isolated bolt (stop-hook-coordinator-session#AC-1) > allows the stop and mutates no state for an isolated bolt in phase deciding"
      - "integrations/specsmd/src/hook/stop-hook-coordinator.test.ts::coordinator stop with an isolated bolt (stop-hook-coordinator-session#AC-1) > allows the stop and mutates no state for an isolated bolt in phase extending-tests"
      - "integrations/specsmd/src/hook/stop-hook-coordinator.test.ts::coordinator stop with an isolated bolt (stop-hook-coordinator-session#AC-1) > allows the stop of the coordinator when the isolated bolt worktree path is a symlink to a different directory"
      - "integrations/specsmd/src/hook/stop-hook-coordinator.test.ts::coordinator stop with an isolated bolt (stop-hook-coordinator-session#AC-1) > allows the stop without taking the verification lock of the isolated bolt"
      - "integrations/specsmd/src/hook/stop-hook-coordinator.test.ts::coordinator stop with an isolated bolt (stop-hook-coordinator-session#AC-1) > allows the stop and leaves the state byte-identical for any automatic phase and any round of an isolated bolt"
  "stop-hook-coordinator-session#AC-2":
    tests:
      - "integrations/specsmd/src/hook/stop-hook-coordinator.test.ts::coordinator stop with a session bolt (stop-hook-coordinator-session#AC-2) > blocks once per phase entry for a session bolt whose recorded worktree is the session root"
      - "integrations/specsmd/src/hook/stop-hook-coordinator.test.ts::coordinator stop with a session bolt (stop-hook-coordinator-session#AC-2) > still blocks for a bolt without a git block: no bolt file"
      - "integrations/specsmd/src/hook/stop-hook-coordinator.test.ts::coordinator stop with a session bolt (stop-hook-coordinator-session#AC-2) > still blocks for a bolt without a git block: a bolt file without a git block"
      - "integrations/specsmd/src/hook/stop-hook-coordinator.test.ts::coordinator stop with a session bolt (stop-hook-coordinator-session#AC-2) > still blocks for a bolt without a git block: a git block without a worktree"
      - "integrations/specsmd/src/hook/stop-hook-coordinator.test.ts::coordinator stop with a session bolt (stop-hook-coordinator-session#AC-2) > still blocks for a bolt without a git block: a frontmatter that is not valid YAML"
      - "integrations/specsmd/src/hook/stop-hook-coordinator.test.ts::coordinator stop with a session bolt (stop-hook-coordinator-session#AC-2) > blocks for the session bolt when an isolated bolt of the same session is also active"
      - "integrations/specsmd/src/hook/stop-hook-coordinator.test.ts::coordinator stop with a session bolt (stop-hook-coordinator-session#AC-2) > blocks for a session bolt whose recorded worktree is a symlink to the session root"
properties:
  - { ref: "stop-hook-coordinator-session#AC-1", test: "integrations/specsmd/src/hook/stop-hook-coordinator.test.ts::coordinator stop with an isolated bolt (stop-hook-coordinator-session#AC-1) > allows the stop and leaves the state byte-identical for any automatic phase and any round of an isolated bolt" }
extensions: {}
```

## Properties

- `stop-hook-coordinator-session#AC-1`: For any automatic phase and any round, `mainStop` of a session whose root
  differs from the recorded worktree of the only active bolt SHALL return `allow` and leave `verification/state.json`
  byte-identical.
  - Test: `integrations/specsmd/src/hook/stop-hook-coordinator.test.ts::coordinator stop with an isolated bolt (stop-hook-coordinator-session#AC-1) > allows the stop and leaves the state byte-identical for any automatic phase and any round of an isolated bolt`
  - Generator: the phase is one of `implementing`, `verifying`, `triaging`, `deciding`, `extending-tests`, and the round
    is an integer from 0 to 50. Each sample rewrites the state of the isolated bolt.
  - Precondition (asserted): `discoverActive` sees the bolt with a valid state in the sampled phase, so a degraded state
    cannot make the property hold trivially. 25 runs.

## Manual Criteria

None. Both criteria are automated.

## Extensions

None yet.
