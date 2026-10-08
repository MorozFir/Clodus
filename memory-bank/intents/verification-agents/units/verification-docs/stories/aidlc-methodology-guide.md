---
id: aidlc-methodology-guide
unit: verification-docs
intent: verification-agents
status: complete
priority: must
created: 2026-10-05T13:50:00.000Z
assigned_bolt: verification-docs-methodology
implemented: true
---

# Story: aidlc-methodology-guide

## User Story

**As a** team member new to AI-DLC
**I want** a bilingual guide explaining how the AI-DLC methodology works in this repository
**So that** I can run inception, construction and operations correctly with symbolic ids and Gitflow work branches

## Acceptance Criteria

- [ ] **Given** `docs/en/aidlc/methodology.md` and `docs/ru/aidlc/methodology.md`, **When** they are compared, **Then** they have identical structure and content
- [ ] **Given** the guide, **When** it is read, **Then** it covers phases and roles, memory-bank layout, intent -> unit -> story -> bolt, bolt types and stages, checkpoints, scripts (`bolt-complete.cjs`, validator, status-integrity), symbolic ids and the branch naming of CLAUDE.md §3-§4
- [ ] **Given** the guide, **When** it is read, **Then** facts match research R1 §4 and the patched files (paths, stage names, script behavior)
- [ ] **Given** the guide, **When** it is searched, **Then** no agent/LLM/assistant/vendor-model wording appears (CLAUDE.md §1)

## Technical Notes

- Requirement 2 of the intent: the study is reflected in documentation.

## Dependencies

### Requires
- symbolic-ids-patch
- stale-paths-patch
- agent-frontmatter-patch

### Enables
- readme-bilingual-update

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| Term that would name an agent, model or assistant | replaced with neutral wording ("verifier role", "review stage") per CLAUDE.md §1 |
| Upstream wording differs from patched files | document the patched (actual) behavior |

## Out of Scope

- Upstream docs site content
