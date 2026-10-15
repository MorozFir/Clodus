---
stage: test
bolt: model-delegation-aidlc-wiring
created: 2026-10-15T22:33:00Z
---

## Test Report: model-delegation

### Summary

- **Tests**: 4392/4393 passed, 1 skipped (pre-existing), 0 failed - `npm run check` in `integrations/specsmd` under
  the gate lock (typecheck, lint, format check, full vitest with coverage), 297 test files
- **Coverage**: 94.24% lines and statements, 89.43% branches, 99.29% functions (thresholds 80/80/75/80)
- **Sync**: `aidlc-sync verify` OK (6 patches including `model-selection`, drift 0); `aidlc-sync doctor` OK
- **Rules**: `aidlc-models doctor` exit 0 on the repository, no warnings, every built-in stage resolves at every level

### Test Files

- [x] `integrations/specsmd/test/model-selection-wiring.test.ts` - 22 tests over the patched flow files: complexity
  step, Checkpoint 3 override, `models` block of the template, replan step, freeze in step 6 before stage work,
  delegate then record in step 7, checkpoints in the main session, stop on non-zero exit, summary before
  `bolt-complete.cjs`, role models section and references, role definitions with bilingual fallback comments, role
  models at `medium` equal to the definitions (doctor in an isolated copy of the configuration), session model
  recommendations, model discovery step, `model-setup` skill, master skill table and personal offer, patch and
  overlay entries of `UPSTREAM.yaml`, `Agent` matcher, project rules (discovery age, security constraint, prices for
  every discovered model), doctor exit 0, and every `aidlc-models` call uses a designed command and the options of the
  registered commands
- [x] `integrations/specsmd/src/models/discover/option-ids.test.ts` - candidate ids starting with `-` are rejected in
  list output (line and JSON forms) and candidate files; ids with an inner dash are kept (`f-8e6efecf638c`)
- [x] `integrations/specsmd/test/e2e/settings.test.ts` - updated expectation: matcher includes `Agent`
- [x] `integrations/specsmd/src/models/catalog/coverage.test.ts` - unchanged; passes with `model-setup` as a skill
  without a stage
- [x] `integrations/specsmd/src/models/cli/discover-round1-findings.test.ts`,
  `integrations/specsmd/src/models/cli/discover.test.ts` - property generators and expectations adjusted for the
  rejection of dash-leading ids
- [x] Existing suites `test/vendored-git-wiring-*.test.ts`, `src/vendor/**`, `src/models/catalog/overlay.test.ts` -
  unchanged; pass with the new patch (step headings and `aidlc-git` calls of `bolt-start.md` preserved)

### Acceptance Criteria Validation

- ✅ **bolt-plan-complexity-step#AC-1**: step 8 runs `aidlc-models complexity --bolt <id> [--risk ...]`; summary shows the level (wiring test)
- ✅ **bolt-plan-complexity-step#AC-2**: Checkpoint 3 lists level and rationale and offers `--set <level> --reason` (wiring test)
- ✅ **bolt-plan-complexity-step#AC-3**: `bolt-template.md` frontmatter has the `models` block (wiring test parses it)
- ✅ **bolt-plan-complexity-step#EC-1**: `bolt-replan.md` runs the step for appended and split bolts (wiring test)
- ✅ **construction-stage-delegation#AC-1**: `aidlc-models freeze --bolt` in step 6, before stage work (wiring test)
- ✅ **construction-stage-delegation#AC-2**: step 7 calls `delegate`, runs the returned executor, then `record` (wiring test)
- ✅ **construction-stage-delegation#AC-3**: checkpoints stay in the main session (wiring test)
- ✅ **construction-stage-delegation#EC-1**: non-zero exit stops the bolt, no fallback (wiring test)
- ✅ **verification-loop-role-models#AC-1**: every role spawn passes `model`/`effort` from `resolve` (frozen assignment first) (wiring test)
- ✅ **verification-loop-role-models#AC-2**: `model:` kept with a fallback comment; equals the catalogue at `medium` with the discovered profile (wiring test, doctor)
- ✅ **verification-loop-role-models#AC-3**: run record per role run: subagent stop hook, `record --orca-dispatch` for Orca (wiring test on the text; the hook capture itself belongs to `model-delegation-run-records`)
- ✅ **verification-loop-role-models#EC-1**: roles stay subagents unless personal `executor: orca` (wiring test)
- ✅ **session-model-recommendation#AC-1**: master, inception and operations agents run `resolve` for their stage (wiring test)
- ✅ **session-model-recommendation#AC-2**: one-line warning on failure, work continues (wiring test)
- ✅ **session-model-recommendation#EC-1**: unknown session model -> recommendation without comparison (wiring test)
- ✅ **init-model-discovery-step#AC-1**: `project-init.md` step 8 (clients, candidate file from current documentation, confirmation, optional probe, `discover`) (wiring test)
- ✅ **init-model-discovery-step#AC-2**: `model-setup` in the master skill table runs the same step and updates `clients.<id>` (wiring test; real run in this bolt)
- ✅ **init-model-discovery-step#AC-3**: personal discovery offered once without `model-selection.local.yaml` (wiring test; minimal personal file validated with doctor exit 0)
- ✅ **init-model-discovery-step#AC-4**: `aidlc-sync verify` passes with the new overlay skill
- ✅ **init-model-discovery-step#EC-1**: offline machine -> candidate file entered by hand (`source: manual`) (wiring test)
- ✅ **project-model-rules-wiring#AC-1**: `memory-bank/model-selection.yaml` validates; doctor exit 0, every built-in stage resolves
- ✅ **project-model-rules-wiring#AC-2**: `PreToolUse` matcher includes `Agent` (wiring test, e2e settings test); also `subagent-model-guard-hook#AC-4`
- ✅ **project-model-rules-wiring#AC-3**: `aidlc-sync verify` passes with the new patch and overlay
- ✅ **Carried f-8e6efecf638c**: closed with `option-ids.test.ts`
- ✅ **Carried f-46262292a8bd**: settled without a code change (decision D5), pending coordinator confirmation

### Issues Found

- `format:check` failed on `integrations/specsmd/src/models/delegate/test-helpers.ts` (formatting left by the merged
  bolt `model-delegation-executors`); fixed by prettier in a separate `style` commit.
- The rejection of dash-leading candidate ids made two existing property tests of discovery assume the old rule (one
  failed with counterexample `-/`, one could fail randomly); both generators/expectations were narrowed.

### Notes

- `aidlc-models record`, `summary` and `report` are not registered in this branch yet (bolt
  `model-delegation-run-records`); the wiring test checks their names against the designed command set and checks
  their options automatically once they are registered. Re-run the wiring test after the merge.
- This bolt started before the wiring existed, so it has no frozen assignment and no run records; the model summary
  step of `bolt-start` is not applicable to it.
- Discovery probes ran four real one-turn calls (one per alias), all `ok`.

### Checkpoint

- Test report approved 2026-10-15T22:35:00Z by Egor Morozov (delegated, recommended option); bolt completion follows.
