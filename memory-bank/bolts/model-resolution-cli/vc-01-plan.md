---
stage: plan
bolt: model-resolution-cli
created: 2026-10-14T18:40:00Z
---

# Plan - model-resolution-cli

## Objective

Deliver the command line `aidlc-models` (design sections 4, 5 and 8; FR-3, FR-6, FR-11, FR-12) on top of the
resolution core of bolt `model-resolution-core` and the loaders of bolts `model-config-schema` and
`model-config-catalog`: commands `resolve`, `freeze`, `complexity` and `doctor`, the launcher
`integrations/specsmd/bin/aidlc-models`, the entry `src/bin/aidlc-models.ts`, the `package.json` `bin` entry, and the
legacy `executor:` reading rule (`src/models/resolve/pin.ts`). Covers stories `resolve-command`, `doctor-command`,
`complexity-command`, `legacy-executor-pin`. Carries the five findings deferred by `model-resolution-core` to this bolt
(D14-D18). The commands `delegate`, `record`, `report` and `discover` belong to later bolts and are not added.

## Criteria

### resolve-command

- `resolve-command#AC-1`: **Given** valid layers, **When** resolve runs, **Then** stdout is one JSON object with `client, model, effort, tier, complexity, provenance, notes`, keys sorted
- `resolve-command#AC-2`: **Given** an unknown stage key, **When** resolve runs, **Then** exit 5 naming the key and listing close matches
- `resolve-command#AC-3`: **Given** a configuration error in any layer, **When** resolve runs, **Then** exit 5 naming the file and key path
- `resolve-command#AC-4`: **Given** a developer machine, **When** resolve runs 20 times, **Then** p95 wall time is below 500 ms
- `resolve-command#EC-1`: `--bolt` of a missing bolt -> exit 5
- `resolve-command#EC-2`: No `--json` -> human-readable table

### doctor-command

- `doctor-command#AC-1`: **Given** valid layers, **When** doctor runs, **Then** it prints stage x level with tier, model, effort and deciding layer, and exits 0
- `doctor-command#AC-2`: **Given** a stage that resolves through a fallback, **When** doctor runs, **Then** the row is flagged and the exit code stays 0
- `doctor-command#AC-3`: **Given** a stage that cannot resolve, **When** doctor runs, **Then** the row is flagged and the exit code is 3
- `doctor-command#AC-4`: **Given** a planned bolt with legacy `executor` or a profile tier with no candidates, **When** doctor runs, **Then** a warning lists it
- `doctor-command#EC-1`: No layers at all -> catalogue-only table, exit 0

### complexity-command

- `complexity-command#AC-1`: **Given** a bolt with the upstream complexity block, **When** the command runs, **Then** `models.complexity` holds level, source `rubric`, score, risk and rationale; other frontmatter keys and the body are unchanged
- `complexity-command#AC-2`: **Given** `--set high --reason "..."`, **When** the command runs, **Then** level is `high`, source `override`, `override_reason` stored
- `complexity-command#AC-3`: **Given** `--set` without `--reason`, **When** the command runs, **Then** exit 5
- `complexity-command#AC-4`: **Given** a frozen bolt, **When** the command runs, **Then** exit 5: the level of a started bolt is not changed
- `complexity-command#EC-1`: Bolt without upstream block -> level `medium`, source `defaulted`

### legacy-executor-pin

- `legacy-executor-pin#AC-1`: **Given** a planned bolt with `executor: opus` and no `models.pin`, **When** a stage is resolved, **Then** it resolves as `models.pin: { model: opus }` with provenance `pin(legacy)`
- `legacy-executor-pin#AC-2`: **Given** a bolt with both, **When** a stage is resolved, **Then** `models.pin` wins and doctor warns
- `legacy-executor-pin#AC-3`: **Given** completed bolts with `executor`, **When** the migration runs, **Then** they are not rewritten; the reading rule is documented and a maintenance-log entry is added only if a rewrite is requested
- `legacy-executor-pin#EC-1`: `executor` value not a known model of the client -> pin ignored with a note

### freeze-command (bolt objective; design sections 5 and 8)

