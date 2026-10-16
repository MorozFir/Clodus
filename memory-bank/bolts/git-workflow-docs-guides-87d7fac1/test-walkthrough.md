---
stage: test
bolt: git-workflow-docs-guides-87d7fac1
created: 2026-10-11T12:31:00Z
---

## Test Report: git-workflow-docs

### Summary

- **Tests**: 6/6 checks passed (documentation bolt: no automated test suite; the checks are scripted and manual)
- **Coverage**: not applicable

### Test Files

- [x] Structure parity check (headings, table rows, list items and fenced blocks of each EN/RU pair, five pairs) - identical
- [x] Coverage check (every command, every `--option` of `src/git/commands`, every `git.yaml` key and every exit code `0`-`7` appear in `cli.md` / `configuration.md` of both languages) - complete
- [x] Documentation gate of `aidlc-git intent finish` (`checkDocsMirror`, `scanForbiddenPatterns` of the built package over the diff of the bolt against the topic tip, with the project `commit.forbidden_patterns`) - no failures
- [x] Link check (relative links of the new pages and of both README files resolve) - no broken links
- [x] Behavior spot checks on a temporary repository with the built `aidlc-git` (`config init` twice, ordinal slug, `id check --no-fetch`, `publish` without selector) - outputs and exit codes match the guides
- [x] Hooks guide re-check against branch `feature/git-workflow--construction--git-guards-repo-hooks--git-workflow-87d7fac1` (tip `a8e9164`: hooks, `hooks install|uninstall|status`, rule `hooks-config`) - consistent

### Acceptance Criteria Validation

- ✅ **git-workflow-guide**: `workflow.md` (EN/RU, identical structure) covers topic, inception, construction, operations, integration, finish, release and hotfix with commands
- ✅ **git-cli-reference**: `cli.md` and `configuration.md` list every command, option, exit code and configuration key with defaults
- ✅ **git-hooks-installation-guide**: `hooks.md` covers rules, installation, removal, troubleshooting of refused commits and pushes, conflict handling after `integrate`
- ✅ **readme-git-workflow**: `README.md` and `README.ru.md` have a short section with links to `docs/<lang>/git/`, the id format and the Orca behavior

### Issues Found

- The root `vitest.config.ts` is not described under `docs/*/verification` although the task assumed it; `workflow.md` states it in one sentence and links the gate notes. The verification pages are outside the owned paths.
- The parallel bolt `git-guards-repo-hooks-87d7fac1` was in its verification loop (round 1, open findings about `hooks-config` coverage, the stale marker on `hooks uninstall` and merge editor templates) when this report was written. The guide describes the stable surface; a finding fix that widens the `hooks-config` coverage or changes `hooks uninstall` needs a matching update of `hooks.md` in both languages.

### Notes

Stage checkpoint approved by Egor Morozov (delegated).
