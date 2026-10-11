---
stage: plan
bolt: git-cli-hardening-87d7fac1
created: 2026-10-11T01:25:00Z
---

# Plan - git-cli

## Objective

Fix the findings deferred by the bolts git-cli-worktrees, git-cli-commits and git-cli-delivery before `intent finish`
and `publish` are used for intent git-workflow-87d7fac1: the four medium findings (f-c4f23cce0114, f-e78902014b78,
f-f66088d62c97, f-c7849be211a8) are required, each of the 26 low findings is fixed with a test, shown to be already fixed,
or accepted with a rationale. Story: deferred-findings-git-cli.

## Criteria

The four acceptance criteria are copied verbatim from the story. `#EC-n` are added by this plan (not verbatim): one per
low finding, with the decision taken for it. The story has no edge cases of its own.

### deferred-findings-git-cli

- `deferred-findings-git-cli#AC-1`: **Given** a prepared MR/PR file with frontmatter, **When** `aidlc-git publish --confirm` runs `pr_tool`, **Then** the MR/PR body passed to `gh` or `glab` contains the body text only, as a body file or a single argument without frontmatter (f-c4f23cce0114, f-028af5b85ef8)
- `deferred-findings-git-cli#AC-2`: **Given** `commit.types` without `merge`, **When** `aidlc-git integrate` or `intent finish` renders its titles, **Then** generated `merge(...)` subjects and MR/PR titles are not refused by the type rule, and `config init` warns when `merge` is missing (f-e78902014b78, f-f66088d62c97)
- `deferred-findings-git-cli#AC-3`: **Given** the tests of bolt git-cli-delivery-87d7fac1, **When** `aidlc-git intent finish git-workflow-87d7fac1` scans the diff, **Then** no attribution literal is reported, because the tests build such text at run time from neutral parts (f-c7849be211a8)
- `deferred-findings-git-cli#AC-4`: **Given** each other finding listed in the technical notes, **When** the bolt completes, **Then** it is fixed with a test, or recorded as already fixed by an earlier bolt with evidence, or accepted with a rationale

Decisions of this plan (edge cases; the first six refine AC-1..AC-3, the others carry AC-4):