- `freeze-command#AC-1`: **Given** a planned bolt and valid layers, **When** `aidlc-models freeze --bolt <id>` runs, **Then** `models/assignment.json` is written through `freezeBolt` with every stage of the bolt type, using the bolt's complexity level and pin (legacy `executor` included), and the exit code is 0
- `freeze-command#AC-2`: **Given** a frozen bolt, **When** freeze runs again without `--force`, **Then** exit 5 and the file is unchanged; with `--force` the file is replaced
- `freeze-command#AC-3`: **Given** a stage that cannot resolve, **When** freeze runs, **Then** exit 3 naming the stage and no file is written

### carried-findings (deferred by bolt `model-resolution-core`)

- `carried-findings#AC-1`: **Given** a pin or personal stage with an explicit model rejected by a list and no discovered models, **When** a `verify.*` stage resolves through its definition, **Then** `notes` keep the `dropped: <model> (<list>)` note; when the definition gives no model, the exit 3 message carries it too (`f-de6043f7f488`)
- `carried-findings#AC-2`: **Given** a bolt whose `models/` directory or `models/assignment.json` is a symbolic link, **When** freeze runs or a frozen assignment is read, **Then** exit 5 naming the path and nothing is written or read through the link (`f-08711a3c1662`)
- `carried-findings#AC-3`: **Given** a `models/assignment.json` whose `bolt` field differs from the requested bolt, **When** `resolve --bolt` or `freeze --bolt` reads it, **Then** exit 5 naming the file and the `bolt` key (`f-0ad91d573339`)
- `carried-findings#AC-4`: **Given** `models.complexity.risk: null` in `bolt.md`, **When** the rubric or the complexity command runs, **Then** it is treated as an empty flag list (`f-a32bc594cc22`)
- `carried-findings#AC-5`: **Given** the exclusive link of a freeze without `--force` fails with an error other than `EEXIST`, **When** freeze runs, **Then** a `ModelConfigError` (exit 5) naming the target path is raised with the original error as `cause`, and no temporary file is left (`f-f964e9e29bfe`)

## Scope

Profile: `ts` (project default), with the `production_globs` override below.

- `production_globs`: `integrations/specsmd/src/**/*.ts` (profile default) plus `integrations/specsmd/bin/aidlc-models`
  and `integrations/specsmd/package.json` (override in `bolt.md`, because the launcher and the `bin` entry are expected
  outputs and are not TypeScript). Owned paths (design section 1): `src/bin/aidlc-models.ts`, `bin/aidlc-models`,
  `package.json` (`bin` entry only), `src/models/cli/**`. For the carried findings and the legacy pin rule the bolt also
  edits `src/models/resolve/**` (`pin.ts` new, `types.ts`, `bolt.ts`, `resolve.ts`, `freeze.ts`) and
  `src/models/complexity/rubric.ts`, as delegated in the dispatch. `src/models/config/**`, `src/models/catalog/**` and
  `src/shared/**` are reused unchanged.
- `test_globs`: profile defaults. Tests are co-located: `src/models/cli/*.test.ts` (commands through
  `runModelsCli`), `src/models/resolve/pin.test.ts`, `src/models/resolve/*-findings-cli.test.ts` or similar for the
  carried findings; helpers in `src/models/cli/test-helpers.ts`; fixtures under
  `integrations/specsmd/testdata/models/cli/**` (fixture roots with `.specsmd/aidlc/model-catalog.yaml`,
  `memory-bank/model-selection.yaml`, `memory-bank/model-selection.local.yaml`, `.claude/agents/*.md`,
  `memory-bank/bolts/<id>/bolt.md`), copied to temporary directories by tests that write. Fixture model ids are neutral
  placeholders (`model-a`, `model-b`, ...) or ids from `testdata/models/discovery-ids.yaml`; the legacy pin tests use
  a fixture profile that lists the id written in `executor:` (`opus` in the story is a configuration value of the
  fixture, never a production literal; the no-model-ids test scans `src/**`).
- `stub_files` (bodies throw `NotImplementedError` or return zero values; signatures are the contract):
  - `integrations/specsmd/src/models/cli/main.ts`
  - `integrations/specsmd/src/models/resolve/pin.ts`
