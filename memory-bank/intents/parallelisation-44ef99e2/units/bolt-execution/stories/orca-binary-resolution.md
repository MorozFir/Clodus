---
id: orca-binary-resolution
unit: bolt-execution
intent: parallelisation-44ef99e2
status: complete
priority: must
created: 2026-10-19T18:15:00.000Z
assigned_bolt: bolt-execution-runner-44ef99e2
implemented: true
---

# Story: orca-binary-resolution

## User Story

**As a** developer on Linux
**I want** every Orca call of the toolkit to use the Orca binary resolved by the orchestration rule
**So that** a probe or a worker start never runs the GNOME Orca screen reader and never targets the wrong Orca build

## Acceptance Criteria

- [ ] **Given** `ORCA_CLI_COMMAND` set to a non-empty value, **When** the binary is resolved, **Then** the result is that
  value, whatever the other variables are
- [ ] **Given** `ORCA_CLI_COMMAND` unset and `ORCA_DEV_REPO_ROOT` set, **When** the binary is resolved, **Then** the
  result is `orca-dev`
- [ ] **Given** Linux, neither variable set, and no Orca-terminal marker in the environment (the variable confirmed in
  `evidence/orca-binary.md`), **When** the binary is resolved, **Then** the result is `orca-ide`; with the marker set
  the result is `orca`; on a non-Linux platform without the variables the result is `orca`
- [ ] **Given** a test `PATH` containing a fake executable named `orca` that writes a marker file, and an environment
  without `ORCA_*` variables on Linux, **When** `probeOrca` and `aidlc-run start --backend orca --dry-run` run, **Then**
  the marker file is not created and `launch.argv[0]` is `orca-ide`
- [ ] **Given** the resolved binary is missing from `PATH`, **When** the probe runs, **Then** it returns unreachable with
  the note `orca unreachable: <binary> not found` and no other binary is tried
- [ ] **Given** the source tree `integrations/specsmd/src`, **When** a test scans production files (not `*.test.ts`)
  for a string literal `"orca"` used as `argv[0]` of `exec` or of a launch array, **Then** none remains; every call
  takes the binary from the single resolver function

## Technical Notes

- Rule source: `~/.agents/skills/orchestration/SKILL.md:28-41`; record the rule in the resolver's docstring (bilingual
  EN/RU per CLAUDE.md section 5).
- Bare `orca` today: `integrations/specsmd/src/models/delegate/executor.ts:101` (`orca status --json`), `:109-114`
  (`orca worktree current --json`), `integrations/specsmd/src/models/delegate/orca.ts:36` (worker argv),
  `src/models/runs/orca.ts:91-93` (`orca orchestration worker-show` for `--orca-dispatch` usage),
  `src/git/worktree/orca-client.ts:111` (Orca worktree provider of `aidlc-git`). All of them move to the resolver.
- Resolver input is `env` and `platform` (injected, `process.platform` by default) so tests do not depend on the host.
- If `evidence/orca-binary.md` shows that `ORCA_CLI_COMMAND` can hold arguments, the resolver returns an argv prefix
  (array) instead of a single word; decide at the plan stage.

## Dependencies

### Requires
- orca-backend-capabilities

### Enables
- backend-selection
- bolt-runner-contract
- loop-state-resume (cleanup of Orca workers)
- human-interface: orca-question-bridge

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| `ORCA_CLI_COMMAND` set to an empty string | Treated as unset |
| `ORCA_CLI_COMMAND` with surrounding whitespace | Trimmed |
| Resolved binary exists but exits non-zero | Probe unreachable with the exit status; no fall-through |
| Running inside an Orca terminal on Linux | `orca` is used (marker present) |
| WSL session | `ORCA_CLI_COMMAND` exported by Orca is used |

## Out of Scope

- Installing or locating Orca builds
- Commands of `aidlc-git` that do not call Orca
