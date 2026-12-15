---
stage: plan
bolt: worker-launch-hardening-6d7e2dab
created: 2026-11-06T18:55:00Z
---

# Plan - worker-launch

## Objective

Close the deferred findings of `worker-launch-fixes-6d7e2dab` and the environment defects of the worker flow (FR-18):
the completion script allowed by an absolute path only, a readiness timeout reported by production code, an interrupted
install detected on resume, a green gate that does not inherit the worker environment, and launcher tests independent
of the umask. Stories: completion-rule-absolute-path, readiness-timeout-reported, resume-detects-partial-install,
green-gate-clean-environment, launcher-tests-umask.

## Criteria

### completion-rule-absolute-path

- `completion-rule-absolute-path#AC-1`: **Given** a generated profile, **When** it is read, **Then** the `node` rule names an absolute path outside the bolt worktree
- `completion-rule-absolute-path#AC-2`: **Given** a file a worker wrote at the relative path, **When** it runs `node` on it, **Then** the call is denied
- Edge cases: `none`

### readiness-timeout-reported

- `readiness-timeout-reported#AC-1`: **Given** `orca terminal wait` times out, **When** the launch runs through the production path, **Then** the failure names the terminal
- `readiness-timeout-reported#AC-2`: **Given** the skill text, **When** it is read, **Then** the wait timeout is below the command timeout it names
- Edge cases: `none`

### resume-detects-partial-install

- `resume-detects-partial-install#AC-1`: **Given** a worktree where `npm ci` was interrupted, **When** `aidlc-run start --resume` runs, **Then** the install runs again
- `resume-detects-partial-install#AC-2`: **Given** a finished install, **When** `--resume` runs, **Then** no new install starts
- Edge cases: `none`

### green-gate-clean-environment

- `green-gate-clean-environment#AC-1`: **Given** `AIDLC_ROLE=worker` and worker settings in the environment, **When** `aidlc-gate green` runs the tests, **Then** the test processes do not inherit them
- `green-gate-clean-environment#AC-2`: **Given** the same tree, **When** the gate runs in a worker and in the coordinator, **Then** the results match
- Edge cases: `none`

### launcher-tests-umask

- `launcher-tests-umask#AC-1`: **Given** a worktree created under `umask 002`, **When** the launcher tests run, **Then** they pass
- `launcher-tests-umask#AC-2`: **Given** a launcher without the executable bit, **When** the tests run, **Then** they fail
- Edge cases: `none`

## Scope

Profile: `ts`

- `production_globs`: `integrations/specsmd/src/**/*.ts`; non-code deliverable under `owned_paths`:
  `.specsmd/aidlc/skills/construction/bolt-start.md` and `third_party/specsmd/patches/**`, `third_party/specsmd/UPSTREAM.yaml`
  (skill patch, written outside the test loop)
- `test_globs`: `integrations/specsmd/**/*.test.ts`, `integrations/specsmd/testdata/**` (profile defaults)
- `stub_files`: none. No new module is created: the launch-wait runner goes into the existing
  `integrations/specsmd/src/run/launch.ts`, the gate test environment into the existing
  `integrations/specsmd/src/gate/tests/run-step.ts`; tests compile against existing modules and fail by assertion
  (a missing export is asserted with `typeof ... === "function"` before the call).
- Public interfaces touched: `buildPermissionProfile` (`run/profile.ts`, the `node` rule), `buildOrcaLaunch` and a new
  launch-wait runner (`run/launch.ts`, `run/launch-wait.ts`), `dependenciesInstalled` / `installDependencies`
  (`run/start-install.ts`, install marker, `--resume` in `run/start.ts`), the environment of test child processes
  (`gate/tests/run-step.ts`), skill text `bolt-start.md` (wait and command timeouts), file mode checks in the launcher
  tests.

## Planned Traceability

| Criterion | Planned tests | Notes |
|-----------|---------------|-------|
| `completion-rule-absolute-path#AC-1` | `integrations/specsmd/src/run/profile-completion-path.test.ts` :: profile completion rule names an absolute path outside the worktree | asserts the rule is `Bash(node <root>/.specsmd/aidlc/scripts/bolt-complete.cjs <bolt>:*)`, no relative form remains |
| `completion-rule-absolute-path#AC-2` | `integrations/specsmd/src/run/profile-completion-path.test.ts` :: relative script path is not allowed by the profile | no allow rule matches `node .specsmd/aidlc/scripts/bolt-complete.cjs <bolt>` nor a worktree-absolute path |
| `readiness-timeout-reported#AC-1` | `integrations/specsmd/src/run/launch-wait-run.test.ts` :: timed out wait fails naming the terminal and does not run worker-start | injected `exec` simulates the wait timeout; production runner of `prepare`, `wait`, `argv` |
| `readiness-timeout-reported#AC-2` | `integrations/specsmd/src/run/launch-wait-run.test.ts` :: skill text names a command timeout above the wait timeout | parses `.specsmd/aidlc/skills/construction/bolt-start.md` |
| `resume-detects-partial-install#AC-1` | `integrations/specsmd/src/run/start-install-marker.test.ts` :: interrupted install is detected and reinstalled on resume | `node_modules` present, marker absent |
| `resume-detects-partial-install#AC-2` | `integrations/specsmd/src/run/start-install-marker.test.ts` :: finished install does not reinstall on resume | marker written after a successful install |
| `green-gate-clean-environment#AC-1` | `integrations/specsmd/src/gate/tests/run-step-clean-env.test.ts` :: test child does not inherit worker variables | `AIDLC_ROLE`, `AIDLC_BACKEND`, `AIDLC_BOLT`, `AIDLC_COORDINATOR_ROOT` and the worker settings variables |
| `green-gate-clean-environment#AC-2` | `integrations/specsmd/src/gate/tests/run-step-clean-env.test.ts` :: results match with and without worker environment | same command, same output |
| `launcher-tests-umask#AC-1` | `integrations/specsmd/src/shared/launchers.test.ts` :: launcher is executable under umask 002 | existing file edited under test amendment of the lock (executable bit, not `0o755` exact) |
| `launcher-tests-umask#AC-2` | `integrations/specsmd/src/shared/launchers.test.ts` :: launcher without the executable bit fails the check | the check helper is exercised on a mode `0o644` file |

`launcher.test.ts` and `launchers.test.ts` are existing tests the bolt edits; the test author changes the `0o755`
assertions to the executable-bit check and adds the negative case.

## Properties

none

## Security Surface

- Entry points: the generated permission profile read by the client (`allow`/`deny` rules); `aidlc-run start`
  (`--resume`); `aidlc-gate green` test runs.
- Trust boundaries: the worker (untrusted, writes files in its worktree) versus the coordinator root (trusted script
  `bolt-complete.cjs`); the worker environment versus the test child processes of the gate.
- Sinks: `node <script>` execution allowed by the rule; `npm ci` execution; child process environment of test runs;
  the terminal started by `orca terminal create`.

## Loop Settings

- Review: one review round after the green gate, at the end of the bolt (`loop.rule_version` 2 of the snapshot)
- `max_fix_passes`: 1 (project default kept)
- Justification: five small stories (10 criteria) in the launch code and the gate runner; the security-relevant part
  (the `node` rule) is a one-line change covered by two tests.

## Loop Overrides

none

## Prior Decisions

Read `memory-bank/standards/decision-index.md`: not present in this repository (`memory-bank/standards/` holds
coding-standards, data-stack, system-architecture, tech-stack). Constraint taken from `coding-standards.md`: bilingual
comments, exit codes 3 for refusals (`RunRefusedError`), no agent mentions in code.