- Public interfaces (starting contract for the test author; the stubs fix the final signatures):
  - `src/models/cli/main.ts`: `modelsCliSpec: CliSpec` (name `aidlc-models`, commands `resolve`, `freeze`,
    `complexity`, `doctor`) and `runModelsCli(argv: readonly string[], io?: CliIo): Promise<number>` - runs one command
    line with the given `stdout`/`stderr`/`env`/`cwd` and returns the exit code; never throws.
  - `src/bin/aidlc-models.ts`: `#!/usr/bin/env node` entry that runs `runModelsCli(process.argv.slice(2))` and sets
    `process.exitCode` (same shape as `src/bin/aidlc-git.ts`).
  - `bin/aidlc-models`: POSIX launcher identical in structure to `bin/aidlc-gate` with `NAME="aidlc-models"`;
    executable (mode 755).
  - `package.json`: `"bin": { ..., "aidlc-models": "dist/bin/aidlc-models.js" }`.
  - `src/models/resolve/pin.ts`: `LEGACY_PIN_SOURCE = "pin(legacy)"`;
    `readBoltPin(frontmatter: unknown, options: { knownStages?: ReadonlySet<string>; knownModels: ReadonlySet<string> }):
    { pin: Pin | null; legacy: boolean; notes: string[]; warnings: string[] }` - `models.pin` when set (and a warning
    when `executor` is also present), else `executor: <model>` read as `{ model }` with `legacy: true` when the model
    is in `knownModels`, else no pin and the note `ignored: executor <value> (not a model of client <client>)`.
  - Command line (exit codes design section 8: 0 ok, 2 usage, 3 cannot resolve, 5 configuration):
    - `aidlc-models resolve --stage <key> [--bolt <id>] [--client <id>] [--json]`
    - `aidlc-models freeze --bolt <id> [--force] [--client <id>] [--json]`
    - `aidlc-models complexity --bolt <id> [--risk <flags>] [--set <level> --reason <text>] [--json]`
    - `aidlc-models doctor [--client <id>] [--json]`

### Decisions made in this plan (approved at CP-A)

- D1 Root and files: the project root is the nearest ancestor of the working directory (`io.cwd`) that contains
  `.specsmd/aidlc/model-catalog.yaml`; none -> exit 5 naming that relative path. Layers: catalogue
  `.specsmd/aidlc/model-catalog.yaml` (`loadBuiltinCatalogue`), project `memory-bank/model-selection.yaml`
  (`loadProjectRules`), personal `memory-bank/model-selection.local.yaml` (`loadPersonalSettings`), with
  `knownStages = catalogueStageKeys(catalogue)`; role definitions `.claude/agents`; bolts
  `memory-bank/bolts/<id>/bolt.md`. Missing project or personal file = empty layer (loader behaviour).
- D2 Bolt id: `--bolt` must match `^[a-z0-9][a-z0-9-]*$`, else exit 5 (the id is a path segment; no `/`, `..` or
  absolute path). A missing bolt directory or `bolt.md` -> exit 5 naming the path. `bolt.md` frontmatter is read with
  `readFrontmatter`; `models` through `readBoltModels` (complexity, pin) and `readBoltPin` (legacy rule).
- D3 `resolve --json` stdout is exactly `serializeAssignment(assignment)`: one JSON object, keys sorted at every level,
  two-space indent, trailing newline, no envelope (the shared `--json` envelope of `src/shared/cli.ts` adds unsorted
  `schema`/`command`/`ok`/`exit_code` keys, so `resolve` prints the assignment itself; the command still uses
  `src/shared/cli.ts` for parsing and help). The object is the full `Assignment` of the core
  (`client, client_effort, complexity, effort, model, notes, provenance, source, stage, tier`). On failure stdout
  holds no assignment, stderr carries `error: <message>`, and the exit code is 3 or 5. Two runs on the same inputs
  give byte-identical stdout.
- D4 Without `--json`, `resolve` prints a human-readable two-column table (`field value`) of stage, client, tier,
  model, effort, client effort, complexity level and source, the provenance of tier/effort/model and one line per
  note; exit codes as with `--json`.
- D5 Unknown stage key -> exit 5, message `unknown stage key "<key>"; close matches: <k1>, <k2>, ...` listing up to 5
  catalogue keys by ascending edit distance (Levenshtein distance <= 3 or the same first segment, ties by key order),
  or `; no close matches`. The check runs before resolution, so the core's merge error is never the user-visible
  message for an unknown key.
