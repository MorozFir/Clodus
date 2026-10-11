---
stage: test
bolt: git-cli-hardening-87d7fac1
created: 2026-10-11T04:40:00Z
---

# Test Plan - git-cli

## Summary

54 planned tests (44 new, 10 existing tests amended in place), 0 property tests added, 7 manual criteria (AC-3, AC-4, EC-5, EC-6, EC-15, EC-25, EC-26), 0 stubs written.
New tests are in 8 new files (`src/git/commands/hardening-{publish,integrate,commit,status,finish,flow,config}.test.ts`, `src/git/hardening-literals.test.ts`)
and in `src/git/finish/checks.test.ts` (10 added). Test names are static strings of the form `deferred-findings-git-cli#<ref> <behavior>`.

Tests use temporary repositories with real git and a bare local remote (`makeWorkEnv`, `makeDeliveryEnv`), the git provider, `FakeOrca` and fake `pr_tool`
executables on absolute paths that log their argv (`makeFakePrTool`, and a local tool that fails on a chosen argument for EC-13); there is no network. Failures
are provoked with git hooks (`post-merge` that moves the work branch, `reference-transaction` that refuses a tag deletion), a locked worktree, a missing
loose object, a directory where a file is to be written and malformed frontmatter.

Red run: all 54 planned tests fail against the current code on an assertion (exit code, message text, argv shape, result key or file state); none fails on an
import, build or setup error and none times out. EC-7 fails on the assertion that `createExclusive` is exported (see Stubs).

Ten tests pass at red and are unplanned regression tests, not in the traceability block: `hardening-literals.test.ts` (AC-3, EC-5), the foreign-prefix case of
`hardening-finish.test.ts` (EC-8, bolt failure by directory suffix), `hardening-flow.test.ts` (EC-11, deleted tag is reported as removed), `hardening-publish.test.ts`
(EC-2, body below the limit; EC-14, tag behind the tip is accepted), `hardening-status.test.ts` (EC-24, absent path stays silent; EC-26, two tests), the EC-9 case
`a deletion of both counterparts is clean` of `checks.test.ts`, and the EC-25 test added to `status-findings-sources.test.ts`.

## Tests

- `src/git/commands/hardening-publish.test.ts` - `--body <body>` of the gh shape, dry run argv, size bound of one argv element (bytes, glab too, before any push), commands that remain after a failed step, tag containment; AC-1, EC-1, EC-2, EC-13, EC-14
- `src/git/commands/hardening-integrate.test.ts` - generated merge titles under `commit.types` without `merge` (pr and local-merge, forbidden pattern still refused naming the pattern), rollback after the merge, half-done removal, MR/PR text refusal wording, fallback search with an unreadable worktree, unreadable work `bolt.md`, removal failure report; AC-2, EC-3, EC-16..EC-18, EC-20..EC-22
- `src/git/commands/hardening-commit.test.ts` - stage commit with an `AD` path; EC-19
- `src/git/commands/hardening-status.test.ts` - intent found only on the topic tip, unreadable branch tip warning, malformed `bolt.md`; EC-23, EC-24, EC-26
- `src/git/commands/hardening-finish.test.ts` - foreign unreadable `bolt.md` is a warning, own one is a failure; EC-8
- `src/git/commands/hardening-flow.test.ts` - single `main` target for release and hotfix with `base_branch: main` and one `pr_tool` call, tag rollback report; EC-10, EC-11
- `src/git/commands/hardening-config.test.ts` - warning of `config init` without `merge` (stderr and `warnings` of `--json`), exported `createExclusive`; EC-4, EC-7
- `src/git/hardening-literals.test.ts` - scan of the test files of `src/git` for the default forbidden patterns (patterns built from parts); AC-3, EC-5 (unplanned)
- `src/git/finish/checks.test.ts` - deletion reading of the docs mirror, quoted `+++ "b/..."` header paths; EC-9, EC-12
- `src/git/commands/status-findings-sources.test.ts` - EC-25 (unplanned)

