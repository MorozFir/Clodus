---
stage: plan
bolt: model-delegation-run-records
created: 2026-10-14T20:10:00Z
---

# Plan - model-delegation-run-records

## Objective

Deliver run records, usage capture, the bolt model summary and the cost and quality report (design section 7 and 8;
FR-9, FR-10): the append-only log `model-runs.jsonl` written by `aidlc-models record`, the schema
`aidlc-model-run/v1` (`src/schema/model-run.schema.json`), usage capture from the transcript of a finished `aidlc-*`
subagent in `aidlc-hook subagent-stop`, the summary table in `bolt.md` (`aidlc-models summary --bolt <id>`) and
`aidlc-models report (--bolt|--intent) [--baseline <tier>]`. Covers stories `run-record-log`,
`subagent-usage-capture`, `bolt-model-summary`, `cost-quality-report`. The call of the summary from the bolt
completion step (`bolt-complete.cjs`, vendored) belongs to bolt `model-delegation-aidlc-wiring`.

## Criteria

### run-record-log

- `run-record-log#AC-1`: **Given** a delegation outcome, **When** record runs, **Then** one line validating against `aidlc-model-run/v1` is appended
- `run-record-log#AC-2`: **Given** missing usage, **When** record runs, **Then** usage fields are `null`
- `run-record-log#AC-3`: **Given** input containing a `prompt` or secret-like field, **When** record runs, **Then** it is rejected
- `run-record-log#AC-4`: **Given** two concurrent `record` calls, **When** both finish, **Then** the file holds two complete lines
- `run-record-log#EC-1`: Line over 4 KiB -> rejected

### subagent-usage-capture

- `subagent-usage-capture#AC-1`: **Given** a subagent transcript JSONL with usage entries, **When** the hook runs, **Then** input and output tokens are summed and recorded for the role's stage
- `subagent-usage-capture#AC-2`: **Given** a transcript without usage, **When** the hook runs, **Then** usage is `null`
- `subagent-usage-capture#AC-3`: **Given** an Orca worker with usage in `worker-show --json`, **When** record runs, **Then** usage is taken from it
- `subagent-usage-capture#EC-1`: Transcript path missing -> record with null usage

### bolt-model-summary

- `bolt-model-summary#AC-1`: **Given** run records of a bolt, **When** the summary is rendered, **Then** a table stage | executor | tier | model | effort | runs | tokens | cost is placed between fixed markers
- `bolt-model-summary#AC-2`: **Given** rendering twice, **When** the summary is rendered, **Then** the content between markers is replaced, not duplicated
- `bolt-model-summary#EC-1`: No records -> table with a single 'no delegations' row

### cost-quality-report

- `cost-quality-report#AC-1`: **Given** fixture records and a price table, **When** report runs, **Then** cost per stage, tier and model and quality signals (gate results, rounds, escalations, confirmed findings) are printed
- `cost-quality-report#AC-2`: **Given** `--baseline deep`, **When** report runs, **Then** recorded tokens are repriced at the first `deep` candidate and the difference is shown
- `cost-quality-report#AC-3`: **Given** records without usage, **When** report runs, **Then** they are listed as 'usage unknown' and excluded from totals
- `cost-quality-report#EC-1`: Model missing from price table -> cost 'unknown' for those rows

### coordination (dispatch, model-resolution-discovery)

- `run-failure-kind#AC-1`: **Given** an Orca launch that failed because the model is unknown, **When** `record --outcome failed --failure unknown-model` runs, **Then** the appended record has `outcome: failed` and `failure: unknown-model` and validates against `aidlc-model-run/v1`

## Scope

Profile: `ts` (project default), with the `production_globs` override below.

