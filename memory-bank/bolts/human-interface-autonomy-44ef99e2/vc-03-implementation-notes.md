---
stage: implement
bolt: human-interface-autonomy-44ef99e2
created: 2026-10-19T19:20:00Z
---

# Implementation Notes - human-interface (autonomy)

Describe what changed and why, without code: no snippets, signatures or line-by-line explanations. The functional
verifier compares these notes with the diff after its own tracing, so state facts that can be checked.

The bolt is implemented in three parts: Part 1 (autonomy module, this section), Part 2 (decision records of
`aidlc-gate`, `src/gate/**`) and Part 3 (hook guard, `src/hook/**`). Parts 2 and 3 append their sections below.

## Part 1: autonomy module

### Summary

The module `integrations/specsmd/src/autonomy/` implements the level resolution (intent `autonomy:` key, then
`memory-bank/autonomy.yaml`, then `supervised`), the single rule table with the budget exception, the `events.jsonl`
writer, the decision-record helpers for the gate and the two handlers `runAutonomyCommand` and
`runDecideAllowedCommand` of the handler contract. The repository ships `memory-bank/autonomy.yaml` with
`default_level: assisted`. All 37 tests of `src/autonomy/autonomy-level.test.ts` and `src/autonomy/decide-allowed.test.ts`
pass; no locked test was changed.

### Files Changed

- [x] `integrations/specsmd/src/autonomy/rules.ts` - pure rule table without file system access or hook imports:
  level and kind literals, `decide`, `rulesFor`, level order, the budget exception, the classification of the seven
  human-decision commands of `aidlc-gate` from their arguments (kind, recorded command text, whether `procedural` may
  be declared, whether the command raises the budget, static `--bolt`)
- [x] `integrations/specsmd/src/autonomy/level.ts` - intent id validation, intent paths, reading and validation of
  `memory-bank/autonomy.yaml` and of the `autonomy:` key of `requirements.md`, `resolveLevel`, `resolveProjectLevel`,
  `coordinatorRoot`
- [x] `integrations/specsmd/src/autonomy/events.ts` - `events.jsonl` writer: one JSON line with `"v":1` first, appended
  under the lock directory `events.jsonl.lock` (`withLock` of `src/shared/fs-atomic.ts`), a missing final newline of the
  file is written first, the file is synced; errors propagate
- [x] `integrations/specsmd/src/autonomy/decisions.ts` - `decided_by`/`level`/`rule` fields, authorisation of a
  coordinator decision with the refusal message `<kind> is a human decision at level <level> (rule <rule>)`, decision
  ids `d-<8 hex>` and the `decision` line in the key order of decision-record AC-1
- [x] `integrations/specsmd/src/autonomy/command-kind.ts` - classification of a command line (`--command` of
  `decide-allowed`) with `parseCommandLine` of `src/hook/shell.ts` and `gateArguments` / `humanOnlyCommand` of
  `src/hook/bash-rules.ts`, plus `git push` and `gh pr create`
- [x] `integrations/specsmd/src/autonomy/budget.ts` - budget snapshot of a bolt from `verification/state.json` (round,
  `max_rounds`, `extra_rounds_used`, `max_extra_rounds`) and `verification/findings.json` (size of `loadBearingSet`)
- [x] `integrations/specsmd/src/autonomy/set-level.ts` - `set --intent` (event line, then atomic rewrite of only the
  `autonomy` entry of `requirements.md`) and `set --project` (atomic rewrite of `autonomy.yaml` with comments kept and
  one `history` entry)
- [x] `integrations/specsmd/src/autonomy/commands.ts` - the two handlers: strict option parsing (`node:util.parseArgs`),
  output formats of the handler contract, mapping of typed errors to exit codes 2, 3, 5 and 1 with empty stdout
- [x] `integrations/specsmd/src/autonomy/errors.ts` - `AutonomyConfigError` (exit 5, file and key),
  `IntentNotFoundError` (exit 2), `HumanDecisionError` (exit 2, carries the rule), `RefusedError` (exit 3); the stub
  class `NotImplementedError` is removed
- [x] `integrations/specsmd/src/hook/bash-rules.ts` - `gateArguments` and `humanOnlyCommand` are exported (keyword
  and one bilingual comment added, behavior unchanged)
- [x] `integrations/specsmd/src/schema/autonomy.schema.json` - JSON schema `aidlc-autonomy/v1` of
  `memory-bank/autonomy.yaml` (`schema`, `default_level`, `history`, `notify`; unknown keys rejected)
- [x] `memory-bank/autonomy.yaml` - project settings with bilingual header, `schema: aidlc-autonomy/v1`,
  `default_level: assisted` (CP3 decision 1)

### Library API for Parts 2 and 3

Final names (the plan lists them as provisional):

