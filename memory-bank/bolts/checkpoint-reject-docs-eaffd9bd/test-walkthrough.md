---
stage: test
bolt: checkpoint-reject-docs-eaffd9bd
created: 2026-10-10T12:43:49Z
---

## Test Walkthrough: checkpoint-reject

| Criterion | Check | Result |
|-----------|-------|--------|
| AC-1 | `tdd-verified-construction-bolt.md` names `--name plan --reject`, `--name tests --reject`, `--name report --reject` in the CP-A, CP-B, CP-C paragraphs with the effect | 1 / 1 / 1 |
| AC-2 | `docs/en/verification/loop.md` and `docs/ru/verification/loop.md`: diagram edge `locking --> test_authoring: checkpoint --reject (CP-B)` and the CP-B row of the reject table | EN 1 + 1, RU 1 + 1; code spans of the added lines identical in EN and RU (pre-existing span order differences elsewhere unchanged) |
| AC-3 | `aidlc-sync verify` | OK, drift 0 |

Additional checks:

- `memory-bank/bolts/verification-docs-loop/checks/docs.test.mjs`: 88 passed, 0 failed.
- `verification-docs-design-sync` (15/3) and `verified-bolt-type-definition` (25/4) checks: same failures as on the
  topic branch before this bolt (checks of earlier bolts tied to the repository state of that time); the one new failure
  (`flag --reject not defined`) was removed by the design 7.1 synopsis.
