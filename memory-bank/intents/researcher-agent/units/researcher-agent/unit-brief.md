---
unit: researcher-agent
intent: researcher-agent
phase: inception
status: complete
unit_type: cli
default_bolt_type: tdd-verified-construction-bolt
created: 2026-10-09T12:40:00.000Z
updated: 2026-10-09T12:40:00.000Z
---

# Unit Brief: researcher-agent

## Purpose

Provide the researcher agent as a canonical client-neutral definition rendered for Claude Code and Codex CLI, delegate research from AI-DLC agents and prove cross-client behavior end to end.

## Scope

### In Scope
- Canonical researcher definition
- Internal-first research policy
- Client form rendering with drift check
- Delegation from AI-DLC agents
- Cross-client end-to-end check

### Out of Scope
- Other clients than Claude Code and Codex CLI
- Multi-agent research fan-out

---

## Assigned Requirements

| FR | Requirement | Priority |
|----|-------------|----------|
| FR-8 | Client-neutral researcher agent definition | Must |
| FR-9 | Internal source research | Must |

---

## Story Summary

| Metric | Count |
|--------|-------|
| Total Stories | 5 |
| Must Have | 5 |
| Should Have | 0 |
| Could Have | 0 |

### Stories

| Story ID | Title | Priority | Status |
|----------|-------|----------|--------|
| canonical-agent-definition | Canonical researcher definition | Must | Planned |
| internal-source-research | Internal-first research policy | Must | Planned |
| client-form-rendering | Client form rendering with drift check | Must | Planned |
| aidlc-agent-delegation | Delegation from AI-DLC agents | Must | Planned |
| cross-client-e2e | Cross-client end-to-end check | Must | Planned |

---

## Dependencies

### Depends On
- research-gateway
- research-installer
- research-report

### Depended By
- research-installer
- researcher-docs

---

## Technical Context

Canonical definition under `agents/researcher/`; renderer `clodus agent render|check` in `internal/agentdef`; upstream changes through `aidlc-sync patch record`.

---

## Constraints

- Bilingual comments, no agent wording in code, comments or commits (CLAUDE.md §1, §5).
- Each bolt changes only its `owned_paths`.
- Code and tests written by Sonnet workers (`executor: sonnet`) under Orca orchestration.

---

## Success Criteria

- [ ] All acceptance criteria of the stories met
- [ ] Gates and verification loop of the bolt type passed
- [ ] Assigned requirements traced to stories

---

## Bolt Suggestions

| Bolt | Type | Stories |
|------|------|---------|
| researcher-agent-definition | tdd-verified-construction-bolt | canonical-agent-definition, internal-source-research, client-form-rendering |
| researcher-agent-integration | simple-construction-bolt | aidlc-agent-delegation, cross-client-e2e |
