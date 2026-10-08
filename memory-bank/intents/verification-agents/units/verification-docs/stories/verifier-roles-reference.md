---
id: verifier-roles-reference
unit: verification-docs
intent: verification-agents
status: complete
priority: must
created: 2026-10-05T13:50:00.000Z
assigned_bolt: verification-docs-loop
implemented: true
---

# Story: verifier-roles-reference

## User Story

**As a** developer tuning verification
**I want** a bilingual reference of verifier/worker roles, `aidlc-gate` commands, exit codes, hooks and `memory-bank/verification.yaml`
**So that** I can configure and troubleshoot the loop

## Acceptance Criteria

- [ ] **Given** `docs/{en,ru}/verification/roles.md` and `configuration.md`, **When** they are compared, **Then** identical structure and content
- [ ] **Given** `roles.md`, **When** it is read, **Then** each role's responsibility, inputs, outputs, tool restrictions and output schema are described
- [ ] **Given** `configuration.md`, **When** it is read, **Then** every config key with default, every `aidlc-gate` command with exit codes, hook rules and troubleshooting (deny messages, fail-closed behavior, missing `dist/`) are documented
- [ ] **Given** the calibration report, **When** it exists, **Then** the reference summarizes measured recall/precision and links the report

## Technical Notes

- Derive tables from schemas and `--help` output.

## Dependencies

### Requires
- security-verifier-agent
- functional-verifier-agent
- edge-case-auditor-agent
- finding-refuter-agent
- project-verification-config

### Enables
- readme-bilingual-update

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| Term that would name an agent, model or assistant | replaced with neutral wording ("verifier role", "review stage") per CLAUDE.md §1 |
| Calibration bolt not finished | section states `pending` and the link is added later via bolt-replan |

## Out of Scope

- Prompt texts themselves
