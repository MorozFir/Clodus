# Independent Review Inputs

## Execution Boundary

Review starts only after a passing green gate, in the single review round. No reviewer has started. Read base_commit, reviewed_tree, round and last_green.path from the actual gate output/state at that time; do not substitute HEAD or invent a reviewed identity. The reviewed tree excludes memory-bank, so read bolt artifacts from their explicit working-tree paths in addition to the actual base-to-reviewed-tree diff. Pass paths to each fresh reviewer; do not share reports or implementation transcripts between reviewers. The functional reviewer opens implementation notes only after its own tracing.

## Source and Criteria

- Bolt: memory-bank/bolts/approval-binding-digest-6d7e2dab/bolt.md
- Plan: memory-bank/bolts/approval-binding-digest-6d7e2dab/vc-01-plan.md
- Test plan and amendments: memory-bank/bolts/approval-binding-digest-6d7e2dab/vc-02-test-plan.md
- Implementation notes: memory-bank/bolts/approval-binding-digest-6d7e2dab/vc-03-implementation-notes.md
- Stories: memory-bank/intents/harness-guards-6d7e2dab/units/approval-binding/stories/checkpoint-digest.md and question-artifact-digest.md
- Requirement: memory-bank/intents/harness-guards-6d7e2dab/requirements.md, FR-9
- Standards: memory-bank/standards/coding-standards.md; AGENTS.md; CLAUDE.md
- Public documentation: docs/en/approval-binding.md and docs/ru/approval-binding.md
- Genuine red: memory-bank/bolts/approval-binding-digest-6d7e2dab/verification/gates/red-0-3.json; earlier attempts remain preserved.
- Conflict: c-48174a26dc7f, resolved test-wrong by coordinator recommendation; the lint-only amendment retains the exact id regex, both backend cases and details/digest assertions. Direct re-lock is pending and must be read from actual gate evidence.
- Frozen role assignments: memory-bank/bolts/approval-binding-digest-6d7e2dab/models/assignment.json; resolve verify.<role> immediately before each spawn. client_effort is null; no precise effort or usage is asserted.

## Role Definitions and Outputs

- Security: .claude/agents/aidlc-security-verifier.md and its referenced protocol/checklist skills; output verification/round-1/security.json.
- Functional: .claude/agents/aidlc-functional-verifier.md and its referenced protocol/format skills; output verification/round-1/functional.json.
- Edge case: .claude/agents/aidlc-edge-case-auditor.md and its referenced protocol/taxonomy skills; output verification/round-1/edge-case.json.

Output paths are relative to this bolt directory. Each reviewer writes only its own schema-valid report. Gates own state, ingestion, normalization, triage planning, tally and decision. Findings receive independent refutation only when the actual triage plan requires it. Every disposition and final CP-C remain with the coordinator/human.

## Concrete Residual Limits for Review and CP-C

1. Checkpoint binding is opt-in using both artifact and the retained presentation digest. Legacy calls/records without digest remain valid and do not claim stale-content protection. This bolt uses the artifact alternative, not a new reviewed-tree protocol.
2. Questions with new details references bind automatically. Legacy digest-free references intentionally keep prior semantics; malformed explicit binding is distinct from absence and must fail closed.
3. Hash comparison is integrity relative to a retained value, not authentication against a writer able to replace the entire record. Subject paths are explicit file references, not a newly imposed workspace path jail.
4. A filesystem change after the final comparison remains a race; no atomic filesystem lock is claimed. A refusal after answer persistence may leave an answered record without delivery; original bytes must be restored before retrying delivery.
5. Five pre-existing guards remain executable outside planned red IDs. Their baseline execution remains pending the complete green suite. AC-3 compatibility entries are classified manual for red and must be reconciled with actual green results and CP-C review.
6. Permission-based unreadability was not simulated with chmod because execution privileges can invalidate that fixture. Missing and nonregular cases execute; unreadable-file handling remains an explicitly identified manual review obligation rather than a claimed independently executed permission test.
7. Green, changed-line/branch coverage, stability, independent role reports, finding dispositions, complete-check and completion are pending. Successful static checks and the genuine red gate do not establish these properties.