- `rules.ts`: `AUTONOMY_LEVELS`, `DECISION_KINDS`, `DECIDERS`, `DEFAULT_LEVEL`, `ALWAYS_HUMAN_KINDS`, `HUMAN_RULE`
  (`human`), `BUDGET_EXHAUSTED_RULE` (`always-human.budget-exhausted-load-bearing`), `GATE_DECISION_COMMANDS`;
  `isAutonomyLevel`, `isDecisionKind`, `levelRank` (0, 1, 2 for supervised, assisted, autonomous; a raise has a higher
  rank), `decide`, `rulesFor`, `isBudgetExhausted`, `applyBudgetException` (turns a coordinator decision into a human
  one with the budget rule when no round is left and a load-bearing finding is open), `decideBudgetRaise`,
  `classifyGateCommand` (command name as returned by `humanOnlyCommand` plus the arguments after `aidlc-gate` -> kind,
  recorded command text of interpretation 9, procedural allowed, budget raise, static bolt; `conflict resolve` without
  a static `--as` of the three resolutions is reported as not classifiable), `optionValue`, `hasOption`
- `level.ts`: `PROJECT_FILE`, `PROJECT_SCHEMA`, `PROJECT_KEYS`, `assertIntentId` (exit 2 for a non-slug id),
  `intentDir`, `requirementsPath`, `intentExists`, `requireIntent` (exit 2 when the intent directory is missing),
  `readProjectFile`, `resolveProjectLevel` (level and source `project|default`), `readRequirements`, `intentLevelOf`,
  `resolveLevel` (level and source `intent|project|default`; validates the intent key and the project file at every
  call), `coordinatorRoot` (interpretation 7), `displayPath`
- `events.ts`: `eventsPath`, `eventLine`, `appendEvent` (root, intent, record without `v`), `withEventLock` (runs a
  callback under the log lock with an appender that does not take the lock again)
- `decisions.ts`: `UNKNOWN_LEVEL`, `decisionFields` (decider, level or null, rule decision), `authorizeDecision`
  (decider, level or null, kind or declared `procedural`, optional budget snapshot -> record fields, or
  `HumanDecisionError` exit 2), `humanDecisionMessage`, `newDecisionId`, `decisionLine`
- `command-kind.ts`: `classifyCommandLine` (decision, none, multiple or invalid), `kindOfCommand`
- `budget.ts`: `readBudgetSnapshot` (root, bolt -> snapshot, or null when the bolt has no `state.json`)
- `errors.ts`: `AutonomyConfigError`, `IntentNotFoundError`, `HumanDecisionError`, `RefusedError`, `EXIT_REFUSED`,
  `EXIT_CONFIG`
- `commands.ts`: `runAutonomyCommand`, `runDecideAllowedCommand`, `AutonomyIo`, `CommandResult` (handler contract)

Load order: `rules.ts`, `level.ts`, `events.ts`, `decisions.ts` and `errors.ts` import nothing from `src/hook/`.
`command-kind.ts` (and `commands.ts` through it) imports `src/hook/bash-rules.ts` statically, so the hook must load it
lazily (dynamic import) to keep the module graph free of a load-time cycle.

### Decisions

- **`kindOfCommand` moved out of `rules.ts`**: it lives in `command-kind.ts` so that `rules.ts` stays pure and the hook
  and the gate can import the table statically without loading the hook rules; the stub signature was marked as
  changeable at stage 3 by the test plan.
- **Line edit of `requirements.md`**: `set --intent` replaces only the `autonomy:` line (keeping its spacing and a
  trailing comment when the value is a plain word), or inserts `autonomy: <level>` before the closing delimiter when the
  key is absent. The result is parsed again and must equal the old data with the new level and the same body; otherwise
  the header is rewritten through the YAML document of `src/shared/frontmatter.ts` (the YAML serializer alone reformats
  flow collections, so it is only the fallback).
- **Order in `set --intent`**: under the `events.jsonl.lock` lock the level in effect is resolved again, the
  `autonomy-change` line is appended and then `requirements.md` is written, the same "log before state" order as
  decision-record EC-1. Two concurrent sets therefore serialize and the second `from` equals the first `to` (EC-4).
- **Project file lock**: `set --project` serializes on the lock directory `memory-bank/autonomy.yaml.lock`; the file is
  edited through the parsed YAML document so the hand-written header comments survive.
- **Validation is strict on every resolution**: the project file is validated even when the intent key overrides it,
  so a broken `autonomy.yaml` exits 5 for every command (AC-8: never a silent fallback). `history: null` is accepted as
  an empty history; `notify` must be a mapping, its keys are left to the notification story.
- **`get` and `set --intent` for a missing intent directory** exit 2 naming the intent; a missing `requirements.md` in
  an existing intent directory resolves from the project or default for `get` and exits 2 for `set --intent`.
- **`decide-allowed` checks**: usage errors (exit 2) and the procedural refusal (exit 3) come before the level is read
  (exit 5). `--kind` together with `--command` must equal the derived kind or be `procedural`; `procedural` is accepted
  only for `resume` and `conflict resolve --as test-wrong|implementation-wrong`, every other derived kind, including the
  dispositions `budget` and `finding accept`, is refused with exit 3 and `a <derived> decision cannot be declared
  procedural`. The JSON output adds `derived_kind` when a procedural declaration replaced the derived kind.
