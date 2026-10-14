---
schema: aidlc-merge-request/v1
source: fix/gate-stability-scope
target: dev
title: "merge(gate-stability-scope-e4146226): merge fix/gate-stability-scope into dev"
---

## Summary

The stability step of the green gate reran every locked test of files changed since base_commit in one -t <regex> argument. After a bolt branch merged its base branch the selection reached 2754 names (about 330 KB), over the 128 KB per-argument limit on Linux; every rerun produced no report and all tests were classed flaky. The step now reruns only the planned and finding-linked tests of the traceability block in vc-02-test-plan.md that are present in the lock (boltLockedTests in src/gate/tests/green.ts) and is n/a with reason 'no bolt tests' when there are none; other locked tests are covered by the test step. Verification guides en/ru updated.

## Changes per module

docs/en:
  M docs/en/verification/loop.md
docs/ru:
  M docs/ru/verification/loop.md
integrations/specsmd:
  A integrations/specsmd/src/gate/tests/green-stability-scope.test.ts
  M integrations/specsmd/src/gate/tests/green-unreported-edge.test.ts
  M integrations/specsmd/src/gate/tests/green-unreported.test.ts
  M integrations/specsmd/src/gate/tests/green.test.ts
  M integrations/specsmd/src/gate/tests/green.ts
memory-bank:
  M memory-bank/story-index.md
memory-bank/bolts:
  A memory-bank/bolts/stability-scope-bolt-tests-e4146226/bolt.md
  A memory-bank/bolts/stability-scope-bolt-tests-e4146226/review-findings.md
  A memory-bank/bolts/stability-scope-bolt-tests-e4146226/vc-01-plan.md
  A memory-bank/bolts/stability-scope-bolt-tests-e4146226/vc-02-test-plan.md
  A memory-bank/bolts/stability-scope-bolt-tests-e4146226/vc-03-implementation-notes.md
  A memory-bank/bolts/stability-scope-bolt-tests-e4146226/vc-04-verification-report.md
  A memory-bank/bolts/stability-scope-bolt-tests-e4146226/verification/conflicts.json
  A memory-bank/bolts/stability-scope-bolt-tests-e4146226/verification/findings.json
  A memory-bank/bolts/stability-scope-bolt-tests-e4146226/verification/gates/green-0-1.json
  A memory-bank/bolts/stability-scope-bolt-tests-e4146226/verification/gates/red-0-1.json
  A memory-bank/bolts/stability-scope-bolt-tests-e4146226/verification/round-1/edge-case.json
  A memory-bank/bolts/stability-scope-bolt-tests-e4146226/verification/round-1/functional.json
  A memory-bank/bolts/stability-scope-bolt-tests-e4146226/verification/round-1/security.json
  A memory-bank/bolts/stability-scope-bolt-tests-e4146226/verification/round-1/triage/f-48ad554ef35f.independent.json
  A memory-bank/bolts/stability-scope-bolt-tests-e4146226/verification/round-1/triage/f-ca5aecb6c2db.independent.json
  A memory-bank/bolts/stability-scope-bolt-tests-e4146226/verification/round-1/triage/f-d3ffd97268c7.independent.json
  A memory-bank/bolts/stability-scope-bolt-tests-e4146226/verification/state.json
  A memory-bank/bolts/stability-scope-bolt-tests-e4146226/verification/test-lock.json
  A memory-bank/bolts/stability-scope-docs-e4146226/bolt.md
  A memory-bank/bolts/stability-scope-docs-e4146226/implementation-plan.md
  A memory-bank/bolts/stability-scope-docs-e4146226/implementation-walkthrough.md
  A memory-bank/bolts/stability-scope-docs-e4146226/test-walkthrough.md
memory-bank/intents:
  A memory-bank/intents/gate-stability-scope-e4146226/inception-log.md
  A memory-bank/intents/gate-stability-scope-e4146226/requirements.md
  A memory-bank/intents/gate-stability-scope-e4146226/units.md
  A memory-bank/intents/gate-stability-scope-e4146226/units/stability-scope/construction-log.md
  A memory-bank/intents/gate-stability-scope-e4146226/units/stability-scope/stories/document-stability-scope.md
  A memory-bank/intents/gate-stability-scope-e4146226/units/stability-scope/stories/stability-bolt-tests.md
  A memory-bank/intents/gate-stability-scope-e4146226/units/stability-scope/unit-brief.md

## Breaking changes

None.

## Verification

- npm run typecheck, npm run lint, npm run format:check, npm run build in integrations/specsmd: pass
- npx vitest run --coverage in integrations/specsmd: 247 files, 3854 tests pass, 1 skipped
- bolt stability-scope-bolt-tests-e4146226: red, green (stability 3 runs over 10 bolt tests, changed-line coverage 0.9375), verification round 1 done clean
