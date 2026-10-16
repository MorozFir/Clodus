---
stage: test
bolt: orca-live-check-launcher-ba4ddd98
created: 2026-10-11T21:00:00Z
---

## Test Walkthrough: orca-live-check

The function was extracted from the script and evaluated with node:

| Criterion | Input | Result |
|-----------|-------|--------|
| AC-1 | AIDLC_GIT_BIN unset, cwd in this work tree | `<work tree>/integrations/specsmd/bin/aidlc-git` |
| AC-2 | AIDLC_GIT_BIN=/custom/aidlc-git | `/custom/aidlc-git` |
| AC-3 | AIDLC_GIT_BIN unset, cwd /tmp (no work tree) | `aidlc-git` |

`node --check` passes; `aidlc-sync verify` OK. The completion of this bolt itself runs `bolt-complete.cjs` without
AIDLC_GIT_BIN as the end-to-end check.

Approved by Egor Morozov (delegated).
