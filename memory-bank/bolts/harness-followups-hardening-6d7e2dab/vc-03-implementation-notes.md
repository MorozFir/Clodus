---
stage: implement
bolt: harness-followups-hardening-6d7e2dab
created: 2026-11-07T15:19:56Z
updated: 2026-11-07T16:14:02Z
---

# Implementation Notes - harness-followups

## Summary

Integration recovery checks the suite for the exact topic tip before cleanup, and checks tracked make definitions and package scripts against the pre-merge topic tree before executing the suite. Finish inspects tracked content independently of index visibility flags and refuses ignored untracked content. Completion guidance uses a quoted absolute coordinator command; readiness preserves command errors, and terminal creation records reconciliation evidence before creation.

Both conflicts are resolved through supported test-wrong amendments; lock epochs 1, 2 and 3 and the historical evidence are retained below. The current implementation includes the approved committed trusted-input contract. The only final recovery correction ensures an explicit skip request records skipped evidence rather than reusing a prior passing result; verification is recorded below before the coordinator runs the green gate.

## Files Changed

- [x] `integrations/specsmd/src/git/commands/integrate.ts` - exact-tip recovery suite execution and bounded dispatch checks before cleanup.
- [x] `integrations/specsmd/src/git/suite/dispatch-boundary.ts` - committed tracked make definitions and package script comparison, with fail-closed read/parse checks.
- [x] `integrations/specsmd/src/git/commands/finish.ts` - clean content checks precede suite result reuse and execution.
- [x] `integrations/specsmd/src/git/suite/content-boundary.ts` - ignored untracked paths and tracked file content, symlink target and executable mode checks independent of index visibility flags.
- [x] `integrations/specsmd/src/git/suite/topic-suite.ts` - committed configuration schema and branch validation errors include operation, path and commit.
- [x] `integrations/specsmd/src/run/profile.ts` - shell quoting for completion paths and arguments while retaining plain-path compatibility.
- [x] `integrations/specsmd/src/gate/loop/commands-output.ts` - completion hints use the shared absolute coordinator command.
- [x] `integrations/specsmd/src/run/launch.ts` - readiness diagnostics and optional explicit persistent pending/ambiguous creation evidence.
- [x] `integrations/specsmd/src/run/start.ts` - public prepared launch supplies the durable reconciliation path under the real bolt run directory.
- [x] `.specsmd/aidlc/templates/construction/bolt-types/tdd-verified-construction-bolt.md` - completion guidance names the absolute coordinator command from the brief. This is an overlay; no vendored target or upstream patch was changed.

## Decisions

- **Bounded dispatch contract**: Compare all tracked Makefile, makefile and GNUmakefile definitions at any depth, including object identity and mode. Compare only normalized package.json scripts; metadata-only package changes remain permitted. Additions, deletions, renames, invalid package definitions and nonregular definitions refuse. Transitive programs, includes, dependencies and environment remain reviewed trusted inputs; no universal integrity claim is made.
- **Recovery evidence**: Reuse only passing exact-tip evidence after validating the dispatch boundary. Missing, failed, skipped and mismatched results require suite execution before cleanup. Explicit human skip remains recorded as skipped, never passed.
- **Strict ignored-content refusal**: No new ignored-path exemptions were introduced. Installed dependencies, ignored build outputs, local configuration and run profiles block finish in that worktree. The existing MR output exclusion remains. No temporary checkout or dependency provisioning architecture was introduced.
- **Preserved guards**: Existing staged-only refusal and union merge behavior required no source change. Historical configuration extraction evidence and all test assertions remain unchanged.
- **Terminal reconciliation**: Pending creation evidence is reserved before creation and retains command, output, worktree and reconciliation instructions after an unusable handle. Persistence errors refuse rather than falling back to another location.

## Deviations

The first broader regression run encountered the actual runtime error `Error: EACCES: permission denied, mkdir '/work'` in direct runner fixtures with synthetic profile paths. No permission escalation, alternate storage fallback or fixture change was attempted. Coordinator approval msg_ba41320d0487 extended owned paths to `integrations/specsmd/src/run/start.ts`; the public `runPreparedLaunch` boundary now supplies the persistent path, while the generic array builder performs no implicit filesystem writes. Persistence failure still prevents terminal creation and dispatch.

