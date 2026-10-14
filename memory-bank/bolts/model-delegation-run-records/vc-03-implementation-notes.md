---
stage: implement
bolt: model-delegation-run-records
created: 2026-10-15T09:00:00Z
---

# Implementation Notes - model-delegation

## Summary

Run records, usage capture, the bolt summary and the cost and quality report are implemented behind the stubbed
signatures of the plan. `aidlc-models record`, `summary` and `report` work as specified in decisions D1-D13, and the
subagent stop hook appends a run record for every allowed stop of an `aidlc-*` role. The bolt's tests pass
(1315 tests in the five checked directories); changed-line coverage is 96 percent and branch coverage 90 percent.

## Files Changed

- [x] `integrations/specsmd/src/models/runs/log.ts` - hand-written validator of `aidlc-model-run/v1` (shape checker plus a key scan for forbidden and unknown fields and cross-field rules), fixed-order serialization, append with one `O_APPEND | O_NOFOLLOW` write and the 4096-byte limit, reading with file and line in errors, path of the log.
- [x] `integrations/specsmd/src/models/runs/transcript.ts` - tolerant JSONL reader: sums `message.usage` of assistant lines deduplicated by message id, collects observed models.
- [x] `integrations/specsmd/src/models/runs/capture.ts` - agent type to stage table and `captureSubagentUsage`.
- [x] `integrations/specsmd/src/models/runs/assemble.ts` - new; assignment fields via the existing resolve path, unresolved fallback, composition of a candidate record with notes and cost.
- [x] `integrations/specsmd/src/models/runs/orca.ts` - new; reads usage from `orca orchestration worker-show` (argument array, 20 s timeout), never fails the command.
- [x] `integrations/specsmd/src/models/runs/target.ts` - new; exactly one of `--bolt` and `--intent`, id checks.
- [x] `integrations/specsmd/src/models/runs/summary.ts` - table rendering, marker replacement or appended section, atomic body-only write of `bolt.md`.
- [x] `integrations/specsmd/src/models/runs/commands.ts` - `record`, `summary`, `report` commands.
- [x] `integrations/specsmd/src/models/report/report.ts` - pricing, cost tables, totals, baseline repricing, quality signals from `verification/`, text rendering.
- [x] `integrations/specsmd/src/models/report/collect.ts` - new; records and signals of a bolt or of an intent and its bolts.
- [x] `integrations/specsmd/src/schema/model-run.schema.json` - draft 2020-12 schema mirroring the validator.
- [x] `integrations/specsmd/src/hook/subagent-stop.ts` - existing decision logic kept as an internal function that also reports whether the role was marked failed; the exported function calls the capture after an allowed stop and writes capture errors to stderr.

## Decisions

- **Resolution reuse**: the record command and the hook call the existing `resolveForCommand`, which loads the layers a second time (once for prices); this keeps frozen assignments and stage-key checks identical to `resolve`.
- **Input file extras**: keys of `--input` outside the optional fields are passed into the candidate so the validator rejects them with the shared message; keys the command computes itself are refused with a usage-style input error.
- **Cost at record time**: computed only when the candidate is already valid, so a rejected input never reaches pricing.
- **Hook configuration errors**: any typed error from loading or resolving in the hook yields null assignment fields and an `unresolved:` note; the record is still written.
- **Summary markers**: replaced only when each marker occurs exactly once and in order; otherwise the section is appended.
- **Report JSON**: keys are sorted recursively before output; text output is rendered from the same report structure.

## Deviations

None from the plan. The record command's schema-level rules for exactly-one-target and failure-with-outcome are in the JSON schema as `allOf` conditions, which the repository's test helper does not evaluate; the validator enforces them.

## Conflicts Raised

- `c-fe2ca997d518`: `record.test.ts` "rejects bad targets, stage keys, token counts and option combinations with exit 5" (`run-record-log#AC-3`). The shared command line framework rejects `--input-tokens -1` with exit 2 before command code runs. Resolved as test-wrong: the test now uses `--input-tokens=-1`.

## Green Gate

- Last green report: not run by the implementer; the orchestrator runs the gate.
- Attempts in this round: 0

## Dependencies Added

None.

## Developer Notes

- Files outside the owned paths (`main.ts`, `hook/types.ts`, `hook/input.ts`) were already edited before this stage and are not touched here.
- The observed model of a transcript is the last distinct model in order of first appearance.
