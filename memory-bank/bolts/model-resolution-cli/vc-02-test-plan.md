---
stage: test
bolt: model-resolution-cli
created: 2026-10-14T19:30:00Z
---

# Test Plan - model-resolution

## Summary

50 tests in 8 new test files (`resolve.test.ts`, `doctor.test.ts`, `complexity.test.ts`, `legacy.test.ts`, `freeze.test.ts`, `launcher.test.ts` under `src/models/cli/`; `pin.test.ts`, `carried-findings.test.ts` under `src/models/resolve/`); 2 of them are property tests (fast-check); no manual criteria.
Tests are written from the criteria and decisions D1-D20 of `vc-01-plan.md` and design sections 4, 5 and 8. Commands are tested through `runModelsCli(argv, io)` with a capturing `io` whose `cwd` is a temporary copy of the fixture root `integrations/specsmd/testdata/models/cli/base/`
(catalogue with placeholder clients `client-a`, `client-b` and 11 stage keys, project and personal layers, six role definitions with the model `model-def`, eight bolts: `alpha`, `rubric-bolt`, `no-block-bolt`, `legacy-planned`, `both-fields`, `unknown-exec`, `done-bolt`, `frozen-bolt`).
Variants of a layer are produced in the temporary copy by text patches. Contract choices fixed by the tests: stderr carries `error: <message>`; `resolve --json` prints the assignment itself (D3); `doctor --json` and `freeze --json` use the shared envelope with `rows`/`warnings` and `bolt`/`file`/`stages`;
doctor rows carry `stage, level, tier, model, effort, flags, notes, error`, and the plain table has one line per row with `tier:<layer>` in the deciding-layer column; `readBoltPin` returns `{ pin, legacy, notes, warnings }` and the note of an ignored executor starts with `ignored: executor <value> (not a model of client`
(the full text with the client name is checked through `resolve`); `readFrozenAssignment(boltDir, boltId)` takes the expected bolt id (the tests call it through a typed alias, so they compile against the current one-argument signature).
The carried findings test the core functions directly and through the CLI; the link failure uses `vi.mock` of `node:fs/promises` with a pass-through `link`. The launcher test checks the `bin` entry, the entry source, mode 755 and runs `bin/aidlc-models` once (it needs the built `dist/bin/aidlc-models.js`).
Performance (D7) is measured in-process: 20 sequential runs, p95 below 500 ms.
All tests fail against the stubs with the sentinel (`NotImplementedError`) or with an assertion.

## Tests

