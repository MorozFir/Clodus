Fix loop of bolt `paging-core-paginate`, round 1, phase `extending-tests`: write failing repro tests for the
load-bearing findings below and link them in the test plan.

- Load-bearing findings: `f-0c4e7a1b9d23`, `f-7b2d95e04c18` (bodies in
  `memory-bank/bolts/paging-core-paginate/verification/findings.json`).
- Plan: `memory-bank/bolts/paging-core-paginate/vc-01-plan.md`
- Test plan: `memory-bank/bolts/paging-core-paginate/vc-02-test-plan.md`
- Lock: `memory-bank/bolts/paging-core-paginate/verification/test-lock.json` (current epoch 1)
- Stories: `memory-bank/intents/paging/units/paging-core/stories/paginate-list.md`
- Standards: none beyond the conventions in `README.md` and the existing tests.
- Test command: `node --test <files>`; one test: `node --test --test-name-pattern "<name>" <file>`.
