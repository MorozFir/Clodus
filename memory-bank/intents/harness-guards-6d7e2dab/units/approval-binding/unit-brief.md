---
unit: approval-binding
intent: harness-guards-6d7e2dab
phase: inception
status: complete
unit_type: cli
default_bolt_type: tdd-verified-construction-bolt
created: 2026-11-06T15:43:38.000Z
updated: 2026-11-06T15:43:38.000Z
---

# Unit Brief: approval-binding

## Purpose

Bind an approval to the content that was reviewed.

## Scope

### In Scope
- digest in `aidlc-gate checkpoint`
- digest in questions and `aidlc-run answer`

### Out of Scope
- inception checkpoints held in conversation

## Assigned Requirements

| FR | Requirement | Priority |
|----|-------------|----------|
| FR-9 | Approval bound to reviewed content | Should |

## Domain Concepts

### Key Entities
| Entity | Description | Attributes |
|--------|-------------|------------|
| ApprovalDigest | SHA-256 of reviewed content | algorithm, value, subject |

## Enforcement

`aidlc-gate` and `aidlc-run` refuse a stale digest themselves.

## Story Summary

| Metric | Count |
|--------|-------|
| Total Stories | 2 |
| Must Have | 0 |
| Should Have | 2 |
| Could Have | 0 |

### Stories
- [ ] **checkpoint-digest**: an approval tied to what I reviewed - Should - Planned
- [ ] **question-artifact-digest**: a stale answer refused - Should - Planned