- `deferred-findings-git-cli#EC-1` (plan, AC-1): `gh` receives the body as the single argument `--body <body>` (the `glab` shape `--description <body>` is unchanged); the argv of every `pr_tool` call contains the text after the frontmatter and never the frontmatter or the file path; the `file` field of the JSON result stays. The dry run prints the same argv.
- `deferred-findings-git-cli#EC-2` (plan, f-028af5b85ef8): `publish` (dry run and `--confirm`) refuses with exit 3, before any push, when one argv element of a `pr_tool` call (title or body) is 131072 bytes or longer (Linux `MAX_ARG_STRLEN`, UTF-8 byte length), naming the target branch and the size; a body below the limit is unaffected.
- `deferred-findings-git-cli#EC-3` (plan, AC-2): the generated `merge(<scope>): ...` subject and the MR/PR title of `integrate` (local-merge subject, pr mode title and body check) are validated with `merge` added to the types of the configuration, exactly as `intent finish`, `pr prepare`, `release finish` and `hotfix finish` already do; every other rule (forbidden patterns, scope, language, body) and every user-supplied text (`--summary`, `--breaking`, `--verification`) stay validated; a refusal by a forbidden pattern still exits 3 and names that pattern, not the type.
- `deferred-findings-git-cli#EC-4` (plan, AC-2): `config init` with a `--commit-type` list that lacks `merge` writes the file as before (values equal the options, exit 0) and reports a warning that names `merge` and says that tool-generated `merge(...)` titles are exempt: on stderr as a warning line and in the `--json` result as `warnings: string[]` (empty when `merge` is present or no `--commit-type` is given).
- `deferred-findings-git-cli#EC-5` (plan, AC-3): in the test files of `integrations/specsmd/src/git/**` (the files added by this intent) no added line matches a default `commit.forbidden_patterns` regular expression (`Co-[Aa]uthored-[Bb]y:`, `[Gg]enerated (with|by)`): fixtures build the text at run time from neutral parts (for example `["Gener", "ated by"].join("")`) and test titles use neutral wording; a test scans these files with the default patterns and fails on any match (the scanner test itself builds its patterns from parts). `src/hook/**` tests belong to the parallel bolt git-guards-repo-hooks and are not changed here.
- `deferred-findings-git-cli#EC-6` (plan, f-6df4ac868282): the repro test of the generated merge title asserts the real refusal text (`"merge" is not in commit.types` absent, the forbidden-pattern problem present).
- `deferred-findings-git-cli#EC-7` (plan, f-3ac343c88f2d): `createExclusive` of `config init` is exported and a test shows that it refuses an existing path with exit 3 and keeps the content.
- `deferred-findings-git-cli#EC-8` (plan, f-6a8f7535d056): `intent finish` reports an unreadable or malformed `bolt.md` as a bolt failure only when its directory name ends with `-<hash>` of the intent id being finished; any other unreadable `bolt.md` is a warning naming the path; the checks of the readable bolts are unaffected.
- `deferred-findings-git-cli#EC-9` (plan, f-876bbba18851): the docs mirror check uses the deletion reading: a docs file deleted (`D`) in one language while its counterpart is changed as `M` or `A` in the same change set is reported (path of the kept counterpart); a deletion of both counterparts, or a pair changed as `M`/`A` on both sides, is clean.
- `deferred-findings-git-cli#EC-10` (plan, f-8bce6f37b1aa): with `base_branch: main`, `release finish` and `hotfix finish` target `main` once: one MR/PR file (`to-main.md`), no `to-dev.md`, and `publish` runs one `pr_tool` call; with another base branch both targets stay.
- `deferred-findings-git-cli#EC-11` (plan, f-8dff5da1938a): when the MR/PR file write fails after the tag was created, `finish` checks the result of `git tag -d`; the refusal keeps the original write error as cause and states whether the tag was removed or is still present (never claims removal without a successful delete), also when the delete itself fails or throws.
- `deferred-findings-git-cli#EC-12` (plan, f-8f3f2499490e): `scanForbiddenPatterns` decodes C-quoted `+++ "b/..."` header paths (octal escapes, `\"`, `\\`, `\t`, `\n`) and scans the lines of such files; a target header that cannot be parsed fails closed with a pattern failure naming the header.
- `deferred-findings-git-cli#EC-13` (plan, f-fcfd468ec9be): a failed step of `publish --confirm` names, besides the finished commands, the commands still to run (the failed step and the following ones), each as printed by the dry run, so the recovery is explicit; the exit code stays 1.
- `deferred-findings-git-cli#EC-14` (plan, f-de8fe9d442ff): `publish` of a release or hotfix refuses with exit 3 when the tag `v<version>` is not an ancestor of the source branch tip (naming tag and branch, nothing pushed); a tag that is an ancestor of the tip (commits added after `finish`) is accepted.
- `deferred-findings-git-cli#EC-15` (plan, f-ae35343dd310): accepted, no code change: `start` commands fetch first by design (EC-2 of release-and-hotfix-flow), the statement of the notes of git-cli-delivery-87d7fac1 is wrong; rationale recorded at CP-C.
- `deferred-findings-git-cli#EC-16` (plan, f-002c01c38cf2, f-b9d29ae08e82): when the work branch is not contained in the topic after the merge, or any step between the merge and the record fails, `integrate` rolls the topic worktree back to the pre-merge commit (clean tree, no record), keeps branch and worktree, and exits 1 with a message that says the merge was undone. The rerun of a run killed by a signal between the merge and the record (no code path can roll back) is accepted: rationale recorded at CP-C.
- `deferred-findings-git-cli#EC-17` (plan, f-59a8d1a5b5e9): a recorded `integrated_commit` that the topic contains, a work branch that is present and no registered worktree of it: `integrate` deletes the branch and exits 0 (resumable state) instead of refusing with "no worktree".
- `deferred-findings-git-cli#EC-18` (plan, f-78bdd1d9c8a9): the refusal of the pr-mode MR/PR title or body by the commit rules names the MR/PR text (message starts with `MR/PR text is refused by the commit rules:`), lists the problems and does not say that a commit message was refused; exit 3 as before.
- `deferred-findings-git-cli#EC-19` (plan, f-90f222fd3c26): `aidlc-git commit --stage` succeeds (exit 0) when a stage path is staged as added and deleted again (status `AD`): only paths that exist in the index or in `HEAD` after staging are committed.
- `deferred-findings-git-cli#EC-20` (plan, f-9899c9e15a01): the fallback search of the intent record in the other worktrees skips a worktree whose `requirements.md` cannot be read or parsed and uses a readable record; when no record is found, the refusal mentions the skipped worktrees.
- `deferred-findings-git-cli#EC-21` (plan, f-d27e74b16eb6): an unreadable or malformed `bolt.md` or `git:` block of the work worktree refuses `integrate` with exit 3 naming the file and the cause, before the merge; a missing file keeps meaning "no record".
- `deferred-findings-git-cli#EC-22` (plan, f-bc8547cf6577): when the removal of the work worktree or branch fails after the merge and the record exist, the error reports the merge commit and the record commit and says that only the removal remains; the exit code is unchanged.
- `deferred-findings-git-cli#EC-23` (plan, f-c079ed54d236): `status --intent <id>` of an intent that exists only on the tip of its topic branch (no tree with the record) lists the topic from the git block of the tip and is not reported as `legacy`.
- `deferred-findings-git-cli#EC-24` (plan, f-da6e99d23d11): a branch tip that `git show` cannot read for a reason other than "path not in the tip" produces a warning of `status` (like a tree source), not silence; a path absent in a tip stays silent.
- `deferred-findings-git-cli#EC-25` (plan, f-deb8946ee8e1): a test records an intent only as an uncommitted file in the inception worktree (no branch tip holds `requirements.md`) and shows that each lookup of `existsElsewhere` is observed on its own.
- `deferred-findings-git-cli#EC-26` (plan, f-48679257e9a9): `status` skips an unreadable or malformed `bolt.md` with a warning naming the path instead of failing for every intent.

