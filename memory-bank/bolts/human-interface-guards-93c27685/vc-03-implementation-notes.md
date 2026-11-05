---
stage: implement
bolt: human-interface-guards-93c27685
created: 2026-11-02T04:00:00Z
---

# Implementation Notes - human-interface (guards)

## Summary

The worker read-only rule, the decision guard and the budget classification were extended so that the 22 locked tests
pass; the worker allow list no longer holds `aidlc-run finish`. Every FR-3 finding is settled in the table below.

## Files Changed

- [x] `integrations/specsmd/src/hook/worker-read-forms.ts` - a `sed` label or branch command (`:`, `b`, `t`, `T`) ends at the label, so the commands after `;` are checked; `a`, `i`, `c` keep taking the rest of the line.
- [x] `integrations/specsmd/src/hook/pre-tool-use.ts` - a worker-marked Bash or write call without `cwd` is checked against the directory of the hook process instead of being skipped.
- [x] `integrations/specsmd/src/hook/shell.ts` - a redirect target that starts with a quoted or escaped `~` is reported as a name relative to the current directory.
- [x] `integrations/specsmd/src/hook/worker-profile.ts` - `~//x` resolves under the home directory like the shell expands it.
- [x] `integrations/specsmd/src/hook/bash-rules.ts` - `xargs` long options with a separate value, `coproc`, `trap` command strings, `ssh` words read without local quote marks, nested command strings read without marks, a worker shell reading its script from input denied without a name match, a parenthesized group glued to a word (zsh glob) denied for a worker; `hasGluedGroup` exported.
- [x] `integrations/specsmd/src/autonomy/command-kind.ts` - a line with a glued group is `unreadable` for the classification.
- [x] `integrations/specsmd/src/autonomy/commands.ts` - a budget raise of a bolt without a verification state at a level that would leave it to the coordinator is answered `human` with the rule `always-human.bolt-state-missing`.
- [x] `integrations/specsmd/src/run/questions/worktrees.ts` - in a bolt worktree the coordinator work tree comes from the trusted topic resolution, not from `requirements.md` of the worker-writable tree.
- [x] `integrations/specsmd/src/run/profile.ts` - `finish <bolt>` removed from the worker allow list (hand-over item; `finish-refused-for-worker` AC-2).

## Decisions

- **Nested command strings carry no quote marks**: the enclosing double quotes of the outer line expand substitutions before the inner shell reads its single quotes, so the arguments of a nested gate invocation are read fail closed. Consequence: a worker command string such as `bash -c "aidlc-gate escalate --reason '[x]'"` is denied when its arguments hold `$`, a backtick, brackets or braces.
- **Quoted `~` as `./~`**: the parser keeps no quote information on a word, so a target with a literal leading `~` is rewritten to the equivalent relative name, which the existing path rules already resolve.
- **Glued group**: only text outside quotes is tested, so commit messages such as `fix(scope): text` are not affected.
- **Shell reading from input**: denied for a worker even when the line names no tool; the coordinator is not affected.

## Deviations

- `launcher-and-decision-guard#AC-2` (coordinator root) has no locked repro test (manual criterion of `vc-02-test-plan.md`); the change in `worktrees.ts` is covered by the existing tests of `src/run/questions` only.
- `src/run/brief.ts` still tells the worker to end the run with `aidlc-run finish`; the file is outside `owned_paths`.

## Conflicts Raised

None

## Settlement of the FR-3 findings

