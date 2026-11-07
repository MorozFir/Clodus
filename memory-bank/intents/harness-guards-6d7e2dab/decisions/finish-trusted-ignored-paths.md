# Trusted ignored inputs for intent finish

- Decided at: 2026-11-07T15:54:58Z
- Approved by: Egor Morozov
- Source: developer selected option 1 for conflict c-9d72d42bb953.
- Criterion: deferred-harness-findings#AC-3.

## Contract

The committed memory-bank/git.yaml may declare suite.trusted_ignored_paths, an explicit list of repository-relative literal file paths or literal directory prefixes ending in /. There are no automatic exemptions, wildcard matching or implicit trust derived from .gitignore. An absent list is empty. Only ignored untracked paths matched by the committed list may be excluded from the finish refusal; staged, ordinary untracked and tracked content modifications remain refused regardless of matching entries or index visibility flags.

Entries must be nonempty and normalized within the repository: reject absolute paths, parent traversal, repository-root/all-content entries, wildcard syntax and Git metadata paths. Matching uses complete path segments, not textual prefix collisions. Invalid configuration fails closed with contextual errors. Trust cannot escape the repository root through symlinks. A local uncommitted policy edit must not expand the trust used to accept a pass or reuse suite evidence.

Dependencies, generated output and local settings are permitted only when explicitly listed in committed project configuration. The project-specific list must be visible for review; do not silently exempt all conventional directory names or trust arbitrary ignored files. Do not add broad repository-wide prefixes merely to make finish pass. Keep existing suite commands and all gate thresholds unchanged.

The result proves committed tracked source under explicitly declared trusted local inputs; it does not claim immutable dependency/output identity or hermetic execution. The bounded dispatch contract of AC-2 remains unchanged. A human skip is separate, remains explicit, and is never passing evidence.

## Required verification

Add public finish and configuration regression tests for a committed trusted dependency/build/local-setting fixture succeeding; an absent/empty list and unknown ignored input refusing; exact file versus directory segment matching; unsafe/invalid entries; local policy edits not broadening trust; and tracked skip-worktree/assume-unchanged modifications refusing even under a trusted prefix. Preserve the existing untrusted ignored-content test and all other locked assertions. Retain the original ordinary-project failure and conflict evidence.

The old oracle lacked the trusted/untrusted distinction. Amend tests through supported test-wrong resolution and a new lock epoch, using a separate test-author before returning to the implementer. No bolt abort, new review round, threshold change or skip is authorized.
