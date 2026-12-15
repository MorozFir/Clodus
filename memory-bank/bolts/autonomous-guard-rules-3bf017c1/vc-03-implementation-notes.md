---
stage: implement
bolt: autonomous-guard-rules-3bf017c1
created: 2026-12-15T21:00:00Z
---

# Implementation Notes - autonomous-guard

## Summary

The stub `src/autonomy/publish-policy.ts` now holds the single push-mr predicate: it names the seven push-mr commands
and delegates only `aidlc-git publish --intent <id> --confirm` and `aidlc-git pr merge --intent <id> --confirm` from the
main session of an intent at level `autonomous` whose target branch is allowed. The hook rule `human-only` and
`aidlc-run decide-allowed --command` both call this predicate, so they answer the same way for every level, caller,
command and target. `--kind push-mr` alone and `decide(level, "push-mr")` are unchanged.

## Files Changed

- [x] `integrations/specsmd/src/autonomy/publish-policy.ts` - stub replaced. It recognises launcher forms for `git`, `gh`,
  `glab` and `aidlc-git` (bare name, path, `.js`/`.ts` script, `node`/`nodejs` script) and classifies the seven push-mr
  commands. It reads the strict delegable form: the command path, then exactly one `--intent` with a static
  kebab-case id, exactly one `--confirm`, and nothing else. `decidePublish` checks the command, the caller, the form,
  an optional expected intent, the trusted level (`resolveTrustedLevel`), the intent target (`readRequirements`,
  `git.target_branch`) and `memory-bank/git.yaml` (`loadGitConfig`). Every denial comes back as rule
  `always-human.push-mr` with a reason; a delegation comes back as rule `autonomous.push-mr`. It also exports the
  `aidlc-git` program-word pattern, the launcher reader and the two rule names.
- [x] `integrations/specsmd/src/hook/git-rules.ts` - `GitContext` gains optional `vars`. The tool set gains `glab`, and
  tool recognition goes through the launcher reader of the predicate. `gh pr checkout` and `glab mr checkout` both count
  as branch switches. Rule `human-only` now covers every push-mr command and calls `decidePublish`; the caller is
  `role` (`agentId`), `worker` (worker `AIDLC_ROLE` in `vars`) or `main`. A delegated command is allowed only when it
  is the only push-mr command on the line, runs in the working directory of the hook call and has no variable
  assignments in front of it. Denial texts: role runs and workers get the existing role-run text. The main session
  gets the existing text; for the two `aidlc-git` commands it adds one parenthesised sentence with the reason, such as
  the current level and the fact that level `autonomous` of the intent allows them, the unreadable level or target,
  release/hotfix, or the `--intent` problem. The old local `publishes`/`isGhPrCreate` helpers are removed.
- [x] `integrations/specsmd/src/hook/bash-rules.ts` - `gitContext` passes `ctx.vars` into `GitContext`.
- [x] `integrations/specsmd/src/hook/shell.ts` - the word that marks arithmetic text or an open parameter expansion as
  ambiguous now also matches `glab`, like `git` and `gh`.
- [x] `integrations/specsmd/src/autonomy/command-kind.ts` - `classifyCommandLine` names the seven push-mr commands
  through the predicate's launcher reader and classifier. A push-mr `decision` result also carries the invocation it
  was read from. The local git subcommand reader is removed.
- [x] `integrations/specsmd/src/autonomy/commands.ts` - when `--command` holds a push-mr command,
  `runDecideAllowedCommand` asks `decidePublish`. It passes `--intent` as the expected intent and uses caller `worker`
  under a worker `AIDLC_ROLE` of `io.env`, else `main`. A delegation answers `coordinator` with rule
  `autonomous.push-mr`. A denial keeps `human` / `always-human.push-mr` and adds the predicate's reason as `reason`. An
  untrusted level still answers `always-human.level-untrusted`.

## Decisions

- **Strict delegable form**: only the exact command path followed by `--intent <id>` (or `--intent=<id>`) and
  `--confirm` is delegated. Any extra option or word, including `--release`, `--hotfix`, a repeated `--intent`, a
  dynamic value (`$`, backtick) or a value that is not an intent id, stays with the human. This is fail-closed by
  construction rather than a denylist.
- **Broad classification**: push-mr classification is wider than delegation. `gh pr`/`glab mr` create and merge match
  at any positional pair (the existing `gh pr create` reading), `gh pr new` and `glab mr new` count as create, and an
  `aidlc-git` publish or pr merge counts when `--confirm` or `--confirm=` is present. More commands are denied, never
  fewer.
- **Trusted source of the target**: the target and `memory-bank/git.yaml` are read in the coordinator work tree that
  `resolveTrustedLevel` returns. In a bolt worktree without a known topic worktree the decision is human, so files of
  a bolt worktree never decide the target.
- **Errors become denials**: `decidePublish` turns any error of the level, requirements or configuration reads into a
  denial whose reason names the cause (for example the missing `memory-bank/intents/<id>` directory or the invalid
  `autonomy` value). The guard fails closed and does not throw into the hook.
