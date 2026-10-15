---
stage: plan
bolt: model-delegation-aidlc-wiring
created: 2026-10-15T21:20:00Z
---

## Implementation Plan: model-delegation

### Objective

Wire model selection into the AI-DLC flow (design sections 2.5, 6, 7, 9): bolt planning computes and shows the
complexity level, `bolt-start` freezes the assignment and runs each stage on its resolved executor, the tdd-verified
overlay spawns every role with its resolved model and effort, master, inception and operations agents show the
recommended session model, `project-init` and the new overlay skill `model-setup` run model discovery, and the
repository gets its first project rules (`memory-bank/model-selection.yaml`, from a discovery run) and the `Agent`
matcher of the pre-tool-use hook. Stories: `bolt-plan-complexity-step`, `construction-stage-delegation`,
`verification-loop-role-models`, `session-model-recommendation`, `project-model-rules-wiring`,
`init-model-discovery-step`. Carried items: `subagent-model-guard-hook#AC-4`, findings `f-46262292a8bd` and
`f-8e6efecf638c`.

### Deliverables

1. Patch `model-selection` (`vendor/specsmd/patches/model-selection.patch`, appended last in `UPSTREAM.yaml`,
   recorded with `aidlc-sync patch record model-selection --files ... --summary ... --rationale ...`) and its
   materialized targets:
   - `.specsmd/aidlc/skills/inception/bolt-plan.md`: new step 8 "Assess the complexity level" (the upstream numbering
     jumps from 7 to 9): risk flags per bolt (`security`, `data-migration`, `public-interface`), then
     `aidlc-models complexity --bolt <id> [--risk <flags>]`; the level appears in the bolt summary and in the
     frontmatter validation list.
   - `.specsmd/aidlc/skills/inception/review.md`: Checkpoint 3 lists the level of every bolt and offers an override
     with `aidlc-models complexity --bolt <id> --set <level> --reason "<text>"`.
   - `.specsmd/aidlc/skills/construction/bolt-replan.md`: appended and split bolts run the same complexity step
     (story edge case).
   - `.specsmd/aidlc/skills/construction/bolt-start.md`: step 6 freezes the assignment
     (`aidlc-models freeze --bolt <id>`) before stage 1; step 7 runs each non-interactive stage through
     `aidlc-models delegate --stage <key> --bolt <id> --session-model <model> --dry-run --json` and the returned
     executor (session, native subagent with `model`/`effort`, or Orca worker through `delegate` without
     `--dry-run`), then `aidlc-models record`; checkpoints stay in the main session; exit 3 stops the bolt with the
     message (no fallback); stage key table for simple, ddd, spike and tdd-verified bolts; step 10 renders the model
     summary (`aidlc-models summary --bolt <id>`) before `bolt-complete.cjs`.
   - `.specsmd/aidlc/skills/master/project-init.md`: new step 8 "Model discovery" (clients in use, candidate file from
     current official model documentation, confirmation of tiers and effort levels, optional probe,
     `aidlc-models discover`, offline fallback: candidate file entered by hand).
   - `.specsmd/aidlc/agents/master-agent.md`: skill `model-setup` in the skill table; on activation the session
     model recommendation for `master.route` and the one-time personal discovery offer when
     `memory-bank/model-selection.local.yaml` is missing.
   - `.specsmd/aidlc/agents/inception-agent.md`, `.specsmd/aidlc/agents/operations-agent.md`: session model
     recommendation on activation (`inception.requirements`, `inception.review` when the review skill runs;
     `operations.deploy`).
   - `.specsmd/aidlc/templates/construction/bolt-template.md`: `models` block in the frontmatter and its row in the
     field checklist; reading rule of the legacy `executor:` field.
2. Overlay skill `.specsmd/aidlc/skills/master/model-setup.md` (re-runnable discovery for initialized projects, project
   and personal mode) and its entry in the `overlay` list of `vendor/specsmd/UPSTREAM.yaml`.
3. Overlay update `.specsmd/aidlc/templates/construction/bolt-types/tdd-verified-construction-bolt.md`: every role
   spawn (test author, implementer, three verifiers, refuter) passes `model` and `effort` from
   `aidlc-models resolve --stage verify.<role> --bolt <id> --json`; roles spawn as subagents even when Orca is
   reachable unless the personal `executor` is `orca`; run records: the subagent stop hook for subagents,
   `aidlc-models record ... --orca-dispatch <id>` for Orca; stage keys of plan and report.
4. `.claude/agents/aidlc-*.md`: a bilingual frontmatter comment above `model:` stating that the value is the fallback
   before discovery and equals the catalogue assignment at complexity `medium`.
