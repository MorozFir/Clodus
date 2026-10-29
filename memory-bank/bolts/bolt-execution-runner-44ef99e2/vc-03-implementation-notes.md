---
stage: implement
bolt: bolt-execution-runner-44ef99e2
created: 2026-10-20T19:30:00Z
---

# Implementation Notes - bolt-execution (runner)

## Summary

`aidlc-run` prepares a bolt run: it selects the backend by the ordered decision table (flag, intent setting, personal
override, project setting, table rules, subagent fallback) with one Orca probe, creates the bolt worktree through
`aidlc-git bolt start`, writes the brief, the permission profile and the run state, and prints either the two-step Orca
launch or the subagent spawn spec; `finish` appends one model-run record with the backend rule. Workers are marked
(`AIDLC_ROLE`, `AIDLC_BACKEND`, `AIDLC_BOLT`, `AIDLC_COORDINATOR_ROOT` for Orca; a literal Bash prefix for subagent
workers), the hook enforces the profile with escalation events and never asks, and the gate and `aidlc-run` refuse
human-decision commands under the worker role. Stage-level `aidlc-models delegate` is removed.

## Files Changed

- [x] `integrations/specsmd/src/run/orca-binary.ts` - single Orca binary resolver and the probe (`status`, worker-caller check through `AIDLC_ROLE` or `orchestration check --peek`)
- [x] `integrations/specsmd/src/run/execution-config.ts` - `memory-bank/execution.yaml` loader (one key table, defaults, exit 5), intent `execution.backend`, personal `executor`
- [x] `integrations/specsmd/src/run/select.ts` - backend selection by the decision table with rule ids and fallback
- [x] `integrations/specsmd/src/run/launch.ts` - the only Orca launch builder (`terminal create --command` + `worker-start --terminal {terminal}`), worker environment list
- [x] `integrations/specsmd/src/run/subagent.ts`, `brief.ts`, `profile.ts` - spawn spec, brief per bolt type, permission profile (`dontAsk`, allow/deny)
- [x] `integrations/specsmd/src/run/run-state.ts`, `start.ts`, `finish.ts`, `cli.ts` - run state with lock and atomic write, start with rollback, finish with the run record, command tree
- [x] `integrations/specsmd/src/run/scheduler/commands.stub.ts`, `questions/commands.stub.ts` - seam stubs `runSchedulerCommand`, `runQuestionsCommand`
- [x] `integrations/specsmd/src/bin/aidlc-run.ts`, `bin/aidlc-run`, `package.json` - entry point, launcher, bin entry
- [x] `integrations/specsmd/src/hook/worker-markers.ts`, `worker-profile.ts`, `pre-tool-use.ts`, `bash-rules.ts` - worker detection, marker guard, subagent prefix, profile enforcement with escalation, shared invocation finder
- [x] `integrations/specsmd/src/gate/loop/worker-role.ts`, `gate-cli.ts`, `context.ts` - worker-role refusal before any state access, trusted level in bolt worktrees, procedural budget raise refused below autonomous
- [x] `integrations/specsmd/src/autonomy/trusted-root.ts`, `level.ts`, `rules.ts`, `command-kind.ts`, `commands.ts` - level from the topic, parsers reusable on `git show` output, launcher-form classification, fail-closed bolt state, worker refusal table
- [x] `integrations/specsmd/src/models/delegate/` - `command.ts`, `delegate.ts`, `orca.ts`, `types.ts` removed; `executor.ts` keeps `nativeModelPattern`
- [x] `integrations/specsmd/src/models/cli/main.ts`, `src/models/runs/orca.ts`, `src/git/worktree/orca-client.ts`, `src/models/catalog/coverage.ts` - `delegate` dropped, binary from the resolver, coverage maps the bolt-worker definition to `construction.worker`
- [x] `.specsmd/aidlc/model-catalog.yaml`, `memory-bank/execution.yaml`, `src/schema/execution.schema.json`, `.claude/agents/aidlc-bolt-worker.md`, `.gitignore` - catalogue key, project execution settings, schema, subagent worker definition, ignored run state and run directories
- [x] `.specsmd/aidlc/skills/construction/bolt-start.md`, `.specsmd/aidlc/templates/construction/bolt-types/tdd-verified-construction-bolt.md`, `third_party/specsmd/` - one execution model in the skill texts; `model-selection` patch re-recorded (`aidlc-sync verify` drift 0)

## Decisions

