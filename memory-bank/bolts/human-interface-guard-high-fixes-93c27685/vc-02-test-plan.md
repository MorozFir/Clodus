---
stage: test
bolt: human-interface-guard-high-fixes-93c27685
created: 2026-11-03T18:15:00Z
---

# Test Plan - human-interface

## Summary

Two new test files, 5 tests, 1 property covered by a cross-product table (the input domain is finite, so no
generator). Each test fails against the current code on an assertion. No stubs: `stub_files` is `[]` and both fixes
change existing exported functions. No fixtures under `testdata/`: the bolt worktree and topic are built per test in
temporary git repositories with the question test helpers (`makeQuestionsRepo`, `addWorktree`) and a gate state written
from `makeState`.

The planned test "still allows scripts that only print" is folded into the two AC-1 tests (each asserts the hidden
writes are problems and the print-only scripts `b}a;p`, `t}i;p`, `:}c;=`, `/x/{b};p`, `/x/{t};p`, `:a;N;ba`,
`:a;N;$!ba;p` stay `null`), following `human-interface-guards.test.ts`: a separate print-only test would pass before
the change and could not pass the red gate.

AC-3 states unchanged behaviour (a trusted topic gives its topic worktree). Its test also covers the case of the plan's
design table where the trusted topic is read from the topic branch alone and names no existing topic worktree
(`coordinatorRoot: null`): the bolt worktree must not be returned in its place, and an `AidlcError` is expected. That
case is what makes the AC-3 test fail before the change.

## Tests

- `integrations/specsmd/src/hook/guard-high-fixes.test.ts` - `sedScriptProblem` and `sedReadProblem` on every script
  `<prefix><label>}<text>;<writer>` with prefix in {``, `p;`, `1d;`}, label in {`b`, `t`, `T`, `:`}, text in {`a`, `i`,
  `c`}, writer in {`w f`, `W f`, `e ls`, `s/x/y/w f`} (144 scripts; read rule as `-n <script>`, `-n <script> src/x.ts`,
  `-n -e <script> src/x.ts`), and print-only scripts stay allowed (`guard-high-findings-fix#AC-1`).
- `integrations/specsmd/src/run/questions/guard-high-fixes.test.ts` - `resolveCoordinatorRoot` in a bolt worktree whose
  trusted topic fails closed (no gate state, base commit not in the repository, unreadable topic branch, detached
  `HEAD`) rejects with an `AidlcError` whose message contains the `fail-closed` reason of `resolveTrustedLevel`;
  `aidlc-run ask` and `aidlc-run answer` run there exit non-zero naming the reason and write neither the bolt worktree
  log nor the topic log (`guard-high-findings-fix#AC-2`); a trusted topic gives the topic worktree, and a trusted topic
  without an existing topic worktree never gives the bolt worktree (`guard-high-findings-fix#AC-3`).

## Stubs

- none (`stub_files: []`)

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
  "guard-high-findings-fix#AC-1":
    tests:
      - "integrations/specsmd/src/hook/guard-high-fixes.test.ts::guard-high-findings-fix#AC-1: sed labels followed by a closing brace and a text command > f-b2cca47e5002 reports a write after a label ended at a closing brace and a text command"
      - "integrations/specsmd/src/hook/guard-high-fixes.test.ts::guard-high-findings-fix#AC-1: sed labels followed by a closing brace and a text command > f-b2cca47e5002 reports the same scripts through the sed read rule"
  "guard-high-findings-fix#AC-2":
    tests:
      - "integrations/specsmd/src/run/questions/guard-high-fixes.test.ts::guard-high-findings-fix#AC-2: a bolt worktree whose trusted topic fails closed > f-4964e6c868b2 throws with the fail-closed reason in a bolt worktree whose topic cannot be resolved"
      - "integrations/specsmd/src/run/questions/guard-high-fixes.test.ts::guard-high-findings-fix#AC-2: a bolt worktree whose trusted topic fails closed > f-4964e6c868b2 aidlc-run ask and answer in a bolt worktree whose topic cannot be resolved fail with the reason and leave the bolt worktree log unchanged"
  "guard-high-findings-fix#AC-3":
    tests:
      - "integrations/specsmd/src/run/questions/guard-high-fixes.test.ts::guard-high-findings-fix#AC-3: a bolt worktree whose topic is trusted > f-4964e6c868b2 returns the topic worktree in a bolt worktree whose topic is trusted"
properties:
  - { ref: "guard-high-findings-fix#AC-1", test: "integrations/specsmd/src/hook/guard-high-fixes.test.ts::guard-high-findings-fix#AC-1: sed labels followed by a closing brace and a text command > f-b2cca47e5002 reports a write after a label ended at a closing brace and a text command" }
extensions: {}
```

## Properties

- `guard-high-findings-fix#AC-1`: for any label command `L` in {`b`, `t`, `T`, `:`}, any text command `X` in {`a`, `i`,
  `c`} and any write or run command `W` in {`w f`, `W f`, `e ls`, `s/x/y/w f`}, `sedScriptProblem` of `L}X;W` is
  non-null -
  `integrations/specsmd/src/hook/guard-high-fixes.test.ts::guard-high-findings-fix#AC-1: sed labels followed by a closing brace and a text command > f-b2cca47e5002 reports a write after a label ended at a closing brace and a text command`;
  generator: none, the full cross product (48 scripts, times 3 prefixes `""`, `p;`, `1d;`) is enumerated as a table.

## Manual Criteria

- none

## Extensions

Tests added in the verify loop, one entry per load-bearing finding. Record the same links in the `extensions` map of
the traceability block with the lock epoch that included them.

- none
