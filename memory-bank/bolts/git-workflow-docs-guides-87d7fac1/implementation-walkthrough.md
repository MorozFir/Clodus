---
stage: implement
bolt: git-workflow-docs-guides-87d7fac1
created: 2026-10-11T13:10:00Z
---

## Implementation Walkthrough: git-workflow-docs

### Summary

Four guides were written in English and mirrored in Russian under `docs/en/git/` and `docs/ru/git/`, and the README
files received a short section on the git workflow with the id format and the Orca behavior. The text follows the
structure and tone of `docs/en/verification`: numbered sections, tables for keys and options, fenced examples.

### Structure Overview

- `workflow.md` is the lifecycle: ids and branch names, worktree providers, recorded state, the steps of an intent from
  topic start to publish, conflicts after integrate, release and hotfix, commit and MR/PR text.
- `cli.md` is the command reference: global options, exit codes, one subsection per command.
- `configuration.md` is the reference of `memory-bank/git.yaml` including the `commit:` section and `config init`.
- `hooks.md` covers the Bash guard rules, the repository hooks, installation and removal, troubleshooting and conflicts.
- README sections link to the guides of their language.

### Completed Work

- [x] `docs/en/git/workflow.md` - lifecycle of an intent, identifiers, providers, release, hotfix, publish
- [x] `docs/ru/git/workflow.md` - Russian mirror, same sections, tables and examples
- [x] `docs/en/git/cli.md` - every `aidlc-git` command with options, refusals, results and exit codes
- [x] `docs/ru/git/cli.md` - Russian mirror
- [x] `docs/en/git/configuration.md` - every `git.yaml` key with defaults, validation, `config init`
- [x] `docs/ru/git/configuration.md` - Russian mirror
- [x] `docs/en/git/hooks.md` - guard rules, repository hooks, installation, troubleshooting, conflicts
- [x] `docs/ru/git/hooks.md` - Russian mirror
- [x] `README.md` - section "Git workflow", documentation links, contributing link
- [x] `README.ru.md` - Russian mirror

### Key Decisions

- **Facts from the sources**: commands, options, refusals and result fields were read from `integrations/specsmd/src/git`
  and `integrations/specsmd/src/hook`, not from the requirements text, so the guides describe the delivered behavior.
- **Hooks from the parallel bolt**: the hooks guide was written from the branch of `git-guards-repo-hooks-87d7fac1`
  (read with `git show`) and is re-checked against it in the test stage.
- **Root vitest configuration**: it is not documented under `docs/*/verification`, which this bolt does not own, so
  `workflow.md` states it in one sentence next to the links to the gate notes.
- **No product names**: the default `forbidden_patterns` are quoted; the product-name patterns of this project are not
  listed in the guides.

### Deviations from Plan

None.

### Dependencies Added

None.

### Developer Notes

Examples write `aidlc-git` for `integrations/specsmd/bin/aidlc-git`. When a command or a key changes, update both
language versions in the same commit; `aidlc-git intent finish` refuses an unpaired change.
