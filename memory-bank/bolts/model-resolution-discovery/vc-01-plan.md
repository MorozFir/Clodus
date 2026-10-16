---
stage: plan
bolt: model-resolution-discovery
created: 2026-10-14T19:56:00Z
---

# Plan - model-resolution-discovery

## Objective

Deliver model discovery (design section 2.5, section 8, FR-14): the command `aidlc-models discover --client <id>
[--candidates <file>] [--probe] [--personal] [--available <ids>]` reading candidates from the client's list command or
from a confirmed candidate file, the optional availability probe (one call per candidate, 60 s timeout, only status and
exit code recorded), the project write of `clients.<id>` into `memory-bank/model-selection.yaml`, the personal write of
`available_models` / `unavailable_models` into `memory-bank/model-selection.local.yaml`, and the `doctor` warnings about
stale or missing discovery and unknown-model launch failures. Covers stories `model-discovery-command`,
`availability-probe`, `personal-availability-discovery`, `discovery-staleness-check`.

## Criteria

### model-discovery-command

- `model-discovery-command#AC-1`: **Given** a client descriptor with `list_command`, **When** discover runs, **Then** candidates are read from the command output (argument array, 20 s timeout)
- `model-discovery-command#AC-2`: **Given** a descriptor without `list_command` and a candidate file (id, proposed tier, effort levels, doc URL), **When** discover runs in project mode, **Then** `clients.<id>` of `model-selection.yaml` gets `tiers`, `effort`, `models` with source `docs` and `discovered_at`; other keys of the file are preserved
- `model-discovery-command#AC-3`: **Given** a candidate id failing `^[A-Za-z0-9._:/@-]+$` or a tier outside the scale, **When** discover runs, **Then** exit 5, nothing written
- `model-discovery-command#AC-4`: **Given** neither a list command nor a candidate file, **When** discover runs, **Then** exit 5 with a hint to run the `model-setup` skill
- `model-discovery-command#EC-1`: Duplicate ids in candidates -> deduplicated with a note
- `model-discovery-command#EC-2`: Model assigned to two tiers -> allowed, kept in both lists

### availability-probe

- `availability-probe#AC-1`: **Given** `--probe` and a descriptor `probe_command` with `{model}`, **When** discover runs, **Then** one call per candidate is made with the id substituted as a single argument and a 60 s timeout; result `ok` or `failed` with the exit code is recorded
- `availability-probe#AC-2`: **Given** no `--probe`, **When** discover runs, **Then** no client call is made and `probe` is `skipped`
- `availability-probe#AC-3`: **Given** some probes fail, **When** discover finishes, **Then** exit 4, results written, failed models listed
- `availability-probe#AC-4`: **Given** probe output, **When** it is recorded, **Then** only the status and exit code are stored, never output text
- `availability-probe#EC-1`: Client binary missing -> all probes `failed: not-installed`, exit 4

### personal-availability-discovery

- `personal-availability-discovery#AC-1`: **Given** probe results, **When** discover runs with `--personal`, **Then** `available_models` and `unavailable_models` of `model-selection.local.yaml` are updated for that client; other keys are preserved
- `personal-availability-discovery#AC-2`: **Given** `--personal` without probe, **When** discover runs, **Then** exit 5: personal availability needs a probe or explicit `--available` list
- `personal-availability-discovery#AC-3`: **Given** the local file missing, **When** discover runs with `--personal`, **Then** it is created with schema `aidlc-models-local/v1`

### discovery-staleness-check

- `discovery-staleness-check#AC-1`: **Given** `discovered_at` older than `discovery.max_age_days`, **When** doctor runs, **Then** a warning names the client and the age
- `discovery-staleness-check#AC-2`: **Given** a run record whose launch failed with an unknown-model error, **When** doctor runs, **Then** a warning names the model and suggests `model-setup`
- `discovery-staleness-check#AC-3`: **Given** no `discovered_at` for the default client, **When** doctor runs, **Then** a warning says discovery has not been run

## Scope

Profile: `ts` (project default), no glob overrides.

