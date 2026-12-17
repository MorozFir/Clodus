---
stage: implement
bolt: verification-gates-hooks
created: 2026-10-06T03:32:00Z
---

## Implementation Walkthrough: verification-gates-hooks

### Summary

`aidlc-hook` (`src/bin/aidlc-hook.ts`, dispatcher `src/hook/hook-cli.ts`) answers the four hook entries of design 6.1 from the loop state of
`aidlc-gate` (`verification/state.json`). Tests were written first against stub modules: 488 of 491 hook tests failed with
`not implemented` (the 3 that passed check fixture coverage, the usage exit code and a loose latency bound, none of which needs
an implementation); the modules were then implemented until all passed. A second round added tests for more write-like commands
(13 failed because the forms were not detected), then the guard was extended.

### Structure Overview

| Module | Role |
|--------|------|
| `types.ts` | `HookInput`, `Decision`, read-only roles by `agent_type`, phase sets, human-only gate commands |
| `input.ts` | tolerant parser of stdin; invalid JSON or a non-object raises `HookInputError` (exit 1) |
| `output.ts` | the three protocol documents: `permissionDecision: deny`, `decision: block`, `additionalContext` |
| `worktree.ts` | work tree root of `cwd` (nearest `.git`, else `memory-bank`), segment-wise symlink resolution, path relative to the real root |
| `active.ts` | active bolts of the work tree (`GuardView`); a state that cannot be validated stays active as a degraded view |
| `path-rules.ts` | design 6.3 rule table for one path; `checkRemovalPath` adds the directory and ancestor cases |
| `shell.ts` | heuristic command line parser (split, quotes, heredocs, redirects, substitutions, `bash -c`/`eval` unwrapped once) |
| `bash-rules.ts` | completion gate, human-only commands, write-like commands, read-only allowlist |
| `pre-tool-use.ts` | write tools and Bash over all active bolts; failure policy |
| `subagent-stop.ts` | output file check of verifier and refuter roles, counter and `failed` mark |
| `session.ts` | `mainStop` (once per phase entry) and `sessionStart` (`additionalContext`) |
| `state-update.ts` | the only state write of the hooks: read-change-write under `verification/.lock` |
| `hook-cli.ts` | `runHook(argv, io)`: dispatch, exit-code policy |

### Completed Work

- [x] story phase-write-guard-hook - `pre-tool-use` for `Edit|Write|MultiEdit|NotebookEdit`
- [x] story bash-command-guard-hook - `pre-tool-use` for `Bash`
- [x] story verifier-output-stop-hook - `subagent-stop`
- [x] story session-resume-context-hook - `stop` and `session-start`

### Key Decisions

See `implementation-plan.md` (decisions 1-13). Points settled during implementation:

- **Rule order for a read-only role.** Inside `verification/` its own output is allowed, everything else is denied with the role message; outside it,
  every path is denied before the test and production rules run, so a verifier never learns about tests through a conflict message.
- **Overlapping globs.** A path that matches both `test_globs` and `production_globs` (`src/x.test.ts` with `src/**/*.ts`) is a test: the production rule of the
  test phases applies only to paths outside `test_globs`.
- **Removal and rename operands** (`rm`, `mv`, `git rm`, `cp` destination, ...) may be directories: the hook also checks a hypothetical file inside (`testdata` is guarded through
  `testdata/**`) and the ancestors of the verification directory (`rm -rf memory-bank/bolts/<id>`, `rm -rf .`).
- **Pass order in the Bash guard.** Pass 1 over the whole line looks for `bolt-complete.cjs` and human-only gate commands (their message wins); pass 2 checks write-like commands and the
  allowlist with the working directory tracked through `cd`/`pushd`.
- **Read-only allowlist matching.** The command word must match exactly (no path form such as `/usr/bin/git`), environment prefixes are denied, and options that run or write
  (`rg --pre`, `git diff --output`, `git grep -O`) are denied. The profile `test` and `test_selected` commands match on the argument prefix before the first placeholder token.
- **Stop marker.** `stop-blocked` is a history entry of `state.json`; "once per phase entry" means no such entry after the last entry whose `to` is the current phase. No schema field was added.
- **Registered run ids.** `subagent-stop` accepts only the token form that `aidlc-gate expect` accepts; any other id is allowed (no expectation).
- **`__proto__` and inherited keys** are never used as run ids or role names (`Object.hasOwn` everywhere).
- **Exit code 1, never 2** for usage and input errors, because exit 2 of a `PreToolUse` command blocks the tool call.

### Interface for the wiring bolt

- `.claude/settings.json` commands are those of design 6.1; the hook reads `cwd` from stdin, so the launcher can be started from the session directory.
- `aidlc-hook <entry>` reads stdin once; entries: `pre-tool-use`, `subagent-stop`, `stop`, `session-start`.
- Outputs: deny `{"hookSpecificOutput":{"hookEventName":"PreToolUse","permissionDecision":"deny","permissionDecisionReason":...}}`, block `{"decision":"block","reason":...}`,
  context `{"hookSpecificOutput":{"hookEventName":"SessionStart","additionalContext":...}}`; allow is empty stdout and exit 0.
- Runtime writes by the hooks: `pending_outputs[<agent_id>]` (`hook_blocks`, `status: failed`) and `history` entries `verifier-output` and `stop-blocked`, always under `verification/.lock`.

### Deviations from the design

- **Internal error with an active bolt** denies the write tool call instead of only "guarded" paths: once the evaluation failed, guarded cannot be told apart from unguarded (the launcher without `dist/` answers the same way). Bash calls are allowed.
- **Tree-wide commands** (`git stash`, `git reset --hard`, `git apply`, `patch` without operand, `git clean`, `find -delete`, `xargs rm`, ...) are denied while any bolt is active in every phase, not only in phases that guard tests; design 6.3 lists them as write-like without naming a phase.
- **`stop` and `subagent-stop` write `state.json`** (counter, failed mark, stop marker), which design 6.4 requires; design 7 ("state files are written only by `aidlc-gate`") is read as "outside of the documented hook updates".
- The write rules follow the executable table of design 6.3, not the per-phase list of 4.3 (plan decision 1).

### Known limits (documented, not defects)

- The Bash guard is a heuristic (design 10.1 risk 1): interpreter one-liners, variable expansion in paths (`rm $T`), `source`d scripts and indirect writes are not detected; the test lock hash of `aidlc-gate green` and `complete-check` is the backstop.
- Rules are evaluated against the work tree of the input `cwd`; a write by absolute path into another work tree is judged by that call's `cwd`.
- `cd` is followed inside one command line only; subshell scoping is not modelled.

### Measurements

Built hook through `node dist/bin/aidlc-hook.js pre-tool-use`, 40 runs per case on this workstation, Node `v20.19.2` (bare `node -e 0` is about 65 ms):

| Case | p50 | p95 |
|------|-----|-----|
| write denied (active bolt) | 136 ms | 166 ms |
| Bash allowed (active bolt) | 134 ms | 154 ms |
| no active bolt | 130 ms | 158 ms |

The budget of design 6.5 is p95 < 300 ms excluding `complete-check`.

### Dependencies Added

- [x] none
