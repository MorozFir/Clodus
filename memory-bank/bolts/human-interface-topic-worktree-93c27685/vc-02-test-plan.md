---
stage: test
bolt: human-interface-topic-worktree-93c27685
created: 2026-11-05T09:30:00Z
---

# Test Plan - human-interface

## Summary

One new test file, 5 tests, 1 property covered by a table of the finite set of path relations (no generator). Each
test fails against the current code on an assertion (`resolveCoordinatorRoot` returns the bolt worktree or a path
inside it; `aidlc-run ask` exits 0 and writes the log into the bolt worktree). No stubs: `stub_files` is `[]` and the
fix changes the existing exported function `resolveCoordinatorRoot`. No fixtures under `testdata/`: each case builds a
temporary coordinator repository with the question test helpers (`makeQuestionsRepo`, `requirementsText`), a bolt
worktree at `<parent>/wt` on `bolt/<BOLT>` with a valid gate state from `makeState`, and the directories, symlinks or
linked work trees of the relation after the bolt worktree exists.

Every case first checks, through `resolveTrustedLevel`, that the topic is trusted and names the expected path as
`coordinatorRoot`, so the test reaches the comparison in `resolveCoordinatorRoot`. The relative and symlink cases take
the branch-read path of `topicLevel` (the named directory exists but no listed worktree on the topic branch has that
path); one case takes the listed-worktree path (the topic branch checked out in a work tree nested in the bolt
worktree). The expected error is `AidlcError` with code `coordinator-root` whose message contains the resolved real
path, the bolt worktree and the trusted source, as fixed by the plan's design table.

AC-2 states unchanged behaviour, which passes before the change. Following the practice of
`human-interface-guard-high-fixes-93c27685`, its test is the property table of the plan: the outside relations
(absolute topic repository, sibling directory `wt-topic` sharing the bolt worktree prefix, sibling linked work tree on
the topic branch, relative `../wt-topic`, symlink to an outside directory) must be returned exactly as the trusted
topic names them, and the paired inside relations (`.`, `../wt`, symlink to the bolt worktree) must throw. The inside
rows make the test fail before the change; the outside rows guard against a prefix comparison or an over-broad check.

## Tests

- `integrations/specsmd/src/run/questions/topic-worktree.test.ts` - `resolveCoordinatorRoot` in a bolt worktree whose
  trusted topic worktree resolves to the bolt worktree or inside it rejects with the reason: relative
  `git.topic_worktree` `.`, `memory-bank`, `./memory-bank/intents`, `../wt`; absolute symlinks to the bolt worktree, to
  a directory inside it, and a path through a symlinked parent; the topic branch checked out in a work tree nested in
  the bolt worktree; `aidlc-run ask` (`.` and `memory-bank`) and `aidlc-run answer` (`.`) exit non-zero with
  `error: ...` naming the reason, create no log in the bolt worktree, the resolved path or the topic repository, and
  leave the answered log unchanged (`topic-worktree-not-bolt-worktree#AC-1`); outside relations are returned unchanged
  (`topic-worktree-not-bolt-worktree#AC-2`).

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
  "topic-worktree-not-bolt-worktree#AC-1":
    tests:
      - "integrations/specsmd/src/run/questions/topic-worktree.test.ts::topic-worktree-not-bolt-worktree#AC-1: a trusted topic worktree that resolves to the bolt worktree or inside it > f-45c73cae0411 throws when the relative topic worktree resolves to the bolt worktree or inside it"
      - "integrations/specsmd/src/run/questions/topic-worktree.test.ts::topic-worktree-not-bolt-worktree#AC-1: a trusted topic worktree that resolves to the bolt worktree or inside it > f-45c73cae0411 throws when a symlink resolves the topic worktree into the bolt worktree"
      - "integrations/specsmd/src/run/questions/topic-worktree.test.ts::topic-worktree-not-bolt-worktree#AC-1: a trusted topic worktree that resolves to the bolt worktree or inside it > f-45c73cae0411 throws when the topic worktree checked out on the topic branch lies inside the bolt worktree"
      - "integrations/specsmd/src/run/questions/topic-worktree.test.ts::topic-worktree-not-bolt-worktree#AC-1: a trusted topic worktree that resolves to the bolt worktree or inside it > f-45c73cae0411 aidlc-run ask and answer fail with the reason and write no log"
  "topic-worktree-not-bolt-worktree#AC-2":
    tests:
      - "integrations/specsmd/src/run/questions/topic-worktree.test.ts::topic-worktree-not-bolt-worktree#AC-2: a trusted topic worktree outside the bolt worktree > f-45c73cae0411 returns a topic worktree outside the bolt worktree unchanged and rejects every path relation inside it"
properties:
  - { ref: "topic-worktree-not-bolt-worktree#AC-1", test: "integrations/specsmd/src/run/questions/topic-worktree.test.ts::topic-worktree-not-bolt-worktree#AC-2: a trusted topic worktree outside the bolt worktree > f-45c73cae0411 returns a topic worktree outside the bolt worktree unchanged and rejects every path relation inside it" }
extensions: {}
```

## Properties

- `topic-worktree-not-bolt-worktree#AC-1`: for any trusted topic worktree path `p` and bolt worktree `w`,
  `resolveCoordinatorRoot` throws when `realpath(p)` equals `realpath(w)` or lies inside it, and returns `p` otherwise -
  `integrations/specsmd/src/run/questions/topic-worktree.test.ts::topic-worktree-not-bolt-worktree#AC-2: a trusted topic worktree outside the bolt worktree > f-45c73cae0411 returns a topic worktree outside the bolt worktree unchanged and rejects every path relation inside it`;
  generator: none, the finite set of relations is enumerated as a table (equal, equal through `../wt`, equal through a
  symlink; outside absolute, sibling sharing the prefix as a directory, as a linked work tree and as `../wt-topic`,
  symlink to an outside directory). The inside rows of the AC-1 tests (nested directories, symlink into a sub
  directory, symlinked parent, nested topic work tree) complete the table.

## Manual Criteria

- none

## Extensions

Tests added in the verify loop, one entry per load-bearing finding. Record the same links in the `extensions` map of
the traceability block with the lock epoch that included them.

- none
