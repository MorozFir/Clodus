---
id: cross-client-e2e
unit: researcher-agent
intent: researcher-agent
status: partial
priority: must
created: 2026-10-09T12:40:00.000Z
assigned_bolt: researcher-agent-integration
implemented: false
---

# Story: cross-client-e2e

## User Story

**As a** maintainer
**I want** the researcher run end-to-end in Claude Code and Codex CLI on benchmark questions
**So that** portability and citation guarantees are proven

## Acceptance Criteria

- [~] **Given** a setup with zero keys (self-hosted and keyless providers only), **When** the agent answers 4 benchmark questions (one per class) in Claude Code and in Codex CLI, **Then** each run returns a schema-valid report
- [~] **Given** those reports, **When** citation verification runs, **Then** 0 citations fail
- [~] **Given** a question containing a secret-like token, **When** run, **Then** the guard rejects the external call and the report states the gap
- [~] **Given** the runs, **When** finished, **Then** transcripts summary, reports and verification output are stored under the intent `research/e2e/`

## Technical Notes

- Run as two parallel Orca workers, one per client.

## Dependencies

### Requires
- keyless-baseline-providers
- citation-verification
- client-registration
- outbound-secret-guard
- outbound-code-fragment-guard
- internal-source-research

### Enables
- None

## Edge Cases

- Covered by the acceptance criteria

## Status

Claude Code part met (`research/e2e/results.md`). Codex CLI criteria are manual and pending the developer (`research/e2e/scenario.md`, section 4). `[~]` marks a criterion met for Claude Code and pending for Codex CLI.