Existing unsatisfied-wait guidance is preserved for nonzero responses explicitly containing `result.wait.satisfied: false` without a service error or stderr. Structured command errors and process errors remain distinct from timeouts.

## Conflicts Raised

- `c-9d72d42bb953`: SPEC_TEST_CONFLICT, `deferred-harness-findings#AC-3`, test `integrations/specsmd/src/git/commands/finish-followups.test.ts::finish committed content boundary > refuses ignored content without running or recording suite`. The approved ignored-content requirement provides no trusted dependency/build boundary. A clean-status worktree with ordinary ignored dependencies, build output and local configuration is refused before its passing suite; usable ordinary finish needs an explicit immutable execution/provisioning or trusted-input decision. No exemptions were invented. Supported conflict command recorded phase awaiting-human, exit 0.

### Representative ordinary finish diagnostic

A standalone temporary git repository on `feature/ordinary-finish` was initialized through Node and git, using the built CLI from this checkout. It committed `.gitignore` entries for node_modules/, dist/ and CLAUDE.local.md, a private package with check command `node dist/check.cjs`, a suite configured as `[node, dist/check.cjs]`, and a v2 intent record pointing at the topic worktree. After that commit, ignored installed package content, ignored compiled check output and local language configuration were created. The compiled check requires the installed local package and writes its success marker under .git. No locked test or fixture was changed.

Commands: `git status --porcelain`; `git ls-files --others --ignored --exclude-standard`; `node <checkout>/integrations/specsmd/dist/bin/aidlc-git.js intent finish ordinary-finish-1a2b3c4d --json`; `node dist/check.cjs`. The full observed results are retained below, including the empty git status, absent suite invocation by finish and direct suite success.

```json
{
  "root": "/tmp/followups-ordinary-finish-Cby9SM",
  "gitStatus": "",
  "ignored": "CLAUDE.local.md\ndist/check.cjs\nnode_modules/fixture-dependency/index.js",
  "finish": {
    "status": 3,
    "stdout": "{\"schema\":\"aidlc-git-result/v1\",\"command\":\"intent finish\",\"ok\":false,\"exit_code\":3,\"problems\":[\"the topic worktree /tmp/followups-ordinary-finish-Cby9SM has uncommitted changes: CLAUDE.local.md, dist/check.cjs, node_modules/fixture-dependency/index.js; intent ordinary-finish-1a2b3c4d is not finished: the suite runs only on a clean worktree, so that its result proves the tip 9a31dabd18ae42cc1ce5ae58a8469be2e1754dfa of feature/ordinary-finish; commit or remove the changes and run the command again; no suite command ran and no result was recorded\"],\"result\":{\"intent\":\"ordinary-finish-1a2b3c4d\",\"topic\":\"feature/ordinary-finish\",\"files\":[\"CLAUDE.local.md\",\"dist/check.cjs\",\"node_modules/fixture-dependency/index.js\"]}}\n",
    "stderr": "error: the topic worktree /tmp/followups-ordinary-finish-Cby9SM has uncommitted changes: CLAUDE.local.md, dist/check.cjs, node_modules/fixture-dependency/index.js; intent ordinary-finish-1a2b3c4d is not finished: the suite runs only on a clean worktree, so that its result proves the tip 9a31dabd18ae42cc1ce5ae58a8469be2e1754dfa of feature/ordinary-finish; commit or remove the changes and run the command again; no suite command ran and no result was recorded\n",
    "suiteInvoked": false
  },
  "directSuite": {
    "status": 0,
    "stdout": "",
    "stderr": ""
  }
}
```

## Verification

