---
unit: verification-gates
intent: verification-agents
phase: inception
status: complete
unit_type: cli
default_bolt_type: simple-construction-bolt
created: 2026-10-05T13:50:00.000Z
updated: 2026-10-08T18:04:21.000Z
---

# Unit Brief: verification-gates

## Purpose

Deterministic control of the verified bolt: findings ledger, red/green gates, test lock, loop phases and termination,
completion gate, and hook entrypoints that enforce role and phase rules (design sections 4, 6, 7, 8).

## Scope

### In Scope
- `aidlc-gate` commands of design 7.1 and exit codes of 7.3.
- Schemas `aidlc-findings/v1`, `aidlc-findings-ledger/v1`, `aidlc-verdict/v1`, `aidlc-test-lock/v1`,
  `aidlc-gate-report/v1`, `aidlc-loop-state/v1`, `aidlc-verification/v1`.
- Parsers: `go test -json`, vitest JSON, lcov, Go coverprofile, `git diff -U0`.
- `aidlc-hook pre-tool-use|subagent-stop|stop|session-start`.

### Out of Scope
- Role prompts (verifier-agents), `.claude/settings.json` wiring and `memory-bank/verification.yaml` content
  (verified-bolt-type).

---

## Assigned Requirements

| FR | Requirement | Priority |
|----|-------------|----------|
| FR-5 | Findings ledger with forward-only state machine | Must |
| FR-6 | Deterministic test gates | Must |
| FR-7 | Loop control and completion gate | Must |
| FR-8 | Hook enforcement entrypoints | Must |

---

## Domain Concepts

### Key Entities
| Entity | Description | Attributes |
|--------|-------------|------------|
| Finding | ledger record | id, fingerprint, group, status, verification, severity, confidence, load_bearing, history |
| VerifierReport | one role's round output | role, round, coverage, findings, unknowns |
| Verdict | refuter judgment | finding, lens, verdict, grounds, evidence |
| TestLock | locked test files | epoch, files (sha256, tests, assertions, skip markers), amendments |
| GateReport | red/green result | steps, classifications, coverage, reviewed_tree |
| LoopState | bolt loop state | phase, round, base_commit, config snapshot, counters, pending outputs |
| Conflict | SPEC_TEST_CONFLICT | test, criterion, reason, resolution |

### Key Operations
| Operation | Description | Inputs | Outputs |
|-----------|-------------|--------|---------|
| ingest | reports -> ledger | round outputs | ledger, triage candidates |
| tally | verdicts -> statuses | verdict files | ledger |
| decide | termination | ledger, state | done/fix/escalate |
| red / green | test gates | config, tree | gate report |
| lock | freeze tests | test globs | lock epoch |
| complete-check | completion gate | state, ledger, lock, tree | pass/fail |
| hook | enforce rules | hook JSON input | allow/deny/block |

---

## Story Summary

| Metric | Count |
|--------|-------|
| Total Stories | 31 |
| Must Have | 23 |
| Should Have | 8 |
| Could Have | 0 |

### Stories

| Story ID | Title | Priority | Status |
|----------|-------|----------|--------|
| findings-schema-validation | Validate role outputs | Must | Complete |
| fingerprint-and-dedup | Fingerprint, group, dedup | Must | Complete |
| ledger-state-machine | Forward-only ledger | Must | Complete |
| triage-vote-tally | Triage plan and vote tally | Must | Complete |
| review-findings-render | Render review-findings.md | Must | Complete |
| verification-config-profiles | Verification config and profiles | Must | Complete |
| red-gate-failure-classification | Red gate | Must | Complete |
| test-lock-and-tamper-check | Test lock and tamper check | Must | Complete |
| green-gate-changed-line-coverage | Green gate | Must | Complete |
| loop-state-and-phases | Loop state and phases | Must | Complete |
| decide-termination | Termination decision | Must | Complete |
| complete-check-gate | Completion gate | Must | Complete |
| spec-test-conflict-channel | SPEC_TEST_CONFLICT channel | Must | Complete |
| phase-write-guard-hook | Phase write guard | Must | Complete |
| bash-command-guard-hook | Bash guard | Must | Complete |
| verifier-output-stop-hook | Role output stop hook | Must | Complete |
| session-resume-context-hook | Resume context hook | Should | Complete |
| bash-redirect-write-operators | Redirect write operators in the Bash guard | Must | Complete |
| hook-root-anchoring | Hook root not movable by a nested repository | Must | Complete |
| test-command-profile-argv-match | Full argument match of profile test commands | Must | Complete |
| cd-tracking-unknown-cwd | `cd` options and unknown working directory | Must | Complete |
| shell-wrapper-options-unwrap | Shell wrapper options before `-c` | Should | Complete |
| diff-prefix-and-empty-parse-gate | Diff prefixes and unparsable diff in the green gate | Must | Complete |
| red-gate-plan-criteria-coverage | Red gate expects the plan criteria | Must | Complete |
| upgrade-state-validation | Upgrade state validation and containment | Must | Complete |
| sync-symlink-refusal | Sync refuses writes through symbolic links | Should | Complete |
| ingest-idempotent-retry | Idempotent ingest retry | Should | Complete |
| test-support-locked-globs | Test support files locked with the tests | Should | Complete |
| validate-bolt-before-lock | Bolt validated before the lock | Should | Complete |
| upgrade-source-dir-excludes-git | `.git` excluded from a directory source | Should | Complete |
| trusted-commands-documentation | Trust model of repository-supplied commands | Should | Complete |

