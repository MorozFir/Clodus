---
stage: plan
bolt: verification-gate-single-review-93c27685
created: 2026-10-30T17:10:00Z
---

# Plan - verification-gate (single review round)

## Objective

Make one review round after the green gate the only behaviour of `aidlc-gate` and of the tdd-verified bolt type:
the gate enforces it without a `bolt.md` key, CP-A/CP-B/procedural decisions are accepted as recommendation records,
the `review` key and the per-round mode (`loop.max_rounds`, `loop.max_extra_rounds`) are removed everywhere, and a bolt
initialised with the old loop finishes under its snapshot. Stories: `single-review-enforcement`,
`checkpoint-recommendation-record`, `review-mode-removal`, `running-bolt-snapshot`.

Listed findings: `requirements.md` lists no finding id for FR-11, so the settlement rule has nothing to settle for this
bolt; this is recorded in the implementation notes.

## Criteria

### single-review-enforcement

- `single-review-enforcement#AC-1`: **Given** a bolt initialised with the new loop, **When** the first review round is complete, **Then** `decide` goes to the report phase (or to the single fix pass of a CP-C `fix` decision)
- `single-review-enforcement#AC-2`: **Given** the first review round is complete, **When** `resume --fix`, `--extra-round` or a budget raise is requested, **Then** the gate refuses it with a named reason and writes nothing
- `single-review-enforcement#AC-3`: **Given** a confirmed `high`/`critical` security finding or a load-bearing `ac-not-met` finding, **When** CP-C is decided `fix`, **Then** one fix pass runs (repro test, implementation, green gate) followed by a re-check of the fixed findings only, not a new review round
- `single-review-enforcement#AC-4`: **Given** the other findings, **When** CP-C is reached, **Then** each is settled as `accepted` (advisory) or `deferred` with follow-up text
- Edge cases: `none`

### checkpoint-recommendation-record

- `checkpoint-recommendation-record#AC-1`: **Given** any autonomy level, **When** `aidlc-gate checkpoint` records CP-A or CP-B, **Then** a recommendation record without a human approver is accepted and carries the reason `review after bolt end`
- `checkpoint-recommendation-record#AC-2`: **Given** a procedural conflict or a gate resume inside the bolt, **When** it is decided, **Then** it is recorded by recommendation with the same reason and no question event is created
- `checkpoint-recommendation-record#AC-3`: **Given** a spec-wrong conflict, a scope change or an abort, **When** it is raised, **Then** it is surfaced immediately as a question
- Edge cases: `none`

### review-mode-removal

- `review-mode-removal#AC-1`: **Given** the bolt type, the skills (`bolt-start`, `bolt-plan`, construction agent), the worker brief of `aidlc-run start` and `memory-bank/verification.yaml`, **When** searched for `review:`, `per-round`, `end-of-bolt`, `loop.max_rounds` and `max_extra_rounds`, **Then** no occurrence remains except in history records; the single-round settings replace the round limits
- `review-mode-removal#AC-2`: **Given** `docs/en/verification/` and `docs/ru/verification/` and `docs/*/execution/human-interface.md`, **When** the rule is described, **Then** both languages describe the single review round with identical content
- `review-mode-removal#AC-3`: **Given** a schema validation of `verification.yaml` and `bolt.md`, **When** the old keys are present, **Then** the loader reports a named error that points to the replacement
- Edge cases: `none`

### running-bolt-snapshot

- `running-bolt-snapshot#AC-1`: **Given** a bolt whose `verification/state.json` snapshot holds the old loop limits, **When** the new `aidlc-gate` runs, **Then** it finishes the bolt under the snapshot (rounds, extra round) and never applies the single-round rule to it
- `running-bolt-snapshot#AC-2`: **Given** a bolt initialised after the change, **When** its snapshot is written, **Then** it carries the single-round settings and a version marker that selects the new rule
- Edge cases: `none`

## Design decisions (interfaces the tests compile against)

1. **Loop settings.** `loop.max_fix_passes` (integer >= 1, default 1) replaces `loop.max_rounds` and
   `loop.max_extra_rounds` in `memory-bank/verification.yaml`, in the `verification:` override of `bolt.md` and in
   `src/schema/verification-config.schema.json`. The effective config of a new snapshot carries
   `loop.rule_version: 2` (set by `resolveEffectiveConfig`, never a user key). A snapshot without `rule_version` is the
   legacy rule: it keeps `max_rounds`, `max_extra_rounds` and `extra_rounds_used` and is parsed by `parseSnapshot`
   unchanged.