- **Order of hook checks for a bound worker**: subagent prefix, marker guard, profile with escalation, then the existing rules; a worker-marked call without a bolt binding (role run, `AIDLC_ROLE` without `AIDLC_BOLT`) keeps the existing rules and then the marker guard, so existing deny reasons stay unchanged.
- **Human-decision gate commands escalate**: the profile check also runs the existing worker guard, so launcher forms of decision commands are denied with an escalation line even when no deny rule matches their text.
- **Rule matching**: a simple command is matched as assignments plus words; `:*` rules are word prefixes for allow and plain prefixes for deny; `//x` and `/x` are absolute paths in write rules; a pattern without glob characters covers everything below it; redirect targets are checked as writes (`/dev/null`, `/dev/stdout`, `/dev/stderr` excepted); `cd`/`pushd`/`popd` are not matched.
- **Backend marker alone**: a call with only a non-empty `AIDLC_BACKEND` counts as worker-marked; it matches no bolt, so it gets the marker guard after the existing rules and no profile.
- **Escalation stage**: the gate phase of the bolt worktree, or `null`.
- **Unbound worker calls**: an incomplete marker, no active run, a missing subagent prefix or a write that matches no single subagent run are denied without an escalation line (no bolt to attribute).
- **Trusted level**: the gate also takes the bolt's intent from `bolt.md` at the base commit; a different intent makes the decision human. `decide-allowed` reports `level: "unknown"` with rule `always-human.level-untrusted` when the level cannot be trusted.
- **Missing vs unreadable bolt state**: a `state.json` that exists nowhere leaves the rule table in charge; one that exists but cannot be read or validated makes a coordinator decision human (`always-human.bolt-state-unreadable`).
- **Run state**: the lock directory is `memory-bank/intents/<intent>/.run-lock/` (ignored); an empty run state deletes the file, which is how a failed start rolls back; a failed `aidlc-git bolt start` exits with git's own code.
- **Dry run**: predicts the worktree path with the git provider's path rule.
- **Peek**: a failed `orchestration check --peek` makes Orca unavailable (fail closed).
- **Routing**: `aidlc-run` passes raw arguments to the questions, autonomy, decide-allowed and scheduler handlers; `finish` goes through the command tree to `finishRun`, `runFinishCommand(argv, ctx)` is exported for the scheduler; both seam stubs receive argv starting with the command name.

## Deviations

- `.claude/agents/aidlc-bolt-worker.md` carries `model: sonnet`: a locked coverage test requires a model on every `aidlc-*.md`; the spawn still passes model and effort.
- The hook's raise guard of `aidlc-run autonomy set` does not use the trusted level source (plan Design): workers cannot run `autonomy set` at all (PC-2) and the lookup would cost latency on every call.
- Changes after CP-A from coordinator decisions (vc-01-plan.md "Changes after CP-A"): seam contract and `finish` routing; execution.yaml key set; `AIDLC_BACKEND`, `subagent_resume`, `inbox` refusal; `construction.worker: { tier: standard, effort: medium }`; owned paths `src/models/catalog/{coverage,test-helpers}.ts`.

## Conflicts Raised