- `production_globs`: profile default `integrations/specsmd/src/**/*.ts`. Owned paths (design section 1):
  `src/models/discover/**`, `src/models/cli/discover.ts`. Registration of the command in `src/models/cli/main.ts`
  (one import line and one entry in the `commands` list). Approved by the coordinator (Egor Morozov, delegated): the
  minimal edit of `src/models/cli/doctor.ts` - one import and the inline staleness block of `clientWarnings` replaced by
  a call to `src/models/discover/staleness.ts`. `src/models/config/**`, `src/models/catalog/**`,
  `src/models/resolve/**` and `src/shared/**` are reused unchanged.
- `test_globs`: profile defaults. Tests co-located under `src/models/discover/*.test.ts` and
  `src/models/cli/discover.test.ts` (commands through `runModelsCli`), helpers in
  `src/models/discover/test-helpers.ts`; fixtures under `integrations/specsmd/testdata/models/discover/**` (new fixture
  roots with `.specsmd/aidlc/model-catalog.yaml`, `memory-bank/model-selection.yaml`, candidate files, a fake client
  script), copied to temporary directories by tests that write. Existing fixtures and tests of other bolts are not
  changed. Fixture model ids are neutral placeholders (`model-a`, ...) or ids of `testdata/models/discovery-ids.yaml`
  only as fixture data; `src/**` never contains them (the no-model-ids test scans `src/**`).
- `stub_files` (bodies throw `NotImplementedError` or return zero values; signatures are the contract):
  - `integrations/specsmd/src/models/discover/types.ts`
  - `integrations/specsmd/src/models/discover/candidates.ts`
  - `integrations/specsmd/src/models/discover/probe.ts`
  - `integrations/specsmd/src/models/discover/write.ts`
  - `integrations/specsmd/src/models/discover/staleness.ts`
  - `integrations/specsmd/src/models/discover/discover.ts`
  - `integrations/specsmd/src/models/cli/discover.ts`
  - `integrations/specsmd/src/models/cli/main.ts` (registration lines only)
- Public interfaces (starting contract for the test author; the stubs fix the final signatures):
  - `src/models/discover/types.ts`: `Candidate { id; tiers: Tier[]; effort: Effort[]; source: "list" | "docs" |
    "manual"; doc_url?: string }`; `ProbeStatus = "ok" | "failed" | "skipped"`; `ProbeResult { id; status;
    exit_code: number | null; reason?: "exit" | "not-installed" | "timeout" | "signal" | "output-limit" }`;
    `CandidateSet { candidates: Candidate[]; effortMap?: EffortMap; notes: string[] }`.
  - `src/models/discover/candidates.ts`: `CANDIDATES_SCHEMA = "aidlc-models-candidates/v1"`;
    `LIST_TIMEOUT_MS = 20_000`; `parseCandidateFile(path: string, client: string): CandidateSet`;
    `parseListOutput(stdout: string): CandidateSet`; `listCandidates(command: readonly string[], cwd: string):
    Promise<CandidateSet>`; `mergeCandidates(listed: CandidateSet | null, file: CandidateSet | null): CandidateSet`.
  - `src/models/discover/probe.ts`: `PROBE_TIMEOUT_MS = 60_000`; `MODEL_PLACEHOLDER = "{model}"`;
    `probeArgv(command: readonly string[], id: string): string[]`; `probeModels(command: readonly string[], ids:
    readonly string[], options: { cwd: string }): Promise<ProbeResult[]>`; `probeValue(result: ProbeResult): string`.
  - `src/models/discover/write.ts`: `writeProjectDiscovery(file: string, client: string, profile: ClientProfile,
    options: LoaderOptions): Promise<void>`; `writePersonalAvailability(file: string, update: { candidates: readonly
    string[]; available: readonly string[]; unavailable: readonly string[] }, options: LoaderOptions):
    Promise<{ available_models: string[]; unavailable_models: string[] }>`; `buildClientProfile(candidates:
    CandidateSet, probes: ReadonlyMap<string, ProbeResult> | null, discoveredAt: string): ClientProfile`.
  - `src/models/discover/staleness.ts`: `DEFAULT_MAX_AGE_DAYS = 30`; `discoveryWarnings(input: { root: string;
    project: ProjectRules; client: string; now?: number }): Promise<string[]>`; `readUnknownModelFailures(root:
    string): Promise<{ model: string; client: string | null; file: string }[]>`.
  - `src/models/discover/discover.ts`: `DISCOVER_EXIT = { OK: 0, PROBE_FAILED: 4, CONFIG: 5 }`;
    `runDiscovery(options: { cwd: string; client: string; candidatesFile?: string; probe: boolean; personal: boolean;
    available?: readonly string[]; now?: () => Date }): Promise<DiscoveryOutcome>` where `DiscoveryOutcome { exitCode;
    client; mode: "project" | "personal"; file; candidates: { id; tiers; source; probe }[]; failed: string[]; notes:
    string[] }`.
  - `src/models/cli/discover.ts`: `discoverCommand: CommandSpec` (`--client <id>` required, `--candidates <file>`,
    `--probe`, `--personal`, `--available <ids>`, `--json`).

