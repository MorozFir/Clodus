---
stage: implement
bolt: bash-guard-hardening-parsing-ba4ddd98
created: 2026-10-11T16:00:00Z
---

# Implementation Notes - bash-guard-hardening

## Summary

The Bash guard parser and the git rules were extended to close the deferred findings of FR-1: long options are resolved
as git resolves them (exact name, else the one option that starts with the abbreviation), commands of command
substitutions are ordered before the command that holds them, scopes of subshells, pipeline elements and background
lists are tracked for `cd`, and new switching and ref-writing forms are recognised. A git line whose subcommand, branch
operand or message source cannot be resolved statically is denied with the new rule id `unresolvable` or with the rule
that owns the operation. The merge editor template is recognised by `commit-msg`. All locked tests of the bolt pass;
one older test conflicts with the deny reason format (see Conflicts Raised).

## Files Changed

- [x] `integrations/specsmd/src/hook/shell.ts` - the parser records, per command, the subshell scopes that hold it
  (`frames`) and whether its list runs in the background (`background`); commands of a substitution are attached to
  the command that holds them; a new export `parseCommandLineOrdered` places them before that command, while
  `parseCommandLine` keeps the former order (substitutions after the main commands) for its other callers.
- [x] `integrations/specsmd/src/hook/git-rules.ts` - the git rules: new rule id `unresolvable` (dynamic subcommand,
  dynamic branch operand of `checkout`/`switch`, unknown global option, unterminated quote, unknown or ambiguous option
  in front of a protected or dynamic operand); long-option resolution for switch, checkout, branch, rebase, config,
  push and commit; rebase operand and `--update-refs` handling; `update-ref` and `fetch` into protected branches;
  `checkout <branch> --`, `checkout <tree> <path>`, `symbolic-ref HEAD` and `gh pr checkout` in the branch tracking;
  help forms are not classified; heredoc owner alignment in the lexer and equal-length matching of lexer and parser
  commands; `--cleanup` modes, trailer key mappings and comment character settings of a commit; commands that write
  files (`--output`, `grep -O`, `gh` downloads) and background commits; directory tracking by scope; the existence probe
  of a switch target runs with `GIT_DIR` and `GIT_WORK_TREE` unset; `git config` renames into `include`/`includeIf`;
  `GIT_CONFIG_*` environment forms in the command, in earlier assignment-only and `export` commands.
- [x] `integrations/specsmd/src/hook/git-hook.ts` - `commit-msg` treats the merge editor template line like the commit
  template line: without `commit.cleanup` the file is validated as `strip`, comment lines and the scissors tail removed.

No change was needed for `integrations/specsmd/src/git/commands/hooks.ts` (`hooks status` already uses the executable
bit check) and for the wrapper test (test-only criterion).

## Decisions

- **Option resolution by a single helper per option list**: one function resolves an option against the list of a
  subcommand (exact name first, then a unique prefix, `--no-` negation of a listed option); every rule that reads options
  uses it, so abbreviations decide like the full spelling. Alternative: a minimum length per option as before; rejected
  because git accepts any unambiguous prefix.
- **Unknown or ambiguous options deny only with a guarded operand**: for switch, checkout, branch and rebase the line is
  denied when such an option stands together with a protected or dynamic operand; for config when an operand names a
  guarded key or section. Denying every unknown option was rejected as it would block lines that only use an option the
  lists do not contain.
- **Order of substitutions as a separate parser entry point**: the existing parser tests fix the former order, so the
  ordered form is a second exported function used by the git rules only.
- **Scopes as ids on commands**: a `cd` in a subshell, a pipeline element or a background list is restored when the scope
  ends; command substitutions and shell wrappers (not `eval`) form their own scope.
- **Unparsable line**: a line with an unterminated quote is denied only when it contains a git invocation.
- **`checkout <tree> <path>`**: with two or more operands before `--`, or any path after `--`, no switch is assumed;
  `checkout <branch> --` is a switch.
- **`GIT_CONFIG_GLOBAL` / `GIT_CONFIG_SYSTEM`**: denied when the value is not statically known; a literal file path is not
  read, so a file with `core.hooksPath` named there is a residual risk covered by the repository hooks.
- **Heredoc owner**: a lexer command without words that announces a heredoc stays in the list as an empty command, and the
  lexer command matched to a parsed command must have the same number of words.
- **Help forms**: `-h` or `--help` as the first option or as a global option makes the call unclassified.
- **`--stdin` of `update-ref`**: denied with the protected-branch rule because the refs cannot be inspected.

## Deviations

None. The accepted findings of the disposition table (f-c08c4f51a6d3, f-54a9ad3a84f9, f-6a63b234e8d2, f-792316542899)
have no code change, as planned.

## Conflicts Raised

- Test `integrations/specsmd/src/hook/git-rules-findings-r3.test.ts::findings r3: global options with a value
  (human-only-publish-guard AC-1) > f-c299f2cac7b2 --exec-path with a separate value does not hide a publish command`
  (not a test of this bolt, not changed): it asserts that the summary of the deny reason matches `/^deny/`, where the
  summary helper of that file returns `deny?` only for a reason without a `git guard [<rule-id>]:` prefix. The criterion
  `guard-parsing-deferred-findings#EC-14` requires the prefix for the unknown-global-option reason, so the line now
  yields the rule id `unresolvable` and the old assertion fails. See the conflict recorded with `aidlc-gate conflict`.

