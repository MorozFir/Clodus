---
stage: plan
bolt: delivery-docs-guide-3bf017c1
created: 2026-12-15T17:15:33Z
---

## Implementation Plan: delivery-docs

### Objective

Describe autonomous delivery of an intent in the construction agent definition, `CLAUDE.md`, the autonomy settings
comment and the English and Russian documentation: after the last bolt and `aidlc-git intent finish`, an intent at
level `autonomous` runs `aidlc-git publish --intent <id> --confirm` and `aidlc-git pr merge --intent <id> --confirm`;
below `autonomous` the commands are printed for the developer and neither runs. The documentation covers the new
`pr merge` command, the CI gate keys, the allowed targets and the updated `human-only` rule and autonomy decision
kind `push-mr`. The change is instruction and documentation only; verification is by diff, consistency and link
checks.

### Deliverables

- `CLAUDE.md` section 3: push, MR/PR creation and merge into the target branch are done by the developer, or by the
  main session of an intent at level `autonomous` through `aidlc-git publish` and `aidlc-git pr merge`; release,
  hotfix and targets in `main` stay human-only.
- `memory-bank/autonomy.yaml`: English and Russian comments list push, MR/PR creation and merge of an intent as
  delegated at `autonomous`, and release/hotfix as human-only; the schema, level and formatting stay unchanged.
- `.specsmd/aidlc/agents/construction-agent.md` through a new recorded patch in `third_party/specsmd/patches/` and
  `third_party/specsmd/UPSTREAM.yaml`: the completion step after the last bolt and `aidlc-git intent finish` runs
  the two delivery commands at intent level `autonomous`, stops and passes the failure report to the developer on
  any failure, and below `autonomous` prints both commands and runs neither. The skill `bolt-start` is not changed.
- `docs/{en,ru}/git/workflow.md`: rule table, lifecycle steps 9 and 10, new delivery section with `publish --intent`,
  `pr merge`, allowed targets, the CI gate keys `merge_request.require_ci` and `merge_request.ci_wait_ms`, failure
  stop-and-report behavior and the review/bolt-integration wording that still says the developer opens the MR/PR.
- `docs/{en,ru}/git/cli.md`: command table, new `pr merge` command reference (dry run, preconditions, merge call,
  flags never passed, exit codes, result), `publish` human-only wording with the autonomous intent exception, and
  exit code `1` entry for a failed merge step.
- `docs/{en,ru}/git/hooks.md`: `human-only` rule row, repository hook `pre-push` unchanged, troubleshooting entries
  for denied delivery and allowed autonomous intent delivery; hint added at levels below `autonomous`; raw `git
  push`, `gh pr create`, `gh pr merge`, `glab mr create` and `glab mr merge` stay denied at every level.
- `docs/{en,ru}/git/configuration.md`: `merge_request` keys `require_ci` (boolean, default `true`) and `ci_wait_ms`
  (positive integer, default `1800000`) with type, default and effect; `pr_tool` wording for the merge call.
- `docs/{en,ru}/execution/human-interface.md`: decision kind `push-mr`, autonomy matrix at `autonomous`
  (`coordinator` for the two intent commands only), exceptions, human-only guard and refusal text; delegated
  delivery is limited to the main session, an allowed target and the two `aidlc-git` commands.
- `docs/{en,ru}/execution/guide.md`: completion branches at `autonomous` and below, example updated so the
  autonomous intent is pushed and merged by the main session or the developer; failure passes the report and ends
  the flow.
- `docs/{en,ru}/guards.md`: guard index row for autonomous delivery (only the two `aidlc-git` commands from the main
  session at `autonomous`, allowed target, `--match-head-commit`, CI gate and local suite precondition) and accepted
  limit of the hook when the main session and the developer share one identity, if relevant.
- `README.md`, `README.ru.md`: Git workflow paragraph replaces the unconditional `publish --confirm` sentence with
  developer or autonomous main session delivery through `publish --confirm` and `pr merge --confirm`.
- `memory-bank/bolts/delivery-docs-guide-3bf017c1/checks/`: link, mirror, required-content and forbidden-wording
  checks run in Stage 3; artifacts `implementation-walkthrough.md` and `test-walkthrough.md`.

### Dependencies

- Stories `construction-autonomous-delivery` and `autonomous-publish-docs`, requirements FR-7 and FR-8: the fixed
  command names, keys, rule and decision kind, allowed targets, preconditions and stop-and-report rules.
- Sibling plans of the intent (read-only): `publish-merge-command-3bf017c1` (`vc-01-plan.md`) for the `pr merge`
  contract, precondition order, CI state mapping, exit codes and report lines; `autonomous-guard-rules-3bf017c1`
  (`vc-01-plan.md`) for the hook and `decide-allowed` behavior and parity.
- Existing documentation structure and Russian mirrors in `docs/{en,ru}/git/` and `docs/{en,ru}/execution/`;
  `README.md` and `README.ru.md`; `CLAUDE.md` sections 1, 5 and 8.
- `integrations/specsmd/bin/aidlc-sync` (`patch record`, `verify`): records the change of the upstream-named
  construction agent definition as a patch and updates `UPSTREAM.yaml`; drift must stay `0`.