2. **Named errors (`ConfigError`).** In `verification.yaml` and in the `verification:` override (also as top-level
   shorthand keys): `loop.max_rounds` and `loop.max_extra_rounds` fail with a message that names the key, says it was
   removed and points to `loop.max_fix_passes`. A top-level `review` key in `bolt.md` read by `loadEffectiveConfig`
   fails with a message that names the key, says every bolt gets one review round at its end and tells to delete the
   key. `parseSnapshot` of a legacy snapshot does not raise these errors.
3. **Decide, rule version 2.** `decideTermination` for a version 2 snapshot: an open conflict -> `escalate`
   (`conflict`); a failed verifier role -> `escalate` (`verifier-failure`); otherwise `done` with reason
   `single-round`, whatever the open findings are (needs-decision, load-bearing, repro-required findings are settled at
   CP-C). It never returns `fix`, `budget`, `no-progress`, `oscillation` or `decision-needed`. Phase `reporting` follows.
4. **Refusals after the review round (version 2).** `resume --extra-round`, `resume --fix` and `budget` exit 2 with
   a message that contains `single review round` and names `aidlc-gate fix-pass` as the replacement; `state.json`, the
   ledger and `events.jsonl` stay byte-identical.
5. **Fix pass.** New human-decision command `aidlc-gate fix-pass --bolt <id> --finding <f-id>[,<f-id>...]
   --approved-by <name> [--decided-by ...]` (kind `disposition`, command text `fix-pass`). Valid in phase `reporting`
   of a version 2 snapshot, at most `loop.max_fix_passes` times (`fix_passes_used` in `state.json`, optional key,
   default 0). Every id must be an OPEN finding of the load-bearing set (confirmed `high`/`critical` security finding
   with confidence >= 0.7, or `ac-not-met`); otherwise exit 2 naming the finding and the reason. It moves `reporting`
   to `extending-tests`, records the selection in `selected_for_fix` and `fix_passes_used`. The existing `red
   --findings`, `lock` and implementation steps follow. A passing `green` in a fix pass does not open a new round: the
   selected findings are re-checked by their repro tests in that green report (`markFixed`), the phase returns to
   `reporting`, `round` is unchanged. A second `fix-pass` is refused (`fix pass already used`). On a legacy snapshot
   `fix-pass` is refused with a message naming the legacy rule.
6. **Recommendation records.** The option `--recommendation` (no `--approved-by`, no `--decided-by`) is accepted by
   `checkpoint --name plan|tests` (also with `--reject --reason`), `resume` without `--extra-round`, and
   `conflict resolve --as test-wrong|implementation-wrong`, on version 2 snapshots, at every autonomy level and under
   `AIDLC_ROLE=worker`. The record carries `approved_by: "recommendation"`, `decided_by: "coordinator"`,
   `rule: "single-review.recommendation"`, `reason: "review after bolt end"` (state records and the `decision` line of
   `events.jsonl`, which gets an optional `reason` key); no `question` event is written. It is refused (exit 2, named
   reason) for `checkpoint --name report`, `conflict resolve --as spec-wrong`, `abort`, `finding accept`, `budget`,
   `fix-pass`, `lock --upstream`, `resume --extra-round`, and on legacy snapshots. `--recommendation` together with
   `--approved-by` is a usage error. The hook (`bash-rules.ts`) and `worker-role.ts` classify `--recommendation` for the
   allowed commands as not human-only, and `fix-pass` as human-only.