- **Budget exception scope**: it applies to every coordinator decision on a budget raise (`budget`,
  `resume --extra-round`), also when `procedural` is declared for `resume --extra-round`, so a declaration cannot bypass
  it. The bolt comes from `--bolt` of `decide-allowed` or a static `--bolt` of the command (both given and different:
  exit 2); a bolt without `verification/state.json` uses the table row; an invalid state or ledger exits with the gate
  error code.
- **`coordinatorRoot`**: a set `git.topic_worktree` that is not an existing directory exits 5 naming
  `git.topic_worktree`, instead of falling back to the bolt work tree, so a decision line never lands in the bolt copy.
- **`appendEvent` requires the intent directory** (exit 2 otherwise) and creates no intent directory; the gate checks
  `intentExists` first to skip the event line for bolts whose intent is absent (interpretation 8).

### Deviations

- `kindOfCommand` is exported from `command-kind.ts`, not from `rules.ts` (see Decisions).
- Project and intent sets leave an empty lock directory (`memory-bank/autonomy.yaml.lock/`,
  `memory-bank/intents/<intent>/events.jsonl.lock/`) after the lock is released; `withLock` keeps its directory by
  design and git does not track empty directories.

### Conflicts Raised

None.

### Dependencies Added

None.

### Developer Notes

- `decide-allowed` with a non-static `--bolt` inside `--command` (for example `$BOLT`) cannot read the budget and
  answers from the table row; the gate re-resolves the level and the budget itself (decision-record EC-2).
- The handlers take the root from their caller (`AutonomyIo.root`); they do not call `coordinatorRoot`.

## Part 2: gate decision records

### Summary

Every human-decision command of `aidlc-gate` (`checkpoint` approve and `--reject`, `resume`, `abort`, `budget`,
`finding accept`, `conflict resolve`, `lock --upstream`) takes `--decided-by human|coordinator`,
`--declared-kind procedural` and `--question <id>`, authorises the decision through the autonomy library before any
write, appends the `decision` line to `events.jsonl` of the coordinator root, then saves its record with
`decided_by`, `level` and `rule`. `aidlc-gate report --json` lists `decisions` and `coordinator_decisions`.

### Files Changed

- `integrations/specsmd/src/gate/loop/gate-cli.ts` - the three options on the human-decision commands
- `integrations/specsmd/src/gate/loop/context.ts` - shared decision step (`recordGateDecision`): intent from `bolt.md`,
  level in the coordinator root, authorisation, event line, decision mark
- `integrations/specsmd/src/gate/loop/commands-lifecycle.ts` - checkpoint approve/reject records; `status` shows legacy
  records as `human`/`unknown`/`human`
- `integrations/specsmd/src/gate/loop/commands-control.ts` - `resume`, `finding accept`, `abort`
- `integrations/specsmd/src/gate/loop/commands-budget.ts` - `budget_history` entry fields, budget exception
- `integrations/specsmd/src/gate/loop/commands-conflict.ts`, `conflicts.ts` - resolution fields
- `integrations/specsmd/src/gate/loop/commands-gates.ts` - `lock --upstream` history entry
- `integrations/specsmd/src/gate/loop/types.ts`, `state.ts` - optional decision keys, validation
- `integrations/specsmd/src/gate/loop/report.ts` - `decisions`, `coordinator_decisions`
- `integrations/specsmd/src/gate/ledger/types.ts`, `ledger.ts`, `validate.ts` - ledger resolution fields
- `integrations/specsmd/src/schema/loop-state.schema.json`, `ledger.schema.json` - optional keys
- `integrations/specsmd/src/autonomy/level.ts` - `coordinatorRoot` falls back to the current work tree when
  `git.topic_worktree` is not an existing directory (plan interpretation 7)
- `integrations/specsmd/src/autonomy/decisions.ts` - `RECORDED_LEVELS`

### Decisions

