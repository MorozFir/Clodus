# Cost visibility

Cost warnings make a bolt's recorded spending visible without stopping its execution. Subscription usage is a **notional estimate**, not a bill or an account balance. Unknown prices remain unknown.

## Configuration

Set a finite, nonnegative USD threshold in `memory-bank/execution.yaml`:

```yaml
cost:
  warn_usd_per_bolt: 20
```

The default is 20 when the setting is absent. A warning crosses the threshold only when the sum of known recorded costs is strictly greater than it. Equality does not cross; zero is a valid threshold. Unknown records do not contribute an invented zero price: the output reports their count alongside the known subtotal.

## Components and interfaces

- `src/run/cost/` evaluates persisted bolt run records and stores one logical crossing event in `memory-bank/bolts/<bolt>/cost-warning.json`.
- `src/run/status.ts` provides read-only cost status through `aidlc-run status`.
- The capture, manual record and finish paths evaluate spending after recording usage. Intent-only records do not create a bolt event.
- `src/models/report/` groups token usage and estimated costs by stage and model, with cache hit rates and write TTLs.
- `src/models/runs/` and `model-run.schema.json` retain optional TTL metadata alongside legacy records.

The paths above are relative to `integrations/specsmd/`. Repeated or concurrent evaluations preserve one durable logical crossing event per bolt. Warning evaluation does not stop execution or change completion decisions.

## Usage

```sh
aidlc-run status --bolt indexer-core-chunking-87d7fac1
aidlc-run status --bolt indexer-core-chunking-87d7fac1 --json
aidlc-run status
aidlc-models report --bolt indexer-core-chunking-87d7fac1
aidlc-models report --bolt indexer-core-chunking-87d7fac1 --json
```

Status without `--bolt` lists bolts. Status reads current spending and warning information without creating crossing events, sending notifications or changing run state. The cost report also supports the existing intent and baseline options.

## Cache accounting

The hit rate is cache-read input tokens divided by total input tokens, including uncached input and cache writes. A zero denominator or missing cache knowledge is reported as unknown. Reports expose five-minute writes, one-hour writes and an unknown-TTL remainder for each model and stage. Aggregating records preserves that remainder rather than assigning it a TTL.

Run records may carry provider-shaped TTL fields:

```json
{
  "input_tokens": 10,
  "output_tokens": 0,
  "cache_creation_input_tokens": 55,
  "cache_read_input_tokens": 40,
  "cache_creation": {
    "ephemeral_5m_input_tokens": 20,
    "ephemeral_1h_input_tokens": 30
  }
}
```

This example has 20 five-minute writes, 30 one-hour writes and 5 writes with unknown TTL. The aggregate creation count is counted once. Legacy records without a split remain readable. Negative, fractional or contradictory TTL counts and unexpected nested fields are rejected.

For Anthropic cache writes, the documented input-price multipliers are 1.25 for five minutes and 2 for one hour; cache reads use 0.1. The project retains 1.25 as its compatibility estimate for an **unknown** TTL remainder. This fallback does not identify the actual TTL and does not guarantee an invoice amount. Other pricing modifiers may stack; configured prices and provider billing determine actual charges.

Sources: [official usage types](https://raw.githubusercontent.com/anthropics/anthropic-sdk-typescript/main/src/resources/messages/messages.ts), [pricing](https://platform.claude.com/docs/en/about-claude/pricing), [prompt caching](https://platform.claude.com/docs/en/build-with-claude/prompt-caching).

## Orca delivery and operations

For an Orca run, the warning uses supported `orchestration send --type status` messaging to the owning run's coordinator. The recipient comes from the bolt's recorded dispatch context; an unrelated active session is never a fallback. This is a coordinator message, with no desktop-toast guarantee.

Missing ownership or transport failure leaves the durable warning available in status and reports an unknown or undelivered notification state. Notification failure does not invalidate recorded usage or stop the bolt. Logical event idempotence does not imply exactly-once remote delivery. Inspect status and the event when reconciling an interrupted delivery; do not interpret a missing acknowledgement as proof that no remote message arrived.

During completion, validated warning metadata is committed explicitly before the real clean-worktree integration guard. If the incoming bolt branch already contains a committed warning snapshot, its validated Git blob is retained on the topic branch to avoid an add/add metadata conflict. Only the warning path is included in that persistence step; no ignore or trust exemptions are introduced.

## Known limitation

When a captured transcript contains only one TTL member and omits the aggregate creation count, current normalization can infer a complete count and display a definite hit rate or unknown-TTL remainder. Direct record ingestion preserves incomplete knowledge; complete splits and explicit aggregate counts are unaffected. Follow-up `f-0125236cc333` tracks preservation of unknown values throughout transcript capture and reporting, with dedicated regression coverage.
