---
stage: test
bolt: human-interface-symlink-roots-93c27685
created: 2026-11-05T13:50:00Z
---

# Test Plan - human-interface

## Summary

Two new test files, 22 tests, 4 of them property tests (fast-check). No stubs: the tests call `resolveTrustedLevel`
of `trusted-root.ts` and `authorizeGateDecision` of `gate/loop/context.ts`, both exported today.

- `autonomy/symlink-roots.test.ts` builds a real repository (`Project` of `gate/loop/test-helpers.ts`) with a topic
  work tree on `main` and an initialised bolt worktree `<parent>/wt` on `bolt/demo-bolt`. Each test commits
  `requirements.md` naming a `git.topic_worktree` in the bolt worktree and points `base_commit` of the gate state at
  that commit, then calls `resolveTrustedLevel(<bolt worktree>, <intent>)`. Symlinks live in a separate temporary
  directory outside both work trees.
- `gate/loop/symlink-roots.test.ts` reaches the unexported `decisionLogRoot` through `authorizeGateDecision`.
  `resolveTrustedLevel` is replaced with `vi.mock` (the other exports of `trusted-root.js` stay real) by a trusted
  result whose `coordinatorRoot` is the root under test; that root holds `memory-bank/intents/<intent>`. The observed
  outcome is `log` of the authorised decision (root and intent) or the `ConditionError` with exit 3.
- AC-1 tests assert the refusal for every lexical form whose real path equals or lies below the bolt worktree. AC-2
  tests assert the unchanged result for a root outside the bolt worktree first (these assertions pass today) and then
  the refusal for the same form inside the bolt worktree, so each AC-2 test fails today only on its inside twin. This
  pairing guards against both over-blocking (sibling `wt-other` sharing the name prefix `wt`) and under-blocking.
- Red result (`npx vitest run <file>`): 22 of 22 fail on assertions. `resolveTrustedLevel` returns `trusted` with
  `coordinatorRoot` inside the bolt worktree; `authorizeGateDecision` returns the inside root as the log root and does
  not reject when the main work tree lacks the intent.
- AC-1 example tests of the log root omit the pure equality form (the current equality check already skips it, so such
  a test cannot fail today); the equality forms (real path, symlink, symlinked parent, `x/..`) are drawn by the AC-1
  property test of that file.

## Tests

- `integrations/specsmd/src/autonomy/symlink-roots.test.ts` - `resolveTrustedLevel` fails closed, with a reason naming
  the bolt worktree, when `git.topic_worktree` at the base commit is a symlink to the bolt worktree, a symlink to a
  directory inside it, a path through a symlinked parent component (to the directory holding the bolt worktree, or to
  the bolt worktree ending inside it), the bolt worktree itself, or a relative path naming a directory of it
  (`topic-level-symlink-in-bolt-worktree#AC-1`); stays `trusted` with `coordinatorRoot` equal to the real topic
  worktree for a topic worktree outside the bolt worktree named by real path, through a symlink resolving outside, or
  in a sibling work tree `wt-other` (`topic-level-symlink-in-bolt-worktree#AC-2`).
- `integrations/specsmd/src/gate/loop/symlink-roots.test.ts` - `authorizeGateDecision` logs into the main work tree
  when the trusted root is inside the bolt worktree (plain directory, symlink to it, symlinked parent component), and
  refuses the decision with `ConditionError` exit 3 when the main work tree lacks the intent
  (`decision-log-root-inside-bolt-worktree#AC-1`); keeps a trusted root outside the bolt worktree (real path, symlink
  resolving outside, sibling `wt-other`) as the log root, unchanged in its lexical form
  (`decision-log-root-inside-bolt-worktree#AC-2`).

## Stubs

none (no new exports; `stub_files` of the plan is empty).

## Traceability

The gates read exactly one fenced block with the info string `yaml aidlc-traceability` from this file, so keep a
single block and keep its keys unchanged. Test ids are `<file>::<full test name>`: the vitest full name joins the
describe and test titles with ` > `.

