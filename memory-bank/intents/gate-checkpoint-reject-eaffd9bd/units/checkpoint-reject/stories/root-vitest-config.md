---
id: root-vitest-config
unit: checkpoint-reject
intent: gate-checkpoint-reject-eaffd9bd
status: complete
priority: must
created: 2026-10-09T20:02:08.000Z
assigned_bolt: checkpoint-reject-vitest-root-eaffd9bd
implemented: true
---

# Story: root-vitest-config

## User Story

**As a** bolt owner of a verified bolt
**I want** gate test commands run from the repository root to collect only the package tests
**So that** the green gate measures the code under review instead of failing on fixtures under `memory-bank/`

## Acceptance Criteria

- [ ] **Given** the repository root with `vitest.config.ts`, **When** `npx vitest run --reporter=json --outputFile=<f>` runs there, **Then** exit 0 and every `testResults[].name` is under `integrations/specsmd/`; no file under `memory-bank/` is collected
- [ ] **Given** the same root, **When** `npx vitest run --coverage --coverage.reporter=lcov --coverage.reportsDirectory=<d>` runs, **Then** exit 0 and every lcov `SF` path starts with `integrations/specsmd/src/`
- [ ] **Given** the package directory, **When** `npm test -w integrations/specsmd` runs, **Then** it uses `integrations/specsmd/vitest.config.ts` as before and passes
- [ ] **Given** the root configuration, **When** it is read, **Then** include, exclude and thresholds of coverage equal those of `integrations/specsmd/vitest.config.ts` with the package prefix, and comments are EN then RU

## Requirements

- FR-7

## Technical Notes

- `vitest.config.ts` at the root is outside the profile test globs, so adding it to a running bolt is not a tamper.

## Dependencies

### Requires
- None

### Enables
- reject-tests-checkpoint
