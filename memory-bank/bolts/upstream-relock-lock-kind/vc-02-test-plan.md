---
stage: test
bolt: upstream-relock-lock-kind
created: 2026-10-11T20:30:00Z
---

# Test Plan - upstream-relock

## Summary

Three new test files, 32 tests, one property test. Unit tests build a temporary git repository, commit the upstream
change on a branch and write the merged files into the work tree. Command tests drive `aidlc-gate lock --upstream`
through the CLI on a locked project. Guard tests call `checkBash` for a role run and for the main session. The story has
no edge-case criteria. Stubs: `createUpstreamLock` and `CreateUpstreamLockOptions` in `lock.ts` (rejects with the
`NotImplementedError` sentinel), `LockAmendment` gains kind `upstream`, `ref` and `commit` in `types.ts`.

## Tests

- `integrations/specsmd/src/gate/tests/lock-upstream.test.ts` - createUpstreamLock acceptance, additive check of hand-merged files, refusals, byte equality, property, lock validator and schema, extension after the upstream epoch (AC-1, AC-2, AC-3, AC-4, AC-6)
- `integrations/specsmd/src/gate/loop/lock-upstream-command.test.ts` - the CLI form: epoch, state event, phases, refusals with unchanged files, written files, next green (AC-1, AC-3, AC-4, AC-6)
- `integrations/specsmd/src/hook/bash-rules-upstream.test.ts` - guard decisions for a role run and the main session (AC-5)

## Stubs

- `integrations/specsmd/src/gate/tests/lock.ts` - `CreateUpstreamLockOptions` and `createUpstreamLock`; returns a rejected promise with `NotImplementedError`
- `integrations/specsmd/src/gate/tests/types.ts` - `LockAmendment.kind` gains `"upstream"`, optional `ref` and `commit`; type only

## Traceability

The gates read exactly one fenced block with the info string `yaml aidlc-traceability` from this file, so keep a
single block and keep its keys unchanged. Test ids are `<file>::<full test name>`: the vitest full name joins the
describe and test titles with ` > `.