## Stubs

None written. The plan names `integrations/specsmd/src/git/commands/config-init.ts` (add `export` to `createExclusive`) as the stub file, but `bolt.md` has no
`verification.stub_files` and the write hook denies the file in this phase, so the export was not added. The EC-7 test reads the export through a dynamic
import and fails on the assertion `createExclusive` is a function; the implementer adds the `export`. No other stub is needed: all production code exists.

## Traceability

The gates read exactly one fenced block with the info string `yaml aidlc-traceability` from this file. Test ids are `<file>::<full test name>`.
EC-7 is planned with a test (the plan lists it as manual) because the missing export makes the test fail on an assertion at red.

```yaml aidlc-traceability
schema: aidlc-traceability/v1
criteria:
  "deferred-findings-git-cli#AC-1":
    tests:
      - "integrations/specsmd/src/git/finish/publish-plan.test.ts::buildPublishPlan > prepare-and-publish-pr EC-4 a topic plan is the push of the explicit refspec and one gh call"
      - "integrations/specsmd/src/git/commands/hardening-publish.test.ts::the body argument of the gh shape > deferred-findings-git-cli#EC-1 a topic confirm passes the text after the frontmatter as the single --body argument"
      - "integrations/specsmd/src/git/commands/hardening-publish.test.ts::the body argument of the gh shape > deferred-findings-git-cli#AC-1 no pr_tool argument of a release starts with the frontmatter or names the prepared file"
      - "integrations/specsmd/src/git/commands/hardening-publish.test.ts::the body argument of the gh shape > deferred-findings-git-cli#EC-1 the dry run prints the same argv without the frontmatter and the file path"
      - "integrations/specsmd/src/git/commands/publish.test.ts::publish without --confirm > prepare-and-publish-pr AC-2 a topic dry run prints the push and the pr_tool command, one per line, and exits 0"
      - "integrations/specsmd/src/git/commands/publish.test.ts::publish without --confirm > prepare-and-publish-pr AC-2 the JSON result lists the commands as argv arrays, the source and the MR/PR"
      - "integrations/specsmd/src/git/commands/publish.test.ts::publish without --confirm > release-and-hotfix-flow EC-5 a release dry run prints the push of the branch, the push of the tag and the MR/PR to main and to dev"
      - "integrations/specsmd/src/git/commands/publish.test.ts::publish without --confirm > release-and-hotfix-flow EC-5 a hotfix dry run prints the same shape for hotfix/<name> and the tag"
      - "integrations/specsmd/src/git/commands/publish.test.ts::publish without --confirm > prepare-and-publish-pr AC-2 property: for any prepared state a dry run leaves the refs of the repository and of the remote, the tree and the files unchanged and prints the commands that --confirm runs"
      - "integrations/specsmd/src/git/commands/publish.test.ts::publish --confirm > prepare-and-publish-pr AC-3 pushes the topic branch and opens the MR/PR with the prepared file in the worktree of the branch"
      - "integrations/specsmd/src/git/commands/publish.test.ts::publish --confirm > prepare-and-publish-pr EC-5 the title and the file are passed as single argv elements without a shell"
      - "integrations/specsmd/src/git/commands/publish.test.ts::publish selectors and preconditions > prepare-and-publish-pr EC-3 the command runs from any worktree of the repository"
  "deferred-findings-git-cli#AC-2":
    tests:
      - "integrations/specsmd/src/git/commands/hardening-config.test.ts::config init warns when merge is missing from the commit types > deferred-findings-git-cli#EC-4 a list without merge is written as given and reported on stderr naming merge and the exemption of generated titles"
      - "integrations/specsmd/src/git/commands/hardening-config.test.ts::config init warns when merge is missing from the commit types > deferred-findings-git-cli#EC-4 the json result lists the warning in warnings"
      - "integrations/specsmd/src/git/commands/hardening-config.test.ts::config init warns when merge is missing from the commit types > deferred-findings-git-cli#EC-4 a list with merge gives an empty warnings array and no warning line"
      - "integrations/specsmd/src/git/commands/hardening-config.test.ts::config init warns when merge is missing from the commit types > deferred-findings-git-cli#EC-4 without --commit-type the warnings array is empty"
      - "integrations/specsmd/src/git/commands/hardening-integrate.test.ts::generated merge titles under a commit.types list without merge > deferred-findings-git-cli#EC-3 pr mode accepts the generated merge title and the body"
      - "integrations/specsmd/src/git/commands/hardening-integrate.test.ts::generated merge titles under a commit.types list without merge > deferred-findings-git-cli#EC-3 local-merge mode merges with the generated merge subject"
      - "integrations/specsmd/src/git/commands/hardening-integrate.test.ts::generated merge titles under a commit.types list without merge > deferred-findings-git-cli#EC-3 a forbidden pattern in the summary is refused with exit 3 naming the pattern, not the type"
      - "integrations/specsmd/src/git/commands/hardening-integrate.test.ts::generated merge titles under a commit.types list without merge > deferred-findings-git-cli#EC-3 a forbidden pattern in the MR/PR text of pr mode is refused with exit 3 naming the pattern, not the type"
  "deferred-findings-git-cli#AC-3": { manual: "test-side rewrite of the attribution literals in src/git/** is done by the test author before the lock, so the scanner test src/git/hardening-literals.test.ts passes at red and is an unplanned regression test; checked by the functional verifier and by a clean pattern scan at intent finish" }
  "deferred-findings-git-cli#AC-4": { manual: "one disposition per finding id (fixed with test, already fixed with evidence, or accepted with a rationale) is a report item, not executable behavior; checked at CP-C against the tests of EC-1..EC-26" }
  "deferred-findings-git-cli#EC-1":
    tests:
      - "integrations/specsmd/src/git/finish/publish-plan.test.ts::buildPublishPlan > prepare-and-publish-pr EC-4 a topic plan is the push of the explicit refspec and one gh call"
      - "integrations/specsmd/src/git/commands/hardening-publish.test.ts::the body argument of the gh shape > deferred-findings-git-cli#EC-1 a topic confirm passes the text after the frontmatter as the single --body argument"
      - "integrations/specsmd/src/git/commands/hardening-publish.test.ts::the body argument of the gh shape > deferred-findings-git-cli#EC-1 the dry run prints the same argv without the frontmatter and the file path"
      - "integrations/specsmd/src/git/commands/publish.test.ts::publish without --confirm > prepare-and-publish-pr AC-2 a topic dry run prints the push and the pr_tool command, one per line, and exits 0"
      - "integrations/specsmd/src/git/commands/publish.test.ts::publish without --confirm > prepare-and-publish-pr AC-2 the JSON result lists the commands as argv arrays, the source and the MR/PR"
      - "integrations/specsmd/src/git/commands/publish.test.ts::publish without --confirm > release-and-hotfix-flow EC-5 a release dry run prints the push of the branch, the push of the tag and the MR/PR to main and to dev"
      - "integrations/specsmd/src/git/commands/publish.test.ts::publish without --confirm > release-and-hotfix-flow EC-5 a hotfix dry run prints the same shape for hotfix/<name> and the tag"
      - "integrations/specsmd/src/git/commands/publish.test.ts::publish without --confirm > prepare-and-publish-pr AC-2 property: for any prepared state a dry run leaves the refs of the repository and of the remote, the tree and the files unchanged and prints the commands that --confirm runs"
      - "integrations/specsmd/src/git/commands/publish.test.ts::publish --confirm > prepare-and-publish-pr AC-3 pushes the topic branch and opens the MR/PR with the prepared file in the worktree of the branch"
      - "integrations/specsmd/src/git/commands/publish.test.ts::publish --confirm > prepare-and-publish-pr EC-5 the title and the file are passed as single argv elements without a shell"
      - "integrations/specsmd/src/git/commands/publish.test.ts::publish selectors and preconditions > prepare-and-publish-pr EC-3 the command runs from any worktree of the repository"
  "deferred-findings-git-cli#EC-2":
    tests:
      - "integrations/specsmd/src/git/commands/hardening-publish.test.ts::the size bound of one pr_tool argument > deferred-findings-git-cli#EC-2 a confirm with a body of 131072 bytes or more is refused with exit 3 before any push"
      - "integrations/specsmd/src/git/commands/hardening-publish.test.ts::the size bound of one pr_tool argument > deferred-findings-git-cli#EC-2 the dry run refuses the oversized body with exit 3"
      - "integrations/specsmd/src/git/commands/hardening-publish.test.ts::the size bound of one pr_tool argument > deferred-findings-git-cli#EC-2 the limit counts UTF-8 bytes, not characters"
      - "integrations/specsmd/src/git/commands/hardening-publish.test.ts::the size bound of one pr_tool argument > deferred-findings-git-cli#EC-2 a glab call with an oversized body is refused before any push"
  "deferred-findings-git-cli#EC-3":
    tests:
      - "integrations/specsmd/src/git/commands/hardening-integrate.test.ts::generated merge titles under a commit.types list without merge > deferred-findings-git-cli#EC-3 pr mode accepts the generated merge title and the body"
      - "integrations/specsmd/src/git/commands/hardening-integrate.test.ts::generated merge titles under a commit.types list without merge > deferred-findings-git-cli#EC-3 local-merge mode merges with the generated merge subject"
      - "integrations/specsmd/src/git/commands/hardening-integrate.test.ts::generated merge titles under a commit.types list without merge > deferred-findings-git-cli#EC-3 a forbidden pattern in the summary is refused with exit 3 naming the pattern, not the type"
      - "integrations/specsmd/src/git/commands/hardening-integrate.test.ts::generated merge titles under a commit.types list without merge > deferred-findings-git-cli#EC-3 a forbidden pattern in the MR/PR text of pr mode is refused with exit 3 naming the pattern, not the type"
  "deferred-findings-git-cli#EC-4":
    tests:
      - "integrations/specsmd/src/git/commands/hardening-config.test.ts::config init warns when merge is missing from the commit types > deferred-findings-git-cli#EC-4 a list without merge is written as given and reported on stderr naming merge and the exemption of generated titles"
      - "integrations/specsmd/src/git/commands/hardening-config.test.ts::config init warns when merge is missing from the commit types > deferred-findings-git-cli#EC-4 the json result lists the warning in warnings"
      - "integrations/specsmd/src/git/commands/hardening-config.test.ts::config init warns when merge is missing from the commit types > deferred-findings-git-cli#EC-4 a list with merge gives an empty warnings array and no warning line"
      - "integrations/specsmd/src/git/commands/hardening-config.test.ts::config init warns when merge is missing from the commit types > deferred-findings-git-cli#EC-4 without --commit-type the warnings array is empty"
  "deferred-findings-git-cli#EC-5": { manual: "test-side rewrite of literals is done by the test author; the scanner test src/git/hardening-literals.test.ts is an unplanned regression test; checked by the functional verifier and at CP-C" }
  "deferred-findings-git-cli#EC-6": { manual: "test-only fix of an existing assertion (src/git/commands/delivery-findings.test.ts, the generated merge title repro): the corrected test passes before and after the implementation, so it cannot fail at red; checked by the functional verifier" }
  "deferred-findings-git-cli#EC-7":
    tests:
      - "integrations/specsmd/src/git/commands/hardening-config.test.ts::the exclusive creation of the file > deferred-findings-git-cli#EC-7 createExclusive is exported, refuses an existing path with exit 3 and keeps its content"
  "deferred-findings-git-cli#EC-8":
    tests:
      - "integrations/specsmd/src/git/commands/hardening-finish.test.ts::an unreadable bolt.md of intent finish > deferred-findings-git-cli#EC-8 a malformed bolt.md of a foreign directory is a warning naming the path and the finish succeeds"
      - "integrations/specsmd/src/git/commands/hardening-finish.test.ts::an unreadable bolt.md of intent finish > deferred-findings-git-cli#EC-8 the checks of the readable bolts are unaffected by the foreign warning"
  "deferred-findings-git-cli#EC-9":
    tests:
      - "integrations/specsmd/src/git/finish/checks.test.ts::checkDocsMirror > finish-intent-gate AC-3 property: exactly the changed docs and README paths whose counterpart is not changed are reported"
      - "integrations/specsmd/src/git/finish/checks.test.ts::checkDocsMirror deletion reading > deferred-findings-git-cli#EC-9 a docs file deleted in en while the ru file is modified reports the kept ru file"
      - "integrations/specsmd/src/git/finish/checks.test.ts::checkDocsMirror deletion reading > deferred-findings-git-cli#EC-9 a docs file deleted in ru while the en file is added reports the kept en file"
      - "integrations/specsmd/src/git/finish/checks.test.ts::checkDocsMirror deletion reading > deferred-findings-git-cli#EC-9 a README deleted in one language while the other is modified reports the kept one"
  "deferred-findings-git-cli#EC-10":
    tests:
      - "integrations/specsmd/src/git/commands/hardening-flow.test.ts::base_branch main gives one target > deferred-findings-git-cli#EC-10 release finish writes only to-main.md and reports one MR/PR"
      - "integrations/specsmd/src/git/commands/hardening-flow.test.ts::base_branch main gives one target > deferred-findings-git-cli#EC-10 hotfix finish writes only to-main.md and reports one MR/PR"
      - "integrations/specsmd/src/git/commands/hardening-flow.test.ts::base_branch main gives one target > deferred-findings-git-cli#EC-10 publish of such a release runs one pr_tool call"
  "deferred-findings-git-cli#EC-11":
    tests:
      - "integrations/specsmd/src/git/commands/hardening-flow.test.ts::the tag rollback after a failed MR/PR file write > deferred-findings-git-cli#EC-11 a tag that could not be deleted is reported as present, the write error stays in the message and the exit code is not 0"
  "deferred-findings-git-cli#EC-12":
    tests:
      - "integrations/specsmd/src/git/finish/checks.test.ts::scanForbiddenPatterns quoted header paths > deferred-findings-git-cli#EC-12 the lines of a file whose header holds an escaped double quote are scanned under the decoded path"
      - "integrations/specsmd/src/git/finish/checks.test.ts::scanForbiddenPatterns quoted header paths > deferred-findings-git-cli#EC-12 the lines of a file whose header holds an escaped backslash are scanned under the decoded path"
      - "integrations/specsmd/src/git/finish/checks.test.ts::scanForbiddenPatterns quoted header paths > deferred-findings-git-cli#EC-12 the lines of a file whose header holds an escaped tab are scanned under the decoded path"
      - "integrations/specsmd/src/git/finish/checks.test.ts::scanForbiddenPatterns quoted header paths > deferred-findings-git-cli#EC-12 the lines of a file whose header holds an escaped line feed are scanned under the decoded path"
      - "integrations/specsmd/src/git/finish/checks.test.ts::scanForbiddenPatterns quoted header paths > deferred-findings-git-cli#EC-12 the lines of a file whose header holds octal escapes of UTF-8 bytes are scanned under the decoded path"
      - "integrations/specsmd/src/git/finish/checks.test.ts::scanForbiddenPatterns quoted header paths > deferred-findings-git-cli#EC-12 a target header that cannot be parsed fails closed with a pattern failure naming the header"
  "deferred-findings-git-cli#EC-13":
    tests:
      - "integrations/specsmd/src/git/commands/hardening-publish.test.ts::the commands that remain after a failed step > deferred-findings-git-cli#EC-13 a failure of the first MR/PR names the failed step and the following one as the dry run prints them, and exits 1"
  "deferred-findings-git-cli#EC-14":
    tests:
      - "integrations/specsmd/src/git/commands/hardening-publish.test.ts::the containment of the release tag > deferred-findings-git-cli#EC-14 a tag that is not an ancestor of the source tip is refused with exit 3 naming tag and branch, nothing pushed"
      - "integrations/specsmd/src/git/commands/hardening-publish.test.ts::the containment of the release tag > deferred-findings-git-cli#EC-14 the dry run refuses a tag that is not an ancestor of the source tip"
  "deferred-findings-git-cli#EC-15": { manual: "accepted without a code change: start commands fetch first by design (EC-2 of release-and-hotfix-flow); the statement of the notes of git-cli-delivery-87d7fac1 is wrong; rationale recorded at CP-C" }
  "deferred-findings-git-cli#EC-16":
    tests:
      - "integrations/specsmd/src/git/commands/hardening-integrate.test.ts::rollback after the merge > deferred-findings-git-cli#EC-16 a work branch that moves after the merge is rolled back, the topic is clean and the run exits 1 saying the merge was undone"
  "deferred-findings-git-cli#EC-17":
    tests:
      - "integrations/specsmd/src/git/commands/hardening-integrate.test.ts::a half-done removal > deferred-findings-git-cli#EC-17 a recorded integration, a present branch and no worktree delete the branch and exit 0"
  "deferred-findings-git-cli#EC-18":
    tests:
      - "integrations/specsmd/src/git/commands/hardening-integrate.test.ts::the wording of the MR/PR text refusal > deferred-findings-git-cli#EC-18 a forbidden phrase in --verification names the MR/PR text and not a commit message"
  "deferred-findings-git-cli#EC-19":
    tests:
      - "integrations/specsmd/src/git/commands/hardening-commit.test.ts::a stage path staged as added and deleted again > deferred-findings-git-cli#EC-19 the stage is committed with exit 0 and only the paths that exist are in the commit"
  "deferred-findings-git-cli#EC-20":
    tests:
      - "integrations/specsmd/src/git/commands/hardening-integrate.test.ts::the fallback search of the intent record > deferred-findings-git-cli#EC-20 an unreadable record of another worktree is skipped and the readable record is used"
      - "integrations/specsmd/src/git/commands/hardening-integrate.test.ts::the fallback search of the intent record > deferred-findings-git-cli#EC-20 when no record is found the refusal mentions the skipped worktree"
  "deferred-findings-git-cli#EC-21":
    tests:
      - "integrations/specsmd/src/git/commands/hardening-integrate.test.ts::an unreadable bolt record of the work worktree > deferred-findings-git-cli#EC-21 a malformed bolt.md refuses with exit 3 naming the file before the merge"
  "deferred-findings-git-cli#EC-22":
    tests:
      - "integrations/specsmd/src/git/commands/hardening-integrate.test.ts::a failed removal after the merge and the record > deferred-findings-git-cli#EC-22 the error reports the merge and the record commit and says that only the removal remains"
  "deferred-findings-git-cli#EC-23":
    tests:
      - "integrations/specsmd/src/git/commands/hardening-status.test.ts::an intent recorded only on the tip of its topic branch > deferred-findings-git-cli#EC-23 the topic is listed from the git block of the tip and the intent is not legacy"
  "deferred-findings-git-cli#EC-24":
    tests:
      - "integrations/specsmd/src/git/commands/hardening-status.test.ts::a branch tip that git cannot read > deferred-findings-git-cli#EC-24 a work branch whose tip object is missing gives a warning naming the branch"
  "deferred-findings-git-cli#EC-25": { manual: "test-only addition (src/git/commands/status-findings-sources.test.ts, uncommitted record in the inception worktree); it passes with the current code, so it is an unplanned regression test; checked by the functional verifier" }
  "deferred-findings-git-cli#EC-26": { manual: "already fixed by an earlier bolt: status reads bolt.md through SourceReader.document, which reports an unreadable or malformed file as a warning naming the path (status.ts has no readBolts); src/git/commands/hardening-status.test.ts holds two unplanned regression tests that pass at red; disposition recorded at CP-C with this evidence" }
properties: []
extensions:
  "f-57a9a81a9067":
    tests:
      - "integrations/specsmd/src/git/finish/hardening-quoted-tab.test.ts::scanForbiddenPatterns quoted header followed by a tab > deferred-findings-git-cli#EC-12 f-57a9a81a9067 a quoted header path with a space and a trailing tab is scanned under the decoded path"
      - "integrations/specsmd/src/git/finish/hardening-quoted-tab.test.ts::scanForbiddenPatterns quoted header followed by a tab > deferred-findings-git-cli#EC-12 f-57a9a81a9067 a quoted header path without a space and with a trailing tab is scanned under the decoded path"
    epoch: 2
  "f-0e13eb3f24f7":
    tests:
      - "integrations/specsmd/src/git/commands/hardening-record-type.test.ts::record commit of integrate under a commit.types list without docs > deferred-findings-git-cli#AC-2 f-0e13eb3f24f7 local-merge integrate exits 0 and keeps the merge and the generated record commit"
    epoch: 2
```

