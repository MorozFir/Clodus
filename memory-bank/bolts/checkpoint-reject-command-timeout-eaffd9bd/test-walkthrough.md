---
stage: test
bolt: checkpoint-reject-command-timeout-eaffd9bd
created: 2026-10-09T14:58:05Z
---

## Test Walkthrough: checkpoint-reject

### Tests

- `integrations/specsmd/src/gate/tests/command-timeout.test.ts` (17 tests): default 120000 (AC-6); project value;
  bolt over project (AC-3); environment over bolt and project (AC-2, AC-3); empty environment ignored; invalid project
  values `0`, `-1`, `1.5`, `"x"`, `true` and an invalid bolt value name the key (AC-5); `timeouts` not a mapping;
  invalid environment values `abc`, `-1`, `0`, `1.5`, `1e3` name the variable (AC-5).
- `integrations/specsmd/src/gate/loop/command-timeout-gates.test.ts` (7 tests, fixture repository, test command
  delayed by 1 s): green fails with `test command timed out` at 200 ms and passes at 5000 ms (AC-1); red classifies
  the planned test as `timeout` at 200 ms (AC-1); environment 200 wins over project 5000 (AC-2); bolt 200 wins over
  project 5000 (AC-3); a key added after `init` applies and the snapshot never contains `timeouts` (AC-4); value 0
  exits 5 naming the key, writes no green report, phase stays `implementing` (AC-5); no key keeps the default (AC-6).

### Results

| Check | Result |
|-------|--------|
| New tests | 24 passed |
| Full suite (`npx vitest run`) | 2073 passed, 109 s |
| typecheck, eslint `--max-warnings 0`, prettier | clean |
| `aidlc-sync verify` | OK, drift 0 |

### Acceptance Criteria

- [x] AC-1 .. AC-6: automated tests above
- [x] AC-7: `memory-bank/verification.yaml` sets `timeouts.command_ms: 600000` with an EN/RU comment;
      `docs/en/verification/configuration.md` and `docs/ru/verification/configuration.md` section 3.7 (review)

### Notes

- New test files cannot be merged into the work branch of `checkpoint-reject-gate-eaffd9bd` while its loop runs: the
  tamper check fails on test files absent from the lock (`lock.ts` `checkTamper`, `added`). Its last green attempt
  runs the gate built from `fix/gate-checkpoint-reject` after this bolt is integrated, with
  `AIDLC_GATE_COMMAND_TIMEOUT_MS`, against its unchanged work tree.