- `production_globs`: `integrations/specsmd/src/**/*.ts` (profile default) plus
  `integrations/specsmd/src/schema/model-run.schema.json` (expected output, not TypeScript). Owned paths (design
  section 1): `src/models/runs/**`, `src/models/report/**`, `src/hook/subagent-stop.ts` (usage branch),
  `src/schema/model-run.schema.json`. Approved by the coordinator outside the owned paths (Egor Morozov, delegated):
  `src/hook/types.ts` (one optional `HookInput` field `agentTranscriptPath`), `src/hook/input.ts` (one parsed field),
  `src/models/cli/main.ts` (one import line and one spread line registering `record`, `summary`, `report`).
  `src/models/config/**`, `src/models/resolve/**`, `src/models/catalog/**`, `src/models/cli/context.ts`,
  `src/models/cli/resolve.ts`, `src/gate/**` and `src/shared/**` are reused unchanged.
- `test_globs`: profile defaults. Tests co-located: `src/models/runs/*.test.ts`, `src/models/report/*.test.ts`,
  `src/hook/subagent-usage.test.ts` (hook branch through `runHook` / `subagentStop`); helpers
  `src/models/runs/test-helpers.ts`; fixtures `integrations/specsmd/testdata/models/runs/**` (fixture root with
  `.specsmd/aidlc/model-catalog.yaml`, `memory-bank/model-selection.yaml` with a price table, bolts with
  `model-runs.jsonl` and `verification/` ledger files, transcripts), copied to temporary directories by tests that
  write. Fixture model ids are neutral placeholders (`model-a`, `model-b`, ...); `src/**` stays free of model ids
  (`no-model-ids.test.ts`).
- `stub_files` (bodies throw `NotImplementedError` or return zero values; signatures are the contract):
  - `integrations/specsmd/src/models/runs/types.ts`
  - `integrations/specsmd/src/models/runs/log.ts`
  - `integrations/specsmd/src/models/runs/transcript.ts`
  - `integrations/specsmd/src/models/runs/capture.ts`
  - `integrations/specsmd/src/models/runs/summary.ts`
  - `integrations/specsmd/src/models/runs/commands.ts`
  - `integrations/specsmd/src/models/report/report.ts`
  - `integrations/specsmd/src/schema/model-run.schema.json` (stub: `$schema`, `$id`, `title`; completed in stage 3)
  - `integrations/specsmd/src/models/cli/main.ts` (registration line of `runRecordsCommands`)
  - `integrations/specsmd/src/hook/types.ts`, `integrations/specsmd/src/hook/input.ts` (the optional field)
