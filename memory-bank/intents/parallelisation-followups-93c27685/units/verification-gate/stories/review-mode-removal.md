---
id: review-mode-removal
unit: verification-gate
intent: parallelisation-followups-93c27685
status: complete
priority: must
created: 2026-10-30T15:00:00.000Z
assigned_bolt: verification-gate-single-review-93c27685
implemented: true
---

# Story: review-mode-removal

## User Story

**As a** maintainer of the methodology
**I want** the `review` key and the per-round mode removed everywhere
**So that** there is one behaviour of the bolt type and no dead configuration

## Acceptance Criteria

- [ ] **Given** the bolt type, the skills (`bolt-start`, `bolt-plan`, construction agent), the worker brief of `aidlc-run start` and `memory-bank/verification.yaml`, **When** searched for `review:`, `per-round`, `end-of-bolt`, `loop.max_rounds` and `max_extra_rounds`, **Then** no occurrence remains except in history records; the single-round settings replace the round limits
- [ ] **Given** `docs/en/verification/` and `docs/ru/verification/` and `docs/*/execution/human-interface.md`, **When** the rule is described, **Then** both languages describe the single review round with identical content
- [ ] **Given** a schema validation of `verification.yaml` and `bolt.md`, **When** the old keys are present, **Then** the loader reports a named error that points to the replacement

## Technical Notes

- Includes `src/run/brief.ts` (worker brief) and `src/schema/verification-config.schema.json`.

## Dependencies

### Requires
- none

### Enables
- none
