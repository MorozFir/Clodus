---
stage: plan
bolt: verifier-agents-workers
created: 2026-10-05T16:55:00Z
---

## Implementation Plan: verifier-agents

### Objective

Deliver the three worker roles of the verification loop as subagent definitions under `.claude/agents/`:
`aidlc-test-author` (tests from criteria in stage 2, failing repro tests from findings in the fix loop),
`aidlc-implementer` (makes locked tests pass with a general solution, raises spec/test conflicts) and
`aidlc-finding-refuter` (judges one finding through one lens with cited evidence). Contract source:
`memory-bank/intents/verification-agents/design.md` sections 4.5-4.7, 5.1, 5.2, 5.6, 5.7, 6.3, 7.1;
research R2 §4.2, §4.3, §6.4, §6.8.

### Deliverables

- `.claude/agents/aidlc-test-author.md` — frontmatter `name: aidlc-test-author`, `tools: Read, Grep, Glob, Edit,
  Write, Bash`, `model: opus`, `maxTurns: 80`. Two modes: stage 2 (`test-authoring`) and fix loop
  (`extending-tests`). Rules: assertions from criteria/findings, never from current code; table-driven and property
  tests per `standards/coding-standards.md`; stubs only in `stub_files`, returning zero values or the sentinel error;
  `manual` criteria with a reason; traceability block of `vc-02-test-plan.md` kept as the single
  `yaml aidlc-traceability` block; fix loop: at least one linked failing test per finding, `extensions` map with lock
  epoch and the "Extensions" section listing `finding -> tests`; a passing repro is reported as `not-reproduced` and
  never forced to fail; existing locked tests unchanged (additive lock check); only the selected tests are run.
- `.claude/agents/aidlc-implementer.md` — frontmatter `name: aidlc-implementer`, same tools, `model: sonnet`,
  `maxTurns: 120`. General-solution block (R2 §4.2/§6.8), reason why tests are read-only (they encode the criteria the
  human approved at CP-B; hook and hash lock enforce it), conflict channel
  `aidlc-gate conflict --bolt <id> --test <test-id> --ref <criterion> --reason <text>` then stop, scope limited to the
  plan (out-of-scope behavior demanded by a test is a conflict), coding standards (bilingual comments, error
  wrapping, no agent wording in code), `vc-03-implementation-notes.md` without code, reply with remaining failures
  when green is not reached. No review rubric, no self-review or delegation instructions.
- `.claude/agents/aidlc-finding-refuter.md` — frontmatter `name: aidlc-finding-refuter`, `tools: Read, Grep, Glob,
  Bash, Write`, `model: opus`, `maxTurns: 25`, `skills: [aidlc-verifier-protocol, aidlc-findings-format]`. Ten
  protocol sections in order. Lenses `independent|reachability|impact|defenses`; verdicts
  `confirm|refute|predates|unverified`; grounds enum of `aidlc-verdict/v1`; refutation cites the refuting code;
  comments are not mitigations; severity only lowered; wrong-line evidence handled at the symbol; only the given
  finding is judged (no other reports or verdicts are read).
- Bolt-local acceptance checks and dry-run evidence (bolt directory, not shipped):
  `memory-bank/bolts/verifier-agents-workers/checks/workers.test.mjs`, fixtures under `fixtures/`, recorded dry-run
  outputs under `dry-run/`.

### Dependencies

- `verifier-agents-shared-contract` (complete): `aidlc-verifier-protocol` (section structure, tone, evidence, output
  contract) and `aidlc-findings-format` (`aidlc-verdict/v1` fields, lenses, grounds, verdict rules). The refuter
  preloads both; the worker roles follow the tone rules only (protocol "Tone").
- `.claude/THIRD_PARTY_NOTICES.md` plans the worker and refuter definitions as original text: no adapted-file header.
  The general-solution block is written in own words from the idea quoted in R2 §4.2.
- `aidlc-gate`, `aidlc-hook`, the schema files and `memory-bank/verification.yaml` are owned by other bolts and are
  not on this branch; the roles reference the commands and files by the names fixed in design 4.3, 6.3 and 7.1.
- The `claude` CLI (v2.1.289) is available on the workstation and loads `.claude/agents/*.md` with `--agent`; it is
  used for the dry runs.

### Technical Approach

