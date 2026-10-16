---
stage: implement
bolt: checkpoint-reject-command-timeout-eaffd9bd
created: 2026-10-09T14:49:56Z
---

## Implementation Walkthrough: checkpoint-reject

### Summary

The red and green gates now take their command step timeout from `resolveCommandTimeout`, resolved at every gate run
from the environment, the bolt override, the project file or the built-in 120000 ms.

### Structure Overview

- `integrations/specsmd/src/gate/tests/command-timeout.ts` (new): `resolveCommandTimeout`, `COMMAND_TIMEOUT_ENV`,
  `DEFAULT_COMMAND_TIMEOUT_MS`.
- `integrations/specsmd/src/gate/tests/config.ts`: `timeouts` accepted as a top-level key and as a bolt override key;
  it is not part of the validated sections, so `snapshotConfig` never contains it.
- `integrations/specsmd/src/gate/loop/commands-gates.ts`: `commandTimeout(ctx, cmd)`; `runRed` and `runGreen` pass
  `timeoutMs` to `runRedGate` / `runGreenGate` (which already forwarded it to every step, including stability,
  coverage and mutation).
- `memory-bank/verification.yaml`: `timeouts.command_ms: 600000` with an EN/RU comment.
- `docs/en/verification/configuration.md`, `docs/ru/verification/configuration.md`: key in 3.1 and section 4, new
  section 3.7 with the precedence table.

### Completed Work

- Precedence: `AIDLC_GATE_COMMAND_TIMEOUT_MS` > `verification.timeouts.command_ms` (bolt.md) > `timeouts.command_ms`
  (project) > 120000.
- Validation: a value that is not a positive safe integer (`0`, `-1`, `1.5`, a string, a non-digit environment value)
  raises `ConfigError` (exit 5) naming the key or variable; `timeouts` that is not a mapping is also rejected.
- A missing project file yields no value here; the existing loader still reports the missing file for the gate.

### Key Decisions

- The timeout is read live, not snapshotted (approved at the plan checkpoint), so the escalated loop of
  `checkpoint-reject-gate-eaffd9bd` uses it on its last green attempt.
- Validation lives in `command-timeout.ts`; `config.ts` only stops rejecting the key, which keeps the snapshot format
  unchanged.

### Deviations from Plan

- None. Typecheck and eslint (`--max-warnings 0`) are clean; `config.test.ts` and `commands-gates.test.ts` pass
  (67 tests). The new tests are written in stage 3.
