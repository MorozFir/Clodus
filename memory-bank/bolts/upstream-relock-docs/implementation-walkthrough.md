---
stage: implement
bolt: upstream-relock-docs
created: 2026-10-11T23:56:00Z
---

## Implementation Walkthrough: upstream-relock

### Summary

The verification guide describes the upstream form of `aidlc-gate lock` merged in bolt `upstream-relock-lock-kind`:
when to use it, the procedure, the acceptance rules and refusals, the epoch entry fields, the human-only treatment and
the known limitations. English and Russian files carry identical content.

### Structure Overview

Section 7 gains an `upstream` row in the lock kind table and a new subsection 7.4 placed before section 8; section 12
adds `lock --upstream` to the list of commands the hook denies in role runs.

### Completed Work

- [x] `docs/en/verification/loop.md` - lock kind row, subsection 7.4, human-only list
- [x] `docs/ru/verification/loop.md` - the same content in Russian

### Key Decisions

- **Subsection inside section 7**: the upstream epoch is a lock kind, so it sits next to the other lock rules instead of a new top-level section; section numbering after 7 is unchanged.
- **Behaviour from code, not from requirements**: removals accepted through the base history (base commit, earlier upstream entry, ref history), the ambiguous-ref refusal and the broadened guard (`upstream`, `$`, backtick) are documented as merged, which goes beyond the FR-1 wording.
- **Refusal messages kept in English in both files**: they are literal command output.
- **Limitations from deferred findings**: f-a59011846bc5, f-b7a4f18dfea2, f-dc3d9e45f0e9 (guard), f-56876a0d3753, f-ae9b3272607e (ref ancestry), f-306bd61451fd (history removals), f-f14d09fc637a (pathspecs).

### Deviations from Plan

None.

### Dependencies Added

None.

### Developer Notes

When the follow-up fix of the gate lands (guard hardening, ref ancestry, literal pathspecs), remove the matching rows of
the limitations table in both files.
