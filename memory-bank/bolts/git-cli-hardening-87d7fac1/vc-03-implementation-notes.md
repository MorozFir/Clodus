---
stage: implement
bolt: git-cli-hardening-87d7fac1
created: 2026-10-11T07:00:00Z
---

# Implementation Notes - git-cli

## Summary

The deferred findings of the git-cli bolts are fixed in twelve production files under `integrations/specsmd/src/git`. `publish` passes the
prepared body to `gh` as one argument, bounds the size of each `pr_tool` argument and checks tag containment; `integrate` validates generated
merge texts with `merge` allowed, rolls back and resumes; `status`, `intent finish`, `commit`, `config init` and the release and hotfix flow
follow the decisions of the plan. The 54 planned tests pass together with the other tests of `src/git` (64 files, 1007 tests); lint, typecheck
and build report nothing.

## Files Changed

- [x] `commands/publish.ts` - one `pr_tool` call per distinct target (single `main` target when `base_branch` is `main`), refusal of an oversized argument before any push, refusal of a tag that is not an ancestor of the source tip, failure message that lists the commands still to run
- [x] `finish/publish-plan.ts` - `gh` argv ends with `--body <body>`; new `MAX_ARGV_ELEMENT_BYTES` (131072) and `findOversizedStep` (UTF-8 byte length of each element of the MR/PR steps)
- [x] `commands/flow.ts` - distinct targets for `release finish` and `hotfix finish`; the result of `git tag -d` after a failed file write is checked and reported as deleted or still present, also when the call throws
- [x] `commands/config-init.ts` - `createExclusive` exported; warning on stderr and `warnings` in the result when `--commit-type` has no `merge`
- [x] `commands/integrate.ts` - generated merge texts validated through `assertGeneratedMergeRequest`, MR/PR text refusal labelled `MR/PR text`; containment check and record step inside one rollback scope; deletion of a merged branch without worktree (resumable state); pre-merge check that the record file is reachable; removal failure reported with merge and record commit
- [x] `commands/integrate-resolve.ts` - fallback search skips worktrees whose record cannot be read and names them in the refusal; `worktree` of `ResolvedWork` may be undefined when a recorded integration has a branch and no worktree; unreadable `bolt.md` or `requirements.md` of the work worktree refuses naming file and cause; `ResolvedTopic` carries `skipped`
- [x] `commands/commit.ts` - the commit pathspec list is built from the paths that differ from HEAD after staging, so an `AD` path no longer makes `git commit` fail
- [x] `commands/status.ts` - when no tree holds the intent record, the topic branch is read from the tips of the local branches, so such an intent is not `legacy`
- [x] `commands/status-sources.ts` - a branch tip that cannot be read gives one warning per branch (probe of `refs/heads/<branch>^{commit}` after a failed `git show`); refs that git reports as broken when listing branches are warned about; an absent path stays silent
- [x] `finish/checks.ts` - unreadable `bolt.md` is a warning unless the directory ends with the intent hash (a legacy id without hash keeps the failure); docs mirror reads deletion (kept side reported when the counterpart is deleted); C-quoted `+++` header paths decoded (octal, `\"`, `\\`, `\t`, `\n`, other simple escapes), unparsable target header gives a `pattern` failure naming the header
- [x] `finish/pull-request-file.ts` - `assertGeneratedMergeRequest` takes an optional subject for the refusal text
- [x] `messages/templates.ts` - `assertValidMessage` takes an optional subject (default `commit message`)

## Decisions

- **Size guard in the plan builder module**: the check works on the built argv, so the dry run and `--confirm` share it and it runs before the first push; the message names the target branch and the byte length.
- **Tag containment with `merge-base --is-ancestor` on the peeled tag**: works for annotated tags; a tag behind the tip stays accepted.
- **Rollback scope in `integrate`**: the not-contained check and the record step share one try block; the existing `rollback` only resets when `HEAD` is a commit of the run, and its text ("was reset to ...") is what the error reports, so the message never claims an undo that did not happen.
- **Resumable removal**: a branch without worktree is deleted with `git branch -D` only after the record is committed and the branch is an ancestor of the topic; in `pr` mode the old refusal stays.
- **Pre-merge record check (EC-20, second test)**: the repository worktree holds a readable record in that test, so the intent is found and the later failure would only be the missing record file in the topic worktree. `integrate` now refuses with exit 3 before the merge when the record file is in neither the topic worktree nor the work branch, and the message lists the skipped worktrees.
- **Unreadable tip detection**: `git show` reports a missing commit as a missing path, so a failed `git show` is followed by a probe of the tip commit.

## Deviations

- The pre-merge record check of `integrate` and the broken-ref warning from the branch listing are not named in the plan; both follow from EC-20 and EC-24 and change no public format.
- `ResolvedWork.worktree` and the return of `readIntegrationIntent` changed shape (internal types, no other users).

## Conflicts Raised

None

## Green Gate

- Last green report: not run by the implementer
- Attempts in this round: 1

## Dependencies Added

None

## Developer Notes

The `localBranches` stderr scan and the tip probe overlap for a missing tip object; the probe covers the case where the branch is listed, the scan the case where git drops it from the listing.

## Fix round 1

- f-57a9a81a9067: `integrations/specsmd/src/git/finish/checks.ts` gains `trimAfterClosingQuote`; `scanForbiddenPatterns` cuts a quoted `+++` header after its closing (unescaped) quote before decoding, so the TAB git appends for names with a space is ignored. A quoted header without a closing quote is unchanged and still produces the fail-closed "cannot be parsed" failure.
- f-0e13eb3f24f7: `integrations/specsmd/src/git/commands/integrate.ts` gains `withDocsType`; the record commit message (`docs(<unit>): record integration of ...`) is validated with `docs` appended to `commit.types` for that validation only. Forbidden patterns, scope and body rules are unchanged; user text (summary, MR/PR text) is validated with the unmodified config.
- Deviation: config init and its warning text are unchanged, because the exemption is applied at validation time.
- No dependencies added; no test files changed.