### Decisions made in this plan (approved at CP-A)

- D1 Root and layers: as `model-resolution-cli` D1 (`loadLayers(cwd)`): root = nearest ancestor with
  `.specsmd/aidlc/model-catalog.yaml`; client descriptor = `catalogue.clients[<id>]`; an unknown client exits 5. Paths
  of `--candidates` resolve against the working directory. Subprocesses run with `cwd` = root, through
  `src/shared/exec.ts` (argument arrays, no shell).
- D2 Candidate sources: with `list_command` the command runs once (timeout 20 s); a spawn failure, a timeout or a
  non-zero exit is exit 5 naming the command. Output: if the trimmed text starts with `[`, a JSON array of strings or
  of objects `{ id, tier?, effort? }`; otherwise one id per line (blank lines and lines starting with `#` ignored).
  Listed models get source `list`. A candidate file given together with a list command supplies tiers and effort of
  listed ids; a file entry whose id is not listed is dropped with the note `not listed: <id>`; a listed id without a
  tier is kept in `models` and gets the note `untiered: <id>`. Without a list command the candidate file is the only
  source. Neither -> exit 5 `no candidates for client <id>: the client has no list command and no candidate file was
  given; run the model-setup skill`.
- D3 Candidate file (YAML or JSON, parsed with the core schema):
  ```yaml
  schema: aidlc-models-candidates/v1
  client: <id>                    # optional; must equal --client
  effort: { low: <s>, medium: <s>, high: <s>, max: <s> }   # optional client effort strings
  models:
    - id: <id>
      tier: <tier> | [<tier>, ...]
      effort: [<effort>, ...]     # optional
      doc_url: <url>              # optional, http(s)
      source: docs | manual       # optional, default docs
  ```
  Unknown keys, a wrong schema, a client mismatch, an id failing `MODEL_ID_PATTERN`, a tier outside `fast|standard|deep`
  or an effort outside `low|medium|high|max` -> exit 5 naming the file and key path; nothing is written and no probe
  runs. Validation of all candidates happens before any probe or write.
- D4 Duplicates (EC-1, EC-2): entries are merged by id in first-seen order. A repeated id with a tier already held is
  dropped with the note `duplicate: <id>`; a repeated id with another tier adds that tier (the model appears in both
  tier lists, no note). Effort levels of repeated entries are united.
- D5 Project write (`clients.<id>`): `discovered_at` = current UTC time `YYYY-MM-DDTHH:MM:SSZ`; `tiers.<tier>.models`
  = candidate ids of that tier in first-seen order, a tier without candidates = `{ unsupported: true }`; `effort` = the
  file's `effort` map, else the identity map over the union of the candidates' effort levels (omitted when empty);
  `models.<id>` = `{ source, probe, effort? }` with `probe` from D7. The whole `clients.<id>` entry is replaced; every
  other key, other clients and the comments of the file are preserved (yaml `Document` API, `setIn`). A missing
  project file is created with `schema: aidlc-models/v1`. The resulting document is validated with
  `validateProjectRules` (catalogue stage keys) before an atomic write (`writeAtomic`); a validation issue -> exit 5,
  file unchanged. A symbolic link at the target path -> exit 5, nothing written.