## Properties

None added. The existing property test `finish-intent-gate AC-3 property: exactly the changed docs and README paths ...` of `checks.test.ts` is amended for EC-9 (see Amendments).

## Manual Criteria

- `deferred-findings-git-cli#AC-3`: test-side rewrite of the attribution literals is done by the test author; the scanner test is an unplanned regression test; checked by the functional verifier and at CP-C
- `deferred-findings-git-cli#AC-4`: one disposition per finding id is a report item; checked at CP-C against the tests of EC-1..EC-26
- `deferred-findings-git-cli#EC-5`: same as AC-3
- `deferred-findings-git-cli#EC-6`: test-only fix of the assertion in `delivery-findings.test.ts` (asserts the real type refusal text absent and `forbidden pattern` present); passes before and after; checked by the functional verifier
- `deferred-findings-git-cli#EC-15`: accepted, no code change; rationale recorded at CP-C
- `deferred-findings-git-cli#EC-25`: test-only addition, passes with the current code; checked by the functional verifier
- `deferred-findings-git-cli#EC-26`: already fixed before this bolt (`status` reads `bolt.md` through `SourceReader.document`, which warns with the path; `readBolts` no longer exists); two regression tests pass at red; disposition with this evidence at CP-C

## Interface choices

Fixed by the tests where the plan leaves them open; the implementation follows them.

