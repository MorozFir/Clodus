---
stage: plan
bolt: verifier-agents-functional-edge
created: 2026-10-05T16:50:55Z
---

## Implementation Plan: verifier-agents

### Objective

Deliver two read-only review roles of the verification loop and the role skill of one of them:
`aidlc-functional-verifier` (conformance to acceptance criteria and standards, test oracle quality, scope creep,
special-casing and tamper signals, claims check), `aidlc-edge-case-auditor` (bugs and unhandled logic in changed code)
and the skill `aidlc-edge-case-taxonomy` (boundary classes, silent-failure patterns, property templates,
do-not-report list). Contract source: `memory-bank/intents/verification-agents/design.md` sections 1, 5.1, 5.2, 5.4,
5.5, 5.8, 4.5, 4.13, 8.1; shared contract on this branch: skills `aidlc-verifier-protocol` and
`aidlc-findings-format`, `.claude/THIRD_PARTY_NOTICES.md`.

### Deliverables

- `.claude/agents/aidlc-functional-verifier.md` — frontmatter `name: aidlc-functional-verifier`, third-person
  `description`, `tools: Read, Grep, Glob, Bash, Write` (same tool line as the security verifier, from the role
  skeleton), `model: opus`, `maxTurns: 60`, `skills: [aidlc-verifier-protocol, aidlc-findings-format]`; adapted-file
  header (sources 3, 5, 6, 7 of the notices); the ten protocol sections in order; method of design 5.4 in this order:
  mechanical traceability from the `aidlc-traceability` block of `vc-02-test-plan.md`, per-criterion verdicts,
  defensible readings -> `needs_decision`, oracle quality, quoted standards rules, scope creep and missing behavior,
  special-casing and tamper signals of the gate, missing property tests, claims check of
  `vc-03-implementation-notes.md` last; at most 200 lines.
- `.claude/agents/aidlc-edge-case-auditor.md` — same frontmatter shape with
  `skills: [aidlc-verifier-protocol, aidlc-findings-format, aidlc-edge-case-taxonomy]`; header (sources 3, 4, 5); method
  of design 5.5: exhaustive path enumeration including implicit branches and handle lifetime, boundary classes from the
  taxonomy, call-site versus callee contract, silent failures with hidden error types, deletion check, error-wrapping
  rules of `memory-bank/standards/coding-standards.md`, property proposals; per finding `trigger`, `impact`, guard
  snippet (in the `missing-guard` evidence note) and a repro sketch for severity `>= medium`; at most 200 lines.
- `.claude/skills/aidlc-edge-case-taxonomy/SKILL.md` — frontmatter `name`, third-person `description`; how to use the
  taxonomy; index of the references; cross-reference to `aidlc-security-checklist` for security classes instead of
  duplication; language-neutral rule with examples marked per language.
- `.claude/skills/aidlc-edge-case-taxonomy/references/boundary-classes.md` — the eleven boundary classes of design 5.5
  (null/empty, off-by-one, overflow, encoding, time zones, concurrency, timeouts, partial failure, idempotency,
  cleanup, handle lifetime), each with what to look for, a Go example and a TS example.
- `.claude/skills/aidlc-edge-case-taxonomy/references/silent-failures.md` — silent-failure patterns with hidden error
  types per pattern, Go and TS forms, and the project error-handling rules they map to.
- `.claude/skills/aidlc-edge-case-taxonomy/references/property-templates.md` — round-trip, idempotence, invariant,
  monotonicity and bounds templates in "For any ..., ... SHALL ..." form with Go (`testing/quick`) and TS sketches.
- `.claude/skills/aidlc-edge-case-taxonomy/references/do-not-report.md` — linter/typechecker/compiler issues,
  pre-existing issues (unless made reachable or worse: `predates_change`), intentional behavior changes and behavior
  allowed by the story, pedantic nitpicks, style, explicitly silenced issues, performance tuning, security classes
  owned by the security role.

### Dependencies

- `verifier-agents-shared-contract` (complete, merged into this branch): protocol section structure, role skeleton,
  findings format, notices (the "Adapted files" rows for the three deliverables already list their sources as
  planned; the notices file is not owned by this bolt and is not edited).
- Upstream texts read at the pinned commits of the notices (2026-10-05): BMAD `edge-case-hunter.md`,
  `verification-gap.md`, `claims-check.md`, `deletion-check.md`, `step-02-review.md`; pr-review-toolkit
  `silent-failure-hunter.md`, `pr-test-analyzer.md`; code-review `commands/code-review.md`; spec-kit `analyze.md`;
  PR-Agent `pr_reviewer_prompts.toml` (TicketCompliance).
- `aidlc-security-checklist` (owned by `verifier-agents-security`, parallel) is referenced by name only.
- `aidlc-gate` and the JSON Schema files do not exist on this branch; dry-run outputs are validated by the bolt's own
  reference validator of design 8.1 plus the gate rules 6 and 7 (file exists, snippet at cited lines).

### Technical Approach

- Test-first (coordinator rule): write executable acceptance checks
  `memory-bank/bolts/verifier-agents-functional-edge/checks/functional-edge.test.mjs` (Node built-in `node:test`, no
  dependencies) from every acceptance criterion and edge case of the three stories, run them, observe them fail
  because the deliverables and dry-run outputs are missing, then author until green.
