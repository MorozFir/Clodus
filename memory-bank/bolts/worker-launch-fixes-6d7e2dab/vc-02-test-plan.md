---
stage: test
bolt: worker-launch-fixes-6d7e2dab
created: 2026-11-06T20:20:00Z
---

# Test Plan - worker-launch

## Summary

Four test files, 19 tests, 2 of them property tests (fast-check). Three existing files gain one or two `describe`
blocks each (`launch.test.ts`, `profile.test.ts`, `start.test.ts`); the dependency install has its own new file
`start-install.test.ts` next to its module. Every test name starts with the criterion reference. Families of cases
are case tables iterated inside one test (binaries, terminal handles, commands, backends, `npm` failure kinds), so
the test ids stay static.

Profile rules are judged with `bashRuleMatches` of the worker hook (`src/hook/worker-profile.ts`), the matcher that
models the rule semantics of the client: "allowed" means an allow rule matches and no deny rule does. Profiles are
built directly in an empty temporary root (no verification config) and, for each story, once through
`aidlc-run start` on the run fixture, reading the written `permissions.json`.

`npm` never runs for real: the start tests wrap the fake process runner of `test-helpers.ts` with a recorder that
answers every `npm` call (success, exit 1 with an `npm ERR!` text, or a spawn failure `ENOENT`) and records argv,
working directory and position among all calls. The isolated worktree gets its `package-lock.json` from a commit on
the topic branch of the fixture, so the real in-process `aidlc-git bolt start --isolated` creates it.

Stubs: the two new modules of `stub_files`. Criteria that need new behaviour of existing code (`OrcaLaunch.wait`,
`textOf`, profile rules, `runStart`/`runResume`, the skill and its patch) fail by assertion against the current code.

## Tests

- `integrations/specsmd/src/run/launch.test.ts` - `buildOrcaLaunch` returns `wait` = `<binary> terminal wait
  --terminal {terminal} --for tui-idle ...` for several binaries, with exactly one positive `--timeout-ms`;
  `waitTimeoutMessage` names the terminal and the timeout (worker-launch-waits-ready AC-1, AC-2).
- `integrations/specsmd/src/run/start.test.ts` - an Orca start returns `launch.wait` and runs no Orca command itself;
  the printed text of a dry run has one `wait:` line equal to the JSON of `launch.wait`, after `prepare:` and before
  `launch:`; the `orca` item of step 7 of the applied `bolt-start.md` runs `launch.wait` after `launch.prepare` and
  before `launch.argv`, names the timeout and stops, and `third_party/specsmd/patches/worker-launch-ready.patch`
  changes `bolt-start.md` with an added line naming `launch.wait` (worker-launch-waits-ready AC-1, AC-3).
- `integrations/specsmd/src/run/profile.test.ts` - bare `orca orchestration ...` and `<resolved binary>
  orchestration ...` allowed for `orca-ide`, `orca-dev` and a path binary, directly and through a start with
  `ORCA_DEV_REPO_ROOT`; `orca` alone, other subcommands and `orchestrationx` not allowed (worker-reads-orca-messages
  AC-1, AC-2); `date`, `echo`, `which` allowed with and without arguments; `node
  .specsmd/aidlc/scripts/bolt-complete.cjs <bolt>` allowed, and `node` alone, inline code, other scripts, the script
  without the bolt id or with another bolt id not allowed, directly and through an Orca start (worker-profile-basics
  AC-1, AC-2).
- `integrations/specsmd/src/run/start-install.test.ts` - `installDependencies` runs one `npm ci` in a worktree with a
  `package-lock.json` and turns a failing `npm ci` (exit 1 or spawn failure) into a `RunRefusedError` (exit 3) naming
  `npm ci`; an isolated start (orca and subagent) runs one `npm ci` in the bolt worktree after `aidlc-git bolt start`
  and returns its result; a failing `npm ci` exits 3 naming `npm ci` and leaves no brief, profile or run entry; a
  resume with `node_modules` present starts no install beyond the one of the start (worker-worktree-dependencies
  AC-1..AC-3).

