---
stage: test
bolt: routing-docs-guide-5036d961
created: 2026-12-15T10:40:00Z
---

## Test Report: routing-docs

### Summary

- **Tests**: documentation only; no runtime tests. Checks: example validation, link check, section comparison.
- **Coverage**: not applicable

### Test Files

- [x] none; checks run by command

### Acceptance Criteria Validation

- ✅ **AC-1**: both pages have the same 9 second-level sections in the same order.
- ✅ **AC-2**: the `yaml` example of the page was extracted to a scratch project and `aidlc-models doctor` exited 0 (warning only: discovery not run for `claude-code`); adding `verify.security-verifier` to `stages` is refused with exit 5 naming the stage.
- ✅ **AC-3**: relative links of both pages resolve; links to the page added to both guides and both README files.

### Issues Found
None.

### Notes
`aidlc-models discover --client opencode` and `aidlc-run fallback` options were not executed; they are documented from the sources.
