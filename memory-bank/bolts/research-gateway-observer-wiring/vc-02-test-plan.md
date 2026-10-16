---
stage: test
bolt: research-gateway-observer-wiring
created: 2026-10-16T13:00:00Z
---

# Test Plan - research-gateway

## Summary

20 test functions in 4 new test files, 2 of them property tests with fixed `math/rand` seeds (no new dependency), 5 manual
criteria. No existing test file is edited. Tests are written from `observer-plan#PC-1 .. PC-7` of `vc-01-plan.md`; every planned
test of the "Planned Traceability" table is present, plus `TestLimiterObserver_PropertyLastFailureIsLastRealReason` and
`TestTracker_PropertySessionIDsAreSharedInsideGraphAndDistinctBetweenGraphs` (the two properties of the plan). Tests are hermetic:
temporary directories with a real `state.db`, fake clock in the unit tests, provider doubles from `testutil`, no network.

Two stub files compile and return zero values or the sentinel. Module wiring (`module.go`, `service.go`, `tools.go`) is untouched,
so wiring failures show as assertion failures. Against the stubs every new test fails by assertion or by `ErrNotImplemented`.
All pre-existing tests of `internal/research/...` still pass.

## Tests

- `internal/research/ratelimit/observer_test.go` - observer records provider failure reasons with the attempt time, rejection reasons (no quota), decorator plus observer leave one row, ignores served and cancelled outcomes, stores after the request context ended, returns the storage error wrapped, property of the last real reason (observer-plan#PC-1, PC-3, PC-4) - 7 tests
- `internal/research/ratelimit/session_test.go` - tracker and service share the session id in one graph, generated id without `tools.Module`, id provided by the graph, `usage --session` of another graph, default session of the process, property of shared and distinct ids (observer-plan#PC-5, PC-6) - 5 tests
- `internal/research/tools/session_test.go` - `tools.SessionID` created once per graph, id given to the service through the fx inputs and `WithSessionID` (observer-plan#PC-5) - 2 tests
- `internal/research/observer_wiring_test.go` - application graph (`research.Module`): provider failure reasons in the usage report, success keeps the failure, guard reason as last failure, guard rejection consumes no quota, `usage --session` across graphs (observer-plan#PC-1, PC-2, PC-6) - 5 tests

## Stubs

- `internal/research/tools/session.go` - `type SessionID string`, `NewSessionID()` returns the empty id, `(*Service).SessionID()` returns "".
- `internal/research/ratelimit/observer.go` - `(*Limiter).Observer()` returns an observer that returns `ErrNotImplemented`.

## Traceability

```yaml aidlc-traceability
schema: aidlc-traceability/v1
criteria:
  "observer-plan#PC-1":
    tests:
      - "internal/research/observer_wiring_test.go::TestWiring_ProviderFailureReasonIsLastFailureInUsageReport"
      - "internal/research/ratelimit/observer_test.go::TestLimiterObserver_RecordsProviderFailureReason"
      - "internal/research/observer_wiring_test.go::TestWiring_SuccessDoesNotClearLastFailure"
  "observer-plan#PC-2":
    tests:
      - "internal/research/observer_wiring_test.go::TestWiring_GuardRejectionReasonIsLastFailure"
      - "internal/research/observer_wiring_test.go::TestWiring_GuardRejectionConsumesNoQuota"
  "observer-plan#PC-3":
    tests:
      - "internal/research/ratelimit/observer_test.go::TestLimiterObserver_RecordsRejectionReason"
      - "internal/research/ratelimit/observer_test.go::TestLimiterObserver_RejectionRecordedByDecoratorAndObserverLeavesOneRow"
  "observer-plan#PC-4":
    tests:
      - "internal/research/ratelimit/observer_test.go::TestLimiterObserver_IgnoresServedAndCancelledOutcomes"
      - "internal/research/ratelimit/observer_test.go::TestLimiterObserver_StoresReasonAfterRequestContextEnds"
      - "internal/research/ratelimit/observer_test.go::TestLimiterObserver_StorageErrorIsReturnedWrapped"
  "observer-plan#PC-5":
    tests:
      - "internal/research/tools/session_test.go::TestSessionID_IsGeneratedOncePerGraph"
      - "internal/research/tools/session_test.go::TestService_SessionIDComesFromTheProvidedValue"
      - "internal/research/ratelimit/session_test.go::TestTracker_SessionIDEqualsServiceSessionID"
      - "internal/research/ratelimit/session_test.go::TestTracker_WithoutToolsModuleGetsGeneratedSessionID"
  "observer-plan#PC-6":
    tests:
      - "internal/research/observer_wiring_test.go::TestWiring_UsageSessionFlagReportsRequestsOfServiceSession"
      - "internal/research/ratelimit/session_test.go::TestUsageCommand_SessionOfAnotherGraphIsReported"
      - "internal/research/ratelimit/session_test.go::TestUsageCommand_DefaultSessionStaysTheProcessSession"
  "observer-plan#PC-7": { manual: "behaviour unchanged by this bolt; checked by the existing suites of the guard, rate-limit and routing bolts in every green gate run (no new test can fail before implementation)" }
  "provider-usage-report#AC-1":
    tests:
      - "internal/research/observer_wiring_test.go::TestWiring_ProviderFailureReasonIsLastFailureInUsageReport"
      - "internal/research/observer_wiring_test.go::TestWiring_UsageSessionFlagReportsRequestsOfServiceSession"
      - "internal/research/ratelimit/session_test.go::TestTracker_SessionIDEqualsServiceSessionID"
      - "internal/research/ratelimit/observer_test.go::TestLimiterObserver_RecordsProviderFailureReason"
  "free-api-rate-limits#AC-1":
    tests:
      - "internal/research/ratelimit/observer_test.go::TestLimiterObserver_RecordsRejectionReason"
  "free-api-rate-limits#AC-2":
    tests:
      - "internal/research/ratelimit/observer_test.go::TestLimiterObserver_RecordsRejectionReason"
  "free-api-rate-limits#AC-3": { manual: "behaviour unchanged by this bolt; checked by the existing suites of the guard, rate-limit and routing bolts in every green gate run (no new test can fail before implementation)" }
  "free-api-rate-limits#AC-4": { manual: "behaviour unchanged by this bolt; checked by the existing suites of the guard, rate-limit and routing bolts in every green gate run (no new test can fail before implementation)" }
  "free-api-rate-limits#EC-1": { manual: "behaviour unchanged by this bolt; checked by the existing suites of the guard, rate-limit and routing bolts in every green gate run (no new test can fail before implementation)" }
  "outbound-secret-guard#AC-1":
    tests:
      - "internal/research/observer_wiring_test.go::TestWiring_GuardRejectionReasonIsLastFailure"
  "outbound-secret-guard#AC-2":
    tests:
      - "internal/research/observer_wiring_test.go::TestWiring_GuardRejectionConsumesNoQuota"
  "outbound-secret-guard#AC-3":
    tests:
      - "internal/research/observer_wiring_test.go::TestWiring_GuardRejectionReasonIsLastFailure"
  "outbound-secret-guard#EC-1": { manual: "behaviour unchanged by this bolt; checked by the existing suites of the guard, rate-limit and routing bolts in every green gate run (no new test can fail before implementation)" }
properties:
  - { ref: "observer-plan#PC-1", test: "internal/research/ratelimit/observer_test.go::TestLimiterObserver_PropertyLastFailureIsLastRealReason" }
  - { ref: "observer-plan#PC-5", test: "internal/research/ratelimit/session_test.go::TestTracker_PropertySessionIDsAreSharedInsideGraphAndDistinctBetweenGraphs" }
extensions: {}
```

## Properties

- `observer-plan#PC-1`: for any sequence of outcomes `(provider id, reason, called)` the stored last failure of each provider is the reason of its last outcome that is neither empty nor `cancelled`, never empty - `internal/research/ratelimit/observer_test.go::TestLimiterObserver_PropertyLastFailureIsLastRealReason`; generator: fixed-seed `math/rand`, 30 iterations of up to 12 outcomes over 3 providers, reasons from {empty, cancelled, error, timeout, rate-limit, secret-detected:rule-1}
- `observer-plan#PC-5`: for any two graphs the session ids of tracker and service are equal inside a graph and different between graphs - `internal/research/ratelimit/session_test.go::TestTracker_PropertySessionIDsAreSharedInsideGraphAndDistinctBetweenGraphs`; generator: fixed-seed count of 2..5 application graphs

## Manual Criteria

Criteria whose behaviour this bolt does not change (`observer-plan#PC-7`, `free-api-rate-limits#AC-3`, `#AC-4`, `#EC-1`, `outbound-secret-guard#EC-1`) are marked manual in the traceability block: their tests already pass and cannot fail before implementation, so the red gate would reject them. They are checked by the existing suites in every green gate run.

## Extensions

None yet.