## Scope

Profile: `ts`

- `production_globs`: profile default `integrations/specsmd/src/**/*.ts`. Production files expected to change:
  `commands/publish.ts`, `finish/publish-plan.ts`, `commands/integrate.ts`, `commands/integrate-resolve.ts`,
  `commands/config-init.ts`, `commands/flow.ts`, `commands/commit.ts`, `commands/status.ts`,
  `commands/status-sources.ts`, `finish/checks.ts`, `finish/pull-request-file.ts`, `messages/templates.ts`.
  `src/git/cli.ts`, `src/hook/**`, `githooks/**`, `.specsmd/**` and `CLAUDE.md` are not changed (parallel bolts).
- `test_globs`: profile defaults. Existing tests whose assertions the decisions change (`publish.test.ts`,
  `publish-plan.test.ts`, `config-init.test.ts`, `delivery-findings.test.ts`, `integrate*.test.ts`,
  `finish.test.ts`, `checks.test.ts`) are updated in place by the test author before the lock (procedural, reported at CP-B);
  the test files with attribution literals are rewritten from neutral parts in the same way
  (`src/git/finish/checks.test.ts`, `src/git/commands/{finish,release,pr,integrate,integrate-extra-findings,delivery-findings}.test.ts`,
  `src/git/messages/templates.test.ts`, `src/git/rules/commit-message*.test.ts`, `src/git/rules/commit-message-cleanup.test.ts`).
  New test files: `src/git/commands/hardening-*.test.ts`, `src/git/hardening-literals.test.ts`.
- `stub_files` (declared in `bolt.md` `verification.stub_files`): `integrations/specsmd/src/git/commands/config-init.ts`
  (only the added `export` of `createExclusive`; no behavior is stubbed, all other production code exists).
- Public interfaces touched:
  - `aidlc-git publish`: argv of the `pr_tool` call for `gh` (`--body <body>` replaces `--body-file <file>`), refusal of
    oversized and of non-contained-tag publishes, failure message with the remaining commands
  - `aidlc-git config init`: `warnings` in the `--json` result and a warning line when `merge` is not in `--commit-type`
  - `aidlc-git integrate`: validation of generated merge texts, rollback and resume behavior, refusal texts
  - `aidlc-git release finish`, `hotfix finish`: single `main` target when `base_branch` is `main`, tag rollback report
  - `aidlc-git intent finish`: warnings for unreadable foreign `bolt.md`, docs deletion reading, quoted diff paths
  - `aidlc-git status`: warnings for unreadable `bolt.md` and branch tips, intent found on a branch tip
  - `aidlc-git commit --stage`: handling of `AD` paths
  - `finish/publish-plan.ts`: `buildPublishPlan` (gh argv), a size check helper; `finish/checks.ts`: `checkDocsMirror`,
    `checkBoltRecords`, `scanForbiddenPatterns`; `commands/config-init.ts`: exported `createExclusive`
  - File formats: unchanged

## Planned Traceability

Test names are fixed by the test author in `vc-02-test-plan.md`.

