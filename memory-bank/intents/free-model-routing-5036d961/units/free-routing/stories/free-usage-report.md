---
id: free-usage-report
unit: free-routing
intent: free-model-routing-5036d961
status: complete
priority: should
created: 2026-12-15T08:21:39.000Z
assigned_bolt: free-routing-fallback-5036d961
implemented: true
---

# Story: free-usage-report

Requirement: FR-6

## User Story

As a developer, I want to see how many stages ran on free models and how many fell back, so that I can judge the savings.

## Acceptance Criteria

- [ ] **AC-1**: Given run records, when the usage report is produced, then rows are grouped by client and model, and `opencode` rows show runs, successful runs and fallbacks separately.
- [ ] **AC-2**: Each fallback record carries `fallback_from: opencode/<model>` and the reason class.
- [ ] **AC-3**: With `audit_log: off` the report states that records are unavailable instead of printing zeros.
