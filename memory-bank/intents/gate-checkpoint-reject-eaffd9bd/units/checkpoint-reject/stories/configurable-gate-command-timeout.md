---
id: configurable-gate-command-timeout
unit: checkpoint-reject
intent: gate-checkpoint-reject-eaffd9bd
status: complete
priority: must
created: 2026-10-09T13:37:47.000Z
assigned_bolt: checkpoint-reject-command-timeout-eaffd9bd
implemented: true
---

# Story: configurable-gate-command-timeout

## User Story

**As a** bolt owner on a loaded machine
**I want** the command timeout of the red and green gates to be configurable
**So that** a passing suite that runs longer than 120 s does not fail the gate

## Acceptance Criteria

- [ ] **Given** `timeouts.command_ms: 200` in `memory-bank/verification.yaml` and a profile command that sleeps 1 s, **When** `red` or `green` runs that step, **Then** the step fails as timed out; with `timeouts.command_ms: 5000` the same step passes
- [ ] **Given** `timeouts.command_ms: 5000` in the project file and `AIDLC_GATE_COMMAND_TIMEOUT_MS=200`, **When** a gate runs the sleeping step, **Then** the environment value applies (timed out)
- [ ] **Given** `verification: { timeouts: { command_ms: 200 } }` in `bolt.md` and `5000` in the project file, **When** a gate runs the sleeping step, **Then** the bolt value applies; the environment value still wins over it
- [ ] **Given** a loop initialized before `timeouts.command_ms` was added to the project file, **When** the next `green` runs, **Then** the new value applies, and `verification/state.json` config snapshot does not contain `timeouts`
- [ ] **Given** `timeouts.command_ms` of `0`, `-1`, `1.5` or `"x"`, or `AIDLC_GATE_COMMAND_TIMEOUT_MS=abc`, **When** a gate runs, **Then** exit 5 naming `timeouts.command_ms` or `AIDLC_GATE_COMMAND_TIMEOUT_MS`; no step runs
- [ ] **Given** no key and no variable, **When** a gate runs, **Then** steps use 120000 ms (current behavior)
- [ ] **Given** the repository, **When** this bolt completes, **Then** `memory-bank/verification.yaml` sets `timeouts.command_ms: 600000` with a bilingual comment, and `docs/en/verification/configuration.md` and `docs/ru/verification/configuration.md` describe the key, the variable and the precedence with identical content

## Requirements

- FR-6

## Technical Notes

- `runRedGate` and `runGreenGate` already accept `timeoutMs`; `src/gate/loop/commands-gates.ts` passes none today.
- Validation and loading next to `src/gate/tests/config.ts`; not included in `snapshotConfig`.

## Dependencies

### Requires
- None

### Enables
- reject-tests-checkpoint
