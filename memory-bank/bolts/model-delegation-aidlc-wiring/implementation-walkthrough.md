---
stage: implement
bolt: model-delegation-aidlc-wiring
created: 2026-10-15T22:30:00Z
---

## Implementation Walkthrough: model-delegation

### Summary

The AI-DLC flow now uses model selection end to end: bolt planning stores a complexity level, `bolt-start` freezes
the assignment and runs each stage on the executor that `aidlc-models delegate` returns, the tdd-verified bolt type
spawns every role with its resolved model and effort, the master, inception and operations agents recommend a session
model, and `project-init` plus the new overlay skill `model-setup` run model discovery. The repository has its first
project rules from a real discovery run of `claude-code`, and the pre-tool-use hook now also sees `Agent` calls.

### Structure Overview

Upstream-named files are changed only through the new recorded patch `model-selection` (last in the patch list, so it
owns all nine targets without conflicts with earlier patches); project-owned files are overlays (`model-setup.md`,
the tdd-verified bolt type). The repository configuration is `.claude/settings.json` (hook matcher) and
`memory-bank/model-selection.yaml` (discovered profile plus hand-written rules). Three consequential changes outside
the owned paths keep the test suite and the documentation consistent, and one carried finding is closed in the
discovery reader.

### Completed Work

- [x] `vendor/specsmd/patches/model-selection.patch` - recorded diff of the nine targets below against the base with
  the earlier patches
- [x] `vendor/specsmd/UPSTREAM.yaml` - patch entry `model-selection` with summary, rationale and hashes; overlay entry
  for `model-setup.md`
- [x] `.specsmd/aidlc/skills/inception/bolt-plan.md` - step 8 "Assess the Complexity Level" (risk flags, `aidlc-models
  complexity`, level in the summary, failure handling), checklist entry for `models.complexity`
- [x] `.specsmd/aidlc/skills/inception/review.md` - Checkpoint 3 shows level and rationale per bolt, option 3 overrides
  a level with a reason
- [x] `.specsmd/aidlc/skills/construction/bolt-replan.md` - appended and split bolts run the complexity step
- [x] `.specsmd/aidlc/skills/construction/bolt-start.md` - freeze in step 6, executor choice (stage keys, stage brief,
  `delegate --dry-run --json`, session/subagent/orca handling, stop on non-zero exit) and run record in step 7,
  checkpoint rule in step 8, model summary before `bolt-complete.cjs` in step 10, unchanged behaviour without
  project rules
- [x] `.specsmd/aidlc/skills/master/project-init.md` - step 8 "Model discovery" and the summary line
- [x] `.specsmd/aidlc/skills/master/model-setup.md` - new overlay skill: clients, candidate file from current official
  documentation or list command, confirmation, optional probe, project and personal discovery, doctor check, offline
  entry
- [x] `.specsmd/aidlc/agents/master-agent.md` - `model-setup` in the skill table, session model recommendation for
  `master.route`, one-time personal discovery offer
- [x] `.specsmd/aidlc/agents/inception-agent.md` - session model recommendation for `inception.requirements` and
  `inception.review`
- [x] `.specsmd/aidlc/agents/operations-agent.md` - session model recommendation for `operations.deploy`
- [x] `.specsmd/aidlc/templates/construction/bolt-template.md` - `models` block, field checklist row, legacy
  `executor` reading rule, paths of the frozen assignment and the run records
- [x] `.specsmd/aidlc/templates/construction/bolt-types/tdd-verified-construction-bolt.md` - section "Role Models"
  (resolve before spawn, model and effort in the spawn, hook enforcement, executor rule, definition fallback, run
  records), references in every role spawn, delegated drafting of plan and report
- [x] `.claude/agents/aidlc-*.md` - bilingual frontmatter comment above `model:` (fallback before discovery)
- [x] `.claude/settings.json` - `PreToolUse` matcher includes `Agent`
- [x] `memory-bank/model-selection.yaml` - discovered `claude-code` profile, discovery age, security verifier
  constraint, price table
