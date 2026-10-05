---
id: bolt-type-stages-and-checkpoints
unit: verified-bolt-type
intent: verification-agents
status: in-progress
priority: must
created: 2026-10-05T13:50:00Z
assigned_bolt: verified-bolt-type-definition
implemented: false
---

# Story: bolt-type-stages-and-checkpoints

## User Story

**As a** construction session executing a bolt
**I want** the overlay bolt type `tdd-verified-construction-bolt.md` describing five stages, the internal verify/fix loop, checkpoints and gate commands
**So that** `bolt-start` can run test-first verified construction without any upstream skill change

## Acceptance Criteria

- [ ] **Given** the type file, **When** it is parsed like upstream types, **Then** it has Mandatory Output Rules, Metadata (`bolt_type: tdd-verified-construction-bolt`, version, `stages_count: 5`), and headings `### Stage 1: Plan` ... `### Stage 5: Report` matching `###\s+Stage\s+(\d+):`
- [ ] **Given** each stage, **When** it is read, **Then** it lists objective, activities as numbered lists, artifacts with template paths, constraints, completion criteria and the checkpoint or automatic validation rule of design 4.4-4.9
- [ ] **Given** stage 4, **When** it is read, **Then** the round procedure (parallel verifier spawn in one message, ingest, triage-plan, refuters, tally, decide, fix branch, re-verify scope) and escalation options match design 4.7-4.8
- [ ] **Given** the final stage, **When** it is read, **Then** it requires `aidlc-gate complete-check` before `node .specsmd/aidlc/scripts/bolt-complete.cjs <bolt-id>`
- [ ] **Given** the prompt text, **When** it is reviewed, **Then** it uses calm wording with reasons; must-never rules reference hook enforcement instead of stacked CRITICAL markers
- [ ] **Given** a planned fixture bolt with this type, **When** `/specsmd-construction-agent --bolt-id=<id>` is started, **Then** `bolt-start` loads the type and presents Stage 1 (manual dry run recorded in the walkthrough)

## Technical Notes

- Contract: design 4 and 7.1 command names; role names from design 5.2. Executor opus.

## Dependencies

### Requires
- test-author-agent (names only, from design)
- implementer-agent (names only, from design)

### Enables
- stage-artifact-templates
- hooks-settings-wiring
- verification-loop-guide

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| Unit is domain-heavy | Stage 1 instructs optional use of DDD domain-model template content inside `vc-01-plan.md` |
| Bolt resumed mid-loop | type instructs `aidlc-gate status` first and continues from `state.json` |
| Dashboard shows simple stages for unknown type | documented limitation |

## Out of Scope

- Changes to upstream `bolt-start`
