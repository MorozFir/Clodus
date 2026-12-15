---
stage: plan
bolt: verifier-registry-selection-5036d961
created: 2026-12-15T11:00:00Z
---

## Implementation Plan: verifier-registry

### Objective
Replace the fixed verifier role list (`security`, `functional`, `edge-case`) of the gate, ledger, schemas, hook and model catalogue with a registry: built-in roles plus custom entries of `memory-bank/verification.yaml`; select the roles of a bolt (`verification.roles`) with `default_roles` and `required_roles`; add `aidlc-gate verifier check`.

### Deliverables
- `gate/verifiers/registry.ts`: built-in roles with their agent types, custom entry type and validation (kebab-case, unique, no built-in or reserved id, `agent` and `description` strings), role ordering (built-ins first, custom ids alphabetical), `selectRoles` (default, required, unregistered, empty), `readCustomVerifiers(root)` for consumers outside the gate, `checkVerifier` for the `verifier check` command.
- `gate/tests/config.ts`, `gate/tests/types.ts`, `schema/verification-config.schema.json`: keys `verifiers`, `default_roles`, `required_roles`; bolt override key `roles`; effective config and snapshot carry `verifiers: { custom, roles }` (absent in a legacy snapshot means the three built-ins).
- `gate/ledger/*`, `schema/findings.schema.json`, `schema/ledger.schema.json`, `schema/loop-state.schema.json`: `Role` becomes a kebab-case string; built-in list stays as `BUILTIN_ROLES`; reporter and round-role ordering through one comparator.
- `gate/loop/*`: `expect` and `ingest` take the roles of the snapshot instead of the fixed list; `status` lists the selected roles; command `verifier check --id <id>`.
- `hook/*`: read-only role of an agent type resolved from the registry snapshot of the active bolt (same rules and single output path as built-ins).
- `models/catalog/*`, `models/runs/capture.ts`: stage `verify.<id>` with default `{ tier: standard }` added to the loaded catalogue per custom entry; coverage check and run capture map the custom agent to that stage.
- `.specsmd/aidlc/templates/construction/bolt-types/tdd-verified-construction-bolt.md`, `memory-bank/verification.yaml`: text of the verify stage follows the selected roles; commented `verifiers`, `default_roles`, `required_roles` keys.
- Unit tests for each acceptance criterion.

### Dependencies
- `free-routing-fallback-5036d961` (complete): no overlapping files in `src/models/**` remain open.
- Existing `loadVerificationConfig`, `resolveEffectiveConfig`, `discoverActive`, `loadBuiltinCatalogue`.

### Technical Approach
- Schema checks accept any kebab-case role id; membership in the registry is enforced where the registry is known: `init` (selection), `expect` and `ingest` (state snapshot), `verifier check`.
- Selection is resolved in `resolveEffectiveConfig` so a refusal happens before any state write (`init` loads the config first); the result is stored in `state.config.verifiers`, so later edits of `bolt.md` or the project config do not touch a running loop.
- Without `verifiers`, `default_roles` and `required_roles` keys the config yields the three built-ins and `[security]`; gate, ledger and resolve behaviour is unchanged.
- Hook: `roleOfAgentType` keeps the built-in table; a second lookup over the `verifiers.custom` of active bolt snapshots covers custom agents. Output path rule `round-<n>/<role>.json` already generalises.
- Catalogue: `loadBuiltinCatalogue(root)` appends `verify.<id>: { tier: standard }` for each custom entry of `<root>/memory-bank/verification.yaml`, so `model-selection.yaml` overrides and resolution work unchanged.
- `verifier check`: registry entry present, `.claude/agents/<agent>.md` exists, stage `verify.<id>` exists, frontmatter `tools` contains only `Read`, `Grep`, `Glob`, `Bash`, `Write`; exit code 1 (`ConditionError`) naming the missing item.

### Acceptance Criteria
- [ ] custom-verifier-registry AC-1..AC-6
- [ ] verifier-selection AC-1..AC-5
- [ ] Typecheck, lint, prettier and the affected tests pass; one full run at the end of the bolt.