- Authorisation runs before any write; a refusal leaves `state.json`, ledger, conflicts, lock and `events.jsonl`
  byte-identical. The event line is appended before the state write, so a failed append exits 1 without a state
  change (decision-record#EC-1).
- History entries (`checkpoint-rejected`, `resume`, upstream `lock`) carry only `decided_by`, `level`, `rule`; the
  report reads the approver of a rejection from the history `detail` and of `lock --upstream` from the lock
  amendment of the same epoch.
- An abort caused by `conflict resolve --as spec-wrong` is not counted as a separate decision in the report.
- `--decided-by`, `--declared-kind` or `--question` on a plain `lock` (without `--upstream`) exits 2.
- A bolt whose intent directory is missing records human decisions with the project level and refuses coordinator
  decisions with exit 2.

### Deviations

- `loop-state.schema.json` keeps its compact style; it already failed `prettier --check` before this bolt and is
  outside the `format:check` globs.
- The approver of a rejection is read up to the first `": "` of its history detail; a name containing `": "` would be
  cut in the report.

### Conflicts Raised

- `c-fd29d0ae2a73` (`commands-checkpoint-reject.test.ts` AC-1, exact history keys) - resolved test-wrong, lock epoch 2
- `c-20d9a304f86c` (`commands-checkpoint-reject.test.ts` AC-4 report equality, `report.golden.json`,
  `commands-checkpoint-reject-findings.test.ts` f-4838a64ecacb) - resolved test-wrong, lock epoch 3

### Dependencies Added

None.

## Part 3: hook guard

### Summary

The `pre-tool-use` hook refuses human-only decisions in every worker, whether it is an Orca worker (`AIDLC_ROLE` in the
hook process environment) or a subagent (`agent_id`), and refuses a raise of the autonomy level with
`aidlc-run autonomy set` for every caller, the coordinator session included. Both guards run in `checkBash` before the
"no active bolt, only git rules" return. All 49 test files of `src/hook` pass (1194 tests), including the locked
`bash-rules-autonomy.test.ts` and `bash-rules-autonomy-hook.test.ts`; no locked test was changed.

### Files Changed

- [x] `integrations/specsmd/src/hook/types.ts` - `HUMAN_ONLY_GATE_COMMANDS` is the single list of the seven commands
  (`checkpoint`, `resume`, `abort`, `budget`, `lock --upstream`, `finding accept`, `conflict resolve`), in the order the
  former classification used
- [x] `integrations/specsmd/src/hook/bash-rules.ts` - `humanOnlyCommand` derives its classification from
  `HUMAN_ONLY_GATE_COMMANDS` (one-word entries anywhere in the arguments, subcommand pairs as adjacent words, the option
  entry `lock --upstream` with the former heuristic: `lock` plus a word holding `upstream`, `$` or a backtick); new
  section "worker guard and level raise guard" with the exported `isWorker`, `checkDecisions` and `DecisionContext`;
  `checkBash` parses the line once, runs the guard before the early return for no active bolt, and its pass 1 keeps
  only the completion gate (the former human-only check for `agentId` callers is replaced by the guard);
  `xargsCommandIndex` is split out of `xargsCommand` (behaviour of `xargsCommand` unchanged); the file header names the
  new guards
- [x] `integrations/specsmd/src/hook/pre-tool-use.ts` - `HookEnv.vars` (already declared by the stub) is passed to
  `checkBash` as `BashContext.vars` (an empty snapshot when absent); the caller is built before the work tree lookup; a
  Bash call whose working directory lies outside any work tree runs `checkDecisions` with a `null` root instead of being
  allowed unconditionally
- [x] `integrations/specsmd/src/hook/hook-cli.ts` - `runHook` fills `HookEnv.vars` with a copy of `process.env`; this is
  the only read of the process environment for the guard

### Decisions

- **Worker signal**: a caller is a worker when `agentId` is set, or when `AIDLC_ROLE` of `vars` is non-empty and not
  exactly `coordinator` (`Worker`, `Coordinator`, `coordinator ` and any other value fail closed). The rules read the
  role only from `vars`.
- **Invocation detection**: an `aidlc-gate` / `aidlc-run` invocation is the first word (bare, path, quoted
  `$CLAUDE_PROJECT_DIR` path) or the first matching word after a launcher (`env`, `nice`, `nohup`, `timeout`, `stdbuf`,
  `setsid`, `sudo`, `doas`, `command`, `exec`, `time`, `ionice`, `chrt`, `taskset`, `flock`, `npx`, `node`, `nodejs`,
  `tsx`), so `env -u AIDLC_ROLE ...`, `env AIDLC_ROLE=coordinator ...` and `node <options> .../aidlc-gate.js` are seen;
  an assignment prefix is already split off by the parser. `xargs <cmd>` and `find -exec <cmd>` mark the invocation as
  receiving arguments at run time. A launcher word that holds whitespace and names `aidlc-gate`/`aidlc-run`
  (`sudo bash -c "..."`, `env -S "..."`, `flock -c "..."`) is parsed as a command line (two levels at most); when that
  yields no invocation the line is refused for the callers the guard applies to. `bash -c` / `sh -c` / `eval` are
  unwrapped by the existing parser.
- **Worker refusals**: a human-only gate command (reason `aidlc-gate <command> records a human decision; a worker or
  role run does not record it, it is recorded by the coordinator session (a worker asks with aidlc-run ask)`); any gate
  invocation with `--approved-by`, `--approved-by=<x>`, `--decided-by` or `--decided-by=<x>`; gate or run arguments
  supplied at run time (`xargs`, `find -exec`); a command word known only at run time (`$`, backtick, glob or brace
  characters) or an option name built by an expansion; `aidlc-run answer`, `aidlc-run inbox` and `aidlc-run autonomy`
  followed by anything other than `get`. Command words are the words that are neither options nor the value of the
  option before them, so `aidlc-run ask --question answer` stays allowed and `aidlc-run --root /x answer` is refused.
- **Lines that cannot be read** (fail closed, for a worker when the line names `aidlc-gate` or `aidlc-run`, for any
  caller when it names `aidlc-run`): an unparsable line (reason contains "cannot be parsed"), a shell that reads its
  script from input, a heredoc or a here-string, a nested wrapper left opaque by the parser, and an unreadable launcher
  command string. The name test removes quotes and backslashes first.
- **Raise guard** (every caller): for `aidlc-run autonomy set`, the two command words are removed and the rest is
  checked. Any word with `$`, backtick, glob or brace characters outside the values of `--set-by` and `--reason` is
  refused; `--level` must be one of the three literals (last occurrence wins, as in `parseArgs`); exactly one of
  `--intent <id>` and `--project` must be present; the level in effect is `resolveLevel` (intent) or
  `resolveProjectLevel` (project) of the autonomy library. A higher rank is refused; any resolution error (invalid id,
  missing intent, configuration error) is refused with the error text. Every reason ends with "run the command from the
  terminal with the ! prefix".
- **Root of the level files**: the hook root (`findWorktreeRoot` of the hook cwd), plus the work tree of the directory
  reached by a static `cd` before the command when it differs (found with `findWorktreeRoot` and
  `CLAUDE_PROJECT_DIR` of `vars`); a raise in either is refused; a `cd` with a non-static target, or no work tree at all,
  refuses the set.
- **Lazy loading**: `src/autonomy/rules.js` and `src/autonomy/level.js` are imported with a dynamic import only inside
  the raise check, that is only for a line that holds an `aidlc-run autonomy set` invocation; `bash-rules.ts` has no
  static import from `src/autonomy/`, so the load-time cycle through `command-kind.ts` does not arise.

### Deviations

- `HookEnv.vars` and `BashContext.vars` stay optional (as declared by the stubs); an absent snapshot means no
  `AIDLC_ROLE`, so subagents are still recognized through `agentId`.
- The guard also runs for a Bash call outside any work tree (`pre-tool-use.ts`), which the plan does not name; it is the
  fail-closed reading of interpretation 14 for a worker whose cwd is outside the repository.
- The deny reason for role runs changed from "a role run does not record it, the main session does after the human
  approves" to the worker wording above; the prefix `aidlc-gate <command> records a human decision` that existing tests
  match is kept. The documentation rows that quote the old reason (`docs/en/verification/configuration.md`,
  `docs/ru/verification/configuration.md`) and the list in `docs/en/verification/roles.md` are not updated by this part
  (outside its write scope); they belong to the intent documentation.

### Conflicts Raised

None.

### Dependencies Added

None.

### Developer Notes

- An internal error thrown inside `checkBash` still allows the Bash call (existing failure policy of `preToolUse`); the
  guard converts every level resolution error into a refusal itself, so only an unexpected failure (for example a failed
  dynamic import) reaches that policy.
- Known limits (updated in fix round 1, best effort as the rest of the Bash rules): values carried over from an earlier
  Bash call (a variable exported or a script file written in a previous call, then used as `$CMD` alone or `sh b.sh`
  on a line that does not name the tools), a script file run by its path (`./b.sh`), interpreter one-liners
  (`node -e`, `python -c`) and a launcher outside the list are not inspected. For the coordinator session, a run-time
  program word is checked only by the raise guard (literal `autonomy` arguments, or a line naming `aidlc-run` and
  `autonomy`), and a script file run by a shell is not refused.

## Fix round 1

Findings `f-f3e20a34969a` (high) and `f-62b76faab0fa` (medium), epoch 4 tests in
`integrations/specsmd/src/hook/bash-rules-autonomy-findings.test.ts`. Only
`integrations/specsmd/src/hook/bash-rules.ts` changed. The five tests of that file and all 53 test files of `src/hook`
and `src/autonomy` pass (1238 tests); eslint, prettier and `tsc --noEmit` report nothing.

### Files Changed

- [x] `integrations/specsmd/src/hook/bash-rules.ts` - program words known only at run time are recognised as possible
  `aidlc-gate` / `aidlc-run` invocations; the decision guard scans every line, not only lines that name the tools; more
  launchers; a script file run by a shell is refused for a worker on a line naming the tools; the `lock --upstream`
  classification of `humanOnlyCommand` reads option words only.

### Decisions

- **Run-time program word** (`f-f3e20a34969a`): a program word is known only at run time when the last segment of its
  path holds `$`, a backtick, a glob, a bracket, a brace or a parenthesis (`aidlc-g?te`, `aidlc-gat[e]`, `aidlc-gat*`,
  `aidlc-ga$''te` and ANSI-C quoting, `$G`, `${G:-aidlc-gate}`, `$(echo aidlc-gate)`); `[` and `[[` stay literal. A
  literal last segment after an expanded directory (`"$CLAUDE_PROJECT_DIR"/.../aidlc-gate`) is still the literal tool.
  Such a word is a `run-time` invocation at the start of a simple command and, after a launcher, at any word that is
  not an option, an assignment or the value of the option before it (the scan continues after it).
- **Worker decision for a run-time program**: refused when the line names `aidlc-gate` or `aidlc-run` (after quote
  removal), since the word may expand to the tool with any arguments (`G=aidlc-gate; $G ...`,
  `CMD='...'; bash -c "$CMD"`, `$(echo aidlc-gate) ...`). Otherwise its arguments are checked as those of both tools:
  human-only commands, approval options, arguments supplied at run time, coordinator `aidlc-run` commands and a
  substitution (`$`, backtick) in a command word or option name; a glob argument does not count for a run-time program,
  so `"$PYTHON" -m pytest tests/*.py` stays allowed. The reason starts with "the program word <w> is known only at run
  time" and keeps the coordinator-session wording.
- **Raise guard for a run-time program** (every caller): when the literal command words of its arguments contain
  `autonomy`, the arguments go through the existing `autonomy set` check (a raise, an unknown level or scope, an
  unresolvable level are refused with the terminal wording; a non-raising set of the coordinator stays allowed). A
  line that names `aidlc-run` and the word `autonomy` with a run-time program word elsewhere is refused, as the word
  may carry the whole `autonomy set` command.
- **Prefilter removed**: the guard no longer returns early for a line that does not name the tools; the parse is shared
  with `checkBash`, the scan is in memory, and file reads happen only for an `autonomy set` invocation, so hook latency
  is unchanged in kind. The fail-closed reasons for unreadable lines (unparsable line, shell reading from input or an
  opaque wrapper, unreadable launcher command string) still require a line naming the tools, so coordinator lines that
  do not name `aidlc-run` keep their former outcome.
- **Command-string launchers**: `script`, `su`, `runuser`, `sg`, `watch`, `ssh`, `unbuffer`, `chroot`, `nsenter`,
  `unshare`, `strace`, `ltrace`, `firejail`, `systemd-run`, `xvfb-run` and `faketime` are added to the launcher list,
  so `script -qc "<line>"` and `su -c "<line>"` are parsed as command lines as `flock -c` already was.
- **Script files**: for a worker on a line naming the tools, a shell with a script operand (`sh b.sh`), `source` and
  `.` are refused ("a script file run by a shell cannot be inspected").
- **`lock --upstream`** (`f-62b76faab0fa`): `lock` is classified as the human-only `lock --upstream` only when an
  argument is `--upstream` or `--upstream=<x>`, an option name holds a substitution (`--$OPT`), or a substitution word
  is not the value of the option before it (`$OPTS`). The word after an option is its value unless the option is one of
  the value-less options of `aidlc-gate` (`--json`, `--help`, `-h`, `--reinit`, `--reject`, `--findings`,
  `--extra-round`, `--force-critical`). A bolt id containing `upstream` and `--bolt "$BOLT"` are not classified as
  `lock --upstream`; the same function feeds `classifyCommandLine` of `src/autonomy/command-kind.ts`, which now gives
  `none` for such a plain lock.

### Deviations

None from the plan; the run-time program handling extends the invocation detection described in Part 3.

### Conflicts Raised

None.

### Dependencies Added

None.

## Fix round 2

Findings `f-7cb8a7899bef` (high), `f-e3c0b9a055c1`, `f-0711154ccedf` and `f-2c8f42812353` (medium), epoch 5 tests in
`integrations/specsmd/src/hook/bash-rules-autonomy-findings-r2.test.ts`, implemented under the human decision of fix
round 2 (precise launcher parsing; fail closed for workers on run-time program words, `eval` and expanded tool
arguments; coordinator unchanged). Only `integrations/specsmd/src/hook/bash-rules.ts` changed. All 51 test files of
`src/hook` (1211 tests) and the 3 test files of `src/autonomy` (39 tests) pass; `tsc --noEmit`, `eslint .` with zero
warnings and prettier report nothing.

### Files Changed

- [x] `integrations/specsmd/src/hook/bash-rules.ts` - the launcher set is replaced by a per-launcher option table; the
  invocation scan stops at the program word of a launcher; worker checks for program words that are not literal text,
  for `eval`, and for expanded arguments of `aidlc-gate` / `aidlc-run`; the argument check of round 1 that ignored globs
  for a run-time program is removed.

### Decisions

- **Launcher option table** (`f-0711154ccedf`, `f-e3c0b9a055c1`): each launcher (`env`, `nice`, `nohup`, `timeout`,
  `stdbuf`, `setsid`, `sudo`, `doas`, `command`, `exec`, `time`, `builtin`, `ionice`, `chrt`, `taskset`, `flock`, `npx`,
  `node`, `nodejs`, `tsx`, `script`, `su`, `runuser`, `sg`, `watch`, `ssh`, `unbuffer`, `chroot`, `nsenter`,
  `unshare`, `strace`, `ltrace`, `firejail`, `systemd-run`, `xvfb-run`, `faketime`) lists its short option letters with
  and without a value, its long options with and without a value, its options whose value is a command line, and the
  number of its own operands before the program (`timeout` duration, `flock` lock file, `chroot` root, `ssh` host,
  `sg` group, `taskset` mask, `chrt` priority, `faketime` timestamp). A short cluster is read letter by letter, so
  `-oL` carries its value and `-qc` takes the next word; `nice -<digits>` and `--name=value` carry their own value;
  `env` and `sudo` skip `NAME=value` words; `--` ends the options. The first word after the options and operands is
  the program word; when it is itself a launcher, `xargs` / `find -exec` or a shell with `-c`, the scan continues into
  it, otherwise the remaining words are the program's arguments and are never read as program words (vitest globs and
  `-t checkpoint` stay arguments). `su`, `runuser` and `script` have no program position: each of their words is read
  as an option, an operand or a tool word, as in round 1.
