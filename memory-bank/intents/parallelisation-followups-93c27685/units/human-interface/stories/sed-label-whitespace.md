---
id: sed-label-whitespace
unit: human-interface
intent: parallelisation-followups-93c27685
status: complete
priority: must
created: 2026-11-04T08:00:00.000Z
assigned_bolt: human-interface-sed-whitespace-93c27685
implemented: true
---

# Story: sed-label-whitespace

## User Story

**As a** maintainer of the worker command guard
**I want** a `sed` label that ends at a carriage return, vertical tab or form feed read the way GNU sed reads it
**So that** a write or run command after such a label is never hidden behind a text command

## Acceptance Criteria

- [ ] **Given** a `sed` script whose `b`, `t`, `T` or `:` label is followed by CR, VT or FF, a text command (`a`, `i`, `c`) and then `;` with a `w`, `W`, `e` or `s///w` command, **When** the worker read rule checks it, **Then** the script is a problem under every reading of where the label ends (f-0ebf1edd39f9, f-e85a0b50b3c9)
- [ ] **Given** scripts with named labels, blanks and `}` after the label, **When** the worker read rule checks them, **Then** the write or run command after the label is found, and scripts that only print stay allowed (f-72362571037b)

## Technical Notes

- `ScriptIndex.gnuLabelEnd` and `labelEnd` in `integrations/specsmd/src/hook/worker-read-forms.ts` end a label at a blank, `;`, newline or `}`; GNU sed `read_label` stops at any `isspace` character, which includes CR, VT and FF. Either end the label at every `isspace` character and `;` or reject CR, VT and FF in `sed` scripts.
- Findings are recorded in `memory-bank/bolts/human-interface-guard-high-fixes-93c27685/review-findings.md`.

## Dependencies

### Requires
- none

### Enables
- none
