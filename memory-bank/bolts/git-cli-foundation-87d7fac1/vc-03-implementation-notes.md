---
stage: implement
bolt: git-cli-foundation-87d7fac1
created: 2026-10-10T13:15:00Z
---

# Implementation Notes - git-cli

## Summary

The `aidlc-git` binary now dispatches `id new` and `id check`, loads and validates `memory-bank/git.yaml` (schema
`aidlc-git/v1`), generates hashed ids, checks id uniqueness across the work tree, the remote base branch, branch names
and worktrees, builds and classifies branch names, and validates commit messages against the `commit:` section. The
locked tests pass in the green gate (exit 0, attempt 1).

## Files Changed

- [x] `integrations/specsmd/src/git/cli.ts` - command tree `id new` / `id check`; repository root resolution (refusal with exit 3 outside a repository); refusals become `problems` in the JSON result and an error line on stderr; `id check` maps free/taken/incomplete to exit 0/4/5, logs warnings, has `--no-fetch`.
- [x] `integrations/specsmd/src/git/errors.ts` - new `RefusalError` (exit 3) shared by the modules.
- [x] `integrations/specsmd/src/git/config/config.ts` - defaults, YAML loading, validation collecting every error with its JSON path, `GitConfigError` (exit 7); `worktree_root` resolves to the parent of the work tree when absent or null.
- [x] `integrations/specsmd/src/git/ids/ids.ts` - slug validation, intent id generation from 4 random bytes, intent id parsing, bolt id generation from the intent hash, bolt segment.
- [x] `integrations/specsmd/src/git/ids/check.ts` - fetch with prune, search in the work tree, in `<remote>/<base>` via `ls-tree`, in branch names, in branch trees (units, stories) and in worktree branches.
- [x] `integrations/specsmd/src/git/rules/branch-names.ts` - branch name builder with the length refusal, classifier, worktree directory name.
- [x] `integrations/specsmd/src/git/rules/commit-message.ts` - subject, scope, body, default merge message and forbidden pattern checks; no length rule.
- [x] `integrations/specsmd/src/bin/aidlc-git.ts` - unchanged (entry point already present).
- [x] `integrations/specsmd/src/shared/exit-codes.ts` - unchanged (`GIT_EXIT` already held the final table).
- [x] `integrations/specsmd/bin/aidlc-git` - POSIX launcher, same as `bin/aidlc-sync` with the name changed.
- [x] `integrations/specsmd/package.json` - `bin` entry `aidlc-git`.
- [x] `integrations/specsmd/src/schema/git-config.schema.json` - JSON schema of `aidlc-git/v1`.
- [x] `memory-bank/git.yaml` - project configuration with every key, bilingual header, the two built-in signature patterns and the five product-name patterns.

## Decisions

- **Slug rule**: `validateSlug` rejects a first segment made only of digits (ordinal prefix such as `001-x`) in addition to the kebab-case pattern; existing ids (`assertIdentifier`) only need the kebab-case pattern, so legacy ids with ordinals can still be checked and used in branch names.
- **Refusals via outcome, not thrown to the framework**: a thrown error would produce `error` instead of `problems` in `--json`; `RefusalError` is caught at the command boundary and returned as an outcome.
- **Location format of `id check`**: matched directories report their direct children (so a location of an intent names `requirements.md`); base and branch trees use `<ref>:<path>`; branch names use `local branch <name>` / `remote branch <name>`; worktrees use `worktree <path> (branch <name>)`. The remote name is stripped from remote branch names before segment matching.
- **Unit and story checks** search branch trees (all local and remote branches), not branch names; intent and bolt checks search branch names and worktree branches only.
- **Base branch missing locally** (never fetched) is reported as a warning and makes the status `incomplete`.
- **Intent hash check**: the `intent` key of `requirements.md` must equal the full intent id (directory name).
- **Commit subject form**: `<type>(<scope>)[!]: <summary>` with a mandatory space after the colon; lines of the body starting with `#` are ignored.

## Deviations

None.

## Conflicts Raised

None.

## Green Gate

- Last green report: `verification/gates/green-0-1.json`
- Attempts in this round: 1

## Dependencies Added

None.

## Developer Notes

`worktree_root` is returned as an absolute path by `loadGitConfig`; `DEFAULT_GIT_CONFIG` keeps `null`. Invalid regular expressions in `forbidden_patterns` are rejected at load time; `validateCommitMessage` throws `GitConfigError` if it is given an unvalidated configuration with such a pattern.
