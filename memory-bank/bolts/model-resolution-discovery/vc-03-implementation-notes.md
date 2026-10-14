---
stage: implement
bolt: model-resolution-discovery
created: 2026-10-14T20:30:00Z
---

# Implementation Notes - model-resolution

## Summary

The stubs of `src/models/discover/**` and `src/models/cli/discover.ts` were replaced with working behavior following decisions D1-D13 of the plan: candidates from a list command and/or a validated candidate file, optional sequential probe that records only status and exit code, project write of `clients.<id>`, personal write of the availability lists, and the doctor discovery warnings. Of the 312 tests under `src/models`, 309 pass; 3 fail (listed under Conflicts Raised and Developer Notes).

## Files Changed

- [x] `integrations/specsmd/src/models/discover/types.ts` - shared types; the sentinel error of the stubs removed.
- [x] `integrations/specsmd/src/models/discover/candidates.ts` - list output parser (lines or JSON), list command runner (20 s timeout, no shell), candidate file validation (YAML/JSON, all issues collected with file name and key path), merge by id (duplicates noted, a model kept in several tiers), merge of listed models with a candidate file.
- [x] `integrations/specsmd/src/models/discover/probe.ts` - placeholder substitution inside single arguments, sequential probes through `exec` (60 s timeout, 1 MiB buffer), mapping of exit, signal, timeout, output overflow and spawn failure to results; recorded value string. Output text is never read into a result.
- [x] `integrations/specsmd/src/models/discover/write.ts` - project write replacing only `clients.<id>` by splicing the source text (all other bytes, comments and flow styles kept), with whole-document rewrite as fallback; personal write of `available_models` / `unavailable_models`; both validate the resulting text with the existing validators before an atomic write, refuse symbolic links and create a missing file with its schema key; `buildClientProfile`.
- [x] `integrations/specsmd/src/models/discover/staleness.ts` - age warnings (missing, invalid, future, older than the limit with default 30 days) and unknown-model warnings from `model-runs.jsonl` files of bolts and intents (symbolic links, oversized files, unparseable lines and invalid ids skipped).
- [x] `integrations/specsmd/src/models/discover/discover.ts` - orchestration `runDiscovery`: option checks, layers, candidate gathering, optional probe, project or personal write, outcome and exit code.
- [x] `integrations/specsmd/src/models/cli/discover.ts` - command options, text and JSON output; `--personal` help states that the availability list is shared by all clients.
- [x] `integrations/specsmd/src/models/cli/doctor.ts` - approved minimal edit (D13): one import, the inline age block and `DAY_MS` removed, the result of `discoveryWarnings` added to the warning set.

`src/models/cli/main.ts` was not changed (the registration was already in place).

## Decisions

- **Splice instead of re-serializing the project file**: the `yaml` serializer cannot keep the mixed flow spacing of the repository files (`{ a: b }` and `[a]`), and the test compares the text before `clients:` byte for byte. The entry is replaced in the source text; the fallback (whole document) is used when `clients` is absent or in flow style.
- **`--available` without `--personal` is exit 5**; ids in `--available` that are not candidates are ignored and noted as `not a candidate: <id>`.
- **Empty `available_models` is not written over an absent list**: when no candidate is available and the file has no list, only `unavailable_models` is updated, because an empty list would make every model of every other client unavailable.
- **Zero candidates after merging is exit 5** (the sources list no models) instead of writing an empty profile.
- **Personal fallback**: with neither list command nor candidate file, the models of the project profile of the client are the candidates (D9).
- **Unknown-model warnings** are reported for records of the doctor client or without a client.
- **Probe spawn failures** other than a timeout or output overflow (any `ExecError`) are recorded as `failed:not-installed`.

## Deviations

- Zero-candidate exit 5, `--available` without `--personal` exit 5, the `not a candidate` note and the untouched empty `available_models` are refinements not spelled out in D2/D9. No other deviation.

## Conflicts Raised

- `c-05913e9da9c0`: `integrations/specsmd/src/models/cli/discover.test.ts::discover command > missing local file is created with the local schema` (`personal-availability-discovery#AC-3`). The test runs `doctor` after personal discovery and expects exit 0; the fixture project lists only `old-model-*` for `client-a`, the written `available_models` (the three discovered models) leaves no model for any stage, so `doctor` exits 3. Satisfying it would require personal mode to write the project file, which D9 forbids. All other assertions of that test pass.

## Green Gate

- Last green report: none yet (the gate was not run by the implementer).
- Attempts in this round: 0

## Dependencies Added

None.

## Developer Notes

- Two failures outside the bolt: `src/models/cli/resolve.test.ts` (`command line exposes the four commands...`) lists four commands and does not know `discover`; `src/models/cli/launcher.test.ts` expects mode 0755 of `bin/aidlc-models` while the working tree has 0775 (umask). Neither was changed.
- The doctor warning "discovery has not been run" is now also shown when a client has no discovered models at all, next to the existing "no discovered models" warning.

## Round 1 fixes

Files changed (all under `integrations/specsmd/src/models/discover/`): `discover.ts`, `probe.ts`, `types.ts`, `write.ts`, `staleness.ts`. `cli/discover.ts`, `cli/doctor.ts`, `config/**` and `shared/**` are unchanged.

Decisions applied:

- D14: `checkOptions` in `discover.ts` rejects an `--available` list with no ids (exit 5, nothing written).
- D15: `staleness.ts` keeps the `ts` of each unknown-model record (latest per client and model; a record without a valid `ts` always stays). A record whose `ts` is not later than a valid `discovered_at` of its client is not reported.
- D16: `discover.ts` rejects ids in `FORBIDDEN_KEYS` (`config/check.ts`) from candidates (after gathering, before any probe or write) and from `--available`. `buildClientProfile` builds `models` with `Object.fromEntries` (own properties only).
- D17: `staleness.ts` collects skipped paths: an unreadable `bolts` / `intents` directory, an unreadable run file or one over 8 MiB give `run records <relative path> skipped: <reason>`; `ENOENT` / `ENOTDIR` stay silent.
- D18: `probe.ts` records `not-installed` only for spawn `ENOENT`; other spawn failures get the new reason `spawn-error` (`types.ts`), value `failed:spawn-error`.
- D19: `openDocument` in `write.ts` seeds the schema key into an empty document (missing, blank, only comments or `---`), keeping the existing comments, for both writers.
- D20: `discoveryWarnings` reports unknown-model failures of every client, naming the record client; a record without a client is attributed to the doctor client.
- D21: `writeProjectDiscovery` and `writePersonalAvailability` run their read-modify-write inside `withLock` on the directory of the target file (`.lock` in `memory-bank/`).
- D22 concerns tests only; no production change.

Deviations: `readUnknownModelFailures` keeps its signature and result fields; the `ts` is carried by an internal scan function. The lock is per directory, so both files share one lock. No dependency added.

Conflict: `c-0bacb8b3ad95` (`staleness.test.ts` > `unknown-model launch failure names the model and suggests model-setup`, `discovery-staleness-check#AC-2`): record timestamps preceded `discovered_at`, contradicting D15. Resolved as test-wrong; the same data problem in `doctor shows the missing discovery and unknown-model warnings` was fixed with it (lock epoch 5).

Result: `vitest run src/models` 325 passed (36 files); `tsc`, `eslint`, `prettier` on `src/models` clean.
