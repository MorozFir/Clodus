---
id: cache-ttl
unit: core
intent: workspace
status: ready
priority: should
---

# Story: cache-ttl

## User Story

**As a** user of rendered wiki pages
**I want** cached renders to expire after five minutes
**So that** edits become visible without a restart

## Acceptance Criteria

- [ ] **AC-1**: **Given** an entry younger than the TTL (default 5 minutes), **When** it is read, **Then** its value is returned; a missing entry yields undefined
- [ ] **AC-2**: **Given** an entry exactly TTL old, **When** it is read, **Then** it is treated as expired
- [ ] **AC-3**: **Given** a custom TTL, **When** an entry is read, **Then** the custom TTL is used

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| clock moved backwards (now < storedAt) | entry is fresh |