## Stubs

- `integrations/specsmd/src/run/launch-wait.ts` - `waitTimeoutMessage(terminal: string): string`; throws
  `NotImplementedError` (from `./scheduler/errors.js`).
- `integrations/specsmd/src/run/start-install.ts` - `installDependencies(worktree: string, exec: RunExec):
  Promise<void>`; rejects with `NotImplementedError`.

## Traceability

The gates read exactly one fenced block with the info string `yaml aidlc-traceability` from this file, so keep a
single block and keep its keys unchanged. Test ids are `<file>::<full test name>`: the vitest full name joins the
describe and test titles with ` > `; Go uses `TestName/subtest`. Every criterion from `vc-01-plan.md` appears under
`criteria` with either `tests` or a `manual` reason. `criteria` stays a flat map keyed by criterion reference however
many criteria the bolt has; it is not split or paginated. Write `properties: []` when there are no property tests and
`extensions: {}` until the verify loop adds entries.

```yaml aidlc-traceability
schema: aidlc-traceability/v1
criteria:
  "worker-launch-waits-ready#AC-1":
    tests:
      - "integrations/specsmd/src/run/launch.test.ts::buildOrcaLaunch readiness wait > worker-launch-waits-ready#AC-1 wait is terminal wait --terminal {terminal} --for tui-idle of the same binary"
      - "integrations/specsmd/src/run/start.test.ts::aidlc-run start readiness wait of the Orca launch > worker-launch-waits-ready#AC-1 an orca start returns launch.wait, the tui-idle wait of the terminal of prepare with the same binary"
      - "integrations/specsmd/src/run/start.test.ts::aidlc-run start readiness wait of the Orca launch > worker-launch-waits-ready#AC-1 the bolt-start skill runs the wait between prepare and argv and stops on its timeout"
  "worker-launch-waits-ready#AC-2":
    tests:
      - "integrations/specsmd/src/run/launch.test.ts::buildOrcaLaunch readiness wait > worker-launch-waits-ready#AC-2 the wait argv carries a positive --timeout-ms so a wait cannot hang"
      - "integrations/specsmd/src/run/launch.test.ts::buildOrcaLaunch readiness wait > worker-launch-waits-ready#AC-2 the timeout message names the terminal"
  "worker-launch-waits-ready#AC-3":
    tests:
      - "integrations/specsmd/src/run/start.test.ts::aidlc-run start readiness wait of the Orca launch > worker-launch-waits-ready#AC-3 the printed launch steps list prepare, wait and launch in this order"
  "worker-reads-orca-messages#AC-1":
    tests:
      - "integrations/specsmd/src/run/profile.test.ts::worker profile: Orca messages > worker-reads-orca-messages#AC-1 allows orca orchestration bare and with the resolved binary"
      - "integrations/specsmd/src/run/profile.test.ts::worker profile: Orca messages > worker-reads-orca-messages#AC-1 an orca start with a development Orca writes a profile that allows orca orchestration bare and as orca-dev"
  "worker-reads-orca-messages#AC-2":
    tests:
      - "integrations/specsmd/src/run/profile.test.ts::worker profile: Orca messages > worker-reads-orca-messages#AC-2 orca alone and other orca commands are not allowed"
      - "integrations/specsmd/src/run/profile.test.ts::worker profile: Orca messages > worker-reads-orca-messages#AC-2 property: no allow rule matches an orca subcommand other than orchestration"
  "worker-worktree-dependencies#AC-1":
    tests:
      - "integrations/specsmd/src/run/start-install.test.ts::installDependencies > worker-worktree-dependencies#AC-1 runs npm ci once in a worktree with a package-lock.json"
      - "integrations/specsmd/src/run/start-install.test.ts::aidlc-run start dependency install > worker-worktree-dependencies#AC-1 an isolated start runs npm ci in the bolt worktree after aidlc-git bolt start and before the launch result"
  "worker-worktree-dependencies#AC-2":
    tests:
      - "integrations/specsmd/src/run/start-install.test.ts::installDependencies > worker-worktree-dependencies#AC-2 a failing npm ci is a refusal that names npm ci"
      - "integrations/specsmd/src/run/start-install.test.ts::aidlc-run start dependency install > worker-worktree-dependencies#AC-2 a failing npm ci refuses the start naming npm ci and rolls back the brief, the profile and the run"
  "worker-worktree-dependencies#AC-3":
    tests:
      - "integrations/specsmd/src/run/start-install.test.ts::aidlc-run start dependency install > worker-worktree-dependencies#AC-3 a resume with node_modules present starts no new install"
  "worker-profile-basics#AC-1":
    tests:
      - "integrations/specsmd/src/run/profile.test.ts::worker profile: plain commands of the bolt type > worker-profile-basics#AC-1 allows date, echo and which"
      - "integrations/specsmd/src/run/profile.test.ts::worker profile: plain commands of the bolt type > worker-profile-basics#AC-1 worker-profile-basics#AC-2 an orca start writes a profile that allows date, echo, which and the completion script of the started bolt"
  "worker-profile-basics#AC-2":
    tests:
      - "integrations/specsmd/src/run/profile.test.ts::worker profile: plain commands of the bolt type > worker-profile-basics#AC-2 allows the completion script of the bolt with node and no other node command"
      - "integrations/specsmd/src/run/profile.test.ts::worker profile: plain commands of the bolt type > worker-profile-basics#AC-2 property: no allow rule matches a node script other than the completion script of the bolt"
      - "integrations/specsmd/src/run/profile.test.ts::worker profile: plain commands of the bolt type > worker-profile-basics#AC-1 worker-profile-basics#AC-2 an orca start writes a profile that allows date, echo, which and the completion script of the started bolt"
properties:
  - { ref: "worker-reads-orca-messages#AC-2", test: "integrations/specsmd/src/run/profile.test.ts::worker profile: Orca messages > worker-reads-orca-messages#AC-2 property: no allow rule matches an orca subcommand other than orchestration" }
  - { ref: "worker-profile-basics#AC-2", test: "integrations/specsmd/src/run/profile.test.ts::worker profile: plain commands of the bolt type > worker-profile-basics#AC-2 property: no allow rule matches a node script other than the completion script of the bolt" }
extensions: {}
```

