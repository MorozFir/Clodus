---
intent: harness-guards-6d7e2dab
phase: inception
status: complete
created: 2026-11-06T15:24:57.000Z
updated: 2026-11-06T20:18:18.000Z
git:
  schema: aidlc-git-state/v2
  topic_branch: feature/ecc-adoption
  target_branch: dev
  topic_worktree: /home/morozfir/orca/workspaces/Clodus/dev
autonomy: assisted
---

# Requirements: harness-guards-6d7e2dab

## Intent Overview

**Type**: Enhancement (brown-field). Closes gaps of the agent harness found while evaluating
`affaan-m/ECC` at commit `b38be6a7f6350964d59328b52f0624e1d1d552d1`: write tools of MCP servers are not gated, the
combined result of parallel bolts is never tested before the MR, commits are not scanned for secrets, unattended
bolts have no spending limit, and a checkpoint approval is not bound to the content that was reviewed.

Scope is the first intent of the adoption program recorded in `inception-log.md`. It runs on the topic branch
`feature/ecc-adoption`. Codex enforcement, verifier roles, MR review, the researcher and memory belong to later intents.

## Business Goals

| Goal | Success Metric | Priority |
|------|----------------|----------|
| An agent cannot change an external system through an MCP tool without a human | Every unlisted MCP tool call is denied in every permission mode | Must |
| The topic branch stays green after each integration | No integrated bolt leaves a failing suite on the topic branch | Must |
| Secrets do not reach a commit | A staged known secret shape is refused before the commit exists | Must |
| Unattended spending is visible | A bolt over its threshold produces a warning and an event | Should |
| An approval refers to what was reviewed | A checkpoint on changed content is refused | Should |

---

## Functional Requirements

### FR-1: MCP tool policy
- **Description**: A versioned file `memory-bank/mcp-policy.yaml` (schema `aidlc-mcp-policy/v1`) lists the MCP tools that only read. Every tool that is not listed counts as a write tool.
- **Acceptance Criteria**:
  - Entries are full tool names or patterns over `mcp__<server>__<tool>`, including the scoped forms `mcp__plugin_<plugin>_<server>__<tool>` and `mcp__claude_ai_<server>__<tool>`.
  - A missing, unreadable or invalid file makes every MCP tool a write tool, and the denial names the file and the error.
  - The shipped file lists the read tools of the `clodus` research server and excludes `research_save_report`.
  - The file is validated by a JSON schema in `integrations/specsmd/src/schema/`.
- **Priority**: Must

