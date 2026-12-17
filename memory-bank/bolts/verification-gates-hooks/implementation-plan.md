---
stage: plan
bolt: verification-gates-hooks
created: 2026-10-06T03:20:00Z
---

## Implementation Plan: verification-gates-hooks

### Objective

Implement `aidlc-hook` (design 6.1-6.5): four entrypoints (`pre-tool-use`, `subagent-stop`, `stop`, `session-start`) that read one
JSON object from stdin and answer on stdout, backed by the loop state of `aidlc-gate` (`verification/state.json`). The
hooks are inert unless a non-final verified bolt state exists in the work tree of the input `cwd` (design 6.2, 9.1.7); only then
do they enforce, and only then do they fail closed. `.claude/settings.json` wiring is out of scope (bolt `verified-bolt-type-wiring`).

### Deliverables (owned paths only)

`integrations/specsmd/src/hook/` (every module has a co-located `*.test.ts`):

| Module | Responsibility |
|--------|----------------|
| `types.ts` | `HookInput` (parsed stdin), `Decision` (`allow`/`deny`), role table (`agent_type` -> verifier/refuter/worker), phase sets |
| `input.ts` | tolerant stdin parser: unknown fields ignored, wrong types treated as absent, invalid JSON is an error |
| `output.ts` | `permissionDecision` deny, `decision: block`, `additionalContext` documents (exact shapes of design 6.3-6.5) |
| `worktree.ts` | work tree root of `cwd` (nearest `.git`, else nearest `memory-bank`), symlink-aware canonical path relative to the root |
| `active.ts` | active-bolt discovery (design 6.2): every `memory-bank/bolts/*/verification/state.json` whose phase is not final; a state that cannot be validated is still active and yields a degraded guard view |
| `path-rules.ts` | rule table of design 6.3 for one canonical path: managed `verification/` files, round outputs of the matching role, locked tests, production files in test phases, read-only roles |
| `shell.ts` | heuristic command parser: split on `;`, `&&`, `\|\|`, `\|`, `&`, newline; heredoc bodies skipped; quote-aware tokenizer; redirect extraction; `bash -c`/`eval` unwrapping (once) |
| `bash-rules.ts` | Bash rules of design 6.3: completion gate for `bolt-complete.cjs`, human-only gate commands inside subagents, write-like commands against guarded paths, read-only allowlist |
| `pre-tool-use.ts` | combines path rules and Bash rules over all active bolts (most restrictive wins) and applies the failure policy |
| `subagent-stop.ts` | output file check of verifier and refuter roles, one block per `agent_id`, `failed` mark on the second stop |
| `session.ts` | `stop` (block once per phase entry) and `session-start` (`additionalContext`) |
| `hook-cli.ts` | `runHook(argv, io)`: dispatch, stdin handling, exit-code policy |

`integrations/specsmd/src/bin/aidlc-hook.ts` - entry point: reads stdin, calls `runHook`.
`integrations/specsmd/testdata/verification-gates-hooks/**` - JSON input fixtures for the contract tests (one per rule of 6.3-6.5).

Existing modules are reused, not changed: `readLoopState`/`writeLoopState`/`logEvent` (`gate/loop/state.ts`), `nextCommand`
(`phases.ts`), `boltPaths`, `evaluateCompletion`/`gatherCompletionInput` (`complete-check.ts`), `validateReport`/`validateVerdict`/
`parseJsonText` (ledger), `extractTraceability` (tests), `loadBearingSet` (ledger), `globMatchAny`, `withLock`, `writeAtomic`.

### Interface contract

Input fields used (Claude Code hook protocol): `hook_event_name`, `tool_name`, `tool_input` (`file_path`, `notebook_path`, `command`),
`cwd`, `agent_id`, `agent_type`, `stop_hook_active`, `source`. A missing `agent_id` means the main session.

