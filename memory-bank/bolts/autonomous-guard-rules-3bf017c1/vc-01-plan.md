---
stage: plan
bolt: autonomous-guard-rules-3bf017c1
created: 2026-12-15T17:20:00Z
---

# Plan - autonomous-guard

## Objective

Delegate `aidlc-git publish --intent <id> --confirm` and `aidlc-git pr merge --intent <id> --confirm` to the main
session of an intent at level `autonomous` whose target branch is allowed, in the hook rule `human-only` and in
decision kind `push-mr` of `aidlc-run decide-allowed`, through one shared predicate. Stories:
`autonomous-publish-allowed`, `autonomous-target-limit`, `push-mr-decision-parity`.

## Criteria

### autonomous-publish-allowed

- `autonomous-publish-allowed#AC-1`: Main session, intent level `autonomous` (`aidlc-run autonomy get --intent`), allowed target: both commands are allowed in every launcher form the hook already recognises for `aidlc-git`.
- `autonomous-publish-allowed#AC-2`: Intent level `supervised` or `assisted`: both commands are denied by rule `human-only` with the current text plus one sentence that level `autonomous` of the intent allows them.
- `autonomous-publish-allowed#AC-3`: A role run (`agentId` present or a worker `AIDLC_ROLE`): denied at every level with the current role-run text.
- `autonomous-publish-allowed#AC-4`: `publish --release` and `publish --hotfix` with `--confirm`: denied for the agent at every level.
- `autonomous-publish-allowed#AC-5`: An `--intent` value that is not a static literal, more than one `--intent`, or a line with more than one publish/merge command: denied.
- `autonomous-publish-allowed#AC-6`: An intent whose level cannot be read (missing file, invalid key): denied, the message names the reason.
- Edge cases: `none`

### autonomous-target-limit

- `autonomous-target-limit#AC-1`: A target branch of the intent that is in `protected_branches` and differs from `target_branch` of `memory-bank/git.yaml` (with this project: `main`) denies both commands for the agent at every level; the message names the target.
- `autonomous-target-limit#AC-2`: Target `dev` and non-protected targets are allowed at level `autonomous`.
- `autonomous-target-limit#AC-3`: An unreadable target (missing `git:` block, invalid `git.yaml`) denies.
- Edge cases: `none`

### push-mr-decision-parity

- `push-mr-decision-parity#AC-1`: Decision kind `push-mr` covers `aidlc-git publish --confirm`, `aidlc-git pr merge --confirm`, `git push`, `gh pr create`, `gh pr merge`, `glab mr create`, `glab mr merge`.
- `push-mr-decision-parity#AC-2`: At level `autonomous` only `aidlc-git publish --intent --confirm` and `aidlc-git pr merge --intent --confirm` from the main session with an allowed target are delegated; every other `push-mr` command stays with the human at every level.
- `push-mr-decision-parity#AC-3`: A table-driven test over level x caller x command x target asserts the same answer from the hook and from `aidlc-run decide-allowed`.
- `push-mr-decision-parity#AC-4`: Raising the autonomy level stays a human decision (existing tests unchanged and passing).
- Edge cases: `none`

## Scope

Profile: `ts`

- `production_globs`: `integrations/specsmd/src/**/*.ts` (profile default); the bolt owns `src/hook/**` and `src/autonomy/**`.
- `test_globs`: profile defaults (`integrations/specsmd/**/*.test.ts`, `testdata/**`, `test-helpers.*`, `test/**`, `vitest.config.*`).
- `stub_files`: `integrations/specsmd/src/autonomy/publish-policy.ts` (declared in `bolt.md` before `init`).
- Public interfaces touched:
  - new module `src/autonomy/publish-policy.ts`: `PublishCaller` (`main | worker | role`), `PublishInvocation`
    (`{ tool: "aidlc-git" | "git" | "gh" | "glab"; args }`), `classifyPublishInvocation`, `decidePublish` (async;
    reads the intent level through `resolveTrustedLevel`, the intent target through `readRequirements` and
    `memory-bank/git.yaml` through `loadGitConfig`; returns `{ allowed, rule, reason }`). It is the single predicate
    of the hook and of `decide-allowed`.
  - `src/hook/git-rules.ts`: rule `human-only` covers every `push-mr` command (adds `aidlc-git pr merge --confirm`,
    `gh pr merge`, `glab mr create|merge`), calls `decidePublish`, `GitContext` gains optional `vars` (environment of
    the hook process, passed by `bash-rules.ts`), tool `glab` is recognised.
  - `src/autonomy/command-kind.ts`: `classifyCommandLine` names the seven `push-mr` commands.
  - `src/autonomy/commands.ts`: `runDecideAllowedCommand` answers `push-mr` with `decidePublish` when `--command` is
    given (caller `worker` under a worker `AIDLC_ROLE`, else `main`); `--kind push-mr` alone stays human.
  - `src/autonomy/rules.ts`: `decide(level, "push-mr")` is unchanged (existing tests); the delegated outcome is built
    by `decidePublish`.