| Finding | Result | Evidence |
|---------|--------|----------|
| f-115e18bdad50 | fixed | `hook/human-interface-guards.test.ts::...f-115e18bdad50 sedScriptProblem reports a write or run command after a label or branch and a semicolon` |
| f-4ab36757dfee | fixed | `hook/human-interface-guards.test.ts::...f-4ab36757dfee sedReadProblem and readFormProblem deny sed -n scripts that write or run after a label or branch` |
| f-4e8995ec6956 | already closed | `run/findings-r3.test.ts::round 3: sed -n script commands > f-4e8995ec6956 sed -n scripts that write or run and every in-place spelling are denied while plain read scripts stay allowed`; the label remainder is the fixed f-115e18bdad50 |
| f-aee53529ba76 | already closed | `run/findings-r3.test.ts::round 3: sed -n script commands > f-aee53529ba76 an Orca worker sed -n script that writes or executes is denied with one escalation line each` |
| f-c06a0b819a9f | already closed | `run/findings-r3.test.ts::round 3: sed -n script commands > f-c06a0b819a9f a subagent worker cannot write gate files or run programs through sed -n or git grep` |
| f-c24c91f82eba | fixed | `hook/human-interface-guards.test.ts::...f-c24c91f82eba` (two tests: quoted `~/` and `~//`) |
| f-4ad0e7623f09 | fixed | `hook/human-interface-guards.test.ts::...f-4ad0e7623f09 a worker-marked Bash call without cwd running a human-only gate command is denied` |
| f-a8792930b644 | already closed | `run/findings-r2.test.ts::f-a8792930b644 an Orca worker may run the read-only search commands and is denied their writing forms` and `...a verifier role bound to a running subagent bolt may search its worktree without an escalation` |
| f-b1ed4a05d4be | already closed | `run/findings-r1.test.ts::f-b87c3019fe82 the bolt worker definition and the briefs give the D2 prefix and protect AIDLC_BACKEND` |
| f-be8eb5d37d4d | fixed | `hook/human-interface-guards.test.ts::...f-be8eb5d37d4d a zsh group or alternation spelling aidlc-gate is denied for a worker`; `autonomy/human-interface-guards.test.ts::...f-be8eb5d37d4d classifyCommandLine never reports no decision for a zsh group spelling aidlc-gate` |
| f-03d51c139a11 | fixed | `hook/human-interface-guards.test.ts::...f-03d51c139a11 ...`; `autonomy/human-interface-guards.test.ts::...f-03d51c139a11 ...` |
| f-11214ba1099d | fixed | `hook/human-interface-guards.test.ts::...f-11214ba1099d` (example and property); `autonomy/human-interface-guards.test.ts::...f-11214ba1099d` (two tests) |
| f-42ff26b7e693 | fixed | `hook/human-interface-guards.test.ts::...f-42ff26b7e693 coproc and trap ...`; `autonomy/human-interface-guards.test.ts::...f-42ff26b7e693 ...` |
| f-fac8eb31064e | fixed | `hook/human-interface-guards.test.ts::...f-fac8eb31064e ...`; `autonomy/human-interface-guards.test.ts::...f-fac8eb31064e ...` |
| f-fc28115d103a | fixed | `hook/human-interface-guards.test.ts::...f-fc28115d103a a worker shell that reads its script from input is denied even when the line names no gate program`. Remaining limit (a script that clears `AIDLC_ROLE` first): tool-level refusal `gate/loop/worker-role.test.ts::PC-1 refuses a gate command piped into sh` |
| f-819e6ee46a49 | already closed | `autonomy/decide-allowed-runner.test.ts::PC-6 classifies the shell, env, time, command, exec, nohup, path and node launcher forms` |
| f-638f7d3b23d8 | already closed | `autonomy/decide-allowed-runner.test.ts::PC-7 at assisted a budget raise is human and its procedural declaration exits 3, while autonomous leaves it to the coordinator` |
| f-6f53c0ef247d | fixed | `autonomy/human-interface-guards.test.ts::...f-6f53c0ef247d at autonomous a budget raise of a bolt without verification/state.json is a human decision while a present state leaves it to the coordinator` |
| f-ece85859884b | gate side already closed, `aidlc-run ask` side fixed without a repro test | closed: `autonomy/trusted-root.test.ts::PC-5 decide-allowed in a bolt worktree ignores the worker edit of requirements.md and autonomy.yaml` and `::PC-5 aidlc-gate in a bolt worktree refuses a coordinator checkpoint that only the worker edit allows`; `run/questions/worktrees.ts` change has no locked test (settled at CP-C) |

No finding is `accepted`; the tool-level refusals named for the residual limits are in `gate/loop/worker-role.test.ts`
(`PC-1 refuses a gate command started by xargs`, `...by a bash coproc`, `...by a bash EXIT trap`, `...piped into sh`,
`...started through a zsh glob path`), which block the effect while `AIDLC_ROLE=worker` stays in the environment.

## Green Gate

- Last green report: pending (run by the coordinator)
- Attempts in this round: 0

## Dependencies Added

None

## Developer Notes

The full suite under `AIDLC_ROLE=worker` in the worker environment fails unrelated autonomy and hook-CLI tests; the
green gate runs in the coordinator environment.
