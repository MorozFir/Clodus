---
id: integration-state-from-git
unit: git-model
intent: parallelisation-44ef99e2
status: complete
priority: must
created: 2026-10-19T18:15:00.000Z
assigned_bolt: git-model-integration-44ef99e2
implemented: true
---

# Story: integration-state-from-git

## User Story

**As a** coordinator and developer
**I want** the integrated state of a bolt to be derived from the topic history (trailer `Bolt: <bolt-id>` on a
reachable commit) instead of a frontmatter field
**So that** `bolt start`, `status` and `intent finish` agree with git without record commits, and no code parses ids
out of branch names (rule R1 of `git-workflow-87d7fac1`)

## Acceptance Criteria

- [ ] **Given** a bolt `B` with `requires_bolts: [A]` and a commit reachable from `refs/heads/<topic_branch>` whose
  trailer `Bolt` equals `A`, **When** `aidlc-git bolt start B` runs, **Then** the dependency check passes; **Given** no
  such commit, **When** it runs, **Then** it exits 3 naming `A` as not integrated into the topic branch
- [ ] **Given** `bolt.md` of `A` at the topic tip with a leftover `git.integrated_commit` that is reachable from the
  topic, and no commit with trailer `Bolt: A`, **When** the dependency check, `status` or `intent finish` evaluates
  `A`, **Then** `A` is not integrated (the field is ignored)
- [ ] **Given** commits whose trailer values are `A-x`, ` A ` inside a body line that is not a trailer, or a trailer
  `Bolt: A` on a commit that is not reachable from the topic, **When** the integration of `A` is looked up, **Then**
  none of them counts
- [ ] **Given** a commit with subject `merge(<intent-id>): integrate bolt A` reachable from the topic, where
  `<intent-id>` is the `intent` of `A`'s `bolt.md` (merges made before the trailer existed), **When** the integration
  of `A` is looked up, **Then** it counts as the integration commit of `A`
- [ ] **Given** an intent with: an isolated bolt merged with a trailer, an isolated bolt with `bolt/<id>` present and no
  trailer merge, an isolated bolt merged whose branch received commits after the merge, a completed session bolt
  whose completion commit carries the trailer, and a bolt whose recorded branch is absent and not merged, **When**
  `aidlc-git status --intent <intent-id>` runs, **Then** their states are `integrated`, `unmerged`, `unmerged`,
  `integrated` and `missing`, each `integrated` entry reports `merge_commit` as the commit found, and the result has no
  `integrated_commit` field
- [ ] **Given** an intent with every bolt `complete` and integrated by trailer, **When**
  `aidlc-git intent finish <intent-id> --no-fetch` runs in the topic worktree, **Then** the bolt checks pass;
  **Given** one complete bolt without a reachable integration commit, **Then** it exits 3 with a failure of check
  `integration` naming that bolt
- [ ] **Given** branches `bolt/<id-of-another-intent>` and an old-form work branch that names this intent but is not
  recorded in any `bolt.md` of the intent, **When** `intent finish` checks unmerged branches, **Then** only branches
  recorded in `git.branch` of the intent's `bolt.md` files are checked, and neither branch is reported
- [ ] **Given** the TypeScript sources, **When** `npm run typecheck` runs, **Then** it passes and
  `BranchClassification` (`src/git/rules/branch-names.ts`) has no `intent`, `stage`, `segment` or `topic` property, so
  no caller can read an id from a branch name

## Technical Notes

- One shared lookup, for example `integrationOf(root, boltId, intent, ref)`: walks `git log --format=%H%x00%(trailers:key=Bolt,valueonly,separator=%x00)%x00%s <ref>`
  (or equivalent plumbing), exact match of the trailer value; historical subject match only with the bolt's own
  intent id. Reference ref: the local `topic_branch` when it exists, otherwise `HEAD`.
- `bolt start` dependency check: `notIntegrated` (`integrations/specsmd/src/git/commands/start.ts:280-308`) and the
  `integrated_commit` refusal (`start.ts:383-392`).
- `status`: `relatedBranches` and `boltIdOfBranch` parse names (`src/git/commands/status.ts:99-133`), `boltEntry`
  builds old names and reads `integrated_commit` (`status.ts:326-369`); bolts are enumerated from `bolt.md` files of
  the trees and the recorded branches instead.
- `intent finish`: `checkBoltRecords` (`src/git/finish/checks.ts:106-182`) reads `integrated_commit`;
  `checkWorkBranches` (`checks.ts:266-300`) classifies names into intents (`checks.ts:290`).
- Other name parsers to remove: `assertOwnWorkBranch` (`src/git/commands/integrate-resolve.ts:224-258`), the id check
  matcher (`src/git/ids/check.ts:180-208`), which compares built names instead.
- Session bolt trailer comes from `session-bolt-on-topic`; merge trailer from `single-merge-integration`.

## Dependencies

### Requires
- single-merge-integration
- session-bolt-on-topic

### Enables
- upstream-sync-policy
- git-block-migration

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| Two commits carry `Bolt: A` (re-integration after a revert) | The newest reachable one is reported |
| Revert of an integration merge | Still `integrated` (ancestry only); documented limitation |
| Topic branch absent locally (finished intent) | Lookup uses `HEAD` |
| Bolt id with a legacy form (no hash) | Exact trailer match, no hash handling |
| History walk fails (corrupt repository) | `status` reports `unknown` with the reason; `bolt start` and `intent finish` exit 3 |

## Out of Scope

- Migration of stored `integrated_commit` values (`git-block-migration`)
- Removal of the `legacy` state for intents without a block (`legacy-path-removal`)
