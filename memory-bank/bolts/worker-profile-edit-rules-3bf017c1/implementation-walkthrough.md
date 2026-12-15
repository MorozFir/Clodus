---
stage: implement
bolt: worker-profile-edit-rules-3bf017c1
created: 2026-12-15T17:22:56Z
---

## Implementation Walkthrough: worker-profile

### Summary

The worker permission profile now emits path rules only for the `Edit` tool, so generated allow and deny lists contain no `Write(...)` entries while every allowed and denied path pattern keeps its `Edit(...)` rule. Two profile tests cover the absence of `Write(` rules and the preserved `Edit(` coverage for both directly built and started-run profiles.

### Structure Overview

The profile builder keeps a single list of write tools used for both allow rules (stage paths inside the worktree) and deny rules (gate-owned verification files, `.claude` directory and `run-state.json` in the worktree and the coordinator root). The hook's rule matcher already applies `Edit(...)` rules to every write tool, so hook behavior stays unchanged. The new tests reuse the existing direct-profile helper and started-run fixture of the profile test file.

### Completed Work

- [x] `integrations/specsmd/src/run/profile.ts` - limits write path rules to the `Edit` tool with an updated bilingual comment.
- [x] `integrations/specsmd/src/run/profile.test.ts` - adds tests for the edit-only allow and deny rules of directly built and started profiles.

### Key Decisions

- **Keep the hook matcher unchanged**: the hook matches all write tools against `Edit(...)` rules, so reducing the profile tool list is enough and existing hook tests stay green.
- **Cover both profile paths in tests**: assertions run against a directly built profile and a profile written by a started run, plus a full list of allow and deny path patterns.

### Deviations from Plan

None

### Dependencies Added

- [x] None

### Developer Notes

- `npm run format:check -w integrations/specsmd` reports a pre-existing formatting issue in `src/hook/stop-hook-session-identity.test.ts`, outside this bolt's owned paths; the two owned files pass Prettier, typecheck, lint and the targeted profile and hook tests.
