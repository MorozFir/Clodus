Verification round 1 of bolt fx-score-summary.

- Bolt id: fx-score-summary
- Round: 1
- base_commit: {{BASE_COMMIT}}
- reviewed_tree: {{REVIEWED_TREE}}
- Diff: `git diff {{BASE_COMMIT}} {{REVIEWED_TREE}}`
- Changed files: src/score.js, src/score.test.js, memory-bank/bolts/fx-score-summary/vc-02-test-plan.md
- Stories (edge cases in the "Edge Cases" table): memory-bank/intents/fx/units/stats/stories/score-summary.md
- Coding standards: memory-bank/standards/coding-standards.md
- Tests: src/score.test.js (run with `node --test src/`)
- Green gate report: passed; 3 tests, 0 failures
- Previous ledger projection: none (round 1)
- Output path: {{OUTPUT_PATH}}