```yaml aidlc-traceability
schema: aidlc-traceability/v1
criteria:
  "upstream-lock-epoch#AC-1":
    tests:
      - "integrations/specsmd/src/gate/tests/lock-upstream.test.ts::createUpstreamLock > accepts added, modified and removed files equal to the ref and records the upstream entry"
      - "integrations/specsmd/src/gate/tests/lock-upstream.test.ts::createUpstreamLock > numbers the epoch after the previous one and keeps the earlier amendments"
      - "integrations/specsmd/src/gate/tests/lock-upstream.test.ts::createUpstreamLock > compares bytes of the file with the blob, not decoded text"
      - "integrations/specsmd/src/gate/loop/lock-upstream-command.test.ts::aidlc-gate lock --upstream > writes the upstream epoch in implementing and logs one lock event without moving the phase"
      - "integrations/specsmd/src/gate/loop/lock-upstream-command.test.ts::aidlc-gate lock --upstream > writes the upstream epoch in awaiting-human and keeps the escalation"
      - "integrations/specsmd/src/gate/loop/lock-upstream-command.test.ts::aidlc-gate lock --upstream > lets the next green gate pass after the upstream epoch"
  "upstream-lock-epoch#AC-2":
    tests:
      - "integrations/specsmd/src/gate/tests/lock-upstream.test.ts::createUpstreamLock > accepts a hand-merged modified file that keeps every test, assertion and adds no skip marker"
      - "integrations/specsmd/src/gate/tests/lock-upstream.test.ts::createUpstreamLock > refuses a hand-merged modified file that lost a locked test"
      - "integrations/specsmd/src/gate/tests/lock-upstream.test.ts::createUpstreamLock > refuses a hand-merged modified file with fewer assertions"
      - "integrations/specsmd/src/gate/tests/lock-upstream.test.ts::createUpstreamLock > refuses a hand-merged modified file that gains a skip marker"
  "upstream-lock-epoch#AC-3":
    tests:
      - "integrations/specsmd/src/gate/tests/lock-upstream.test.ts::createUpstreamLock > refuses an added file absent from the ref with one message naming the file"
      - "integrations/specsmd/src/gate/tests/lock-upstream.test.ts::createUpstreamLock > refuses an added file whose content differs from the ref"
      - "integrations/specsmd/src/gate/tests/lock-upstream.test.ts::createUpstreamLock > refuses a removed file that is present in the ref"
      - "integrations/specsmd/src/gate/tests/lock-upstream.test.ts::createUpstreamLock > refuses with exactly one message per refused file when several files are refused"
      - "integrations/specsmd/src/gate/tests/lock-upstream.test.ts::createUpstreamLock > refuses with one violation per file for any non-empty set of added files absent from the ref"
      - "integrations/specsmd/src/gate/loop/lock-upstream-command.test.ts::aidlc-gate lock --upstream refusals > refuses an added file absent from the ref with exit 3 and leaves test-lock.json and state.json byte-identical"
      - "integrations/specsmd/src/gate/loop/lock-upstream-command.test.ts::aidlc-gate lock --upstream refusals > refuses a removed file present in the ref and an added file with other content, one entry per file"
  "upstream-lock-epoch#AC-4":
    tests:
      - "integrations/specsmd/src/gate/loop/lock-upstream-command.test.ts::aidlc-gate lock --upstream refusals > refuses an unknown ref with exit 2 naming the ref"
      - "integrations/specsmd/src/gate/loop/lock-upstream-command.test.ts::aidlc-gate lock --upstream refusals > refuses a ref that starts with a dash with exit 2 naming the ref"
      - "integrations/specsmd/src/gate/loop/lock-upstream-command.test.ts::aidlc-gate lock --upstream refusals > refuses when there is no lock with exit 3 naming the missing lock"
      - "integrations/specsmd/src/gate/loop/lock-upstream-command.test.ts::aidlc-gate lock --upstream refusals > refuses in planning, test-authoring, locking, verifying and reporting with the phase error and keeps the phase"
      - "integrations/specsmd/src/gate/loop/lock-upstream-command.test.ts::aidlc-gate lock --upstream refusals > refuses --upstream without --approved-by with exit 2"
      - "integrations/specsmd/src/gate/loop/lock-upstream-command.test.ts::aidlc-gate lock --upstream refusals > refuses --approved-by without --upstream with exit 2"
      - "integrations/specsmd/src/gate/loop/lock-upstream-command.test.ts::aidlc-gate lock --upstream refusals > refuses an empty change set with exit 3 and writes nothing"
      - "integrations/specsmd/src/gate/tests/lock-upstream.test.ts::createUpstreamLock > refuses an empty change set with a nothing to re-lock message"
  "upstream-lock-epoch#AC-5":
    tests:
      - "integrations/specsmd/src/hook/bash-rules-upstream.test.ts::lock --upstream inside a role run (AC-5) > denies the upstream form for every role run with the human-only message and allows it in the main session"
      - "integrations/specsmd/src/hook/bash-rules-upstream.test.ts::lock --upstream inside a role run (AC-5) > keeps the treatment of plain lock for a role run and does not call it human-only"
  "upstream-lock-epoch#AC-6":
    tests:
      - "integrations/specsmd/src/gate/tests/lock-upstream.test.ts::upstream entry in the lock > validateTestLock accepts an upstream entry and keeps accepting the earlier kinds"
      - "integrations/specsmd/src/gate/tests/lock-upstream.test.ts::upstream entry in the lock > validateTestLock rejects an upstream entry without ref, commit or approved_by"
      - "integrations/specsmd/src/gate/tests/lock-upstream.test.ts::upstream entry in the lock > the JSON schema accepts the upstream entry with ref, commit and approved_by"
      - "integrations/specsmd/src/gate/tests/lock-upstream.test.ts::upstream entry in the lock > an extension after an upstream epoch compares against the upstream snapshot"
      - "integrations/specsmd/src/gate/loop/lock-upstream-command.test.ts::aidlc-gate lock --upstream > changes only test-lock.json and state.json and writes no conflict, finding or gate report"
properties:
  - { ref: "upstream-lock-epoch#AC-3", test: "integrations/specsmd/src/gate/tests/lock-upstream.test.ts::createUpstreamLock > refuses with one violation per file for any non-empty set of added files absent from the ref" }
extensions:
  "f-9b4874ce9c46":
    tests:
      - "integrations/specsmd/src/gate/tests/lock-upstream-round1.test.ts::createUpstreamLock base commit rule > refuses a removed file that the bolt authored after the base commit and the ref never had"
      - "integrations/specsmd/src/gate/tests/lock-upstream-round1.test.ts::createUpstreamLock base commit rule > still accepts a removed file that exists at the base commit and is absent from the ref"
      - "integrations/specsmd/src/gate/loop/lock-upstream-command-round1.test.ts::aidlc-gate lock --upstream round 1 > refuses a removed locked file that was authored after the base commit and is absent from the ref with exit 3"
    epoch: 4
  "f-ca961a998f04":
    tests:
      - "integrations/specsmd/src/gate/loop/lock-upstream-command-round1.test.ts::aidlc-gate lock --upstream round 1 > refuses an ambiguous ref with exit 2 naming the ref and writes nothing"
    epoch: 4
  "f-f91503f6b390":
    tests:
      - "integrations/specsmd/src/gate/tests/lock-upstream-round1.test.ts::createUpstreamLock unreadable ref blob > rejects instead of accepting a removal when the ref blob cannot be read"
    epoch: 4
  "f-23e42f4d7bea":
    tests:
      - "integrations/specsmd/src/gate/tests/lock-upstream-round1.test.ts::createUpstreamLock modified file equal to the ref > accepts a non-additive modified file equal to the ref and snapshots the ref names"
    epoch: 4
  "f-cabf45b66395":
    tests:
      - "integrations/specsmd/src/gate/tests/lock-upstream-round1.test.ts::test-lock JSON schema for the upstream entry > requires ref, commit and approved_by for an upstream entry"
    epoch: 4
  "f-ad8b5b29f9e2":
    tests:
      - "integrations/specsmd/src/gate/tests/lock-upstream-round2.test.ts::createUpstreamLock file brought by an earlier upstream epoch > accepts the removal of a file that an earlier upstream entry listed and the base branch deleted later"
      - "integrations/specsmd/src/gate/tests/lock-upstream-round2.test.ts::createUpstreamLock file brought by an earlier upstream epoch > still refuses a removed bolt-authored file that no upstream entry listed"
    epoch: 5
  "f-9652a394f548":
    tests:
      - "integrations/specsmd/src/gate/tests/lock-upstream-round2.test.ts::createUpstreamLock file brought by an earlier upstream epoch > accepts the removal of a file that an earlier upstream entry listed and the base branch deleted later"
      - "integrations/specsmd/src/gate/tests/lock-upstream-round2.test.ts::createUpstreamLock file brought by an earlier upstream epoch > still refuses a removed bolt-authored file that no upstream entry listed"
    epoch: 5
  "f-81735e3a3763":
    tests:
      - "integrations/specsmd/src/gate/loop/lock-upstream-command-round2.test.ts::aidlc-gate lock --upstream round 2 > refuses an ambiguous ref with exit 2 although warnAmbiguousRefs is false and writes nothing"
    epoch: 5
  "f-e261cf5719e2":
    tests:
      - "integrations/specsmd/src/gate/loop/lock-upstream-command-round2.test.ts::aidlc-gate lock --upstream round 2 > refuses an ambiguous ref with exit 2 although warnAmbiguousRefs is false and writes nothing"
    epoch: 5
  "f-64ebc224d3b4":
    tests:
      - "integrations/specsmd/src/gate/tests/lock-upstream-round2.test.ts::createUpstreamLock git read failure > rejects with a GitError when the ref blob cannot be read"
    epoch: 5
  "f-60f1db440d1f":
    tests:
      - "integrations/specsmd/src/gate/tests/lock-upstream-round3.test.ts::createUpstreamLock file taken in before epoch 1 > accepts the removal of a file merged from the base branch before the first lock and deleted by the base branch later"
      - "integrations/specsmd/src/gate/tests/lock-upstream-round3.test.ts::createUpstreamLock file taken in before epoch 1 > still refuses a removed bolt-authored file that never appears in the ref history"
    epoch: 6
  "f-a59011846bc5":
    tests:
      - "integrations/specsmd/src/hook/bash-rules-upstream-round3.test.ts::lock --upstream spelled through an expansion inside a role run > denies every expanded spelling with the human-only message and keeps the result of plain lock"
    epoch: 6
```