## Properties

- `worker-reads-orca-messages#AC-2`: For any `orca` subcommand other than `orchestration`, the profile SHALL contain
  no allow rule that matches it - `integrations/specsmd/src/run/profile.test.ts::worker profile: Orca messages >
  worker-reads-orca-messages#AC-2 property: no allow rule matches an orca subcommand other than orchestration`;
  generator: program bare `orca` or one of the resolved binaries `orca-ide`, `orca-dev`, `/opt/orca/bin/orca-ide`;
  subcommand from known Orca words and near misses (`orchestrate`, `orchestrations`) or any `[a-z][a-z-]{0,14}` word
  except `orchestration`; zero to three argument words. Each case also checks that `orchestration` with the same
  arguments is allowed, so the boundary is the subcommand and not a blanket denial of Orca.
- `worker-profile-basics#AC-2`: For any `node` script path other than the completion script of the bolt, the profile
  SHALL contain no allow rule that matches it - `integrations/specsmd/src/run/profile.test.ts::worker profile: plain
  commands of the bolt type > worker-profile-basics#AC-2 property: no allow rule matches a node script other than the
  completion script of the bolt`; generator: `node <dirs>/<file>.{js,cjs,mjs,ts} [args]` with up to three directory
  segments, or `node .specsmd/aidlc/scripts/bolt-complete.cjs <other bolt id>`; the allowed command itself and its
  forms with extra arguments are filtered out. Each case also checks that the completion script of the bolt is
  allowed.

## Manual Criteria

- none

## Extensions

- none
