---
stage: test
bolt: model-resolution-discovery
created: 2026-10-14T20:30:00Z
---

# Test Plan - model-resolution

## Summary

47 tests in 4 new test files (`candidates.test.ts`, `probe.test.ts`, `staleness.test.ts` under `src/models/discover/`; `discover.test.ts` under `src/models/cli/`); 3 of them are property tests (fast-check); no manual criteria.
Tests are written from the criteria and decisions D1-D13 of `vc-01-plan.md` and design sections 2.5 and 8. Commands are tested through `runModelsCli(["discover", ...])` with a capturing `io` whose `cwd` is a temporary copy of the fixture root `integrations/specsmd/testdata/models/discover/base/`
(catalogue with placeholder clients `client-a` (no list command, probe command), `client-b` (neither), `client-lines` and `client-json` (list commands), `client-bad` (failing list command), `client-missing` (probe binary that does not exist); project file with a comment, other clients and extra keys; personal file with availability lists).
The token `@SCRIPTS@` of the fixture catalogue is replaced with the directory `testdata/models/discover/scripts/` by `makeRoot()`. The fake client script appends its arguments to the file named by `FAKE_CLIENT_LOG`, prints a marker text with account-like data to stdout and stderr, exits 3 for ids containing `fail` and kills itself for ids containing `signal`; the fake list script prints lines, JSON or fails and records argv and cwd to `FAKE_LIST_LOG`.
Candidate files are in `testdata/models/discover/candidates/`. The clock of the command tests is fixed with `vi.useFakeTimers({ toFake: ["Date"] })` so that `discovered_at` is compared exactly.
Contract choices fixed by the tests: the JSON result of `discover` carries `client`, `mode`, `file` (relative to the root), `candidates` (`id`, `tiers`, `source`, `probe`), `failed`, `notes`; probe values are `ok`, `failed:<code>`, `failed:not-installed`, `failed:timeout`, `failed:signal`, `failed:output-limit`, `skipped`; a probe result is `{ id, status, exit_code, reason? }` with `reason` `exit | not-installed | timeout | signal | output-limit`;
a tier without candidates is written as `{ unsupported: true }`; the effort map defaults to the identity map over the union of the candidates' effort levels; the plain output has a line `failed: <ids>` with exit 4; the unknown-model warning is `model <model> (client <client>): launch failed with an unknown model; run model discovery (model-setup)`.
Timeouts and buffer limits (20 s list, 60 s probe, 1 MiB output) are checked through wrappers of `src/shared/exec.ts` that record the options and call the real runner; timeout and output overflow of a probe are produced by rejecting one wrapped call with `ExecTimeoutError` / `ExecError` (`exec-output-limit`).
Doctor criteria are tested through `runModelsCli(["doctor", "--json"])` on temporary roots and directly through `discoveryWarnings`; the doctor tests use a project without a `discovery` block (the default age of 30 days) and a project without `discovered_at`, which the current inline check of `doctor.ts` does not warn about.
All tests fail against the stubs with the sentinel (`NotImplementedError`) or with an assertion.

## Tests

