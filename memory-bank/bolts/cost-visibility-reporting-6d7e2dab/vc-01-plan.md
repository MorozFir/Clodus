---
stage: plan
bolt: cost-visibility-reporting-6d7e2dab
---

# Cost visibility plan

## Objective

Non-blocking durable cost warnings and cache hit-rate/TTL reporting for FR-7 and FR-8.

## Criteria

### bolt-cost-warning

- `bolt-cost-warning#AC-1`: **Given** `cost.warn_usd_per_bolt` is unset, **When** the threshold resolves, **Then** it is 20
- `bolt-cost-warning#AC-2`: **Given** run records above the threshold, **When** the cost is evaluated, **Then** one event per bolt is written and `aidlc-run status` warns
- `bolt-cost-warning#AC-3`: **Given** a bolt on Orca, **When** the threshold is crossed, **Then** the notification carries the warning
- `bolt-cost-warning#AC-4`: **Given** a run with an unknown price, **When** the cost is shown, **Then** it is reported as unknown, not zero
- `bolt-cost-warning#AC-5`: **Given** a crossing, **When** it is reported, **Then** no bolt stops

Edge cases: none.

### cache-metrics-report

- `cache-metrics-report#AC-1`: **Given** run records with cache tokens, **When** `aidlc-models report` runs, **Then** the hit rate per model and stage is printed
- `cache-metrics-report#AC-2`: **Given** records with a TTL split, **When** the report runs, **Then** writes are split by TTL
- `cache-metrics-report#AC-3`: **Given** a record without a split, **When** the report runs, **Then** it is shown as unknown and the factor 1.25 applies only to it

Edge cases: none.

## Scope

Profile ts, production_globs/test_globs retain memory-bank/verification.yaml defaults. Writes restricted further to owned_paths in bolt.md, including the exact coordinator extension dated 2026-11-07. No suite definitions, limits, thresholds or historical evidence changes.

stub_files: integrations/specsmd/src/run/cost/warning.ts, integrations/specsmd/src/run/status.ts. Test author declares callable interfaces with NotImplementedError bodies, no implementation before red/lock. Existing public interfaces remain callable.

## Interfaces and compatibility

1. Execution config/schema: cost.warn_usd_per_bolt default 20, finite nonnegative USD. Crossing is known subtotal strictly greater than threshold. Count unknown records separately; subscription amounts are explicitly notional.
2. run/cost/warning.ts exports evaluateBoltCost({root, bolt, env?, now?, notify?}). It reads persisted cost_usd, resolves threshold and writes at most one durable cost-warning.json event per bolt under filesystem locking. Expose known total, unknown count, threshold and warning state. Never stop or mutate run lifecycle; notification failure cannot invalidate captured usage.
3. Add statusCommand in run/status.ts and register through createRunCli: aidlc-run status [--bolt id], JSON/text. Without bolt enumerate bolts. Read-only totals/unknown/threshold/warning display; no notifications or run/verification state writes.
4. Evaluate after successful captureSubagentUsage, bolt-target aidlc-models record, and finish record capture before integration. Intent-only records do not create bolt warnings. Replayed/repeated/concurrent evaluation cannot duplicate the event.
5. Add optional CachedUsage.cache_creation with ephemeral_5m_input_tokens and ephemeral_1h_input_tokens. Runtime validator, serialization and model-run schema agree, retain legacy records/unknown omissions. Transcript preserves complete TTL splits; mixed split/unsplit messages preserve unknown remainder. Input-file record round-trips the split. Reject negative/fractional/contradictory counts and unknown nested keys.
6. Cache report model/stage rows display reads/total-input hit rate (unknown when denominator/cache knowledge insufficient, including zero denominator), 5m/1h/unknown write tokens. Pricing multipliers: 1.25 known 5m, 2 known 1h, 1.25 unsplit remainder only. No aggregate/split double counting; totalInputTokens remains compatible. Mixed records retain their own unknown classification.
7. Use supported Orca orchestration send --type status --to run:<owning-run> --subject --body as the warning notification to this bolt's coordinator, with the recipient derived from its actual run/dispatch context, never an unrelated active session. No desktop toast capability is claimed. Preserve the durable warning event and report undelivered/unknown transport state on missing context or send failure without stopping the bolt or invalidating usage. One logical event per bolt is idempotent; do not claim exactly-once remote delivery. Hermetic sender/process doubles only during verification.
8. Matching docs/en/cost-visibility.md and docs/ru/cost-visibility.md cover purpose, components, interfaces/config, examples and operational delivery limitations.

## Planned traceability

1. bolt-cost-warning#AC-1 -> config default/override/invalid tests.
2. bolt-cost-warning#AC-2 -> durable concurrent/repeated crossing; registered CLI text/JSON; capture and record integration.
3. bolt-cost-warning#AC-3 -> actual supported Orca transport/payload using hermetic doubles.
4. bolt-cost-warning#AC-4 -> mixed/entirely unknown status/report, no zero presentation.
5. bolt-cost-warning#AC-5 -> capture/finish lifecycle preservation and notification failure.
6. cache-metrics-report#AC-1 -> model/stage report text/JSON hit rates.
7. cache-metrics-report#AC-2 -> transcript/record/schema round trip and TTL output.
8. cache-metrics-report#AC-3 -> legacy/mixed pricing, unknown labels, generated token accounting.
9. FR-7 notional disclosure -> report/status text assertions.

Exact executable ids go in vc-02-test-plan.md. Truthfully initially passing safeguards retain executable evidence; if the red gate requires manual classification, document their actual outcomes, never introduce artificial failures.

## Properties

1. For any bounded sequence of known/unknown costs, repeated/concurrent evaluation SHALL preserve unknown counts and emit at most one event per bolt.
2. For any bounded valid token counts, TTL accounting SHALL conserve writes/input tokens without double counting and use factor 2 for known 1h writes independently of unsplit records.

Use bounded fixed-seed fast-check generators and preserve the initial failing counterexample.

## Security surface

CLI bolt ids, execution YAML, run JSONL and transcript TTL cross into paths, event files and notification argv. Validate path containment and identifiers, reject symlinks for event writes, use argument arrays with bounded timeout, finite numeric validation and metadata-only payloads. Status stays read-only. Preserve secret-key guards.

## Loop settings

One review round after green; max_fix_passes: 1 (project default). Eight story criteria, two properties and non-blocking behavior fit the default budget.

## Loop overrides

Only two stub files; all gate defaults retained.

## Verification and prior decisions

All tests obey withTestRunLock. Run build/typecheck/lint/full format:check before green/completion; red/lock/green gates and mandatory separate roles use frozen model assignments. No invented effort/usage records. No decision-index.md exists. Current FR7/8, coordinator scope extension and literal trusted ignored paths apply. CP-A/CP-B are coordinator recommendations; CP-C human-only.

## Provider pricing provenance

Coordinator primary-source verification, 2026-11-07: Anthropic's [official SDK usage type](https://raw.githubusercontent.com/anthropics/anthropic-sdk-typescript/main/src/resources/messages/messages.ts) names `cache_creation.ephemeral_5m_input_tokens` and `ephemeral_1h_input_tokens`; [pricing](https://platform.claude.com/docs/en/about-claude/pricing) specifies 1.25 and 2 write multipliers for those TTLs, and [prompt caching](https://platform.claude.com/docs/en/build-with-claude/prompt-caching) describes aggregate accounting. These are provider cache multipliers; other modifiers may stack. Pricing an unknown TTL remainder at 1.25 is this project's backwards-compatible estimate, not an inference of actual TTL or a universal invoice guarantee. Subscription amounts remain notional.