- `memory-bank/policies/test-execution.md`: documentation-only validation plan (diff, mirror consistency, links and
  references, no runtime suite solely for the edits).

### Technical Approach

- English pages are written first; Russian pages mirror them with the same file names, heading numbers, table
  rows and cells, list structure and byte-identical code blocks, and with the same meaning in every sentence.
- Keep the existing page structure and link style, add sections only where needed (`pr merge` after `pr prepare` in
  `cli.md`, delivery subsection in `workflow.md`, guard row in `guards.md`), and update section-in-text references
  when a later section number shifts.
- Document only the contract fixed by the requirements, stories and sibling plans: `aidlc-git pr merge --intent
  <intent-id> [--confirm]`; without `--confirm` prints preconditions and the exact `pr_tool` merge command with no
  side effect; with `--confirm` checks in order exactly one open MR/PR from topic to target, head commit equal to
  local and remote topic tip, a passing local suite result for that commit, mergeable without conflicts, and the
  CI gate. Merge call is `gh pr merge <number> --merge --match-head-commit <sha>` (`glab` equivalent); never
  `--admin`, `--auto`, `--squash`, `--rebase`, `--delete-branch`. CI gate reads `merge_request.require_ci`
  (default `true`) and `merge_request.ci_wait_ms` (default `1800000`); checks failed/cancelled/timed out stop;
  pending checks poll at intervals of at least 10 s until done or timeout; no checks with `require_ci: true` stop
  and name the key; no checks with `false` pass; success, skipped and neutral pass.
- Failure report lines and behavior: finished steps, failed step with tool error, MR/PR URL when present, remaining
  commands; stop without retry with other flags, force-push, rebase, close or edit; MR/PR stays open; re-running
  `publish --confirm` skips an existing pushed branch and open MR/PR and creates no duplicate.
- Hook and autonomy wording: at `autonomous`, only `aidlc-git publish --intent <id> --confirm` and `aidlc-git pr
  merge --intent <id> --confirm` from the main session for an intent whose target is not a protected branch other
  than `target_branch` (`dev`, non-protected branches; `main` denied) are delegated; release, hotfix, role runs,
  raw `git push`, `gh pr create|merge`, `glab mr create|merge` and unreadable intent/target stay with the developer
  at every level; the `human-only` denial below `autonomous` adds the hint that level `autonomous` allows the two
  intent commands; raising the level stays a developer decision.
- `aidlc-git` itself refuses `--confirm` of `publish` and `pr merge` under a worker role; dry runs stay available.
  The construction agent definition prints both commands below `autonomous` and runs neither; the worker itself
  cannot call them at `--confirm`.
- Patch workflow: edit the installed file in `.specsmd/aidlc/agents/construction-agent.md`, record the diff against
  the previous patch result with `aidlc-sync patch record <id> --files .specsmd/aidlc/agents/construction-agent.md
  --summary ... --rationale ...`, confirm `UPSTREAM.yaml` and the generated patch file, and run `aidlc-sync verify`
  expecting drift `0`; never edit the pristine upstream copy.
- Stage 3 checks in Node (no new dependencies): required content in each language in the listed files, mirror
  comparison (headings, tables, code blocks), local Markdown link resolution, no old unconditional human-only
  statements for push/MR/PR, construction agent delivery instructions, patch manifest consistency and `aidlc-sync
  verify`.

### Acceptance Criteria

- [ ] **construction-autonomous-delivery AC-1**: construction agent definition (vendored patch recorded in
  `UPSTREAM.yaml`, drift `0`) states that after the last bolt and `aidlc-git intent finish`, an intent at level
  `autonomous` runs `aidlc-git publish --intent <id> --confirm`, then `aidlc-git pr merge --intent <id> --confirm`;
  any failure stops and passes the report to the developer.
- [ ] **construction-autonomous-delivery AC-2**: below `autonomous` the definition prints both commands and runs
  neither.
- [ ] **construction-autonomous-delivery AC-3**: `docs/{en,ru}/execution/guide.md` describes both branches with
  identical content in both languages.
- [ ] **autonomous-publish-docs AC-1**: `CLAUDE.md` section 3 matches FR-8, including release, hotfix and targets in
  `main` as human-only.
- [ ] **autonomous-publish-docs AC-2**: `memory-bank/autonomy.yaml` English and Russian comments list push, MR/PR
  creation and merge of an intent as delegated at `autonomous` and release/hotfix as human-only.
- [ ] **autonomous-publish-docs AC-3**: `docs/{en,ru}` files `git/workflow.md`, `git/cli.md`, `git/hooks.md`,
  `git/configuration.md`, `execution/human-interface.md`, `execution/guide.md` and `guards.md` describe the new
  command, keys, rule, decision kind and delivery branches with identical content.
- [ ] **autonomous-publish-docs AC-4**: no document states that push and MR/PR are human-only at every level; all
  local Markdown links resolve; `README.md` and `README.ru.md` updated together.
- [ ] **Validation**: diff, mirror consistency, link and required-content checks pass; `aidlc-sync verify` reports
  drift `0`; no forbidden attribution wording in visible artifacts.
