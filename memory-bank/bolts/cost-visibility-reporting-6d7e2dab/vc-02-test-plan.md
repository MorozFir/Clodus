---
stage: test
bolt: cost-visibility-reporting-6d7e2dab
created: 2026-11-07T18:50:48Z
---

# Test Plan - Cost visibility

## Summary

27 new tests in three test files (26 planned red tests and one auxiliary rejection safeguard), including two bounded fixed-seed property tests. Tests exercise durable warning evaluation, real CLI registration, record/capture/finish entry points, transport arguments, persisted TTL usage and report accounting. Two declared production stubs raise NotImplementedError. No test suite was executed by the test author; the coordinator runs the red gate under the repository shared withTestRunLock. Do not nest a second common-directory lock inside a locked suite.

## Tests

- `integrations/specsmd/src/run/cost/warning.test.ts`: threshold, durable event, CLI status, unknown/notional disclosure, lifecycle preservation, process-doubled transport.
- `integrations/specsmd/src/models/report/cache-visibility.test.ts`: model/stage hit rates, TTL persistence and provider-shaped nested usage, mixed remainder pricing and conservation.
- `integrations/specsmd/src/run/finish.test.ts`: one added test checks event exists when finish enters integration and completion succeeds.

## Stubs

- `integrations/specsmd/src/run/cost/warning.ts`: evaluateBoltCost({root, bolt, env?, now?, notify?}) returns CostWarning {bolt, known_total_usd, unknown_count, threshold_usd, warning, delivery}; sendCostWarning({root, owningRun, dispatch?, warning, exec}) returns delivery. Missing ownership may resolve only through stored dispatch worker-show result.runId. Both bodies throw Error("NotImplementedError").
- `integrations/specsmd/src/run/status.ts`: statusCommand, a CommandSpec with optional bolt. Its run body throws Error("NotImplementedError"). The existing createRunCli must register it during implementation.

## Traceability

```yaml aidlc-traceability
schema: aidlc-traceability/v1
criteria:
  "bolt-cost-warning#AC-1":
    tests:
      - "integrations/specsmd/src/run/cost/warning.test.ts::bolt cost visibility > defaults the threshold to twenty dollars"
      - "integrations/specsmd/src/run/cost/warning.test.ts::bolt cost visibility > accepts a zero threshold and fractional override"
      - "integrations/specsmd/src/run/cost/warning.test.ts::bolt cost visibility > rejects invalid thresholds"
  "bolt-cost-warning#AC-2":
    tests:
      - "integrations/specsmd/src/run/cost/warning.test.ts::bolt cost visibility > crosses strictly above the threshold and preserves unknown costs"
      - "integrations/specsmd/src/run/cost/warning.test.ts::bolt cost visibility > persists one event across concurrent calls and replay"
      - "integrations/specsmd/src/run/cost/warning.test.ts::bolt cost visibility > registers status and prints warning unknown cost and notional disclosure without writes"
      - "integrations/specsmd/src/run/cost/warning.test.ts::bolt cost visibility > record command evaluates the persisted bolt total"
      - "integrations/specsmd/src/run/cost/warning.test.ts::bolt cost visibility > capture evaluates after durable usage and preserves the completed outcome"
      - "integrations/specsmd/src/run/cost/warning.test.ts::bolt cost visibility > bounded costs preserve sums unknown counts and one event under replay property"
  "bolt-cost-warning#AC-3":
    tests:
      - "integrations/specsmd/src/run/cost/warning.test.ts::cost warning transport > uses status orchestration addressed to the supplied owning run"
      - "integrations/specsmd/src/run/cost/warning.test.ts::cost warning transport > resolves the recipient from the stored dispatch owner"
      - "integrations/specsmd/src/run/cost/warning.test.ts::cost warning transport > missing ownership never falls back to an unrelated active session"
      - "integrations/specsmd/src/run/cost/warning.test.ts::cost warning transport > a failed send returns undelivered"
  "bolt-cost-warning#AC-4":
    tests:
      - "integrations/specsmd/src/run/cost/warning.test.ts::bolt cost visibility > shows entirely unknown cost explicitly"
      - "integrations/specsmd/src/models/report/cache-visibility.test.ts::cache visibility > unknown model price is disclosed alongside notional subscription amounts"
  "bolt-cost-warning#AC-5":
    tests:
      - "integrations/specsmd/src/run/cost/warning.test.ts::bolt cost visibility > notification failure preserves event usage and lifecycle"
      - "integrations/specsmd/src/run/cost/warning.test.ts::bolt cost visibility > record command evaluates the persisted bolt total"
      - "integrations/specsmd/src/run/cost/warning.test.ts::bolt cost visibility > capture evaluates after durable usage and preserves the completed outcome"
      - "integrations/specsmd/src/run/finish.test.ts::finish cost warning integration > captures a warning before integration without stopping completion"
  "cache-metrics-report#AC-1":
    tests:
      - "integrations/specsmd/src/models/report/cache-visibility.test.ts::cache visibility > exposes hit rate and TTL writes per model and stage"
      - "integrations/specsmd/src/models/report/cache-visibility.test.ts::cache visibility > reports unknown hit rate for zero denominator and absent cache knowledge"
      - "integrations/specsmd/src/models/report/cache-visibility.test.ts::cache visibility > record input file preserves TTL split and report CLI prints model stage metrics"
  "cache-metrics-report#AC-2":
    tests:
      - "integrations/specsmd/src/models/report/cache-visibility.test.ts::cache visibility > round trips provider TTL fields through runtime validator serializer and schema"
      - "integrations/specsmd/src/models/report/cache-visibility.test.ts::cache visibility > preserves mixed split and unsplit transcript messages without duplicate writes"
      - "integrations/specsmd/src/models/report/cache-visibility.test.ts::cache visibility > record input file preserves TTL split and report CLI prints model stage metrics"
  "cache-metrics-report#AC-3":
    tests:
      - "integrations/specsmd/src/models/report/cache-visibility.test.ts::cache visibility > prices known one hour writes independently of unsplit remainder"
      - "integrations/specsmd/src/models/report/cache-visibility.test.ts::cache visibility > keeps legacy writes unknown when aggregated with split records"
      - "integrations/specsmd/src/models/report/cache-visibility.test.ts::cache visibility > bounded TTL accounting conserves writes input and prices property"
properties:
  - ref: "bolt-cost-warning#AC-2"
    test: "integrations/specsmd/src/run/cost/warning.test.ts::bolt cost visibility > bounded costs preserve sums unknown counts and one event under replay property"
  - ref: "cache-metrics-report#AC-3"
    test: "integrations/specsmd/src/models/report/cache-visibility.test.ts::cache visibility > bounded TTL accounting conserves writes input and prices property"
extensions:
  "f-4205902beade":
    tests:
      - "integrations/specsmd/src/run/finish.test.ts::finish warning clean-worktree boundary > integrates a completed isolated bolt after a new crossing and commits only warning metadata"
      - "integrations/specsmd/src/run/finish.test.ts::finish warning branch persistence boundary > integrates a completed bolt with an existing committed crossing event and retains one durable event"
    epoch: 3
```

