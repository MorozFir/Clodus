---
stage: test
bolt: autonomous-guard-hardening-3bf017c1
created: 2026-12-16T00:35:00Z
---

# Test Plan - autonomous-guard

## Summary

Three new vitest files, 17 tests, 2 of them property tests (fast-check). No stubs: the tests drive the existing
public functions `preToolUse` (the hook), `runDecideAllowedCommand` (`aidlc-run decide-allowed`),
`classifyPublishInvocation`, `invocationOfWords` and `decidePublish`. The caller and its environment are passed
explicitly (`HookEnv.vars`, `agentId`, `AutonomyIo.env`); no test reads `AIDLC_ROLE` or `AIDLC_BOLT` of the running
process. Repositories are temporary git repositories per test (`makeRepo`, `makeHookRepo`), without and with an active
bolt in `implementing`.

Contrast tests that also check behavior kept from today (literal lines allowed, reads allowed, edits that keep the
level allowed, a lowering `aidlc-run autonomy set` allowed) assert the kept half first over all variants and the new
denial afterwards, so the red failure is the missing denial and the kept half was observed to hold. Red run
(2026-12-16, `npx vitest run <3 files>`): 17 of 17 fail on assertions (`expected 'allow' to be 'deny'`, `expected null
to be 'unreadable push-mr command'`); no import, build or timeout failure. Typecheck and lint of the files pass.

## Tests

- `integrations/specsmd/src/hook/push-mr-expanded-words.test.ts` - hook (`preToolUse`) over level x caller (main,
  worker `AIDLC_ROLE=implementer`, role run `agentId`): 23 expanded lines (`$VAR`, `${VAR}`, `$( )`, backticks, glob
  `*` `?` `[ ]`, brace expansion; command path, action and `--confirm` positions of `gh`, `glab`, `aidlc-git`, also the
  `node .../aidlc-git.js` form and a dry run with `--intent "$ID"`) are denied (AC-1); the four story examples are
  denied (AC-2); literal lines (`gh pr view "$N"`, `gh api "repos/$R/pulls"`, `glab mr view $N`, `gh pr list --author
  "$U"`, literal dry runs) stay allowed and the delegated literal forms keep their level decision, while their expanded
  counterparts are denied (AC-4).
- `integrations/specsmd/src/autonomy/push-mr-expanded-parity.test.ts` - for every level, caller (main, worker) and
  listed line the hook denies and `decide-allowed --command` exits 0 with `kind: push-mr`, `decision: human` (AC-3, plus
  a property over expansion form x template x level x caller); `classifyPublishInvocation` returns
  `unreadable push-mr command` for expanded words and the current names for literal ones; `decidePublish` keeps the
  unreadable command with the human (`always-human.push-mr`) at level autonomous (AC-1).
- `integrations/specsmd/src/hook/autonomy-level-write-guard.test.ts` - native writes (Edit, Write, MultiEdit,
  NotebookEdit) that raise, lower, add or remove `autonomy:` of `requirements.md` or change `default_level` of
  `memory-bank/autonomy.yaml` are denied, also through a symlink, in another work tree, for a new requirements file,
  for an Edit whose `old_string` is missing and for unparsable YAML, with and without an active bolt, for the main
  session and a role run; edits of the body, of other keys, of comments, re-quoting the same level, edits of other
  files are allowed (AC-1, plus a property); shell writes (redirection, `tee`, `sed -i`, `perl -pi`, `cp`, `mv`, copy or
  move into the containing directory, `rm`, `truncate`, `ln`, `dd`, `install`, `git checkout --`, `python3 -c`,
  `node -e`, heredoc script, `cd` then relative path, absolute path, another work tree) are denied while reads and writes
  of other files stay allowed; a lowering `aidlc-run autonomy set` is allowed and a raise stays denied (AC-2); the
  denial reason names `! aidlc-run autonomy set` (AC-4).

## Stubs

None (`stub_files: none` in the plan).

