---
stage: plan
bolt: human-interface-guards-93c27685
created: 2026-11-02T02:00:00Z
---

# Plan - human-interface (guards)

## Objective

Close the bypasses of the worker read-only rule and of the decision guard, remove `finish <bolt>` from the worker allow
list, and settle every FR-3 finding as `fixed`, `already closed` or `accepted`. Stories: `worker-read-rule-bypasses`,
`launcher-and-decision-guard`, `guard-findings-settlement`.

## Criteria

### worker-read-rule-bypasses

- `worker-read-rule-bypasses#AC-1`: **Given** `sed -n "t;w /tmp/x"` or any script with a label or branch command followed by `;` and a writing or executing command, **When** a worker runs it, **Then** it is denied
- `worker-read-rule-bypasses#AC-2`: **Given** clustered short options (`sed -ni`), `git grep` long options with a pager, quoted `~` and Bash calls without `cwd`, **When** a worker runs them, **Then** the rule decides on the parsed form and denies the write forms
- `worker-read-rule-bypasses#AC-3`: **Given** zsh grouping, **When** parsed, **Then** the zsh grammar is used
- Edge cases: `none`

### launcher-and-decision-guard

- `launcher-and-decision-guard#AC-1`: **Given** a command that hides `aidlc-gate` behind `xargs --`, `coproc`, `trap`, `ssh` words or a launcher form, **When** a worker runs it, **Then** the decision guard denies it
- `launcher-and-decision-guard#AC-2`: **Given** the coordinator root, **When** resolved, **Then** it is never taken from a worker-writable tree
- `launcher-and-decision-guard#AC-3`: **Given** a budget decision, **When** classified, **Then** it is not procedural; a missing verification state is answered by the strict table, not the plain table
- Edge cases: `none`

### guard-findings-settlement

- `guard-findings-settlement#AC-1`: **Given** a guard finding accepted as a limit, **When** it is recorded, **Then** a test shows that the tool-level refusal under `AIDLC_ROLE=worker` (or the worker permission profile) blocks the effect, and the refusal is named
- `guard-findings-settlement#AC-2`: **Given** the FR-3 findings, **When** the unit is settled, **Then** every listed finding id ends in exactly one of `fixed` (a repro test that failed before passes after), `already closed` (the closing test is named) or `accepted` (documented limit with rationale), recorded in the implementation notes of the owning bolt
- Edge cases: `none`

### Hand-over item (coordinator, scope note)

- `worker-read-rule-bypasses#AC-2` is not the home of this item; it is tracked as `launcher-and-decision-guard#AC-1`
  context: `finish <bolt>` is removed from the worker allow list of `src/run/profile.ts` (closes
  `finish-refused-for-worker` AC-2 of bolt-execution-finish-isolation). Test: `profile.test.ts`.

## Triage of the 19 FR-3 findings (against the code of the topic branch)

| Finding | Sev | Disposition | Closing or repro test (planned) |
|---------|-----|-------------|--------------------------------|
| f-115e18bdad50 | high | fixed | `sed -n "t;w /tmp/x"` family denied (`sedScriptProblem` ends `b t T :` labels at `;`) |
| f-4ab36757dfee | high | fixed | same repro as f-115e18bdad50 (`e` after `;`) |
| f-4e8995ec6956 | high | already closed | `src/run/findings-r3.test.ts::round 3: sed -n script commands > f-4e8995ec6956 ...` (label remainder fixed under f-115e) |
| f-aee53529ba76 | medium | already closed | `findings-r3.test.ts::... f-aee53529ba76 an Orca worker sed -n script ...` |
| f-c06a0b819a9f | medium | already closed | `findings-r3.test.ts::... f-c06a0b819a9f a subagent worker cannot write gate files ...` |
| f-c24c91f82eba | info | fixed (quote-aware `~`) or accepted if the parser drops quote marks; decided in stage 2 | `worker-profile` test: quoted `"~/x"` resolves under cwd |
| f-4ad0e7623f09 | low | fixed | `pre-tool-use` worker-marked Bash without `cwd` is checked, not skipped |
| f-a8792930b644 | low | already closed | `src/run/findings-r2.test.ts::f-a8792930b644 ...` (two tests) |
| f-b1ed4a05d4be | low | already closed | `src/run/findings-r1.test.ts::f-b87c3019fe82 the bolt worker definition ...` (prefix in `.claude/agents/aidlc-bolt-worker.md`) |
| f-be8eb5d37d4d | high | fixed | `aidlc-g(a)te` (zsh glob group) denied for a worker |
| f-03d51c139a11 | medium | fixed | `bash -c "aidlc-gate '$(echo abort)' ..."` denied |
| f-11214ba1099d | medium | fixed | `xargs --max-args 1 aidlc-gate abort ...` denied by hook and classified by `classifyCommandLine` |
| f-42ff26b7e693 | medium | fixed | `coproc aidlc-gate ...`, `trap '<gate>' EXIT` denied |
| f-fac8eb31064e | medium | fixed | `ssh host aidlc-gate '$(echo abort)' ...` denied (marks ignored for ssh words) |
| f-fc28115d103a | medium | fixed for workers (shell reading script from input denied without a name match); the role-cleared variant is accepted with the tool-level refusal `gate/loop/worker-role.test.ts::PC-1 refuses a gate command piped into sh` |
| f-819e6ee46a49 | low | already closed | `autonomy/decide-allowed-runner.test.ts::PC-6 classifies the shell, env, time, command, exec, nohup, path and node launcher forms` |
| f-638f7d3b23d8 | medium | already closed | `decide-allowed-runner.test.ts::PC-7 at assisted a budget raise is human and its procedural declaration exits 3, while autonomous leaves it to the coordinator` |
| f-6f53c0ef247d | medium | fixed | missing bolt state + `budget` raise at autonomous answers `human` (strict table) |
| f-ece85859884b | medium | gate side already closed (`autonomy/trusted-root.test.ts::PC-5 ...`); `aidlc-run ask` caller (`run/questions/worktrees.ts`) outside `owned_paths`: one question to the coordinator |

