# Execution contexts

The bolt uses its frozen Codex assignment. Native role contexts are authorized by coordinator message `msg_5933054662bf`; no additional Orca workers are started. The runner records `profile_enforced: false`: this run does not claim an enforced permission profile or inherited worker marker. Role and stage boundaries are applied explicitly.

- Plan: construction session; CP-A recorded by coordinator, `msg_1c366c8d05d3`.
- Test author: native context `/root/test_author`, requested model `gpt-6.1-sol` from `aidlc-models resolve --stage verify.test-author --bolt harness-followups-hardening-6d7e2dab --json`, source `frozen`, `client_effort: null`; no effort override supplied. It receives only test-author inputs and writes owned tests plus `vc-02-test-plan.md`.

Native usage and exact runtime effort are not provided by the collaboration interface; no precise values are inferred or fabricated. Historical prerequisite assignments and model-run records remain unchanged. Gate-owned files are written only by supported gate commands. Additional completed role contexts will be listed with their scope and output paths.
