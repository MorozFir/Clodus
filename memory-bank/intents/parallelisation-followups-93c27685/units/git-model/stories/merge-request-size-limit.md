---
id: merge-request-size-limit
unit: git-model
intent: parallelisation-followups-93c27685
status: complete
priority: must
created: 2026-10-30T15:00:00.000Z
assigned_bolt: git-model-merge-request-93c27685
implemented: true
---

# Story: merge-request-size-limit

## User Story

**As a** developer opening a pull request
**I want** `aidlc-git intent finish` to keep the merge request text within the host limit
**So that** `gh pr create --body-file` does not fail

## Acceptance Criteria

- [ ] **Given** a generated body above the configurable limit (default 65536 characters), **When** the text is built, **Then** modules with more than a threshold of files are listed as counts per status and directory, and files of `memory-bank/` bolts and intents outside the finished intent as one summary line
- [ ] **Given** the condensed body, **When** written, **Then** the full per-file list stays in the merge request file
- [ ] **Given** any generated file list, **When** the body is built, **Then** the result never exceeds the limit (property test)

## Technical Notes

- FR-9 Must. Limit key in `memory-bank/git.yaml` and `git-config.schema.json`.

## Dependencies

### Requires
- git-integration-robustness

### Enables
- none
