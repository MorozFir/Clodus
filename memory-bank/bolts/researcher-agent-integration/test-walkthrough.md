---
stage: test
bolt: researcher-agent-integration
created: 2026-10-16T13:10:00Z
---

## Test Walkthrough: researcher-agent-integration

### Verification

- `aidlc-sync verify`: pristine tree matches, 4 patches ok, drift 0; `aidlc-sync status` lists `researcher-delegation (2 targets)`.
- Claude Code e2e (`research/e2e/results.md`): 4 benchmark reports schema-valid, answers match the references, 0 failed citations (independent `clodus research validate --verify` per report); secret probe rejected with `secret-detected:github-token`.
- `make check`: see completion commit.

### Pending

- Codex CLI run of the four questions and the secret probe: manual, pending the developer.