5. `.claude/settings.json`: `PreToolUse` matcher `Edit|Write|MultiEdit|NotebookEdit|Bash|Agent`
   (`subagent-model-guard-hook#AC-4`).
6. `memory-bank/model-selection.yaml`: written by a discovery run for `claude-code` (candidate file from the current
   Claude Code model documentation, confirmed tiers and effort levels, probe), then `discovery.max_age_days: 30`,
   constraint `verify.security-verifier: { min_tier: deep }` and the price table of the discovered models.
7. Supporting changes outside the owned paths (coordinator approval requested, see "Decisions"):
   - `integrations/specsmd/src/models/catalog/coverage.ts`: `master/model-setup` in `NON_STAGE_SKILLS`; without it the
     catalogue coverage test reports the new overlay skill as an unmapped definition.
   - `integrations/specsmd/test/e2e/settings.test.ts`: expected matcher includes `Agent`.
   - `docs/en/verification/configuration.md`, `docs/ru/verification/configuration.md`: matcher in the settings example.
   - `integrations/specsmd/src/models/discover/candidates.ts` and a new test: candidate ids starting with `-` are
     rejected (finding `f-8e6efecf638c`).
8. Bolt artifacts: `implementation-plan.md`, `implementation-walkthrough.md`, `test-walkthrough.md`, construction log
   entries.

### Dependencies

- `model-resolution-discovery` (complete, merged): `aidlc-models discover`, discovery warnings of `doctor`.
- `model-delegation-executors` (complete, merged): `aidlc-models delegate`, `src/hook/agent-rules.ts`.
- `model-resolution-cli` (complete, merged): `resolve`, `freeze`, `complexity`, `doctor`.
- `model-delegation-run-records` (in verification, parallel worktree): `aidlc-models record`, `summary`, `report` and
  the usage capture of `aidlc-hook subagent-stop`. The skills reference these commands by their designed names
  (design sections 7 and 8, `vc-01-plan.md` of that bolt); after the coordinator merges `feature/model-selection` into
  this branch, the wiring that uses them is re-checked.
- `aidlc-sync` (`patch record`, `verify`, `materialize`), Claude Code hook protocol (`PreToolUse` on `Agent`).

### Technical Approach

- Edit the installed targets, then record them in one patch with `aidlc-sync patch record model-selection`; the new
  patch is last in the list, so no target is refused as "touched by a later patch". `aidlc-sync verify` must report
  `patch model-selection: ok`, drift 0.
- Heading structure of `bolt-start.md` stays (tests extract steps 6, 9 and 10 by their headings); additions to step 6
  go after the `aidlc-git bolt start` paragraph, no new `aidlc-git` calls are introduced.
- Stage keys follow `src/models/catalog/coverage.ts` (`STAGE_MAPPING`); interactive stages (`master.route`,
  `inception.requirements`, `inception.review`, `operations.deploy`) are recommendations only.
- Backward compatibility: when `memory-bank/model-selection.yaml` does not exist, `bolt-start` skips freeze and
  delegation, runs stages in the session as before and prints one line pointing at `model-setup`; when the file
  exists, every non-zero exit of `freeze`/`delegate` stops the bolt with the message.
- Discovery for this repository: candidate file with the Claude Code aliases from
  `https://code.claude.com/docs/en/model-config` (aliases are required by `native_model_kind: alias`); proposed tiers
  `deep: opus`, `standard: sonnet`, `fast: haiku` (FR-2 compatibility at complexity `medium`); effort levels per the
  documentation, abstract effort mapped 1:1 (`low`, `medium`, `high`, `max`); probe confirmed; the candidate file stays
  outside the repository (only the result is committed).
- Verification: `aidlc-models doctor` exits 0 and resolves every built-in stage; `aidlc-sync verify` OK; targeted
  vitest runs and `npm run check` in `integrations/specsmd` under the gate flock.

### Decisions (delegated, Egor Morozov, by the recommended option)

- D1 One new patch `model-selection` for all upstream-named targets; the new skill is an overlay entry, not a patch.
- D2 Model summary on completion: `bolt-start` step 10 runs `aidlc-models summary --bolt <id>` before
  `bolt-complete.cjs` (failure is a warning, the completion continues); `bolt-complete.cjs` stays unchanged, because a
  script change would add an untested subprocess to the completion hard gate.
- D3 Verification roles: the spawn takes `model` and `client_effort` from `resolve` (frozen assignment first); the
  executor is read from the personal `executor` key, so a reachable Orca runtime does not move roles out of subagents.
- D4 Personal discovery offer "once": declining writes a minimal personal file (`schema: aidlc-models-local/v1`), so
  the trigger (missing file) does not repeat.
