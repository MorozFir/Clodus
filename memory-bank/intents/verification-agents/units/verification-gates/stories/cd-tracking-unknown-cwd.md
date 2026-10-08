---
id: cd-tracking-unknown-cwd
unit: verification-gates
intent: verification-agents
status: complete
priority: must
created: 2026-10-08T12:25:00.000Z
assigned_bolt: verification-gates-review-fixes
implemented: true
---

# Story: cd-tracking-unknown-cwd

## User Story

**As a** bolt owner
**I want** the Bash guard to skip option flags of `cd` and to treat the working directory as unknown after a non-static `cd`
**So that** a relative path after `cd -P <dir>` or `cd "$PWD/<dir>"` cannot reach a guarded file unnoticed

## Acceptance Criteria

- [ ] **Given** phase `verifying` and an active bolt, **When** `cd -P memory-bank/bolts/<bolt>/verification && echo x > state.json` is checked, **Then** deny
- [ ] **Given** the same state, **When** `cd "$PWD/memory-bank/bolts/<bolt>/verification" && echo x > state.json` is checked, **Then** deny
- [ ] **Given** a `cd` whose target is not static (`$VAR`, command substitution, `~`, `-`, no argument, glob) and a later write to a relative path, **When** the path could name a guarded file in some directory of the work tree, **Then** deny
- [ ] **Given** a `cd` whose target is static, **When** a later relative write is checked, **Then** the tracked directory is used, with the flags `-P`, `-L`, `-e`, `-@` and `--` skipped
- [ ] **Given** a relative write to an unguarded name after a non-static `cd`, **When** it is checked, **Then** allow

## Technical Notes

- Origin: final review of the intent, round 1, finding F5 f-4d682fce96b6. Each criterion is a failing test written before the fix.

## Dependencies

### Requires
- none

### Enables
- none

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| `pushd` and `popd` | handled like `cd` |
| absolute write target after a non-static `cd` | checked as usual |
| `cd` to a directory outside the work tree | relative writes there are not guarded |
| `cd` inside a subshell or a pipeline | best effort as before |

## Out of Scope

- Changes to `integrations/specsmd/src/gate/ledger/validate.ts` and `findings.schema.json`