- **Line-level conditions in the hook only**: the checks for one push-mr command per line, an unchanged working
  directory and no assignments depend on the shell line. They stay in `git-rules.ts`, because `decide-allowed`
  already refuses a `--command` with several decision commands.
- **Expected intent**: `decide-allowed --intent A --command "... --intent B ..."` answers human. Without this check,
  intent B's level would answer a question asked about intent A.

## Deviations

- `PublishRequest` gains an optional `intent` field (the intent the decision is asked for), which the plan's interface
  list does not name. It is needed for the expected-intent check above.
- `CommandLineClass` (`decision` variant) gains an optional `invocation` field, so that `decide-allowed` can pass the
  parsed invocation to `decidePublish`.
- `src/hook/shell.ts` changes as well: `glab` is added to the ambiguity word. It is inside the owned `src/hook/**`
  and keeps the new tool covered like `gh`.

## Conflicts Raised

None

## Green Gate

- Last green report: not run in this attempt (the orchestrator runs `aidlc-gate green`)
- Attempts in this round: 1

## Dependencies Added

None

## Developer Notes

- Targeted run: `npx vitest run src/autonomy/publish-policy.test.ts src/autonomy/push-mr-parity.test.ts
  src/hook/git-rules-autonomous-publish.test.ts` in `integrations/specsmd`: 3 files, 18 tests passed.
- `npm run typecheck -w integrations/specsmd` and `npm run lint -w integrations/specsmd`: clean.
- Not verified in this run: `npx vitest run src/autonomy src/hook src/run/questions` was run inside the bolt worker
  process. That process carries `AIDLC_ROLE=worker` and the bolt permission profile. Tests that call
  `aidlc-run autonomy set` with the process environment were refused with exit 3, for example `autonomy-level.test.ts`
  `autonomy set` and `decide-allowed.test.ts` `decision-kind-rules AC-6`. Contract fixtures and MCP-control tests that
  spawn the hook were denied by that profile. The cause is the worker environment, not this diff, but these tests have
  not been confirmed to pass. The green gate has to run them in a coordinator environment.
- The main session and the developer share one process identity. Enforcing the level for the main session is
  therefore the hook's job; the tool-level refusal for worker roles belongs to bolt `publish-merge-command-3bf017c1`.

## Fix Pass 1 (finding f-d0ebadf3e9c5, also f-ad519d9366ec)

- Defect: `aidlc-run decide-allowed --command` answered `coordinator` for `cd sub && aidlc-git publish --intent <id>
  --confirm` and `FOO=1 aidlc-git pr merge --intent <id> --confirm`, while the hook rule `human-only` denies both.
  Locked repro: `src/autonomy/push-mr-parity-lines.test.ts` (4 tests).
- `src/autonomy/publish-policy.ts`: the line condition moves here as `publishLineProblem` (one push-mr command per
  line, run in the directory the line starts in, no assignments in front of it; reason texts unchanged). The
  directory tracking of the hook moves here as well: `isStaticPath` (now exported), `nextDirectory` and the new
  `workingDirectories` (directory of each simple command, with the subshell, pipeline and background scopes).
  `publishLineProblemOf(text, start)` parses the line with `parseCommandLineOrdered`, finds push-mr commands with
  `invocationOfWords` and `classifyPublishInvocation`, and applies `publishLineProblem`. New imports: the type
  `SimpleCommand` and `parseCommandLineOrdered` from `src/hook/shell.ts`.
- `src/hook/git-rules.ts`: the local `isStaticPath` and `nextDirectory` are removed; `collect` takes each directory
  from `workingDirectories`; `lineProblem` calls `publishLineProblem`. Hook decisions are unchanged.
- `src/autonomy/commands.ts`: `runDecideAllowedCommand` applies `publishLineProblemOf(commandText, io.root)` after
  `decidePublish` allows a push-mr command; a problem keeps the `human` decision of the rule table and sets `reason`.
- Start directory: the hook measures from the working directory of the hook call, `decide-allowed` from the
  repository root it runs in; on the parity fixtures both are the repository root.
- Not changed: the hook's push-mr count also counts calls whose parsed git subcommand is `push`; `decide-allowed`
  rejects a line with more than one push-mr command earlier, through `classifyCommandLine` (`multiple`).
- Checks: `npx vitest run src/autonomy/push-mr-parity-lines.test.ts src/autonomy/publish-policy.test.ts
  src/autonomy/push-mr-parity.test.ts src/hook/git-rules-autonomous-publish.test.ts` in `integrations/specsmd`:
  4 files, 22 tests passed. `npm run typecheck -w integrations/specsmd` and `npm run lint -w integrations/specsmd`:
  clean. A separate `prettier --check` was refused by the bolt permission profile and was not run. `aidlc-gate green`
  was not run.
- Dependencies added: none. Conflicts raised: none.
