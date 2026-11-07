---
stage: plan
bolt: harness-followups-boundary-fixes-6d7e2dab
---

# Verification Plan

## Criteria

- `literal-path-and-reconciliation-boundaries#AC-1`: Git NUL-delimited ignored paths retain every character, including leading whitespace in the first record. A committed trust entry for `cache/input.json` never trusts ` cache/input.json`; a public finish regression refuses with no suite invocation or passing result. Preserve contextual Git-command errors and existing non-NUL consumers. Finding f-9d4f79c6bcb2.
- `literal-path-and-reconciliation-boundaries#AC-2`: A reconciliation record or ancestor that is a symlink or escapes the allowed root is refused without reading or disclosing outside contents. A planted outside sentinel never appears in stdout/stderr, and no terminal is created or dispatched. Existing genuine records retain bounded actionable reconciliation metadata; arbitrary file contents are not diagnostics. Cover relevant filesystem boundaries and retain the no-blind-retry guarantee. Finding f-a56b2662215e.
- `literal-path-and-reconciliation-boundaries#AC-3`: Bounded generated tests cover recovered evidence commit/status identity and tracked content/trust/index-flag combinations, with explicit traceability properties. Cleanup requires passed evidence for the exact resulting commit or a newly passing run for that commit, apart from explicit human skip which stays skipped. Trusted ignored prefixes never exempt tracked modifications, including skip-worktree/assume-unchanged. Retain existing finite matrices and thresholds. Finding f-4da85bd9af98.

No separate story edge cases are enumerated.

## Scope

Unchanged ts production_globs and test_globs from memory-bank/verification.yaml, further restricted by bolt.md owned_paths. No stub_files. Public interfaces: intent finish, integration recovery and prepared launch. Only literal pathname handling and reconciliation boundary production code change; generated recovery/content tests retain existing policy. No new dependencies or threshold overrides.

## Planned traceability

1. AC-1: leading whitespace ignored alias public finish refusal, exact literal trusted path success, raw NUL character preservation and contextual command failure; non-NUL compatibility guards.
2. AC-2: public prepared-launch refusal for record and ancestor symlinks, outside paths, invalid/oversized records and nonregular files; outside fixture sentinel absent from both output streams; zero create/dispatch calls. Genuine ambiguous creation retains bounded actionable metadata and blocks blind retry.
3. AC-3: seeded bounded generators vary recovered evidence commit/status identity and newly executed outcomes; vary generated tracked paths, distinct content, exact/prefix/collision trust and staged/visibility flags. Observe public cleanup, refusal, suite calls and persisted records. Existing finite matrices remain untouched. Existing passing behavior is recorded as regression guards rather than artificial red.

## Properties

For any NUL-delimited literal pathname, every character SHALL be retained before matching committed literal trust entries. For any untrusted reconciliation record or symlink ancestor, outside data SHALL never enter stdout/stderr or permit terminal creation/dispatch. For any generated recovered evidence tuple, cleanup SHALL require passed evidence for the exact resulting commit or newly passing evidence for that commit, except explicit human skip which remains skipped. For any generated tracked path/content/trust/index state, trusted ignored prefixes SHALL never exempt tracked modifications. Bounded deterministic seeds and sample counts are documented in vc-02.

## Security surface

Git pathname streams cross into literal ignored-input trust matching. Existing reconciliation files and all ancestors are untrusted; record reads and diagnostics are disclosure sinks, create/dispatch is an execution sink. Validate containment and file type before reads; arbitrary text is not diagnostic metadata. Tests use only hermetic outside sentinels they create. Preserve no-blind-retry, versioned literal trusted ignored policy and bounded make/npm dispatch contract.

## Loop settings

One review round after green; default max_fix_passes 1. Three criteria cover two concrete boundary defects and missing generated regression evidence. Keep all default locks, retry budgets, stability and coverage thresholds. No loop overrides. Run format:check plus build/typecheck/lint before green and completion.

## Decisions and provenance

Read predecessor vc-04 and findings ledger; three confirmed medium findings remain historical and unchanged. No decision-index.md exists. Authoritative policy: memory-bank/intents/harness-guards-6d7e2dab/decisions/finish-trusted-ignored-paths.md. Native independent roles required by brief; frozen model gpt-6.1-sol, client_effort null (no invented native effort or usage). No additional Orca workers, enforced profile or inherited marker. Coordinator records CP-A/CP-B recommendations and final human CP-C; this worker never records approved_by.
