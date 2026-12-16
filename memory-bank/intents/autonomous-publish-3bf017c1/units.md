---
intent: autonomous-publish-3bf017c1
phase: inception
status: draft
created: 2026-12-15T16:57:58Z
updated: 2026-12-15T16:57:58Z
---

# Units: autonomous-publish-3bf017c1

## Requirement-to-Unit Mapping

- **FR-1**: autonomous publish of an intent → `autonomous-guard`
- **FR-2**: `aidlc-git pr merge` command → `publish-merge`
- **FR-3**: CI gate in `git.yaml` → `publish-merge`
- **FR-4**: allowed targets → `autonomous-guard`
- **FR-5**: hook and autonomy rules → `autonomous-guard`; tool-level worker-role refusal → `publish-merge`
- **FR-6**: stop and report on failure → `publish-merge`
- **FR-7**: construction completion at level `autonomous` → `delivery-docs`
- **FR-8**: rules and documentation → `delivery-docs`
- **FR-9**: Edit-only path rules in the worker permission profile → `worker-profile`

## Units

### publish-merge
- **Purpose**: the tool side: new `aidlc-git pr merge`, CI gate, failure report, re-runnable `publish`, refusal of
  both commands under a worker role (tool-level enforcement point of FR-5).
- **Assigned Requirements**: FR-2, FR-3, FR-6
- **Dependencies**: none
- **Interface**: `aidlc-git pr merge --intent <id> [--confirm]`; `merge_request.require_ci`, `merge_request.ci_wait_ms`
  of `memory-bank/git.yaml`; exit codes and report text.

### autonomous-guard
- **Purpose**: the decision side: hook rule `human-only` and decision kind `push-mr` allow the two commands only from the
  main session of an `autonomous` intent with an allowed target.
- **Assigned Requirements**: FR-1, FR-4, FR-5
- **Dependencies**: none for scheduling; the tool-level refusal of `publish-merge` reaches the topic branch before delivery
- **Interface**: `aidlc-hook pre-tool-use` decisions, `aidlc-run decide-allowed`, denial messages.

### delivery-docs
- **Purpose**: construction completion step at level `autonomous`, CLAUDE.md section 3, bilingual documentation.
- **Assigned Requirements**: FR-7, FR-8
- **Dependencies**: none for scheduling; written from requirements and stories
- **Interface**: construction agent definition (through `third_party/specsmd/patches`), docs.

### worker-profile
- **Purpose**: permission profile of bolt workers without dead `Write(...)` path rules.
- **Assigned Requirements**: FR-9
- **Dependencies**: none
- **Interface**: `run/permissions.json` written by `aidlc-run start`.

### verifier-selection
- **Purpose**: tool-level enforcement point of FR-10: `aidlc-gate init` accepts only a verifier selection made and named
  by the developer in `bolt.md`; no fallback to `default_roles`.
- **Assigned Requirements**: FR-10 (tool side)
- **Dependencies**: bolt requires `publish-merge-command-3bf017c1` (owned paths overlap on `integrations/specsmd/src/**`)
- **Interface**: `verification.roles`, `verification.roles_selected_by` of `bolt.md`; refusal of `aidlc-gate init`;
  `roles_selected_by` in `verification/state.json` and `aidlc-gate status`.

### instructions-docs
- **Purpose**: agent instructions that require the developer's verifier selection at every level; bilingual docs for
  FR-10 and for the guard hardening of `autonomous-guard-hardening-3bf017c1`.
- **Assigned Requirements**: FR-10 (instructions and docs), FR-8
- **Dependencies**: none
- **Interface**: inception and construction agent definitions (through `third_party/specsmd/patches`), docs.

## Dependency Graph

    publish-merge | autonomous-guard | delivery-docs | worker-profile | instructions-docs   (one wave)
    publish-merge -> verifier-selection
