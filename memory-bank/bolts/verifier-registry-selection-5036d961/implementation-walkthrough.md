---
stage: implement
bolt: verifier-registry-selection-5036d961
created: 2026-12-15T12:00:00Z
---

## Implementation Walkthrough: verifier-registry

### Summary

The fixed verifier role list is replaced by a registry: the three built-in roles plus custom entries of `memory-bank/verification.yaml`. A bolt selects its roles at `init`; the selection is snapshotted in the loop state and drives `expect`, `ingest` and `status`. The hook, ledger, schemas, model catalogue and run capture accept registered custom roles, and `aidlc-gate verifier check` verifies one registered verifier.

### Structure Overview

The registry is one pure module (`gate/verifiers/registry.ts`) used by the config loader, the loop commands, the hook, the catalogue and the capture. Schema-level checks accept any kebab-case role id; membership in the registry is enforced where the registry is known (config validation, `init` selection, `expect`, `ingest`, `verifier check`). Without the new keys the config yields the three built-in roles and `required_roles: [security]`, and a snapshot without `verifiers` runs with the three built-ins.

### Completed Work

- [x] `integrations/specsmd/src/gate/verifiers/registry.ts` - built-in roles, custom entry validation, canonical role order, selection rules, registry reader and the readiness check of one verifier.
- [x] `integrations/specsmd/src/gate/tests/config.ts`, `types.ts` - keys `verifiers`, `default_roles`, `required_roles`; bolt override key `roles`; selection resolved into `EffectiveConfig.verifiers` and restored from snapshots.
- [x] `integrations/specsmd/src/gate/ledger/types.ts`, `validate.ts`, `shape.ts`, `ledger.ts`, `fingerprint.ts`, `render.ts` - role and reporter ids become kebab-case strings; one comparator orders reporters and round roles; the shape checker accepts extra keys by pattern.
- [x] `integrations/specsmd/src/gate/loop/commands-rounds.ts`, `commands-lifecycle.ts`, `gate-cli.ts`, `state.ts`, `types.ts` - `expect` and `ingest` use the selected roles; `init` and `status` report them; pending output roles accept custom ids.
- [x] `integrations/specsmd/src/gate/loop/commands-verifier.ts` - `aidlc-gate verifier check --id <id>`.
- [x] `integrations/specsmd/src/hook/types.ts`, `active.ts`, `pre-tool-use.ts`, `worker-profile.ts`, `subagent-stop.ts` - read-only role of an agent type resolved from the registry snapshot of the active bolt.
- [x] `integrations/specsmd/src/models/catalog/catalogue.ts`, `coverage.ts`, `models/runs/capture.ts` - stage `verify.<id>` (tier standard) per custom verifier, coverage mapping and run capture stage.
- [x] `integrations/specsmd/src/schema/findings.schema.json`, `ledger.schema.json`, `loop-state.schema.json`, `verification-config.schema.json` - role patterns and the new config keys.
- [x] `.specsmd/aidlc/templates/construction/bolt-types/tdd-verified-construction-bolt.md`, `memory-bank/verification.yaml` - verify stage text follows the selected roles; documented keys and defaults.

### Key Decisions

- **Registry check at the command level, pattern check at the schema level**: the JSON and shape schemas cannot know the project registry, so they validate the id form only.
- **Selection resolved inside `resolveEffectiveConfig`**: a refused selection fails before `init` writes anything and the snapshot carries the result (AC-4 of verifier-selection).
- **Custom stages added when the catalogue is loaded**: one change makes resolve, `model-selection.yaml` overrides, freeze and coverage see `verify.<id>` without touching the shipped catalogue file.
- **Hook roles from the state snapshot, not the project file**: a running bolt keeps the registry it started with.
- **Allowed tools of a verifier agent**: `Read`, `Grep`, `Glob`, `Bash`, `Write` (the tools of the built-in verifiers; `Bash` is restricted by the verifier protocol).

### Deviations from Plan

None.

### Dependencies Added

None.

### Developer Notes

- A custom role gets no role-specific report rules (no `ac_verdicts`, CWE or repro requirement); only the common report shape applies.
- The `verifiers_per_bolt` limit is applied by the coordinator over the selected roles; the gate itself does not start roles.
- Skill `aidlc-verifier-create` and the bilingual documentation belong to bolt `verifier-registry-create-skill-5036d961`.
