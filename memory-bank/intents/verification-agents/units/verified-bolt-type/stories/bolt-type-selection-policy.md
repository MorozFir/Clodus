---
id: bolt-type-selection-policy
unit: verified-bolt-type
intent: verification-agents
status: in-progress
priority: must
created: 2026-10-05T13:50:00Z
assigned_bolt: verified-bolt-type-definition
implemented: false
---

# Story: bolt-type-selection-policy

## User Story

**As a** inception and construction sessions
**I want** a documented, data-only selection of `tdd-verified-construction-bolt`
**So that** new code units use the verified type without patching upstream skills

## Acceptance Criteria

- [ ] **Given** `CLAUDE.md`, **When** it is read, **Then** it contains one rule: units producing source code set `default_bolt_type: tdd-verified-construction-bolt` in `unit-brief.md`; documentation-only and spike work keep upstream types
- [ ] **Given** a unit brief with that `default_bolt_type`, **When** upstream `bolt-plan` plans bolts, **Then** the bolts get `type: tdd-verified-construction-bolt` (honored by bolt-plan §2.1)
- [ ] **Given** the type file, **When** it is read, **Then** its Overview explains when to use it and how to override per bolt with `verification:` frontmatter

## Technical Notes

- Design 4.10; open questions Q7, Q8 may change the default rule.

## Dependencies

### Requires
- bolt-type-stages-and-checkpoints

### Enables
- verification-loop-guide

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| Existing bolts of other intents | unaffected |
| Upstream lists of bolt types | not patched; rule lives in CLAUDE.md |

## Out of Scope

- Patching upstream bolt-type lists