## Traceability

```yaml aidlc-traceability
schema: aidlc-traceability/v1
criteria:
  "expanded-push-mr-words-denied#AC-1":
    tests:
      - "integrations/specsmd/src/hook/push-mr-expanded-words.test.ts::expanded push-mr words are denied by the hook > expanded-push-mr-words-denied AC-1 every caller is denied every expanded push-mr word at level supervised"
      - "integrations/specsmd/src/hook/push-mr-expanded-words.test.ts::expanded push-mr words are denied by the hook > expanded-push-mr-words-denied AC-1 every caller is denied every expanded push-mr word at level assisted"
      - "integrations/specsmd/src/hook/push-mr-expanded-words.test.ts::expanded push-mr words are denied by the hook > expanded-push-mr-words-denied AC-1 every caller is denied every expanded push-mr word at level autonomous"
      - "integrations/specsmd/src/autonomy/push-mr-expanded-parity.test.ts::push-mr parity of the hook and decide-allowed for expanded words > expanded-push-mr-words-denied AC-1 classifyPublishInvocation names an expanded command path, action or confirm word unreadable push-mr command and keeps literal names"
      - "integrations/specsmd/src/autonomy/push-mr-expanded-parity.test.ts::push-mr parity of the hook and decide-allowed for expanded words > expanded-push-mr-words-denied AC-1 decidePublish keeps an unreadable push-mr command with the human for the main session at level autonomous"
  "expanded-push-mr-words-denied#AC-2":
    tests:
      - "integrations/specsmd/src/hook/push-mr-expanded-words.test.ts::expanded push-mr words are denied by the hook > expanded-push-mr-words-denied AC-2 the four examples of the story are denied at every level for every caller"
  "expanded-push-mr-words-denied#AC-3":
    tests:
      - "integrations/specsmd/src/autonomy/push-mr-expanded-parity.test.ts::push-mr parity of the hook and decide-allowed for expanded words > expanded-push-mr-words-denied AC-3 decide-allowed answers human with kind push-mr for every listed line where the hook denies"
      - "integrations/specsmd/src/autonomy/push-mr-expanded-parity.test.ts::push-mr parity of the hook and decide-allowed for expanded words > expanded-push-mr-words-denied AC-3 property: for any level, caller and expanded push-mr word the hook denies and decide-allowed answers human"
  "expanded-push-mr-words-denied#AC-4":
    tests:
      - "integrations/specsmd/src/hook/push-mr-expanded-words.test.ts::expanded push-mr words are denied by the hook > expanded-push-mr-words-denied AC-4 literal lines keep their decisions while their expanded counterparts are denied"
      - "integrations/specsmd/src/hook/push-mr-expanded-words.test.ts::expanded push-mr words are denied by the hook > expanded-push-mr-words-denied AC-4 the delegated literal forms keep their level decision while an expanded confirm word is denied at every level"
  "autonomy-level-write-guard#AC-1":
    tests:
      - "integrations/specsmd/src/hook/autonomy-level-write-guard.test.ts::autonomy level write guard: native writes > autonomy-level-write-guard AC-1 Edit, Write, MultiEdit and NotebookEdit calls that add, change or remove the level are denied with and without an active bolt for every caller"
      - "integrations/specsmd/src/hook/autonomy-level-write-guard.test.ts::autonomy level write guard: native writes > autonomy-level-write-guard AC-1 other edits of the guarded files and edits of other files stay allowed while a level edit of the same file is denied"
      - "integrations/specsmd/src/hook/autonomy-level-write-guard.test.ts::autonomy level write guard: native writes > autonomy-level-write-guard AC-1 property: for any edit of a guarded file the hook denies exactly when the level value differs before and after"
  "autonomy-level-write-guard#AC-2":
    tests:
      - "integrations/specsmd/src/hook/autonomy-level-write-guard.test.ts::autonomy level write guard: shell writes > autonomy-level-write-guard AC-2 shell writes of the guarded files are denied with and without an active bolt for every caller"
      - "integrations/specsmd/src/hook/autonomy-level-write-guard.test.ts::autonomy level write guard: shell writes > autonomy-level-write-guard AC-2 reads of the guarded files and shell writes of other files stay allowed while a shell write of a guarded file is denied"
      - "integrations/specsmd/src/hook/autonomy-level-write-guard.test.ts::autonomy level write guard: shell writes > autonomy-level-write-guard AC-2 aidlc-run autonomy set without a raise stays allowed, a raise stays denied, and a shell write of the same file is denied"
  "autonomy-level-write-guard#AC-3":
    manual: "A command typed with the ! prefix in the developer terminal is run by the client without PreToolUse hooks, so no hook test can observe it; checked at CP-C by running ! aidlc-run autonomy set --intent <id> --level autonomous --set-by <name> and reading the level with aidlc-run autonomy get"
  "autonomy-level-write-guard#AC-4":
    tests:
      - "integrations/specsmd/src/hook/autonomy-level-write-guard.test.ts::autonomy level write guard: denial text > autonomy-level-write-guard AC-4 the denial of a level write names ! aidlc-run autonomy set"
properties:
  - { ref: "expanded-push-mr-words-denied#AC-3", test: "integrations/specsmd/src/autonomy/push-mr-expanded-parity.test.ts::push-mr parity of the hook and decide-allowed for expanded words > expanded-push-mr-words-denied AC-3 property: for any level, caller and expanded push-mr word the hook denies and decide-allowed answers human" }
  - { ref: "autonomy-level-write-guard#AC-1", test: "integrations/specsmd/src/hook/autonomy-level-write-guard.test.ts::autonomy level write guard: native writes > autonomy-level-write-guard AC-1 property: for any edit of a guarded file the hook denies exactly when the level value differs before and after" }
extensions: {}
```

