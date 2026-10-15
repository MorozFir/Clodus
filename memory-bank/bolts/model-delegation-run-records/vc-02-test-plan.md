---
stage: test
bolt: model-delegation-run-records
created: 2026-10-14T21:30:00Z
---

# Test Plan - model-delegation

## Summary

88 tests in 7 test files (vitest, co-located) cover the 4 stories and the coordination criterion `run-failure-kind#AC-1`
of the plan, including all edge-case rows. 4 of them are property tests. No criterion is manual. The tests were
written from the criteria and the decisions D1-D13 of the plan, not from code. Fixtures live in
`integrations/specsmd/testdata/models/runs/**` (a fixture root with catalogue, project rules with a price table, bolts
with run logs, and transcripts); `src/models/runs/test-helpers.ts` holds the builders (record, arbitrary record, stub
`orca` executable on `PATH`, `verification/` files). Fixture model ids are neutral placeholders.

One expectation of an earlier bolt changes because the commands `record`, `summary` and `report` are registered in
`src/models/cli/main.ts`: `src/models/cli/resolve.test.ts` ("command line exposes the four commands and rejects wrong
usage") checks that the four model-resolution-cli commands are present (expect.arrayContaining). The test title is unchanged.

Defined by the stubs (the contract for the implementation): the shapes `QualitySignals`, `CostRow`, `UsageUnknownRow`,
`BaselineResult`, `ReportTotals`, `Report` and `ReportInput` in `src/models/report/report.ts`. `--json` of `report`
returns the `report` object with keys sorted at every level; the rows of `by_stage`, `by_tier`, `by_model` cover the
records with known usage only and are sorted by key; `percent` is the difference as a percentage of the baseline cost.

## Tests

- `integrations/specsmd/src/models/runs/log.test.ts` - validator, fixed-order serialization, round trip (property), append, size limit in bytes, reading, paths (run-record-log#AC-1, #AC-3, #EC-1)
- `integrations/specsmd/src/models/runs/schema.test.ts` - schema `aidlc-model-run/v1` against the validator (run-record-log#AC-1)
- `integrations/specsmd/src/models/runs/record.test.ts` - `aidlc-models record`: line content, null usage, rejections, concurrency (2 and 20 calls), failure kind, input file, Orca usage through a stub executable (run-record-log#AC-1..#AC-4, run-failure-kind#AC-1, subagent-usage-capture#AC-3)
- `integrations/specsmd/src/models/runs/transcript.test.ts` - transcript sums per message id, tolerant parsing, missing file (subagent-usage-capture#AC-1, #AC-2, #EC-1)
- `integrations/specsmd/src/models/runs/summary.test.ts` - table, markers, replacement, idempotence (property), `summary` command (bolt-model-summary#AC-1, #AC-2, #EC-1)
- `integrations/specsmd/src/models/report/report.test.ts` - prices, tables, totals, unknown usage and price, baseline, quality signals, `report` command (cost-quality-report#AC-1..#AC-3, #EC-1)
- `integrations/specsmd/src/hook/subagent-usage.test.ts` - usage branch of `aidlc-hook subagent-stop` (subagent-usage-capture#AC-1, #AC-2, #EC-1)

## Stubs

- `integrations/specsmd/src/models/runs/types.ts` - constants and record types; no logic
- `integrations/specsmd/src/models/runs/log.ts` - validateRunRecord, serializeRunRecord, appendRunRecord, readRunRecords, runsFileFor; raise `NotImplementedError`
- `integrations/specsmd/src/models/runs/transcript.ts` - readTranscriptUsage; raises `NotImplementedError`
- `integrations/specsmd/src/models/runs/capture.ts` - STAGE_OF_AGENT_TYPE (empty), captureSubagentUsage; raises `NotImplementedError`
- `integrations/specsmd/src/models/runs/summary.ts` - markers, renderModelSummary, applyModelSummary, writeBoltSummary; raise `NotImplementedError`
- `integrations/specsmd/src/models/runs/commands.ts` - `record`, `summary`, `report` with the full option lists; `run` raises `NotImplementedError`
- `integrations/specsmd/src/models/report/report.ts` - report shapes, priceOf, buildReport, readQualitySignals, renderReport; raise `NotImplementedError`
- `integrations/specsmd/src/schema/model-run.schema.json` - `$schema`, `$id`, `title` only
- `integrations/specsmd/src/models/cli/main.ts` - registration of `runRecordsCommands` (real edit)
- `integrations/specsmd/src/hook/types.ts`, `integrations/specsmd/src/hook/input.ts` - optional field `agentTranscriptPath` mapped from `agent_transcript_path` (real edit)

## Traceability

The gates read exactly one fenced block with the info string `yaml aidlc-traceability` from this file, so keep a
single block and keep its keys unchanged. Test ids are `<file>::<full test name>`: the vitest full name joins the
describe and test titles with ` > `.

```yaml aidlc-traceability
schema: aidlc-traceability/v1
criteria:
  "run-record-log#AC-1": { tests: [
    "integrations/specsmd/src/models/runs/record.test.ts::record command > record appends one schema-valid line",
    "integrations/specsmd/src/models/runs/record.test.ts::record command > writes to the log of an intent with a null bolt",
    "integrations/specsmd/src/models/runs/record.test.ts::record command > computes the cost from the price of the assigned model",
    "integrations/specsmd/src/models/runs/record.test.ts::record command > observed model differing from the assigned one adds a note and sets the price",
    "integrations/specsmd/src/models/runs/record.test.ts::record command > an unresolvable stage keeps the record with null assignment fields and a note",
    "integrations/specsmd/src/models/runs/record.test.ts::record command > takes record fields from the input file and lets command line options win",
    "integrations/specsmd/src/models/runs/log.test.ts::validateRunRecord > accepts complete records and returns them unchanged",
    "integrations/specsmd/src/models/runs/log.test.ts::validateRunRecord > rejects records that break the field rules and names the path",
    "integrations/specsmd/src/models/runs/log.test.ts::serializeRunRecord > writes one compact line with the fixed key order and a trailing newline",
    "integrations/specsmd/src/models/runs/log.test.ts::serializeRunRecord > keeps non-ASCII text on one line",
    "integrations/specsmd/src/models/runs/log.test.ts::serializeRunRecord > round-trips any valid record through the validator (property)",
    "integrations/specsmd/src/models/runs/log.test.ts::appendRunRecord > appends complete lines and keeps the earlier ones",
    "integrations/specsmd/src/models/runs/log.test.ts::readRunRecords > reads every record in file order",
    "integrations/specsmd/src/models/runs/log.test.ts::readRunRecords > returns an empty list for a missing file",
    "integrations/specsmd/src/models/runs/log.test.ts::readRunRecords > names the file and the line of an invalid line",
    "integrations/specsmd/src/models/runs/log.test.ts::readRunRecords > rejects a line that is not JSON",
    "integrations/specsmd/src/models/runs/log.test.ts::runsFileFor > places the log below the bolt or the intent",
    "integrations/specsmd/src/models/runs/log.test.ts::record schema constants > names the schema, the file and the line limit",
    "integrations/specsmd/src/models/runs/schema.test.ts::model-run.schema.json > model-run schema agrees with the validator"
    ] }
  "run-record-log#AC-2": { tests: [
    "integrations/specsmd/src/models/runs/record.test.ts::record command > record without usage writes null usage and null cost"
    ] }
  "run-record-log#AC-3": { tests: [
    "integrations/specsmd/src/models/runs/record.test.ts::record command > record rejects prompt and secret-like fields",
    "integrations/specsmd/src/models/runs/record.test.ts::record command > leaves the existing log unchanged when an input is rejected",
    "integrations/specsmd/src/models/runs/record.test.ts::record command > rejects bad targets, stage keys, token counts and option combinations with exit 5",
    "integrations/specsmd/src/models/runs/log.test.ts::validateRunRecord > flags prompt and secret-like keys as forbidden at any depth",
    "integrations/specsmd/src/models/runs/log.test.ts::appendRunRecord > rejects an invalid candidate with exit code 5 and writes nothing",
    "integrations/specsmd/src/models/runs/log.test.ts::appendRunRecord > does not create the directory of the file",
    "integrations/specsmd/src/models/runs/log.test.ts::appendRunRecord > refuses a symbolic link at the file and leaves its target unchanged",
    "integrations/specsmd/src/models/runs/log.test.ts::appendRunRecord > refuses a symbolic link at the directory of the file"
    ] }
  "run-record-log#AC-4": { tests: [
    "integrations/specsmd/src/models/runs/record.test.ts::record command > concurrent records leave complete lines"
    ] }
  "run-record-log#EC-1": { tests: [
    "integrations/specsmd/src/models/runs/log.test.ts::line limit > line over 4 KiB is rejected",
    "integrations/specsmd/src/models/runs/log.test.ts::line limit > counts bytes, not characters, against the limit"
    ] }
  "run-failure-kind#AC-1": { tests: [
    "integrations/specsmd/src/models/runs/record.test.ts::record command > failed launch with unknown model records the failure kind"
    ] }
  "subagent-usage-capture#AC-1": { tests: [
    "integrations/specsmd/src/hook/subagent-usage.test.ts::usage capture on subagent stop > stop of an aidlc role sums transcript usage into the bolt log",
    "integrations/specsmd/src/models/runs/transcript.test.ts::readTranscriptUsage > usage is summed per message id",
    "integrations/specsmd/src/models/runs/transcript.test.ts::readTranscriptUsage > sums the usage of different models and lists them in order of appearance",
    "integrations/specsmd/src/models/runs/transcript.test.ts::readTranscriptUsage > lets the last line of a message id win",
    "integrations/specsmd/src/models/runs/transcript.test.ts::readTranscriptUsage > counts lines without a message id individually",
    "integrations/specsmd/src/models/runs/transcript.test.ts::readTranscriptUsage > skips unknown and invalid lines and ignores the synthetic model",
    "integrations/specsmd/src/models/runs/transcript.test.ts::readTranscriptUsage > sums the tokens of any set of distinct messages in any order (property)",
    "integrations/specsmd/src/hook/subagent-usage.test.ts::usage capture on subagent stop > maps every aidlc role to its verify stage",
    "integrations/specsmd/src/hook/subagent-usage.test.ts::usage capture on subagent stop > records the models seen in the transcript and a mismatch with the assigned model",
    "integrations/specsmd/src/hook/subagent-usage.test.ts::usage capture on subagent stop > a blocked stop records nothing and the allowed second stop records a failed run",
    "integrations/specsmd/src/hook/subagent-usage.test.ts::usage capture on subagent stop > an allowed stop with a valid output records a completed run",
    "integrations/specsmd/src/hook/subagent-usage.test.ts::usage capture on subagent stop > records nothing for other agent types and when no bolt is active",
    "integrations/specsmd/src/hook/subagent-usage.test.ts::usage capture on subagent stop > missing model configuration records null assignment fields with a note",
    "integrations/specsmd/src/hook/subagent-usage.test.ts::usage capture on subagent stop > a capture failure goes to stderr and never changes the stop decision"
    ] }
  "subagent-usage-capture#AC-2": { tests: [
    "integrations/specsmd/src/hook/subagent-usage.test.ts::usage capture on subagent stop > transcript without usage records null usage",
    "integrations/specsmd/src/models/runs/transcript.test.ts::readTranscriptUsage > gives null usage for a transcript without usage lines"
    ] }
  "subagent-usage-capture#AC-3": { tests: [
    "integrations/specsmd/src/models/runs/record.test.ts::record command with Orca usage > record takes usage from orca worker-show",
    "integrations/specsmd/src/models/runs/record.test.ts::record command with Orca usage > reads the other documented usage locations and camel-case names",
    "integrations/specsmd/src/models/runs/record.test.ts::record command with Orca usage > explicit token options win over the Orca figures",
    "integrations/specsmd/src/models/runs/record.test.ts::record command with Orca usage > an Orca failure leaves usage null with a note and does not change the exit code"
    ] }
  "subagent-usage-capture#EC-1": { tests: [
    "integrations/specsmd/src/hook/subagent-usage.test.ts::usage capture on subagent stop > missing transcript path records null usage",
    "integrations/specsmd/src/models/runs/transcript.test.ts::readTranscriptUsage > gives null usage for a missing path, a missing file and a directory"
    ] }
  "bolt-model-summary#AC-1": { tests: [
    "integrations/specsmd/src/models/runs/summary.test.ts::model usage summary > summary table is placed between the markers",
    "integrations/specsmd/src/models/runs/summary.test.ts::model usage summary > uses the observed model, shows a missing value as a dash and groups equal rows",
    "integrations/specsmd/src/models/runs/summary.test.ts::model usage summary > sorts rows by stage and then by executor",
    "integrations/specsmd/src/models/runs/summary.test.ts::summary command > writes the table into bolt.md and keeps the frontmatter and the body",
    "integrations/specsmd/src/models/runs/summary.test.ts::summary command > writeBoltSummary rewrites only the body of the bolt file",
    "integrations/specsmd/src/models/runs/summary.test.ts::summary command > refuses a missing bolt with exit 5 and an invalid record line with exit 5"
    ] }
  "bolt-model-summary#AC-2": { tests: [
    "integrations/specsmd/src/models/runs/summary.test.ts::model usage summary > rendering twice replaces the summary",
    "integrations/specsmd/src/models/runs/summary.test.ts::model usage summary > replaces only the text between existing markers",
    "integrations/specsmd/src/models/runs/summary.test.ts::summary command > running the command again replaces the table after new records",
    "integrations/specsmd/src/models/runs/summary.test.ts::model usage summary > applying the summary twice equals applying it once and keeps the text outside the markers (property)"
    ] }
  "bolt-model-summary#EC-1": { tests: [
    "integrations/specsmd/src/models/runs/summary.test.ts::model usage summary > no records render a single no delegations row",
    "integrations/specsmd/src/models/runs/summary.test.ts::summary command > a bolt without records gets the no delegations row"
    ] }
  "cost-quality-report#AC-1": { tests: [
    "integrations/specsmd/src/models/report/report.test.ts::report command > report prints cost per stage tier and model and quality signals",
    "integrations/specsmd/src/models/report/report.test.ts::buildReport > builds cost tables, totals and unknown usage from fixture records",
    "integrations/specsmd/src/models/report/report.test.ts::report command > renders the same report as text from the report data",
    "integrations/specsmd/src/models/report/report.test.ts::report command > an intent report adds its own records and the bolts of the intent only",
    "integrations/specsmd/src/models/report/report.test.ts::report command > a bolt without verification data is reported as such",
    "integrations/specsmd/src/models/report/report.test.ts::report command > refuses bad targets and invalid record lines with exit 5",
    "integrations/specsmd/src/models/report/report.test.ts::report command > an empty bolt prints an empty report with zero totals",
    "integrations/specsmd/src/models/report/report.test.ts::readQualitySignals > counts gates, rounds, escalations and confirmed findings from verification files",
    "integrations/specsmd/src/models/report/report.test.ts::readQualitySignals > a bolt without verification files has no verification data",
    "integrations/specsmd/src/models/report/report.test.ts::buildReport > recomputes costs from tokens and the current prices, not from the stored cost",
    "integrations/specsmd/src/models/report/report.test.ts::report command > reprices from the current price table",
    "integrations/specsmd/src/models/report/report.test.ts::priceOf > prices tokens per million at the observed model, else at the assigned one"
    ] }
  "cost-quality-report#AC-2": { tests: [
    "integrations/specsmd/src/models/report/report.test.ts::buildReport > baseline reprices tokens at the first candidate of the tier",
    "integrations/specsmd/src/models/report/report.test.ts::report command > baseline reprices tokens at the first candidate of the tier",
    "integrations/specsmd/src/models/report/report.test.ts::buildReport > baseline without a price gives unknown baseline figures",
    "integrations/specsmd/src/models/report/report.test.ts::report command > a baseline model without a price prints baseline cost unknown",
    "integrations/specsmd/src/models/report/report.test.ts::report command > rejects a baseline that is not a tier or has no candidate with exit 5"
    ] }
  "cost-quality-report#AC-3": { tests: [
    "integrations/specsmd/src/models/report/report.test.ts::buildReport > records without usage are listed and excluded from totals",
    "integrations/specsmd/src/models/report/report.test.ts::report command > records without usage are listed and excluded from totals",
    "integrations/specsmd/src/models/report/report.test.ts::buildReport > token totals equal the sums over the records with known usage (property)"
    ] }
  "cost-quality-report#EC-1": { tests: [
    "integrations/specsmd/src/models/report/report.test.ts::priceOf > model without a price has unknown cost",
    "integrations/specsmd/src/models/report/report.test.ts::report command > model without a price has unknown cost"
    ] }
properties:
  - { ref: "run-record-log#AC-1", test: "integrations/specsmd/src/models/runs/log.test.ts::serializeRunRecord > round-trips any valid record through the validator (property)" }
  - { ref: "bolt-model-summary#AC-2", test: "integrations/specsmd/src/models/runs/summary.test.ts::model usage summary > applying the summary twice equals applying it once and keeps the text outside the markers (property)" }
  - { ref: "cost-quality-report#AC-3", test: "integrations/specsmd/src/models/report/report.test.ts::buildReport > token totals equal the sums over the records with known usage (property)" }
  - { ref: "subagent-usage-capture#AC-1", test: "integrations/specsmd/src/models/runs/transcript.test.ts::readTranscriptUsage > sums the tokens of any set of distinct messages in any order (property)" }
extensions:
  "f-c612ec35bbca":
    epoch: 3
    tests:
      - "integrations/specsmd/src/hook/subagent-usage.test.ts::one record per run on repeated stops (review round 1, D16) > a later stop of the same transcript records only the usage not counted before"
      - "integrations/specsmd/src/hook/subagent-usage.test.ts::one record per run on repeated stops (review round 1, D16) > a stop that adds no new usage line records nothing"
      - "integrations/specsmd/src/hook/subagent-usage.test.ts::one record per run on repeated stops (review round 1, D16) > lines without a message id are counted by position once"
  "f-b05acabaedce":
    epoch: 3
    tests:
      - "integrations/specsmd/src/hook/subagent-usage.test.ts::one record per run on repeated stops (review round 1, D16) > a later stop of the same transcript records only the usage not counted before"
      - "integrations/specsmd/src/hook/subagent-usage.test.ts::one record per run on repeated stops (review round 1, D16) > the counted message ids are kept per transcript in the state file next to the log"
  "f-25eec40051a2":
    epoch: 3
    tests:
      - "integrations/specsmd/src/models/runs/transcript.test.ts::readTranscriptUsage cache tokens (review round 1, D14) > sums cache creation and cache read tokens next to input and output"
      - "integrations/specsmd/src/models/runs/transcript.test.ts::readTranscriptUsage cache tokens (review round 1, D14) > deduplicates cache figures by message id and counts a missing member as zero"
      - "integrations/specsmd/src/models/runs/transcript.test.ts::readTranscriptUsage cache tokens (review round 1, D14) > for any distinct messages the cache figures are the sums over the messages"
      - "integrations/specsmd/src/hook/subagent-usage.test.ts::cache tokens on subagent stop (review round 1, D14) > records the cache figures and a cost that prices them"
      - "integrations/specsmd/src/models/runs/log.test.ts::run log cache tokens and blank lines (review round 1, D14, D18) > a record with cache token members in usage is valid and is kept by append and read"
  "f-2c535b4723a2":
    epoch: 3
    tests:
      - "integrations/specsmd/src/models/report/report.test.ts::report cache tokens (review round 1, D14) > cost adds cache creation at 1.25 and cache read at 0.1 of the input price"
      - "integrations/specsmd/src/models/report/report.test.ts::report cache tokens (review round 1, D14) > a null cache figure counts zero in the cost"
      - "integrations/specsmd/src/models/report/report.test.ts::report cache tokens (review round 1, D14) > report input tokens count input plus cache creation plus cache read"
      - "integrations/specsmd/src/models/report/report.test.ts::report cache tokens (review round 1, D14) > the rendered tables show the cache write and cache read columns"
      - "integrations/specsmd/src/models/runs/summary.test.ts::summary cache tokens, cells and markers (review round 1, D14, D18) > the Tokens column counts input, cache creation and cache read tokens and the output"
      - "integrations/specsmd/src/models/runs/record.test.ts::record command cache tokens (review round 1, D14) > record stores the cache token options in usage and omits them when absent"
      - "integrations/specsmd/src/models/runs/record.test.ts::record command cache tokens (review round 1, D14) > record rejects a negative or fractional cache token option with exit 5"
      - "integrations/specsmd/src/models/runs/record.test.ts::record command cache tokens (review round 1, D14) > record takes cache figures from the Orca usage object in both spellings"
  "f-06c3c5181785":
    epoch: 3
    tests:
      - "integrations/specsmd/src/models/runs/record.test.ts::model match and price lookup (review round 1, D15) > an assigned alias that is a segment of the observed id is not a mismatch"
  "f-cdf88e85b61b":
    epoch: 3
    tests:
      - "integrations/specsmd/src/models/runs/record.test.ts::model match and price lookup (review round 1, D15) > an assigned alias that is a segment of the observed id is not a mismatch"
      - "integrations/specsmd/src/models/runs/record.test.ts::model match and price lookup (review round 1, D15) > the price of the assigned alias is used when the matching observed id has no price"
      - "integrations/specsmd/src/models/report/report.test.ts::report price lookup by model match (review round 1, D15) > the assigned alias prices a matching observed id without its own price"
  "f-2873804441d2":
    epoch: 3
    tests:
      - "integrations/specsmd/src/hook/subagent-usage.test.ts::observed model and notes on subagent stop (review round 1, D17, D18) > the observed model is the model of the last usage line"
  "f-4c487ccba1f7":
    epoch: 3
    tests:
      - "integrations/specsmd/src/hook/subagent-usage.test.ts::observed model and notes on subagent stop (review round 1, D17, D18) > the observed model is the model of the last usage line"
  "f-1d4e3eea6726":
    epoch: 3
    tests:
      - "integrations/specsmd/src/hook/subagent-usage.test.ts::observed model and notes on subagent stop (review round 1, D17, D18) > a note over 200 characters is clipped and the record is still written"
      - "integrations/specsmd/src/models/runs/record.test.ts::clipped capture notes (review round 1, D18) > a mismatch note over 200 characters is clipped and the record stays valid"
  "f-6d72c3106553":
    epoch: 3
    tests:
      - "integrations/specsmd/src/models/report/report.test.ts::report without a bolts directory (review round 1, D18) > an intent report treats a missing bolts directory as no bolts"
  "f-cdd39869a9b5":
    epoch: 3
    tests:
      - "integrations/specsmd/src/models/runs/log.test.ts::run log cache tokens and blank lines (review round 1, D14, D18) > append after a file without a final newline starts a new line"
      - "integrations/specsmd/src/models/runs/log.test.ts::run log cache tokens and blank lines (review round 1, D14, D18) > read skips blank lines"
  "f-cf06168f7ba4":
    epoch: 3
    tests:
      - "integrations/specsmd/src/models/runs/summary.test.ts::summary cache tokens, cells and markers (review round 1, D14, D18) > a cell replaces CR and LF by a space and keeps one row per group"
  "f-f49a61cda4f7":
    epoch: 3
    tests:
      - "integrations/specsmd/src/models/runs/summary.test.ts::summary cache tokens, cells and markers (review round 1, D14, D18) > a start marker without an end marker gives exactly one section"
      - "integrations/specsmd/src/models/runs/summary.test.ts::summary cache tokens, cells and markers (review round 1, D14, D18) > an end marker before the start marker gives exactly one section"
      - "integrations/specsmd/src/models/runs/summary.test.ts::summary cache tokens, cells and markers (review round 1, D14, D18) > two pairs of markers give exactly one section"
      - "integrations/specsmd/src/models/runs/summary.test.ts::summary cache tokens, cells and markers (review round 1, D14, D18) > a body with a lone start marker is repaired by the command and stays stable"
```

## Properties

- `run-record-log#AC-1`: for any valid record, parsing its serialized line gives a valid record equal to it - `integrations/specsmd/src/models/runs/log.test.ts::serializeRunRecord > round-trips any valid record through the validator (property)`; generator: records with one target, a failure kind only for failed outcomes, usage known or unknown as a pair
- `bolt-model-summary#AC-2`: applying the summary twice equals applying it once and the text outside the markers is unchanged - `integrations/specsmd/src/models/runs/summary.test.ts::model usage summary > applying the summary twice equals applying it once and keeps the text outside the markers (property)`; generator: record lists and bodies without markers or with one marker pair
- `cost-quality-report#AC-3`: token totals equal the sums over the records with known usage only - `integrations/specsmd/src/models/report/report.test.ts::buildReport > token totals equal the sums over the records with known usage (property)`; generator: record lists of up to 12 records
- `subagent-usage-capture#AC-1`: the summed usage of distinct messages does not depend on line order - `integrations/specsmd/src/models/runs/transcript.test.ts::readTranscriptUsage > sums the tokens of any set of distinct messages in any order (property)`; generator: up to 12 messages with token counts up to a million

## Manual Criteria

None. The Orca criterion `subagent-usage-capture#AC-3` is automated with a stub `orca` executable placed first on `PATH`;
a check against a live Orca runtime is outside this bolt.

## Extensions

Repro tests of review round 1 (decisions D14-D18); every one fails against the current code on an assertion. Finding -> tests:

- `f-c612ec35bbca` (epoch 3): repeated stops of one transcript log overlapping usage - `integrations/specsmd/src/hook/subagent-usage.test.ts::one record per run on repeated stops (review round 1, D16) > a later stop of the same transcript records only the usage not counted before` ; `integrations/specsmd/src/hook/subagent-usage.test.ts::one record per run on repeated stops (review round 1, D16) > a stop that adds no new usage line records nothing` ; `integrations/specsmd/src/hook/subagent-usage.test.ts::one record per run on repeated stops (review round 1, D16) > lines without a message id are counted by position once`
- `f-b05acabaedce` (epoch 3): second stop of the same agent records the first run's tokens again - `integrations/specsmd/src/hook/subagent-usage.test.ts::one record per run on repeated stops (review round 1, D16) > a later stop of the same transcript records only the usage not counted before` ; `integrations/specsmd/src/hook/subagent-usage.test.ts::one record per run on repeated stops (review round 1, D16) > the counted message ids are kept per transcript in the state file next to the log`
- `f-25eec40051a2` (epoch 3): transcript reader drops cache tokens - `integrations/specsmd/src/models/runs/transcript.test.ts::readTranscriptUsage cache tokens (review round 1, D14) > sums cache creation and cache read tokens next to input and output` ; `integrations/specsmd/src/models/runs/transcript.test.ts::readTranscriptUsage cache tokens (review round 1, D14) > deduplicates cache figures by message id and counts a missing member as zero` ; `integrations/specsmd/src/models/runs/transcript.test.ts::readTranscriptUsage cache tokens (review round 1, D14) > for any distinct messages the cache figures are the sums over the messages` ; `integrations/specsmd/src/hook/subagent-usage.test.ts::cache tokens on subagent stop (review round 1, D14) > records the cache figures and a cost that prices them` ; `integrations/specsmd/src/models/runs/log.test.ts::run log cache tokens and blank lines (review round 1, D14, D18) > a record with cache token members in usage is valid and is kept by append and read`
- `f-2c535b4723a2` (epoch 3): cache tokens missing from usage, cost, summary and report - `integrations/specsmd/src/models/report/report.test.ts::report cache tokens (review round 1, D14) > cost adds cache creation at 1.25 and cache read at 0.1 of the input price` ; `integrations/specsmd/src/models/report/report.test.ts::report cache tokens (review round 1, D14) > a null cache figure counts zero in the cost` ; `integrations/specsmd/src/models/report/report.test.ts::report cache tokens (review round 1, D14) > report input tokens count input plus cache creation plus cache read` ; `integrations/specsmd/src/models/report/report.test.ts::report cache tokens (review round 1, D14) > the rendered tables show the cache write and cache read columns` ; `integrations/specsmd/src/models/runs/summary.test.ts::summary cache tokens, cells and markers (review round 1, D14, D18) > the Tokens column counts input, cache creation and cache read tokens and the output` ; `integrations/specsmd/src/models/runs/record.test.ts::record command cache tokens (review round 1, D14) > record stores the cache token options in usage and omits them when absent` ; `integrations/specsmd/src/models/runs/record.test.ts::record command cache tokens (review round 1, D14) > record rejects a negative or fractional cache token option with exit 5` ; `integrations/specsmd/src/models/runs/record.test.ts::record command cache tokens (review round 1, D14) > record takes cache figures from the Orca usage object in both spellings`
- `f-06c3c5181785` (epoch 3): alias vs full model id compared literally - `integrations/specsmd/src/models/runs/record.test.ts::model match and price lookup (review round 1, D15) > an assigned alias that is a segment of the observed id is not a mismatch`
- `f-cdf88e85b61b` (epoch 3): false model-mismatch note and alias/full-id price lookup - `integrations/specsmd/src/models/runs/record.test.ts::model match and price lookup (review round 1, D15) > an assigned alias that is a segment of the observed id is not a mismatch` ; `integrations/specsmd/src/models/runs/record.test.ts::model match and price lookup (review round 1, D15) > the price of the assigned alias is used when the matching observed id has no price` ; `integrations/specsmd/src/models/report/report.test.ts::report price lookup by model match (review round 1, D15) > the assigned alias prices a matching observed id without its own price`
- `f-2873804441d2` (epoch 3): observed model is not the model of the last line - `integrations/specsmd/src/hook/subagent-usage.test.ts::observed model and notes on subagent stop (review round 1, D17, D18) > the observed model is the model of the last usage line`
- `f-4c487ccba1f7` (epoch 3): observed model a,b,a records b - `integrations/specsmd/src/hook/subagent-usage.test.ts::observed model and notes on subagent stop (review round 1, D17, D18) > the observed model is the model of the last usage line`
- `f-1d4e3eea6726` (epoch 3): capture notes over 200 characters drop the record - `integrations/specsmd/src/hook/subagent-usage.test.ts::observed model and notes on subagent stop (review round 1, D17, D18) > a note over 200 characters is clipped and the record is still written` ; `integrations/specsmd/src/models/runs/record.test.ts::clipped capture notes (review round 1, D18) > a mismatch note over 200 characters is clipped and the record stays valid`
- `f-6d72c3106553` (epoch 3): report --intent fails without memory-bank/bolts - `integrations/specsmd/src/models/report/report.test.ts::report without a bolts directory (review round 1, D18) > an intent report treats a missing bolts directory as no bolts`
- `f-cdd39869a9b5` (epoch 3): log without final newline or with blank line breaks reads - `integrations/specsmd/src/models/runs/log.test.ts::run log cache tokens and blank lines (review round 1, D14, D18) > append after a file without a final newline starts a new line` ; `integrations/specsmd/src/models/runs/log.test.ts::run log cache tokens and blank lines (review round 1, D14, D18) > read skips blank lines`
- `f-cf06168f7ba4` (epoch 3): summary cell with a line break splits the table row - `integrations/specsmd/src/models/runs/summary.test.ts::summary cache tokens, cells and markers (review round 1, D14, D18) > a cell replaces CR and LF by a space and keeps one row per group`
- `f-f49a61cda4f7` (epoch 3): unpaired summary markers append a section on every render - `integrations/specsmd/src/models/runs/summary.test.ts::summary cache tokens, cells and markers (review round 1, D14, D18) > a start marker without an end marker gives exactly one section` ; `integrations/specsmd/src/models/runs/summary.test.ts::summary cache tokens, cells and markers (review round 1, D14, D18) > an end marker before the start marker gives exactly one section` ; `integrations/specsmd/src/models/runs/summary.test.ts::summary cache tokens, cells and markers (review round 1, D14, D18) > two pairs of markers give exactly one section` ; `integrations/specsmd/src/models/runs/summary.test.ts::summary cache tokens, cells and markers (review round 1, D14, D18) > a body with a lone start marker is repaired by the command and stays stable`

## Amendments

Conflict `c-fe2ca997d518` (resolved test-wrong, Egor Morozov, delegated) led to two amendments; titles unchanged:

- `integrations/specsmd/src/models/runs/record.test.ts` ("rejects bad targets, stage keys, token counts and option combinations with exit 5"): `rec(["--input-tokens", "-1"])` became `rec(["--input-tokens=-1"])`, because `parseArgs` in strict mode rejects a separate value that starts with `-` as a usage error (exit 2) before the command runs; the `=` form reaches the validation of D6 (exit 5).
- `integrations/specsmd/src/models/cli/resolve.test.ts` ("command line exposes the four commands and rejects wrong usage"): the command list assertion is `expect.arrayContaining(["complexity", "doctor", "freeze", "resolve"])` (shared amendment for all parallel bolts; replaces the seven-name list).

Conflict `c-81a30e4eb754` (resolved test-wrong, Egor Morozov, delegated): the fixture
`testdata/models/runs/transcripts/usage.jsonl` carries `cache_read_input_tokens: 999` on `msg_1` as a decoy for the
original reading of D7 (cache figures ignored); decision D14 reverses that reading, so three expectations now include
`cache_read_input_tokens: 999`; titles unchanged:

- `integrations/specsmd/src/models/runs/transcript.test.ts` ("usage is summed per message id"): usage
  `{ input_tokens: 360, output_tokens: 85, cache_read_input_tokens: 999 }`.
- `integrations/specsmd/src/hook/subagent-usage.test.ts` ("stop of an aidlc role sums transcript usage into the bolt
  log"): the same usage and cost `0.0026547` (cache read at 0.1 of the input price).
- `integrations/specsmd/src/hook/subagent-usage.test.ts` ("maps every aidlc role to its verify stage"): the same usage.
