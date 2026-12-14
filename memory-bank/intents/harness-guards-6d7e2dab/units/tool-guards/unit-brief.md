---
unit: tool-guards
intent: harness-guards-6d7e2dab
phase: inception
status: complete
unit_type: cli
default_bolt_type: tdd-verified-construction-bolt
created: 2026-11-06T15:43:38.000Z
updated: 2026-11-06T15:43:38.000Z
---

# Unit Brief: tool-guards

## Purpose

Gate what agents may do through tools: MCP write calls, and writes to check configuration.

## Scope

### In Scope
- policy file and its schema (FR-1)
- `^mcp__` matcher and the deny rule (FR-2)
- one-shot grant command (FR-3)
- protected check configuration (FR-10)

### Out of Scope
- Codex enforcement (verifier registry intent)
- classification of tools by inspecting servers

## Assigned Requirements

| FR | Requirement | Priority |
|----|-------------|----------|
| FR-1 | MCP tool policy | Must |
| FR-2 | Enforcement of MCP writes | Must |
| FR-3 | One-shot grant by a human | Must |
| FR-10 | Protection of linter and type-check configuration | Should |

## Domain Concepts

### Key Entities
| Entity | Description | Attributes |
|--------|-------------|------------|
| McpPolicy | read-only tool entries of `memory-bank/mcp-policy.yaml` | schema, read_only |
| McpGrant | one allowed call | tool, developer, created_at, expires_at, used_at |

## Enforcement

The hook is the enforcement point for MCP calls. `aidlc-run mcp grant` refuses by itself under a worker marker; `aidlc-git integrate` refuses a bolt branch that changes protected configuration outside `owned_paths`.

## Story Summary

| Metric | Count |
|--------|-------|
| Total Stories | 5 |
| Must Have | 4 |
| Should Have | 1 |
| Could Have | 0 |

### Stories
- [ ] **mcp-policy-file**: a reviewed list of read-only MCP tools - Must - Planned
- [ ] **mcp-write-denied**: an unlisted MCP tool refused in every mode - Must - Planned
- [ ] **mcp-guard-fails-closed**: any failure of the rule to end in a deny - Must - Planned
- [ ] **mcp-one-shot-grant**: to allow one denied call from my terminal - Must - Planned
- [ ] **check-config-protected**: role runs unable to weaken linters - Should - Planned
