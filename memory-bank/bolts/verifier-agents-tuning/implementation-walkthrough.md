---
stage: implement
bolt: verifier-agents-tuning
created: 2026-10-08T17:47:28Z
---

## Implementation Walkthrough: verifier-agents-tuning

### Summary

The functional verifier and the finding refuter grade test coverage findings by what a regression would cost, the
functional verifier reports one finding per root cause and turns scope questions into `needs_decision`, the refuter
checks that a backstop covers the target before relying on it, the corpus carries the reviewed labels of run 1, and
calibration run 2 measures the result. Functional precision on clean controls rose from 0.25 to 1.00 with recall
unchanged; refuter agreement rose from 0.71 to 0.94.

### Changes per story

| Story | Files | Change |
|-------|-------|--------|
| functional-severity-root-cause | `.claude/agents/aidlc-functional-verifier.md`, `.claude/skills/aidlc-findings-format/SKILL.md` | coverage rule in both rubrics (untested clause or edge case with observed main behavior -> low; medium only for an oracle that lets the main behavior regress and a missing property test of an invariant criterion); root-cause and scope rules; example of a deliverable of another bolt |
| refuter-coverage-severity | `.claude/agents/aidlc-finding-refuter.md` | coverage bullet in the severity rubric (`lower-one` to low, `none` for the two medium cases); backstop rule with the test-lock example |
| calibration-corpus-label-review | `memory-bank/verification-calibration/corpus/{clean-heading-anchors,clean-parameterized-search,clean-retry-backoff,clean-wiki-page-contained,race-lazy-cache}/`, `tools/lib/{corpus,score,report}.mjs`, `runbook.md` | tests and traceability per accepted label; `Store.Read` with absolute root and `filepath.Rel` containment; race label `cache.go:3-35`; `debatable` incidental label |
| verifier-calibration-rerun | `memory-bank/verification-calibration/results/2026-10-08/`, `reports/2026-10-08-calibration.md` | run of 16 fixtures (48 verifier, 102 refuter runs), notes with the comparison to run 1 |
| calibration-results-docs | `docs/{en,ru}/verification/roles.md`, `memory-bank/bolts/verification-docs-loop/checks/docs.test.mjs` | section 7 with both runs; documentation check asserts report links and values |

Coordinator-approved additional change: `docs/{en,ru}/verification/configuration.md` link section 3.6 through one
explicit anchor, which fixes the documentation check "configuration: same inline code and links per section" that
failed on the topic branch.

### Decisions

- Role files and corpus were committed before the run, so the manifest records the tuned prompt hashes and a clean
  repository commit.
- No label was changed after run 2; its new clean-control findings are proposed for label review in the notes.
- pass^3 on the subset was not run: the run hit a session limit once and redid all fixtures after the reset.
- The edge-case auditor and its taxonomy skill are unchanged (report 2026-10-06, recommendation 4).

### Deviations

- Calibration scratch directory `/tmp/claude-1000/ws-runs` instead of the session scratchpad, because the runbook asks
  for a neutral directory name visible to the roles.
