# Deferred Follow-up

## f-15c8b005415f

- Status: ACCEPTED, resolution kind deferred; approved by morozfir, decided_by human, rule human, at CP-C on 2026-11-07T20:21:33Z.
- Severity medium, confidence 0.9; category partial-failure, introduced; no reclassification or severity change.
- Reviewed tree: e3c5e8c7708580ed89b2722bb1de567c173216f2.
- Location: integrations/specsmd/src/run/questions/bridge-orca.ts:415, wakeAsker. Full original evidence, trigger and refutation are preserved in verification/findings.json and verification/round-1/triage/f-15c8b005415f.independent.json.

## Human Resolution

Rationale: Developer explicitly approved deferral at CP-C; medium partial-failure can duplicate an already delivered reply after artifact restoration, documented as residual behavior. Green and review otherwise pass; checkpoint opt-in, legacy compatibility, filesystem race and unreadability review limitations acknowledged.

Follow-up: Create approval-binding delivery-receipt follow-up: persist replied=true and asker metadata before returning post-reply digest refusal; preserve refusal and suppress wake; deterministic tests mutate details after reply and during terminal wait, restore bytes, then assert exactly one total reply and wake-only recovery.

## Trigger and Current Failure

Start with a bound Orca question whose details match the recorded digest. Let orchestration reply succeed with an asking terminal. Change or remove details after the reply or inside the terminal-wait fixture before it returns. The later digest check throws before the delivery receipt is persisted. Restore the original bytes and request redelivery; without replied/asker metadata the current path posts the reply again instead of waking only.

## Expected Regression Tests

1. Seed matching details and a bound question; use deterministic local transport fixtures, not a live external call.
2. Exercise two boundaries separately: mutate details after the successful reply, and mutate them while terminal wait completes before the second wake check.
3. The initial answer must refuse, preserve the completed reply receipt with replied:true and the actual asker, and perform no terminal send/wake. Retain subject-naming diagnostics without artifact contents.
4. Restore exactly the original bytes and redeliver. Across both calls assert exactly one total orchestration reply and successful wake-only recovery with one terminal send. A repeated reply is the failing expectation for the current code.
5. Keep this outcome distinct from checks before any reply; stale content must still prevent new delivery there. Preserve existing final/pending delivery semantics.

These boundary-specific repro tests were proposed by review and not executed or added to the completed bolt. A future independently planned change must add genuine failing regression evidence before changing production behavior; no new intent, unit, bolt or story identifier is allocated here.
