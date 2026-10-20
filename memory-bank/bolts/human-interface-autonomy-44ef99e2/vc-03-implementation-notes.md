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

## Run observations

- 2026-10-20, green round 0 after a host reboot: attempts 1 to 3 failed on three different tests outside the bolt code
  (`test/e2e/*` timeouts at 120 s in the coverage step, the `hook-spawn.test.ts` latency bound on a Write call,
  the `src/models/cli/discover.test.ts` property test); each passes in isolation. Every failure coincided with a full
  vitest run of another bolt of the intent (`process-metrics-baseline`, `git-model-branches`) started without the shared
  test flock, at load average 20 to 27. The flock serialises only runs that take it, so concurrent green gates of
  parallel bolts are not serialised: observation for execution-limits (FR-5, test concurrency). The coordinator
  approved `resume` (attempt counter cleared, no code change); the next green ran with `VITEST_MAX_FORKS=6` on an
  idle host.