```yaml aidlc-traceability
schema: aidlc-traceability/v1
criteria:
  "topic-level-symlink-in-bolt-worktree#AC-1":
    tests:
      - "integrations/specsmd/src/autonomy/symlink-roots.test.ts::topic-level-symlink-in-bolt-worktree#AC-1: a topic worktree resolving to or inside the bolt worktree is refused > resolveTrustedLevel fails closed when git.topic_worktree is a symlink outside the bolt worktree that points to the bolt worktree"
      - "integrations/specsmd/src/autonomy/symlink-roots.test.ts::topic-level-symlink-in-bolt-worktree#AC-1: a topic worktree resolving to or inside the bolt worktree is refused > resolveTrustedLevel fails closed when git.topic_worktree is a symlink that points to a directory inside the bolt worktree"
      - "integrations/specsmd/src/autonomy/symlink-roots.test.ts::topic-level-symlink-in-bolt-worktree#AC-1: a topic worktree resolving to or inside the bolt worktree is refused > resolveTrustedLevel fails closed when a parent component of git.topic_worktree is a symlink to the directory holding the bolt worktree"
      - "integrations/specsmd/src/autonomy/symlink-roots.test.ts::topic-level-symlink-in-bolt-worktree#AC-1: a topic worktree resolving to or inside the bolt worktree is refused > resolveTrustedLevel fails closed when a parent component of git.topic_worktree is a symlink to the bolt worktree and the path ends inside it"
      - "integrations/specsmd/src/autonomy/symlink-roots.test.ts::topic-level-symlink-in-bolt-worktree#AC-1: a topic worktree resolving to or inside the bolt worktree is refused > resolveTrustedLevel fails closed when git.topic_worktree is the bolt worktree itself"
      - "integrations/specsmd/src/autonomy/symlink-roots.test.ts::topic-level-symlink-in-bolt-worktree#AC-1: a topic worktree resolving to or inside the bolt worktree is refused > resolveTrustedLevel fails closed when git.topic_worktree is a relative path that names a directory of the bolt worktree"
      - "integrations/specsmd/src/autonomy/symlink-roots.test.ts::topic-level-symlink-in-bolt-worktree#AC-1: a topic worktree resolving to or inside the bolt worktree is refused > property: for any lexical form of git.topic_worktree whose real path equals or lies below the bolt worktree resolveTrustedLevel fails closed"
  "topic-level-symlink-in-bolt-worktree#AC-2":
    tests:
      - "integrations/specsmd/src/autonomy/symlink-roots.test.ts::topic-level-symlink-in-bolt-worktree#AC-2: a topic worktree outside the bolt worktree resolves as before > a topic worktree named by its real path outside the bolt worktree stays trusted with the topic worktree as coordinatorRoot while a symlink to the bolt worktree is refused"
      - "integrations/specsmd/src/autonomy/symlink-roots.test.ts::topic-level-symlink-in-bolt-worktree#AC-2: a topic worktree outside the bolt worktree resolves as before > a topic worktree named through a symlink that resolves outside the bolt worktree stays trusted with the real topic worktree as coordinatorRoot while a symlink to the bolt worktree is refused"
      - "integrations/specsmd/src/autonomy/symlink-roots.test.ts::topic-level-symlink-in-bolt-worktree#AC-2: a topic worktree outside the bolt worktree resolves as before > a topic worktree in a sibling directory whose name starts with the bolt worktree name stays trusted while a directory inside the bolt worktree is refused"
      - "integrations/specsmd/src/autonomy/symlink-roots.test.ts::topic-level-symlink-in-bolt-worktree#AC-2: a topic worktree outside the bolt worktree resolves as before > property: for any lexical form of git.topic_worktree whose real path lies outside the bolt worktree resolveTrustedLevel stays trusted with that real path as coordinatorRoot while the same form inside the bolt worktree fails closed"
  "decision-log-root-inside-bolt-worktree#AC-1":
    tests:
      - "integrations/specsmd/src/gate/loop/symlink-roots.test.ts::decision-log-root-inside-bolt-worktree#AC-1: a trusted root equal to or inside the bolt worktree is not the log root > authorizeGateDecision logs into the main work tree when the trusted root is a directory inside the bolt worktree"
      - "integrations/specsmd/src/gate/loop/symlink-roots.test.ts::decision-log-root-inside-bolt-worktree#AC-1: a trusted root equal to or inside the bolt worktree is not the log root > authorizeGateDecision logs into the main work tree when the trusted root is a symlink outside the bolt worktree that points to a directory inside it"
      - "integrations/specsmd/src/gate/loop/symlink-roots.test.ts::decision-log-root-inside-bolt-worktree#AC-1: a trusted root equal to or inside the bolt worktree is not the log root > authorizeGateDecision logs into the main work tree when the trusted root passes a symlink to the bolt worktree and ends inside it"
      - "integrations/specsmd/src/gate/loop/symlink-roots.test.ts::decision-log-root-inside-bolt-worktree#AC-1: a trusted root equal to or inside the bolt worktree is not the log root > authorizeGateDecision logs into the main work tree when the trusted root passes a symlink to the directory holding the bolt worktree and ends inside it"
      - "integrations/specsmd/src/gate/loop/symlink-roots.test.ts::decision-log-root-inside-bolt-worktree#AC-1: a trusted root equal to or inside the bolt worktree is not the log root > authorizeGateDecision refuses the decision with exit 3 when the trusted root is a directory inside the bolt worktree and the main work tree lacks the intent"
      - "integrations/specsmd/src/gate/loop/symlink-roots.test.ts::decision-log-root-inside-bolt-worktree#AC-1: a trusted root equal to or inside the bolt worktree is not the log root > authorizeGateDecision refuses the decision with exit 3 when the trusted root is a symlink to a directory inside the bolt worktree and the main work tree lacks the intent"
      - "integrations/specsmd/src/gate/loop/symlink-roots.test.ts::decision-log-root-inside-bolt-worktree#AC-1: a trusted root equal to or inside the bolt worktree is not the log root > property: for any trusted root whose real path equals or lies below the bolt worktree the log root neither equals nor lies below the bolt worktree"
  "decision-log-root-inside-bolt-worktree#AC-2":
    tests:
      - "integrations/specsmd/src/gate/loop/symlink-roots.test.ts::decision-log-root-inside-bolt-worktree#AC-2: a trusted root outside the bolt worktree stays the log root > authorizeGateDecision logs into a trusted root outside the bolt worktree while a trusted root inside it falls to the main work tree"
      - "integrations/specsmd/src/gate/loop/symlink-roots.test.ts::decision-log-root-inside-bolt-worktree#AC-2: a trusted root outside the bolt worktree stays the log root > authorizeGateDecision logs into a trusted root named through a symlink that resolves outside the bolt worktree while a symlink resolving inside it falls to the main work tree"
      - "integrations/specsmd/src/gate/loop/symlink-roots.test.ts::decision-log-root-inside-bolt-worktree#AC-2: a trusted root outside the bolt worktree stays the log root > authorizeGateDecision logs into a sibling directory whose name starts with the bolt worktree name while a directory of that name inside the bolt worktree falls to the main work tree"
      - "integrations/specsmd/src/gate/loop/symlink-roots.test.ts::decision-log-root-inside-bolt-worktree#AC-2: a trusted root outside the bolt worktree stays the log root > property: for any trusted root whose real path lies outside the bolt worktree the log root is that trusted root while the same form inside the bolt worktree falls to the main work tree"
properties:
  - { ref: "topic-level-symlink-in-bolt-worktree#AC-1", test: "integrations/specsmd/src/autonomy/symlink-roots.test.ts::topic-level-symlink-in-bolt-worktree#AC-1: a topic worktree resolving to or inside the bolt worktree is refused > property: for any lexical form of git.topic_worktree whose real path equals or lies below the bolt worktree resolveTrustedLevel fails closed" }
  - { ref: "topic-level-symlink-in-bolt-worktree#AC-2", test: "integrations/specsmd/src/autonomy/symlink-roots.test.ts::topic-level-symlink-in-bolt-worktree#AC-2: a topic worktree outside the bolt worktree resolves as before > property: for any lexical form of git.topic_worktree whose real path lies outside the bolt worktree resolveTrustedLevel stays trusted with that real path as coordinatorRoot while the same form inside the bolt worktree fails closed" }
  - { ref: "decision-log-root-inside-bolt-worktree#AC-1", test: "integrations/specsmd/src/gate/loop/symlink-roots.test.ts::decision-log-root-inside-bolt-worktree#AC-1: a trusted root equal to or inside the bolt worktree is not the log root > property: for any trusted root whose real path equals or lies below the bolt worktree the log root neither equals nor lies below the bolt worktree" }
  - { ref: "decision-log-root-inside-bolt-worktree#AC-2", test: "integrations/specsmd/src/gate/loop/symlink-roots.test.ts::decision-log-root-inside-bolt-worktree#AC-2: a trusted root outside the bolt worktree stays the log root > property: for any trusted root whose real path lies outside the bolt worktree the log root is that trusted root while the same form inside the bolt worktree falls to the main work tree" }
extensions: {}
```