- Public interfaces (starting contract for the test author; the stubs fix the final signatures):
  - `src/models/runs/types.ts`: `RUN_SCHEMA = "aidlc-model-run/v1"`, `RUNS_FILE = "model-runs.jsonl"`,
    `MAX_LINE_BYTES = 4096`, `RunRecord` (fields of D1), `RunUsage`, `Executor = "orca" | "subagent" | "session"`,
    `Outcome = "completed" | "failed"`, `GateResult = "passed" | "failed"`, `FailureKind = "unknown-model" | "other"`.
  - `src/models/runs/log.ts`: `validateRunRecord(raw: unknown): ValidationResult<RunRecord>` (issues with JSON
    paths); `serializeRunRecord(record: RunRecord): string` (one line, fixed key order of D1, trailing `\n`);
    `appendRunRecord(file: string, candidate: unknown): Promise<RunRecord>` (validate, serialize, size check,
    single `O_APPEND` write; throws `ModelConfigError` exit 5); `readRunRecords(file: string): Promise<RunRecord[]>`
    (missing file = `[]`; invalid line -> `ModelConfigError` naming the file and the line number);
    `runsFileFor(root: string, target: { bolt: string } | { intent: string }): string`.
  - `src/models/runs/transcript.ts`: `readTranscriptUsage(path: string | undefined): Promise<TranscriptUsage>` with
    `TranscriptUsage = { usage: RunUsage; models: string[] }` (D7).
  - `src/models/runs/capture.ts`: `STAGE_OF_AGENT_TYPE` (agent type -> `verify.<role>`),
    `captureSubagentUsage(options: { root: string; bolt: string; agentType: string; transcriptPath?: string;
    outcome: Outcome; now: () => string }): Promise<RunRecord | null>` (D7).
  - `src/models/runs/summary.ts`: `SUMMARY_START`, `SUMMARY_END`, `renderModelSummary(records: readonly RunRecord[],
    prices: ProjectRules["prices"]): string`, `applyModelSummary(body: string, table: string): string`,
    `writeBoltSummary(boltFile: string, records: readonly RunRecord[], prices: ProjectRules["prices"]): Promise<void>`.
  - `src/models/report/report.ts`: `priceOf(record, prices): number | null`, `buildReport(input: { records:
    readonly RunRecord[]; prices; baseline?: { tier: Tier; model: string | null }; signals: readonly
    QualitySignals[] }): Report`, `readQualitySignals(boltDir: string, bolt: string): QualitySignals`,
    `renderReport(report: Report): string`.
  - `src/models/runs/commands.ts`: `recordCommand`, `summaryCommand`, `reportCommand: CommandSpec`;
    `runRecordsCommands: readonly CommandSpec[]` (registered in `main.ts`).
  - `src/hook/types.ts`: `HookInput.agentTranscriptPath?: string`; `src/hook/input.ts` maps
    `agent_transcript_path`.
  - Command line (exit codes design section 8: 0 ok, 2 usage, 5 configuration or rejected input):
    - `aidlc-models record (--bolt <id> | --intent <id>) --stage <key> --executor <orca|subagent|session>
      --outcome <completed|failed> [--gate <passed|failed>] [--failure <unknown-model|other>]
      [--input-tokens <n> --output-tokens <n>] [--observed-model <id>] [--orca-dispatch <id>] [--note <text>]...
      [--input <file>] [--client <id>] [--json]`
    - `aidlc-models summary --bolt <id> [--json]`
    - `aidlc-models report (--bolt <id> | --intent <id>) [--baseline <tier>] [--client <id>] [--json]`

### Decisions made in this plan (approved at CP-A)

- D1 Record `aidlc-model-run/v1` (design 7, extended): one JSON object per line, keys in this order: `ts` (UTC,
  `YYYY-MM-DDTHH:MM:SSZ`), `stage` (catalogue key), `bolt` (id or `null`), `intent` (id or `null`; exactly one of
  `bolt`/`intent` is non-null), `client` (string or `null`), `executor` (`orca|subagent|session`), `tier`
  (`fast|standard|deep` or `null`), `model` (assigned model id or `null`), `observed_model` (model id reported by the
  executor or `null`), `effort` (`low|medium|high|max` or `null`), `complexity` (`{level, source}` or `null`),
  `provenance` (`{tier, effort, model}` or `null`), `notes` (array of at most 20 strings, each at most 200
  characters), `outcome` (`completed|failed`), `gate` (`passed|failed` or `null`), `failure` (`unknown-model|other`
  or `null`; non-null only with `outcome: failed`), `usage` (`{input_tokens, output_tokens}`, each a non-negative
  integer or `null`), `cost_usd` (non-negative number or `null`). Model ids satisfy `MODEL_ID_PATTERN`.
  `additionalProperties: false` at every level. `model-run.schema.json` (draft 2020-12) mirrors the hand-written
  validator; a schema test checks both against the same valid and invalid records (pattern of
  `src/gate/loop/schema.test.ts`).
- D2 Rejected input (`run-record-log#AC-3`): any key outside D1 is rejected; a key named `prompt` (any case, any
  depth) or a key matching `/(key|token|secret|password|credential|auth)/i` other than `usage.input_tokens` and
  `usage.output_tokens` gets the message `forbidden field <path>: run records hold metadata only`. Rejection exits 5
  and appends nothing. `--input <file>` is a JSON object with the optional record fields `usage`, `observed_model`,
  `notes`, `gate`, `failure`, `outcome`; options given on the command line win over the file.