- `c-2716e1348870` (`src/run/start.test.ts` backend-selection#AC-1): execution.yaml fixture keys replaced by the coordinator key set; resolved test-wrong (procedural, coordinator), lock epoch 2.
- `c-6124f92ca239` (`src/hook/worker-profile.test.ts` worker-permission-profile#AC-7): fake worker commit without scope plus the coordinator alignment items; resolved test-wrong (procedural, coordinator), lock epoch 3.

## Green Gate

- Last green report: `verification/gates/green-0-3.json` (pass: tamper, build, typecheck, lint, test, stability 3 runs / 188 tests, coverage)
- Attempts in this round: 3 (green-0-1: test step timed out at load average ~45; green-0-2: one test failed in the coverage run only, a rerun of the full coverage suite passed - load, not code)

## Dependencies Added

None.

## Developer Notes

- Residual risk (PC-3): a program that edits its own environment (for example an interpreter one-liner) is not detected; `sudo` or `ssh` resetting the environment are not treated as marker removal.
- `docs/en|ru/model-selection/{guide,configuration}.md` still describe `aidlc-models delegate`; they are updated by `methodology-docs` (coordinator decision).
- `bolt-execution-effort-44ef99e2` adds the same coverage mapping line and edits other catalogue lines; `human-interface-questions-44ef99e2` adds lines at the top of `preToolUse`: merges at integration.
- Work trees checked out with umask 002 give 0775 launchers; `src/models/cli/launcher.test.ts` expects 0755 (environment, not code).

## Fix Round 1 (after verification round 1, lock epoch 4)

- f-1ad29eecb509 / f-c9d6cf5d2c4f: every subagent call other than `aidlc-bolt-worker` is bound to the running
  subagent run whose worktree contains its working directory, a static `cd`/`pushd`/`git -C` target or the written
  path (plain and real path); run states are searched in the hook root, the main work tree and `CLAUDE_PROJECT_DIR`;
  a bound call is denied with the profile reason and one escalation line. Residual: a `cd` to a run-time path does
  not bind a nested subagent.
- f-7b8b525c51f4: the marker guard of a bound worker runs inside the profile check (action, profile and marker in the
  reason, one escalation line); unbound workers get the marker denial after the existing rules.
- f-dad656d40527 / f-dd984416c562: the hook treats `git ... --output[=]<file>` and its abbreviations as a write for
  bound workers; the profile denies `git diff|log|show *--out*` (also denies `--output-indicator-*`); verification
  allow rules are the words before the first option plus the configured form up to the first placeholder.
- f-5ede7a6da03c: worktree kind is read from the `HEAD` file; a linked worktree with a detached or unreadable `HEAD`
  or an invalid `bolt/` id fails closed. A detached main work tree still counts as `other`.
- f-3eac7346e917: every decision in a non-`other` work tree is logged to the trusted topic worktree, else the main
  work tree, never the bolt worktree; without the intent there the command exits 3 and the state is unchanged.
- f-1b8a42f03ad4: the profile allows `aidlc-run finish <own bolt>` only; `finish` refuses a worker naming another bolt.
- f-150c131b5d80: brief and profile are built for the planned worktree before `aidlc-git`, rebuilt for the real one;
  a failure after the git step names the remaining branch and worktree.
- f-8fea661a413d: a model that is not a native alias of the client makes `subagent` unavailable.
- f-ed8fdc8a2100 / f-ff182667d8a1: other clients get the single-step `worker-start --agent <orca_agent>` launch, no
  profile file, `permission_profile: null`, note `profile_enforced: false`; a client without `orca_agent` exits 5.
- f-8721246c9b35: `bolt-start.md` step 6 starts a planned bolt with `aidlc-run start` when model selection is set up
  (`aidlc-git bolt start` only without it); patch re-recorded, drift 0.
- f-3f34018bbb0c, f-e2083d25ff82, f-b87c3019fe82: comment wording, decision-record residual risk, worker definition
  and briefs with the `AIDLC_BACKEND` prefix.

## Fix Round 2 (after verification round 2, lock epoch 5)

- f-a8792930b644 / f-57c74242810c: the profile allows `grep`, `rg`, `sed -n`, `find` and `git grep` next to `ls`,
  `pwd`, `cat`, `head`, `tail`, `wc`, and denies their writing or executing forms: `sed -i`/`--in-place`,
  `find -exec`/`-execdir`/`-ok`/`-okdir`/`-delete`/`-fprint*`/`-fls`, `rg --pre`, `git grep -O`/`--open-files-in-pager`
  (substring deny rules; a path containing such a word is denied too). Role subagents bound to a subagent bolt use the
  same profile through the existing binding. Residual: a `w` command inside a `sed -n` script is not recognised.
- f-f2f5b5b7d843 / f-17db53f730a2: `aidlc-run finish` by a worker without `AIDLC_BOLT` (subagent prefix) finds the
  active run whose worktree is the repository root of its working directory in the run states of every work tree of
  the repository (main work tree first); the coordinator root is the work tree holding that run. Another bolt or no
  such run exits 3. An Orca worker keeps the `AIDLC_BOLT` / `AIDLC_COORDINATOR_ROOT` binding.
- f-10f49f9141c2: `src/hook/worker-profile.ts` resolves the target word of a redirect and of `git --output` through
  one function (`writeTarget`) the way the shell expands it: a leading `~` or `~/` is the home directory (`HOME` of the
  hook environment when absolute, else the home of the user), an absolute word is itself, any other word is relative
  to the current directory after the static `cd` steps. `~user` (home of another user is not resolved), a word with
  `$` or a backtick, an unknown home and an unknown current directory are denied to a bound worker with the profile
  reason and an escalation line.
- f-ac492dda34b8: a decision in a bolt worktree whose event log root cannot be found (no existing topic worktree from
  `git.topic_worktree` at the base commit and no main work tree holding the intent) is still refused with exit 3 and
  the state unchanged; the message now names `git.topic_worktree` of the intent's `requirements.md` at the bolt's
  base commit and gives remedies that change the lookup: restore a work tree of the topic branch at the recorded path,
  or check the topic branch out in the main work tree, then repeat the decision. The previous remedy (run the command
  in the coordinator work tree) is removed.

## Fix Round 3 (after verification round 3, lock epoch 6)

- f-10acc0d75a31 / f-4e8995ec6956 / f-aee53529ba76 / f-c06a0b819a9f: a structural check
  (`src/hook/worker-read-forms.ts`, called from the profile check of `src/hook/worker-profile.ts` after the allow
  rules) replaces the reliance on substring deny rules for `sed` and `git grep`; a failing call is denied with the
  profile reason and one escalation line, like any out-of-profile call.
- `sed`: allowed only when every option is a read option (`-n`, `-E`, `-r`, `-z`, `-u`, `-s`, `-e`, `-l` and their
  long forms, abbreviations resolved against the GNU option list; `-i` in any bundle or suffix form, `--in-place` and
  its abbreviations, `-f`/`--file`, unknown and ambiguous options are refused) and every script command only prints:
  `e`, `w`, `W`, `s` with the flag `w` or `e`, unknown commands and unclosed addresses or `s`/`y` commands are
  refused (fail closed). `r`/`R` (read a file) and `a`/`i`/`c` (print text) stay allowed.
- `git grep`: `-O` anywhere in a short-option bundle (value options `-e -f -A -B -C -m` end the bundle) and
  `--open-files-in-pager` or any abbreviation of it are refused; options after `--` are not inspected.
- The substring deny rules of round 2 stay in the profile for the client's own matcher (defense in depth); they can
  deny a harmless call whose path or pattern contains such a word.
- Residual: the check reads the words after the shell parse; a script built at run time (variable, command
  substitution) is judged by its literal text. A program path form (`/usr/bin/sed`) is not inspected, because no allow
  rule matches it.
