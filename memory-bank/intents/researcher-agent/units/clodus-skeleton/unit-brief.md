---
unit: clodus-skeleton
intent: researcher-agent
phase: inception
status: complete
unit_type: cli
default_bolt_type: tdd-verified-construction-bolt
created: 2026-10-09T12:40:00.000Z
updated: 2026-10-09T12:40:00.000Z
---

# Unit Brief: clodus-skeleton

## Purpose

Provide the Go module and the `clodus` binary skeleton (CLI, MCP stdio server, config, credentials, audit, state) that the `research` module and later modules plug into.

## Scope

### In Scope
- Go module and clodus binary scaffold
- MCP stdio server with tool registry
- Config loading and credential resolution
- Audit log and SQLite state

### Out of Scope
- Research logic
- Streamable HTTP transport
- GoReleaser and CI

---

## Assigned Requirements

| FR | Requirement | Priority |
|----|-------------|----------|
| FR-14 | Minimal clodus skeleton | Must |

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
| go-module-scaffold | Go module and clodus binary scaffold | Must | Planned |
| mcp-stdio-server | MCP stdio server with tool registry | Must | Planned |
| config-and-credentials | Config loading and credential resolution | Must | Planned |
| audit-log-and-state | Audit log and SQLite state | Must | Planned |
| relocate-specsmd-vendor-dir | Relocate specs.md copy out of vendor/ | Must | Planned |

---

## Dependencies

### Depends On
- None

### Depended By
- research-gateway

---

## Technical Context

Go per tech-stack: cobra, uber-go/fx, modelcontextprotocol/go-sdk, ncruces/go-sqlite3.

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
| clodus-skeleton-vendor-relocation | simple-construction-bolt | relocate-specsmd-vendor-dir |
| clodus-skeleton-foundation | tdd-verified-construction-bolt | go-module-scaffold, mcp-stdio-server, config-and-credentials, audit-log-and-state |
