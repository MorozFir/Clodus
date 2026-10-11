---
stage: plan
bolt: checkpoint-reject-docs-eaffd9bd
created: 2026-10-09T21:57:13Z
---

## Implementation Plan: checkpoint-reject

### Objective

Document `aidlc-gate checkpoint --reject` (story `document-checkpoint-reject`, FR-5) in the bolt type definition and
the bilingual verification guides.

### Deliverables

- `.specsmd/aidlc/templates/construction/bolt-types/tdd-verified-construction-bolt.md` (overlay): CP-A, CP-B and CP-C
  "Need changes" options name `aidlc-gate checkpoint --bolt <id> --name plan|tests|report --reject --reason <text>
  --approved-by <human>` and the effect; loop phase table: `test-authoring` entered also by a CP-B reject.
- `docs/en/verification/loop.md`, `docs/ru/verification/loop.md`: phase diagram edge
  `locking --> test_authoring: checkpoint --reject (CP-B)`; phase table; checkpoint table and section with the reject
  (CP-B: archive `verification/gates/test-lock-rejected-<round>-<n>.json`, lock epoch 0, the red behind the rejected
  lock counts as an attempt, reject before `lock` without archive; CP-A/CP-C: phase kept, history entry
  `checkpoint-rejected`); human-only rule.
- `docs/en/verification/configuration.md`, `docs/ru/verification/configuration.md`: `checkpoint` options in the
  command reference (5.2).

### Dependencies

- `checkpoint-reject-gate-eaffd9bd` (complete): behavior as implemented and verified.

### Technical Approach

- Identical content in both languages; the overlay file is project-owned (`vendor/specsmd/UPSTREAM.yaml` overlay), so
  no patch is needed.

### Acceptance Criteria

- [ ] document-checkpoint-reject AC-1: each "Need changes" option of the bolt type names the reject command and effect
- [ ] AC-2: transition table and phase diagram of both loop guides contain `locking --> test-authoring: checkpoint
      --reject (CP-B)`; checkpoint section describes the reject; EN and RU identical
- [ ] AC-3: `aidlc-sync verify` passes
