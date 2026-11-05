---
intent: parallelisation-followups-93c27685
phase: inception
status: inception-complete
created: 2026-10-29T16:00:00Z
updated: 2026-10-30T15:30:00Z
git:
  schema: aidlc-git-state/v2
  topic_branch: fix/parallelisation-followups
  target_branch: dev
  topic_worktree: /home/morozfir/orca/workspaces/Clodus/fix-parallelisation-followups
autonomy: autonomous
---

# Requirements: parallelisation-followups-93c27685

## Intent Overview

**Type**: Bug fix / follow-up (brown-field). Closes the items left open by intent `parallelisation-44ef99e2` (PR #12):
the 93 review findings its bolts deferred (status `ACCEPTED`, last `accepted` event with detail `deferred` in
`memory-bank/bolts/<bolt>-44ef99e2/verification/findings.json`) and the defects the coordinator observed while running
it (gate deadlock, gate-side execution limits, merge request size, question events). It also makes the review of a
bolt happen only once, at its end, for every bolt (FR-11, developer decision 2026-10-30).

**Order**: FR-11 is implemented first; every other bolt of the intent depends on it. Until it is integrated, the bolts
of this intent run with `review: end-of-bolt` set in `bolt.md`.

The topic branch `fix/parallelisation-followups` is created from `feature/parallelisation` (PR #12), because the intent
uses the git model and the `aidlc-run` tooling of that branch. Units, stories and bolts are planned after PR #12 is
merged into `dev` and `aidlc-git sync` has merged `dev` into the topic branch.

### Settlement rule for listed findings

Every finding id listed below ends in exactly one of these states, recorded in the bolt that owns it:

- **fixed**: a repro test that failed before the change passes after it;
- **already closed**: a later bolt of `parallelisation-44ef99e2` closed it; the closing test is named;
- **accepted**: kept as a documented limit with a rationale (for guard findings: the refusal at tool level that covers
  it is named).

A finding is triaged against the code of the topic branch first, since several were deferred into later bolts of the
same intent (for example the gate-level refusal under `AIDLC_ROLE=worker` of `bolt-execution-runner`).

## Functional Requirements

### FR-1: `aidlc-run finish` never executes code of the bolt worktree
- **Description**: `finish` runs `.specsmd/aidlc/scripts/bolt-complete.cjs` with the bolt worktree as working
  directory; the script and the `aidlc-git` launcher resolve their root and dist from the git top level of that
  directory, so code the worker wrote on its bolt branch runs in the coordinator process, outside the worker permission
  profile. `AIDLC_GIT_BIN` pinned to the topic launcher does not help (the launcher still selects the dist of its
  working directory). The worker profile still allows `aidlc-run finish <own bolt>`, which now commits in the topic
  worktree. The same risk applies when the coordinator runs `bolt-complete.cjs` itself in a bolt worktree.
- **Findings**: bolt-execution-wiring f-ac284ea98ddf (high), f-b3e28a7427d3 (high), f-e76a97accaee (high),
  f-e86b10aa8711, f-2a457319418b, f-92c25d3edcb3, f-9e3f5ee8b893, f-37ab4b13a86e, f-268ad253bb4d.
- **Acceptance Criteria**: `finish` requires a bolt record already marked complete and never runs
  `bolt-complete.cjs`, a launcher, a dist file or any other executable from the bolt worktree (a test plants an
  executable marker in each such path of the bolt worktree and asserts it never runs); `finish` called under
  `AIDLC_ROLE=worker` is refused before any write; the completion commit of the bolt record is made in the bolt
  worktree by the worker or by the coordinator with tools of the topic worktree only; skills and docs describe the
  order "worker completes the record, coordinator finishes".
- **Priority**: Must

### FR-2: Run state and integration correctness of `aidlc-run`
- **Description**: defects of `start`/`finish`/run state left by the runner, scheduler and wiring bolts:
  `bolt_integration: pr` taken as a merge; any non-zero exit of `aidlc-git integrate` ends the run as finished; repeated
  run records on retry; integrated before the events commit; swallowed refusals of the events commit; concurrent starts
  admitted past the limit; parallel finishes not serialized in the topic worktree; raw errors instead of named causes;
  subagent workers without `AIDLC_BOLT`; run status `integrated` never written.
- **Findings**: bolt-execution-wiring f-73cc62097fa7, f-7465aeea0ea4, f-36c84f023cb4, f-3221f77da662, f-3525e85cfeae,
  f-597880414246, f-7392304439b9, f-7f705d4025a8, f-912a58adb5b4, f-fd0c90407ed0; bolt-execution-scheduler
  f-819d59671d8d; bolt-execution-runner f-c7caf78bc189, f-dc0c768f980c, f-e0c4032fb970, f-17db53f730a2,
  f-f2f5b5b7d843, f-45133c0a7644, f-9b6fc93ff9fd, f-e7b546d9ac1e, f-3650b45734e6, f-11faf237760d.
- **Acceptance Criteria**: every listed finding is settled by the settlement rule; admission and recording of a start
  happen under one lock (a test with two concurrent starts at the limit admits one); finishes of one topic worktree are
  serialized; a run that `integrate` did not merge stays active with the reason; a successful finish writes run status
  `integrated`.
- **Priority**: Must

### FR-3: Worker command guard and decision guard
- **Description**: bypasses of the worker read-only rule and of the decision guard: GNU sed labels end at `;`, so
  `sed -n "t;w /tmp/x"` passes the read-only rule; clustered short options (`sed -ni`) and long options of `git grep`
  pager; quoted `~`; Bash calls without `cwd`; zsh grouping parsed with a bash grammar; `xargs` long options, `coproc`,
  `trap`, `ssh` words and launcher forms hiding `aidlc-gate`; the coordinator root taken from a worker-writable tree;
  budget decisions read as procedural; a missing verification state answered by the plain table.
- **Findings**: bolt-execution-runner f-115e18bdad50 (high), f-4ab36757dfee (high), f-4e8995ec6956 (high),
  f-aee53529ba76, f-c06a0b819a9f, f-c24c91f82eba, f-4ad0e7623f09, f-a8792930b644, f-b1ed4a05d4be;
  human-interface-autonomy f-be8eb5d37d4d (high), f-03d51c139a11, f-11214ba1099d, f-42ff26b7e693, f-fac8eb31064e,
  f-fc28115d103a, f-819e6ee46a49, f-ece85859884b, f-638f7d3b23d8, f-6f53c0ef247d.
- **Acceptance Criteria**: every listed finding is settled by the settlement rule; a `sed` script containing a label
  or branch command followed by `;` and a writing or executing command is denied to a worker; a guard finding may be
  accepted only when a test shows that the tool-level refusal under `AIDLC_ROLE=worker` (or the worker permission
  profile) blocks the effect.
- **Priority**: Must

### FR-4: Question path through Orca
- **Description**: resume of a died Orca ask re-issues it with the timeout of the resume call (Orca rejects the retry
  key as `request_mismatch`); answers to escalation rows and free-text messages are never deliverable and `--redeliver`
  repeats replies; idle askers recorded as delivered; replayed batches without back-off; `--timeout-ms` beyond the
  timer range; questions of another intent imported into the current log; events committed without lock and branch
  check; `notify.command` validated only in `inbox`.
- **Findings**: human-interface-questions f-29f74920f98b, f-40e50d42c178, f-f689a887a0ae, f-5229fae8367a,
  f-d164e6b735a8, f-1449ca37aaf1, f-0ec3a11e7d08, f-edecbaeb2f26.
- **Acceptance Criteria**: every listed finding is settled by the settlement rule; a resumed ask reuses the stored
  timeout and is accepted by Orca with the stored retry key (recorded reply shape in the fake); an answer to an
  escalation reaches the worker terminal or is reported as not deliverable with the reason.
- **Priority**: Must

### FR-5: Execution limits enforced by the gate
- **Description**: `max_parallel_refuters` precedence of `memory-bank/execution.yaml` and the test-run lock with
  `--maxWorkers` exist only at library level (`resolveRefuters`, `withTestRunLock`); the gate does not use them
  (`execution-limits#AC-6`, `#AC-7`, `#EC-5` deferred by bolt-execution-scheduler). During `parallelisation-44ef99e2`
  the coordinator had to use an ad-hoc two-slot lock script to keep the host load bounded.
- **Acceptance Criteria**: the red, green, stability and coverage runs of `aidlc-gate` acquire the shared test-run lock
  and pass the configured worker limit; the gate configuration loader applies the precedence of `execution.yaml` and a
  bolt-level `verification.max_parallel_refuters`, printing the warning of `execution-limits#AC-6`; tests cover the
  three story criteria.
- **Priority**: Must

### FR-6: Verify loop deadlock and gate maintenance
- **Description**: the verify loop of bolt-execution-wiring stopped in `extending-tests` with no open finding after
  `decide` ran before the last disposition; the gate was aborted by human decision. Recurring pitfalls of the same run:
  `stub_files` missing at `aidlc-gate init` forces an abort and reinit; the coverage step failed with one unnamed test.
- **Acceptance Criteria**: a repro test reproduces the deadlock sequence and the loop either refuses `decide` while a
  disposition is pending or advances to the next phase when the last finding is settled; a gate command amends
  `verification.stub_files` of a running bolt before red without reinit; a failing coverage step names the failing test.
- **Priority**: Must (deadlock), Should (stub files, coverage report)

### FR-7: Effort resolution per model
- **Description**: effort support is decided from the client-wide effort map (union over models), not from the effort
  levels of the resolved model; the error row hides the replacement note; the orphan exemption check went stale.
- **Findings**: bolt-execution-effort f-b593735701bd, f-b618f51a0048, f-d26d01b64b6f.
- **Acceptance Criteria**: every listed finding is settled by the settlement rule; an effort unsupported by the resolved
  model is replaced by its nearest supported effort of that model with a note.
- **Priority**: Should

### FR-8: Git model residuals
- **Description**: residual defects of the new git model: untested integrate of isolated bolts, unmerged `bolt/<id>`
  branches ignored by finish checks, fail-closed scans that skip bolts of legacy unhashed intents, legacy branch name
  matching, unbounded integration history read, ENOTDIR on identifier-named files, refusal reasons that hide the real
  cause, the deciding record chosen by worktree order.
- **Findings**: git-model-branches f-0336f767e732, f-5e3d88dd1043, f-a57d6bff14e3, f-dd5044302d9f, f-f2956cc39b06;
  git-model-integration f-11e061bfe38e, f-1b791c22b805, f-a14bd50653ee, f-d8ec12211553; git-model-migration
  f-387cef3bfbf2, f-5a0a9008082e, f-65d4bb85df9a, f-b58c0af0edd0.
- **Acceptance Criteria**: every listed finding is settled by the settlement rule (several were deferred into
  git-model-integration and git-model-migration and are expected to be already closed).
- **Priority**: Should

### FR-9: Merge request text within the host limit
- **Description**: `aidlc-git intent finish` wrote a merge request text of 103 KB for `parallelisation-44ef99e2`;
  the GitHub limit of a pull request body is 65536 characters, so `gh pr create --body-file` failed and the body was
  condensed by hand (per-file lists replaced by counts per directory).
- **Acceptance Criteria**: when the generated body exceeds a configurable limit (default 65536 characters), the
  changes section lists modules with more than a threshold of files as counts per status and directory, and files of
  `memory-bank/` bolts and intents outside the finished intent as one summary line; the full per-file list stays in
  the merge request file; the result never exceeds the limit (property test over generated file lists).
- **Priority**: Must

### FR-10: Question metrics and metrics accuracy
- **Description**: the final report of `parallelisation-44ef99e2` could not measure question latency: no question
  events were recorded, and the reader expects fields in a `question` record while the writer emits `shown` and
  `answered` lines. Further deferred defects of `aidlc-metrics`: swallowed errors, local-time parsing, shallow clone
  refusal, branch attribution of merge subjects, unrounded durations, symlinked inputs, weak tests.
- **Findings**: process-metrics-baseline f-85351b7b6bff, f-0156446c7508, f-00f18a5680dc, f-09a23d053104,
  f-23bcb75a7b24, f-27940cb705f4, f-38597aae7e78, f-6aa814cb55d1, f-6cf6274b9123, f-78224eed6317, f-7933983ba3ca,
  f-81da41116a16, f-93ebe9161085, f-998c545aa170, f-aa5d534ab13b, f-bc3f94193f0a, f-cab94e13b1f0, f-d398ce67bae4,
  f-e447a073cf45, f-f69adb3519e6.
- **Acceptance Criteria**: every listed finding is settled by the settlement rule; questions asked and answered through
  `aidlc-run ask`/`inbox`/`answer` produce events that `aidlc-metrics intent` reads as question latency (end-to-end
  test from ask to report).
- **Priority**: Should

### FR-11: Review only at the end of the bolt, always
- **Description**: the review rule used for the last bolts of `parallelisation-44ef99e2` (developer decision
  2026-10-28) becomes the only behaviour of `tdd-verified-construction-bolt`. Today it is the opt-in `review: end-of-bolt`
  of `bolt.md`, the default is `review: per-round`, and `aidlc-gate` does not read the key: the rule is held only by
  instructions to workers.
  1. CP-A, CP-B, procedural conflicts and gate resumes inside the bolt are decided by recommendation and recorded
     without a question to the human or the coordinator, at every autonomy level, with the reason
     `review after bolt end`.
  2. Verification runs once, after the green gate of the implementation: one review round (security, functional,
     edge-case, refuters) is the final review. There are no fix rounds and no extra rounds or budget raises after it.
  3. Every finding is settled at CP-C as `accepted` (advisory) or `deferred` with follow-up text. A confirmed `high` or
     `critical` security finding and a load-bearing `ac-not-met` finding are listed at CP-C with a recommendation and
     decided by the human (or by the coordinator under the autonomy level); the decision `fix` runs one fix pass
     (repro test, implementation, green gate) followed by a re-check of the fixed findings only, not a new review round.
  4. CP-C is the only question of the bolt; spec-wrong conflicts, scope changes and abort are raised immediately.
- **Acceptance Criteria**: `aidlc-gate` enforces the rule without a `bolt.md` key: after the first review round
  `decide` goes to the report phase (or to the single fix pass of a CP-C `fix` decision) and refuses `resume --fix`,
  `--extra-round` and budget raises; `aidlc-gate checkpoint` for CP-A and CP-B accepts a recommendation record
  without a human approver at every autonomy level; the `review` key of `bolt.md` and the per-round mode are removed
  from the bolt type, the skills (`bolt-start`, `bolt-plan`, construction agent), the worker brief of `aidlc-run start`,
  `memory-bank/verification.yaml` (`loop.max_rounds`, `max_extra_rounds` replaced by the single-round settings) and the
  docs (`docs/en`, `docs/ru`); a running bolt initialised with the old loop keeps its snapshot and finishes under it;
  tests cover each point of the description.
- **Priority**: Must (first)

## Non-Functional Requirements

### Quality
| Requirement | Metric | Target |
|-------------|--------|--------|
| No regression | full test suite, typecheck, lint of `integrations/specsmd` | green |
| Findings settled | listed finding ids in a terminal state with evidence | 93 of 93 |
| Vendored flow | `aidlc-sync verify` | no drift |

### Documentation
- Changed behaviour of `aidlc-run`, `aidlc-gate`, `aidlc-git intent finish` and `aidlc-metrics` is described in
  `docs/en/` and `docs/ru/` with identical content.

## Constraints

- Topic branch `fix/parallelisation-followups`, target `dev`; construction starts only after PR #12 is merged and
  `dev` is synced into the topic branch.
- Git rules of `CLAUDE.md` sections 3-4 (the model introduced by `parallelisation-44ef99e2`).

## Out of Scope

- Findings of `parallelisation-44ef99e2` accepted at CP-C with a rationale (last `accepted` event with detail
  `accepted`, 78 findings).
- Nested subagents of a subagent bolt worker (accepted residual, human decision 2026-10-21).
- Orca runtime behaviour (fenced dispatches after restarts, `reply` not waking an idle worker); only the handling of
  it in `aidlc-run` is in scope.
