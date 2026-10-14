---
intent: gate-test-scan-each
phase: inception
status: context-defined
updated: 2026-10-09T20:09:24Z
---

# System Context: gate-test-scan-each

## Actors

| Actor | Type | Description |
|-------|------|-------------|
| Main session | System | Runs `aidlc-gate lock`, `red`, `green`, `complete-check` |
| Test author | System | Writes parametrised vitest and table-driven Go tests |
| Bolt owner | Human | Reads gate reports and decides on escalations |

## External Systems

| System | Purpose | Direction |
|--------|---------|-----------|
| vitest | `vitest list --json` lists test names without running them; `vitest run --reporter=json` reports results | Inbound |
| go test | `go test -json` reports subtest names of table-driven tests | Inbound |
| File system | `verification/test-lock.json`, `verification/gates/*.json`, `memory-bank/verification.yaml` | Both |

## Data Flows

- Inbound: profile commands (`list`, `test_selected`) from `memory-bank/verification.yaml`, runner JSON output, test
  file contents (static scan).
- Outbound: lock entries with `tests`, `names_source`, `unresolved_titles`; green report with `unreported_tests`.

## Components Touched

- `integrations/specsmd/src/gate/tests/test-scan.ts` (static scanner)
- `integrations/specsmd/src/gate/tests/lock.ts` (snapshot, additive check)
- `integrations/specsmd/src/gate/tests/green.ts` (stability step)
- `integrations/specsmd/src/gate/tests/config.ts`, `src/schema/verification-config.schema.json` (profile `list`)
- `integrations/specsmd/src/schema/test-lock.schema.json`, `gate-report.schema.json`
- `memory-bank/verification.yaml`, `docs/{en,ru}/verification/`