- D6 Probe (`--probe`): requires `probe_command` in the descriptor containing `{model}` in at least one element, else
  exit 5. Unique candidate ids are probed sequentially, one call each; every occurrence of `{model}` inside an element
  is replaced by the id, so the id stays inside one argument. Timeout 60 s per call; output buffer limited to 1 MiB and
  discarded. Status: exit 0 -> `ok`; non-zero exit -> `failed` with `exit_code`; spawn `ENOENT` -> `failed`
  `not-installed`; timeout -> `failed` `timeout`; signal -> `failed` `signal`; output overflow -> `failed`
  `output-limit`. stdout/stderr text of a probe is never stored, printed or put into an error message.
- D7 Recorded probe value (`models.<id>.probe`, string field of the schema): `ok`, `failed:<exit code>`,
  `failed:not-installed`, `failed:timeout`, `failed:signal`, `failed:output-limit`, or `skipped` without `--probe`.
- D8 Exit codes (design section 8): 0 success; 4 when at least one probe failed (results written, failed models listed
  in text output and in `failed` of the JSON result); 5 configuration or input errors (nothing written); 2 usage errors
  of the shared parser.
- D9 Personal mode (`--personal`): needs `--probe` or `--available <ids>` (comma-separated, ids validated), else exit
  5 `personal availability needs --probe or an explicit --available list`; both together -> exit 5. Candidates come
  from D2; when neither source exists, the models of the client's project profile (`clients.<id>` of
  `model-selection.yaml`, all tiers) are the candidates, and only when that is empty too the D2 exit 5 applies. Update
  for candidate set K: `unavailable_models` = (old minus K) plus the failed (or not listed in `--available`)
  candidates; `available_models` = (old, `null` read as empty, minus K) plus the ok (or listed) candidates; lists
  deduplicated, sorted. Every other key and the comments are preserved; a missing file is created with
  `schema: aidlc-models-local/v1`; the document is validated with `validatePersonalSettings` before the atomic write;
  a symbolic link at the target -> exit 5. Personal mode never writes the project file. Consequence documented in the
  command help: `available_models` is one list for all clients, so personal discovery runs for every client in use.
- D10 Output: text mode prints one line per candidate (`<id>  <tiers>  <source>  <probe>`), the notes, the written file
  path, and with exit 4 a `failed:` line listing the failed ids. `--json` returns the shared envelope with `client`,
  `mode`, `file` (relative to the root), `candidates`, `failed`, `notes`.
- D11 Staleness (`doctor`): `discoveryWarnings` for the doctor client: no `discovered_at` in `clients.<client>` ->
  `client <client>: discovery has not been run; run model discovery (model-setup)`; age in whole days greater than
  `discovery.max_age_days` (default 30 when the block is absent) -> `client <client>: discovery is <n> days old`
  (wording kept from `model-resolution-cli` D10 so its locked test still holds); unparseable value -> `client
  <client>: discovered_at is not a valid date` (D27 there); a value in the future -> `client <client>: discovered_at
  is in the future`.
- D12 Unknown-model failures: run records are read from `memory-bank/bolts/*/model-runs.jsonl` and
  `memory-bank/intents/*/model-runs.jsonl` (symbolic links skipped, unparseable lines skipped). A record is an
  unknown-model failure when `outcome` is `failed` and either `failure` is `unknown-model` or a string in `notes`
  starts with `unknown-model` (rule relayed by the coordinator to `model-delegation-run-records`). Warning per distinct
  (client, model), sorted: `model <model> (client <client>): launch failed with an unknown model; run model discovery
  (model-setup)`. A model id failing `MODEL_ID_PATTERN` is not echoed (record skipped).
- D13 Doctor integration: `doctor.ts` imports `discoveryWarnings` and adds its result to the warning set; the previous
  inline age check is removed. Warnings stay sorted and deduplicated and never change the doctor exit code.

## Planned Traceability