- D3 Append (`AC-4`, `EC-1`): the serialized line (with `\n`) must be at most 4096 bytes (UTF-8), else exit 5 naming
  the size; the file is opened with `O_WRONLY | O_APPEND | O_CREAT | O_NOFOLLOW`, mode `0o644`, and the line is
  written with one `write` call of one buffer; a short write is an error. A symbolic link at the bolt or intent
  directory or at the file is refused (exit 5). The directory is never created: the bolt (`boltPaths` of
  `context.ts`) or `memory-bank/intents/<id>/` must exist.
- D4 Target: `--bolt <id>` -> `memory-bank/bolts/<id>/model-runs.jsonl`; `--intent <id>` ->
  `memory-bank/intents/<id>/model-runs.jsonl`; neither or both -> exit 5; ids follow `checkBoltId`. `--stage` must be
  a catalogue key (`checkStageKey`, exit 5 with close matches).
- D5 Assignment fields: `client`, `tier`, `model`, `effort`, `complexity`, `provenance` and the assignment `notes`
  come from the same resolution as `aidlc-models resolve --stage <key> [--bolt <id>] [--client <id>]` (frozen
  assignment first). A `ResolutionError` does not stop the record: those fields are `null` and the note
  `unresolved: <message>` is added. A configuration error exits 5. When `observed_model` is set and differs from
  `model`, the note `model-mismatch: assigned <model>, observed <observed>` is added.
- D6 Usage: `--input-tokens`/`--output-tokens` are non-negative integers (else exit 5); each absent figure is `null`,
  never guessed. `--orca-dispatch <id>` runs `orca orchestration worker-show --dispatch <id> --json` (argument
  array, 20 s timeout, `src/shared/exec.ts`) and reads usage from the first object among `result.worker.usage`,
  `result.usage`, `result.dispatch.usage` with numeric `input_tokens`/`output_tokens` (or
  `inputTokens`/`outputTokens`); a string `model` in that object fills `observed_model`. A failing command,
  unparseable output or no usage gives `null` usage and the note `usage: orca worker-show <reason>`; it never changes
  the exit code. Explicit token options win over Orca figures. `cost_usd` is computed at record time from the project
  price table (D9) and is `null` when usage or price is unknown.
- D7 Usage capture in `aidlc-hook subagent-stop`: agent types `aidlc-test-author`, `aidlc-implementer`,
  `aidlc-security-verifier`, `aidlc-functional-verifier`, `aidlc-edge-case-auditor`, `aidlc-finding-refuter` map to
  stage `verify.<role>`. The capture runs only on a stop that the hook allows (a blocked stop records nothing, so a
  run is recorded once), for the first active bolt of `discoverActive` (none -> no record). Transcript: the hook input
  field `agent_transcript_path` (`HookInput.agentTranscriptPath`); every line is parsed as JSON and unknown or invalid
  lines are skipped; assistant lines with `message.usage` are deduplicated by `message.id` (last line wins; lines
  without an id count individually), `input_tokens` and `output_tokens` are summed. `message.model` of those lines
  (excluding `<synthetic>`) gives the observed model (the last one); several distinct models add the note
  `observed models: <a>, <b>`. Missing path, unreadable or non-regular file, or no usage line -> usage `null`.
  Record: `executor: subagent`, `outcome: failed` when the stop marked the role `failed` (second stop without a valid
  output), else `completed`; assignment fields per D5 for the stage and the bolt, except that in the hook a
  configuration error is treated like a `ResolutionError` (fields `null`, note `unresolved: <message>`). Any capture
  error is written to stderr and never changes the stop decision.
- D8 Summary (`bolt-model-summary`): section `### Model Usage` followed by the markers
  `<!-- aidlc-models:summary:start -->` and `<!-- aidlc-models:summary:end -->`; the table has the header
  `| Stage | Executor | Tier | Model | Effort | Runs | Tokens | Cost |`, one row per distinct (stage, executor, tier,
  model, effort) sorted by stage then the other columns, where model is `observed_model` or else `model`, `null`
  shown as `-`; Tokens is the sum of input and output tokens of the rows with known usage, `unknown` when none is
  known; Cost (USD, 4 decimals) is the sum of D9 prices, `unknown` when any run of the row has unknown cost. No
  records -> one row `| no delegations | | | | | 0 | 0 | 0.0000 |`. `applyModelSummary` replaces the content between
  the markers when they exist (exactly once each, in order), else appends the section to the end of the body; the
  frontmatter and the rest of the body are byte-identical. `aidlc-models summary --bolt <id>` reads the bolt's records
  and writes `bolt.md` atomically (frontmatter document round-trip).