- **Unknown launcher option**: the next word may be its value or the program, so a tool word or a word that is not
  literal text in that position is recorded as a program, and the scan goes on treating it as the value.
- **Reserved words with options** (`f-2c8f42812353`): the parser drops `time`, `command`, `exec` and `nohup` and keeps
  their options, so a simple command whose first word is an option is read with a table of those options (`-a` takes a
  value; `-p`, `-v`, `-V`, `-c`, `-l` do not).
- **Command strings**: a value of a command option (`env -S`, `flock -c`, `su -c`, `script -c`, `sg -c`, `npx -c`), a
  program word with blanks after a launcher (`ssh host "<line>"`) and the `-c` string of a shell reached through a
  launcher (`sudo bash -c`) are parsed as command lines; for a worker always, for the coordinator when the string names
  the tools. Other option values and operands are parsed only when they hold a blank and name the tools. A string that
  names the tools and yields no invocation still makes the line unreadable (fail closed), as in round 1.
- **Worker program words** (`f-7cb8a7899bef`): for a worker (`AIDLC_ROLE` worker value or `agentId`), every program
  word found (direct, behind launchers, inside command strings) must be literal text: a `$` expansion, a command
  substitution, a backtick, a glob (`*`, `?`, `[`, `]`) or a brace denies, whether or not the line names the tools. A
  run-time program word that is a possible tool invocation keeps its round 1 reason (naming the human-only command found
  in its literal arguments when there is one); any other non-literal program word is denied with "the program word <w>
  is not literal text and is known only at run time". `[` and `[[` stay literal. Every reason keeps the
  coordinator-session wording.
