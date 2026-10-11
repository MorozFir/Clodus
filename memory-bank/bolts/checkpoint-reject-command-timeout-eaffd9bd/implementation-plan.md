---
stage: plan
bolt: checkpoint-reject-command-timeout-eaffd9bd
created: 2026-10-09T13:38:02Z
---

## Implementation Plan: checkpoint-reject

### Objective

Make the command timeout of `aidlc-gate red` and `aidlc-gate green` configurable (FR-6, story
`configurable-gate-command-timeout`), so that a passing suite slower than 120 s does not fail the gate.

### Deliverables

- `integrations/specsmd/src/gate/tests/command-timeout.ts`: `resolveCommandTimeout({ root, boltFile, env })` returns
  the timeout in milliseconds from, in order, `AIDLC_GATE_COMMAND_TIMEOUT_MS`, `verification.timeouts.command_ms` of
  `bolt.md`, `timeouts.command_ms` of `memory-bank/verification.yaml`, default 120000; throws `ConfigError` (exit 5)
  naming the key or variable for a value that is not a positive integer.
- `integrations/specsmd/src/gate/tests/config.ts`: `timeouts` accepted as a known top-level key and as a bolt override
  key, validated, and excluded from `snapshotConfig`. (Added to the owned paths at CP.)
- `integrations/specsmd/src/gate/loop/commands-gates.ts`: `runRed` and `runGreen` pass `timeoutMs` to
  `runRedGate` / `runGreenGate`, resolved at each run.
- Tests: `src/gate/tests/command-timeout.test.ts` (resolution, precedence, validation) and
  `src/gate/loop/command-timeout-gates.test.ts` (a sleeping profile command times out at 200 ms and passes at 5000 ms;
  a loop initialized before the key uses it; the snapshot has no `timeouts`).
- `memory-bank/verification.yaml`: `timeouts: { command_ms: 600000 }` with an EN/RU comment.
- `docs/en/verification/configuration.md`, `docs/ru/verification/configuration.md`: key, variable, precedence.

### Dependencies

- None. `checkpoint-reject-gate-eaffd9bd` (awaiting-human after two green timeouts) depends on this bolt: after this
  bolt is integrated into `fix/gate-checkpoint-reject`, the topic is merged into its work branch and its last green
  attempt runs with the new timeout.

### Technical Approach

- The timeout is an execution environment setting, not a verification rule: it is read at every gate run and never
  snapshotted, so running loops pick it up (a deliberate exception to "config is snapshotted at init").
- Reuse the frontmatter reader and YAML parser already used by `loadEffectiveConfig`; argv-only subprocesses unchanged.
- Bilingual EN/RU comments per `CLAUDE.md`.

### Acceptance Criteria

- [ ] configurable-gate-command-timeout AC-1..AC-7 (story file) pass as automated tests (AC-7 checked by review of the
      committed files)
- [ ] Full suite, typecheck, eslint (`--max-warnings 0`) and prettier pass
