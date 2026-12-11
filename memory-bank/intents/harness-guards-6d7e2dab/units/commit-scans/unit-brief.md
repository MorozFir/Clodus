---
unit: commit-scans
intent: harness-guards-6d7e2dab
phase: inception
status: complete
unit_type: cli
default_bolt_type: tdd-verified-construction-bolt
created: 2026-11-06T15:43:38.000Z
updated: 2026-11-06T15:43:38.000Z
---

# Unit Brief: commit-scans

## Purpose

Refuse secrets, invisible Unicode and personal paths in staged changes.

## Scope

### In Scope
- one rule source for Go and TypeScript
- scan of added lines in `pre-commit`
- optional `gitleaks`
- Unicode and path scans

### Out of Scope
- scan of existing history
- secret rotation

## Assigned Requirements

| FR | Requirement | Priority |
|----|-------------|----------|
| FR-6 | Secret scan of commits | Must |
| FR-11 | Invisible Unicode scan | Should |
| FR-12 | Personal path scan | Should |

## Domain Concepts

### Key Entities
| Entity | Description | Attributes |
|--------|-------------|------------|
| ScanFinding | one refused line | file, line, rule id |
| ScanAllowList | reviewed exclusions | path, reason |

## Enforcement

The git hook refuses the commit, so the check also covers commits made outside an agent session.

## Story Summary

| Metric | Count |
|--------|-------|
| Total Stories | 5 |
| Must Have | 2 |
| Should Have | 3 |
| Could Have | 0 |

### Stories
- [ ] **shared-secret-rules**: one source of secret rules - Must - Planned
- [ ] **staged-secret-refused**: a secret refused before the commit exists - Must - Planned
- [ ] **gitleaks-optional**: `gitleaks` used when installed - Should - Planned
- [ ] **invisible-unicode-refused**: hidden characters refused in agent files - Should - Planned
- [ ] **personal-path-refused**: personal paths refused in public files - Should - Planned
