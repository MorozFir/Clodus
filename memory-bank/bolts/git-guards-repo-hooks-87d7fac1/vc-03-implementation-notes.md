---
stage: implement
bolt: git-guards-repo-hooks-87d7fac1
created: 2026-10-11T04:50:00Z
---

# Implementation Notes - git-guards

## Summary

The three tracked `sh` wrappers, the hook rules behind `aidlc-hook git-hook <name>`, the command `aidlc-git hooks
install|uninstall|status` and the Bash guard rule `hooks-config` were implemented. The hook rules reuse the validator, the
branch classifier and the configuration loader of the Bash guard, so the hooks, the CLI and the guard apply one rule set.

## Files Changed

- [x] `integrations/specsmd/src/hook/git-hook.ts` - `runGitHook`: usage check (exit 2), repository and `git.yaml` loading (invalid file refuses with the joined error paths), `commit-msg` with cleanup resolution, `pre-commit` on the current branch, `pre-push` per ref line; output is one line per problem `git hook [<rule>]: <text>`.
- [x] `integrations/specsmd/src/bin/aidlc-hook.ts` - routes the entry `git-hook` to `runGitHook` before the JSON protocol; `hook-cli.ts` is unchanged.
- [x] `integrations/specsmd/src/git/commands/hooks.ts` - `install`, `uninstall`, `status` on `core.hooksPath` (local scope) and the marker `aidlc.hooksInstalled`; six states of `status`, exit 3 for `changed`, `missing`, `incomplete`.
- [x] `integrations/specsmd/src/git/cli.ts` - registration of `createHooksCommand()` (already present from the stub step, no further change).
- [x] `integrations/specsmd/src/hook/git-rules.ts` - rule `hooks-config` (writes of `core.hooksPath` and the marker through `git config`, `git -c`, `--config-env`, environment variables; `--no-verify` and `commit -n`), evaluated before `human-only`; `EXPECTED_NAMES`, `loadConfig` and `ConfigResult` exported, existing behaviour unchanged.
- [x] `integrations/specsmd/githooks/commit-msg`, `pre-commit`, `pre-push` - POSIX `sh` wrappers (mode 755): resolve the package directory from `$0`, refuse with exit 1 and `npm ci` guidance when `dist/bin/aidlc-hook.js` is missing, otherwise `exec node ... git-hook <name> "$@"`.

## Decisions

- **Cleanup resolution**: `commit.cleanup` strip -> `strip`; scissors -> the hook cuts the scissors tail and validates as `message`; whitespace and verbatim -> `message`; unset or default -> `strip` when the editor template line is present, else `message`. The comment string is `core.commentString`, else `core.commentChar`; `auto` takes the prefix of the template line. The multi-character comment string is passed through the existing `commentChar` option.
- **Rule ids of configuration and system errors**: an invalid `git.yaml` or an unreadable message is reported under `commit-message` for `commit-msg` and under `protected-branch` for the other hooks, so that every line keeps the form `git hook [<rule>]: <text>`.
- **Pre-push**: protected heads are refused for updates and deletions; tags and other non-head refs are accepted; deletion of other heads is accepted; ids must match the hex pattern before they reach `git cat-file` / `git merge-base`; a remote id missing locally or not an ancestor gives `force-push`.
- **Hooks status and uninstall**: the effective `core.hooksPath` is read with its scope; ours means the value resolves to the tracked directory (relative, absolute or with a trailing slash). A value of ours from a non-local scope is refused.
- **Bash guard**: `git config` write forms are detected from option scanning with read options exempt; a dynamic key in a write form is denied; `--no-verify` scanning skips option values so message text is not matched.

## Deviations

- `hooks uninstall` with `core.hooksPath` unset also removes a stale marker `aidlc.hooksInstalled` (the plan only states "nothing to uninstall"); without a marker nothing is written.
- The stub class `NotImplementedError` is removed from `git-hook.ts`; no test imports it.

## Conflicts Raised

None

## Green Gate

- Last green report: not run by this stage
- Attempts in this round: 0

## Dependencies Added

None

## Developer Notes

`hooks install` is never run against this repository by the tests; they use temporary repositories with the isolated git environment. The wrappers need a built `dist`; without it they refuse by design.