## Properties

- Warning sums/unknown counts/event existence: seed 67102, 16 runs, arrays of at most six nullable integral USD values in [0,30], three simultaneous evaluations per generated input. Repeated-event identity and single notify call are also covered by the separate eight-call concurrency example.
- TTL conservation/pricing: seed 67103, 30 runs, 5m/unknown counts in [0,10000] and 1h in [1,10000]. Input totals count aggregate creation once; one-hour pricing stays independent of unknown remainder.

## Manual Criteria

No story criterion is manual. CP-C additionally checks bilingual documentation, externally documented provider TTL pricing provenance and the supported Orca workflow. The TTL fixtures use provider field names and the plan multipliers; these are not claims of universal provider pricing. Actual remote delivery is outside hermetic tests and is never invoked.

The native transport tests resolve a stored dispatch through worker-show and assert its owning run recipient. Discovery of that stored dispatch from the production scheduler entry remains a review obligation; the test does not prove unrelated scheduler context cannot be supplied by a caller. Finish is tested with injected integration steps, without a real merge.

## Initial evidence classification

Red attempt 1 (`verification/gates/red-0-1.json`) recorded 23 accepted planned failures, two property wrapper classification failures and one initially passing rejection safeguard. No assertions were weakened. Both properties genuinely ran; fast-check wrapped their underlying failures as Error, so their outer catch now exposes the full original failure text through Vitest assert.fail for assertion classification.

Preserved initial warning counterexample: seed 67102, path "0", counterexample `[[]]`, zero shrinks. Preserved initial TTL counterexample: seed 67103, path "0:0:0:0:0", counterexample `[{"five":0,"hour":1,"unknown":0}]`, four shrinks. Original seeds and generated domains remain unchanged; red attempt 1 remains untouched.

