---
id: cli-entrypoint-and-exit-codes
unit: git-cli
intent: git-workflow-87d7fac1
status: complete
priority: must
created: 2026-10-09T11:50:00.000Z
assigned_bolt: git-cli-foundation-87d7fac1
implemented: true
---

# Story: cli-entrypoint-and-exit-codes

## User Story

**As a** developer or skill step
**I want** an `aidlc-git` binary with subcommand dispatch, `--json`, logging and a dedicated exit-code table
**So that** every git operation has one entry point with the conventions of `aidlc-gate` and `aidlc-sync`

## Acceptance Criteria

- [ ] **Given** `aidlc-git --help`, **When** it runs, **Then** exit 0 and the command list is printed
- [ ] **Given** an unknown subcommand or a missing required option, **When** it runs, **Then** exit 2 (usage) with the expected form
- [ ] **Given** any command with `--json`, **When** it completes or refuses, **Then** stdout holds one JSON object with `ok`, `command`, `result` or `problems`
- [ ] **Given** the package is built, **When** `integrations/specsmd/bin/aidlc-git` is invoked, **Then** it starts `dist/bin/aidlc-git.js` like the existing launchers

## Requirements

- FR-1, FR-2, FR-19

## Technical Notes

- `GIT_EXIT` in `src/shared/exit-codes.ts`: OK 0, ERROR 1, USAGE 2, REFUSED 3, TAKEN 4, INCOMPLETE 5, CONFLICT 6, CONFIG 7 (final numbers fixed in the plan stage).
- Reuse `src/shared/cli.ts`, `log.ts`, `errors.ts`, `exec.ts` (argv only).
- `bin` entry `aidlc-git` in `integrations/specsmd/package.json`.

## Dependencies

### Requires
- None

### Enables
- git-config-schema
- generate-hashed-ids
- record-git-state

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| Command run outside a git repository | exit 3 with the reason |
