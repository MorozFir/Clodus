---
unit: supply-chain
intent: harness-guards-6d7e2dab
phase: inception
status: complete
unit_type: cli
default_bolt_type: simple-construction-bolt
created: 2026-11-06T15:43:38.000Z
updated: 2026-11-06T15:43:38.000Z
---

# Unit Brief: supply-chain

## Purpose

Keep third-party text, dependencies and images traceable, and correct stale statements.

## Scope

### In Scope
- notices (FR-15)
- stale statements (FR-16)
- `make audit` (FR-13)
- review skill and digest pin (FR-14)

### Out of Scope
- scheduled audits
- CI

## Assigned Requirements

| FR | Requirement | Priority |
|----|-------------|----------|
| FR-13 | Dependency audit | Should |
| FR-14 | MCP and image dependency review | Should |
| FR-15 | Third-party notices | Must |
| FR-16 | Stale statements | Should |

## Domain Concepts

### Key Entities
| Entity | Description | Attributes |
|--------|-------------|------------|
| ThirdPartySource | one adapted upstream | repository, commit, license, copyright |

## Enforcement

No restriction is introduced.

## Story Summary

| Metric | Count |
|--------|-------|
| Total Stories | 5 |
| Must Have | 1 |
| Should Have | 4 |
| Could Have | 0 |

### Stories
- [ ] **third-party-notices-scope**: ECC recorded before any text is adapted - Must - Planned
- [ ] **stale-statements**: documents that match the repository - Should - Planned
- [ ] **dependency-audit-target**: one command that audits dependencies - Should - Planned
- [ ] **mcp-dependency-review-skill**: a static review of MCP and image references - Should - Planned
- [ ] **compose-digest-pin**: the SearXNG image pinned by digest - Should - Planned