Auxiliary executable evidence (outside the planned red list): `integrations/specsmd/src/models/report/cache-visibility.test.ts::cache visibility > rejects negative fractional contradictory and unknown nested TTL counts` initially passed because the existing validator rejects every new cache_creation field. The unchanged rejection test remains in the suite for green regression coverage. Its initial pass does not prove positive TTL support or correct sum validation once the new fields are accepted; the failing round-trip, transcript, CLI and property tests establish the missing positive behavior. CP-C reviews this limitation and verifies the rejection test remains green after positive support. JSON Schema cannot express the sum relation.

## Extensions

- `f-4205902beade` (epoch 3): Crossing event leaves finish integration with an untracked file - `integrations/specsmd/src/run/finish.test.ts::finish warning clean-worktree boundary > integrates a completed isolated bolt after a new crossing and commits only warning metadata`

The added repro uses a committed completed isolated bolt and a clean topic with a committed USD 21 record, without a preexisting warning event. No IntegrationSteps are replaced. The existing process fixture routes aidlc-git to its real CLI/domain handler with real git repositories; the real clean-worktree guard executes. Expected behavior is successful integration, durable tracked metadata-only warning bytes, completed lifecycle, a clean topic/index and unchanged unrelated configuration. No ignore or trust paths are changed. The coordinator runs the extension red gate under the shared test-run lock; the test author has not run it. Only the high finding is covered by this extension; the human-deferred medium and low findings remain unchanged.

## Compatibility amendment before CP-B

The coordinator restored test-authoring after recording a CP-B rejection recommendation. The existing execution-config.test.ts DEFAULTS now includes enumerable cost.warn_usd_per_bolt: 20. Its every-key YAML fixture sets cost.warn_usd_per_bolt: 1.25 and the exact expected result includes that override. Existing test names and checks remain unchanged; no production enumerability workaround is permitted. Earlier gate and lock evidence remains preserved. These existing compatibility checks supplement the planned warning tests.

## Provider provenance

The coordinator verified the primary [TypeScript SDK usage types](https://raw.githubusercontent.com/anthropics/anthropic-sdk-typescript/main/src/resources/messages/messages.ts), [pricing documentation](https://platform.claude.com/docs/en/about-claude/pricing), and [prompt caching documentation](https://platform.claude.com/docs/en/build-with-claude/prompt-caching). The nested cache_creation fields ephemeral_5m_input_tokens and ephemeral_1h_input_tokens describe the provider TTL split. The plan's known 5m factor 1.25 and known 1h factor 2 follow that provider's documented base-input multipliers; they are not universal tariffs, and other applicable modifiers may stack. Applying 1.25 to an unsplit remainder is this project's compatibility policy, not evidence that those writes had a five-minute TTL. Unknown remainder tokens retain their unknown classification.

## Narrow callback syntax amendment

At 2026-11-07T19:26:17Z, conflict `c-c3a3b3c1fac7` was reviewed after its coordinator resolution restored extending-tests. Only five callbacks in warning.test.ts were amended: the notification failure callback now returns Promise.reject with the identical Error, and four transport doubles now return Promise.resolve with their identical result objects. Arguments, asynchronous rejection behavior, test names and assertions are unchanged. This removes require-await violations without changing the acceptance oracle. Red attempt 3 and existing lock history remain preserved; the coordinator performs the amendment lock. No tests or gates were run for this amendment.

### Existing committed crossing event variant

- `f-4205902beade` (epoch 3): Crossing metadata already committed on the isolated branch - `integrations/specsmd/src/run/finish.test.ts::finish warning branch persistence boundary > integrates a completed bolt with an existing committed crossing event and retains one durable event`

The second real-boundary repro commits the USD 21 record before creating the isolated branch, so both worktrees inherit identical usage. It creates and explicitly commits the branch event through evaluateBoltCost with a hermetic notifier, while topic has no event. Finish then crosses independently in topic. Expected integration retains one valid durable metadata event without add/add conflicts, changes to ignores, dirty worktrees or weakened guards. Either valid delivery snapshot may be retained; remote exactly-once delivery is not asserted. The 120000 ms per-test timeout matches existing real Git/isolation fixture tests in finish.test.ts: they create repositories/worktrees and execute full integration with fixture checks, unlike pure unit tests. No global timeout, resource limit or suite command is changed.

### Timestamp matcher typing amendment

At 2026-11-07T21:29:50Z, after conflict `c-596402ecf3f6` was resolved as test-wrong and extending-tests restored, only the two new finish.test.ts timestamp matchers were annotated as `expect.any(String) as unknown`. This removes unsafe-assignment diagnostics while preserving the identical runtime String matcher. Test names, values, arguments, assertions and timeouts remain unchanged. The coordinator retains genuine red-1-1 evidence for the direct amendment lock; no tests or gates are run for this static typing amendment.