| Criterion | Planned tests | Notes |
|-----------|---------------|-------|
| `model-discovery-command#AC-1` | `src/models/cli/discover.test.ts` :: `list command output becomes the candidates`; `src/models/discover/candidates.test.ts` :: `list output is parsed as lines or JSON`, `list command runs with a 20 s timeout` | fake list script; timeout via mocked `exec` options |
| `model-discovery-command#AC-2` | `discover.test.ts` :: `candidate file writes the client profile and keeps other keys` | comments and other keys byte-checked |
| `model-discovery-command#AC-3` | `discover.test.ts` :: `invalid id or tier exits 5 and writes nothing` | id and tier cases, file unchanged |
| `model-discovery-command#AC-4` | `discover.test.ts` :: `no list command and no candidate file exits 5 with a model-setup hint` | |
| `model-discovery-command#EC-1` | `candidates.test.ts` :: `duplicate ids are deduplicated with a note` | |
| `model-discovery-command#EC-2` | `candidates.test.ts` :: `a model in two tiers is kept in both` | plus written profile |
| `availability-probe#AC-1` | `src/models/discover/probe.test.ts` :: `one probe per candidate with the id as one argument and a 60 s timeout`; `discover.test.ts` :: `probe results are recorded with exit codes` | fake client records argv |
| `availability-probe#AC-2` | `discover.test.ts` :: `without --probe no client call is made and probe is skipped` | |
| `availability-probe#AC-3` | `discover.test.ts` :: `failed probes exit 4 and are listed` | |
| `availability-probe#AC-4` | `probe.test.ts` :: `probe output text is never stored`; `discover.test.ts` :: `written files and stdout contain no probe output` | marker string in fake output |
| `availability-probe#EC-1` | `discover.test.ts` :: `missing client binary fails every probe as not-installed` | |
| `personal-availability-discovery#AC-1` | `discover.test.ts` :: `personal probe updates the availability lists and keeps other keys` | |
| `personal-availability-discovery#AC-2` | `discover.test.ts` :: `personal without probe or available list exits 5` | |
| `personal-availability-discovery#AC-3` | `discover.test.ts` :: `missing local file is created with the local schema` | |
| `discovery-staleness-check#AC-1` | `src/models/discover/staleness.test.ts` :: `stale discovery names the client and the age`; `discover.test.ts` or `staleness.test.ts` :: `doctor shows the stale discovery warning` | |
| `discovery-staleness-check#AC-2` | `staleness.test.ts` :: `unknown-model launch failure names the model and suggests model-setup` | doctor and function |
| `discovery-staleness-check#AC-3` | `staleness.test.ts` :: `missing discovered_at says discovery has not been run` | doctor and function |

Test ids in `vc-02-test-plan.md`: repository-relative path + `::` + `describe` and `it` titles joined with ` > `.
Titles are literal strings; a property test has a plain example assertion before `fc.assert`.

## Properties

- `model-discovery-command#AC-3`: For any candidate id string, discover SHALL write nothing and exit 5 when the id does
  not match `^[A-Za-z0-9._:/@-]+$`, and SHALL accept it otherwise.
- `availability-probe#AC-1`: For any valid model id, `probeArgv` SHALL return an array of the same length as the
  command in which the id appears only inside elements that held `{model}`, and no element is split.
- `model-discovery-command#AC-2`: For any project file with extra keys, the keys other than `clients.<id>` SHALL be
  deep-equal before and after discovery.

## Security Surface

- Entry points: command line arguments (`--client`, `--candidates`, `--available`), the candidate file, the output of
  the client list command, the catalogue descriptor (`list_command`, `probe_command`), the project and personal files,
  run record files under `memory-bank/**/model-runs.jsonl`.
- Trust boundaries: repository content (catalogue, project file, run records) and list-command output are untrusted;
  ids from every source are validated against `MODEL_ID_PATTERN` before they reach an argument array, a file or
  stdout.
- Sinks: subprocess execution of `list_command` and `probe_command` (argument arrays without a shell; the id replaces
  `{model}` inside a single element, so it cannot add arguments; an id starting with `-` is accepted by the pattern and
  could be read as an option by the client - noted for the verifier); file writes of `model-selection.yaml` and
  `model-selection.local.yaml` (atomic, validated, symbolic link refused); stdout/stderr (ids, paths, exit codes; probe
  output is never echoed, because it may contain account details).
- Credentials: the probe runs the developer's client with the inherited environment; nothing from the environment or
  the output is recorded.

## Loop Overrides