7. **Docs and text.** Bolt type, `construction-agent.md`, templates, worker brief (`src/run/brief.ts`), `verification.yaml`,
   `docs/{en,ru}/verification/*` and `docs/{en,ru}/execution/human-interface.md` describe the single round; the old
   tokens remain only in history records (`memory-bank/bolts/**`, `memory-bank/intents/**`, calibration results, this
   bolt's `bolt.md`).

## Scope

Profile: `ts`

- `production_globs`: `integrations/specsmd/src/**/*.ts`, plus (override) `integrations/specsmd/src/schema/*.json`,
  `memory-bank/verification.yaml`, `.specsmd/aidlc/**`, `.claude/agents/specsmd-construction-agent.md`,
  `third_party/specsmd/**`, `docs/en/**`, `docs/ru/**`, `README.md`, `README.ru.md`
- `test_globs`: profile defaults (`integrations/specsmd/**/*.test.ts`, `integrations/specsmd/testdata/**`,
  `integrations/specsmd/**/test-helpers.*`, `integrations/specsmd/test/**`, `integrations/specsmd/vitest.config.*`)
- `stub_files`: none (tests drive the CLI entry points and existing exports)
- Public interfaces touched: `aidlc-gate` commands `checkpoint`, `resume`, `budget`, `decide`, `status`, `fix-pass`
  (new), `conflict resolve`; `loadEffectiveConfig`, `resolveEffectiveConfig`, `parseSnapshot`, `decideTermination`,
  `classifyGateCommand`; `verification/state.json` (`loop.rule_version`, `fix_passes_used`); `events.jsonl` decision
  line (`reason`); `memory-bank/verification.yaml`; worker brief text.

## Planned Traceability

| Criterion | Planned tests | Notes |
|-----------|---------------|-------|
| `single-review-enforcement#AC-1` | `src/gate/loop/single-review-decide.test.ts` :: decide goes to reporting after round 1 | unit + CLI |
| `single-review-enforcement#AC-2` | `src/gate/loop/single-review-refusals.test.ts` :: refuses resume --fix, --extra-round, budget | byte-identical files |
| `single-review-enforcement#AC-3` | `src/gate/loop/single-review-fix-pass.test.ts` :: fix pass flow | red, lock, green, re-check, second pass refused |
| `single-review-enforcement#AC-4` | `src/gate/loop/single-review-settlement.test.ts` :: findings settled at CP-C | accept/deferred, complete-check |
| `checkpoint-recommendation-record#AC-1` | `src/gate/loop/single-review-recommendation.test.ts` :: CP-A and CP-B at each level | supervised, assisted, autonomous, worker role |
| `checkpoint-recommendation-record#AC-2` | `src/gate/loop/single-review-recommendation.test.ts` :: procedural conflict and resume | no question event |
| `checkpoint-recommendation-record#AC-3` | `src/gate/loop/single-review-recommendation.test.ts` :: spec-wrong, abort, report refused | plus hook classification test |
| `review-mode-removal#AC-1` | `test/e2e/single-review-removal.test.ts` :: no occurrence of the removed tokens | file search |
| `review-mode-removal#AC-2` | `test/e2e/single-review-removal.test.ts` :: en and ru docs mirror | structure parity |
| `review-mode-removal#AC-3` | `src/gate/tests/config-single-round.test.ts` :: named errors | yaml, override, bolt.md |
| `running-bolt-snapshot#AC-1` | `src/gate/loop/single-review-legacy-snapshot.test.ts` :: legacy state | fixture `testdata/verification-gate-single-review-93c27685/legacy-state.json` |
| `running-bolt-snapshot#AC-2` | `src/gate/loop/single-review-legacy-snapshot.test.ts` :: init writes rule_version 2 | |

## Properties

- `single-review-enforcement#AC-1`: For any ledger (any mix of open findings, severities and statuses) and any round >= 1 of a version 2 snapshot without open conflict and failed verifier, `decideTermination` SHALL return `done`.
- `single-review-enforcement#AC-2`: For any combination of the refused options of a version 2 snapshot after round 1, the command SHALL leave `state.json`, `findings.json` and `events.jsonl` unchanged.
- `running-bolt-snapshot#AC-1`: For any legacy snapshot (any `max_rounds` >= 1, `max_extra_rounds` >= 0), `decideTermination` SHALL give the same result as before this change.

## Security Surface

- Entry points: new CLI option `--recommendation` and command `fix-pass` of `aidlc-gate`; `loop` and `review` keys read
  from YAML and Markdown frontmatter; the hook input classification (`bash-rules.ts`).
- Trust boundaries: a worker (`AIDLC_ROLE=worker`) may now run `checkpoint plan|tests`, `resume` and `conflict resolve`
  procedural kinds with `--recommendation`; this must not open `report`, `abort`, `spec-wrong`, `finding accept`,
  `budget`, `fix-pass` or `lock --upstream`. Enforcement point: the gate itself (refusal before any read or write), the
  hook is secondary.
- Sinks: `verification/state.json`, `events.jsonl` (decision line), the ledger; error messages echo config keys.
- Version selection: only the snapshot `loop.rule_version` selects the rule; `bolt.md` and `verification.yaml` edits of a
  running bolt never change it.

## Loop budget

- `max_rounds`: 3 (project default kept)
- `max_extra_rounds`: 1 (project default kept)
- Justification: this bolt is initialised with the old loop, so its snapshot carries these limits; the review mode of this
  bolt is a single final round, and the limits are not used beyond the single fix pass of a CP-C `fix` decision. The
  bolt has 4 stories and 12 criteria, risk `public-interface` and `security`.

## Loop Overrides

| Key | Value | Reason |
|-----|-------|--------|
| `production_globs` | see Scope | the change edits schema, yaml, templates, vendored patch and docs; the hook allows these writes in phase `implementing` only through the production globs |

## Prior Decisions

`memory-bank/standards/decision-index.md` does not exist. Constraints from `CLAUDE.md`: bilingual comments (EN then RU),
bilingual docs with identical content, no agent mentions in project artifacts, Conventional Commits.