## Properties

- `topic-level-symlink-in-bolt-worktree#AC-1`: For any topic worktree path whose real path equals or lies below the
  real path of the bolt worktree, `resolveTrustedLevel` SHALL return `fail-closed`, whatever the lexical form of the
  path - `integrations/specsmd/src/autonomy/symlink-roots.test.ts::topic-level-symlink-in-bolt-worktree#AC-1: a topic worktree resolving to or inside the bolt worktree is refused > property: for any lexical form of git.topic_worktree whose real path equals or lies below the bolt worktree resolveTrustedLevel fails closed`;
  generator: anchor in {real path of the bolt worktree, symlink to it, symlink to its parent directory followed by
  `wt`, relative `.`} x 0-2 subdirectory segments from {a, b, c} x optional `x/..` segment; 12 runs.
- `topic-level-symlink-in-bolt-worktree#AC-2`: For any topic worktree whose real path lies outside the bolt worktree,
  the result SHALL equal the result before the change (`trusted`, `coordinatorRoot` = that real path) -
  `integrations/specsmd/src/autonomy/symlink-roots.test.ts::topic-level-symlink-in-bolt-worktree#AC-2: a topic worktree outside the bolt worktree resolves as before > property: for any lexical form of git.topic_worktree whose real path lies outside the bolt worktree resolveTrustedLevel stays trusted with that real path as coordinatorRoot while the same form inside the bolt worktree fails closed`;
  generator: anchor in {real topic worktree, symlink to it, sibling `wt-other`} x 0-2 segments x optional `x/..`,
  each paired with the same form inside the bolt worktree; 12 runs.