| Key | Value | Reason |
|-----|-------|--------|
| `stub_files` | the eight files listed in Scope | interfaces the tests compile against, and the registration line in `main.ts`; set in `bolt.md` before `aidlc-gate init` |

## Prior Decisions

`memory-bank/standards/decision-index.md` does not exist; none. Constraints: `coding-standards.md` (TypeScript strict,
bilingual comments, typed errors, vitest co-located tests), design sections 1, 2.3-2.5 and 8, decisions D1, D10 and D27
of `model-resolution-cli` (root discovery, doctor warning wording), the loaders and validators of `model-config-schema`
(`validateProjectRules`, `validatePersonalSettings`, `MODEL_ID_PATTERN`). Deferred finding `f-1d84cfda9fec` of
`model-resolution-cli` (future `discovered_at`) is covered by D11. New skills or agent files are not added, so
`src/models/catalog/coverage.ts` needs no new mapping.

## Implementation Conflicts (Egor Morozov, delegated)

- `c-05913e9da9c0` (test-wrong): `missing local file is created with the local schema` asserted `doctor` exit 0 after a
  personal probe; with the fixture project profile the written availability leaves no candidate (exit 3), and D9
  forbids writing the project file. Amended to `doctor` exit not 5 (lock epoch 2).
- `c-1598a44bd160` (test-wrong, approved by the coordinator for a file outside the owned paths): the exact command
  list of `src/models/cli/resolve.test.ts` (bolt `model-resolution-cli`) replaced with `expect.arrayContaining` of the
  four commands, identical text in every bolt that adds a command (lock epoch 3).

## Round 1 Decisions (extra round granted by Egor Morozov, delegated)

`aidlc-gate decide` escalated round 1 with `decision-needed` (10 confirmed findings: 1 medium, 9 low; none
load-bearing). All are cheap to fix, so the extra round is granted and every finding is fixed. Decisions, taken by the
recommended option:

- D14 (`f-0e66bc094d75`): an `--available` value with no ids (empty or only separators) is an input error, exit 5,
  nothing written.
- D15 (`f-252524aad60c`): an unknown-model run record is reported only while actionable: a record whose `ts` is not
  later than `discovered_at` of the record's client is skipped (a record without a valid `ts` is reported).
- D16 (`f-2ae9d9e3cb0a`): candidate validation rejects ids that the configuration layer forbids as keys
  (`FORBIDDEN_KEYS` of `src/models/config/check.ts`, e.g. `__proto__`, `constructor`, `prototype`) with exit 5
  before any probe or write; the `models` map is built without prototype semantics.
- D17 (`f-5dabfcca150c`): a run file (or the `bolts` / `intents` directory) that cannot be listed or read for a reason
  other than "missing", or that exceeds the size limit, produces a doctor warning naming the path relative to the root
  and the reason (`run records <path> skipped: <reason>`); a missing file or directory stays silent.
- D18 (`f-8d9dc187a28a`): `not-installed` only for spawn `ENOENT`; any other spawn failure gets the new reason
  `spawn-error`, recorded as `failed:spawn-error`.
- D19 (`f-b5e4bf60a8f1`): an existing project or personal file whose YAML document is empty (only comments or `---`)
  is treated like a missing file by both writers: the root mapping is seeded with the schema key and the existing
  comments are kept.
- D20 (`f-d724d62b5bfc`): reading A. `doctor` reports unknown-model failures of every client, each warning naming the
  client of the record (`model <model> (client <client>): ...`); a record without a client is attributed to the
  doctor client.
- D21 (`f-d771cfc5ecff`): the read-modify-write of `model-selection.yaml` and `model-selection.local.yaml` is
  serialised with the shared directory lock (`withLock` of `src/shared/fs-atomic.ts`, a lock path next to the file),
  so overlapping discover runs apply their changes one after the other.
- D22 (`f-c98c21b300a4`, `f-65644ce58576`): test strength. A property test of `availability-probe#AC-4` varies probe
  output text (stdout and stderr) and exit code and asserts that neither the probe result, the recorded value, the
  written files nor the command output contain it; the valid-id generator of the `model-discovery-command#AC-3`
  property covers every character class of the pattern in every position (including `_`, `/` and a leading `.`, `:`,
  `@`), with plain examples first.
