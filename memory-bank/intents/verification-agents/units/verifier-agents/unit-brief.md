---
unit: verifier-agents
intent: verification-agents
phase: inception
status: complete
unit_type: cli
default_bolt_type: simple-construction-bolt
created: 2026-10-05T13:50:00.000Z
updated: 2026-10-08T18:04:21.000Z
---

# Unit Brief: verifier-agents

## Purpose

Author the subagent definitions and skills that do the judgment work of the verified bolt — three verifier roles
(security, functional, edge-case/unhandled-logic auditor), three worker roles (test author, implementer, finding
refuter) — using current prompting practice and license-compatible reuse, and calibrate them on seeded defects
(design section 5).

## Scope

### In Scope
- `.claude/agents/aidlc-{security-verifier,functional-verifier,edge-case-auditor,test-author,implementer,finding-refuter}.md`.
- Skills `aidlc-findings-format`, `aidlc-verifier-protocol`, `aidlc-security-checklist`, `aidlc-edge-case-taxonomy`.
- `.claude/THIRD_PARTY_NOTICES.md`.
- `memory-bank/verification-calibration/` corpus, runbook and first report.

### Out of Scope
- Gate and hook code (verification-gates); bolt type procedure text (verified-bolt-type).

---

## Assigned Requirements

| FR | Requirement | Priority |
|----|-------------|----------|
| FR-9 | Verifier roles | Must |
| FR-10 | Loop worker roles | Must |
| FR-11 | License-compliant reuse | Must |
| FR-12 | Verifier calibration | Should |

---

## Domain Concepts

### Key Entities
| Entity | Description | Attributes |
|--------|-------------|------------|
| Role definition | subagent file | name, description, tools, disallowedTools, model, maxTurns, skills, hooks, prompt sections |
| Skill | on-demand reference | name, description, SKILL.md, references |
| Notice | third-party license record | source URL, commit, license, adapted files, modifications |
| Seeded fixture | calibration case | code, seeded defect, expected findings, clean control flag |

### Key Operations
| Operation | Description | Inputs | Outputs |
|-----------|-------------|--------|---------|
| verify (role) | review a bolt diff | paths from orchestrator | `aidlc-findings/v1` file |
| refute | judge one finding | finding, lens | `aidlc-verdict/v1` file |
| author tests | tests from criteria/findings | plan, stories, findings | tests, test plan |
| implement | pass locked tests | plan, tests | code, notes |
| calibrate | score roles | corpus | dated report |

---

## Story Summary

| Metric | Count |
|--------|-------|
| Total Stories | 18 |
| Must Have | 13 |
| Should Have | 5 |
| Could Have | 0 |

### Stories

| Story ID | Title | Priority | Status |
|----------|-------|----------|--------|
| findings-format-skill | Findings format skill | Must | Complete |
| verifier-common-protocol | Verifier common protocol skill | Must | Complete |
| third-party-notices | Third-party notices | Must | Complete |
| security-verifier-agent | Security verifier | Must | Complete |
| security-checklist-skill | Security checklist skill | Must | Complete |
| functional-verifier-agent | Functional verifier | Must | Complete |
| edge-case-auditor-agent | Edge-case auditor | Must | Complete |
| edge-case-taxonomy-skill | Edge-case taxonomy skill | Must | Complete |
| test-author-agent | Test author | Must | Complete |
| implementer-agent | Implementer | Must | Complete |
| finding-refuter-agent | Finding refuter | Must | Complete |
| seeded-defect-corpus | Seeded-defect corpus | Should | Complete |
| verifier-calibration-run | Calibration run and report | Should | Complete |
| functional-severity-root-cause | Coverage severity and root-cause findings (functional) | Must | Complete |
| refuter-coverage-severity | Coverage severity and backstop rule (refuter) | Must | Complete |
| calibration-corpus-label-review | Label review of the calibration corpus | Should | Complete |
| verifier-calibration-rerun | Calibration run 2 | Should | Complete |
| calibration-results-docs | Calibration results in the roles reference | Should | Complete |

---

## Dependencies

### Depends On
| Unit | Reason |
|------|--------|
| verification-gates | calibration only: ingest/tally score outputs |

### Depended By
| Unit | Reason |
|------|--------|
| verification-docs | role reference documentation |

### External Dependencies
| System | Purpose | Risk |
|--------|---------|------|
| Third-party prompt sources (MIT/Apache-2.0) | adapted text | Low (pinned commits) |
| Claude Code subagent loader | frontmatter semantics | Medium |

---

## Technical Context

### Suggested Technology
Claude Code subagent Markdown with YAML frontmatter; skills with progressive disclosure; XML-tagged prompt
sections (design 5.1).

### Integration Points
| Integration | Type | Protocol |
|-------------|------|----------|
| orchestrator (construction session) | spawn | Task tool with paths |
| `aidlc-gate` | files | output JSON at assigned paths |
| `aidlc-hook` | enforcement | `agent_type` = role name |

### Data Storage
| Data | Type | Volume | Retention |
|------|------|--------|-----------|
| calibration corpus and reports | files in memory-bank | ~20 fixtures | permanent |

---

## Constraints

- Calm prompt style, reasons given, emphasis at most once per file; checklists in skills; definitions <= 200 lines.
- No text from NO-COPY sources; notices for adapted text.
- Role names exactly as in design 5.2 (hooks match on them).

---

## Success Criteria

### Functional
- [ ] All six role files load (valid frontmatter) and produce schema-valid outputs on a fixture bolt.
- [ ] Calibration report with recall/precision per role.

### Non-Functional
- [ ] Verifier run within `maxTurns` on a fixture bolt of ~500 changed lines.

### Quality
- [ ] Prompt review against design 5.1 checklist
- [ ] All acceptance criteria met
- [ ] Reviewed and approved

---

## Bolt Suggestions

| Bolt | Type | Stories | Objective |
|------|------|---------|-----------|
| verifier-agents-shared-contract | simple-construction-bolt | findings-format-skill, verifier-common-protocol, third-party-notices | Shared contract |
| verifier-agents-security | simple-construction-bolt | security-verifier-agent, security-checklist-skill | Security role |
| verifier-agents-functional-edge | simple-construction-bolt | functional-verifier-agent, edge-case-auditor-agent, edge-case-taxonomy-skill | Functional + edge-case roles |
| verifier-agents-workers | simple-construction-bolt | test-author-agent, implementer-agent, finding-refuter-agent | Worker roles |
| verifier-agents-calibration | simple-construction-bolt | seeded-defect-corpus, verifier-calibration-run | Calibration |
| verifier-agents-tuning | simple-construction-bolt | functional-severity-root-cause, refuter-coverage-severity, calibration-corpus-label-review, verifier-calibration-rerun, calibration-results-docs | Tuning after calibration run 1 and calibration run 2 (appended in construction 2026-10-08) |

---

## Notes

For prompt files the simple bolt "Test" stage is a dry run of the role on a small fixture with schema validation of the
output (manual until `aidlc-gate` exists; the calibration bolt automates it).
