---
stage: implement
bolt: checkpoint-reject-docs-eaffd9bd
created: 2026-10-10T12:42:49Z
---

## Implementation Walkthrough: checkpoint-reject

### Summary

The reject command of `aidlc-gate checkpoint` is documented in the bolt type definition, both loop guides, both
configuration guides and the gate command table of the verification-agents design.

### Completed Work

- `.specsmd/aidlc/templates/construction/bolt-types/tdd-verified-construction-bolt.md`: loop phase table
  (`test-authoring` also entered by a CP-B reject); CP-A, CP-B and CP-C "Need changes" name
  `aidlc-gate checkpoint ... --reject --reason <text> --approved-by <human>` and the effect.
- `docs/en/verification/loop.md`, `docs/ru/verification/loop.md`: diagram edge
  `locking --> test_authoring: checkpoint --reject (CP-B)`; phase table row; section 12 paragraph and table of the
  reject per checkpoint (required phase, effect, exit 2 otherwise).
- `docs/en/verification/configuration.md`, `docs/ru/verification/configuration.md`: `checkpoint` row of the
  command reference (5.2) with `--reject` and `--reason`.
- `memory-bank/intents/verification-agents/design.md` section 7.1: `checkpoint` synopsis with
  `[--reject --reason <text>]`, so the design contract check of `verified-bolt-type-definition` accepts the flags used
  in the bolt type definition (added to the owned paths).

### Key Decisions

- EN and RU sections carry identical tables and wording.

### Deviations from Plan

- Added the design 7.1 synopsis (not in the plan) after the design contract check reported
  `flag --reject not defined for "aidlc-gate checkpoint"`.