- D9 Pricing: price model = `observed_model` or else `model`; cost = `input_tokens / 1e6 * prices[m].input +
  output_tokens / 1e6 * prices[m].output`; unknown (`null`) when either figure is `null`, the model is `null` or the
  model has no price entry. Reports and summaries always recompute from tokens and the current price table (the
  stored `cost_usd` is informational), so the report is reproducible from records and prices.
- D10 Report scope: `--bolt <id>` reads that bolt; `--intent <id>` reads `memory-bank/intents/<id>/model-runs.jsonl`
  and every bolt under `memory-bank/bolts/*/bolt.md` whose frontmatter `intent` equals the id (sorted by id). Neither
  or both -> exit 5. Invalid record lines -> exit 5 naming file and line.
- D11 Report content: cost tables per stage, per tier and per model (runs, input tokens, output tokens, cost), totals
  over records with known usage; records with unknown usage are listed under `usage unknown` (ts, stage, executor) and
  excluded from token and cost totals; rows whose cost is unknown show `unknown` and are excluded from the cost total
  (their count is printed as `price unknown`). Quality signals per bolt from `verification/`: gate results (count of
  `gates/green-*.json` and `gates/red-*.json` with `ok` true and false), rounds (`state.json` `round`), escalations
  (history events `escalate`), confirmed findings (`findings.json` entries with `verification.status` `confirmed`),
  plus findings by status; a bolt without `verification/` shows `no verification data`. `--json` returns the shared
  envelope with `report` (the same data, sorted keys).
- D12 Baseline (`AC-2`): `--baseline <tier>` (one of the tiers, else exit 5) takes the first candidate of that tier in
  the effective profile of the chosen client (client option, personal, project default, as `resolve`); no candidate
  -> exit 5 naming client and tier. Baseline cost reprices the tokens of every record whose actual cost is known at
  the baseline model; the report prints baseline model, baseline cost, actual cost of the same records, the
  difference (actual - baseline) and the percentage of the baseline. A baseline model without a price entry prints
  `baseline cost unknown` and exit 0.
- D13 Failure kind (coordination with `model-resolution-discovery`): `--failure unknown-model` records an Orca launch
  that reported an unknown model; `failure` requires `outcome: failed` (else exit 5).

## Planned Traceability

| Criterion | Planned tests | Notes |
|-----------|---------------|-------|
| `run-record-log#AC-1` | `src/models/runs/record.test.ts` :: `record appends one schema-valid line` | line checked with validator and the JSON schema |
| `run-record-log#AC-2` | `record.test.ts` :: `record without usage writes null usage and null cost` | |
| `run-record-log#AC-3` | `record.test.ts` :: `record rejects prompt and secret-like fields` | nested key, file unchanged |
| `run-record-log#AC-4` | `record.test.ts` :: `concurrent records leave complete lines` | Promise.all of in-process runs |
| `run-record-log#EC-1` | `src/models/runs/log.test.ts` :: `line over 4 KiB is rejected` | |
| (D1 schema) | `src/models/runs/schema.test.ts` :: `model-run schema agrees with the validator` | |
| `run-failure-kind#AC-1` | `record.test.ts` :: `failed launch with unknown model records the failure kind` | |
| `subagent-usage-capture#AC-1` | `src/hook/subagent-usage.test.ts` :: `stop of an aidlc role sums transcript usage into the bolt log`; `src/models/runs/transcript.test.ts` :: `usage is summed per message id` | |
| `subagent-usage-capture#AC-2` | `subagent-usage.test.ts` :: `transcript without usage records null usage` | |
| `subagent-usage-capture#AC-3` | `record.test.ts` :: `record takes usage from orca worker-show` | stub `orca` on `PATH` |
| `subagent-usage-capture#EC-1` | `subagent-usage.test.ts` :: `missing transcript path records null usage` | |
| `bolt-model-summary#AC-1` | `src/models/runs/summary.test.ts` :: `summary table is placed between the markers` | |
| `bolt-model-summary#AC-2` | `summary.test.ts` :: `rendering twice replaces the summary` | plus `summary` command |
| `bolt-model-summary#EC-1` | `summary.test.ts` :: `no records render a single no delegations row` | |
| `cost-quality-report#AC-1` | `src/models/report/report.test.ts` :: `report prints cost per stage tier and model and quality signals` | |
| `cost-quality-report#AC-2` | `report.test.ts` :: `baseline reprices tokens at the first candidate of the tier` | |
| `cost-quality-report#AC-3` | `report.test.ts` :: `records without usage are listed and excluded from totals` | |
| `cost-quality-report#EC-1` | `report.test.ts` :: `model without a price has unknown cost` | |

