---
id: retry-fetches
unit: core
intent: workspace
status: ready
priority: should
---

# Story: retry-fetches

## User Story

**As an** operator of the document importer
**I want** failed fetches retried with exponential backoff
**So that** short outages of a source do not abort an import

## Acceptance Criteria

- [ ] **AC-1**: **Given** a policy (attempts N, base delay B, max delay M), **When** the operation keeps failing, **Then** it is called at most N times, waiting B, 2B, 4B, ... capped at M between calls, and the last error is returned wrapped
- [ ] **AC-2**: **Given** a context cancelled before the start or during a wait, **When** retrying, **Then** no further call is made and the returned error matches both the context error and, during a wait, the last operation error
- [ ] **AC-3**: **Given** a policy with N < 1, B <= 0 or M < B, **When** `Do` is called, **Then** `ErrInvalidPolicy` is returned and the operation is not called

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| success on the first call | no wait |
| very large M | delays never overflow |
