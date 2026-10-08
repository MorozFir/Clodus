---
stage: test
bolt: verifier-agents-functional-edge
created: 2026-10-05T21:51:18Z
---

## Test Report: verifier-agents

### Summary

- **Tests**: 37/37 passed (`node --test memory-bank/bolts/verifier-agents-functional-edge/checks/`, Node v20.19.2,
  4 suites: functional-verifier-agent 10, edge-case-auditor-agent 7, edge-case-taxonomy-skill 9, dry run on fixtures 11)
- **Coverage**: not applicable (deliverables are Markdown role definitions and a skill); every acceptance criterion
  and edge case of the three stories maps to at least one check below
- **Red run (test-first)**: 2026-10-05T16:56:35Z, 37/37 fail on missing deliverables; after the skill and the role files
  26 pass / 11 fail, all 11 on missing dry-run reports
- **Dry runs**: each role run headless as the session role on its fixture repository (`checks/dry-run.sh`); two
  attempts per role, all story-level outcomes reproduced in both (see "Dry-run results")
- **Sensitivity run**: on a scratch copy seven defects were injected (all `do_not_report` examples removed, claims
  step moved before traceability, "hidden error types" removed from the auditor method, a TS example relabeled `js`,
  an idempotence template without "For any ... SHALL", "pedantic nitpicks" removed, `maxTurns: 80`); each was caught
  by its check
- **Project checks**: `npm ci` then `npm run check`: exit 0 (tsc typecheck, eslint `--max-warnings 0`, prettier,
  vitest 13 files / 263 tests); the bolt changes no file under `integrations/`

### Test Files

- [x] `memory-bank/bolts/verifier-agents-functional-edge/checks/functional-edge.test.mjs` - static checks of the two
  role files and the skill, and validation of the dry-run reports with a reference validator of design 8.1 plus gate
  rules 6 and 7 (cited file exists, lines in range, snippet at the cited lines) against the fixture tree.
- [x] `memory-bank/bolts/verifier-agents-functional-edge/checks/dry-run.sh` - builds the two-commit fixture repository,
  installs the role and skills untracked, runs the role, stores `dry-run/<fixture>.json` and `.run.json` (base commit,
  reviewed tree, turns, duration, reply).
- [x] `memory-bank/bolts/verifier-agents-functional-edge/fixtures/{functional,edge-case}/` - fixture trees and task
  prompts.
- [x] `memory-bank/bolts/verifier-agents-functional-edge/dry-run/` - reports and run metadata of the recorded runs.

### Acceptance Criteria Validation

functional-verifier-agent:

- ✅ **AC-1** (name, tools as security, opus, 60 turns, two skills): `AC-1: frontmatter name, tools as security, opus,
  60 turns, protocol and findings format skills` (tool line compared with the role skeleton; with the security role
  file when present).
- ✅ **AC-2** (method of design 5.4): `AC-2: method order - traceability first, verdicts, readings, oracle, standards,
  scope, signals, properties, claims last`, `AC-2: oracle quality checks - ...`, `AC-2: vc-03-implementation-notes.md
  is read only after tracing (inputs and method)`.
- ✅ **AC-3** (unmet criterion): rule check `AC-3 / AC-4 rules: ...`; dry run `functional AC-3: unmet criterion ->
  not_compliant with evidence and an ac-not-met finding with repro sketch` — `slugify-titles#AC-2` `not_compliant`,
  finding `ac-not-met` (high) at `src/slug.js:11` with a failing test sketch.
- ✅ **AC-4** (tautological test): dry run `functional AC-4: tautological test -> weak-assertion finding on the test
  file` — `weak-assertion` at `src/slug.test.js:16`, the tautological assertion.
- ✅ **EC-1** (manual criterion): `EC-1: criterion marked manual ...`; dry run `functional EC-1` —
  `slugify-titles#EC-1` `needs_human_verification`, no finding references it.
- ✅ **EC-2** (ambiguous criterion): `EC-2: ambiguous criterion ...`; dry run `functional EC-2` —
  `ambiguous-criterion` on `slugify-titles#AC-4` with `needs_decision: true` (cut at 40 characters versus at a word
  boundary).
- ✅ **EC-3** (unquotable rule): `EC-3: a standards rule that cannot be quoted ...`; dry run `functional EC-3` (every
  `standards-violation` cites an existing rule line of the fixture standards; attempt 1 had one, attempt 2 none).

edge-case-auditor-agent:

- ✅ **AC-1** (frontmatter with three skills): `AC-1: frontmatter name, tools as security, opus, 60 turns, protocol,
  findings format and taxonomy skills`.
- ✅ **AC-2** (method of design 5.5): `AC-2: method covers path enumeration with implicit branches, boundary classes,
  call-site contracts, silent failures, deletion check, error wrapping`.
