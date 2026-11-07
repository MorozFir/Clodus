---
stage: implement
bolt: approval-binding-digest-6d7e2dab
created: 2026-11-07T19:18:00Z
---

# Implementation Notes - approval-binding

## Summary

Checkpoint approval supports an optional artifact binding to the SHA-256 retained from presentation. Questions automatically bind details files and verify the retained bytes before recording an answer and before delivery, redelivery and terminal wake. Legacy digest-free records remain supported.

## Files Changed

- `integrations/specsmd/src/gate/loop/commands-lifecycle.ts`: paired flag validation, original expected-value comparison and persisted approval binding.
- `integrations/specsmd/src/gate/loop/gate-cli.ts`: public artifact and expected-digest options.
- `integrations/specsmd/src/gate/loop/types.ts` and `state.ts`: optional approval digest and persisted shape validation.
- `integrations/specsmd/src/run/questions/artifact.ts`: shared digest shape, nonblocking regular-file reading, byte hashing and comparison.
- `integrations/specsmd/src/run/questions/types.ts`, `fields.ts` and `log.ts`: digest transport, parsing, subject validation and folding; malformed explicit log bindings refuse processing.
- `integrations/specsmd/src/run/questions/ask.ts`: absolute details subject and automatic exact-byte binding before side effects.
- `integrations/specsmd/src/run/questions/answer.ts`: pre-answer and delivery checks, including wake-only redelivery.
- `integrations/specsmd/src/run/questions/bridge-orca.ts` and `bridge-subagent.ts`: checks at delivery sinks and after asynchronous preparation before wake or handoff writes.
- `docs/en/approval-binding.md` and `docs/ru/approval-binding.md`: mirrored public contract and operational limits.

## Decisions

The shared artifact reader opens with nonblocking read flags, inspects the opened descriptor and hashes bytes only for regular files. It closes descriptors on every outcome and reports subjects without including file contents. Explicit malformed log bindings fail closed rather than being discarded and potentially exposing a previous digest-free version of the same question.

Expected checkpoint values always come from the supplied presentation value. Current values are used only for comparison. Binding absence remains distinct from invalid binding; legacy records are not upgraded by recomputing a new expectation.

## Deviations

None. Tests are pending the coordinated resource window; no test command was invoked during implementation.

## Conflicts Raised

Procedural conflict `c-48174a26dc7f` identified an unsafe matcher assignment in a locked bridge assertion. The coordinator resolved it as test-wrong by recommendation; the test-author made only the authorized type-safe assertion separation. Original red and lock evidence remain intact; direct re-lock is pending the resource window.

## Green Gate

Green attempt 1 passed with exit_code 0; report `verification/gates/green-0-1.json`, reviewed_tree `e3c5e8c7708580ed89b2722bb1de567c173216f2`. Tamper, build, typecheck, lint, full test suite, stability (3 runs, 10 planned tests, 0 unreported) and coverage passed. Changed lines 128/136 (0.9412; threshold 0.8); changed branches 64/71 (0.9014; threshold 0.75). failing_tests [], flaky_tests [], problems []. Mutation skipped as not configured. The full suite includes all five guards excluded from planned red. Direct lint-only amendment lock passed at epoch 2, amendment true, warnings [], 680 files. Own heavy process snapshot was empty on completion; resource window released.

## Dependencies Added

None.

## Developer Notes

Digest comparisons do not authenticate writers who can replace entire records and do not lock the filesystem after the last comparison. Delivery refusal after answer persistence retains that answer and permits a later delivery when the bound bytes are restored. Confirmation does not transmit an answer. client_effort: null; no usage measurement recorded.

## Static Verification

- `npm run typecheck` in `integrations/specsmd`: passed, including a final rerun after production edits.
- `npm run build` in `integrations/specsmd`: passed.
- `npm run lint` in `integrations/specsmd`: refused by one existing locked-test diagnostic at `src/run/questions/artifact-digest.test.ts:151:9`, unsafe assignment of the string matcher result in the id assertion. No production diagnostics were reported. The locked test was left unchanged.
- `git diff --check`: passed.
- No Vitest, test discovery, coverage, green gate or broad test command was invoked. All locked tests and verification records remain unchanged.
- `npm run format:check` in `integrations/specsmd`: passed for all matched files.
- Conflict `c-48174a26dc7f` is resolved as test-wrong by coordinator recommendation; phase is extending-tests. The authorized lint-only amendment preserves the exact regex, both backends and details/digest assertions.
- Full static lint passed after that amendment (exit 0). A final full format:check also passed (exit 0). Direct re-lock and green remain pending the explicitly coordinated resource window; no tests ran during implementation or amendment.