- [x] `integrations/specsmd/src/models/catalog/coverage.ts` - `master/model-setup` is a skill without a stage
- [x] `integrations/specsmd/test/e2e/settings.test.ts` - expected matcher includes `Agent`
- [x] `docs/en/verification/configuration.md`, `docs/ru/verification/configuration.md` - matcher and hook purpose
- [x] `integrations/specsmd/src/models/discover/candidates.ts` - candidate ids starting with `-` are rejected in
  candidate files and list output (finding `f-8e6efecf638c`)
- [x] `integrations/specsmd/src/models/discover/option-ids.test.ts` - tests of that rejection

### Key Decisions

- **D1 one patch**: all upstream-named targets in the new patch `model-selection`; the new skill is an overlay entry.
- **D2 summary in the skill**: `bolt-start` step 10 runs `aidlc-models summary` before `bolt-complete.cjs`; the
  completion script stays unchanged, so no untested subprocess enters the completion hard gate.
- **D3 role executor**: roles stay subagents unless the personal `executor` is `orca`, because the gates, the stop
  hook and the expected outputs follow subagents.
- **D4 offer once**: declining the personal discovery writes a minimal personal file (`schema` only), which validates
  (checked with `aidlc-models doctor`, exit 0) and removes the trigger.
- **D5 `f-46262292a8bd`**: no code change. The Claude Code hooks reference says deny and ask rules are evaluated
  regardless of the hook result, and `Agent` needs no permission, so `allow` with `updatedInput` skips neither a
  prompt nor a rule; a passing call prints no decision. Confirmation asked from the coordinator (question
  `msg_1174c5dcf48c`).
- **D6 `f-8e6efecf638c`**: the remaining subprocess path is the discovery probe; the candidate readers reject ids
  starting with `-` before any probe or write.
- **D7 matcher rollout**: `Agent` joins the existing pre-tool-use entry. With the discovered profile the roles resolve
  at `medium` to the current frontmatter models (doctor: test-author, security, functional, edge-case and refuter on
  `opus`, implementer on `sonnet`).
- **D8 discovered profile**: candidates are the Claude Code aliases of `https://code.claude.com/docs/en/model-config`,
  because `native_model_kind: alias` accepts only aliases; `deep: [opus, fable]` keeps `opus` first for FR-2
  compatibility and lists `fable` as the next deep candidate; effort levels `low`, `medium`, `high`, `max` mapped 1:1
  (`xhigh` has no abstract level); all four probes returned `ok`. Prices are the Anthropic API list prices of
  2026-10-15 for the models behind the aliases.
- **D9 backward compatibility**: without `memory-bank/model-selection.yaml` the skills skip freeze, delegation,
  records and recommendations; with the file every non-zero exit stops the work instead of falling back silently.

### Deviations from Plan

- Changes outside the owned paths (`coverage.ts`, `settings.test.ts`, the two verification docs, the discovery reader
  and its test) were made in separate commits while the coordinator question about them (`msg_1174c5dcf48c`) was
  still unanswered; each commit can be reverted on its own.

### Dependencies Added

- None

### Developer Notes

- The skills reference `aidlc-models record`, `summary` and `report` of bolt `model-delegation-run-records` by their
  designed names; recheck the wiring after that bolt is merged.
- `aidlc-models delegate` passes the brief path as the text of `worker-start --spec`; the brief must therefore be a
  self-contained file, and a worker reads it from that path.
- After this bolt is merged, an `aidlc-*` role spawned on another model than the resolved one is denied by the hook;
  running a role on another tier needs a personal stage override or a bolt pin.
- The candidate file of the discovery run is not committed; the result records the source (`docs`) and the probe
  result of every model.

### Checkpoint

- Implementation checkpoint approved 2026-10-15T23:00:00Z by Egor Morozov (delegated, recommended option). Commits:
  `bcdaa15` (owned paths), `ce97a60`, `e286ed9`, `33ee932`, `df52320` (outside the owned paths, pending coordinator
  confirmation of question `msg_1174c5dcf48c`).