- Static checks cover frontmatter, section order, size, emphasis count, absence of self-verification wording, method
  order and required method elements, reporting rules for the story edge cases, adapted-file headers matching the
  notices rows and pinned commits, taxonomy contents (classes x Go/TS examples, five property templates in
  "For any ..., ... SHALL ..." form, do-not-report items, security cross-reference) and link resolution.
- Behavioral checks (dry run, unit-brief note): two fixture repositories under
  `memory-bank/bolts/verifier-agents-functional-edge/fixtures/` — `functional` (one unmet criterion, one tautological
  test, one `manual` criterion, one ambiguous criterion; traceability block and implementation notes) and `edge-case`
  (unchecked empty input, a linter-only issue, behavior explicitly allowed by the story). Each fixture is materialized
  as a two-commit git repository in the session scratchpad with the bolt's `.claude/` role files and skills, and the
  role is run headless as the session agent with its own definition (`claude -p --agent <role>`). The output is
  copied to `memory-bank/bolts/verifier-agents-functional-edge/dry-run/<role>.json`; checks validate it against
  design 8.1 and assert the story-level outcomes (`not_compliant` + `ac-not-met` with repro, `weak-assertion`,
  `needs_human_verification` without finding, `needs_decision`, empty-input finding with failing test sketch, no
  finding for the linter-only issue or the story-allowed behavior).
- Prompt style per protocol: calm imperative with reasons, at most one emphasis per file, no "double-check" wording,
  report everything with severity and confidence; checklists in the skill.
- All files are under `.claude/` and `memory-bank/` (agent-specific locations, CLAUDE.md §1).

### Acceptance Criteria

- [ ] functional-verifier-agent#AC-1: frontmatter `name`, tools as security, `model: opus`, `maxTurns: 60`, skills protocol + findings format
- [ ] functional-verifier-agent#AC-2: method per design 5.4 (traceability first, per-criterion verdicts, readings -> `needs_decision`, oracle quality, quoted rules, scope creep, special-casing/tamper, `vc-03` only after tracing)
- [ ] functional-verifier-agent#AC-3: fixture with one unmet criterion -> `not_compliant` with evidence + `ac-not-met` finding with repro sketch
- [ ] functional-verifier-agent#AC-4: fixture with a tautological test -> `weak-assertion` finding
- [ ] functional-verifier-agent#EC-1: `manual` criterion -> `needs_human_verification`, no finding
- [ ] functional-verifier-agent#EC-2: ambiguous criterion -> `needs_decision: true` finding, no guess
- [ ] functional-verifier-agent#EC-3: rule that cannot be quoted -> not reported as standards violation
- [ ] edge-case-auditor-agent#AC-1: frontmatter `name`, tools as security, `model: opus`, `maxTurns: 60`, skills protocol + findings format + taxonomy
- [ ] edge-case-auditor-agent#AC-2: method per design 5.5 (paths incl. implicit branches, boundary classes, call-site contracts, silent failures with hidden error types, deletion check, error-wrapping rules)
- [ ] edge-case-auditor-agent#AC-3: severity >= medium -> concrete `trigger`, `impact`, guard snippet, repro sketch
- [ ] edge-case-auditor-agent#AC-4: fixture with unchecked empty input -> schema-valid finding with failing test sketch
- [ ] edge-case-auditor-agent#EC-1: linter-catchable issue not reported
- [ ] edge-case-auditor-agent#EC-2: behavior explicitly allowed by the story not reported; story cited
- [ ] edge-case-taxonomy-skill#AC-1: boundary classes of design 5.5, each with Go and TS examples
- [ ] edge-case-taxonomy-skill#AC-2: round-trip, idempotence, invariant, monotonicity, bounds templates in "For any ..., ... SHALL ..." form
- [ ] edge-case-taxonomy-skill#AC-3: do-not-report list with linter/typechecker issues, pre-existing issues, intentional behavior changes, pedantic nitpicks
- [ ] edge-case-taxonomy-skill#EC-1: language-neutral taxonomy, examples marked per language
- [ ] edge-case-taxonomy-skill#EC-2: overlap with the security checklist handled by cross-reference
- [ ] design 5.1: ten sections in order, <= 200 lines, one emphasis at most, `report` and `do_not_report` examples, one-line reply
- [ ] design 5.8: adapted-file header after the frontmatter with the sources and commits of the notices rows

### Red Run (test-first evidence)

`node --test memory-bank/bolts/verifier-agents-functional-edge/checks/` at 2026-10-05T16:56:35Z: 37 tests, 0 pass, 37 fail. Every
failure is `missing file: …` (or `ENOENT` for the skill directory) for the deliverable or dry-run output under
test, i.e. the checks fail because the role files, the skill and the dry-run reports do not exist yet, not because of
errors in the checks. Fixture sanity: `node --test src/` passes on both fixture trees (4/4 and 3/3), `slugify('   ')`
returns `""` instead of throwing (unmet AC-2), and `summarize([])` throws `TypeError` (unchecked empty input).