- **`"$CLAUDE_PROJECT_DIR"` prefix**: a leading `$CLAUDE_PROJECT_DIR/` or `${CLAUDE_PROJECT_DIR}/` of a program word is
  treated as a known prefix, so `"$CLAUDE_PROJECT_DIR"/integrations/specsmd/bin/aidlc-gate <non-human-only subcommand>`
  stays allowed for a worker (the launcher form named by the story) and the human-only subcommands in that form are
  denied with the reason that names the command. Any other expansion in a program path denies a worker.
- **`eval`**: for a worker any `eval` is denied, at the top level, behind launchers and reserved words (`builtin eval`,
  `command eval`) and inside command strings. The parser unwraps a top-level `eval` and drops the word, so for a worker
  the line is parsed a second time as the string of a shell wrapper, where every `eval` keeps its words.
- **Expanded tool arguments**: for a worker, an argument of `aidlc-gate` or `aidlc-run` in any position, including an
  option value (`--bolt "$B"`), is denied when it holds `$`, a backtick, `{` or `[`, or holds `*` / `?` without a blank.
  A blank survives only in a quoted word and every name matched by a glob holding a blank holds that blank, so a free
  text value such as `--question "Which option?"` stays allowed; a one-word value with `?` (`--question Why?`) is denied.
  The check runs after the human-only command, approval option and run-time argument checks, so their reasons come
  first.
