---
stage: test
bolt: verification-gate-single-review-93c27685
created: 2026-10-30T18:30:00Z
---

# Test Plan - verification-gate (single review round)

## Summary

Eight new test files under `integrations/specsmd/src/gate/loop/` with 26 tests, of which 3 are property tests
(fast-check). All tests drive existing exports and the `aidlc-gate` CLI in-process (`runCli(createGateCli())`) on
temporary git repositories (`Project` of the loop test helpers); no stub files were needed (`stub_files: []`).
Shared helpers were added (additive section) to `integrations/specsmd/src/gate/loop/test-helpers.ts`: intent binding,
decision and question lines of `events.jsonl`, runs with extra environment (`AIDLC_ROLE=worker`), a full review round
(ingest, triage verdicts, tally), the configuration of a new snapshot produced by the real loader, the legacy state
fixture, a ledger generator and the oracle of the legacy termination table. Fixture:
`integrations/specsmd/testdata/verification-gate-single-review-93c27685/legacy-state.json` (state of the old shape
with `max_rounds` 3, `max_extra_rounds` 1, no `rule_version`, no `fix_passes_used`).

Relocation: the planned `src/gate/tests/config-single-round.test.ts` and `test/e2e/single-review-removal.test.ts` are
outside the write profile of this bolt (`owned_paths`), so they live in `src/gate/loop/single-review-config.test.ts`
and `src/gate/loop/single-review-removal.test.ts`.

## Tests

