---
id: vendoring-upgrade-guide
unit: verification-docs
intent: verification-agents
status: complete
priority: must
created: 2026-10-05T13:50:00.000Z
assigned_bolt: verification-docs-methodology
implemented: true
---

# Story: vendoring-upgrade-guide

## User Story

**As a** maintainer of the AI-DLC base
**I want** a bilingual guide for the vendored base, patch set and `aidlc-sync`
**So that** I can verify, repair and upgrade the base safely

## Acceptance Criteria

- [ ] **Given** `docs/{en,ru}/aidlc/vendoring.md`, **When** they are compared, **Then** identical structure and content
- [ ] **Given** the guide, **When** it is read, **Then** it documents layout, manifest fields, mapping, each patch with rationale, all `aidlc-sync` commands with examples, exit codes, the upgrade procedure of design 9.2 and the failure-mode table
- [ ] **Given** the guide, **When** it is read, **Then** it lists known upstream issues not patched (design 3.4) and warns against `npx specsmd install|uninstall`
- [ ] **Given** command examples, **When** they are compared with `aidlc-sync --help`, **Then** flags and outputs match the built CLI

## Technical Notes

- CLAUDE.md §6 topics: purpose, components, interfaces, configuration, usage, operations.

## Dependencies

### Requires
- upgrade-with-three-way-merge
- sync-doctor-checks
- agent-frontmatter-patch

### Enables
- readme-bilingual-update

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| Term that would name an agent, model or assistant | replaced with neutral wording ("verifier role", "review stage") per CLAUDE.md §1 |
| Conflict resolution walkthrough | includes a worked example with diff3 markers |

## Out of Scope

- CI configuration
