---
stage: test
bolt: instructions-docs-guide-3bf017c1
created: 2026-12-16T10:25:00Z
---

## Test Walkthrough: instructions-docs

### Summary

The bolt changes instructions and documentation only, so the checks are the patch chain, the diff, the bilingual
structure and the link targets. All checks pass; no runtime suite is involved.

### Checks

1. **Patch chain** - `node integrations/specsmd/dist/bin/aidlc-sync.js verify` reports `patch
   verifier-selection-instructions: ok`, `drift: 0`, `result: OK`: the patch applies to the pinned pristine after the 14
   earlier patches and its result hashes match the working tree.
2. **Whitespace** - `git diff --check HEAD` reports nothing.
3. **Bilingual structure** - the changed doc pairs have the same number of headings, table lines and code fences:

   | Pair | Headings | Table lines | Fences |
   |------|----------|-------------|--------|
   | `docs/en|ru/verification/registry.md` | 8 / 8 | 5 / 5 | 10 / 10 |
   | `docs/en|ru/git/hooks.md` | 10 / 10 | 53 / 53 | 2 / 2 |
   | `docs/en|ru/guards.md` | 9 / 9 | 13 / 13 | 2 / 2 |

4. **Links** - every relative link target of the six changed docs exists on disk (script over the `](path)` targets of
   the en and ru files; no missing target).
5. **Fallback scan** - `grep` over `docs/`, the inception skills and agents and the tdd-verified bolt type finds no
   statement that `default_roles` selects the roles of a bolt without `verification.roles`, and no `by default the three
   built-in roles`; the remaining mentions are the explicit `no fallback to default_roles` statements.
6. **Patch record** - `third_party/specsmd/UPSTREAM.yaml` lists `verifier-selection-instructions` with the four targets
   and `upstreamable: false`; the overlay bolt type is outside the patch chain and `verify` reports no drift.

### Acceptance Criteria

- [x] `bolt-plan-asks-verifiers#AC-1`: `bolt-plan.md` step 7.1 asks one multi-select question per
  `tdd-verified-construction-bolt` with the registered roles, marks `required_roles` mandatory, offers `default_roles`
  as the suggestion and writes `verification.roles` and `verification.roles_selected_by` into `bolt.md`.
- [x] `bolt-plan-asks-verifiers#AC-2`: step 9 of `bolt-plan.md` and the Checkpoint 3 summary of `review.md` list the
  selected roles and the selector per bolt.
- [x] `bolt-plan-asks-verifiers#AC-3`: `inception-agent.md`, `construction-agent.md` and the tdd-verified bolt type state
  the question at every autonomy level, that the coordinator and workers never fill the keys, and the construction-time
  question before `aidlc-run start`.
- [x] `bolt-plan-asks-verifiers#AC-4`: the change is the patch `verifier-selection-instructions`, recorded in
  `UPSTREAM.yaml`, and `aidlc-sync verify` reports it `ok`.
- [x] `verifier-selection-docs#AC-1`: the en and ru registry docs describe `verification.roles`,
  `verification.roles_selected_by`, the reserved values, the `init` refusal and `default_roles` as the suggestion only.
- [x] `verifier-selection-docs#AC-2`: no changed document states that `default_roles` is used when `bolt.md` has no
  roles.
- [x] `verifier-selection-docs#AC-3`: the en and ru trees have identical structure and valid links.
- [x] `hardening-rules-docs#AC-1`: the hook docs deny expanded `gh`, `glab` and `aidlc-git` command path, action and
  `--confirm` words, and deny session writes that change the autonomy level, naming `! aidlc-run autonomy set`; the
  guard index has a row for both rules.
- [x] `hardening-rules-docs#AC-2`: the documented limits name script files, write targets held in variables and global
  options in front of the `aidlc-git` command path.
- [x] `hardening-rules-docs#AC-3`: the en and ru trees have identical content and valid links.

### Failures

None

### Developer Notes

- The behavioural refusal of `aidlc-gate init` is implemented by the peer bolt `verifier-selection-gate-3bf017c1`; this
  bolt only states the behaviour in instructions and docs. The patch chain proves that the instruction files are
  reproducible from pristine.
