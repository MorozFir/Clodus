---
stage: test
bolt: verifier-agents-workers
created: 2026-10-05T21:47:11Z
---

## Test Report: verifier-agents

### Summary

- **Tests**: 31/31 passed (`node --test memory-bank/bolts/verifier-agents-workers/checks/`, Node v20.19.2,
  5 suites, 0 fail, 0 skipped).
- **Coverage**: not applicable (deliverables are role definitions); every acceptance criterion and edge case of the
  three stories maps to at least one check below.
- **Red run (test-first)**: 2026-10-05T16:56:53Z, 30/31 fail with `missing file: …` before authoring (the ownership
  check passes). After authoring the role files: 28/31 pass, the 3 dry-run checks fail on missing dry-run outputs.
- **Dry runs**: each role was run headless on its fixture with `dry-run/run.sh <case> <scratch-dir>`
  (`claude -p --agent <role>`, project settings only, no MCP servers). Outputs are recorded under `dry-run/<case>/`.
- **Sensitivity run**: on a scratch copy six defects were injected (conflict command shortened, a self-check step
  added to the implementer, refuter `maxTurns: 40`, the not-reproduced step removed from the test author, the fixture
  bug fixed so repro tests pass, refuter grounds changed to `already-handled`); each was caught (24 pass / 7 fail).
- **Project checks**: `npm ci` then `npm run check`: exit 0 (typecheck, lint, format check, vitest 13 files /
  263 tests); the bolt changes no package code.

### Test Files

- [x] `memory-bank/bolts/verifier-agents-workers/checks/workers.test.mjs` - static checks of the three role files,
  reference `aidlc-verdict/v1` validator applied to the recorded verdicts, execution of the linked repro tests of the
  test-author dry run (TAP reporter, full names joined with ` > `), additivity of the locked test file, ownership of
  changed paths against the topic branch.
- [x] `memory-bank/bolts/verifier-agents-workers/fixtures/**` - three fixture repositories (base and change trees,
  task text, finding bodies, lock and ledger).
- [x] `memory-bank/bolts/verifier-agents-workers/dry-run/run.sh` and `dry-run/<case>/` - harness and recorded
  outputs (reply, run metadata, base commit and tree, changed files, written files).

### Acceptance Criteria Validation

test-author-agent:

- ✅ **AC-1** frontmatter: `AC-1: frontmatter name, tools, model opus, maxTurns 80; third-person description; <= 200 lines` (112 lines).
- ✅ **AC-2** criteria/finding-derived assertions, table-driven and property tests, stubs, traceability block:
  `AC-2: assertions derived from criteria and findings, never from current code behavior`, `AC-2: table-driven and
  property tests per standards`, `AC-2 and EC-2: stubs only in stub_files, returning zero values or the sentinel
  error`, `AC-2: updates the single traceability block of vc-02-test-plan.md`.
- ✅ **AC-3** fix loop with two load-bearing findings: `test-author-agent AC-3: each of two load-bearing findings gets
  a linked failing test; Extensions lists finding -> tests` (dry run: `f-0c4e7a1b9d23` -> `rejects size 0`,
  `f-7b2d95e04c18` -> `rejects page 0`, `rejects page -1`, all failing with `ERR_ASSERTION`; epoch 2; locked
  `src/paginate.test.mjs` unchanged and its five tests pass), plus the prompt check `AC-3: fix loop: …`.
- ✅ **AC-4** not-reproduced: `AC-4: a passing repro is reported as not-reproduced, never forced to fail`.
- ✅ **EC-1** manual criteria: `EC-1: criterion that cannot be automated is marked manual with a reason in the test plan`.
- ✅ **EC-2** missing interface: `AC-2 and EC-2: stubs only in stub_files, …` (missing stub file reported, not created).
- ✅ Technical note (phases): `design 5.7 and 4.3: phases, selected tests only, bilingual comments, no agent wording in tests`.

implementer-agent:

- ✅ **AC-1** frontmatter: `AC-1: frontmatter name, tools, model sonnet, maxTurns 120; …` (102 lines).
- ✅ **AC-2** general solution, read-only reason, conflict then stop: `AC-2: general-solution block`, `AC-2: explains
  why tests are read-only`, `AC-2: conflict channel: aidlc-gate conflict ... then stop`.
- ✅ **AC-3** no review rubric, delegation or self-check: `AC-3: no review rubric, no delegation to a subagent, no
  self-check instruction`.
- ✅ **AC-4** coding standards: `AC-4: coding standards: bilingual comments, error wrapping, no agent wording in code`.
- ✅ **EC-1** repeated green failure: `EC-1: green gate fails repeatedly -> remaining failures are reported`.
- ✅ **EC-2** out-of-scope test: `EC-2: a test that needs behavior outside story scope is a conflict, not implementation`.
- ✅ Design 4.6: `design 4.6: implementation notes without code; locked tests and gate files are not edited`.

finding-refuter-agent:

- ✅ **AC-1** frontmatter and skills: `AC-1: frontmatter name, tools, model opus, maxTurns 25, skills protocol +
  findings format` (137 lines); `protocol: ten sections in order, examples with report and do_not_report`.
- ✅ **AC-2** lenses, verdicts, grounds, cited refutation, comments, severity: `AC-2: lenses, verdicts and grounds of
  aidlc-verdict/v1`, `AC-2: refutation requires cited code; comments are not mitigations; severity may only be lowered`.
- ✅ **AC-3** guarded finding, lens `defenses`: `finding-refuter-agent AC-3: guarded finding, lens defenses -> refute,
  sanitizer-present, guard file:line` (dry run: `refute (sanitizer-present)`, evidence `src/notes/read-note.ts:20-22`,
  only the verdict file written, one-line reply).
- ✅ **AC-4** execution-only finding: `finding-refuter-agent AC-4: finding only decidable by execution -> unverified`
  (dry run: `unverified (other)`, `severity_adjustment: none`).
- ✅ **EC-1** wrong line: `EC-1: wrong line -> evidence-wrong, refute only if the defect is absent at the symbol`.
- ✅ **EC-2** other findings: `EC-2: other verifiers' findings are never provided to or read by the refuter`.

Ownership: `only owned paths of the bolt are changed against the topic branch`, `role files exist only as the three
owned definitions of this bolt`.

### Issues Found

The first refuter dry runs failed two checks, which led to a fix of the role definition (commit `fix(verifier-agents):
constrain refuter verdict references and reply`), not of the checks:

1. `refuter-execution`, attempt 1: `$.evidence[2].ref: file:line` (spec file cited without lines) and a reply with
   two extra paragraphs. Fix: `<output_format>` requires `file:line` for every reference and exactly one reply line.
2. `refuter-execution`, attempt 2: `$.rationale: two to four sentences` (six sentences, including a side remark).
   Attempt 3 of `refuter-defenses` had five sentences. Fix: rationale defined as at most four slots, side
   observations excluded. Final runs: both verdicts valid.
3. The refuter mistook the reviewed tree id in the task for a commit id; the fixture task text now names it a tree id
   (`git rev-parse HEAD^{tree}`).
4. Check harness defect: the child `node --test` inherited `NODE_TEST_CONTEXT` from the outer runner and skipped
   running files; the variable is removed from the child environment.

### Notes

- Verdicts are validated with the reference validator of the shared-contract bolt (design 5.6); validation against
  `integrations/specsmd/src/schema/verdict.schema.json` and the hook-enforced phases happen once those bolts merge
  (calibration and wiring bolts).
- The dry runs ran without `aidlc-hook`, so the Bash read-only allowlist and phase write guards were not in force;
  the recorded `changed-files.txt` shows that each role wrote only its permitted files.
- Re-running a dry run calls the paid API and is non-deterministic; the recorded outputs are the evidence, and the
  checks validate them deterministically.