| Entry | Stdout | Exit |
|-------|--------|------|
| allow, or no active bolt | empty | 0 |
| `pre-tool-use` deny | `{"hookSpecificOutput":{"hookEventName":"PreToolUse","permissionDecision":"deny","permissionDecisionReason":"..."}}` | 0 |
| `subagent-stop` / `stop` block | `{"decision":"block","reason":"..."}` | 0 |
| `session-start` | `{"hookSpecificOutput":{"hookEventName":"SessionStart","additionalContext":"..."}}` | 0 |
| unknown entry, unparsable stdin | message on stderr | 1 |

Exit code 2 is never used: for `PreToolUse` it would block the tool call, so a misconfigured command line could block ordinary work.

### Decisions where the design leaves room

1. **Rule table is design 6.3, not the writes column of 4.3.** Design 4.3 says "allowed writes (enforced by hook 6.3)"; 6.3
   is the executable rule list and the stories test it, so production files are guarded only in `test-authoring` and
   `extending-tests`, tests only outside them, `verification/` always. Other writes are allowed ("otherwise allow"). A stricter
   per-phase whitelist would block ordinary work in a work tree that carries an unfinished bolt.
2. **`verification/` rule.** Every path under `memory-bank/bolts/<id>/verification/` is denied ("managed by aidlc-gate") unless
   it is the output of the calling verifier/refuter role in the phase that expects it (`verifying` for
   `round-<state.round>/<role>.json`, `triaging` for `round-<state.round>/triage/<finding>.<lens>.json`; the entry registered
   for the caller's `agent_id` by `aidlc-gate expect` is honored as well).
3. **Roles.** `agent_type` -> role: `aidlc-security-verifier` security, `aidlc-functional-verifier` functional,
   `aidlc-edge-case-auditor` edge-case, `aidlc-finding-refuter` refuter (read-only roles); `aidlc-test-author` and
   `aidlc-implementer` are workers; unknown or absent types carry no role rules (only phase rules).
4. **Path canonicalization.** The path is resolved against the input `cwd`, symlinks are resolved segment by segment (a `..` after
   a link follows the link target, as the kernel does), the non-existing tail is kept lexically, then the path is made relative
   to the real root. Paths outside the work tree are not guarded.
5. **Bash guard.** A heuristic, documented as such (design 10.1 risk 1). Guarded targets for the phase are the same as for write
   tools. Write-like commands: redirects (`>`, `>>`, `>|`, `&>`, `N>`; `/dev/null` and descriptor duplication excluded), `tee`, `sed -i`,
   `perl -pi`, `rm`, `mv` (every operand), `cp`/`ln`/`install`/`rsync` (last operand or `-t`), `truncate`, `dd of=`, `git checkout -- <paths>`,
   `git restore <paths>`, `git rm`, `git mv`; shell wildcards in operands are expanded against the file system; `cd` is followed
   inside one command line. Commands whose targets cannot be named (`git stash` except `list|show`, `git reset --hard`, `git apply`
   except `--check|--stat|--numstat|--summary`, `patch` without a file operand, `git checkout`/`git restore` without a path,
   `git clean`, `find -delete`, `find -exec <writer>`, `xargs <writer>`) are denied while any bolt is active, because they can rewrite
   locked tests or managed files. Interpreter one-liners are not detected (the lock hash is the backstop).
6. **Wrapped commands.** `bash|sh|zsh -c '<string>'` and `eval <string>` are replaced by the commands of the inner string, once.
   An inner string that cannot be tokenized (unbalanced quote) is denied for read-only roles and allowed with a stderr warning
   for everyone else. A second wrapper level is opaque: denied for read-only roles (not in the allowlist), allowed otherwise.
7. **Read-only allowlist** (`agent_type` verifier or refuter): `git diff|log|show|blame|grep|rev-parse`, `rg`, `grep`, `ls`, `cat`, `head`, `tail`, `wc`, the
   profile `test` and `test_selected` commands (match on the argument prefix before the first placeholder), `aidlc-gate status`. A
   redirect to a file, an environment assignment prefix, and options that execute or write (`rg --pre`, `git diff --output`,
   `git grep -O`/`--open-files-in-pager`) are denied.
8. **`bolt-complete.cjs` gate.** For an id with an active verified state the hook evaluates `evaluateCompletion(gatherCompletionInput(...))`
   (read-only) and denies with the failing conditions; a state that cannot be read denies. Ids without an active verified state
   (upstream bolts, final bolts) are allowed.
9. **Human-only commands inside subagents** (`agent_id` present): `aidlc-gate checkpoint|resume|abort|finding accept|conflict resolve`,
   recognized through the command word `aidlc-gate` (with any path) or `node .../aidlc-gate.js`.
10. **`subagent-stop`.** Expected output: `pending_outputs[agent_id].output` (registered by `expect`), else derived from role and `state.round`
    (verifier roles only; a refuter without a registered entry has no derivable path and is allowed). Validation is the one `ingest`
    applies (`validateReport`/`validateVerdict` with bolt, round, criteria of the traceability block, tree reader; `base_commit` and
    `reviewed_tree` checks). First invalid stop: `decision: block` and `hook_blocks = 1` (entry created when `expect` was not used).
    Second invalid stop, or `stop_hook_active: true`: allow and `status: failed`. State writes are under `verification/.lock` through
    `writeLoopState`. A lock timeout allows the stop (fail-open) to avoid a stop loop.
11. **`stop`.** Blocks once per phase entry in `implementing`, `verifying`, `triaging`, `deciding`, `extending-tests`. The marker is a
    history entry `stop-blocked` after the last history entry that entered the phase (existing schema, no new fields); `stop_hook_active:
    true` always allows. The reason carries `nextCommand(state)` and the `aidlc-gate escalate` alternative.
12. **`session-start`** returns `additionalContext` for every active bolt (bolt id, phase, round, open load-bearing count from the ledger,
    next step), for any source; the matcher in `.claude/settings.json` selects `resume|compact|clear`. An unreadable state yields no output and a stderr line.
13. **Failure policy** (design 6.5): an internal error while a write tool call is evaluated with an active bolt denies that write tool
    call (the set of guarded paths cannot be computed, the same answer as the launcher gives without `dist/`) and allows every other tool;
    an internal error in a Bash call allows the call; with a state file that is not valid JSON only the `verification/` directory of that
    bolt is guarded; with no active bolt every error allows. Deviation from the literal story wording "deny guarded writes, allow others"
    for the internal-error case only: guarded cannot be told apart from unguarded once the evaluation itself failed. Messages avoid
    vocabulary that `CLAUDE.md` section 1 reserves for agent-specific files.

### Test strategy

Tests are written first from the acceptance criteria and edge cases (table below) and observed failing against stub modules whose
functions throw `not implemented`; implementation follows until green.

- Unit: `shell.ts` (splitting, tokenizer, redirects, heredoc, wrappers), `path-rules.ts` (full rule matrix by phase and role), `bash-rules.ts`,
  `worktree.ts` (symlink and `..` cases in a temporary repository), `active.ts` (several bolts, final phases, invalid state).
- Property (`fast-check`): paths that resolve into a test glob through `..` or symlink segments are denied; no input to the
  parser throws.
- Contract: `hook-cli.ts` in process with JSON fixtures from `testdata/verification-gates-hooks/` (one fixture per rule of 6.3-6.5), plus
  a small set that spawns the built `dist/bin/aidlc-hook.js` through the launcher (stdin, stdout, exit code, `cwd` in a work tree
  that differs from the session directory).
- Latency: p95 of the built hook measured in the walkthrough (target < 300 ms excluding `complete-check`).

| Story | Criteria and edge cases |
|-------|-------------------------|
| phase-write-guard-hook | AC-1..AC-6; `..`/symlink canonicalization; several active bolts; fail-closed with an active bolt; `NotebookEdit`, `MultiEdit` |
| bash-command-guard-hook | AC-1..AC-5; `bash -c`/`eval`; interpreter one-liners not detected (documented); `bolt-complete.cjs` of a non-verified bolt |
| verifier-output-stop-hook | AC-1..AC-5; unknown `agent_type`; parallel verifiers with distinct `agent_id` |
| session-resume-context-hook | AC-1..AC-4; deliberate second stop; unreadable state |

### Out of scope

`.claude/settings.json`, `memory-bank/verification.yaml`, role prompts, documentation (`verification-docs-loop`), re-spawning failed verifiers.