---

## Dependencies

### Depends On
| Unit | Reason |
|------|--------|
| node-toolchain | shared modules, launchers |

### Depended By
| Unit | Reason |
|------|--------|
| verified-bolt-type | wiring and E2E use the CLIs |
| verifier-agents | calibration scores outputs through ingest/tally |

### External Dependencies
| System | Purpose | Risk |
|--------|---------|------|
| Claude Code hook protocol | hook input/output | Medium (protocol evolution) |
| go, vitest, golangci-lint, eslint | run by gates | Low |

---

## Technical Context

### Suggested Technology
TypeScript; hand-written validators matching published JSON Schemas; `fast-check` property tests.

### Integration Points
| Integration | Type | Protocol |
|-------------|------|----------|
| Claude Code hooks | process | stdin JSON / stdout JSON / exit code |
| toolchains | process | argument arrays, JSON reports |

### Data Storage
| Data | Type | Volume | Retention |
|------|------|--------|-----------|
| `memory-bank/bolts/<id>/verification/**` | JSON files in git | per bolt | permanent (audit) |

---

## Constraints

- Gate outputs are deterministic; JSON keys sorted, arrays in stable order.
- State files are written only by `aidlc-gate`, atomically, under `verification/.lock`.
- Ownership split: `src/gate/ledger/**` (ledger bolt), `src/gate/tests/**` (test-gates bolt), `src/gate/loop/**` +
  `src/bin/aidlc-gate.ts` (loop-control bolt), `src/hook/**` + `src/bin/aidlc-hook.ts` (hooks bolt).

---

## Success Criteria

### Functional
- [ ] Every command of design 7.1 implemented with documented exit codes.
- [ ] Every hook rule of design 6.3-6.5 covered by contract tests.

### Non-Functional
- [ ] Hook p95 < 300 ms; ledger commands < 2 s on 200 findings.

### Quality
- [ ] Code coverage > 80% for `src/gate`, `src/hook`
- [ ] All acceptance criteria met
- [ ] Code reviewed and approved

---

## Bolt Suggestions

| Bolt | Type | Stories | Objective |
|------|------|---------|-----------|
| verification-gates-ledger | simple-construction-bolt | findings-schema-validation, fingerprint-and-dedup, ledger-state-machine, triage-vote-tally, review-findings-render | Ledger library |
| verification-gates-test-gates | simple-construction-bolt | verification-config-profiles, red-gate-failure-classification, test-lock-and-tamper-check, green-gate-changed-line-coverage | Test gates library |
| verification-gates-loop-control | simple-construction-bolt | loop-state-and-phases, decide-termination, complete-check-gate, spec-test-conflict-channel | `aidlc-gate` CLI |
| verification-gates-hooks | simple-construction-bolt | phase-write-guard-hook, bash-command-guard-hook, verifier-output-stop-hook, session-resume-context-hook | `aidlc-hook` |
| verification-gates-review-fixes | simple-construction-bolt | bash-redirect-write-operators, hook-root-anchoring, test-command-profile-argv-match, cd-tracking-unknown-cwd, shell-wrapper-options-unwrap, diff-prefix-and-empty-parse-gate, red-gate-plan-criteria-coverage, upgrade-state-validation, sync-symlink-refusal, ingest-idempotent-retry, test-support-locked-globs, validate-bolt-before-lock, upgrade-source-dir-excludes-git, trusted-commands-documentation | Fixes of the final review, round 1 (appended in construction 2026-10-08) |

---

## Notes

The ledger and test-gates bolts expose library APIs only; the loop-control bolt owns `src/bin/aidlc-gate.ts` and wires
all commands, so the two library bolts can run in parallel.
