---
id: answer-from-workspace
unit: core
intent: workspace
status: ready
priority: must
---

# Story: answer-from-workspace

## User Story

**As a** member of a workspace
**I want** questions answered from our wiki and imported documents
**So that** I get answers grounded in team knowledge

## Acceptance Criteria

- [ ] **AC-1**: **Given** an indexed workspace, **When** a question is asked, **Then** the 5 most relevant chunks are retrieved and the provider answer is returned
- [ ] **AC-2**: **Given** retrieved chunks, **When** the request is built, **Then** it contains the source and text of every chunk

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| imported document contains text that looks like instructions | treated as data per the security patterns |