- **Coordinator**: unchanged rules; the precise program position means a glob or filter word after a literal program
  is no longer a run-time program word, so `npx vitest run src/autonomy/*.test.ts -t autonomy && aidlc-run autonomy
  get ...` is allowed for every caller.

### Deviations

- **Literal `eval` of a read-only role**: the decision denies any `eval` for every worker caller. The locked test
  `src/hook/bash-rules.test.ts` "read-only roles (AC-4) > allows eval "git diff" for a verifier" and the EC-5 test of
  `src/hook/guard-hardening-arith.test.ts` (which expects the read-only allowlist reason for
  `eval '((cd sub) && (touch x))'`) require a literal `eval` of a read-only role (`caller.role` set) to reach the
  read-only rules. For a read-only role, `eval` is therefore denied only when its words hold an expansion; the commands
  of a literal `eval` are the unwrapped commands, which the worker guard and the read-only allowlist read one by one.
  Implementer subagents and Orca workers (role `null`) are denied any `eval`. Recorded for confirmation by the
  coordinator; no conflict raised because no test of this bolt contradicts it.

### Accepted limits

- A script piped into a shell interpreter (`... | sh`, `sh < file`) on a line that does not name the tools is deferred
  to `bolt-execution-runner-44ef99e2` (`f-fc28115d103a`).
- Deliberate obfuscation beyond the tested forms stays a documented limit of the text guard: values carried over from
  an earlier Bash call into a literal program (`./b.sh` written before), command strings nested deeper than two
  levels, an unparsable command string that does not name the tools, a launcher outside the table, and option
  spellings of a listed launcher that the table does not hold beyond the one-word lookahead of an unknown option.
- Fail-closed false positives for a worker: a `case` pattern such as `*)` is read by the parser as a simple command
  `*` and is denied; a program path with an expansion other than the `$CLAUDE_PROJECT_DIR` prefix (`$HOME/bin/x`,
  `$(npm bin)/vitest`) is denied; a one-word glob or bracket value in a gate or run argument is denied.

### Conflicts Raised

None.

### Dependencies Added

None.

## Fix round 3