- Selected six authored test files: 56 passed, 0 failed; `/tmp/followups-implementation-selected.json`.
- Relevant integration, finish, suite, run and completion tests: 756 passed, 3 failed; `/tmp/followups-implementation-relevant.json`.
- Two failures are direct readiness runner tests encountering `Error: EACCES: permission denied, mkdir '/work'` while attempting persistent creation evidence under their synthetic profile path.
- One failure is the public readiness exit regression expecting the existing unsatisfied-wait guidance for an explicit unsatisfied response.
- Build and typecheck passed before the most recent production refinements.
- Full format:check passed before the most recent production refinements; subsequently changed production files were formatted individually.
- The first full lint reported one unnecessary null-coalescing expression in dispatch-boundary.ts; it was corrected before the conflict. Final read-only check collection is recorded below.
- No test, test support, runner configuration, gate-owned evidence or existing assertion was changed by this implementation.

### Final read-only collection after the conflict

- Relevant tests: 758 passed, 1 failed; `/tmp/followups-implementation-relevant-final.json` (759 tests). This includes all 56 authored tests passing.
- Remaining failure: `integrations/specsmd/src/run/launch-wait-run.test.ts::Orca launch runner > readiness-timeout-reported#AC-1 timed out wait fails naming the terminal and does not run worker-start`. Its Orca timeout response is structured JSON on stderr, while the current classification reads service error codes from stdout. It expects timeout guidance and receives command-error diagnostics. No correction was made after entering awaiting-human.
- Build, typecheck and full lint passed after the approved public-boundary correction. Full format:check passed; the subsequent removal of the builder-only path property did not alter formatting.
- An intermediate relevant run was cancelled after finding an incomplete multiline builder-property removal; that removal was corrected before final build/typecheck and the final relevant run. No test assertion or fixture was changed.

## Green Gate

- Last green report: not run by this role.
- Attempts in this round: 0.

## Dependencies Added

None.

## Developer Notes

Reconciliation evidence blocks blind retries until the operator inspects Orca terminals and reconciles the recorded creation before explicitly removing the record. The public persistence boundary was approved and applied before the conflict. No skipped suite was requested or executed.

## Approved AC3 refinement and lock epoch 2 implementation

The developer resolved c-9d72d42bb953 through the supported test-wrong amendment. The authoritative decision is `memory-bank/intents/harness-guards-6d7e2dab/decisions/finish-trusted-ignored-paths.md` (approved 2026-11-07T15:54:58Z). Implementation resumed only after lock epoch 2, 674 files, with 42 additive tests. Earlier strict-refusal and conflict evidence above remains historical.

- `integrations/specsmd/src/git/config/config.ts` adds optional literal `suite.trusted_ignored_paths` declarations with contextual validation. Absent declarations trust nothing; empty lists remain explicit. Absolute/drive paths, parent/dot/empty segments, separators, root/all-content entries, wildcard syntax, control characters and Git metadata segments are refused.
- `integrations/specsmd/src/git/suite/topic-suite.ts` exposes committed suite configuration while retaining the command-only interface.
- `integrations/specsmd/src/git/commands/finish.ts` reads both commands and trust from the exact committed tip before result reuse. Local trust edits cannot expand this input.
- `integrations/specsmd/src/git/suite/content-boundary.ts` exempts only matched ignored untracked inputs with canonical destinations strictly inside the repository and outside Git metadata. Exact files and complete directory segments remain distinct. Tracked, staged, ordinary untracked and index-flag-hidden modifications are never exempted.
- `integrations/specsmd/src/run/launch.ts` now recognizes an explicit structured timeout response on stderr as well as stdout, preserving the existing readiness regression.
- `memory-bank/git.yaml` declares reviewed literal project inputs. The default command arrays remain unchanged.

### Reviewed project ignored-input inventory

Both the bolt worktree and the topic worktree were inspected read-only with `git ls-files --others --ignored --exclude-standard --directory`. The bolt had AGENTS.md, CLAUDE.local.md, model-selection.local.yaml, installed dependencies and compiled output. The topic additionally had installed local configuration, local state database files, coverage, six concrete run directories and current-intent state. The versioned list covers these exact local input classes and literal records, without trusting a repository root, a wildcard, all memory-bank/bolts or all memory-bank/intents. Future different run records require their own explicit reviewed declarations.

The committed declaration being prepared is:

