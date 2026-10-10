---
id: generate-hashed-ids
unit: git-cli
intent: git-workflow-87d7fac1
status: complete
priority: must
created: 2026-10-09T11:50:00.000Z
assigned_bolt: git-cli-foundation-87d7fac1
implemented: true
---

# Story: generate-hashed-ids

## User Story

**As a** inception skill step
**I want** `aidlc-git id new` to generate intent and bolt ids per R10
**So that** ids created in different branches never collide by construction

## Acceptance Criteria

- [ ] **Given** `id new --kind intent --slug git-workflow`, **When** it runs twice, **Then** two different ids matching `^git-workflow-[0-9a-f]{8}$`
- [ ] **Given** an intent `git-workflow-87d7fac1` in `memory-bank/intents/`, **When** `id new --kind bolt --intent git-workflow-87d7fac1 --unit git-cli --slug naming` runs, **Then** it returns `git-cli-naming-87d7fac1`
- [ ] **Given** a slug `001-x`, `Foo`, `a--b` or an empty slug, **When** it runs, **Then** exit 2 naming the slug rule
- [ ] **Given** a legacy intent without hash (`verification-agents`), **When** `id new --kind bolt` targets it, **Then** exit 3: bolts of legacy intents keep the legacy format and are not generated
- [ ] **Given** `--kind unit` or `--kind story`, **When** it runs, **Then** it returns the validated slug unchanged

## Requirements

- FR-1

## Technical Notes

- Nonce: `crypto.randomBytes(4)` hex.
- The intent hash is read from the intent directory name and `requirements.md` frontmatter, never from a branch name.
- Pure functions `parseIntentId`, `bolt id = <unit>-<slug>-<hash>` exported for reuse by naming and guards.

## Dependencies

### Requires
- cli-entrypoint-and-exit-codes

### Enables
- check-id-uniqueness
- build-and-validate-branch-names