| Criterion | Planned tests | Notes |
|-----------|---------------|-------|
| `deferred-findings-git-cli#AC-1`, `#EC-1` | `src/git/commands/hardening-publish.test.ts` :: gh body, `src/git/finish/publish-plan.test.ts` | fake `pr_tool` records argv; body equals text after frontmatter |
| `deferred-findings-git-cli#EC-2` | `hardening-publish.test.ts` :: oversized body | refusal before any push; remote refs unchanged |
| `deferred-findings-git-cli#AC-2`, `#EC-3` | `src/git/commands/hardening-integrate.test.ts` :: generated merge titles | `commit.types [feat, fix]`, pr and local-merge modes |
| `deferred-findings-git-cli#EC-4` | `src/git/commands/config-init.test.ts` / `hardening-config.test.ts` :: warning without merge | stderr and `--json` |
| `deferred-findings-git-cli#AC-3`, `#EC-5` | `src/git/hardening-literals.test.ts` :: no attribution literal in the tests | scans the test files of `src/git/**` with the default patterns |
| `deferred-findings-git-cli#EC-6` | manual | test-only fix of an existing assertion (`delivery-findings.test.ts`); the corrected test passes before and after the implementation, so it cannot fail at red; checked by the functional verifier |
| `deferred-findings-git-cli#EC-7` | manual | test-only: `createExclusive` exists, only `export` is added; the new test passes at once (unplanned regression test) |
| `deferred-findings-git-cli#EC-8` | `src/git/commands/hardening-finish.test.ts` :: foreign bolt.md | warning vs failure by directory suffix |
| `deferred-findings-git-cli#EC-9` | `src/git/finish/checks.test.ts` :: docs deletion reading | pure function |
| `deferred-findings-git-cli#EC-10` | `src/git/commands/hardening-flow.test.ts` :: base main | release and hotfix, files and publish plan |
| `deferred-findings-git-cli#EC-11` | `hardening-flow.test.ts` :: tag rollback report | write failure plus a held tag lock |
| `deferred-findings-git-cli#EC-12` | `src/git/finish/checks.test.ts` :: quoted paths | pure function, the repro of the finding |
| `deferred-findings-git-cli#EC-13` | `hardening-publish.test.ts` :: remaining commands | fake `pr_tool` failing on the second call |
| `deferred-findings-git-cli#EC-14` | `hardening-publish.test.ts` :: tag containment | tag behind the tip accepted, foreign tag refused |
| `deferred-findings-git-cli#EC-15` | manual | accepted, documentation statement only; no code behavior |
| `deferred-findings-git-cli#EC-16` | `hardening-integrate.test.ts` :: rollback after the merge | `post-merge` hook adds a commit to the work branch |
| `deferred-findings-git-cli#EC-17` | `hardening-integrate.test.ts` :: half-done removal | worktree removed, branch present, record present |
| `deferred-findings-git-cli#EC-18` | `hardening-integrate.test.ts` :: pr text refusal wording | `--verification` with a forbidden phrase built from parts |
| `deferred-findings-git-cli#EC-19` | `src/git/commands/hardening-commit.test.ts` :: AD path | repro of the finding |
| `deferred-findings-git-cli#EC-20` | `hardening-integrate.test.ts` :: unreadable other worktree | repro of the finding |
| `deferred-findings-git-cli#EC-21` | `hardening-integrate.test.ts` :: unreadable work bolt.md | refusal names file and cause |
| `deferred-findings-git-cli#EC-22` | `hardening-integrate.test.ts` :: removal failure report | locked worktree after merge and record |
| `deferred-findings-git-cli#EC-23` | `src/git/commands/hardening-status.test.ts` :: intent on a tip | repro of the finding |
| `deferred-findings-git-cli#EC-24` | `hardening-status.test.ts` :: unreadable tip | corrupted object or invalid ref, warning |
| `deferred-findings-git-cli#EC-25` | manual | test-only addition (`status-findings-sources.test.ts`); it passes with the current code, so it is an unplanned regression test |
| `deferred-findings-git-cli#EC-26` | `hardening-status.test.ts` :: malformed bolt.md | warning, other intents unaffected |
| `deferred-findings-git-cli#AC-4` | the tests above and the dispositions at CP-C | one disposition per finding id in the report |

Manual criteria (shown at CP-C as needing human verification): EC-6, EC-7, EC-15, EC-25.

## Properties

none

## Security Surface

- Entry points: `aidlc-git publish`, `integrate`, `commit`, `status`, `config init`, `release|hotfix finish`,
  `intent finish` options and the files they read (`merge-request.md`, `bolt.md`, `requirements.md`, `git.yaml`,
  diff text).
- Trust boundaries: the prepared MR/PR file and `git.yaml` (`pr_tool`) written by the developer; branch, tag and path
  names that come from git refs and diffs (C-quoted paths); bolt documents of other worktrees.
- Sinks: `exec` of `pr_tool` with argv arrays (body now a single argument, size-bounded), `git` subprocesses
  (`reset`, `tag -d`, `branch -D`, `worktree remove`, `commit --pathspec-from-file`), file writes of `config init`
  (exclusive create), diff scanning that must fail closed.
- Not applicable: none.

## Loop Overrides

none

## Prior Decisions

`memory-bank/standards/decision-index.md` does not exist. Constraints taken from the ledgers: f-c7849be211a8 decision
"keep the scan and rewrite literals"; f-876bbba18851 follow-up "compare presence of counterpart after the change";
f-8bce6f37b1aa follow-up "deduplicate targets or refuse release flow when base is main" (deduplicate chosen).
Dispositions at CP-C: fixed with test EC-1..EC-4, EC-5, EC-8..EC-14, EC-16..EC-24, EC-26; fixed test-only EC-6, EC-7,
EC-25; accepted EC-15 (and the rerun part of EC-16).
