---
id: opencode-client-profile
unit: opencode-client
intent: free-model-routing-5036d961
status: complete
priority: must
created: 2026-12-15T08:21:39.000Z
assigned_bolt: opencode-client-profile-5036d961
implemented: true
---

# Story: opencode-client-profile

Requirement: FR-1

## User Story

As a developer, I want `opencode` to be a known client of model selection, so that stages can be resolved to its free models and launched through Orca.

## Acceptance Criteria

- [ ] **AC-1**: Given the catalogue, when it is loaded, then client `opencode` exists with `executor_kinds: [orca]`, `orca_agent: opencode`, `list_command: [opencode, models]` and a probe command built as an argument array.
- [ ] **AC-2**: Given a project config with `clients.opencode.tiers.free.models`, when it is validated, then it passes; the same config without `opencode` also passes and resolves exactly as before (snapshot of current resolve outputs unchanged).
- [ ] **AC-3**: Given a resolved stage for client `opencode`, when `aidlc-run` builds the Orca launch, then the arguments contain `--agent opencode --model <id>` and never `--effort`.
- [ ] **AC-4**: Given a stage whose executor must be a native subagent, when it is resolved for `opencode`, then resolution refuses the client with a message naming the missing executor kind.
