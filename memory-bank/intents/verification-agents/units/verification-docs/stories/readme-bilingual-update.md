---
id: readme-bilingual-update
unit: verification-docs
intent: verification-agents
status: complete
priority: must
created: 2026-10-05T13:50:00.000Z
assigned_bolt: verification-docs-loop
implemented: true
---

# Story: readme-bilingual-update

## User Story

**As a** visitor of the repository
**I want** `README.md` and `README.ru.md` describing the project, the AI-DLC base and the verification loop with links to docs
**So that** I find the documentation entry points in my language

## Acceptance Criteria

- [ ] **Given** `README.md` (en) and `README.ru.md` (ru), **When** they are compared, **Then** identical structure and content
- [ ] **Given** the READMEs, **When** they are read, **Then** they contain purpose, quick start (`npm ci`, `aidlc-sync verify`, starting a verified bolt), links to all `docs/en` / `docs/ru` pages of this intent and a language switch link
- [ ] **Given** the READMEs, **When** they are searched, **Then** no agent/LLM/assistant wording

## Technical Notes

- Current `README.md` is a stub; it is replaced.

## Dependencies

### Requires
- aidlc-methodology-guide
- vendoring-upgrade-guide
- verification-loop-guide
- verifier-roles-reference

### Enables
- None

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| Term that would name an agent, model or assistant | replaced with neutral wording ("verifier role", "review stage") per CLAUDE.md §1 |
| Links to docs of future intents | not added |

## Out of Scope

- Badges and CI status
