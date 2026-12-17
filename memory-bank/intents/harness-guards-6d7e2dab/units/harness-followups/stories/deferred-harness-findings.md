---
id: deferred-harness-findings
unit: harness-followups
intent: harness-guards-6d7e2dab
status: complete
priority: must
created: 2026-11-07T13:48:35.000Z
assigned_bolt: harness-followups-hardening-6d7e2dab
implemented: true
---

# Story: deferred-harness-findings

## User Story

As a developer, I want the recorded suite and launch defects corrected before dependent work proceeds, so that deferred findings do not become untracked delivery risks.

## Acceptance Criteria

- [ ] **AC-1**: A retry after interruption cannot finalize integration without a passing suite result for the resulting commit. Evidence: regression tests for `f-024b4af89810`; existing assertions and configured thresholds remain unchanged.
- [ ] **AC-2**: The suite trust boundary for merged Makefile/package scripts is explicit and covered by adversarial integration tests; execution cannot silently weaken the configured checks. Evidence: regression tests for `f-840d38a116ef`; existing assertions and configured thresholds remain unchanged.
- [ ] **AC-3**: Finish refuses untrusted ignored content and tracked content differing from the commit, including skip-worktree and assume-unchanged modifications. Ignored untracked content is permitted only by an explicit versioned suite.trusted_ignored_paths entry; absence of that list means no trusted ignored paths. Trusted ignored paths never exempt tracked modifications. Evidence: regression tests for `f-6e724cee72c1`; existing assertions and configured thresholds remain unchanged.
- [ ] **AC-4**: Concurrent add/add model-run records merge without loss and without a conflict. Evidence: regression tests for `f-4efb410a1edf`; existing assertions and configured thresholds remain unchanged.
- [ ] **AC-5**: A staged-only change cannot produce a clean-commit suite pass. Evidence: regression tests for `f-b86911ba92df`; existing assertions and configured thresholds remain unchanged.
- [ ] **AC-6**: Suite extraction errors identify operation/path and preserve the primary outcome when temporary-directory cleanup also fails. Evidence: regression tests for `f-aaf531fd610b`; existing assertions and configured thresholds remain unchanged.
- [ ] **AC-7**: Gate and bolt-type completion hints use the same absolute completion command allowed by the profile. Evidence: regression tests for `f-b4ec9ea2973a, f-21a0bf9dc40e`; existing assertions and configured thresholds remain unchanged.
- [ ] **AC-8**: Completion commands and permission matching work for coordinator paths containing spaces without shell reinterpretation. Evidence: regression tests for `f-798aef6c3aa0`; existing assertions and configured thresholds remain unchanged.
- [ ] **AC-9**: Readiness failures distinguish timeout from non-timeout command errors and preserve useful command diagnostics. Evidence: regression tests for `f-4695f352ccc7`; existing assertions and configured thresholds remain unchanged.
- [ ] **AC-10**: A created terminal with an unusable returned handle is reported with actionable reconciliation evidence and cannot be retried blindly. Evidence: regression tests for `f-f2b17cc5172e`; existing assertions and configured thresholds remain unchanged.

## Verification

Use finding triggers and original report evidence to author failing repro tests before implementation. Suite and launch public entry points are exercised with hermetic temporary repositories and command fixtures. A pre-existing limitation requiring a policy choice must be escalated explicitly, not treated as already corrected.