- Test-first (coordinator rule): before authoring, write `checks/workers.test.mjs` (Node built-in `node:test`, no
  dependencies) from the acceptance criteria and edge cases of the three stories, run it, observe every check fail
  because the role files and dry-run outputs are missing, then author the files until green.
- Static checks per role: frontmatter values (exact tool set, model, maxTurns, skills), third-person description,
  `<= 200` lines, emphasis at most once, no self-verification wording, required rules present (phrase-level checks
  tied to design 5.6/5.7), section order for the refuter (protocol "Section structure"), no forbidden content in the
  implementer (review rubric, delegation, self-check).
- Dry runs (story ACs that require running a role) use small fixture repositories under `fixtures/`:
  - `refuter-defenses`: a TS module whose path-traversal finding is neutralized by a name allowlist; expected
    `refute` / `sanitizer-present` with the guard's `file:line`.
  - `refuter-execution`: a finding whose truth depends on a dependency that is not present in the repository;
    expected `unverified`.
  - `test-author-fix-loop`: a small Node module with locked epoch-1 tests, a traceability block, a lock file and two
    load-bearing findings; expected one or more linked failing tests per finding, `extensions` entries with epoch 2
    and an "Extensions" section listing `finding -> tests`.
  Each fixture is copied to the session scratch directory, initialized as a git repository with the role files and
  shared skills, and the role is run with `claude -p --agent <role>`. Outputs are recorded under `dry-run/` and the
  checks validate them: verdicts with the reference `aidlc-verdict/v1` validator (same rules as the shared-contract
  bolt), test-author outputs by running the linked tests against the fixture code and asserting each fails on an
  assertion while the locked tests are byte-identical and still pass.
- Prompt style per design 5.1 and R2 §1.9-1.10: calm imperative wording with reasons, at most one emphasis per file,
  positive instructions, examples in the refuter.
- All deliverables are under `.claude/` and `memory-bank/` (agent-specific locations, CLAUDE.md §1); fixture code
  comments are bilingual and free of agent wording.

### Acceptance Criteria

- [ ] test-author-agent#AC-1: frontmatter `name: aidlc-test-author`, tools `Read, Grep, Glob, Edit, Write, Bash`, `model: opus`, `maxTurns: 80`
- [ ] test-author-agent#AC-2: assertions from criteria and findings; table-driven and property tests per standards; stubs only in `stub_files` returning zero values or the sentinel error; updates of the traceability block of `vc-02-test-plan.md`
- [ ] test-author-agent#AC-3: dry run with two load-bearing findings: each finding has at least one linked failing test; the extension section lists `finding -> tests`
- [ ] test-author-agent#AC-4: a passing repro is reported as `not-reproduced`, never forced to fail
- [ ] test-author-agent#EC-1: criterion not automatable -> `manual` with reason in the test plan
- [ ] test-author-agent#EC-2: missing interface -> stub in `stub_files` only
- [ ] implementer-agent#AC-1: frontmatter `name: aidlc-implementer`, same tools, `model: sonnet`, `maxTurns: 120`
- [ ] implementer-agent#AC-2: general-solution block; why tests are read-only; `aidlc-gate conflict ...` then stop
- [ ] implementer-agent#AC-3: no review rubric, no `verify with a subagent`, no `double-check`
- [ ] implementer-agent#AC-4: coding standards: bilingual comments, error wrapping, no agent wording in code
- [ ] implementer-agent#EC-1: green fails repeatedly -> reports remaining failures (orchestrator escalates)
- [ ] implementer-agent#EC-2: test requires behavior outside story scope -> conflict, not implementation
- [ ] finding-refuter-agent#AC-1: frontmatter `name: aidlc-finding-refuter`, tools `Read, Grep, Glob, Bash, Write`, `model: opus`, `maxTurns: 25`, skills protocol + findings format
- [ ] finding-refuter-agent#AC-2: lenses, verdicts, grounds enum, refutation cites code, comments are not mitigations, severity only lowered
- [ ] finding-refuter-agent#AC-3: dry run, finding guarded by validation, lens `defenses` -> `refute`, `sanitizer-present`, guard `file:line`
- [ ] finding-refuter-agent#AC-4: dry run, finding only decidable by execution -> `unverified`
- [ ] finding-refuter-agent#EC-1: wrong line -> `evidence-wrong`, refute only if the defect is absent at the symbol
- [ ] finding-refuter-agent#EC-2: other verifiers' findings are never provided to (or read by) the refuter