```yaml
suite:
  trusted_ignored_paths:
    - node_modules/
    - integrations/specsmd/node_modules/
    - integrations/specsmd/dist/
    - integrations/specsmd/coverage/
    - .aidlc-sync/
    - AGENTS.md
    - CLAUDE.local.md
    - memory-bank/model-selection.local.yaml
    - .agents/skills/
    - .codex/agents/
    - .codex/config.toml
    - .codex/hooks.json
    - .clodus/audit.log
    - .clodus/state.db
    - .clodus/state.db-shm
    - .clodus/state.db-wal
    - .clodus/state.lock
    - memory-bank/intents/harness-guards-6d7e2dab/run-state.json
    - memory-bank/intents/harness-guards-6d7e2dab/.run-lock/
    - memory-bank/bolts/harness-followups-hardening-6d7e2dab/run/
    - memory-bank/bolts/harness-followups-hardening-6d7e2dab/model-runs.state.json
    - memory-bank/bolts/integration-suite-discover-stability-6d7e2dab/run/
    - memory-bank/bolts/integration-suite-discover-stability-6d7e2dab/model-runs.state.json
    - memory-bank/bolts/integration-suite-hardening-6d7e2dab/run/
    - memory-bank/bolts/integration-suite-hardening-6d7e2dab/model-runs.state.json
    - memory-bank/bolts/integration-suite-run-6d7e2dab/run/
    - memory-bank/bolts/integration-suite-run-6d7e2dab/model-runs.state.json
    - memory-bank/bolts/worker-launch-fixes-6d7e2dab/run/
    - memory-bank/bolts/worker-launch-fixes-6d7e2dab/model-runs.state.json
    - memory-bank/bolts/worker-launch-hardening-6d7e2dab/run/
    - memory-bank/bolts/worker-launch-hardening-6d7e2dab/model-runs.state.json
```

The listed directories were real directories in the inspected topic tree; no symlink escape was accepted. The runtime state entries are confined to harness-guards-6d7e2dab and the six named existing bolt runs; model-runs.state.json siblings are explicit future generated state within those same known records.

### Representative fixture after committed policy

The original fixture was retained and upgraded with a committed literal trust list, completed bolt/unit records, mirrored documentation and an origin/dev reference. Public command: `node <checkout>/integrations/specsmd/dist/bin/aidlc-git.js intent finish ordinary-finish-1a2b3c4d --no-fetch --json`. The same ignored dependency/output/local files now permit suite execution and finish succeeds with exact-tip passing evidence. Full observed result:

```json
{
  "root": "/tmp/followups-ordinary-finish-Cby9SM",
  "tip": "686c3367891b76529c2d2e4ceb5af04363f7cb36",
  "committedPolicy": "schema: aidlc-git/v1\nworktree_provider: git\nsuite:\n  commands:\n    - [node, dist/check.cjs]\n  trusted_ignored_paths: [node_modules/, dist/, CLAUDE.local.md]",
  "ignored": "CLAUDE.local.md\ndist/check.cjs\nnode_modules/fixture-dependency/index.js",
  "finish": {
    "status": 0,
    "stdout": "{\"schema\":\"aidlc-git-result/v1\",\"command\":\"intent finish\",\"ok\":true,\"exit_code\":0,\"result\":{\"intent\":\"ordinary-finish-1a2b3c4d\",\"topic\":\"feature/ordinary-finish\",\"base\":\"dev\",\"file\":\"/tmp/followups-ordinary-finish-Cby9SM/memory-bank/intents/ordinary-finish-1a2b3c4d/merge-request.md\",\"title\":\"merge(ordinary-finish-1a2b3c4d): merge feature/ordinary-finish into dev\",\"warnings\":[]}}\n",
    "stderr": "",
    "suiteInvoked": true
  },
  "suiteResult": {
    "commit": "686c3367891b76529c2d2e4ceb5af04363f7cb36",
    "commands": [
      [
        "node",
        "dist/check.cjs"
      ]
    ],
    "status": "passed",
    "finished_at": "2026-11-07T16:02:45.929Z",
    "duration_ms": 75
  }
}
```

### Epoch 2 verification and new conflict

