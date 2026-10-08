---
unit: verification-docs
intent: verification-agents
phase: inception
status: complete
unit_type: cli
default_bolt_type: simple-construction-bolt
created: 2026-10-05T13:50:00.000Z
updated: 2026-10-08T18:04:21.000Z
---

# Unit Brief: verification-docs

## Purpose

Bilingual (en/ru, identical content) documentation of the intent per CLAUDE.md §5-§6: how AI-DLC works in this
repository, how the vendored base is verified and upgraded, how the verified construction loop works, the roles and
configuration; README updates.

## Scope

### In Scope
- `docs/en/aidlc/{methodology,vendoring}.md`, `docs/ru/aidlc/{methodology,vendoring}.md`.
- `docs/en/verification/{loop,roles,configuration}.md`, `docs/ru/verification/{loop,roles,configuration}.md`.
- `README.md`, `README.ru.md`.

### Out of Scope
- Docs of other intents; upstream docs site.

---

## Assigned Requirements

| FR | Requirement | Priority |
|----|-------------|----------|
| FR-15 | Bilingual documentation | Must |

---

## Domain Concepts

### Key Entities
| Entity | Description | Attributes |
|--------|-------------|------------|
| Guide | mirrored doc pair | path (en/ru), sections |

### Key Operations
| Operation | Description | Inputs | Outputs |
|-----------|-------------|--------|---------|
| document | write and mirror | design, code, research | en/ru files |

---

## Story Summary

| Metric | Count |
|--------|-------|
| Total Stories | 8 |
| Must Have | 8 |
| Should Have | 0 |
| Could Have | 0 |

### Stories

| Story ID | Title | Priority | Status |
|----------|-------|----------|--------|
| aidlc-methodology-guide | AI-DLC methodology guide | Must | Complete |
| vendoring-upgrade-guide | Vendoring and upgrade guide | Must | Complete |
| verification-loop-guide | Verification loop guide | Must | Complete |
| verifier-roles-reference | Roles and configuration reference | Must | Complete |
| readme-bilingual-update | README update | Must | Complete |
| design-construction-sync | Design synchronized with the implementation | Must | In Progress |
| intent-status-closure | Status hierarchy and review record | Must | In Progress |
| inception-construction-closure | Construction closure in the inception log | Must | In Progress |

---

## Dependencies

### Depends On
| Unit | Reason |
|------|--------|
| specsmd-vendoring | vendoring docs describe the implemented CLI |
| verified-bolt-type | loop docs describe the implemented type and wiring |
| verifier-agents | role reference |

### Depended By
| Unit | Reason |
|------|--------|
| — | — |

### External Dependencies
| System | Purpose | Risk |
|--------|---------|------|
| — | — | — |

---

## Technical Context

### Suggested Technology
Markdown; Mermaid diagrams where helpful.

### Integration Points
| Integration | Type | Protocol |
|-------------|------|----------|
| — | — | — |

### Data Storage
| Data | Type | Volume | Retention |
|------|------|--------|-----------|
| docs | Markdown | ~12 files | permanent |

---

## Constraints

- CLAUDE.md §1: no agent/LLM/assistant/model-vendor wording in docs and README; neutral terms ("verifier role",
  "review stage"); open question Q6 in design 10.2 decides whether role definition paths may be named.
- en and ru files have identical structure and content.

---

## Success Criteria

### Functional
- [ ] Every topic of CLAUDE.md §6 covered: purpose, architecture/components, public interfaces, configuration,
      usage examples, operational notes.

### Non-Functional
- [ ] Commands in examples copied from `--help` of the built CLIs.

### Quality
- [ ] en/ru parity review
- [ ] All acceptance criteria met
- [ ] Reviewed and approved

---

## Bolt Suggestions

| Bolt | Type | Stories | Objective |
|------|------|---------|-----------|
| verification-docs-methodology | simple-construction-bolt | aidlc-methodology-guide, vendoring-upgrade-guide | Methodology + vendoring docs |
| verification-docs-loop | simple-construction-bolt | verification-loop-guide, verifier-roles-reference, readme-bilingual-update | Loop docs + README |
| verification-docs-design-sync | simple-construction-bolt | design-construction-sync, intent-status-closure, inception-construction-closure | Intent closure (appended in construction 2026-10-08) |

---

## Notes

The intent is complete only after both doc bolts are merged into the topic branch (CLAUDE.md §6).
