---
stage: plan
bolt: routing-docs-guide-5036d961
created: 2026-12-15T10:10:00Z
---

## Implementation Plan: routing-docs

### Objective
Document free model routing in English and Russian with identical structure.

### Deliverables
- `docs/en/model-selection/free-routing.md` and `docs/ru/model-selection/free-routing.md`.
- Links from `guide.md` (section 12) of both languages and from the model selection lists of `README.md` and `README.ru.md`.

### Dependencies
- Implemented units `opencode-client` and `free-routing`: facts are taken from their sources.

### Technical Approach
One page per language, sections: purpose, configuration keys, routing rule and reasons, excluded stages, fallback,
cooldown and state file, report fields, discovery command, data-handling notice. The configuration example is validated
with `aidlc-models doctor` on a scratch project.

### Acceptance Criteria
- [ ] Both pages contain the same sections.
- [ ] The example validates with `aidlc-models`.
- [ ] Relative links resolve.
