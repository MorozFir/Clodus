---
stage: plan
bolt: stability-scope-bolt-tests-e4146226
created: 2026-10-14T13:55:00Z
---

# Plan - stability-scope

## Objective

Limit the stability step of the green gate (`runGreenGate` in `integrations/specsmd/src/gate/tests/green.ts`) to the
tests of the bolt (story stability-bolt-tests, FR-1): the planned and finding-linked tests of the traceability block in
`vc-02-test-plan.md`, limited to locked ids. Today the step reruns every locked test of every test file changed since
`base_commit` (`changedLockedTests`), which after a merge of the base branch is the whole merge.

## Criteria

### stability-bolt-tests

- `stability-bolt-tests#AC-1`: **Given** a plan with criteria, property and extension tests and a lock that holds them plus other tests of changed files, **When** green runs the stability step, **Then** the rerun selection holds exactly the locked planned and extension ids
- `stability-bolt-tests#AC-2`: **Given** a planned id that is not in the lock, **When** the step runs, **Then** the id is not selected and does not appear in `flaky_tests` or `unreported_tests`
- `stability-bolt-tests#AC-3`: **Given** no traceability block or no locked bolt test, **When** the step runs, **Then** it is `n/a` with reason `no bolt tests`
- `stability-bolt-tests#AC-4`: **Given** selected ids that fail in one rerun or are absent from every rerun report, **When** the step runs, **Then** they are classed flaky or unreported as before
- Edge cases: none in the story. The interpretations below are part of the contract.

### Interpretations (contract for the test author and the implementer)

1. The plan is read from `memory-bank/bolts/<bolt>/vc-02-test-plan.md` under `options.cwd` (the path of
   `boltPaths(cwd, bolt).testPlanPath`); `GreenGateOptions` is unchanged. The block is parsed with
   `extractTraceability`; bolt ids are `plannedTests(t)` ids (criteria and property tests) plus `extensionTests(t)` ids
   (all epochs), each once. (AC-1)
2. The stability set is the bolt ids that are locked: `<path>::<name>` for a key `path` of `lock.files` and a name in
   its `tests`. The match is exact string equality. Whether the file changed since `base_commit` no longer matters;
   locked tests that are not bolt ids are never rerun. (AC-1, AC-2)
3. A missing plan file, a plan without a block, a malformed block (`TraceabilityError`) or an empty stability set gives
   the step `{ name: "stability", status: "n/a", detail: { reason: "no bolt tests" } }`; the gate continues with the
   coverage step, as for the current `n/a`. (AC-3)
4. For the stability set the rerun command, the regex selection (`selectionFor`), `stability_runs`, the flaky and
   unreported rules, `names_source` of each unreported entry (from its lock file entry), problem texts, sorting and the
   step detail (`runs`, `tests` = size of the set, `unreported`) are unchanged. (AC-4)
5. The selection passed to the runner is observable through the `{regex}` argument of `test_selected` (fake test tool
   of `test-helpers.ts` records its arguments). (AC-1, AC-2)

## Scope

Profile: `ts`

- `production_globs`: `integrations/specsmd/src/**/*.ts` (profile default)
- `test_globs`: profile defaults
- `stub_files`: none (the tests call the existing `runGreenGate`; no new export)
- Production file changed in stage 3 (owned path): `integrations/specsmd/src/gate/tests/green.ts` (stability set;
  `traceability.ts` is read only)

### Public interfaces

No signature change. Behaviour change of `runGreenGate`: the stability set and the `n/a` reason `no bolt tests`
(replaces `no new or changed tests`).

### Existing locked tests affected

Tests that exercise the stability step without a test plan (`green.test.ts` describe `stability (AC-3, EC)`,
`green-unreported.test.ts`, `green-unreported-edge.test.ts`, and any other found by the test author, including
`test/e2e`) would see `n/a`. The test author adapts their fixtures in stage 2 by writing a traceability block that
lists the tests they rerun, and changes the expected reason of the `n/a` case; their assertions on flaky and unreported
classification stay as they are (AC-4).

## Planned Traceability

New test file: `integrations/specsmd/src/gate/tests/green-stability-scope.test.ts` (temporary git repository, fake
test tool, `runGreenGate`).

| Criterion | Planned tests | Notes |
|-----------|---------------|-------|
| `stability-bolt-tests#AC-1` | planned criteria, property and extension ids are selected; other locked tests of a changed file are not; a locked planned test in a file unchanged since base is selected | regex argument of the reruns |
| `stability-bolt-tests#AC-2` | a planned id absent from the lock is not selected and is absent from `flaky_tests` and `unreported_tests`; the step passes | |
| `stability-bolt-tests#AC-3` | no plan file; plan without block; block whose ids are all unlocked: step `n/a`, reason `no bolt tests`, no rerun | |
| `stability-bolt-tests#AC-4` | a selected id failing in one rerun is flaky; a selected id absent from every rerun report is unreported with its `names_source` | existing stability tests keep covering the rest |

The test author sets the final titles; ids follow `<repo-relative file>::<titles joined with " > ">`, literal titles.

## Properties

- `stability-bolt-tests#AC-1`: For any partition of locked test names into bolt ids and other ids (plus unlocked
  planned ids), the stability selection SHALL contain exactly the locked bolt ids. A plain example check precedes
  `fc.assert`.

## Security Surface

- Entry point: `vc-02-test-plan.md` content (repository data, parsed with the existing YAML reader) and the lock.
- Sink: the test runner argument `{regex}` built by `selectionFor` from ids that are also lock entries, so plan text
  that is not a locked id never reaches the runner. No shell.
- Residual risk: a bolt can shrink the stability set by planning fewer tests; the plan is approved at CP-B.

## Loop Overrides

| Key | Value | Reason |
|-----|-------|--------|
| `profile` | `ts` | explicit; the default profile |
| `stub_files` | `[]` | no new interface |

## Prior Decisions

- `memory-bank/standards/decision-index.md`: none for this bolt.
- Gate pitfalls: literal titles, plain example before `fc.assert`, `conflict` only in `implementing`, chmod 755 of
  `githooks/*` under umask 002, compare locked ids with `npx vitest list --json` before green.

## Checkpoint Decisions

- CP-A: approved by Egor Morozov (delegated full-automation policy, recommended option "Approve").
- CP-B: approved by Egor Morozov (delegated policy, recommended option "Approve the oracle"); red-0-1 exit 0, 10 of
  10 planned tests failed with class `assertion`; lock epoch 1 (344 files: 247 runner, 97 scan).
- Conflict c-70f1e1e24874 (implementing, round 0): the adapted fixture of `green-unreported-edge.test.ts` appended a
  full id as a lock name; resolved `test-wrong` by Egor Morozov (delegated policy: fixture error, implementation and
  criterion agree); lock epoch 2 (amendment).
- green-0-1 exit 0 (stability 3 runs, 10 tests); reviewed tree 41d96ec14cd6.
- Round 1: verifiers run one at a time; 5 findings; refuted f-d3ffd97268c7, f-ca5aecb6c2db; decide escalated
  `decision-needed`. Dispositions by Egor Morozov (delegated policy): deferred f-079379637224 (plan not bound to the
  lock; fix outside the owned path), accepted f-48ad554ef35f and f-cdeef0c395a4; resumed; decide `done` (clean).
- CP-C: approved by Egor Morozov (delegated policy, recommended option "Approve"); complete-check exit 0.