- Wording regexes: the rollback message of `integrate` matches `/undone|rolled back|was reset/i`; the removal failure message matches `/only the removal remains/i` and names the merge commit (`HEAD^` of the topic) and the record commit (`HEAD`); the refusal of a pr-mode text starts the text `MR/PR text is refused by the commit rules:` and keeps `forbidden pattern`; the failed tag deletion message matches `/still present|was not deleted|not removed/i` and does not contain `was deleted again`; the publish failure message matches `/remain|still to run|to run/i` and contains `formatCommand` of the failed step and of every following step.
- EC-2: the refusal exits 3, names the target branch `dev` and a size of six digits (`2xxxxx` or `13xxxx`); the limit is on the UTF-8 byte length of one argv element (title or body), also for `glab`.
- EC-4: the warning contains `merge` and `exempt`; `warnings` is under `result` of `--json`.
- EC-9: the pair `D` + `M|A` reports exactly the path of the kept side; a lone `D` still reports its own path.
- EC-12: the failure of an unparsable target header has `check: "pattern"` and a message that contains the header text.
- EC-13: the failed step and the following steps are printed in the error text as `formatCommand` prints them.
- EC-21 and EC-20: the refusal text names the `bolt.md` path (`memory-bank/bolts/<bolt>/bolt.md`) and the skipped worktree path.
- EC-24: the warning names the branch.
- `integrate` tests with a custom `commit.types` use `[feat, fix, docs]`: the record commit of `integrate` is a `docs` commit and stays subject to the type rule.