Test ids in `vc-02-test-plan.md`: repository-relative path + `::` + `describe` and `it` titles joined with ` > `.
Titles are literal strings; a property test has a plain example assertion before `fc.assert`. The table names the
`it` titles; the test author chooses the `describe` titles.

## Properties

- `run-record-log#AC-1`: For any valid record, `validateRunRecord(JSON.parse(serializeRunRecord(r)))` SHALL succeed
  and SHALL return a record deep-equal to `r`.
- `bolt-model-summary#AC-2`: For any record list and any body, applying the summary twice SHALL give the same text as
  applying it once, and the text outside the markers SHALL be unchanged.
- `cost-quality-report#AC-3`: For any record list, the token totals SHALL equal the sums over the records with known
  usage only.

## Security Surface

- Entry points: command line options of `record`/`summary`/`report`, the `--input` JSON file, the output of
  `orca orchestration worker-show`, the hook stdin (`agent_type`, `agent_transcript_path`, `cwd`), the subagent
  transcript file, `model-runs.jsonl`, `verification/` ledger files, `bolt.md`, the price table.
- Trust boundaries: repository content (records, ledger files, bolt files) and the transcript are untrusted; the
  record must never carry prompt content or credentials (D2, notes length cap); ids become path segments (D4).
- Sinks: append to `model-runs.jsonl` (`O_APPEND`, `O_NOFOLLOW`, no directory creation), atomic write of `bolt.md`
  (summary), subprocess `orca` (argument array, timeout, no shell), stdout/stderr.
- Notes: transcript lines are never copied into the record, only numbers and model ids matching `MODEL_ID_PATTERN`.

## Loop Overrides

| Key | Value | Reason |
|-----|-------|--------|
| `profiles.ts.production_globs` | profile default + `integrations/specsmd/src/schema/model-run.schema.json` | the schema is an expected output and is not TypeScript |
| `stub_files` | the eleven files listed in Scope | interfaces the tests compile against; set in `bolt.md` before `aidlc-gate init` |

## Prior Decisions

`memory-bank/standards/decision-index.md` does not exist; none. Constraints: `coding-standards.md` (TypeScript
strict, bilingual `// EN:` / `// RU:` comments, typed errors, vitest co-located tests), design sections 1, 7 and 8,
the decisions of bolt `model-resolution-cli` (D1 root discovery, D2 bolt id, D5 stage key check, D6 configuration
errors) reused through `src/models/cli/context.ts` and `src/models/cli/resolve.ts`, the shared CLI framework
`src/shared/cli.ts` and exit codes `GATE_EXIT`. No new skill or agent file is added, so
`src/models/catalog/coverage.ts` needs no new mapping.

## Decisions After Review Round 1