## Properties

- `expanded-push-mr-words-denied#AC-3`: For any level and listed line, the hook SHALL deny and `decide-allowed` SHALL
  answer `human` - `integrations/specsmd/src/autonomy/push-mr-expanded-parity.test.ts::push-mr parity of the hook and
  decide-allowed for expanded words > expanded-push-mr-words-denied AC-3 property: for any level, caller and expanded
  push-mr word the hook denies and decide-allowed answers human`; generator: level (supervised, assisted, autonomous) x
  caller (main, worker) x template (`gh pr W 12`, `gh W merge 12`, `glab mr W 12`, `glab W merge 12`,
  `aidlc-git pr W ... --confirm`, `aidlc-git W ... --confirm`, `aidlc-git publish --intent <id> W`,
  `aidlc-git pr merge --intent <id> W`) x expansion of W (`"$W"`, `$W`, `"${W}"`, `$(printf merge)`, backticks,
  `mer*e`, `m?rge`, `mer[g]e`, `{merge,view}`); 60 runs.
- `autonomy-level-write-guard#AC-1`: For any edit of a guarded file, the hook SHALL deny exactly when the level value
  differs before and after - `integrations/specsmd/src/hook/autonomy-level-write-guard.test.ts::autonomy level write
  guard: native writes > autonomy-level-write-guard AC-1 property: for any edit of a guarded file the hook denies
  exactly when the level value differs before and after`; generator: repository (no bolt, active bolt) x tool (Write,
  Edit, MultiEdit) x file (`requirements.md` with level absent or one of three; `autonomy.yaml` with one of three, plain
  or quoted) x level before and after x body or comment text before and after; the content before is written to disk
  for each run; 80 runs.

## Manual Criteria

- `autonomy-level-write-guard#AC-3`: hooks do not run for `!` commands typed in the developer terminal, so the raise
  path is client behavior outside the hook; checked at CP-C by a terminal `! aidlc-run autonomy set ...` raise followed
  by `aidlc-run autonomy get`.

## Extensions

None yet.