- D6 Configuration errors: `ModelConfigError` of any layer (catalogue, project, personal, `bolt.md`,
  `assignment.json`) exits 5 with the loader's message, which names the file and the key path; for `bolt.md` the
  message names the bolt file path (the core reader's constant `bolt.md` is rewrapped or extended with the path).
- D7 Performance (`resolve-command#AC-4`): measured in-process: 20 sequential `runModelsCli(["resolve", ...,
  "--json"])` calls against a fixture root with all three layers and a bolt, p95 of the wall times (`performance.now`)
  below 500 ms. A process spawn per run is not measured, because node start-up dominates and the verification gate
  runs tests under parallel load (stability re-runs); one separate smoke test runs the launcher `bin/aidlc-models`
  once and checks exit code and JSON output.
- D8 Doctor table: rows = every catalogue stage key (sorted) x every complexity level (`low`, `medium`, `high`), each
  resolved with no bolt and `complexity = { level, source: "rubric" }` for the row level (no pin, no frozen file).
  Columns: stage, level, tier, model, effort, deciding layer (`tier:<provenance.tier> effort:<provenance.effort>
  model:<provenance.model>`), flags. Flags: `fallback` when the notes contain a `fallback:` note, `clamped` for a
  `clamped:` note, `failed` when resolution throws `ResolutionError` (the row then shows the error message). Exit 0
  when no row failed; exit 3 when at least one row failed; exit 5 on a configuration error (no table). `--json`
  returns the shared envelope with `rows` (objects with the columns, `flags`, `notes`, `error`) and `warnings`.
- D9 Doctor without discovery (`doctor-command#EC-1` and design 2.5): when the effective profile of the client has no
  tier with candidates, the table is catalogue-only: tier and effort from the merge, model `-` for stages that need
  discovery and the definition model for `verify.*` roles; such rows are not `failed`, a warning
  `client <client>: no discovered models; run model discovery (model-setup)` is printed, and the exit code is 0.
  Exit 3 applies only to rows that fail with discovered models (empty tier walk, `fail` policy, bounds).
- D10 Doctor warnings (stderr in plain mode; `warnings` in JSON), sorted: a bolt under `memory-bank/bolts/*/bolt.md`
  with `status: planned` (or `in-progress`) and a legacy `executor` field (`bolt <id>: legacy executor field; use
  models.pin`); a bolt with both `executor` and `models.pin` (`bolt <id>: executor ignored, models.pin wins`); a tier
  of the effective profile with no candidates after exclusion (`client <client>: tier <tier> has no candidates`);
  `discovered_at` older than `discovery.max_age_days` (`client <client>: discovery is <n> days old`). Warnings never
  change the exit code. Unreadable bolt files are reported as warnings, not as exit 5.
- D11 Complexity command: reads the upstream `complexity` block and the stored `models.complexity.risk`; `--risk`
  (comma-separated flags, empty string = no flags) replaces the stored flags. The rubric (`assessComplexity`) gives
  level, score, risk and rationale. `--set <level>` requires `--reason <text>` (missing or empty reason -> exit 5);
  `--reason` without `--set` -> exit 5; a level outside `low|medium|high` -> exit 5. With `--set`: `level` = the given
  level, `source: override`, `override_reason` = the reason, `score`, `risk` and `rationale` from the rubric. Without
  `--set`: `source` `rubric` (or `defaulted` with no upstream block), `override_reason: null`. The block is written
  with keys in order `level, source, score, risk, rationale, override_reason`; other keys of `models` (`pin`) are
  kept; a missing `models` mapping is created with the `complexity` block and `pin: null`. Every other frontmatter
  key, comment and the body bytes are unchanged (`FrontmatterDocument` round-trip, atomic write).
- D12 Frozen bolt (`complexity-command#AC-4`): a bolt whose `models/assignment.json` exists is refused with exit 5
  (message: the level of a started bolt is not changed) before any write; `bolt.md` stays byte-identical.
- D13 Legacy pin (`legacy-executor-pin`): the rule lives in `src/models/resolve/pin.ts`. A string `executor` without
  `models.pin` is read as `{ model: <executor> }` applying to every stage. Known models = the union of candidate
  models over all tiers of the effective profile of the chosen client (D6 of the core: option, personal, project
  default). A value outside that set (including when nothing is discovered) is ignored with the note
  `ignored: executor <value> (not a model of client <client>)` in the assignment `notes`. When accepted, the model
  provenance of the assignment is `pin(legacy)` (`ModelSource` gains `"pin(legacy)"`; the frozen-file validation
  accepts it); tier and effort provenance are unaffected because the legacy pin sets only the model. With both
  fields, `models.pin` is used, `executor` is ignored, and doctor warns (D10). No command rewrites `executor`;
  `resolve`, `freeze`, `doctor` leave `bolt.md` byte-identical. The reading rule is documented in the `pin.ts`
  header comment and in `aidlc-models resolve --help` (summary line mentions the legacy `executor` field); a rewrite
  of completed bolts is out of scope (no command performs one, so no maintenance-log entry is created).
- D14 `f-de6043f7f488`: on the definition path `notes` are the combined clamp and dropped notes (pipeline order), and
  the discovery error message includes the dropped note of the explicit model as well as the dropped note of the
  definition model, joined with `; `.
- D15 `f-08711a3c1662`: `freezeBolt` and `readFrozenAssignment` `lstat` the `models` directory and
  `models/assignment.json` before use; a symbolic link at either path -> `ModelConfigError` (exit 5) naming the path,
  nothing written, nothing read through the link.
- D16 `f-0ad91d573339`: `readFrozenAssignment(boltDir, boltId?)` rejects a file whose `bolt` differs from the given id
  (`ModelConfigError`, path `bolt`); the CLI always passes the requested id (`resolve --bolt`, `freeze --bolt`,
  `complexity` frozen check reads only existence).
- D17 `f-a32bc594cc22`: `assessComplexity(block, null)` treats `null` risk like an absent one (no flags).
- D18 `f-f964e9e29bfe`: a non-`EEXIST` failure of the exclusive link is wrapped in `ModelConfigError(file, [{ path: "",
  message: "cannot create the file: <reason>" }], { cause })` (exit 5); the temporary file is removed in every case.
- D19 Client option: `--client` must be a client of the catalogue, else exit 5 (core D6). `doctor --client` resolves
  every row for that client.
- D20 Freeze command: `--bolt` (D2), bolt type from `bolt.md` `type`, `force` from `--force`, context from D1 with the
  bolt's `BoltModels` (pin after D13). Prints the written path and the number of stages; `--json` returns the shared
  envelope with `bolt`, `file` (path relative to the root) and `stages` (sorted keys). Exit codes from the core
  (3 failing stages, 5 configuration / already frozen).

## Planned Traceability

| Criterion | Planned tests | Notes |
|-----------|---------------|-------|
| `resolve-command#AC-1` | `src/models/cli/resolve.test.ts` :: `resolve --json prints one sorted assignment object` | key order checked on raw stdout; byte-identical second run |
| `resolve-command#AC-2` | `resolve.test.ts` :: `unknown stage key exits 5 with close matches` | near miss and far miss |
| `resolve-command#AC-3` | `resolve.test.ts` :: `configuration error in each layer exits 5 naming file and key path` | catalogue, project, personal, bolt.md |
| `resolve-command#AC-4` | `resolve.test.ts` :: `twenty resolve runs stay below 500 ms at p95` | D7 |
| `resolve-command#EC-1` | `resolve.test.ts` :: `missing bolt exits 5` | plus invalid id (D2) |
| `resolve-command#EC-2` | `resolve.test.ts` :: `resolve without --json prints a table` | |
| `doctor-command#AC-1` | `src/models/cli/doctor.test.ts` :: `doctor prints every stage and level with deciding layer` | row count = keys x 3 |
| `doctor-command#AC-2` | `doctor.test.ts` :: `fallback rows are flagged and exit 0` | |
| `doctor-command#AC-3` | `doctor.test.ts` :: `unresolvable rows are flagged and exit 3` | |
| `doctor-command#AC-4` | `doctor.test.ts` :: `doctor warns about legacy executor and empty tiers` | |
| `doctor-command#EC-1` | `doctor.test.ts` :: `doctor without layers prints the catalogue-only table` | D9 |
| `complexity-command#AC-1` | `src/models/cli/complexity.test.ts` :: `complexity writes the rubric block and keeps the rest of bolt.md` | byte comparison outside the block |
| `complexity-command#AC-2` | `complexity.test.ts` :: `set with reason stores an override` | |
| `complexity-command#AC-3` | `complexity.test.ts` :: `set without reason exits 5` | file unchanged |
| `complexity-command#AC-4` | `complexity.test.ts` :: `frozen bolt exits 5 and keeps bolt.md` | |
| `complexity-command#EC-1` | `complexity.test.ts` :: `bolt without complexity block is defaulted` | |
| `legacy-executor-pin#AC-1` | `src/models/resolve/pin.test.ts` :: `executor is read as a model pin`; `src/models/cli/legacy.test.ts` :: `resolve uses the legacy executor with provenance pin(legacy)` | |
| `legacy-executor-pin#AC-2` | `legacy.test.ts` :: `models.pin wins over executor and doctor warns` | |
| `legacy-executor-pin#AC-3` | `legacy.test.ts` :: `completed bolt with executor is never rewritten`; `resolve help documents the legacy executor rule` | |
| `legacy-executor-pin#EC-1` | `pin.test.ts` :: `unknown executor model is ignored with a note` | |
| `freeze-command#AC-1` | `src/models/cli/freeze.test.ts` :: `freeze writes the assignment of the bolt` | |
| `freeze-command#AC-2` | `freeze.test.ts` :: `second freeze exits 5 unless forced` | |
| `freeze-command#AC-3` | `freeze.test.ts` :: `failing stage exits 3 and writes nothing` | |
| `carried-findings#AC-1` | `src/models/resolve/carried-findings.test.ts` :: `definition path keeps the dropped note` | both branches |
| `carried-findings#AC-2` | `carried-findings.test.ts` :: `symlinked models directory or assignment file is refused` | freeze and read |
| `carried-findings#AC-3` | `carried-findings.test.ts` :: `frozen file of another bolt is refused` | via `resolve --bolt` |
| `carried-findings#AC-4` | `carried-findings.test.ts` :: `null risk is treated as no flags` | rubric and command |
| `carried-findings#AC-5` | `carried-findings.test.ts` :: `non-EEXIST link failure names the target` | `vi.mock` of `node:fs/promises` `link` |
| (launcher) | `src/models/cli/launcher.test.ts` :: `launcher and bin entry run aidlc-models` | D7 smoke, `package.json` entry, mode 755 |

Test ids in `vc-02-test-plan.md`: repository-relative path + `::` + `describe` and `it` titles joined with ` > `.
Titles are literal strings; a property test has a plain example assertion before `fc.assert`. The table names the
`it` titles; the test author chooses the `describe` titles.

## Properties

- `resolve-command#AC-1`: For any valid fixture layers and catalogue stage that resolves, the stdout of
  `resolve --json` SHALL parse to an object whose keys are sorted at every level and SHALL be byte-identical across
  two runs.
- `complexity-command#AC-1`: For any upstream scores in 1..3 and any risk flag subset, the written
  `models.complexity.level` SHALL equal `rubricLevel(score, distinct flags)` and the body and other frontmatter keys
  SHALL be byte-identical to the input.

## Security Surface

- Entry points: command line arguments (`--stage`, `--bolt`, `--client`, `--risk`, `--set`, `--reason`), the working
  directory (root discovery), layer files, `bolt.md` frontmatter of the requested bolt and of every bolt scanned by
  doctor, `models/assignment.json`, role definition files.
- Trust boundaries: repository content (bolt files, assignment files, layers of a cloned repository) is untrusted
  input; the personal file must not bypass project constraints (core). `--bolt` becomes a path segment (D2).
- Sinks: file writes - `bolt.md` (complexity command, atomic round-trip write) and `models/assignment.json` (freeze;
  symlink guard D15); stdout/stderr (stage keys, model ids, file paths, the `--reason` text written into `bolt.md`
  as a YAML scalar by the `yaml` library, never by string concatenation); no subprocess, no network; the launcher
  `exec`s node with the quoted argument list.
- Notes: model ids reaching stdout satisfy `MODEL_ID_PATTERN` (validated by the loaders and the pin reader).

## Loop Overrides

| Key | Value | Reason |
|-----|-------|--------|
| `profiles.ts.production_globs` | profile default + `integrations/specsmd/bin/aidlc-models`, `integrations/specsmd/package.json` | the launcher and the `bin` entry are expected outputs of the bolt and are not TypeScript |
| `stub_files` | `src/models/cli/main.ts`, `src/models/resolve/pin.ts` | interfaces the tests compile against; set in `bolt.md` before `aidlc-gate init` |

## Prior Decisions

`memory-bank/standards/decision-index.md` does not exist; none. Constraints: `coding-standards.md` (TypeScript
strict, bilingual `// EN:` / `// RU:` comments, typed errors, vitest co-located tests), design section 1 (file
ownership), sections 4, 5 and 8, decisions D1-D17 of bolt `model-resolution-core` (`vc-01-plan.md`), the shared CLI
framework `src/shared/cli.ts`, `src/shared/frontmatter.ts` and exit codes `GATE_EXIT` (3 fail, 5 config).
Deferred finding `f-8e6efecf638c` stays with a model-config follow-up (not owned here). New skills or agent files
are not added, so `src/models/catalog/coverage.ts` needs no new mapping.

## Round 1 Decisions (extra round granted by Egor Morozov, delegated)

`aidlc-gate decide` escalated round 1 with `decision-needed` (13 low findings, none load-bearing; `f-4f69c2dc090f`
refuted). Decisions, taken by the recommended option:

- D21 (`f-321359990129`): reading B. `freeze --bolt` reads an existing `models/assignment.json` through
  `readFrozenAssignment(dir, id)` before refusing or replacing it, so a file of another bolt is refused with exit 5
  naming the file and the `bolt` key, with or without `--force`.
- D22 (`f-6660349d84c4`): doctor warnings are command output. In plain mode they are printed after the table on
  stdout under a `Warnings:` heading, independent of the log level; in JSON they stay in `warnings`.
- D23 (`f-7137f36c4a9d`): the both-fields warning (`executor ignored, models.pin wins`) applies to every bolt
  regardless of status; the legacy-only warning stays limited to `planned` and `in-progress` bolts (story AC-4).
- D24 (`f-518524a7410c`): doctor classifies the legacy `executor` field with the same presence rule as `readBoltPin`
  (absent, `null` and empty string are not present).
- D25 (`f-27279a3f2d89`): `--risk` flags are validated as command input before the rubric runs; an unknown flag exits
  5 with a message naming `--risk` and the flag, not `bolt.md`.
- D26 (`f-5c856f621f01`): a symbolic link at `memory-bank/bolts/<id>` or at its `bolt.md` is refused with exit 5
  naming the path, before any read or write, for every command that takes `--bolt` (D15 extended).
- D27 (`f-61bd8069d5a0`): an unparseable `discovered_at` produces the doctor warning
  `client <client>: discovered_at is not a valid date`.
- D28 (`f-d5e5df8c287c`, `f-d6cca16db7dd`): an unknown bolt `type` in `freeze` is reported with the bolt file path
  (D6), exit 5.
- D29 (`f-dae8af43b826`, predates): every filesystem failure of the freeze write (directory creation, temporary file,
  write, link, atomic rename) is wrapped in `ModelConfigError` naming the target path with the original error as
  `cause` (exit 5).
- Test strength (`f-35a98a31cad9`): the doctor tests assert the full deciding-layer value (tier, effort and model
  provenance) for at least one row, in JSON and plain output.
- `f-970fd6cad5a8` (launcher root resolution): deferred; all `aidlc-*` launchers share the pattern at the base commit.

## Round 2 Decisions (Egor Morozov, delegated; no extra round left)

`aidlc-gate decide` escalated round 2 with `decision-needed` (5 new low advisory findings, none load-bearing; 10
round 1 findings FIXED). Dispositions, taken by the recommended option:

- D30 (`f-1c9b3b6c0c7c`, `f-faac6f0a7496`): D21 stays strict: `freeze --force` does not overwrite an
  `assignment.json` whose ownership cannot be read (invalid or unreadable file); the error names the file. Deferred:
  a hint to remove the file by hand.
- `f-1d84cfda9fec` (future `discovered_at`), `f-e10b7f9b203f` (unlistable bolts directory), `f-f11e68adfaa7` (linked
  `memory-bank` ancestor): deferred with follow-ups recorded in the ledger.
- `f-35a98a31cad9`: accepted (not reproduced; the round 1 extension test asserts the full deciding layer).