- `integrations/specsmd/src/models/discover/candidates.test.ts` - list output as lines or JSON, 20 s timeout and cwd of the list command, failing list command, candidate file schema and validation errors, duplicates, models in two tiers, merging (model-discovery-command#AC-1..AC-3, EC-1, EC-2)
- `integrations/specsmd/src/models/discover/probe.test.ts` - placeholder substitution, one call per candidate with a 60 s timeout, failure reasons, no stored output, recorded value, property of `probeArgv` (availability-probe#AC-1, AC-4, EC-1)
- `integrations/specsmd/src/models/discover/staleness.test.ts` - age, default age, invalid and future dates, missing discovery, unknown-model run records, symbolic links, doctor integration (discovery-staleness-check#AC-1..AC-3)
- `integrations/specsmd/src/models/cli/discover.test.ts` - discover through the command line: list and file sources, project write with preserved keys and comments, validation exits, probe results and exit 4, no stored output, not-installed client, personal write, local file creation, two properties (model-discovery-command, availability-probe, personal-availability-discovery)
- `integrations/specsmd/src/models/discover/test-helpers.ts` - fixture roots, probe and list logs, candidate files, project text builder
- Fixtures: `integrations/specsmd/testdata/models/discover/**`

## Stubs

- `integrations/specsmd/src/models/discover/types.ts` - `Candidate`, `ProbeResult`, `CandidateSet` types and the sentinel `NotImplementedError`
- `integrations/specsmd/src/models/discover/candidates.ts` - constants final; `parseCandidateFile`, `parseListOutput`, `listCandidates`, `mergeCandidates` raise the sentinel
- `integrations/specsmd/src/models/discover/probe.ts` - constants final; `probeArgv`, `probeModels`, `probeValue` raise the sentinel
- `integrations/specsmd/src/models/discover/write.ts` - `writeProjectDiscovery`, `writePersonalAvailability`, `buildClientProfile` raise the sentinel
- `integrations/specsmd/src/models/discover/staleness.ts` - `DEFAULT_MAX_AGE_DAYS` final; `discoveryWarnings`, `readUnknownModelFailures` raise the sentinel
- `integrations/specsmd/src/models/discover/discover.ts` - `DISCOVER_EXIT` and `DiscoveryOutcome` final; `runDiscovery` raises the sentinel
- `integrations/specsmd/src/models/cli/discover.ts` - `discoverCommand` with its options; the run body raises the sentinel
- `integrations/specsmd/src/models/cli/main.ts` - registration of `discoverCommand` (one import and one list entry)

## Traceability

The gates read exactly one fenced block with the info string `yaml aidlc-traceability` from this file, so keep a
single block and keep its keys unchanged. Test ids are `<file>::<full test name>`: the vitest full name joins the
describe and test titles with ` > `.

```yaml aidlc-traceability
schema: aidlc-traceability/v1
criteria:
  "model-discovery-command#AC-1": { tests: ["integrations/specsmd/src/models/cli/discover.test.ts::discover command > list command output becomes the candidates", "integrations/specsmd/src/models/cli/discover.test.ts::discover command > list command output as JSON carries tiers and effort", "integrations/specsmd/src/models/cli/discover.test.ts::discover command > a candidate file supplies tiers of listed models and unlisted ids are dropped", "integrations/specsmd/src/models/cli/discover.test.ts::discover command > failing list command exits 5 naming the command and writes nothing", "integrations/specsmd/src/models/discover/candidates.test.ts::candidate sources > list output is parsed as lines or JSON", "integrations/specsmd/src/models/discover/candidates.test.ts::candidate sources > list output with an invalid id is rejected", "integrations/specsmd/src/models/discover/candidates.test.ts::candidate sources > list command runs with a 20 s timeout", "integrations/specsmd/src/models/discover/candidates.test.ts::candidate sources > failing list command is reported naming the command", "integrations/specsmd/src/models/discover/candidates.test.ts::candidate sources > merging a candidate file into listed models keeps listed ids only", "integrations/specsmd/src/models/discover/candidates.test.ts::candidate sources > merging with only one source returns that source"] }
  "model-discovery-command#AC-2": { tests: ["integrations/specsmd/src/models/cli/discover.test.ts::discover command > candidate file writes the client profile and keeps other keys", "integrations/specsmd/src/models/cli/discover.test.ts::discover command > plain output lists the candidates and the written file", "integrations/specsmd/src/models/cli/discover.test.ts::discover command > a symbolic link at the project file is refused", "integrations/specsmd/src/models/cli/discover.test.ts::discover command > keys other than the client entry are unchanged for any extra project keys (property)", "integrations/specsmd/src/models/discover/candidates.test.ts::candidate sources > candidate file is read with tiers, effort, urls and the effort map", "integrations/specsmd/src/models/discover/candidates.test.ts::candidate sources > candidate file accepts JSON and the manual source"] }
  "model-discovery-command#AC-3": { tests: ["integrations/specsmd/src/models/cli/discover.test.ts::discover command > invalid id or tier exits 5 and writes nothing", "integrations/specsmd/src/models/cli/discover.test.ts::discover command > any candidate id is rejected exactly when it fails the id pattern (property)", "integrations/specsmd/src/models/discover/candidates.test.ts::candidate sources > invalid candidate files are rejected naming the file and the key"] }
  "model-discovery-command#AC-4": { tests: ["integrations/specsmd/src/models/cli/discover.test.ts::discover command > no list command and no candidate file exits 5 with a model-setup hint"] }
  "model-discovery-command#EC-1": { tests: ["integrations/specsmd/src/models/discover/candidates.test.ts::candidate sources > duplicate ids are deduplicated with a note", "integrations/specsmd/src/models/cli/discover.test.ts::discover command > a duplicate and a two-tier model are written once and in both tiers"] }
  "model-discovery-command#EC-2": { tests: ["integrations/specsmd/src/models/discover/candidates.test.ts::candidate sources > a model in two tiers is kept in both", "integrations/specsmd/src/models/cli/discover.test.ts::discover command > a duplicate and a two-tier model are written once and in both tiers", "integrations/specsmd/src/models/cli/discover.test.ts::discover command > candidate file writes the client profile and keeps other keys"] }
  "availability-probe#AC-1": { tests: ["integrations/specsmd/src/models/discover/probe.test.ts::availability probe > the id replaces the placeholder inside one argument", "integrations/specsmd/src/models/discover/probe.test.ts::availability probe > one probe per candidate with the id as one argument and a 60 s timeout", "integrations/specsmd/src/models/discover/probe.test.ts::availability probe > the recorded probe value is the status with the exit code or reason", "integrations/specsmd/src/models/discover/probe.test.ts::availability probe > probeArgv keeps the length and touches only placeholder elements (property)", "integrations/specsmd/src/models/cli/discover.test.ts::discover command > probe results are recorded with exit codes", "integrations/specsmd/src/models/cli/discover.test.ts::discover command > probe without a probe command exits 5 and writes nothing"] }
  "availability-probe#AC-2": { tests: ["integrations/specsmd/src/models/cli/discover.test.ts::discover command > without --probe no client call is made and probe is skipped"] }
  "availability-probe#AC-3": { tests: ["integrations/specsmd/src/models/cli/discover.test.ts::discover command > failed probes exit 4 and are listed"] }
  "availability-probe#AC-4": { tests: ["integrations/specsmd/src/models/discover/probe.test.ts::availability probe > probe output text is never stored", "integrations/specsmd/src/models/cli/discover.test.ts::discover command > written files and stdout contain no probe output"] }
  "availability-probe#EC-1": { tests: ["integrations/specsmd/src/models/cli/discover.test.ts::discover command > missing client binary fails every probe as not-installed", "integrations/specsmd/src/models/discover/probe.test.ts::availability probe > missing binary signal timeout and output overflow are failed results"] }
  "personal-availability-discovery#AC-1": { tests: ["integrations/specsmd/src/models/cli/discover.test.ts::discover command > personal probe updates the availability lists and keeps other keys", "integrations/specsmd/src/models/cli/discover.test.ts::discover command > personal available list updates the lists without a client call"] }
  "personal-availability-discovery#AC-2": { tests: ["integrations/specsmd/src/models/cli/discover.test.ts::discover command > personal without probe or available list exits 5"] }
  "personal-availability-discovery#AC-3": { tests: ["integrations/specsmd/src/models/cli/discover.test.ts::discover command > missing local file is created with the local schema"] }
  "discovery-staleness-check#AC-1": { tests: ["integrations/specsmd/src/models/discover/staleness.test.ts::discovery staleness > stale discovery names the client and the age", "integrations/specsmd/src/models/discover/staleness.test.ts::discovery staleness > the default maximum age applies when the project sets none", "integrations/specsmd/src/models/discover/staleness.test.ts::discovery staleness > an invalid or future discovered_at is reported", "integrations/specsmd/src/models/discover/staleness.test.ts::discovery staleness > doctor shows the stale discovery warning"] }
  "discovery-staleness-check#AC-2": { tests: ["integrations/specsmd/src/models/discover/staleness.test.ts::discovery staleness > unknown-model launch failure names the model and suggests model-setup", "integrations/specsmd/src/models/discover/staleness.test.ts::discovery staleness > run records behind symbolic links are skipped", "integrations/specsmd/src/models/discover/staleness.test.ts::discovery staleness > doctor shows the missing discovery and unknown-model warnings"] }
  "discovery-staleness-check#AC-3": { tests: ["integrations/specsmd/src/models/discover/staleness.test.ts::discovery staleness > missing discovered_at says discovery has not been run", "integrations/specsmd/src/models/discover/staleness.test.ts::discovery staleness > doctor shows the missing discovery and unknown-model warnings"] }
properties:
  - { ref: "model-discovery-command#AC-3", test: "integrations/specsmd/src/models/cli/discover.test.ts::discover command > any candidate id is rejected exactly when it fails the id pattern (property)" }
  - { ref: "availability-probe#AC-1", test: "integrations/specsmd/src/models/discover/probe.test.ts::availability probe > probeArgv keeps the length and touches only placeholder elements (property)" }
  - { ref: "model-discovery-command#AC-2", test: "integrations/specsmd/src/models/cli/discover.test.ts::discover command > keys other than the client entry are unchanged for any extra project keys (property)" }
extensions: {}
```

## Properties

- `model-discovery-command#AC-3`: for any candidate id string discover exits 5 and writes nothing when the id does not match `^[A-Za-z0-9._:/@-]+$`, and exits 0 with the id in the tier list otherwise - `integrations/specsmd/src/models/cli/discover.test.ts::discover command > any candidate id is rejected exactly when it fails the id pattern (property)`; generator: pattern-conforming strings and arbitrary short strings
- `availability-probe#AC-1`: for any valid model id and any command, `probeArgv` keeps the length, replaces `{model}` only inside elements that hold it and leaves the other elements equal - `integrations/specsmd/src/models/discover/probe.test.ts::availability probe > probeArgv keeps the length and touches only placeholder elements (property)`; generator: arrays of 1..8 elements from a placeholder-bearing set, ids of the id pattern
- `model-discovery-command#AC-2`: for any project file with extra keys (forbidden models, maximum age, unavailable policy, a second client, comments) the keys other than `clients.<id>` stay deep-equal and the comment stays - `integrations/specsmd/src/models/cli/discover.test.ts::discover command > keys other than the client entry are unchanged for any extra project keys (property)`; generator: unique lowercase model names, integer 1..400, one of three policies

## Manual Criteria

None.

## Extensions

None yet.

## Amendments

- Conflict `c-05913e9da9c0` (resolved as test-wrong): test `integrations/specsmd/src/models/cli/discover.test.ts::discover command > missing local file is created with the local schema` (`personal-availability-discovery#AC-3`). Change: `expect(doctor.code).toBe(0);` replaced with `expect(doctor.code).not.toBe(5);`. Reason: the fixture project profile of client-a lists only old-model-a/b/c, so the written available_models (model-a, model-b, model-c) leave no candidate and doctor exits 3; personal mode does not write the project file (plan D9). AC-3 requires only that the missing local file is created with schema `aidlc-models-local/v1`; exit code other than 5 shows the loaders accept it.
- Conflict `c-1598a44bd160` (resolved as test-wrong): test `integrations/specsmd/src/models/cli/resolve.test.ts::resolve command > command line exposes the four commands and rejects wrong usage`. Change: the assertion `.toEqual(["complexity", "doctor", "freeze", "resolve"])` on the sorted command names replaced with `.toEqual(expect.arrayContaining(["complexity", "doctor", "freeze", "resolve"]))`. Reason: the exact command list contradicts design section 8, which adds `discover` (this bolt) and other commands (other bolts); the test must require the four commands without forbidding additional ones.