## Scope

Profile: `ts`

- `production_globs`: `integrations/specsmd/src/**/*.ts` (profile default); changes planned in `src/hook/worker-read-forms.ts`,
  `src/hook/bash-rules.ts`, `src/hook/shell.ts` (if the zsh group needs it), `src/hook/pre-tool-use.ts`,
  `src/hook/worker-profile.ts`, `src/autonomy/commands.ts`, `src/autonomy/level.ts`, `src/run/profile.ts`
- `test_globs`: profile defaults; new tests in `src/hook/human-interface-guards.test.ts`,
  `src/autonomy/human-interface-guards.test.ts`, `src/run/profile.test.ts`
- `stub_files`: none (all changes edit existing exported functions; the red gate fails on assertions)
- Public interfaces touched: `sedScriptProblem`, `checkDecisions` / `decisionGuard`, `classifyCommandLine`,
  `runDecideAllowedCommand`, `preToolUse`, `buildPermissionProfile`

## Planned Traceability

| Criterion | Planned tests | Notes |
|-----------|---------------|-------|
| `worker-read-rule-bypasses#AC-1` | `src/hook/human-interface-guards.test.ts` :: sed label and branch commands followed by `;` and `w`/`e`/`s///w` are denied; plain label scripts stay allowed | f-115e, f-4ab3 |
| `worker-read-rule-bypasses#AC-2` | same file :: clustered `-ni`, `git grep --open-files-in-pager`/abbreviations, quoted `~` target, Bash call without `cwd` | f-c24c, f-4ad0 |
| `worker-read-rule-bypasses#AC-3` | same file :: `aidlc-g(a)te` and `{a,b}` group forms are denied for a worker (zsh grammar) | f-be8e |
| `launcher-and-decision-guard#AC-1` | same file :: `xargs --max-args 1`, `coproc`, `trap`, `ssh` quoted word, `bash -c "..."` double quotes, stdin shell; `src/autonomy/human-interface-guards.test.ts` :: classifyCommandLine of the same lines | f-1121, f-42ff, f-fac8, f-03d5, f-fc28 |
| `launcher-and-decision-guard#AC-2` | `src/autonomy/human-interface-guards.test.ts` :: coordinator root of a bolt worktree ignores a worker edit of `requirements.md` | f-ece8; needs `run/questions/worktrees.ts` (question) |
| `launcher-and-decision-guard#AC-3` | same file :: missing state + budget raise at autonomous is `human` | f-6f53, f-638f |
| `guard-findings-settlement#AC-1` | `gate/loop/worker-role.test.ts` named for each accepted limit (existing); a settlement test that checks the named files exist | existing tool-level tests are cited, not rewritten |
| `guard-findings-settlement#AC-2` | `manual` | settlement table in `vc-03-implementation-notes.md`; checked at CP-C against the table above |
| profile hand-over | `src/run/profile.test.ts` :: worker allow list has no `finish <bolt>` rule | scope note |

## Properties

- `worker-read-rule-bypasses#AC-1`: For any sed script in which a label or branch command is followed by `;` and a `w`, `W`, `e` or `s///w|e` command, the read check SHALL report a problem.
- `launcher-and-decision-guard#AC-1`: For any long option of `xargs` with a separate value placed before `aidlc-gate`, the decision guard SHALL deny a worker line that runs a human-only gate command.

## Security Surface

- Entry points: Bash `command` text and `cwd` of the `PreToolUse` hook; `aidlc-gate decide-allowed --command`; `requirements.md` read by `aidlc-run ask`.
- Trust boundaries: worker (untrusted) command text and worker-writable work tree content versus coordinator decisions.
- Sinks: file writes through `sed`, `git grep` pager, shell execution through launchers, human-only gate decisions.
- Text guards are defense in depth; the tool-level refusal of `aidlc-gate` under `AIDLC_ROLE=worker` is the enforcement point.

## Loop Settings

- Review: one review round after the green gate, at the end of the bolt (`loop.rule_version` 2 of the snapshot)
- `max_fix_passes`: 1 (project default kept)
- Justification: 3 stories, 9 criteria, security-sensitive guard code of high complexity; one fix pass is enough for load-bearing findings.

## Loop Overrides

none

## Prior Decisions

`memory-bank/standards/decision-index.md` does not exist; none. `memory-bank/standards/coding-standards.md` "Security and Enforcement" applies to guard findings without an enforcement point.
