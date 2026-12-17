---
stage: plan
bolt: worker-launch-fixes-6d7e2dab
created: 2026-11-06T17:30:00Z
---

# Plan - worker-launch

## Objective

Make `aidlc-run start` deliver a working Orca worker: the task is sent only to a ready agent, `orca orchestration` and
the plain commands of the bolt type are allowed by the profile, and dependencies are installed in an isolated bolt
worktree. Covers the stories worker-launch-waits-ready, worker-reads-orca-messages, worker-worktree-dependencies and
worker-profile-basics (FR-17).

## Criteria

### worker-launch-waits-ready

- `worker-launch-waits-ready#AC-1`: **Given** an agent that is still starting or updating, **When** the launch runs, **Then** the task is sent after `orca terminal wait --for tui-idle` succeeds
- `worker-launch-waits-ready#AC-2`: **Given** the wait times out, **When** the launch runs, **Then** it fails with a message that names the terminal
- `worker-launch-waits-ready#AC-3`: **Given** the launch steps of `aidlc-run start`, **When** they are printed, **Then** the wait step is between `prepare` and `argv`
- Edge cases: `none`

### worker-reads-orca-messages

- `worker-reads-orca-messages#AC-1`: **Given** a generated profile, **When** it is read, **Then** it allows `orca orchestration` and the resolved binary
- `worker-reads-orca-messages#AC-2`: **Given** a generated profile, **When** it is read, **Then** every other `orca` command stays denied
- Edge cases: `none`

### worker-worktree-dependencies

- `worker-worktree-dependencies#AC-1`: **Given** an isolated bolt worktree with a `package-lock.json`, **When** `aidlc-run start` runs, **Then** `npm ci` runs in it before the launch
- `worker-worktree-dependencies#AC-2`: **Given** `npm ci` fails, **When** `aidlc-run start` runs, **Then** the start is refused and names the command
- `worker-worktree-dependencies#AC-3`: **Given** a resumed run with installed dependencies, **When** `--resume` runs, **Then** no new install starts
- Edge cases: `none`

### worker-profile-basics

- `worker-profile-basics#AC-1`: **Given** a generated profile, **When** it is read, **Then** it allows `date`, `echo` and `which`
- `worker-profile-basics#AC-2`: **Given** a generated profile, **When** it is read, **Then** it allows running the completion script of the bolt with `node`, and no other `node` command
- Edge cases: `none`

## Scope

Profile: `ts`

- `production_globs`: `integrations/specsmd/src/**/*.ts` (profile default); the bolt touches `src/run/launch*.ts`, `src/run/profile.ts`, `src/run/start*.ts`
- `test_globs`: profile defaults (`integrations/specsmd/**/*.test.ts`, `testdata/**`, `test-helpers.*`, `test/**`, `vitest.config.*`)
- `stub_files`: `integrations/specsmd/src/run/launch-wait.ts`, `integrations/specsmd/src/run/start-install.ts` (new modules; both match `owned_paths`)
- Public interfaces touched:
  - `buildOrcaLaunch` / `OrcaLaunch`: new `wait` argv between `prepare` and `argv`; `textOf` of `aidlc-run start` prints it.
  - `launch-wait.ts`: `waitTimeoutMessage(terminal)` text of the failure naming the terminal.
  - `buildPermissionProfile`: allow rules for `orca orchestration`, `date`, `echo`, `which`, `node <bolt-complete.cjs> <bolt>`.
  - `start-install.ts`: `installDependencies(worktree, exec)` runs `npm ci` when `package-lock.json` exists; a failure is a `RunRefusedError` naming `npm ci`; called by `runStart` after `aidlc-git bolt start --isolated` and before the files are written; `runResume` installs only when `node_modules` is missing.
  - Skill `bolt-start` step 7 (patch `third_party/specsmd/patches/worker-launch-ready.patch`): run the wait step between `prepare` and `argv`, stop on timeout.

## Planned Traceability

| Criterion | Planned tests | Notes |
|-----------|---------------|-------|
| `worker-launch-waits-ready#AC-1` | launch.test.ts :: wait is `terminal wait --terminal {terminal} --for tui-idle` of the same binary | argv shape; the coordinator runs it, the skill patch orders it before `argv` |
| `worker-launch-waits-ready#AC-2` | launch.test.ts :: the timeout message names the terminal; the wait argv carries a timeout | `waitTimeoutMessage` |
| `worker-launch-waits-ready#AC-3` | start.test.ts :: printed text lists prepare, wait, launch in this order; result `launch.wait` present | text and JSON result |
| `worker-launch-waits-ready#AC-1` (skill) | start.test.ts :: bolt-start patch text puts the wait step before the `argv` run | reads the patch file |
| `worker-reads-orca-messages#AC-1` | profile.test.ts :: allows `orca orchestration` bare and with the resolved binary | |
| `worker-reads-orca-messages#AC-2` | profile.test.ts :: no allow rule matches another `orca` command | |
| `worker-worktree-dependencies#AC-1` | start.test.ts :: isolated start runs `npm ci` in the worktree before the launch result | injected exec |
| `worker-worktree-dependencies#AC-2` | start.test.ts :: failing `npm ci` refuses the start naming `npm ci` | exit 3, rollback |
| `worker-worktree-dependencies#AC-3` | start.test.ts :: resume with `node_modules` present starts no install | |
| `worker-profile-basics#AC-1` | profile.test.ts :: allows `date`, `echo`, `which` | |
| `worker-profile-basics#AC-2` | profile.test.ts :: allows `node` completion script only | |

## Properties

- `worker-reads-orca-messages#AC-2`: For any `orca` subcommand other than `orchestration`, the profile SHALL contain no allow rule that matches it.
- `worker-profile-basics#AC-2`: For any `node` script path other than the completion script of the bolt, the profile SHALL contain no allow rule that matches it.

## Security Surface

- Entry points: `aidlc-run start` options and `bolt.md` fields (`owned_paths`, bolt id) feeding the profile; `package-lock.json` of the worktree.
- Trust boundaries: the permission profile is the boundary of a worker; `npm ci` runs package install scripts from the lockfile of the topic branch tip (no code of an unfinished bolt, per the story note).
- Sinks: `permissions.json` (allow rules), process execution of `npm ci`, `orca terminal wait`.
- Rules stay deny by default: only named commands are added; `echo` and `date` allow arbitrary arguments (accepted, redirects are governed by the write rules of the client); the `node` rule names the script path with the bolt id.

## Loop Settings

- Review: one review round after the green gate, at the end of the bolt (`loop.rule_version` 2 of the snapshot)
- `max_fix_passes`: 1 (project default kept)
- Justification: eleven criteria over three small modules; risk is the profile (security) and a public launch interface, covered by one fix pass.

## Loop Overrides

| Key | Value | Reason |
|-----|-------|--------|
| `stub_files` | `launch-wait.ts`, `start-install.ts` | new modules the tests compile against |

## Prior Decisions

`memory-bank/standards/decision-index.md` does not exist: none.
