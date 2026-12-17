---
stage: implement
bolt: guards-docs-sync-6d7e2dab
created: 2026-12-14T20:40:00Z
---

## Implementation Walkthrough: guards-docs

### Summary

The guards of the intent are documented in English and Russian with the same structure. A new index page lists every guard, the supply chain checks and the accepted limits; existing pages received the sections that describe each guard where it is operated.

### Structure Overview

Behavior was read from the shipped code and settings of each required bolt. Each page gained the same sections, tables and code blocks in both languages.

### Completed Work

- [x] `docs/en/guards.md`, `docs/ru/guards.md` - new index: guards and pages, make audit, image digest pin, dependency review skill, notices, accepted limits
- [x] `docs/*/git/hooks.md` - section 4.1 commit scans: secret, unicode, personal-path rules, allow-list, pinned gitleaks
- [x] `docs/*/git/cli.md` - integrate suite, rollback, `--skip-suite --reason`; intent finish suite gate and check configuration section
- [x] `docs/*/git/configuration.md` - `suite` key and `suite.commands`, `suite.trusted_ignored_paths`
- [x] `docs/*/verification/configuration.md` - sections 6.6 MCP policy and grants, 6.7 check configuration protection
- [x] `docs/*/execution/configuration.md` - `aidlc-run mcp grant --tool`, worker launch notes; `audit_log` key confirmed present in both languages
- [x] `docs/*/cost-visibility.md`, `docs/*/approval-binding.md` - existing, unchanged, linked from the index
- [x] `README.md`, `README.ru.md` - links to the guard pages

### Key Decisions

- **One index page**: guards that span several pages get one entry point and one list of accepted limits.
- **Existing pages extended in place**: no renumbering of sections, so existing links stay valid.

### Deviations from Plan

None.

### Dependencies Added

None.

### Developer Notes

Source facts: `memory-bank/mcp-policy.yaml`, `Makefile` target `audit`, `deploy/compose.yaml`, `memory-bank/git.yaml`, `integrations/specsmd/src/hook/` and `src/git/`.
