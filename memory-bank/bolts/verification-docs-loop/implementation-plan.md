---
stage: plan
bolt: verification-docs-loop
created: 2026-10-06T15:24:53Z
---

## Implementation Plan: verification-docs

### Objective

Write the bilingual (en/ru, identical structure and content) documentation of the verified construction loop and the
README files per CLAUDE.md §5-§6 and design section 1:

- `docs/{en,ru}/verification/loop.md` — the test-first verified construction loop (story `verification-loop-guide`).
- `docs/{en,ru}/verification/roles.md` — verifier and worker roles, output schemas, calibration (story
  `verifier-roles-reference`).
- `docs/{en,ru}/verification/configuration.md` — `memory-bank/verification.yaml`, bolt overrides, `aidlc-gate`
  commands and exit codes, hooks, troubleshooting (story `verifier-roles-reference`).
- `README.md`, `README.ru.md` — purpose, quick start, links to all pages of this intent, language switch (story
  `readme-bilingual-update`).

### Deliverables

- The eight documents above.
- Acceptance checks `memory-bank/bolts/verification-docs-loop/checks/docs.test.mjs` (`node --test`), written before
  the documents and observed failing first.
- `memory-bank/bolts/verification-docs-loop/design-deviations.md`: the bolt-replan note required by the story edge
  case "behavior differs between design and implementation": the list of points where the documents follow the
  implementation instead of design.md, for the owner of design.md.

### Dependencies

- Complete and merged: `verified-bolt-type-wiring` (settings, `memory-bank/verification.yaml`, E2E scenarios),
  `verification-gates-*` (built `aidlc-gate`, `aidlc-hook`), `verifier-agents-security`,
  `verifier-agents-functional-edge`, `verifier-agents-workers` (role definitions `.claude/agents/aidlc-*.md`, skills
  `.claude/skills/aidlc-*`), `verification-docs-methodology` (existing `docs/*/aidlc/*.md`, which link
  `../verification/loop.md`).
- Built CLIs (`npm ci` runs `prepare`): command lists and options are copied from `aidlc-gate --help`,
  `aidlc-gate <command> --help`, `aidlc-hook --help`.
- Not merged on this branch: `verifier-agents-calibration`. The roles reference names the runbook location
  `memory-bank/verification-calibration/` and the thresholds of decision 9 (recall >= 0.7, precision >= 0.8) and
  states the measured results as `pending` (story edge case "calibration bolt not finished").

### Technical Approach

- Sources of truth, in order: built CLIs and their source (`integrations/specsmd/src/`), `.claude/settings.json`,
  `memory-bank/verification.yaml`, the bolt type file, role definitions and skills; then design.md; then construction
  logs and walkthroughs for accepted deviations. Where the implementation differs from design.md, the implementation
  is documented (story edge case) and the difference is listed in `design-deviations.md`.
- Implemented behavior to document that differs from or extends design.md:
  1. `aidlc-hook` writes `state.json` (stop counter, `failed` mark, stop marker, history) under `verification/.lock`
     with atomic writes; lock wait 3 s, on timeout the stop is allowed (design 4.3 accepted deviation).
  2. `reviewed_tree` is the tree of the whole work tree over `base_commit`, `memory-bank/` keeps its base content
     (design 4.14 step 7).
  3. Reason code `repro-required`: OPEN, introduced, non-advisory `unverified` findings of severity >= medium form
     `RR(r)`; the work set `W = LB + RR` replaces `LB` in the clean, budget and progress rows; a failing repro test
     confirms such a finding (loop-control walkthrough).
  4. Mutation is advisory (decision 1); no tool configured (`mutation: null`), so the step is `skipped`; surviving
     mutants would be listed under `gate_advisory` of `aidlc-gate report`, not in the ledger.
  5. `decide` with `fix` sets phase `extending-tests` itself; `decide` in `awaiting-human` is read-only.
  6. CLI extras: `init --reinit`, `ingest --failed-role`, `finding accept --force-critical`, `expect --role refuter`.
  7. Hook failure policy: internal error with an active bolt denies every write tool call, Bash allowed; tree-wide
     commands (`git stash`, `git reset --hard`, `git clean`, ...) denied in every phase while a bolt is active.
  8. Signals `special-casing`, `catch-all-handler`, `widened-tolerance` in the green report.
  9. Config: optional profile keys `assertion_patterns`, `skip_patterns`, `mutation_format`; bolt override shorthands.
- Wording (CLAUDE.md §1, decision 6): "verifier role", "worker role", "review stage", "role definition file", "role
  run"; `.claude/` paths and literal configuration keys may be named in code spans; no agent, assistant, model or
  vendor words; the `model` frontmatter field is described as "execution profile" without values.
- Diagrams in Mermaid: loop phases, ledger state machine. Russian files mirror the English files heading by heading,
  table by table; code blocks are byte-identical.

### Acceptance Criteria

Story `verification-loop-guide`:

- [ ] en/ru `loop.md` have identical structure and content.
- [ ] Explains the five stages, loop phases, red/green gates, test lock and tamper detection, findings ledger states,
      termination rules, checkpoints and escalation options with a diagram.
- [ ] Includes an end-to-end usage example from bolt planning to `bolt-complete.cjs`, consistent with the E2E
      scenario `fix-converges` (`integrations/specsmd/test/e2e/fix-converges.test.ts`).
- [ ] No agent/LLM/assistant wording; roles described as verifier/worker roles.

Story `verifier-roles-reference`:

- [ ] en/ru `roles.md` and `configuration.md` have identical structure and content.
- [ ] `roles.md`: per role responsibility, inputs, outputs, tool restrictions and output schema.
- [ ] `configuration.md`: every config key with default, every `aidlc-gate` command with exit codes, hook rules,
      troubleshooting (deny messages, fail-closed behavior, missing `dist/`).
- [ ] Calibration: report not on this branch -> section states `pending`, names the runbook location and thresholds,
      link added later via bolt-replan.

Story `readme-bilingual-update`:

- [ ] `README.md` and `README.ru.md` have identical structure and content.
- [ ] Purpose, quick start (`npm ci`, `aidlc-sync verify`, starting a verified bolt), links to all `docs/en` /
      `docs/ru` pages of this intent and a language switch link.
- [ ] No agent/LLM/assistant wording; no links to docs of future intents.
