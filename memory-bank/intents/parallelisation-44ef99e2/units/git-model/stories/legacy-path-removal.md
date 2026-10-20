---
id: legacy-path-removal
unit: git-model
intent: parallelisation-44ef99e2
status: complete
priority: must
created: 2026-10-19T18:15:00.000Z
assigned_bolt: git-model-migration-44ef99e2
implemented: true
---

# Story: legacy-path-removal

## User Story

**As a** maintainer of `aidlc-git`
**I want** the code paths for intents and bolts without a `git:` block, and for old-schema blocks, removed after the
migration
**So that** there is one schema and one behavior, and an unmigrated artifact fails with a clear instruction instead of
a silent fallback

## Acceptance Criteria

- [ ] **Given** an intent `requirements.md` without a `git:` block, **When** `aidlc-git status --intent <intent-id>`,
  `bolt start`, `integrate`, `commit`, `sync`, `pr prepare` or `intent finish` runs for it, **Then** each exits 3 with
  "intent <intent-id> has no git block of schema aidlc-git-state/v2; convert its git block to schema aidlc-git-state/v2"
- [ ] **Given** an intent block without `schema: aidlc-git-state/v2` (for example with `inception_branch` or
  `base_branch`), **When** the same commands run, **Then** each exits 3 with the same instruction
- [ ] **Given** a `bolt.md` with `status: complete` and no `git:` block, **When** `intent finish <intent-id> --no-fetch`
  runs, **Then** it exits 3 with a failure of check `bolt` naming the bolt and "convert it to schema
  aidlc-git-state/v2", not a warning
- [ ] **Given** the TypeScript sources, **When** `npm run typecheck` runs, **Then** it passes and the `status` result
  types have no `legacy` state value and no `legacy` field of `IntentEntry`, and
  `grep -rn "legacy bolt" integrations/specsmd/src/git` finds no match outside test files
- [ ] **Given** the Bash guard, **When** a hook input creates a branch with an old work name
  (`git switch -c feature/x--construction--a-b--i-12345678`), **Then** it is denied and the message names
  `bolt/<bolt-id>`; **When** a commit or push runs on an existing old-form branch, **Then** the repository git hook
  still accepts it
- [ ] **Given** legacy intent ids without a hash (for example `verification-agents`), **When** any command uses them,
  **Then** they are accepted as before (id format is not part of this removal)
- [ ] **Given** the full test suite of `integrations/specsmd`, **When** `npm run check` runs, **Then** it passes with the
  tests of the removed paths deleted or rewritten to the new behavior

## Technical Notes

- `status` legacy entries: `State` (`integrations/specsmd/src/git/commands/status.ts:24`), `IntentEntry.legacy`
  (`status.ts:43-50`), the no-block branch of `intentEntry` (`status.ts:404-421`), text output `status.ts:445`.
- `intent finish`: legacy bolt warning (`src/git/finish/checks.ts:152-159`) becomes a failure.
- Intent block reading: `readIntentGit` (`src/git/commands/start-context.ts:114-148`) and `readIntegrationIntent`
  (`src/git/commands/integrate-resolve.ts:78-128`) validate the schema marker.
- Branch creation guard: `checkBranchName` (`src/hook/git-rules.ts:2117-2152`) denies kind `work` for created names;
  commit and push checks in `src/hook/git-hook.ts:189-205` keep accepting it.
- Legacy intent ids: `parseIntentId` (`src/git/ids/ids.ts`) returns a `legacy` marker for hashless ids; this stays
  (`CLAUDE.md` section 4).
- Runs after `git-block-migration` has been applied to this repository in the same bolt.

## Dependencies

### Requires
- git-block-migration

### Enables
- None

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| Planned bolt (never started) without a `git:` block | Accepted by `bolt start`; it receives a block at start |
| Complete bolt of a finished intent with `branch: null` after migration | Accepted; integration derived from git |
| `aidlc-gate init` for a bolt without `git.base_commit` | Unchanged (gate fallback stays, see out of scope) |
| `status` without `--intent` and one unmigrated intent | Exit 3 naming that intent; other intents are not reported partially |

## Out of Scope

- Skill text branches for intents without a block (`methodology-docs`)
- The `aidlc-gate init` fallback to `HEAD` for bolts without `git.base_commit`
- Removal of commit/push acceptance for existing old-form branches