Approved by Egor Morozov (delegated to the bolt owner; direction from the coordinator: fix the real-use defects
inside this bolt). These decisions settle the `needs_decision` findings of round 1 and refine D5, D7, D8, D9 and
D11; the fix round implements them through repro tests linked to the findings.

- D14 Cache tokens (`f-25eec40051a2`, `f-2c535b4723a2`; reading B of `subagent-usage-capture#AC-1`): `usage` gains
  two members `cache_creation_input_tokens` and `cache_read_input_tokens` (non-negative integers; optional in the schema,
  an absent member reads as `null` = unknown). They are written only when known: by the hook, each member when at least
  one counted usage line carries that member, by `record` when the cache option or the Orca figure is given, so a
  record without cache figures keeps `usage` with exactly `input_tokens` and `output_tokens`. The hook sums
  `message.usage.cache_creation_input_tokens` and `message.usage.cache_read_input_tokens` with the same
  `message.id` deduplication as `input_tokens` (a missing member counts 0 on a line that has `input_tokens` and
  `output_tokens`); `aidlc-models record` accepts `--cache-creation-tokens` and `--cache-read-tokens` (same rules as
  D6, absent -> member not written) and the Orca usage object `cache_creation_input_tokens`/`cache_read_input_tokens` (or
  camelCase). Cost (D9) = `input/1e6*in + cache_creation/1e6*in*1.25 + cache_read/1e6*in*0.1 + output/1e6*out`,
  where a `null` cache figure counts 0 when `input_tokens` and `output_tokens` are known. Summary Tokens (D8) and
  report input tokens (D11) count `input + cache_creation + cache_read` (null cache figures count 0); the report
  tables add the columns `cache write` and `cache read`.
- D15 Model match (`f-06c3c5181785`, `f-cdf88e85b61b`; reading B): an observed model matches the assigned model when
  they are equal or when the assigned value contains no `-` and is one of the `-`-separated segments of the observed
  id (`sonnet` matches `claude-sonnet-5-5`; `opus` does not match `claude-sonnet-5-5`). `model-mismatch` is added
  only when they do not match. Price lookup (D9) uses `observed_model` when it has a price entry, else `model` when
  the two match by this rule, else unknown.
- D16 One record per run (`f-c612ec35bbca`, `f-b05acabaedce`): a later allowed stop of the same agent transcript
  records only the usage of assistant messages (by `message.id`, lines without an id by position) that no earlier
  record of that transcript counted, so the records of one transcript sum to its total usage exactly once. The hook
  keeps the counted message ids per transcript in `memory-bank/bolts/<id>/model-runs.state.json`
  (a sibling of `model-runs.jsonl`, written atomically, entries keyed by the transcript path and the hook input
  `agent_id`, so distinct agents that share one transcript path stay apart); a stop that adds no
  new usage line records nothing. The state file is not part of the record schema.
- D17 Observed model (`f-2873804441d2`, `f-4c487ccba1f7`): `observed_model` is the model of the last counted usage
  line (by position); the `observed models:` note keeps first-appearance order.
- D18 Robustness fixed in the same round: notes built by capture and record (`observed models:`, `model-mismatch:`)
  are clipped to 200 characters like other notes (`f-1d4e3eea6726`); `report --intent` treats a missing
  `memory-bank/bolts/` as no bolts (`f-6d72c3106553`); `appendRunRecord` writes a leading newline when the file is
  non-empty and does not end with one, and `readRunRecords` skips blank lines (`f-cdd39869a9b5`); summary cells
  replace CR and LF by a space (`f-cf06168f7ba4`); `applyModelSummary` with unpaired or repeated markers removes
  every marker line and stale section heading it owns and writes exactly one section at the position of the first
  start marker, or at the end when there is none (`f-f49a61cda4f7`).

Not fixed in this round (to be dispositioned at CP-C): `f-0603e7c7d3cf` (cross-process concurrency test),
`f-9e964a08c55e` (lock failure on a verifier stop), `f-c27ed817e258` and `f-c57e4bcdeefc` (silent report inputs).
