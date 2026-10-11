---
stage: report
bolt: git-cli-delivery-87d7fac1
created: 2026-10-11T03:20:00Z
---

# Verification Report - git-cli

Source: `aidlc-gate report --bolt git-cli-delivery-87d7fac1 --json`; the finding list is in `review-findings.md`.

## Summary

- **Bolt**: git-cli-delivery-87d7fac1
- **Base commit**: 4f2ececd3d306da90d774acb969a1a517c81bf51
- **Reviewed tree**: e2ccd445cf2b5609bbc5ba123693f2e9ada453d4 (green-1-1)
- **Rounds**: 2 (extra rounds granted: 1 of 1)
- **Last decision**: done (clean)
- **Findings**: 0 OPEN, 0 FIXED, 0 REFUTED, 17 ACCEPTED (6 medium, 11 low; 2 accepted, 15 deferred)

## Rounds

| Round | Security | Functional | Edge-case | Findings ingested | Load-bearing open | Decision | Reasons |
|-------|----------|------------|-----------|-------------------|-------------------|----------|---------|
| 1 | ok | ok | ok | 14 | 0 | escalate | decision-needed |
| 2 | ok | ok | ok | 3 | 1 (f-c4f23cce0114 at tally) | escalate | decision-needed |

Round 2 escalated again because no extra round was left (`error: no extra round left: 1 of 1 used`); the open
findings were settled by dispositions and `aidlc-gate decide` then returned `done (clean)`.

## Gate Results

| Gate | Round | Attempt | Exit code | Result | Report |
|------|-------|---------|-----------|--------|--------|
| red | 0 | 1 | 3 | fail; 20 tests of class `panic` (9 property tests and 11 `rejects` tests without an assertion error in the message) | `verification/gates/red-0-1.json` |
| red | 0 | 2 | 0 | pass; 306 tests | `verification/gates/red-0-2.json` |
| green | 0 | 1 | 0 | pass | `verification/gates/green-0-1.json` |
| red (findings) | 1 | 1 | 0 | pass; 8 repro tests of f-f66088d62c97 and f-414842fc2ef0 | `verification/gates/red-1-1.json` |
| green | 1 | 1 | 0 | pass | `verification/gates/green-1-1.json` |

- Changed-line coverage: 0.9515 (green-0-1), 0.9521 (green-1-1); threshold 0.8 of `memory-bank/verification.yaml`; changed-branch coverage is not reported in the gate output
- Stability runs: 3, flaky tests: none
- Mutation: not run (not configured)

## Findings by Status

### OPEN

None.

### FIXED

None as ledger status. The two repro-covered findings f-f66088d62c97 and f-414842fc2ef0 were fixed in fix round 1
(`vc-03-implementation-notes.md`, "Fix round 1") and then dispositioned as below because round 2 found their remaining parts.

### REFUTED

None. The refuters confirmed f-3ac343c88f2d, f-414842fc2ef0, f-876bbba18851, f-8f3f2499490e, f-c7849be211a8,
f-f66088d62c97 and f-c4f23cce0114; f-56171bc37e95 stayed unverified.

### ACCEPTED

Accepted (kind `accepted`):

- f-414842fc2ef0 (medium) `pr_tool` named by `git.yaml` is executed on `publish --confirm`: round 1 fix refuses a relative path with a separator; round 2 showed an absolute path into the repository (`/proc/self/cwd/...`) still works; cannot be confined further, the dry run prints the command, execution needs `--confirm`; approved by Egor Morozov
- f-56171bc37e95 (medium) `remote` of `git.yaml` may point at a repository-embedded bare repository: trusted repository configuration like hooks; approved by Egor Morozov

Deferred (kind `deferred`, follow-up fix bolt of intent git-workflow-87d7fac1; approved by Egor Morozov):

- f-c4f23cce0114 (medium) `gh` receives the prepared file with its frontmatter as PR body: no extra round left; required before the first `publish --confirm`: pass the body without frontmatter to the `pr_tool`
- f-e78902014b78 (medium, predates the change) `integrate` validates its `merge(<intent>)` subject and PR title against `commit.types`: refuses when a custom type list lacks `merge`; exempt generated merge titles in `integrate.ts`
- f-f66088d62c97 (medium) `config init` with a custom type list lacking `merge`: `intent finish`, `pr prepare`, `release finish`, `hotfix finish` fixed; remaining part is f-e78902014b78
- f-c7849be211a8 (medium) `intent finish` of this intent refuses it because the tests of this bolt add attribution literals (for example `Co-Authored-By:` lines in `checks.test.ts`, `finish.test.ts`) outside the allowed paths: decision is to keep the scan; rewrite the literals from parts before `intent finish` of git-workflow-87d7fac1
- f-028af5b85ef8 (low) `glab` gets the whole body as one argv element
- f-3ac343c88f2d (low) exclusive create of `config init` is not exercised by a test
- f-6a8f7535d056 (low) unreadable `bolt.md` of any intent blocks `intent finish`
- f-6df4ac868282 (low) repro test asserts the absence of a string the refusal never prints
- f-876bbba18851 (low) docs deleted in one language while the other is modified are accepted
- f-8bce6f37b1aa (low) `base_branch: main` gives two identical targets for release and hotfix
- f-8dff5da1938a (low) tag rollback result ignored
- f-8f3f2499490e (low) forbidden-pattern scan skips files whose diff path git quotes
- f-ae35343dd310 (low) notes claim state checks precede the fetch in `release|hotfix start`
- f-de8fe9d442ff (low) `publish` may push a tag that is not the source tip
- f-fcfd468ec9be (low) `publish --confirm` cannot resume after a failed second MR/PR step

### Pre-existing

f-e78902014b78 (origin `predates_change`, `integrate.ts`).

## Test Lock Epochs and Amendments

| Epoch | Kind | Findings or conflict | Files | Approved by |
|-------|------|----------------------|-------|-------------|
| 1 | initial | - | 238 files | CP-B Egor Morozov |
| 2 | amendment | c-02e01645cb16 (resolved `test-wrong`: the test ran `id check` outside a git repository) | `integrations/specsmd/src/git/config/config.test.ts` | Egor Morozov |
| 3 | extension | f-414842fc2ef0, f-f66088d62c97 | `integrations/specsmd/src/git/commands/delivery-findings.test.ts` | gate |

## Residual Risks

- A `pr_tool` or `remote` chosen by `memory-bank/git.yaml` runs or receives data after `publish --confirm` (f-414842fc2ef0, f-56171bc37e95); documented as accepted.
- `publish --confirm` with the default `gh` sends the frontmatter of the prepared file as the PR description until f-c4f23cce0114 is fixed. Do not use `publish --confirm` before the follow-up fix.
- `integrate` refuses its MR/PR and merge subjects when `commit.types` lacks `merge` (f-e78902014b78); default configuration is unaffected.
- `intent finish` of git-workflow-87d7fac1 fails on the attribution literals in the tests of this bolt until they are rewritten (f-c7849be211a8).
- Prettier reports the unchanged file `status-findings-sources.test.ts` (existing, not part of this bolt).

## Manual Criteria

None. A smoke run of `publish --confirm` against a real forge and the real `orca` binary was not performed.

## CP-C Options

Approved by Egor Morozov under the standing delegation of this bolt (option 1, approve). Options 2 to 4 were not
needed: no extra round is available, and the open findings were accepted or deferred as listed above.
