---
id: hook-root-anchoring
unit: verification-gates
intent: verification-agents
status: complete
priority: must
created: 2026-10-08T12:25:00.000Z
assigned_bolt: verification-gates-review-fixes
implemented: true
---

# Story: hook-root-anchoring

## User Story

**As a** bolt owner
**I want** `aidlc-hook` and its launcher to resolve the work tree root so that a repository created inside the work tree does not move the root
**So that** guards for tests and loop files keep applying when the working directory is inside a nested `.git`

## Acceptance Criteria

- [ ] **Given** `repo/sub/.git` and an active bolt in `repo`, **When** a `Write` to `../src/a.test.ts` with `cwd: <repo>/sub` is checked in phase `implementing`, **Then** deny
- [ ] **Given** the same layout, **When** `Write ../memory-bank/bolts/<bolt>/verification/state.json` or `echo 1 > ../src/a.test.ts` is checked, **Then** deny
- [ ] **Given** `CLAUDE_PROJECT_DIR` is set and `cwd` lies inside it, **When** the root is resolved, **Then** the root is not above `CLAUDE_PROJECT_DIR` and is the outermost directory between the nearest `.git` and `CLAUDE_PROJECT_DIR` that holds `memory-bank/bolts/*/verification/state.json`
- [ ] **Given** `CLAUDE_PROJECT_DIR` is unset or `cwd` is outside it (linked work tree), **When** the root is resolved, **Then** the root is the outermost ancestor of the nearest `.git` that holds `memory-bank/bolts/*/verification/state.json`, else the nearest `.git`
- [ ] **Given** a nested repository in `repo/scratch` and the launcher `bin/aidlc-hook` started in `repo/scratch`, **When** an active bolt exists in `repo` and the build is missing, **Then** the fail-closed rule of design 6.5 looks for state in `repo`, not in `scratch`

## Technical Notes

- Origin: final review of the intent, round 1, finding F3 f-8f8211b6cded. Each criterion is a failing test written before the fix.

## Dependencies

### Requires
- none

### Enables
- none

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| linked work tree with its own state elsewhere (design 6.1) | the rules of that work tree apply (existing behavior) |
| no state file anywhere | the nearest `.git` is returned, hooks stay inert |
| `cwd` through a symlink | the real path is used for the climb |
| `CLAUDE_PROJECT_DIR` that does not exist | ignored |

## Out of Scope

- Changes to `integrations/specsmd/src/gate/ledger/validate.ts` and `findings.schema.json`