- `decision-log-root-inside-bolt-worktree#AC-1`: For any decision taken in a bolt worktree, the log root SHALL NOT
  equal and SHALL NOT lie below the real path of the bolt worktree -
  `integrations/specsmd/src/gate/loop/symlink-roots.test.ts::decision-log-root-inside-bolt-worktree#AC-1: a trusted root equal to or inside the bolt worktree is not the log root > property: for any trusted root whose real path equals or lies below the bolt worktree the log root neither equals nor lies below the bolt worktree`;
  generator: anchor in {real bolt worktree, symlink to it, symlink to its parent followed by `wt`} x 0-2 segments x
  optional `x/..`; every drawn root holds the intent; 30 runs.
- `decision-log-root-inside-bolt-worktree#AC-2`: For any trusted root whose real path lies outside the bolt worktree,
  the log root SHALL equal the result before the change (that root, lexical form kept) -
  `integrations/specsmd/src/gate/loop/symlink-roots.test.ts::decision-log-root-inside-bolt-worktree#AC-2: a trusted root outside the bolt worktree stays the log root > property: for any trusted root whose real path lies outside the bolt worktree the log root is that trusted root while the same form inside the bolt worktree falls to the main work tree`;
  generator: anchor in {real outside directory, symlink to it, sibling `wt-other`} x 0-2 segments x optional `x/..`,
  each paired with the same form inside the bolt worktree; 30 runs.

