---
id: upstream-script-dependencies
unit: node-toolchain
intent: verification-agents
status: complete
priority: must
created: 2026-10-05T13:50:00.000Z
assigned_bolt: node-toolchain-scaffold
implemented: true
---

# Story: upstream-script-dependencies

## User Story

**As a** construction session running the upstream completion gate
**I want** `fs-extra` and `js-yaml` resolvable from `.specsmd/aidlc/scripts/`
**So that** `bolt-complete.cjs`, `artifact-validator.cjs` and `status-integrity.cjs` run instead of failing with `Cannot find module`

## Acceptance Criteria

- [ ] **Given** `npm ci` at the root, **When** `node .specsmd/aidlc/scripts/status-integrity.cjs` runs, **Then** it executes its checks and exits 0 or 1 by its own logic, never with a module resolution error
- [ ] **Given** the root `package.json`, **When** it is inspected, **Then** `fs-extra` and `js-yaml` are declared in `dependencies` with the version ranges of upstream `specsmd@0.1.74` `src/package.json`
- [ ] **Given** a temporary fixture memory-bank with one planned bolt, **When** `bolt-complete.cjs <bolt-id>` runs from the fixture root using the repository `node_modules`, **Then** the bolt becomes `complete` (smoke test in vitest)

## Technical Notes

- No edit of upstream script files (design D3, D6).
- Smoke test lives in `integrations/specsmd/src/shared/upstream-scripts.test.ts` and runs the scripts with `NODE_PATH` unset.

## Dependencies

### Requires
- workspace-scaffold

### Enables
- sync-doctor-checks
- complete-check-gate

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| `node_modules` absent | scripts fail as before; `aidlc-sync doctor` reports the missing dependency (sync-doctor-checks) |
| Upstream upgrade changes script dependencies | manifest `requirements.script_dependencies` updated by the upgrade review; doctor flags unresolved ones |
| Hoisting disabled by future npm config | dependencies are direct root dependencies, so resolution does not depend on hoisting |

## Out of Scope

- Fixing upstream script bugs (`--last-stage`)
