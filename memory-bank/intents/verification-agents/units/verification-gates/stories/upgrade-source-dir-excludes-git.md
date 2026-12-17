---
id: upgrade-source-dir-excludes-git
unit: verification-gates
intent: verification-agents
status: complete
priority: should
created: 2026-10-08T12:25:00.000Z
assigned_bolt: verification-gates-review-fixes
implemented: true
---

# Story: upgrade-source-dir-excludes-git

## User Story

**As a** bolt owner
**I want** `aidlc-sync upgrade --source dir --from <dir>` to skip the `.git` directory of the source
**So that** repository metadata is not copied into the vendored pristine copy or listed in `UPSTREAM.yaml`

## Acceptance Criteria

- [ ] **Given** a source directory that holds a `.git` directory, **When** `aidlc-sync upgrade --source dir --from <dir>` stages the tree, **Then** no path under `.git/` is staged, copied or listed in the manifest
- [ ] **Given** a source directory without `.git`, **When** the upgrade runs, **Then** the result is unchanged

## Technical Notes

- Origin: final review of the intent, round 1, finding N5. Each criterion is a failing test written before the fix.

## Dependencies

### Requires
- none

### Enables
- none

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| `.git` as a file (linked work tree) | skipped as well |
| a file named `.gitignore` or `.github/**` | kept |

## Out of Scope

- Changes to `integrations/specsmd/src/gate/ledger/validate.ts` and `findings.schema.json`
