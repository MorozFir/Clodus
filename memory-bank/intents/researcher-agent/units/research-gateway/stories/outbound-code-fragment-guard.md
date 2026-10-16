---
id: outbound-code-fragment-guard
unit: research-gateway
intent: researcher-agent
status: complete
priority: must
created: 2026-10-09T12:40:00.000Z
assigned_bolt: research-gateway-guard
implemented: true
---

# Story: outbound-code-fragment-guard

## User Story

**As a** developer in an enterprise repository
**I want** queries containing verbatim repository code rejected
**So that** proprietary source code is not sent to search providers

## Acceptance Criteria

- [ ] **Given** a query with a contiguous fragment of at least `research.guard.max_code_fragment` characters (default 80) that occurs verbatim in a tracked file, **When** guarded, **Then** it is rejected with reason `code-fragment` and the file path
- [ ] **Given** a query with a short identifier (function or package name), **When** guarded, **Then** it passes
- [ ] **Given** a repository change, **When** the next query is guarded, **Then** the fragment index reflects the current tracked files

## Technical Notes

- Index of normalized lines/shingles of `git ls-files` content built lazily and cached by content hash.

## Dependencies

### Requires
- class-routing-and-fallback

### Enables
- cross-client-e2e

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| very large repository | index build bounded; files over size limit and binary files skipped |
