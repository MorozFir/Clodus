---
stage: plan
bolt: guards-docs-sync-6d7e2dab
created: 2026-12-14T20:30:00Z
---

## Implementation Plan: guards-docs

### Objective
Document the guards of intent harness-guards-6d7e2dab in docs/en and docs/ru with identical structure and content.

### Deliverables
- Commit scans, project suite, MCP policy and grants, check configuration protection, worker launch, supply chain (make audit, image digest pin) and accepted limits in the existing pages and in a new page guards.md.
- README.md and README.ru.md links to the guard pages.

### Dependencies
- Requirements FR-1 to FR-20 and the merged code of the required bolts: source of the documented behavior.

### Technical Approach
Read the implementation of each guard, add a section or table row per page in both languages, keep headings, tables and code blocks in the same order. Documentation-only: diff, consistency and link checks, no runtime tests (coordinator supplement of 2026-12-14).

### Acceptance Criteria
- [ ] The same files exist in docs/en and docs/ru, with matching headings, tables and code blocks.
- [ ] Pages cover MCP policy and grants, the suite, commit scans, the cost warning, approval digests, audit_log, make audit, the image digest pin and accepted limits.