- D5 `f-46262292a8bd` (carried): settle without a code change. The Claude Code hooks reference states that deny and
  ask rules are still evaluated regardless of what the hook returns, and the tools reference lists `Agent` as a tool
  that needs no permission, so `permissionDecision: allow` on the completion path skips no prompt and no rule; a
  passing call already returns no decision (empty output). `ask` would prompt on every completed spawn and stall
  automated runs; `updatedInput` without a decision is undocumented. Deviates from the coordinator preference ("prefer
  not returning allow"); confirmation requested together with the scope question.
- D6 `f-8e6efecf638c` (carried): the Orca argument builder (`src/models/delegate/orca.ts`) already rejects a leading
  dash; the remaining subprocess path is the probe command of `discover`, where the id is substituted into the client
  command. Candidate ids starting with `-` are rejected when the candidate file or list output is read (exit 5),
  before any probe or write.
- D7 Matcher rollout: `Agent` is added to the existing `PreToolUse` entry (one hook command). With the discovered
  profile, `verify.*` roles resolve at `medium` to the current frontmatter models; an orchestrator that spawns a role
  on another model (for example `aidlc-test-author` on `sonnet`) is denied and needs a personal stage override or a
  bolt pin; this is reported as an operational note.

### Acceptance Criteria

- [ ] bolt-plan-complexity-step#AC-1: patched `bolt-plan.md` runs `aidlc-models complexity --bolt <id>` with risk flags and the bolt summary shows the level
- [ ] bolt-plan-complexity-step#AC-2: Checkpoint 3 (`review.md`) lists levels and offers an override with reason
- [ ] bolt-plan-complexity-step#AC-3: `bolt-template.md` contains the `models` block
- [ ] bolt-plan-complexity-step#EC-1: `bolt-replan.md` runs the same step for appended and split bolts
- [ ] construction-stage-delegation#AC-1: patched `bolt-start.md` runs `aidlc-models freeze --bolt` before stage 1
- [ ] construction-stage-delegation#AC-2: a non-interactive stage calls `delegate`, runs on the returned executor, then `record`
- [ ] construction-stage-delegation#AC-3: stage checkpoints stay in the main session
- [ ] construction-stage-delegation#EC-1: delegation exit 3 stops the skill and shows the message; no silent fallback
- [ ] verification-loop-role-models#AC-1: the overlay spawn of each role passes `model` and `effort` from the frozen assignment
- [ ] verification-loop-role-models#AC-2: `model:` frontmatter of `aidlc-*` roles is kept as the fallback equal to the catalogue at `medium`
- [ ] verification-loop-role-models#AC-3: each role run leaves a run record
- [ ] verification-loop-role-models#EC-1: with Orca reachable roles still spawn as subagents unless personal `executor: orca`
- [ ] session-model-recommendation#AC-1: master, inception and operations agents run `resolve` for their stage on activation and print the recommendation when the model differs
- [ ] session-model-recommendation#AC-2: a failed resolution prints a one-line warning and work continues
- [ ] session-model-recommendation#EC-1: unknown session model -> recommendation printed without comparison
- [ ] init-model-discovery-step#AC-1: patched `project-init.md` asks for clients, compiles the candidate file from current official documentation, shows tiers and effort levels for confirmation, optionally probes and runs `aidlc-models discover`
- [ ] init-model-discovery-step#AC-2: `model-setup` in the master agent runs the same step and updates `clients.<id>`
- [ ] init-model-discovery-step#AC-3: without `model-selection.local.yaml` the master agent offers personal discovery (`discover --personal --probe`) once
- [ ] init-model-discovery-step#AC-4: `aidlc-sync verify` passes with the new overlay skill
- [ ] init-model-discovery-step#EC-1: offline machine -> candidate file entered by the developer
- [ ] project-model-rules-wiring#AC-1: `memory-bank/model-selection.yaml` validates in `doctor` and every built-in stage resolves
- [ ] project-model-rules-wiring#AC-2: `.claude/settings.json` `PreToolUse` matcher includes `Agent` (also `subagent-model-guard-hook#AC-4`)
- [ ] project-model-rules-wiring#AC-3: `aidlc-sync verify` passes with the new patch and overlay
- [ ] Carried `f-46262292a8bd` settled and recorded; carried `f-8e6efecf638c` closed with a test
- [ ] `npm run check` in `integrations/specsmd` passes

### Checkpoint

- Plan checkpoint approved 2026-10-15T21:35:00Z by Egor Morozov (delegated, recommended option) for the deliverables in
  the owned paths (items 1-6, 8). Items 7 and D5 wait for the coordinator answer (question `msg_1174c5dcf48c`).