- `integrations/specsmd/src/gate/loop/single-review-decide.test.ts` - `decide` of a version 2 snapshot goes to
  `reporting` with reason `single-round` whatever the open findings are; only an open conflict and a failed verifier
  escalate; property over any ledger (single-review-enforcement#AC-1)
- `integrations/specsmd/src/gate/loop/single-review-refusals.test.ts` - `resume --extra-round`, `resume --fix` and
  `budget` (also by the coordinator) exit 2 naming `single review round` and `aidlc-gate fix-pass`, in `reporting` and
  in `awaiting-human`; state, ledger, conflicts, lock, `bolt.md` and `events.jsonl` byte-identical; property over the
  option combinations (single-review-enforcement#AC-2)
- `integrations/specsmd/src/gate/loop/single-review-fix-pass.test.ts` - `fix-pass` in `reporting`, repro test, `red
  --findings`, lock epoch 2, green returns to `reporting` in round 1, only the selected finding becomes FIXED, no
  verifying/triaging/deciding transition, second pass refused with `fix pass already used`; selection limited to open
  confirmed high security or `ac-not-met` findings, the refused id is named, refused outside `reporting`
  (single-review-enforcement#AC-3)
- `integrations/specsmd/src/gate/loop/single-review-settlement.test.ts` - after the review round, complete-check names
  the unsettled findings; `finding accept` as `accepted` or `deferred` with follow-up settles each; a deferral without
  follow-up is refused; the bolt completes in round 1 (single-review-enforcement#AC-4)
- `integrations/specsmd/src/gate/loop/single-review-recommendation.test.ts` - `--recommendation` for CP-A, CP-B (and a
  CP-A rejection) at supervised, assisted and autonomous, with and without `AIDLC_ROLE=worker`: record and decision
  line with `approved_by`/`approver` `recommendation`, `decided_by` `coordinator`, rule
  `single-review.recommendation`, reason `review after bolt end`, no question line; usage error with
  `--approved-by`/`--decided-by`; gate resume and conflict resolve test-wrong/implementation-wrong by recommendation;
  spec-wrong, abort, CP-C, finding accept, budget, fix-pass, lock --upstream, resume --extra-round refuse it and write
  nothing; hook (`checkBash` with worker vars) allows the recommendation commands and denies `fix-pass` and the
  others; the gate refuses `fix-pass` under the worker role with exit 3
  (checkpoint-recommendation-record#AC-1..AC-3)
- `integrations/specsmd/src/gate/loop/single-review-config.test.ts` - named `ConfigError` for `loop.max_rounds` and
  `loop.max_extra_rounds` in `verification.yaml`, in the `verification:` override and as shorthand, and for a top-level
  `review` key of `bolt.md`; `loop.max_fix_passes` default 1 and validation; `rule_version` is not a user key; the
  schema accepts `max_fix_passes` and rejects the removed keys (review-mode-removal#AC-3); a new effective config
  carries `rule_version: 2` and no round limits, a legacy snapshot is parsed unchanged (running-bolt-snapshot#AC-2)
- `integrations/specsmd/src/gate/loop/single-review-legacy-snapshot.test.ts` - the legacy fixture is valid; a legacy
  bolt keeps decide `fix`, the budget raise and the extra round, and refuses `fix-pass` and `--recommendation` naming
  the legacy rule; property: the legacy table for any legacy snapshot and `single-round` for a version 2 snapshot of
  the same ledger (running-bolt-snapshot#AC-1); `init` writes `rule_version: 2`, `max_fix_passes: 1` and no round
  limits, a later `verification.yaml` edit does not change the snapshot (running-bolt-snapshot#AC-2)
- `integrations/specsmd/src/gate/loop/single-review-removal.test.ts` - no `review:` key, `per-round`, `end-of-bolt`,
  `loop.max_rounds`, `max_extra_rounds`, `extra round` in the bolt type, its templates, `.specsmd/aidlc/skills/**`,
  both construction agent files, `memory-bank/verification.yaml` and the worker brief of every backend; the yaml has
  `loop.max_fix_passes`, the bolt type names `max_fix_passes`, `aidlc-gate fix-pass`, `--recommendation` and the
  reason, the brief names the single review round (review-mode-removal#AC-1); en/ru verification docs and
  human-interface have the same file names, heading structure and code block count, and both name `aidlc-gate
  fix-pass`, `max_fix_passes`, `rule_version`, `--recommendation` and `review after bolt end`
  (review-mode-removal#AC-2)

## Stubs

- none: every test compiles against existing exports; new behaviour is reached through the CLI and through values read
  loosely (`Record<string, unknown>`), so a missing command or key fails on an assertion.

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
  "single-review-enforcement#AC-1":
    tests:
      - "integrations/specsmd/src/gate/loop/single-review-decide.test.ts::single-review-enforcement AC-1 decide after the review round > single-review-enforcement AC-1 decide goes to reporting after the first review round with open load-bearing, unverified and needs-decision findings"
      - "integrations/specsmd/src/gate/loop/single-review-decide.test.ts::single-review-enforcement AC-1 decide after the review round > single-review-enforcement AC-1 decideTermination of a version 2 snapshot escalates only a conflict or a failed verifier"
      - "integrations/specsmd/src/gate/loop/single-review-decide.test.ts::single-review-enforcement AC-1 decide after the review round > single-review-enforcement AC-1 property: for any ledger and round of a version 2 snapshot without conflict and failed verifier decide is done"
  "single-review-enforcement#AC-2":
    tests:
      - "integrations/specsmd/src/gate/loop/single-review-refusals.test.ts::single-review-enforcement AC-2 refusals after the review round > single-review-enforcement AC-2 refuses resume --fix, resume --extra-round and a budget raise in reporting with a named reason and writes nothing"
      - "integrations/specsmd/src/gate/loop/single-review-refusals.test.ts::single-review-enforcement AC-2 refusals after the review round > single-review-enforcement AC-2 refuses the same requests while the bolt waits for a human after the review round"
      - "integrations/specsmd/src/gate/loop/single-review-refusals.test.ts::single-review-enforcement AC-2 refusals after the review round > single-review-enforcement AC-2 property: any combination of the refused options leaves state.json, findings.json and events.jsonl unchanged"
  "single-review-enforcement#AC-3":
    tests:
      - "integrations/specsmd/src/gate/loop/single-review-fix-pass.test.ts::single-review-enforcement AC-3 the single fix pass > single-review-enforcement AC-3 a fix pass runs repro test, lock and green, re-checks only the selected finding and returns to reporting in the same round"
      - "integrations/specsmd/src/gate/loop/single-review-fix-pass.test.ts::single-review-enforcement AC-3 the single fix pass > single-review-enforcement AC-3 fix-pass accepts only open confirmed high security or ac-not-met findings and names the finding it refuses"
  "single-review-enforcement#AC-4":
    tests:
      - "integrations/specsmd/src/gate/loop/single-review-settlement.test.ts::single-review-enforcement AC-4 settlement at CP-C > single-review-enforcement AC-4 every finding left after the review round is settled as accepted or deferred with follow-up and the bolt completes"
  "checkpoint-recommendation-record#AC-1":
    tests:
      - "integrations/specsmd/src/gate/loop/single-review-recommendation.test.ts::checkpoint-recommendation-record AC-1 CP-A and CP-B by recommendation > checkpoint-recommendation-record AC-1 CP-A and CP-B are accepted as recommendation records at every autonomy level and under the worker role"
      - "integrations/specsmd/src/gate/loop/single-review-recommendation.test.ts::checkpoint-recommendation-record AC-1 CP-A and CP-B by recommendation > checkpoint-recommendation-record AC-1 a CP-A rejection by recommendation is recorded with the same reason"
      - "integrations/specsmd/src/gate/loop/single-review-recommendation.test.ts::checkpoint-recommendation-record AC-1 CP-A and CP-B by recommendation > checkpoint-recommendation-record AC-1 --recommendation together with --approved-by or --decided-by is a usage error that writes nothing"
  "checkpoint-recommendation-record#AC-2":
    tests:
      - "integrations/specsmd/src/gate/loop/single-review-recommendation.test.ts::checkpoint-recommendation-record AC-2 procedural conflicts and gate resumes > checkpoint-recommendation-record AC-2 a gate resume by recommendation is recorded with the reason and creates no question event"
      - "integrations/specsmd/src/gate/loop/single-review-recommendation.test.ts::checkpoint-recommendation-record AC-2 procedural conflicts and gate resumes > checkpoint-recommendation-record AC-2 procedural conflict resolutions test-wrong and implementation-wrong by recommendation create no question event"
  "checkpoint-recommendation-record#AC-3":
    tests:
      - "integrations/specsmd/src/gate/loop/single-review-recommendation.test.ts::checkpoint-recommendation-record AC-3 decisions that stay with the human > checkpoint-recommendation-record AC-3 spec-wrong, abort and CP-C are refused as recommendation records and stay open for the human"
      - "integrations/specsmd/src/gate/loop/single-review-recommendation.test.ts::checkpoint-recommendation-record AC-3 decisions that stay with the human > checkpoint-recommendation-record AC-3 finding accept, budget, fix-pass, lock --upstream and resume --extra-round refuse --recommendation"
      - "integrations/specsmd/src/gate/loop/single-review-recommendation.test.ts::checkpoint-recommendation-record AC-3 decisions that stay with the human > checkpoint-recommendation-record AC-3 the hook and the worker role refusal allow recommendation records and keep fix-pass and the other decisions human-only"
  "review-mode-removal#AC-1":
    tests:
      - "integrations/specsmd/src/gate/loop/single-review-removal.test.ts::review-mode-removal AC-1 the removed review mode leaves no trace > review-mode-removal AC-1 the bolt type, its templates, the construction skills and agents, the worker brief and verification.yaml carry no removed review-mode token"
      - "integrations/specsmd/src/gate/loop/single-review-removal.test.ts::review-mode-removal AC-1 the removed review mode leaves no trace > review-mode-removal AC-1 the single-round settings replace the round limits in verification.yaml, the bolt type and the worker brief"
  "review-mode-removal#AC-2":
    tests:
      - "integrations/specsmd/src/gate/loop/single-review-removal.test.ts::review-mode-removal AC-2 the docs describe the single review round in both languages > review-mode-removal AC-2 English and Russian verification docs and human-interface mirror each other and describe the single review round"
  "review-mode-removal#AC-3":
    tests:
      - "integrations/specsmd/src/gate/loop/single-review-config.test.ts::review-mode-removal AC-3 named errors for the removed keys > review-mode-removal AC-3 verification.yaml with loop.max_rounds or loop.max_extra_rounds fails with a named error pointing to loop.max_fix_passes"
      - "integrations/specsmd/src/gate/loop/single-review-config.test.ts::review-mode-removal AC-3 named errors for the removed keys > review-mode-removal AC-3 the verification override of bolt.md with the removed keys fails with the same named error, also as top-level shorthand"
      - "integrations/specsmd/src/gate/loop/single-review-config.test.ts::review-mode-removal AC-3 named errors for the removed keys > review-mode-removal AC-3 a top-level review key in bolt.md fails with a named error that says every bolt gets one review round and to delete the key"
      - "integrations/specsmd/src/gate/loop/single-review-config.test.ts::review-mode-removal AC-3 named errors for the removed keys > review-mode-removal AC-3 loop.max_fix_passes defaults to 1, accepts integers from 1 and rule_version is not a user key"
      - "integrations/specsmd/src/gate/loop/single-review-config.test.ts::review-mode-removal AC-3 named errors for the removed keys > review-mode-removal AC-3 the published schema accepts loop.max_fix_passes and rejects the removed keys"
  "running-bolt-snapshot#AC-1":
    tests:
      - "integrations/specsmd/src/gate/loop/single-review-legacy-snapshot.test.ts::running-bolt-snapshot AC-1 a legacy snapshot finishes under its own limits > running-bolt-snapshot AC-1 the legacy fixture is a valid state of the old shape"
      - "integrations/specsmd/src/gate/loop/single-review-legacy-snapshot.test.ts::running-bolt-snapshot AC-1 a legacy snapshot finishes under its own limits > running-bolt-snapshot AC-1 a legacy bolt keeps decide fix, the extra round and the budget, and refuses fix-pass and recommendation records naming the legacy rule"
      - "integrations/specsmd/src/gate/loop/single-review-legacy-snapshot.test.ts::running-bolt-snapshot AC-1 a legacy snapshot finishes under its own limits > running-bolt-snapshot AC-1 property: for any legacy snapshot decide gives the result of the old table while a version 2 snapshot of the same ledger gives single-round"
  "running-bolt-snapshot#AC-2":
    tests:
      - "integrations/specsmd/src/gate/loop/single-review-legacy-snapshot.test.ts::running-bolt-snapshot AC-2 a new bolt selects the single-round rule > running-bolt-snapshot AC-2 init writes the single-round settings and rule_version 2 into the snapshot of state.json"
      - "integrations/specsmd/src/gate/loop/single-review-config.test.ts::running-bolt-snapshot AC-2 the snapshot of a new bolt > running-bolt-snapshot AC-2 a new effective config carries rule_version 2 and the single-round settings, and parseSnapshot keeps a legacy snapshot unchanged"
      - "integrations/specsmd/src/gate/loop/single-review-config.test.ts::running-bolt-snapshot AC-2 the snapshot of a new bolt > running-bolt-snapshot AC-2 a bolt.md override cannot set the rule version of the snapshot"
properties:
  - { ref: "single-review-enforcement#AC-1", test: "integrations/specsmd/src/gate/loop/single-review-decide.test.ts::single-review-enforcement AC-1 decide after the review round > single-review-enforcement AC-1 property: for any ledger and round of a version 2 snapshot without conflict and failed verifier decide is done" }
  - { ref: "single-review-enforcement#AC-2", test: "integrations/specsmd/src/gate/loop/single-review-refusals.test.ts::single-review-enforcement AC-2 refusals after the review round > single-review-enforcement AC-2 property: any combination of the refused options leaves state.json, findings.json and events.jsonl unchanged" }
  - { ref: "running-bolt-snapshot#AC-1", test: "integrations/specsmd/src/gate/loop/single-review-legacy-snapshot.test.ts::running-bolt-snapshot AC-1 a legacy snapshot finishes under its own limits > running-bolt-snapshot AC-1 property: for any legacy snapshot decide gives the result of the old table while a version 2 snapshot of the same ledger gives single-round" }
extensions:
  "f-a15a3b20bf81":
    tests:
      - "integrations/specsmd/src/gate/loop/single-review-role-run.test.ts::checkpoint-recommendation-record AC-2 role runs do not record > a implementer role run is denied every recommendation record, with and without the worker environment"
      - "integrations/specsmd/src/gate/loop/single-review-role-run.test.ts::checkpoint-recommendation-record AC-2 role runs do not record > a test author role run is denied every recommendation record, with and without the worker environment"
      - "integrations/specsmd/src/gate/loop/single-review-role-run.test.ts::checkpoint-recommendation-record AC-2 role runs do not record > a role run launched through a shell wrapper is denied the record as well"
    epoch: 19
```

## Properties

- `single-review-enforcement#AC-1`: for any ledger (any mix of statuses, severities, verification, origin,
  needs-decision, advisory, repro tests, fix attempts, oscillations) and any round 1..6 of a version 2 snapshot without
  open conflict and failed verifier, `decideTermination(buildDecideInput(...))` is `done` / `single-round` / exit 0 -
  `integrations/specsmd/src/gate/loop/single-review-decide.test.ts::single-review-enforcement AC-1 decide after the review round > single-review-enforcement AC-1 property: for any ledger and round of a version 2 snapshot without conflict and failed verifier decide is done`;
  generator: `ledgerArbitrary(round)` of the loop test helpers, previous round stats optional
- `single-review-enforcement#AC-2`: for any combination of `resume` (`--extra-round`, `--fix`) and `budget`
  (`--add-rounds`, `--add-extra-rounds`), with or without `--decided-by coordinator` and `--question`, after the review
  round, the command exits 2 with the named reason and the watched files stay byte-identical -
  `integrations/specsmd/src/gate/loop/single-review-refusals.test.ts::single-review-enforcement AC-2 refusals after the review round > single-review-enforcement AC-2 property: any combination of the refused options leaves state.json, findings.json and events.jsonl unchanged`;
  generator: option records (fast-check `oneof`), 25 runs on one bolt
- `running-bolt-snapshot#AC-1`: for any legacy snapshot (`max_rounds` 1..5, `max_extra_rounds` 0..3, extra rounds used,
  round within the budget) and any ledger, the decision equals the legacy table of design 4.8, and a version 2
  snapshot of the same ledger gives `single-round` -
  `integrations/specsmd/src/gate/loop/single-review-legacy-snapshot.test.ts::running-bolt-snapshot AC-1 a legacy snapshot finishes under its own limits > running-bolt-snapshot AC-1 property: for any legacy snapshot decide gives the result of the old table while a version 2 snapshot of the same ledger gives single-round`;
  generator: limits, `ledgerArbitrary(round)`, previous round stats; oracle `legacyDecision`

## Manual Criteria

- none. The "scope change" case of checkpoint-recommendation-record#AC-3 has no gate command; it is covered by the rule
  table (`always-human.scope`) that this bolt does not change and is checked at CP-C.

## Extensions

Tests added in the verify loop, one entry per load-bearing finding. Record the same links in the `extensions` map of
the traceability block with the lock epoch that included them.

- `f-a15a3b20bf81` (role runs record recommendation records): `single-review-role-run.test.ts`, three tests, lock
  epoch 19.
