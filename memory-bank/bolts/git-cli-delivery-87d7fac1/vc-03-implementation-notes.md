---
stage: implement
bolt: git-cli-delivery-87d7fac1
created: 2026-10-11T03:30:00Z
---

# Implementation Notes - git-cli

## Summary

The twelve stub files are replaced by working code: the completion gate and MR/PR file of a topic branch
(`intent finish`, `pr prepare`), the confirmed publication (`publish`), the release and hotfix flows, and `config init`.
The two follow-ups are in: the `integrate` guard against a recorded branch that is not the work branch of the target, and
the confinement of `worktree_root` with the exported `validateGitConfig`. All 55 test files under `src/git` pass
(944 tests); typecheck, lint, prettier check and build are clean.

## Files Changed

- [x] `integrations/specsmd/src/git/finish/semver.ts` - SemVer parsing and validation (exit 3 naming the value), names of release and hotfix branches and of the tag; hotfix names go through the slug rule (exit 2).
- [x] `integrations/specsmd/src/git/finish/pull-request-file.ts` - MR/PR file paths, title and four-section body, atomic write of the Markdown file with frontmatter, and the read back with refusals for a missing file or a wrong schema.
- [x] `integrations/specsmd/src/git/finish/publish-plan.ts` - ordered argv steps of `publish` (branch push with explicit refspec, tag push, one `pr_tool` call per MR/PR in the `gh` shape or the `glab` shape) and POSIX quoting of a command line.
- [x] `integrations/specsmd/src/git/finish/checks.ts` - collection of failures: bolts, units, stage integration records, unmerged work branches of the intent, docs mirror, scan of added lines of `git diff -U0` for the forbidden patterns outside the fixed allowed paths.
- [x] `integrations/specsmd/src/git/commands/topic-file.ts` (new) - shared run of `intent finish` and `pr prepare`: branch and repository checks, fetch, base ref check, completion checks (finish only), validation of the text, file write.
- [x] `integrations/specsmd/src/git/commands/finish.ts` - registration and run of `intent finish`.
- [x] `integrations/specsmd/src/git/commands/pr.ts` - registration and run of `pr prepare`.
- [x] `integrations/specsmd/src/git/commands/publish.ts` - resolution of the selector, source branch, worktree, prepared files and tag; dry run printing and `--confirm` execution of the steps with argv arrays and no shell.
- [x] `integrations/specsmd/src/git/commands/flow.ts` (new) - shared start and finish of release and hotfix: fetch, name and base checks, worktree creation through `ProviderSession`, annotated local tag and the two MR/PR files with rollback of the tag.
- [x] `integrations/specsmd/src/git/commands/release.ts` - registration of `release start|finish`, delegating to `flow.ts`.
- [x] `integrations/specsmd/src/git/commands/hotfix.ts` - registration of `hotfix start|finish`, delegating to `flow.ts`.
- [x] `integrations/specsmd/src/git/commands/config-init.ts` - option validation, text of `memory-bank/git.yaml` with bilingual comment pairs, validation by `validateGitConfig` before writing, exclusive publication of the file.
- [x] `integrations/specsmd/src/git/commands/integrate-resolve.ts` - a recorded work branch must classify as a work branch of the intent topic, intent, stage and bolt segment of the target; otherwise exit 3 naming the recorded and the expected branch.
- [x] `integrations/specsmd/src/git/config/config.ts` - `validate` is exported as `validateGitConfig`; `worktree_root` is canonicalised through its nearest existing ancestor and must be the parent directory of the repository or below it (exit 7, path `worktree_root`).

`cli.ts` was not changed: it already registers the six command factories.

## Decisions

- **Shared modules for the two command pairs**: `topic-file.ts` and `flow.ts` hold the logic that `finish`/`pr` and `release`/`hotfix` share, so the command files stay registration plus a call. Alternative of duplicating the checks was rejected.
- **Check of the rejected conditions in a fixed order**: validation of ids and options (exit 2), then repository and branch state (exit 3), then fetch (exit 5), then base refs and content checks; nothing is written before all of them pass.
- **Unmerged branches by `--no-merged=HEAD`**: one `git for-each-ref` call over local branches and the remote-tracking branches of the configured remote; the names are classified with `classifyBranchName`.
- **Incomplete bolt with a `git:` block reports both failures when the integration record is also missing**: a bolt failure and an integration failure are different conditions and neither hides the other; a legacy bolt (no block) is only checked for status and appears in `warnings` when complete.
- **Exclusive file creation for `config init`**: the content is written with `writeAtomic` to a temporary name and hard-linked to `memory-bank/git.yaml`; the link fails for any existing path, including a dangling symbolic link, so a file that appeared concurrently is never replaced.
- **Release and hotfix tag in `publish`**: for a release the tag is `v<version>` and the files must carry it; for a hotfix the version is not an input of `publish`, so the tag is read from the two prepared files, which must agree and be `v` plus a valid SemVer. The local tag must exist.
- **Prepared file target**: for a topic the target is whatever the file names (it must differ from the source and be a valid ref name); for release and hotfix the files must name `main` and the base branch.
- **Rollback of a failed finish**: the tag is deleted and the files already written are removed; the error (exit 1) names the directory of the files and the tag.

## Deviations

- The `body` of the `pr prepare` JSON result is the file text after the closing frontmatter delimiter, so it starts with the blank line (the test compares it with the body parsed by `FrontmatterDocument`). `readMergeRequestFile` and `publish` use the body without that blank line, as the test plan fixes.
- Two new files (`commands/topic-file.ts`, `commands/flow.ts`) that the plan does not list; both are within `production_globs`.

## Conflicts Raised

- `c-02e01645cb16`: `config.test.ts` test "a command run with a root outside the parent directory exits 7" ran in a directory that was not a git repository; resolved as test-wrong (the test now runs `git init` there).

## Green Gate

- Last green report: not yet produced (the green gate is run by the orchestrator)
- Attempts in this round: 0

## Dependencies Added

None. `yaml` was already a dependency and is used by `config-init.ts`.

## Developer Notes

- `publish` never fetches; the dry run and `--confirm` read only local refs and files.
- `pr_tool` output is logged at info level; the exit status and the last stderr line go into the error of a failed step.
- Running `prettier --write` on `src/git` also reformats locked test files; check the format with `--check` and restrict writes to production files.

## Fix round 1

- **f-f66088d62c97**: `finish/pull-request-file.ts` gained `assertGeneratedMergeRequest`, which validates the title and body of a tool-generated MR/PR with `merge` added to `commit.types` when the project list lacks it; scope, forbidden patterns and body rules are unchanged. `commands/topic-file.ts` (`intent finish`, `pr prepare`) and `commands/flow.ts` (`release finish`, `hotfix finish`) use it instead of `assertValidMessage`. Text given by the user is still checked by the same call, so a forbidden pattern in `--summary` is still refused.
- **f-414842fc2ef0**: `commands/publish.ts` refuses (exit 3, message names `pr_tool`) a `pr_tool` that contains a path separator and is not absolute, before the prepared files are read, so neither the dry run nor `--confirm` reaches a push or a run of the tool.
- Result: `src/git` 56 files, 953 tests pass; typecheck, lint and build clean.
