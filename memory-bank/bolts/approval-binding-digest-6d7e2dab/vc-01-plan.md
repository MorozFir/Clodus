---
stage: plan
bolt: approval-binding-digest-6d7e2dab
---

# Verification Plan

## Criteria

- `checkpoint-digest#AC-1`: **Given** a checkpoint, **When** `aidlc-gate checkpoint` records an approval, **Then** the digest of the reviewed tree or artifact is stored with `approved_by`
- `checkpoint-digest#AC-2`: **Given** content changed after presentation, **When** the approval is recorded, **Then** it is refused and names the subject
- `checkpoint-digest#AC-3`: **Given** a state file without a digest, **When** it loads, **Then** it stays valid
- `question-artifact-digest#AC-1`: **Given** a question that names an artifact, **When** it is asked, **Then** its SHA-256 is stored
- `question-artifact-digest#AC-2`: **Given** a changed artifact, **When** `aidlc-run answer` runs, **Then** it refuses and names the artifact
- `question-artifact-digest#AC-3`: **Given** a question without an artifact, **When** `aidlc-run answer` runs, **Then** it behaves as before

No story edge cases are enumerated separately.

## Public contract and presentation

Checkpoint artifact binding uses optional paired flags `--artifact <path> --expected-digest <sha256>` on `aidlc-gate checkpoint`. A presenter computes SHA-256 over the exact reviewed artifact bytes, retains that expected value, and passes it with the same subject on approval. The command resolves the artifact relative to its invocation directory, reads bytes and compares the expected value before any decision event, approval or phase write. A match stores `digest: {algorithm: "sha256", value: <64 lowercase hex>, subject: {kind: "artifact", path: <absolute path>}}` alongside approved_by. Missing/unreadable/nonregular artifacts and mismatches refuse naming the subject, without echoing contents. Invalid hex or partial flag pairs are usage errors. Rejection with binding flags is refused as invalid usage. Existing checkpoint calls without these flags retain their behavior and do not claim protection against changes since presentation. Legacy state lacking digest stays valid. Artifact binding satisfies the story's reviewed-tree-or-artifact alternative; this bolt does not add a new tree hashing protocol.

Questions bind existing `--details` files automatically on ask. Resolve to a stable absolute subject and hash exact bytes before log/transport side effects, preserve digest through parsing, log folding and both bridges. Optional digest has the same shape as checkpoint digest. Validate digest shape and require its subject path to match details; malformed explicit binding cannot silently become legacy. Verify before appending an answer and again before delivery/redelivery (including wake-only delivery), refusing stale, missing, unreadable or changed subjects with no artifact contents in diagnostics. A failed delivery-time recheck may follow an already recorded answer; it must not deliver that answer and remains refused until the originally bound bytes are restored. Confirm-delivery does not transmit an answer. No-details and legacy digest-free questions keep existing behavior. Digest is an integrity comparison against recorded presentation, not authentication of a writer who can modify the whole record.

## Scope

Default ts profile production_globs `integrations/specsmd/src/**/*.ts`; test_globs from memory-bank/verification.yaml remain unchanged. Further restrict writes to bolt.md owned_paths: commands-lifecycle*.ts, loop/types.ts, loop/state.ts, loop/gate-cli.ts, run/questions/**, docs/en/approval-binding.md and docs/ru/approval-binding.md. The coordinator authorized and recorded the state/CLI/docs extension in reply msg_0a1ab95f7651. No stub files, no dependencies, no suite definition changes. Existing callable CLI interfaces suffice for test authoring without stubs.

## Planned traceability

1. checkpoint-digest#AC-1: public checkpoint accepts presented artifact hash, persists digest with named approver, state reload accepts it; malformed and partial bindings fail before writes.
2. checkpoint-digest#AC-2: changed, deleted and nonregular artifact refusals name subject, preserve state and decision log; deterministic generated distinct-byte pairs reject stale expected hashes.
3. checkpoint-digest#AC-3: legacy state validation and public legacy checkpoint behavior remain valid. Initially passing guards are documented as manual red-gate evidence with executable regression tests; no artificial failures.
4. question-artifact-digest#AC-1: public ask persists SHA-256 exact bytes and subject; bridge/parser/log roundtrips retain the binding; malformed explicit bindings fail closed.
5. question-artifact-digest#AC-2: public answer refuses changed/deleted details before answer append; delivery/redelivery and wake-only recheck reject stale bytes; deterministic generated distinct-byte pairs; no outside file sentinel disclosure.
6. question-artifact-digest#AC-3: public no-artifact and legacy answer behavior; initially passing guards use documented manual red evidence while retained executable regression tests run in green.

## Properties

For any distinct generated original and replacement byte sequences, a checkpoint using the original presented digest SHALL refuse replacement bytes without recording approval. For any such question details change, answer SHALL refuse before answer append or delivery, and redelivery SHALL not deliver stale content. Use bounded seeded fast-check generators and explicit test-plan links. No tautological hash-only tests stand in for executing public handlers.

## Security surface

Filesystem paths and bridge/log input are untrusted. Digest parsing and subject identity cross persistence boundaries; approvals, decision events, answer append and external delivery are sinks. Fail closed for malformed explicit digests and file errors; no arbitrary contents in messages. Read regular files only, avoid blocking special files, distinguish legacy absence from invalid presence. Check before irreversible side effects; filesystem changes after the final check remain an operational race, not a claim of atomic filesystem locking.

## Loop settings

One review round after green; default max_fix_passes 1, retry budgets, stability and coverage thresholds unchanged. Six acceptance criteria concern two persistence boundaries, requiring independent test-author and implementer plus security, functional and edge-case reviews and refutation where required. Frozen assignment gpt-6.1-sol, client_effort null; do not invent precise effort or usage. No loop overrides.

## Validation and checkpoints

Use shared test-run serialization for every test invocation; gates acquire the project lock. Run build, typecheck, lint and full format:check before green and completion, plus applicable project checks. Preserve all gate attempts and counterexamples. Each stage commits through aidlc-git. Coordinator records CP-A/CP-B recommendations; CP-C remains human. No approval is recorded by this worker. No decision-index.md exists; coding-standards.md and FR-9 were read. Existing prepared bolt/models/construction-log metadata is retained in the stage commit.