## Planned Traceability

| Criterion | Planned tests | Notes |
|-----------|---------------|-------|
| `autonomous-publish-allowed#AC-1` | `hook/git-rules-autonomous-publish.test.ts` :: allows publish and pr merge at autonomous in every launcher form | launchers: `aidlc-git`, path, `node .../aidlc-git.js`, `.ts` |
| `autonomous-publish-allowed#AC-2` | `hook/git-rules-autonomous-publish.test.ts` :: denies at supervised and assisted with the level sentence | current text plus one sentence |
| `autonomous-publish-allowed#AC-3` | `hook/git-rules-autonomous-publish.test.ts` :: denies a role run and a worker at every level | `agentId` and `vars.AIDLC_ROLE` |
| `autonomous-publish-allowed#AC-4` | `hook/git-rules-autonomous-publish.test.ts` :: denies release and hotfix publish at every level | |
| `autonomous-publish-allowed#AC-5` | `hook/git-rules-autonomous-publish.test.ts` :: denies a non-static, repeated or missing intent and several commands | variable, substitution, two `--intent`, two commands |
| `autonomous-publish-allowed#AC-6` | `hook/git-rules-autonomous-publish.test.ts` :: denies an unreadable level and names the reason | missing intent dir, invalid `autonomy:` |
| `autonomous-target-limit#AC-1` | `autonomy/publish-policy.test.ts` :: denies a protected target other than the configured one and names it | `main` |
| `autonomous-target-limit#AC-2` | `autonomy/publish-policy.test.ts` :: allows dev and non-protected targets at autonomous | |
| `autonomous-target-limit#AC-3` | `autonomy/publish-policy.test.ts` :: denies an unreadable target | no `git:` block, invalid `git.yaml` |
| `push-mr-decision-parity#AC-1` | `autonomy/publish-policy.test.ts` :: classifies the seven push-mr commands | also `classifyCommandLine` |
| `push-mr-decision-parity#AC-2` | `autonomy/publish-policy.test.ts` :: delegates only the two intent commands | other six stay human |
| `push-mr-decision-parity#AC-3` | `autonomy/push-mr-parity.test.ts` :: hook and decide-allowed agree over level x caller x command x target | table-driven; role run is hook-only (decide-allowed cannot see `agentId`) and is asserted as a hook denial |
| `push-mr-decision-parity#AC-4` | existing `autonomy/*.test.ts`, `hook/bash-rules-autonomy*.test.ts` | unchanged, run by the green gate |

## Properties

- `push-mr-decision-parity#AC-3`: For any level, caller, `push-mr` command and target, the hook SHALL deny exactly
  when `decide-allowed` answers `human`.
- `autonomous-publish-allowed#AC-3`: For any level and target, a role run or worker caller SHALL be denied.

## Security Surface

- Entry points: Bash command lines reaching `checkGit`; `--command` and `--intent` of `aidlc-run decide-allowed`;
  `requirements.md` frontmatter (`autonomy:`, `git.target_branch`) and `memory-bank/git.yaml`.
- Trust boundaries: the command line is untrusted (launchers, quoting, variables, several commands per line); the
  main session and the developer share one process identity, so the level check for the main session is enforced by
  the hook only (documented limit); the worker-role refusal of `aidlc-git` (bolt `publish-merge-command-3bf017c1`) is
  the tool-level enforcement point.
- Sinks: the allow decision of the hook (an allowed `aidlc-git publish --confirm` pushes and opens an MR/PR; an
  allowed `pr merge --confirm` merges); the `decide-allowed` answer that the coordinator acts on.
- Fail closed: unreadable `--intent`, level, target or `git.yaml` deny.

## Loop Settings

- Review: one review round after the green gate, at the end of the bolt (`loop.rule_version` 2 of the snapshot)
- `max_fix_passes`: 1 (project default, kept)
- Justification: three stories and 13 criteria in a security-relevant guard; the default single fix pass for a
  confirmed high/critical finding is enough because the guard is defense in depth over the worker-role refusal.

## Loop Overrides

none

## Prior Decisions

`memory-bank/standards/decision-index.md` is not present in the worktree. Constraints from the unit brief: the text
guard is defense in depth (coding standards, Security and Enforcement); existing `human-only` and autonomy tests stay
unchanged; raising the level stays human-only.
