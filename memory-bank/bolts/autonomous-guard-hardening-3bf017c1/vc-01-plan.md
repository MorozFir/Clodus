---
stage: plan
bolt: autonomous-guard-hardening-3bf017c1
created: 2026-12-15T21:22:25Z
---

# Plan - autonomous-guard

## Objective

Deny push-mr commands with words known only at run time (hook and `aidlc-run decide-allowed`), and deny session writes
that change the autonomy level in `requirements.md` or `memory-bank/autonomy.yaml`. Stories:
`expanded-push-mr-words-denied`, `autonomy-level-write-guard` (findings f-9eea812d9dc2 and f-b07504046c69).

## Criteria

### expanded-push-mr-words-denied

- `expanded-push-mr-words-denied#AC-1`: A `gh`, `glab` or `aidlc-git` invocation whose command path, subcommand, action or `--confirm` word is produced by an expansion (`$VAR`, `${VAR}`, command substitution, glob) is treated as an unreadable push-mr command and denied at every level and for every caller (finding f-9eea812d9dc2 of bolt autonomous-guard-rules-3bf017c1).
- `expanded-push-mr-words-denied#AC-2`: Examples denied: `M=merge; aidlc-git pr "$M" --intent <id> --confirm`, `aidlc-git publish --intent <id> "$C"`, `gh pr "$A" 12`, `glab mr $A`.
- `expanded-push-mr-words-denied#AC-3`: `aidlc-run decide-allowed` gives the same answer for these lines.
- `expanded-push-mr-words-denied#AC-4`: Literal lines keep their current decisions (existing tests unchanged).
- Edge cases: `none`

### autonomy-level-write-guard

- `autonomy-level-write-guard#AC-1`: The hook denies an Edit, Write, MultiEdit or NotebookEdit call that adds or changes the `autonomy:` key of `memory-bank/intents/*/requirements.md` or changes `default_level` / levels in `memory-bank/autonomy.yaml` (finding f-b07504046c69 of bolt autonomous-guard-rules-3bf017c1); other edits of these files stay allowed.
- `autonomy-level-write-guard#AC-2`: The hook denies a Bash line that writes these files with a shell tool (redirection, `sed -i`, `tee`, `cp`, `mv`, `python`/`node` one-liners naming the path) unless the line is `aidlc-run autonomy set` without a raise; a raise stays denied as today.
- `autonomy-level-write-guard#AC-3`: A raise recorded with `! aidlc-run autonomy set ...` from the terminal keeps working (hooks do not run for `!` commands).
- `autonomy-level-write-guard#AC-4`: The documented limit stays: the main session and the developer share one process identity, so this is a hook-level guard; the denial text names `! aidlc-run autonomy set`.
- Edge cases: `none`

## Scope

Profile: `ts`

- `production_globs`: profile defaults; the bolt owns `src/hook/**` and `src/autonomy/**`.
- `test_globs`: profile defaults.
- `stub_files`: none (tests drive the existing public functions of the hook and of `decide-allowed`).
- Public interfaces touched:
  - `src/autonomy/publish-policy.ts`: `classifyPublishInvocation` gains the result `unreadable push-mr command`;
    `decidePublish` answers human for it.
  - new module `src/hook/autonomy-level-guard.ts`, called from `pre-tool-use.ts` (native writes) and `bash-rules.ts`
    (shell writes), with or without an active bolt.

## Design

### Unreadable push-mr words

- Applied only where the literal classification yields no push-mr command, so literal decisions do not change.
- A word is dynamic when it holds `$`, a backtick, a glob character (`*`, `?`, `[`) or a brace expansion.
- `gh` / `glab`: dynamic first positional word, or dynamic word after `pr` / `mr`. Arguments after a literal action
  stay readable (`gh pr view "$N"`, `gh api "repos/$R"`).
- `aidlc-git`: dynamic command path (first positional; second after `pr`), or any dynamic word of `publish` / `pr merge`
  (it may become `--confirm`). This includes a dry run with `--intent "$ID"`, because quoting is not available to the
  classifier and an unquoted value can split into `--confirm`.

### Level write guard

- Guarded paths: any path (also through a symlink, also in another work tree) ending in
  `memory-bank/autonomy.yaml` or `memory-bank/intents/<id>/requirements.md`.
- Native writes: the content after the call is computed (`Write` content; `Edit` / `MultiEdit` replacements) and the
  level compared before and after: the `autonomy` frontmatter key (added, changed or removed, since removal falls back
  to the project default) or `default_level`. Content that cannot be computed or parsed, and `NotebookEdit`, deny.
- Bash: any write target of the existing write analysis (redirection, `tee`, `sed -i`, `perl -i`, `cp`, `mv`, `rm`,
  `ln`, `install`, `rsync`, `dd`, `truncate`, `patch`, `git checkout|restore|mv|rm`), a `cp` / `mv` into the containing
  directory under the guarded name, and inline interpreter code (`python -c`, `node -e`, heredoc script) naming a
  guarded path. Reads stay allowed.
- Limits: script files, tree-wide git commands without an active bolt and other indirect writes are not covered
  (hook-level defense in depth, AC-4).

## Planned Traceability

| Criterion | Planned tests | Notes |
|-----------|---------------|-------|
| `expanded-push-mr-words-denied#AC-1` | `hook/push-mr-expanded-words.test.ts` | level x caller, `$VAR`, `${VAR}`, `$( )`, backtick, glob |
| `expanded-push-mr-words-denied#AC-2` | `hook/push-mr-expanded-words.test.ts` | the four examples |
| `expanded-push-mr-words-denied#AC-3` | `autonomy/push-mr-expanded-parity.test.ts` | `decide-allowed` answers human |
| `expanded-push-mr-words-denied#AC-4` | `hook/push-mr-expanded-words.test.ts`, existing tests | literal lines stay allowed |
| `autonomy-level-write-guard#AC-1` | `hook/autonomy-level-write-guard.test.ts` | four native tools; other edits allowed |
| `autonomy-level-write-guard#AC-2` | `hook/autonomy-level-write-guard.test.ts` | shell writers; lowering `autonomy set` allowed |
| `autonomy-level-write-guard#AC-3` | manual | `!` commands do not run hooks; client behavior |
| `autonomy-level-write-guard#AC-4` | `hook/autonomy-level-write-guard.test.ts` | denial text |

## Properties

- `expanded-push-mr-words-denied#AC-3`: For any level and listed line, the hook SHALL deny and `decide-allowed` SHALL
  answer `human`.
- `autonomy-level-write-guard#AC-1`: For any edit of a guarded file, the hook SHALL deny exactly when the level value
  differs before and after.

## Security Surface

- Entry points: tool inputs of the hook (path, content, replacements, command line); `--command` of `decide-allowed`;
  content of the guarded files.
- Trust boundaries: all tool inputs are untrusted; the main session shares the process identity of the developer.
- Sinks: the allow decision of the hook (level raise leads to push and MR/PR creation).

## Loop Settings

- Review: one review round after the green gate, at the end of the bolt (`loop.rule_version` 2 of the snapshot)
- `max_fix_passes`: 1 (project default, kept)
- Justification: two stories and 8 criteria in a security guard; one fix pass for a confirmed high finding is enough.

## Loop Overrides

none

## Prior Decisions

Unit brief: the text guard is defense in depth; existing `human-only` and autonomy tests stay unchanged; raising the
level stays human-only.
