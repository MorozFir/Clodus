---
stage: implement
bolt: autonomous-guard-hardening-3bf017c1
created: 2026-12-15T21:45:00Z
---

## Implementation Walkthrough: autonomous-guard

### Summary

Commands whose action or `--confirm` word is known only at run time are now classified as unreadable push-mr commands
and denied by the hook and by `decide-allowed`. A new hook guard denies session writes that change the autonomy level.

### Structure Overview

The classification stays in the shared push-mr predicate. The level guard is one module used by the native write path
and by the Bash path, independent of active bolts.

### Completed Work

- [x] `integrations/specsmd/src/autonomy/publish-policy.ts` - unreadable push-mr classification and its denial
- [x] `integrations/specsmd/src/hook/autonomy-level-guard.ts` - level files, level comparison, denial text
- [x] `integrations/specsmd/src/hook/bash-rules.ts` - shell and inline-code writes of the level files
- [x] `integrations/specsmd/src/hook/pre-tool-use.ts` - native writes, and Bash calls outside a work tree
- [x] `integrations/specsmd/src/hook/mcp-controls.ts` - path canonicalisation exported for reuse

### Key Decisions

- **Literal reading first**: run-time words are examined only when the literal words name no push-mr command, so
  decisions on literal lines do not change.
- **Fail closed**: a dry-run publish with a dynamic `--intent` value, `NotebookEdit` and uncomputable or unparsable
  content of a level file are denied (accepted by the coordinator at the plan checkpoint).

### Deviations from Plan

- Bolt type changed to `simple-construction-bolt` after the tests were written; the verification loop was aborted and
  no review round ran.

### Dependencies Added

None

### Developer Notes

- Not covered: script files, tree-wide git commands without an active bolt, write targets held in variables.
- `aidlc-git` global options in front of the command path (`aidlc-git --log-level debug publish ...`) are read by the
  existing literal classification as another command; this predates the bolt and is not changed.