## Manual Criteria

none

## Extensions

No finding extensions (`extensions: {}` in the traceability block).

Amended tests, conflict `c-86189f792dc6` resolved `test-wrong` (`topic-level-symlink-in-bolt-worktree#AC-1`):
`integrations/specsmd/src/run/questions/topic-worktree.test.ts` (locked by bolt `human-interface-topic-worktree-93c27685`,
now in `owned_paths`) expected `resolveTrustedLevel` to return `trusted` for a topic worktree equal to or inside the bolt
worktree. AC-1 requires `fail-closed` there. Test names and ids are unchanged; the expectations now are:

- For every inside relation (relative `.`, `memory-bank`, `./memory-bank/intents`, `../wt`; symlink to the bolt worktree,
  to a directory inside it, through a symlinked parent; topic work tree on the topic branch nested in the bolt worktree),
  the real `resolveTrustedLevel` returns `fail-closed` with a reason naming the resolved topic worktree and the bolt
  worktree, and `resolveCoordinatorRoot` throws `AidlcError` `coordinator-root` carrying that reason.
- The real-path comparison of `resolveCoordinatorRoot`, which the real trusted level no longer reaches, is still checked:
  a `vi.mock` of `trusted-root.js` returns a hand-built `trusted` result (lexical absolute topic worktree, source
  `<topic branch>:<requirements file>` or the nested topic worktree) for that bolt worktree only, and the rejection naming
  the resolved path, the bolt worktree and the source is asserted as before. Calls without a hand-built result run the
  real `resolveTrustedLevel`.
- `aidlc-run ask` and `answer` fail with the fail-closed reason in stderr and write no log.
- The AC-2 outside relations are unchanged: `trusted`, returned exactly as the trusted topic names them.

Amended test ids:

- `integrations/specsmd/src/run/questions/topic-worktree.test.ts::topic-worktree-not-bolt-worktree#AC-1: a trusted topic worktree that resolves to the bolt worktree or inside it > f-45c73cae0411 throws when the relative topic worktree resolves to the bolt worktree or inside it`
- `integrations/specsmd/src/run/questions/topic-worktree.test.ts::topic-worktree-not-bolt-worktree#AC-1: a trusted topic worktree that resolves to the bolt worktree or inside it > f-45c73cae0411 throws when a symlink resolves the topic worktree into the bolt worktree`
- `integrations/specsmd/src/run/questions/topic-worktree.test.ts::topic-worktree-not-bolt-worktree#AC-1: a trusted topic worktree that resolves to the bolt worktree or inside it > f-45c73cae0411 throws when the topic worktree checked out on the topic branch lies inside the bolt worktree`
- `integrations/specsmd/src/run/questions/topic-worktree.test.ts::topic-worktree-not-bolt-worktree#AC-1: a trusted topic worktree that resolves to the bolt worktree or inside it > f-45c73cae0411 aidlc-run ask and answer fail with the reason and write no log`
- `integrations/specsmd/src/run/questions/topic-worktree.test.ts::topic-worktree-not-bolt-worktree#AC-2: a trusted topic worktree outside the bolt worktree > f-45c73cae0411 returns a topic worktree outside the bolt worktree unchanged and rejects every path relation inside it`

All five pass against the current implementation (`npx vitest run` of this file and both `symlink-roots.test.ts`
files: 27 of 27 pass).
