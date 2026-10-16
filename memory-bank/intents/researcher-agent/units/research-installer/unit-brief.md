---
unit: research-installer
intent: researcher-agent
phase: inception
status: complete
unit_type: cli
default_bolt_type: tdd-verified-construction-bolt
created: 2026-10-09T12:40:00.000Z
updated: 2026-10-10T13:00:00.000Z
---

# Unit Brief: research-installer

## Purpose

Install `clodus` and configure research: optional self-hosted SearXNG, selection of third-party providers, credentials, registration in Claude Code and Codex CLI, non-interactive mode and status check.

## Scope

### In Scope
- Installation script bootstrap
- Self-hosted services selection
- Free public provider selection
- MCP server and agent registration in clients
- Non-interactive, idempotent setup and check

### Out of Scope
- Windows installer
- Package manager distribution (brew, apt)

---

## Assigned Requirements

| FR | Requirement | Priority |
|----|-------------|----------|
| FR-13 | Installation script with tool selection | Must |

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
| install-script-bootstrap | Installation script bootstrap | Must | Planned |
| self-hosted-services-selection | Self-hosted services selection | Must | Planned |
| free-provider-selection | Free public provider selection | Must | Planned |
| client-registration | MCP server and agent registration in clients | Must | Planned |
| non-interactive-setup | Non-interactive, idempotent setup and check | Must | Planned |

---

## Dependencies

### Depends On
- research-gateway
- researcher-agent

### Depended By
- researcher-agent

---

## Technical Context

POSIX `scripts/install.sh` bootstrap; logic in `clodus setup` (`internal/setup`); docker compose for SearXNG.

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
| research-installer-setup | tdd-verified-construction-bolt | install-script-bootstrap, self-hosted-services-selection, free-provider-selection, client-registration, non-interactive-setup |