## Properties

- `upstream-lock-epoch#AC-3`: for any non-empty set of added test files absent from `<ref>`, `createUpstreamLock` refuses with exactly one violation per file - `integrations/specsmd/src/gate/tests/lock-upstream.test.ts::createUpstreamLock > refuses with one violation per file for any non-empty set of added files absent from the ref`; generator: 1 to 4 unique lowercase names of 1 to 6 letters, each file `<name>-new.test.ts`

## Manual Criteria

None.

## Extensions

- `f-9b4874ce9c46` (epoch 4): Upstream re-lock accepts removal of any locked test absent from the ref - `integrations/specsmd/src/gate/tests/lock-upstream-round1.test.ts::createUpstreamLock base commit rule > refuses a removed file that the bolt authored after the base commit and the ref never had`, `integrations/specsmd/src/gate/tests/lock-upstream-round1.test.ts::createUpstreamLock base commit rule > still accepts a removed file that exists at the base commit and is absent from the ref`, `integrations/specsmd/src/gate/loop/lock-upstream-command-round1.test.ts::aidlc-gate lock --upstream round 1 > refuses a removed locked file that was authored after the base commit and is absent from the ref with exit 3`
- `f-ca961a998f04` (epoch 4): Ref resolved by git DWIM lets a tag or refs/<name> shadow the base branch - `integrations/specsmd/src/gate/loop/lock-upstream-command-round1.test.ts::aidlc-gate lock --upstream round 1 > refuses an ambiguous ref with exit 2 naming the ref and writes nothing`
- `f-f91503f6b390` (epoch 4): blobAt maps every git failure to 'file absent from the ref' - `integrations/specsmd/src/gate/tests/lock-upstream-round1.test.ts::createUpstreamLock unreadable ref blob > rejects instead of accepting a removal when the ref blob cannot be read`
- `f-23e42f4d7bea` (epoch 4): No test observes acceptance of a ref-equal modified file that is not additive - `integrations/specsmd/src/gate/tests/lock-upstream-round1.test.ts::createUpstreamLock modified file equal to the ref > accepts a non-additive modified file equal to the ref and snapshots the ref names` (may be not-reproduced: test gap, passes on the current code)
- `f-cabf45b66395` (epoch 4): JSON schema requirement of ref, commit, approved_by for upstream is untested - `integrations/specsmd/src/gate/tests/lock-upstream-round1.test.ts::test-lock JSON schema for the upstream entry > requires ref, commit and approved_by for an upstream entry` (may be not-reproduced: test gap, passes on the current code)
- `f-ad8b5b29f9e2` (epoch 5): Removal of a file brought by an earlier upstream epoch is refused - `integrations/specsmd/src/gate/tests/lock-upstream-round2.test.ts::createUpstreamLock file brought by an earlier upstream epoch > accepts the removal of a file that an earlier upstream entry listed and the base branch deleted later`, `integrations/specsmd/src/gate/tests/lock-upstream-round2.test.ts::createUpstreamLock file brought by an earlier upstream epoch > still refuses a removed bolt-authored file that no upstream entry listed` (the second test is a guard and passes on the current code)
- `f-9652a394f548` (epoch 5): Removal of a file brought by an earlier upstream epoch is refused (same defect) - `integrations/specsmd/src/gate/tests/lock-upstream-round2.test.ts::createUpstreamLock file brought by an earlier upstream epoch > accepts the removal of a file that an earlier upstream entry listed and the base branch deleted later`, `integrations/specsmd/src/gate/tests/lock-upstream-round2.test.ts::createUpstreamLock file brought by an earlier upstream epoch > still refuses a removed bolt-authored file that no upstream entry listed` (the second test is a guard and passes on the current code)
- `f-81735e3a3763` (epoch 5): Ambiguous ref is accepted when core.warnAmbiguousRefs is false - `integrations/specsmd/src/gate/loop/lock-upstream-command-round2.test.ts::aidlc-gate lock --upstream round 2 > refuses an ambiguous ref with exit 2 although warnAmbiguousRefs is false and writes nothing`
- `f-e261cf5719e2` (epoch 5): Ambiguous ref is accepted when core.warnAmbiguousRefs is false (same defect) - `integrations/specsmd/src/gate/loop/lock-upstream-command-round2.test.ts::aidlc-gate lock --upstream round 2 > refuses an ambiguous ref with exit 2 although warnAmbiguousRefs is false and writes nothing`
- `f-64ebc224d3b4` (epoch 5): Git read failure in createUpstreamLock is a plain Error, not GitError - `integrations/specsmd/src/gate/tests/lock-upstream-round2.test.ts::createUpstreamLock git read failure > rejects with a GitError when the ref blob cannot be read`
- `f-60f1db440d1f` (epoch 6): Removal of a test file that entered the lock through a merge before epoch 1 is refused - `integrations/specsmd/src/gate/tests/lock-upstream-round3.test.ts::createUpstreamLock file taken in before epoch 1 > accepts the removal of a file merged from the base branch before the first lock and deleted by the base branch later`, `integrations/specsmd/src/gate/tests/lock-upstream-round3.test.ts::createUpstreamLock file taken in before epoch 1 > still refuses a removed bolt-authored file that never appears in the ref history` (the second test is a guard and passes on the current code)
- `f-a59011846bc5` (epoch 6): Role run can run lock --upstream by spelling --upstream through shell expansion - `integrations/specsmd/src/hook/bash-rules-upstream-round3.test.ts::lock --upstream spelled through an expansion inside a role run > denies every expanded spelling with the human-only message and keeps the result of plain lock`

