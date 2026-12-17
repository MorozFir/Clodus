---
stage: test
bolt: verification-docs-loop
created: 2026-10-06T15:47:01Z
---

## Test Report: verification-docs

### Summary

- **Tests**: 88/88 passed (`node --test memory-bank/bolts/verification-docs-loop/checks/`)
- **Coverage**: not applicable (documentation bolt; no source code changed)
- **Project checks**: `npm run check` exit 0 (typecheck, lint with zero warnings, format check, vitest 89 files /
  1796 tests passed, `aidlc-sync verify` result OK); checks of `verification-docs-methodology` 49/49 (its links to
  `docs/*/verification/loop.md` now resolve to existing files)
- **Memory-bank scripts**: `artifact-validator.cjs` 0 issues; `status-integrity.cjs` 1 inconsistency before
  `bolt-complete.cjs` (see Issues Found), 0 after it

Test-first evidence: the checks were committed (`179d544`) before any document; the first run gave 6 passed (README
stub exists, README stub has no forbidden words, paths or invocations, detector self-test) and 82 failed, all with
`ENOENT`, "is missing" or missing README content. Sensitivity run after green (`mutate.py` in the session scratchpad,
each defect applied alone and reverted): heading level changed in a ru file, a ru code block line changed, a ru table
row removed, reason code `repro-required` renamed, default `0.75` changed, a README link removed, a forbidden word
added, an end-to-end step removed, `--force-critical` undocumented, a ru link pointing to an en page, an unknown flag in
the example, a wrong `maxTurns` — 12 of 12 turned 1 or 2 checks red; restoring the files returned 88/88.

### Test Files

- [x] `memory-bank/bolts/verification-docs-loop/checks/docs.test.mjs` - acceptance checks of the three stories:
      existence, en/ru parity, links, forbidden wording, path existence, CLI conformance, loop topics, roles topics,
      configuration topics, README content

### Acceptance Criteria Validation

Story `verification-loop-guide`:

- ✅ **en/ru `loop.md` identical structure and content**: `loop: same heading levels in the same order`,
  `loop: code blocks byte-identical (diagrams: same shape)`, `loop: same tables (count, rows, columns)`,
  `loop: same inline code and links per section`.
- ✅ **Five stages, loop phases, red/green gates, test lock and tamper detection, ledger states, termination rules,
  checkpoints and escalation options with a diagram**: `the five stages with their names and stage ids` (stage names
  read from `### Stage N:` of the bolt type file), `every loop phase of aidlc-gate, and a diagram with all of them`
  (12 phases read from `aidlc-gate phase --help`), `red gate classes and green gate steps`, `test lock and tamper
  detection`, `findings ledger: statuses, verification statuses, a state diagram, load-bearing and repro-required`,
  `termination rules: every reason code of aidlc-gate decide` (codes read from `decide.ts`), `checkpoints and
  escalation options`.
- ✅ **End-to-end example consistent with `fix-converges`**: `end-to-end example from planning to bolt-complete.cjs
  follows scenario fix-converges` (23 ordered steps from `type: tdd-verified-construction-bolt` to `bolt-complete.cjs`,
  outcomes `fix`/exit `3`, FIXED, `clean`); every gate invocation of the example uses commands and flags of the built
  CLI (`... every aidlc-gate invocation uses a known command and known flags`).
- ✅ **No agent/LLM/assistant wording**: `CLAUDE.md section 1: ...` for both files, detector self-test.
- ✅ **Edge case "term that would name an agent"**: neutral wording ("verifier role", "role run", "role definition
  file"); the detector found one unquoted hook entry name in a heading during implementation, fixed.
- ✅ **Edge case "behavior differs between design and implementation"**: implementation documented (section 15 of
  `loop.md`), bolt-replan note `design-deviations.md` with 10 items.

Story `verifier-roles-reference`:

- ✅ **en/ru `roles.md` and `configuration.md` identical**: the four parity checks of `roles` and of
  `configuration`.
- ✅ **`roles.md`: responsibility, inputs, outputs, tool restrictions and output schema per role**: `each role:
  responsibility, inputs, outputs, tool restrictions, turn limit and output schema` (tools, `maxTurns` and skills read
  from the frontmatter of the six `.claude/agents/aidlc-*.md`), `output schemas: every field and enum of
  aidlc-findings/v1 and aidlc-verdict/v1` (read from the JSON schemas), `severity levels and confidence bands`,
  `shared knowledge files of the roles`.
- ✅ **`configuration.md`: every config key with default, every command with exit codes, hook rules,
  troubleshooting**: `every key of memory-bank/verification.yaml (schema aidlc-verification/v1)`, `every numeric
  default of thresholds and loop appears in the row of its key` (defaults read from `config.ts`), `every aidlc-gate
  command, sub-command and flag is documented` (from `--help`), `exit codes 0-7 of aidlc-gate with their names` (from
  `exit-codes.ts`), `hooks: entries, events, matchers and timeouts of .claude/settings.json`, `troubleshooting: deny
  messages, fail-closed behavior and missing dist/` (messages also asserted present in the hook sources), `bolt
  overrides in bolt.md`.
- ✅ **Calibration report / edge case "calibration bolt not finished"**: `calibration: runbook location, thresholds and
  pending status`; the report does not exist on this branch, so results are `pending` and the link is a bolt-replan
  item (`design-deviations.md` item 10).

Story `readme-bilingual-update`:

- ✅ **`README.md` and `README.ru.md` identical**: the four `readme: ...` parity checks.
- ✅ **Purpose, quick start (`npm ci`, `aidlc-sync verify`, starting a verified bolt), links to all pages, language
  switch**: `purpose, quick start and links to every page of the intent`, `the quick start commands work on this
  repository` (`aidlc-sync verify` exit 0), `README.md: links to its translation`, `README.ru.md: links to its
  translation`.
- ✅ **No agent/LLM/assistant wording**: `CLAUDE.md section 1: README.md`, `... README.ru.md`.
- ✅ **Edge case "links to docs of future intents"**: the same README check rejects any `docs/` link outside the five
  pages of this intent.

### Issues Found

- `status-integrity.cjs` before completion: `intents/verification-agents/requirements.md` is `units-defined`, expected
  `construction` while unit `verification-docs` was `in-progress`. After `bolt-complete.cjs` set the unit `complete`
  the script reports 0 inconsistencies; the intent file is outside the ownership of this bolt and was not edited.
- Check correction during implementation (recorded in `implementation-walkthrough.md`): the invocation parser counted
  a quoted deny message as a command; it now recognizes invocations only at the start of a code line or span, after a
  path separator or after an environment assignment. The "unknown flag in the example" mutation still fails it.

### Notes

- `README.md` and every guide link `docs/*/aidlc/*.md`; their translation links and the links of the methodology bolt
  into `docs/*/verification/loop.md` resolve (`links from docs/*/aidlc/*.md into docs/*/verification/ resolve`).