### FR-2: Enforcement of MCP writes
- **Description**: `aidlc-hook pre-tool-use` receives every MCP call through a matcher `^mcp__` in `.claude/settings.json` and denies a call to a write tool.
- **Acceptance Criteria**:
  - A listed tool gets no decision, so the normal permission flow applies.
  - An unlisted tool gets `permissionDecision: "deny"` with a reason that names the tool, in the main session, in subagents and in workers, in every permission mode including `bypassPermissions` and `dontAsk`.
  - The hook never returns `ask` for an MCP tool. Basis: `deny` is documented for every mode (https://code.claude.com/docs/en/hooks-guide); `ask` under `bypassPermissions` is undocumented with conflicting reports (anthropics/claude-code issues 77212 and 37420), and on Codex it fails open (https://learn.chatgpt.com/docs/hooks).
  - An unhandled error of the rule produces a deny, not an open call.
  - A manual check in a `--dangerously-skip-permissions` session is recorded as evidence.
- **Priority**: Must

### FR-3: One-shot grant by a human
- **Description**: A human allows one denied write call with a command run from the terminal. This is the only way past FR-2.
- **Acceptance Criteria**:
  - `aidlc-run mcp grant --tool <name>` records a grant in a git-ignored file; the hook refuses this command from an agent, in the same way as raising the autonomy level, so it runs through the `!` prefix.
  - A grant allows exactly one call of the named tool in the main session, then it is consumed. It expires after 15 minutes.
  - A grant never applies to a worker or a subagent.
  - Each grant and its use are appended to the event log with tool, developer and time.
  - The denial text of FR-2 prints the exact command.
- **Priority**: Must

### FR-4: Suite after each integration
- **Description**: `aidlc-git integrate` runs the project suite on the merge commit before it removes the bolt worktree and branch.
- **Acceptance Criteria**:
  - The suite is a list of argument arrays in project configuration; the default is `make check` and `npm run check`, and it covers the module `bench/search`, which `go test ./...` at the root does not reach.
  - When the suite fails, the topic branch returns to the pre-merge commit, the bolt worktree and branch stay, and the command exits non-zero and names the failed command.
  - The run takes the shared test-run lock and uses the timeout of `memory-bank/verification.yaml`.
  - The suite result is recorded with the commit it ran on.
  - `--skip-suite --reason <text>` is human-only and recorded.
- **Priority**: Must

### FR-5: Suite before the MR
- **Description**: `aidlc-git intent finish` refuses when no passing suite result exists for the tip of the topic branch.
- **Acceptance Criteria**:
  - A tip with a passing recorded result finishes without a new run.
  - A tip without one runs the suite, and a failure refuses the finish and names the command.
  - A commit made after the recorded result invalidates it.
- **Priority**: Must

### FR-6: Secret scan of commits
- **Description**: The `pre-commit` hook scans the added lines of the staged diff.
- **Acceptance Criteria**:
  - The rule set of `internal/research/guard/secrets.go` always runs. Go and TypeScript use one rule source, proved by a shared fixture test.
  - When `gitleaks` of the pinned version is on `PATH`, it runs as well; when it is absent or of another version, the hook prints one notice and the own rules still decide.
  - A match refuses the commit and prints file, line and rule id, never the value.
  - Paths of intentional samples, such as `internal/research/secretsamples`, are excluded through a reviewed allow-list file.
- **Priority**: Must

### FR-7: Cost warning per bolt
- **Description**: `aidlc-run` compares the run records of a bolt with a threshold and warns when it is crossed. Nothing stops.
- **Acceptance Criteria**:
  - The threshold `cost.warn_usd_per_bolt` lives in `memory-bank/execution.yaml`, default 20.
  - Crossing it writes one event per bolt and prints a warning in `aidlc-run status`, and in the Orca notification when the bolt runs on Orca.
  - A run with an unknown price is reported as unknown cost, never as zero.
  - The report states that subscription usage is a notional amount.
- **Priority**: Should

### FR-8: Cache metrics in the cost report
- **Description**: `aidlc-models report` shows the token hit rate of the prompt cache and splits cache writes by TTL where the run records hold it.
- **Acceptance Criteria**:
  - The report prints the hit rate per model and per stage.
  - A record without a TTL split is shown as unknown, and the fixed factor 1.25 applies only to it.
- **Priority**: Could

### FR-9: Approval bound to reviewed content
- **Description**: An approval records a SHA-256 of the content that was presented, and is refused when the content changed.
- **Acceptance Criteria**:
  - `aidlc-gate checkpoint` stores the digest of the reviewed tree or artifact with `approved_by`.
  - A question of `aidlc-run` that names an artifact stores its digest, and `aidlc-run answer` refuses a stale digest with a message that names the artifact.
  - State files without a digest stay valid.
- **Priority**: Should

### FR-10: Protection of linter and type-check configuration
- **Description**: A role run cannot weaken a check to make it pass.
- **Acceptance Criteria**:
  - A worker or role run is denied writes to `.golangci.yml`, ESLint configuration and `tsconfig*.json`, unless the bolt lists the path in its owned paths. `vitest.config.*` stays under the test lock.
  - `aidlc-git intent finish` lists such changes of the topic branch in the MR description.
- **Priority**: Should

### FR-11: Invisible Unicode scan
- **Description**: The `pre-commit` hook refuses bidirectional controls and zero-width characters in added lines of files that enter agent context.
- **Acceptance Criteria**:
  - Scope: `.claude/`, `.codex/`, `.specsmd/`, `agents/`, `memory-bank/standards/`, `CLAUDE.md`.
  - The refusal prints file, line and code point.
  - Cyrillic and ordinary Unicode text pass.
- **Priority**: Should

### FR-12: Personal path scan
- **Description**: The `pre-commit` hook refuses personal absolute paths in added lines of public files.
- **Acceptance Criteria**:
  - Forms: `/home/<name>`, `/Users/<name>`, `C:\Users\<name>`; obvious placeholders pass.
  - Scope: `docs/`, `README*.md`, `.claude/`, `agents/`, `deploy/`, `scripts/`. `memory-bank/` is excluded because it records worktree paths.
- **Priority**: Should

### FR-13: Dependency audit
- **Description**: A `make audit` target runs a pinned `govulncheck` and `npm audit` for both Go modules and the npm workspace.
- **Acceptance Criteria**:
  - The target is separate from the suite of FR-4, because it needs network access.
  - Findings exit non-zero and print the advisory id.
- **Priority**: Should

### FR-14: MCP and image dependency review
- **Description**: A skill adapted from `mcp-dependency-review` statically classifies MCP package references and container images without running them.
- **Acceptance Criteria**:
  - The skill lives in `.claude/skills/` with the header required by `.claude/THIRD_PARTY_NOTICES.md`.
  - `deploy/compose.yaml` pins the SearXNG image by digest.
- **Priority**: Should

### FR-15: Third-party notices
- **Description**: `.claude/THIRD_PARTY_NOTICES.md` covers the adoption program.
- **Acceptance Criteria**:
  - The file records ECC at commit `b38be6a7f6350964d59328b52f0624e1d1d552d1` with its MIT terms and copyright line, and extends its scope beyond the verification loop.
  - `community` skills are listed as not adaptable until their upstream license is read.
- **Priority**: Must

### FR-16: Stale statements
- **Description**: Statements that no longer match the repository are corrected.
- **Acceptance Criteria**:
  - `docs/en/verification/configuration.md`, its `docs/ru` mirror and the comment in `memory-bank/verification.yaml` no longer say that `go.mod` is missing.
  - `memory-bank/standards/` no longer cites CI and mockery as existing, or states them as planned.
- **Priority**: Should

### FR-17: Reliable start of an Orca worker
- **Description**: A worker started by `aidlc-run start` receives its task, can read Orca messages, and has what its tests need. Added during construction after the first worker of the intent did not start.
- **Acceptance Criteria**:
  - The launch waits until the agent is ready before the task is sent, using `orca terminal wait --for tui-idle`; a timeout is reported, not ignored.
  - The permission profile allows `orca orchestration` in the bare form that Orca prints to a worker, next to the resolved binary.
  - `aidlc-run start` installs the dependencies of an isolated bolt worktree with `npm ci`; a failure refuses the start and names the command.
  - The profile allows `date`, `echo`, `which` and the completion script of the bolt, which the bolt type requires.
- **Priority**: Must

### FR-18: Hardening of the worker launch
- **Description**: Closes the four medium findings deferred at CP-C of `worker-launch-fixes-6d7e2dab` and two environment defects found while running it. Every later bolt of the intent waits for it (developer decision).
- **Acceptance Criteria**:
  - The profile allows the completion script only through an absolute path that a worker cannot replace (f-81713ada19c7).
  - A readiness timeout reaches the coordinator through a production code path, and a test proves that path (f-dba1dd449184); the wait fits the command timeout that the skill names (f-fd42c4e2ecd4).
  - `--resume` detects an interrupted install (f-716c2df254ad).
  - The green gate gives the same result inside a worker terminal and in the coordinator: test processes do not inherit `AIDLC_ROLE` and the worker settings.
  - The launcher tests pass under `umask 002`.
- **Priority**: Must

### FR-19: Hardening of the integration suite
- **Description**: Closes the findings deferred at CP-C of `integration-suite-run-6d7e2dab` and two defects of the flow found while running it. Every later bolt of the intent waits for it (developer decision).
- **Acceptance Criteria**:
  - An error in the suite step rolls the merge back like a failed suite, and a rerun of `aidlc-git integrate` runs the suite before it removes the bolt branch (f-261489640a0a).
  - `aidlc-git intent finish` records no pass from a worktree with uncommitted changes (f-03d691297283).
  - `integrate --continue` takes the suite commands from the topic branch before the merge, not from the merged bolt (f-a786e539796b).
  - `aidlc-gate fix-pass` accepts a confirmed high or critical finding of any category. Today it refused a confirmed high `partial-failure` finding.
  - `model-runs.jsonl` no longer conflicts when `aidlc-run finish` integrates a bolt.
- **Priority**: Must

### FR-20: Stable model discovery property test
- **Description**: `discover.test.ts` failed at random in a green gate and passed alone. The suite of FR-4 now rolls a merge back on any failure, so a random failure can reject an unrelated bolt. The test or the code must become deterministic (developer decision). Recorded earlier as a candidate id `__proto__` accepted on `dev`; the cause is confirmed in this bolt.
- **Acceptance Criteria**:
  - The failing input is identified and recorded in the bolt.
  - Candidate ids `__proto__`, `constructor` and `prototype` have one defined outcome, proved by example tests that do not depend on a random seed.
  - The property test passes 20 consecutive full runs of its file.
- **Priority**: Must

---

## Non-Functional Requirements

### Performance
| Requirement | Metric | Target |
|-------------|--------|--------|
| MCP rule overhead | Added time per MCP call, p95 | < 200 ms |
| Commit scans | Added time on a 500-line staged diff | < 2 s, without `gitleaks` |

### Security
| Requirement | Standard | Notes |
|-------------|----------|-------|
| Fail closed | Every error of an MCP rule ends in a deny | Applies to the policy file and the hook |
| No secret output | Scanners and events never print a matched value | FR-6, FR-3 |

### Reliability
| Requirement | Metric | Target |
|-------------|--------|--------|
| Topic branch state | Failed suite leaves no merge on the topic branch | Always, FR-4 |

### Compliance
| Requirement | Standard | Notes |
|-------------|----------|-------|
| Documentation | `CLAUDE.md` section 6 | `docs/en` and `docs/ru` updated in the topic branch |
| Comments | `CLAUDE.md` section 5 | Bilingual |

---

## Constraints

### Technical Constraints

**Project-wide standards**: Required standards will be loaded from memory-bank standards folder by Construction Agent.

**Intent-specific constraints**:
- `.specsmd/` is never edited in place; changes go through `third_party/specsmd/patches/`.
- Text adapted from ECC is taken from the pinned commit only.

### Business Constraints
- Push and MR creation stay with the developer.

---

## Assumptions

| Assumption | Risk if Invalid | Mitigation |
|------------|-----------------|------------|
| `deny` holds in `bypassPermissions`, as documented | MCP writes pass | Manual evidence in FR-2 |
| `make check` and `npm run check` fit the integration flow in time | Slow integration | Human-only skip in FR-4; measure in the first bolt |

## Accepted Limits

- An installed mod can override a PreToolUse block in a session without managed settings or a Team or Enterprise login (https://code.claude.com/docs/en/permissions). Documented, not prevented.
- Codex enforcement is out of scope here and moves to the verifier registry intent, when Codex joins the flow.
- Coverage test extension (story coverage-test-extension, bolt harness-followups-coverage-test-extension-6d7e2dab) is descoped on 2026-12-15 after the coverage threshold decision of 2026-12-08 (thresholds 0.2); the proposal stays in `memory-bank/proposals/coverage-test-extension.md`, the unfinished branch `bolt/harness-followups-coverage-test-extension-6d7e2dab` is not integrated.

---

## Open Questions

| Question | Owner | Due Date | Resolution |
|----------|-------|----------|------------|
| Duration of the suite on the development host | Construction | First bolt | Pending |