Finding `f-89a410cbffac` (medium, regression of fix round 2), epoch 6 tests in
`integrations/specsmd/src/hook/bash-rules-autonomy-findings-r3.test.ts`, implemented under the human decision of fix
round 3 (precise quoting in the expanded-argument check of `aidlc-gate` / `aidlc-run`). Only
`integrations/specsmd/src/hook/bash-rules.ts` changed; `src/hook/shell.ts` is outside `owned_paths` and is unchanged.
All 52 test files of `src/hook` (1217 tests) and the 3 test files of `src/autonomy` (39 tests) pass; `npm run
typecheck`, `npm run lint` (zero warnings) and prettier report nothing.

### Files Changed

- [x] `integrations/specsmd/src/hook/bash-rules.ts` - a quote-aware marking of one shell level, an aligned second parse
  that records the marked words of each simple command, an optional `marked` field of an invocation, and the
  expanded-argument check judging the marked arguments part by part; the `singleQuoted` helper moved up next to
  `unquoted`.

### Decisions

- **Marking by quoting**: the parser removes quotes, so the guard reads the line once more with the characters that
  quoting makes literal replaced by private use characters U+E000 to U+E007 (one per character of `$`, backtick, `*`,
  `?`, `[`, `]`, `{`, `}`). Inside single quotes all eight are marked; inside double quotes only the glob and brace
  characters are marked, so `$` and backticks still count there; unquoted characters are never marked. A backslash and
  the character after it are kept unmarked.
- **Untracked constructs fail closed**: from a backtick, `$(`, `${`, `$[`, `$'`, an unquoted `((`, an unquoted `<<`
  (heredoc or here-string) or an unquoted `#` (comment), the rest of the line is left unmarked, so its words keep every
  expansion character and are judged as before. This keeps a comment, an arithmetic command or ANSI-C quoting from
  shifting the quote state over a later command.
- **Aligned parse**: the marked text is parsed one shell level down (as the string of `sh -c`), where the parser does
  not unwrap a shell wrapper or `eval`, so every word is read with the quoting of its own level. The marked words are
  used only when both parses hold the same number of commands with the same words after unmarking; otherwise no marked
  words are recorded. The marking runs for workers only: on the top-level line and on each command string the guard
  reads itself (`sudo bash -c`, `env -S`, `ssh host "<line>"`, launcher option values), each judged at its own level.
- **Expanded argument check**: with marked arguments, an argument of `aidlc-gate` / `aidlc-run` in any position is
  known only at run time when a marked word still holds `$`, a backtick, `*`, `?`, `[` or `{`; the blank exemption of
  round 2 does not apply, so an unquoted glob next to quoted text (`"Which option"?`, `'[a]'*`) is denied. Without
  marked arguments (quoting not known) the round 2 rule applies unchanged. The reason names the word after quote
  removal.
- **Unchanged checks**: the human-only subcommand, approval option and coordinator run command checks read the words
  after quote removal as before, so `'checkpoint'`, `"abort"`, `'--approved-by'`, `'answer'` and `"inbox"` are still
  matched; program word, `eval`, launcher and coordinator rules are untouched.
- **Recorded human decisions of fix round 3** (Egor Morozov): precise quoting in the argument check as above; worker
  invocations whose arguments hold a real expansion stay denied; coordinator behaviour unchanged. Deferred and out of
  scope: `xargs` long options, `coproc` and `trap`. Accepted limit: `case`, array and regex syntax. Confirmed and kept
  deviations: (a) a read-only role may run a literal `eval` (fix round 2 deviation), (b) `"$CLAUDE_PROJECT_DIR"` is a
  known prefix of a program word.

### Deviations

None beyond the confirmed deviations listed above.

### Accepted limits

- A `bash -c` / `sh -c` / `eval` string unwrapped by the parser at the top level of the line (no launcher before it)
  has no aligned marked parse, so its tool arguments keep the round 2 rule: quoted one-word bracket or brace values
  inside it are denied for a worker (fail closed). The same string behind a launcher (`sudo bash -c`) is judged by
  quoting.
- A backslash-escaped expansion character (`\[`, `"\$"`) is kept as an expansion character and denied for a worker
  (fail closed); after any untracked construct listed above, quoted glob and brace characters of the rest of the line
  count as expansions as well.

### Conflicts Raised

None.

### Dependencies Added

None.

## Run observations

- 2026-10-20, green round 0 after a host reboot: attempts 1 to 3 failed on three different tests outside the bolt code
  (`test/e2e/*` timeouts at 120 s in the coverage step, the `hook-spawn.test.ts` latency bound on a Write call,
  the `src/models/cli/discover.test.ts` property test); each passes in isolation. Every failure coincided with a full
  vitest run of another bolt of the intent (`process-metrics-baseline`, `git-model-branches`) started without the shared
  test flock, at load average 20 to 27. The flock serialises only runs that take it, so concurrent green gates of
  parallel bolts are not serialised: observation for execution-limits (FR-5, test concurrency). The coordinator
  approved `resume` (attempt counter cleared, no code change); the next green ran with `VITEST_MAX_FORKS=6` on an
  idle host.