## Amendments

Conflict `c-bbaa74d1dba8` (resolved test-wrong): two fixture errors corrected in `integrations/specsmd/src/gate/tests/lock-upstream.test.ts`. Test titles and ids are unchanged.

- `createUpstreamLock > refuses a hand-merged modified file with fewer assertions`: the merged file is now `source(["one"], 1)` (1 assertion against the locked 2) and the ref content is `source(["one", "two"], 2)`. Expected violations: `["a.test.ts: assertions decreased from 2 to 1"]`.
- `upstream entry in the lock > an extension after an upstream epoch compares against the upstream snapshot`: the removal of `merged` also lowers the count from 4 (upstream snapshot) to 2, so the expected violations are the exact array `['a.test.ts: test removed "merged"', "a.test.ts: assertions decreased from 4 to 2"]`.

Conflict `c-dc92de1ba293` (resolved test-wrong, substring oracle): in `integrations/specsmd/src/gate/tests/lock-upstream.test.ts` the per-file message count used `v.includes(path)`, so a generated name such as `t-new.test.ts` matched inside `dht-new.test.ts` and a correct refusal was counted twice. The oracle now matches the file exactly with `v.startsWith(`${path}: `)`. The same exact match is applied in `createUpstreamLock > refuses with exactly one message per refused file when several files are refused` and in the property test `createUpstreamLock > refuses with one violation per file for any non-empty set of added files absent from the ref`. Test titles, ids and the strength of every assertion are unchanged.