## Green Gate

- Last green report: not run by the implementer (the orchestrator runs the gate)
- Attempts in this round: 1

## Dependencies Added

None.

## Developer Notes

- The latency test of `hook-spawn.test.ts` failed once under a machine load average above 30 and passes at normal load.
- `parseCommandLine` and `parseCommandLineOrdered` differ only in the order of substitution commands; the write guard of
  `bash-rules.ts` still uses the former order and does not use the scope information.

## Fix round 1

Files changed: `integrations/specsmd/src/hook/shell.ts`, `integrations/specsmd/src/hook/git-rules.ts`. No dependency added.

Decisions:

- f-14056386fa69: `closeParen` of `shell.ts` recognises heredoc operators (`<<`, `<<-`, plain, single- or double-quoted
  delimiter; `<<<` excluded) and, at the next newline, skips the body lines up to the delimiter line (tabs stripped for
  `<<-`). Quotes and parentheses in a body no longer affect the quote state or the depth, so the line stays parsable.
- f-32db5d9f828e: a single `&` creates one subshell frame shared by all commands of the list, inserted after the frames
  of the enclosing levels. The per-command isolation of the list was removed, so a `cd` of the list moves the later
  commands of the same list and ends with the list.
- f-d8ed68ef6cc8, f-785358f1125f: `checkResolvable` calls a new helper `dynamicBranchOperand`. It returns the dynamic
  branch operand of `git rebase` (from `rebaseForm`) and of `git branch` in every mode except listing; such a line is
  denied with rule `unresolvable`, in the same form as for checkout and switch.
- f-55aa048f53a0, f-b7e5d72f49bb: `commitSources` reports `edit` (`-e`, `--edit`, `--no-edit`, `e` in short clusters).
  The cut at the scissors line for `--cleanup=scissors` applies only with the editor. For `--cleanup=strip` without the
  editor the scissors line is replaced by a comment line before validation, so only comment lines are removed and the
  text after it is validated. The shared rule in `src/git/rules/commit-message.ts` is unchanged.
- f-4623f4a55c9b, f-63a279829456: for `git pull` the refspec destinations are checked with `fetchProblem` before the
  current-branch check; the deny reason text is the one of fetch.

Deviations from the plan: none. Conflicts raised: none.

## Fix round 2

Files changed:
- `integrations/specsmd/src/hook/shell.ts`
- `integrations/specsmd/src/hook/git-rules.ts`

Decisions:
- f-07b9d07ec77c: `closeParen` no longer recognises a heredoc operator inside an arithmetic expansion `$(( ))` or a parameter expansion `${ }`; both are skipped as a whole by two new helpers (`closeArithmetic`, `closeBrace`). When the text of a `$(` substitution itself starts with `(` and closes as an adjacent `))` pair, it is treated as arithmetic (this covers a newline inside the arithmetic text on re-scan). `scan` counts the nesting depth of `${ }` and reads `<` and `>` inside it as plain characters, so the top-level form cannot open a heredoc there. A bare `((` arithmetic command at the start of a command is not handled separately and keeps its previous behavior.
- f-db956c5568fc: `closeParen` skips a `<<<` operator as a whole (three characters), so neither `<` can start a heredoc.
- f-1c334d8f774a: `dynamicBranchOperand` tests only the operands naming a changed branch: the first operand for create, the last for copy, all for delete and move; a start point or copy source is not tested. List mode is unchanged.
- f-6354f9f2b6c5, f-0e0c10db2cad: `commitSources` compares the resolved option name with `--no-edit`, so every accepted abbreviation resets the edit flag.
- f-cb13b5fcda39: test-only, no production change.

No dependency added. Checks: affected test files (18 files, 662 tests) pass; typecheck, lint and build are clean.

## Fix round 3

Files changed:
- `integrations/specsmd/src/hook/shell.ts`

Decisions:
- f-2637582556d3, f-a9d368c972d2: arithmetic text is handled in one place for both the top-level `scan` and `closeParen`. Three new helpers were added: `closeBracket` (end of `$[ ]`), `atCommandStart` (an arithmetic command `(( ))` can start at the start of the text, after a separator, an opening parenthesis or a word that introduces a command, `for` included) and `arithmeticSubstitutions` (command substitutions found inside arithmetic text). In `closeParen`, `$[ ]` and a `(( ))` at command start are skipped as a whole, so no heredoc is registered inside. In `scan`, `$(( ))`, `$[ ]` and a `(( ))` at command position (words are empty, reserved words or `for`, no pending redirect) are consumed whole; `<<` and `<` there are text. `$(( ))` and `$[ ]` are appended to the word as before; a `(( ))` command contributes no word. When the double parentheses do not close as an adjacent pair, the previous subshell handling applies.
- f-ff0eb924e952: the command substitutions inside arithmetic text are registered directly (previously the whole arithmetic text was re-scanned as commands, where `#` started a comment). A `#` starts a comment only when `braceDepth` is zero, so a `#` inside `${ }` is word text. `braceDepth` is reset at a newline so an unclosed expansion cannot change how later lines are read.

No dependency added. Deviations from the plan: none. Conflicts raised: none.
Checks: affected test files (19 files, 671 tests) pass; typecheck, lint and build are clean.