- `integrations/specsmd/src/models/cli/resolve.test.ts` - JSON output, defaulted level, sorted keys property, unknown stage key, layer errors, performance, bolt id, table, exit 3, client option, root discovery, usage, frozen read (resolve-command#AC-1..AC-4, EC-1, EC-2)
- `integrations/specsmd/src/models/cli/doctor.test.ts` - full table, fallback and failed flags, exit codes, warnings, catalogue-only table, client option (doctor-command#AC-1..AC-4, EC-1)
- `integrations/specsmd/src/models/cli/complexity.test.ts` - rubric block and byte-stable remainder, override, refusals, frozen bolt, defaulted block, property (complexity-command#AC-1..AC-4, EC-1)
- `integrations/specsmd/src/models/cli/legacy.test.ts` - legacy executor through resolve, precedence and doctor warning, ignored executor note, no rewrite, help text (legacy-executor-pin#AC-1..AC-3, EC-1)
- `integrations/specsmd/src/models/cli/freeze.test.ts` - frozen file, legacy pin in the file, second freeze and force, failing stage, invalid bolt (freeze-command#AC-1..AC-3)
- `integrations/specsmd/src/models/cli/launcher.test.ts` - `package.json` bin entry, entry source, launcher mode and one run (resolve-command#AC-1, launcher smoke of D7)
- `integrations/specsmd/src/models/resolve/pin.test.ts` - `readBoltPin` (legacy-executor-pin#AC-1, AC-2, EC-1)
- `integrations/specsmd/src/models/resolve/carried-findings.test.ts` - the five findings deferred by the core (carried-findings#AC-1..AC-5)
- `integrations/specsmd/src/models/cli/test-helpers.ts` - fixture roots, capturing runner, probes
- Fixtures: `integrations/specsmd/testdata/models/cli/base/**`

## Stubs

- `integrations/specsmd/src/models/cli/main.ts` - `modelsCliSpec` (name `aidlc-models`, no commands) and `runModelsCli` reject with the sentinel
- `integrations/specsmd/src/models/resolve/pin.ts` - `LEGACY_PIN_SOURCE` (final), types, `readBoltPin` raises the sentinel

## Traceability

The gates read exactly one fenced block with the info string `yaml aidlc-traceability` from this file, so keep a
single block and keep its keys unchanged. Test ids are `<file>::<full test name>`: the vitest full name joins the
describe and test titles with ` > `.

```yaml aidlc-traceability
schema: aidlc-traceability/v1
criteria:
  "resolve-command#AC-1": { tests: ["integrations/specsmd/src/models/cli/resolve.test.ts::resolve command > resolve --json prints one sorted assignment object", "integrations/specsmd/src/models/cli/resolve.test.ts::resolve command > resolve without a bolt uses the defaulted medium level", "integrations/specsmd/src/models/cli/resolve.test.ts::resolve command > resolve output keys are sorted and stable for any stage and bolt (property)", "integrations/specsmd/src/models/cli/resolve.test.ts::resolve command > client option selects the client and the definition fallback applies", "integrations/specsmd/src/models/cli/resolve.test.ts::resolve command > stage that cannot resolve exits 3 and prints no assignment", "integrations/specsmd/src/models/cli/resolve.test.ts::resolve command > command line exposes the four commands and rejects wrong usage", "integrations/specsmd/src/models/cli/resolve.test.ts::resolve command > frozen file is read for the requested bolt", "integrations/specsmd/src/models/cli/launcher.test.ts::aidlc-models launcher > launcher and bin entry run aidlc-models"] }
  "resolve-command#AC-2": { tests: ["integrations/specsmd/src/models/cli/resolve.test.ts::resolve command > unknown stage key exits 5 with close matches"] }
  "resolve-command#AC-3": { tests: ["integrations/specsmd/src/models/cli/resolve.test.ts::resolve command > configuration error in each layer exits 5 naming file and key path", "integrations/specsmd/src/models/cli/resolve.test.ts::resolve command > client outside the catalogue exits 5", "integrations/specsmd/src/models/cli/resolve.test.ts::resolve command > root is found from a nested directory and a missing catalogue exits 5"] }
  "resolve-command#AC-4": { tests: ["integrations/specsmd/src/models/cli/resolve.test.ts::resolve command > twenty resolve runs stay below 500 ms at p95"] }
  "resolve-command#EC-1": { tests: ["integrations/specsmd/src/models/cli/resolve.test.ts::resolve command > missing bolt exits 5"] }
  "resolve-command#EC-2": { tests: ["integrations/specsmd/src/models/cli/resolve.test.ts::resolve command > resolve without --json prints a table", "integrations/specsmd/src/models/cli/resolve.test.ts::resolve command > a note of the assignment is printed as one line in the table"] }
  "doctor-command#AC-1": { tests: ["integrations/specsmd/src/models/cli/doctor.test.ts::doctor command > doctor prints every stage and level with deciding layer", "integrations/specsmd/src/models/cli/doctor.test.ts::doctor command > client option resolves every row for that client"] }
  "doctor-command#AC-2": { tests: ["integrations/specsmd/src/models/cli/doctor.test.ts::doctor command > fallback rows are flagged and exit 0"] }
  "doctor-command#AC-3": { tests: ["integrations/specsmd/src/models/cli/doctor.test.ts::doctor command > unresolvable rows are flagged and exit 3", "integrations/specsmd/src/models/cli/doctor.test.ts::doctor command > configuration error exits 5 without a table"] }
  "doctor-command#AC-4": { tests: ["integrations/specsmd/src/models/cli/doctor.test.ts::doctor command > doctor warns about legacy executor and empty tiers", "integrations/specsmd/src/models/cli/doctor.test.ts::doctor command > doctor warns about stale discovery"] }
  "doctor-command#EC-1": { tests: ["integrations/specsmd/src/models/cli/doctor.test.ts::doctor command > doctor without layers prints the catalogue-only table"] }
  "complexity-command#AC-1": { tests: ["integrations/specsmd/src/models/cli/complexity.test.ts::complexity command > complexity writes the rubric block and keeps the rest of bolt.md", "integrations/specsmd/src/models/cli/complexity.test.ts::complexity command > level equals the rubric for any scores and risk flags (property)"] }
  "complexity-command#AC-2": { tests: ["integrations/specsmd/src/models/cli/complexity.test.ts::complexity command > set with reason stores an override"] }
  "complexity-command#AC-3": { tests: ["integrations/specsmd/src/models/cli/complexity.test.ts::complexity command > set without reason exits 5", "integrations/specsmd/src/models/cli/complexity.test.ts::complexity command > missing bolt and invalid id exit 5"] }
  "complexity-command#AC-4": { tests: ["integrations/specsmd/src/models/cli/complexity.test.ts::complexity command > frozen bolt exits 5 and keeps bolt.md"] }
  "complexity-command#EC-1": { tests: ["integrations/specsmd/src/models/cli/complexity.test.ts::complexity command > bolt without complexity block is defaulted"] }
  "legacy-executor-pin#AC-1": { tests: ["integrations/specsmd/src/models/resolve/pin.test.ts::bolt pin reader > executor is read as a model pin", "integrations/specsmd/src/models/cli/legacy.test.ts::legacy executor pin > resolve uses the legacy executor with provenance pin(legacy)"] }
  "legacy-executor-pin#AC-2": { tests: ["integrations/specsmd/src/models/resolve/pin.test.ts::bolt pin reader > models.pin wins over executor and warns", "integrations/specsmd/src/models/resolve/pin.test.ts::bolt pin reader > models.pin alone and a missing pin give no legacy pin", "integrations/specsmd/src/models/cli/legacy.test.ts::legacy executor pin > models.pin wins over executor and doctor warns"] }
  "legacy-executor-pin#AC-3": { tests: ["integrations/specsmd/src/models/cli/legacy.test.ts::legacy executor pin > completed bolt with executor is never rewritten", "integrations/specsmd/src/models/cli/legacy.test.ts::legacy executor pin > resolve help documents the legacy executor rule"] }
  "legacy-executor-pin#EC-1": { tests: ["integrations/specsmd/src/models/resolve/pin.test.ts::bolt pin reader > unknown executor model is ignored with a note", "integrations/specsmd/src/models/cli/legacy.test.ts::legacy executor pin > executor outside the models of the client is ignored with a note"] }
  "freeze-command#AC-1": { tests: ["integrations/specsmd/src/models/cli/freeze.test.ts::freeze command > freeze writes the assignment of the bolt", "integrations/specsmd/src/models/cli/freeze.test.ts::freeze command > freeze uses the legacy executor pin", "integrations/specsmd/src/models/cli/freeze.test.ts::freeze command > missing bolt and invalid id exit 5"] }
  "freeze-command#AC-2": { tests: ["integrations/specsmd/src/models/cli/freeze.test.ts::freeze command > second freeze exits 5 unless forced"] }
  "freeze-command#AC-3": { tests: ["integrations/specsmd/src/models/cli/freeze.test.ts::freeze command > failing stage exits 3 and writes nothing"] }
  "carried-findings#AC-1": { tests: ["integrations/specsmd/src/models/resolve/carried-findings.test.ts::carried findings of the resolution core > definition path keeps the dropped note"] }
  "carried-findings#AC-2": { tests: ["integrations/specsmd/src/models/resolve/carried-findings.test.ts::carried findings of the resolution core > symlinked models directory or assignment file is refused"] }
  "carried-findings#AC-3": { tests: ["integrations/specsmd/src/models/resolve/carried-findings.test.ts::carried findings of the resolution core > frozen file of another bolt is refused"] }
  "carried-findings#AC-4": { tests: ["integrations/specsmd/src/models/resolve/carried-findings.test.ts::carried findings of the resolution core > null risk is treated as no flags"] }
  "carried-findings#AC-5": { tests: ["integrations/specsmd/src/models/resolve/carried-findings.test.ts::carried findings of the resolution core > non-EEXIST link failure names the target"] }
properties:
  - { ref: "resolve-command#AC-1", test: "integrations/specsmd/src/models/cli/resolve.test.ts::resolve command > resolve output keys are sorted and stable for any stage and bolt (property)" }
  - { ref: "complexity-command#AC-1", test: "integrations/specsmd/src/models/cli/complexity.test.ts::complexity command > level equals the rubric for any scores and risk flags (property)" }
extensions:
  "f-321359990129": { tests: ["integrations/specsmd/src/models/cli/round1-findings.test.ts::round 1 findings of the command line > f-321359990129 freeze refuses an assignment file of another bolt"], epoch: 4 }
  "f-6660349d84c4": { tests: ["integrations/specsmd/src/models/cli/round1-findings.test.ts::round 1 findings of the command line > f-6660349d84c4 doctor prints warnings on stdout at log level error"], epoch: 4 }
  "f-7137f36c4a9d": { tests: ["integrations/specsmd/src/models/cli/round1-findings.test.ts::round 1 findings of the command line > f-7137f36c4a9d doctor warns about both fields on a bolt of any status"], epoch: 4 }
  "f-518524a7410c": { tests: ["integrations/specsmd/src/models/cli/round1-findings.test.ts::round 1 findings of the command line > f-518524a7410c empty executor of a planned bolt gives no legacy warning"], epoch: 4 }
  "f-27279a3f2d89": { tests: ["integrations/specsmd/src/models/cli/round1-findings.test.ts::round 1 findings of the command line > f-27279a3f2d89 unknown risk flag names the option and not the bolt file"], epoch: 4 }
  "f-5c856f621f01": { tests: ["integrations/specsmd/src/models/cli/round1-findings.test.ts::round 1 findings of the command line > f-5c856f621f01 symlinked bolt directory is refused by every command", "integrations/specsmd/src/models/cli/round1-findings.test.ts::round 1 findings of the command line > f-5c856f621f01 symlinked bolt file is refused by every command"], epoch: 4 }
  "f-61bd8069d5a0": { tests: ["integrations/specsmd/src/models/cli/round1-findings.test.ts::round 1 findings of the command line > f-61bd8069d5a0 doctor warns about an unparseable discovered_at"], epoch: 4 }
  "f-d5e5df8c287c": { tests: ["integrations/specsmd/src/models/cli/round1-findings.test.ts::round 1 findings of the command line > f-d5e5df8c287c unknown bolt type in freeze names the bolt file"], epoch: 4 }
  "f-d6cca16db7dd": { tests: ["integrations/specsmd/src/models/cli/round1-findings.test.ts::round 1 findings of the command line > f-d6cca16db7dd unknown bolt type in freeze names the bolt directory file"], epoch: 4 }
  "f-dae8af43b826": { tests: ["integrations/specsmd/src/models/cli/round1-findings.test.ts::round 1 findings of the command line > f-dae8af43b826 models path that is a regular file exits 5 naming the path", "integrations/specsmd/src/models/resolve/freeze-round1-findings.test.ts::freeze round 1 findings > f-dae8af43b826 failing creation of the models directory is a configuration error naming the target", "integrations/specsmd/src/models/resolve/freeze-round1-findings.test.ts::freeze round 1 findings > f-dae8af43b826 the same failure through the command exits 5 and not 1"], epoch: 4 }
  "f-35a98a31cad9": { tests: ["integrations/specsmd/src/models/cli/round1-findings.test.ts::round 1 findings of the command line > f-35a98a31cad9 doctor reports the full deciding layer in JSON and plain output"], epoch: 4 }
```

## Properties

- `resolve-command#AC-1`: for any catalogue stage and any fixture bolt the output keys are sorted at every level and two runs are byte-identical - `integrations/specsmd/src/models/cli/resolve.test.ts::resolve command > resolve output keys are sorted and stable for any stage and bolt (property)`; generator: stage key of the fixture catalogue, optional bolt id of seven fixture bolts
- `complexity-command#AC-1`: for any four scores in 1..3 and any subset of risk flags the written level equals `rubricLevel(score, flags)` and the bytes outside the `models` block are unchanged - `integrations/specsmd/src/models/cli/complexity.test.ts::complexity command > level equals the rubric for any scores and risk flags (property)`; generator: four integers 1..3, subarray of the three flags

## Manual Criteria

None.

## Extensions

None yet.

## Amendments

- Conflict `c-f029d7722e3b` (resolved as test-wrong): `integrations/specsmd/src/models/cli/complexity.test.ts::complexity command > complexity writes the rubric block and keeps the rest of bolt.md` - the expected rationale for score 7 with the flag `public-interface` is now `score 7 (2+1+2+2), risk public-interface -> medium+1` (design section 4 / rubric), previously `-> high`. The level assertion (`high`) is unchanged.
- Conflict `c-ed4f6cacb8d2` (resolved as test-wrong): `integrations/specsmd/src/models/resolve/carried-findings.test.ts::carried findings of the resolution core > frozen file of another bolt is refused` - the final positive check after `freeze --bolt alpha` now resolves `verify.implementer` (a stage of the frozen bolt type) instead of `master.route` and expects `source: frozen`. The mismatched-bolt part is unchanged.

## Extensions

Round 1 repro tests (extra round), finding -> tests, lock epoch 4. `f-35a98a31cad9` is a test-strength finding: its test passes against the current code (not-reproduced, it guards the deciding-layer value). The other tests fail on assertions against the current code.

- `f-321359990129` (epoch 4): freeze --bolt never checks the bolt field of an existing assignment.json - `integrations/specsmd/src/models/cli/round1-findings.test.ts::round 1 findings of the command line > f-321359990129 freeze refuses an assignment file of another bolt`
- `f-6660349d84c4` (epoch 4): doctor warnings are dropped at log level error - `integrations/specsmd/src/models/cli/round1-findings.test.ts::round 1 findings of the command line > f-6660349d84c4 doctor prints warnings on stdout at log level error`
- `f-7137f36c4a9d` (epoch 4): both-fields warning limited to started bolts - `integrations/specsmd/src/models/cli/round1-findings.test.ts::round 1 findings of the command line > f-7137f36c4a9d doctor warns about both fields on a bolt of any status`
- `f-518524a7410c` (epoch 4): empty executor classified as legacy - `integrations/specsmd/src/models/cli/round1-findings.test.ts::round 1 findings of the command line > f-518524a7410c empty executor of a planned bolt gives no legacy warning`
- `f-27279a3f2d89` (epoch 4): invalid --risk value reported as an error in bolt.md - `integrations/specsmd/src/models/cli/round1-findings.test.ts::round 1 findings of the command line > f-27279a3f2d89 unknown risk flag names the option and not the bolt file`
- `f-5c856f621f01` (epoch 4): symbolic links at the bolt directory and bolt.md are followed - `integrations/specsmd/src/models/cli/round1-findings.test.ts::round 1 findings of the command line > f-5c856f621f01 symlinked bolt directory is refused by every command`
- `f-5c856f621f01` (epoch 4): symbolic links at the bolt directory and bolt.md are followed - `integrations/specsmd/src/models/cli/round1-findings.test.ts::round 1 findings of the command line > f-5c856f621f01 symlinked bolt file is refused by every command`
- `f-61bd8069d5a0` (epoch 4): unparseable discovered_at gives no warning - `integrations/specsmd/src/models/cli/round1-findings.test.ts::round 1 findings of the command line > f-61bd8069d5a0 doctor warns about an unparseable discovered_at`
- `f-d5e5df8c287c` (epoch 4): unknown bolt type does not name the bolt file - `integrations/specsmd/src/models/cli/round1-findings.test.ts::round 1 findings of the command line > f-d5e5df8c287c unknown bolt type in freeze names the bolt file`
- `f-d6cca16db7dd` (epoch 4): unknown bolt type does not name the bolt file - `integrations/specsmd/src/models/cli/round1-findings.test.ts::round 1 findings of the command line > f-d6cca16db7dd unknown bolt type in freeze names the bolt directory file`
- `f-dae8af43b826` (epoch 4): freeze write failures escape as raw errors (exit 1) - `integrations/specsmd/src/models/cli/round1-findings.test.ts::round 1 findings of the command line > f-dae8af43b826 models path that is a regular file exits 5 naming the path`
- `f-dae8af43b826` (epoch 4): freeze write failures escape as raw errors (exit 1) - `integrations/specsmd/src/models/resolve/freeze-round1-findings.test.ts::freeze round 1 findings > f-dae8af43b826 failing creation of the models directory is a configuration error naming the target`
- `f-dae8af43b826` (epoch 4): freeze write failures escape as raw errors (exit 1) - `integrations/specsmd/src/models/resolve/freeze-round1-findings.test.ts::freeze round 1 findings > f-dae8af43b826 the same failure through the command exits 5 and not 1`
- `f-35a98a31cad9` (epoch 4): doctor tests observe only the tier part of the deciding layer - `integrations/specsmd/src/models/cli/round1-findings.test.ts::round 1 findings of the command line > f-35a98a31cad9 doctor reports the full deciding layer in JSON and plain output` (not-reproduced)
