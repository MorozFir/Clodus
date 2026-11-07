# Execution contexts

This bolt uses the frozen assignment models/assignment.json. Dedicated native contexts execute test authoring, implementation, three independent verifier roles and any required independent refutation. Each role is resolved with aidlc-models immediately before launch. Frozen client_effort is null; no precise native effort, token usage or inherited permission profile is asserted. Historical assignments and usage remain unchanged.

The bolt executor owns stage records, gate commands, commits and reporting. CP-A and CP-B recommendations and human CP-C/dispositions are recorded by the coordinator. No additional Orca helper workers are started. The supported one-step client does not exercise the vulnerable live prepared-launch path; tests use hermetic fixtures and fabricated outside sentinels.

- CP-A: coordinator message msg_bc142bd84573 confirms recommendation, phase planning, round 0; this executor opened test-authoring afterward.
- Test author: /root/test_author, requested gpt-6.1-sol after frozen verify.test-author resolution, no effort override. Scope: additive owned tests and vc-02-test-plan.md; source and gate records remain read-only. Test properties distinguish genuine initial defects from initially passing guards.

- Initial red attempt 1 returned exit_code 3, problems []; direct repros classified assertion, two fast-check wrappers classified panic. Separate test-author corrected representation with fc.check while preserving seeds, generated inputs and behavioral assertions. It also replaced generated invalid trust declarations with the valid literal cache/ prefix; special characters remain in the tested pathname. The original gate report is unchanged.
- Generator inspection with fast-check sample at the documented seeds confirms all seven reconciliation classes occur in 21 draws; all four trust classes and all four index states occur in 24 draws; all four historical evidence statuses and both booleans for exact identity, execution outcome and explicit skip occur in 24 recovery draws. This sampling inspection is not a substitute for the public command property executions or the retained finite matrices.
