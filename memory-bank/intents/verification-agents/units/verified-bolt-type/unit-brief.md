---
unit: verified-bolt-type
intent: verification-agents
phase: inception
status: complete
unit_type: cli
default_bolt_type: simple-construction-bolt
created: 2026-10-05T13:50:00.000Z
updated: 2026-10-08T18:04:21.000Z
---

# Unit Brief: verified-bolt-type

## Purpose

Define the overlay bolt type `tdd-verified-construction-bolt` (stages, checkpoints, loop procedure, templates),
make it selectable without patching upstream skills, wire hooks and the project verification config, and prove the
whole loop end-to-end with scripted role outputs (design sections 4, 6.1, 9.3).

## Scope

### In Scope
- `.specsmd/aidlc/templates/construction/bolt-types/tdd-verified-construction-bolt.md` and template folder.
- One rule in `CLAUDE.md` on bolt type selection.
- `.claude/settings.json` hooks; `memory-bank/verification.yaml` with `go` and `ts` profiles.
- `integrations/specsmd/test/e2e/**` scenarios.

### Out of Scope
- Gate/hook logic and role prompts.

---

## Assigned Requirements

| FR | Requirement | Priority |
|----|-------------|----------|
| FR-13 | Verified bolt type definition and selection | Must |
| FR-14 | Project wiring and end-to-end validation | Must |

---

## Domain Concepts

### Key Entities
| Entity | Description | Attributes |
|--------|-------------|------------|
| Bolt type | execution plan read by `bolt-start` | metadata, stages, activities, artifacts, constraints, checkpoints |
| Stage template | artifact skeleton | frontmatter, sections |
| Hook wiring | settings entries | event, matcher, command, timeout |
| Verification profile | toolchain commands | globs, commands, formats, sentinel |

### Key Operations
| Operation | Description | Inputs | Outputs |
|-----------|-------------|--------|---------|
| execute stage | orchestrator follows the type | bolt, type file | artifacts, state |
| select type | bolt-plan/bolt-start choose type | unit-brief, bolt.md | `type` |
| run scenario | E2E test of loop | fixture project, scripted outputs | assertions |

---

## Story Summary

| Metric | Count |
|--------|-------|
| Total Stories | 6 |
| Must Have | 6 |
| Should Have | 0 |
| Could Have | 0 |

### Stories

| Story ID | Title | Priority | Status |
|----------|-------|----------|--------|
| bolt-type-stages-and-checkpoints | Bolt type definition | Must | Complete |
| stage-artifact-templates | Stage artifact templates | Must | Complete |
| bolt-type-selection-policy | Selection policy | Must | Complete |
| hooks-settings-wiring | Hook wiring | Must | Complete |
| project-verification-config | Project verification config | Must | Complete |
| loop-e2e-scenarios | Loop E2E scenarios | Must | Complete |

---

## Dependencies

### Depends On
| Unit | Reason |
|------|--------|
| verification-gates | wiring/E2E execute `aidlc-gate` and `aidlc-hook` |

### Depended By
| Unit | Reason |
|------|--------|
| verification-docs | loop documentation |

### External Dependencies
| System | Purpose | Risk |
|--------|---------|------|
| upstream `bolt-start` skill | executes the type | Low (frozen v1) |

---

## Technical Context

### Suggested Technology
Markdown bolt type in upstream format (`### Stage N: Name`), Vitest E2E with temporary git repos.

### Integration Points
| Integration | Type | Protocol |
|-------------|------|----------|
| `bolt-start` | file | bolt type Markdown |
| Claude Code | settings | `.claude/settings.json` |

### Data Storage
| Data | Type | Volume | Retention |
|------|------|--------|-----------|
| `memory-bank/verification.yaml` | YAML | 1 file | permanent |

---

## Constraints

- The type file references gate commands and role names exactly as in design 4 and 7.
- No upstream file edits; overlay paths registered in `UPSTREAM.yaml` `overlay` by the vendoring unit.

---

## Success Criteria

### Functional
- [ ] All E2E scenarios of design 9.3 pass.
- [ ] A planned bolt with `type: tdd-verified-construction-bolt` starts with `bolt-start` unchanged.

### Non-Functional
- [ ] Hooks inert with no active verified bolt (E2E check).

### Quality
- [ ] Code coverage > 80% for E2E-touched gate paths
- [ ] All acceptance criteria met
- [ ] Reviewed and approved

---

## Bolt Suggestions

| Bolt | Type | Stories | Objective |
|------|------|---------|-----------|
| verified-bolt-type-definition | simple-construction-bolt | bolt-type-stages-and-checkpoints, stage-artifact-templates, bolt-type-selection-policy | Bolt type text |
| verified-bolt-type-wiring | simple-construction-bolt | hooks-settings-wiring, project-verification-config, loop-e2e-scenarios | Wiring + E2E |

---

## Notes

The definition bolt can start immediately: its contract is `design.md`, not code.