- Eight authored files: 98 passed, 0 failed; `/tmp/followups-epoch2-authored.json`.
- Additional focused trusted finish run after rejecting root-alias symlinks: 19 passed, 0 failed; `/tmp/followups-epoch2-root-containment.json`.
- Broader existing integration/finish/configuration/suite/run/completion suites: 938 passed, 1 failed; `/tmp/followups-epoch2-relevant.json`.
- Build, typecheck and full format:check passed. Full lint initially found a control-character regex and unnecessary regex escape; both were corrected by literal-character/code-point validation before the new conflict. Final lint collection is recorded separately below.
- New conflict `c-9f4cb8bdfe44`, SPEC_TEST_CONFLICT, `deferred-harness-findings#AC-3`, test `integrations/specsmd/src/git/config/project-config.test.ts::memory-bank/git.yaml > git-config-schema AC-5 the file exists with every key and schema aidlc-git/v1`. Its exact top-level project configuration key set excludes suite, contradicting the approved required versioned policy declaration. Supported conflict command exited 0 and set awaiting-human. Production changes stopped immediately; no assertion was changed or circumvented.

No green gate, skip, threshold change, new dependency or repository commit was performed by this role.

Final full lint collection after epoch 2 corrections: passed, exit 0 (`/tmp/followups-epoch2-lint.log`).

## Lock epoch 3 and final implementation state

Conflict c-9f4cb8bdfe44 was resolved through a separate supported test amendment admitting the approved suite declaration in the exact project-schema oracle while retaining the original 13 keys. Lock epoch 3 passed with 674 files, amendment true and no warnings; the phase returned to implementing in round 0. The original 98 authored tests remain unchanged. A final source review corrected recovery evidence reuse: only an ordinary request may reuse a passing result; an explicit skip request always records skipped evidence. No skip was invoked outside hermetic test fixtures.

Current conflicts: none pending. Earlier awaiting-human statements describe historical checkpoints only. The completed production scope comprises the ten TypeScript files listed above, the completion overlay and the versioned project trust configuration. The two new suite helper files are included in that count. The developer decision document is supporting stage evidence maintained separately; no upstream vendored target or patch provenance changed.

Final epoch 3 checks: build, typecheck, full format:check and git diff --check passed. Relevant regression tests and full lint passed, as recorded below. The green gate remains owned by the coordinator and has not been run by this role.

### Final epoch 3 verification results

- Relevant integration, finish, configuration, suite, run and completion suites: 942 passed, 0 failed; `/tmp/followups-epoch3-relevant.json`. This includes all 98 authored tests and the approved project-schema amendment cases.
- After the final explicit-skip recovery correction, affected integration and suite regressions: 156 passed, 0 failed; `/tmp/followups-epoch3-recovery-final.json`.
- Build and typecheck passed again after that correction. Full format:check and git diff --check passed.
- Full lint passed again after the recovery correction, exit 0; `/tmp/followups-epoch3-final-lint.log`.
- Both conflicts are resolved; no scope, policy, runtime-denial or test-lock issue remains. No gate green command, real suite skip, repository commit or new dependency was introduced.

### Final production file inventory

- `.specsmd/aidlc/templates/construction/bolt-types/tdd-verified-construction-bolt.md`
- `integrations/specsmd/src/gate/loop/commands-output.ts`
- `integrations/specsmd/src/git/commands/finish.ts`
- `integrations/specsmd/src/git/commands/integrate.ts`
- `integrations/specsmd/src/git/config/config.ts`
- `integrations/specsmd/src/git/suite/content-boundary.ts` (new)
- `integrations/specsmd/src/git/suite/dispatch-boundary.ts` (new)
- `integrations/specsmd/src/git/suite/topic-suite.ts`
- `integrations/specsmd/src/run/launch.ts`
- `integrations/specsmd/src/run/profile.ts`
- `integrations/specsmd/src/run/start.ts`
- `memory-bank/git.yaml`

Implementation is ready for the coordinator's green gate. This role changed only these production files and these implementation notes; test/support/configuration-test amendments and decision metadata were maintained separately through the supported workflow.
