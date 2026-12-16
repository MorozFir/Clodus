---
stage: plan
bolt: instructions-docs-guide-3bf017c1
created: 2026-12-16T09:45:00Z
---

## Implementation Plan: instructions-docs

### Objective

Require the developer's verifier selection for every `tdd-verified-construction-bolt` at every autonomy level,
state in the agent instructions that the coordinator never fills the selection keys, document the selection and the
`aidlc-gate init` refusal in both languages, and document the two guard rules of bolt
`autonomous-guard-hardening-3bf017c1` with their limits.

### Deliverables

- Patch `verifier-selection-instructions` under `third_party/specsmd/patches/`, recorded in
  `third_party/specsmd/UPSTREAM.yaml`, changing four targets:
  - `.specsmd/aidlc/skills/inception/bolt-plan.md`: a new step asks one multi-select question per
    `tdd-verified-construction-bolt` with the registered roles of `memory-bank/verification.yaml`
    (`required_roles` mandatory, `default_roles` the suggestion), writes `verification.roles` and
    `verification.roles_selected_by` into `bolt.md`, and the validation checklist gains the two keys.
  - `.specsmd/aidlc/skills/inception/review.md`: the Checkpoint 3 summary lists the selected roles and the selector per
    bolt; the bolt-level override option is described.
  - `.specsmd/aidlc/agents/inception-agent.md`: the question is asked at every autonomy level (also `autonomous`), and
    the coordinator and workers never fill the keys themselves.
  - `.specsmd/aidlc/agents/construction-agent.md`: the same rule for a `tdd-verified-construction-bolt` added or split
    during construction, asked before `aidlc-run start`.
- Overlay edit `.specsmd/aidlc/templates/construction/bolt-types/tdd-verified-construction-bolt.md`: the "Verifier
  roles" section and the overview state the developer selection, the reserved values, the `init` refusal and that
  `default_roles` is no longer a fallback.
- `docs/en/verification/registry.md` and `docs/ru/verification/registry.md`: `verification.roles`,
  `verification.roles_selected_by`, the reserved values, the `init` refusal, and `default_roles` as the suggested
  selection only; no statement that `default_roles` is used when `bolt.md` has no roles.
- `docs/en/git/hooks.md` and `docs/ru/git/hooks.md`: the `human-only` rule denies an expanded command path, action or
  `--confirm` word of `gh`, `glab` and `aidlc-git`; a new rule denies session writes of the autonomy level files and
  names `! aidlc-run autonomy set` as the way to raise the level.
- `docs/en/guards.md` and `docs/ru/guards.md`: index rows for the two rules and the accepted limits (script files,
  write targets held in variables, global options in front of the `aidlc-git` command path).
- Bolt artifacts: `implementation-walkthrough.md`, `test-walkthrough.md`.

### Dependencies

- `aidlc-sync` (`integrations/specsmd/dist/bin/aidlc-sync.js`): records the patch, recomputes base and result hashes
  and proves that the patch applies to the pinned upstream (`verify`).
- `aidlc-git`: stage commits and the completion commit.
- `memory-bank/verification.yaml`: the registered roles, `required_roles` and `default_roles` read by the instruction
  text. The file itself is outside the bolt's `owned_paths`; a fallback statement in its comments is reported, not
  edited.
- Peer bolt `verifier-selection-gate-3bf017c1`: the docs describe the `init` refusal and the snapshot field that this
  bolt implements in `integrations/**`.

### Technical Approach

1. Edit the four `.specsmd/aidlc` targets in place, then record them as one patch with
   `aidlc-sync patch record verifier-selection-instructions --files ... --summary ... --rationale ...`. The command
   attributes the current content against the state produced by all earlier patches, writes
   `third_party/specsmd/patches/verifier-selection-instructions.patch` and appends the entry with `base_sha256` and
   `result_sha256` to `UPSTREAM.yaml`; the upstreamable flag stays `false`.
2. Edit the overlay bolt type directly: overlay files are not part of the patch chain.
3. Write the English docs first, then the Russian mirror with the same sections, the same table rows and the same link
   targets; keep the existing numbering and the cross-link header.
4. Guard text follows the code, not the plan: rule `human-only` for expanded push-mr words (message
   `publishes to the remote and only the developer runs it`), and the level-file denial text
   `<path>: <why>; only the developer changes the autonomy level, from the terminal: ! aidlc-run autonomy set ...`.
5. Checks: `aidlc-sync verify` (patch chain, hashes, drift), `git diff --check`, en/ru structure comparison of the
   changed docs (section headings, table rows, link targets), link-target existence, and a scan of the changed docs
   for the forbidden fallback statement.

### Acceptance Criteria

- [ ] `bolt-plan-asks-verifiers#AC-1`: `bolt-plan.md` requires one multi-select question per
  `tdd-verified-construction-bolt` with the registered roles of `memory-bank/verification.yaml`; `required_roles` are
  marked mandatory, `default_roles` is the suggestion; `verification.roles` and `verification.roles_selected_by` are
  written into `bolt.md`.
- [ ] `bolt-plan-asks-verifiers#AC-2`: the checklist of `bolt-plan.md` and the Checkpoint 3 summary of `review.md` list
  the selected roles and the selector per bolt.
- [ ] `bolt-plan-asks-verifiers#AC-3`: `inception-agent.md`, `construction-agent.md` and the tdd-verified bolt type
  state that the question is asked at every autonomy level and that the coordinator never fills the keys; a
  tdd-verified bolt created during construction gets the question before `aidlc-run start`.
- [ ] `bolt-plan-asks-verifiers#AC-4`: the change lives in a patch under `third_party/specsmd/patches/` recorded in
  `UPSTREAM.yaml`, and `aidlc-sync verify` reports the patch `ok`.
- [ ] `verifier-selection-docs#AC-1`: the verification docs in `docs/en` and `docs/ru` describe `verification.roles`,
  `verification.roles_selected_by`, the reserved values, the refusal of `init` and `default_roles` as the suggestion
  only.
- [ ] `verifier-selection-docs#AC-2`: no changed document states that `default_roles` is used when `bolt.md` has no
  roles.
- [ ] `verifier-selection-docs#AC-3`: the en and ru trees have identical structure and valid links.
- [ ] `hardening-rules-docs#AC-1`: the hook and guard docs cover the denial of expanded `gh`, `glab` and `aidlc-git`
  words and the denial of session writes that change the autonomy level, with `! aidlc-run autonomy set` as the way to
  raise it.
- [ ] `hardening-rules-docs#AC-2`: the documented limits name script files, write targets held in variables and global
  options in front of the `aidlc-git` command path.
- [ ] `hardening-rules-docs#AC-3`: the en and ru trees have identical content and valid links.