## Amendments of existing tests

Changed in place, procedural, reported at CP-B. Test ids of the changed tests that appear in the traceability block are listed under AC-1, EC-1 and EC-9.

- `src/git/commands/publish.test.ts`, `src/git/finish/publish-plan.test.ts`: the argv of the gh shape ends with `--body <body>` instead of `--body-file <file>`; the dry-run text of the topic test is compared as one string because the body is one multi-line element. Ids unchanged; 9 of them fail at red (listed under EC-1).
- `src/git/finish/checks.test.ts`: the expected set of the property test `finish-intent-gate AC-3 property: ...` follows the deletion reading (a kept side whose counterpart is deleted is reported); id unchanged, fails at red (listed under EC-9).
- `src/git/commands/delivery-findings.test.ts`: EC-6, the weak assertion is replaced by `not.toContain('"merge" is not in commit.types')` and `toContain("forbidden pattern")`; id unchanged, passes.
- Attribution literals rewritten from neutral parts (`CO_AUTHORED`, `CO_AUTHORED_LOWER`, `GENERATED`, `GENERATED_LOWER` exported by `src/git/test-helpers.ts`) in `commands/{delivery-findings,finish,integrate,integrate-extra-findings,pr,release}.test.ts`, `finish/checks.test.ts`, `messages/templates.test.ts`, `rules/commit-message{,-cleanup,-findings}.test.ts`; ids unchanged except the renamed ones below.
- Renamed ids (neutral wording of titles and labels):
  - `src/git/commands/integrate-extra-findings.test.ts::integrate in pr mode checks the MR/PR sections against the forbidden patterns > render-message-templates AC-5 f-39bbec72936b a --verification text matching Generated with is refused with exit 3 and nothing is returned as title or body` -> `... matching Generated-with is refused ...`
  - the same file, `... a --breaking text matching Generated by is refused ...` -> `... matching Generated-by is refused ...`
  - `src/git/rules/commit-message.test.ts::validateCommitMessage > validate-commit-messages AC-3 a message with 'Generated with footer' fails naming the pattern` -> `'Generated-with footer'`; `'generated by footer'` -> `'generated-by footer'`
  - the same file, `the default forbidden patterns reject 'a Generated with line'` -> `'a Generated-with line'`; `'a Generated by line'` -> `'a Generated-by line'`
