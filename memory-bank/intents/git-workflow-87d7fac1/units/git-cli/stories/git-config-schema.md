---
id: git-config-schema
unit: git-cli
intent: git-workflow-87d7fac1
status: complete
priority: must
created: 2026-10-09T11:50:00.000Z
assigned_bolt: git-cli-foundation-87d7fac1
implemented: true
---

# Story: git-config-schema

## User Story

**As a** developer
**I want** `memory-bank/git.yaml` (`aidlc-git/v1`) loaded, validated and merged with defaults
**So that** git behavior is configured in one validated place

## Acceptance Criteria

- [ ] **Given** no `memory-bank/git.yaml`, **When** a command loads the configuration, **Then** defaults apply: `base_branch: dev`, `protected_branches: [main, dev]`, `remote: origin`, `worktree_provider: orca`, `bolt_integration: local-merge`, `merge_strategy: no-ff`, `pr_tool: gh`, `name_max_length: 120`, and `commit:` with `convention: conventional-commits`, `types` of A7, `scope: required`, `body_required: false`, `forbidden_patterns: ["Co-[Aa]uthored-[Bb]y:", "[Gg]enerated (with|by)"]` (attribution signatures; no product names in code), `language: en`, `style` = the text of `CLAUDE.md` section 2
- [ ] **Given** a key with a wrong type or an unknown key, **When** it loads, **Then** exit 7 listing the JSON path of every error
- [ ] **Given** `merge_strategy` other than `no-ff`, **When** it loads, **Then** exit 7 (only `no-ff` is supported)
- [ ] **Given** `commit.convention` other than `conventional-commits`, `commit.scope` other than `required`/`optional` or an invalid regular expression in `commit.forbidden_patterns`, **When** it loads, **Then** exit 7 naming the key
- [ ] **Given** the repository, **When** this bolt completes, **Then** `memory-bank/git.yaml` exists with every key and a bilingual header comment, and its `commit.forbidden_patterns` contains the built-in signature patterns plus the product-name patterns of A8

## Requirements

- FR-19

## Technical Notes

- Schema file `src/schema/git-config.schema.json`, validation like `memory-bank/verification.yaml`.
- `worktree_root` default: the parent directory of the current worktree.

## Dependencies

### Requires
- cli-entrypoint-and-exit-codes

### Enables
- build-and-validate-branch-names
- validate-commit-messages
