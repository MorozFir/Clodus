---
stage: plan
bolt: worker-profile-edit-rules-3bf017c1
created: 2026-12-15T17:17:32Z
---

## Implementation Plan: worker-profile

### Objective
Emit only `Edit(...)` path rules in the worker permission profile (`WRITE_TOOLS` in `integrations/specsmd/src/run/profile.ts`) and cover the rule set with profile tests, so a worker starts without `Write(...)` "never matches" warnings.

### Deliverables
- `integrations/specsmd/src/run/profile.ts`: `WRITE_TOOLS` contains only `Edit`.
- `integrations/specsmd/src/run/profile.test.ts`: tests assert no `Write(` rule in `permissions.allow` or `permissions.deny`, and that every allowed and denied path pattern keeps its `Edit(...)` rule.

### Dependencies
- Story `edit-only-path-rules` (FR-9): acceptance criteria, scope and owned paths.
- Existing profile builder `buildPermissionProfile`, stage path helper and test fixtures of `profile.test.ts`; no new dependency.

### Technical Approach
Reduce the tool list used by `writeRules` to `Edit` alone; both allow rules (stage paths inside the worktree) and deny rules (gate-owned files, `.claude/**`, `run-state.json` in the bolt worktree and the coordinator root) keep their path patterns unchanged. Add focused assertions in `profile.test.ts` against a directly built profile and a started run: no generated rule starts with `Write(`, and the expected `Edit(` rules exist for every allow and deny path pattern. Run the profile and hook worker-profile tests, typecheck, lint and format check; no other source file changes.

### Acceptance Criteria
- [ ] **AC-1**: `permissions.allow` and `permissions.deny` of a generated profile contain no `Write(` entry.
- [ ] **AC-2**: every path pattern that had a `Write(...)` entry before has its `Edit(...)` entry (allow: worktree paths; deny: verification state, findings, test lock, conflicts, gates, `.claude/**`, `run-state.json` in the bolt worktree and the coordinator root).
- [ ] **AC-3**: existing hook tests for Write, Edit, MultiEdit and NotebookEdit on guarded paths pass unchanged.
