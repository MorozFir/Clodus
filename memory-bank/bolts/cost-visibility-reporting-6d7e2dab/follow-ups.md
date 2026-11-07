# Deferred follow-ups

Human decision: fix HIGH and defer medium/low, recorded by morozfir at CP-C. These items are not part of the selected fix pass.

## f-0125236cc333: Partial transcript TTL metadata becomes a complete aggregate

- Severity: medium; status: ACCEPTED; disposition: deferred.
- Approved by: morozfir; rule: human.
- Rationale: Developer explicitly approved cost-only CP-C option: fix HIGH and defer medium/low; incomplete TTL transcript normalization remains documented estimate limitation pending follow-up.
- Follow-up: Preserve incomplete TTL knowledge end-to-end when only one TTL member is known and aggregate is absent; do not fabricate complete aggregate, known remainder or rate. Add partial-TTL transcript round-trip and reporting regressions.
- Evidence: verification/findings.json and review-findings.md.

## f-9f3d49c49130: Status test accepts no-warning output above threshold

- Severity: low; status: ACCEPTED; disposition: deferred.
- Approved by: morozfir; rule: human.
- Rationale: Developer explicitly approved cost-only CP-C option: fix HIGH and defer medium/low; current status keyword oracle does not prove warning truth value.
- Follow-up: Strengthen status test to assert above/below threshold human text and parsed JSON warning boolean; ensure inverted boolean and no-warning output cannot pass the warning case.
- Evidence: verification/findings.json and review-findings.md.