- Also renamed (word `Co-Authored-By`/`Co-authored-by` in titles and labels replaced by `co-author`, so the plain grep of `src/git` is empty): the integrate-extra-findings test `... a --verification text matching Co-Authored-By is refused ...` (-> `matching co-author`), the labels `Co-Authored-By trailer`, `a Co-Authored-By trailer`, `a Co-authored-by trailer` of `rules/commit-message.test.ts` and `a # Co-Authored-By line` of `rules/commit-message-findings.test.ts`.
- `src/git/commands/status-findings-sources.test.ts` was re-formatted by prettier in one existing call; ids unchanged.
- Plan wording not testable as written: none; the finding f-002c01c38cf2 part about a run killed by a signal is accepted in the plan and has no test.

## Extensions

- `f-57a9a81a9067` (epoch 2): Quoted +++ header with a space is not decoded: git appends a tab - `integrations/specsmd/src/git/finish/hardening-quoted-tab.test.ts::scanForbiddenPatterns quoted header followed by a tab > deferred-findings-git-cli#EC-12 f-57a9a81a9067 a quoted header path with a space and a trailing tab is scanned under the decoded path`, `integrations/specsmd/src/git/finish/hardening-quoted-tab.test.ts::scanForbiddenPatterns quoted header followed by a tab > deferred-findings-git-cli#EC-12 f-57a9a81a9067 a quoted header path without a space and with a trailing tab is scanned under the decoded path`
- `f-0e13eb3f24f7` (epoch 2): Integration record commit 'docs(...)' is refused when commit.types lacks docs - `integrations/specsmd/src/git/commands/hardening-record-type.test.ts::record commit of integrate under a commit.types list without docs > deferred-findings-git-cli#AC-2 f-0e13eb3f24f7 local-merge integrate exits 0 and keeps the merge and the generated record commit`