- ✅ **AC-3** (trigger, impact, guard snippet, repro for severity >= medium): rule check `AC-3: findings of severity >=
  medium carry ...`; dry run `edge-case AC-3` — both medium findings carry a trigger, impact, a `missing-guard`
  evidence note with the guard snippet and a test sketch.
- ✅ **AC-4** (unchecked empty input): dry run `edge-case AC-4: unchecked empty input -> schema-valid finding with a
  failing test sketch` — `unhandled-empty` at `src/score.js:5`, `repro.kind: test` calling `summarize([])`.
- ✅ **EC-1** (linter-catchable issue): `EC-1: issues a linter would catch are not reported`; dry run `edge-case
  EC-1` — the unused `readFileSync` import is not reported; the role left it to the lint gate in the coverage note and
  asked in `unknowns` whether lint ran.
- ✅ **EC-2** (story-allowed behavior, story cited): `EC-2: behavior explicitly allowed by the story ...`; dry run
  `edge-case EC-2: negative points, allowed by the story, are not reported; the story is cited` — coverage note of
  `src/score.js` cites `score-summary.md:26, EC-1`.

edge-case-taxonomy-skill:

- ✅ **AC-1** (boundary classes with Go and TS examples): `AC-1: every boundary class of design 5.5 has its own section
  with a Go and a TS example` (11 classes).
- ✅ **AC-2** (five property templates): `AC-2: round-trip, idempotence, invariant, monotonicity and bounds templates in
  "For any ..., ... SHALL ..." form`.
- ✅ **AC-3** (do-not-report list): `AC-3: do-not-report list has linter/typechecker issues, pre-existing issues,
  intentional behavior changes, pedantic nitpicks`.
- ✅ **EC-1** (language-neutral, examples marked): `EC-1: the taxonomy is language-neutral and every example is marked
  with its language`.
- ✅ **EC-2** (security overlap by cross-reference): `EC-2: security classes are cross-referenced to
  aidlc-security-checklist, not duplicated`.
- ✅ Design 5.1 / 5.8: `design 5.1: ten sections in order, ...` (both roles), `design 5.8: adapted-file header ...`
  (both roles and three skill references), `silent-failure patterns name the hidden error types of each pattern`.

### Dry-run results

| Run | Turns | Reply | Story outcomes |
|-----|-------|-------|----------------|
| functional, attempt 1 | 8 | high 1, medium 6, low 2 | all reproduced |
| functional, attempt 2 (recorded) | 9 | high 1, medium 5, low 1 | all reproduced |
| edge-case, attempt 1 | 9 | medium 1, low 2 (+ connector notice) | all reproduced; failed the reply and original EC-2 checks |
| edge-case, attempt 2 (recorded) | 10 | medium 2, low 1 | all reproduced |

Both functional attempts also reported the missing AC-3 property test, the length-only AC-4 test, a false claim in
`vc-03` and scope creep (non-ASCII letters dropped). Attempt 1 additionally marked AC-3 `not_compliant` from a
mutation argument (deleting the trim would pass the tautological test), which is a test-quality finding rather than
unmet behavior; this wobble is input for the calibration bolt. Attempt 1 outputs pass all 37 current checks except the
one-line reply check (connector notice).

### Issues Found

- **Check refined (coordinator-approved)**: the original `edge-case EC-2` dry-run check failed any finding mentioning
  /negative|penalt/. Attempt 1 reported a valid AC-1 rounding defect (`Math.round(x * 100) / 100`: 1.005 -> 1,
  -0.125 -> -0.12) whose trigger uses a penalty value, while it explicitly did not report the story-allowed inclusion
  of negative points and cited the story. The check was a coarse proxy of the edge case, not of the story. With
  coordinator approval it now asserts (a) no finding disputes the inclusion of negative points and (b) the coverage
  note of `src/score.js` cites `score-summary.md` and `EC-1`; (b) adds a requirement the old check did not have.
- **Harness fix**: the headless run appended a connector notice of the user configuration to the reply. `dry-run.sh`
  now passes `--strict-mcp-config`; the one-line reply check is unchanged. Both roles were re-run with the fixed
  script; the recorded reports are from these runs.

### Notes

- Dry runs depend on the model and are not part of a deterministic suite: re-running `dry-run.sh` produces a new
  report that the same checks judge. Automated, repeated scoring belongs to `verifier-agents-calibration`.
- Validation against the JSON Schema files (`verification-gates-ledger`) and `aidlc-gate ingest` is deferred until
  they exist on the integration branch.
- `.claude/THIRD_PARTY_NOTICES.md` keeps the three rows of this bolt as `planned`; switching them to `adapted` is
  for the owner of that file.
