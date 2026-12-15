---
stage: test
bolt: delivery-docs-guide-3bf017c1
created: 2026-12-15T17:42:46Z
---

## Test Report: delivery-docs

### Summary

- **Tests**: 122/122 passed (`node --test memory-bank/bolts/delivery-docs-guide-3bf017c1/checks/`)
- **Coverage**: not applicable (documentation and instruction bolt; no source code changed)
- **Upstream sync**: `integrations/specsmd/bin/aidlc-sync verify` exit 0, `patch autonomous-delivery: ok`, `drift: 0`,
  `result: OK` (also asserted by the check suite)
- **Full runtime suite**: not run; per `memory-bank/policies/test-execution.md` documentation-only edits are validated by
  diff, mirrored-content consistency, references and format, without a runtime suite solely for these edits.

### Test Files

- [x] `memory-bank/bolts/delivery-docs-guide-3bf017c1/checks/docs.test.mjs` - Node test checks with no new dependencies:
  existence of every changed document, English/Russian mirror parity (heading levels and code tokens, table shapes, code
  blocks with translated shell comments and mermaid labels allowed, inline code tokens with two pre-existing translated
  spans allowlisted, localized link equality), local link resolution and same-language boundaries, translation links,
  required content of `CLAUDE.md`, `memory-bank/autonomy.yaml`, both READMEs, all seven documentation pairs, the
  construction agent definition and `bolt-start`, absence of old unconditional human-only statements, patch manifest
  hashes and diff content, `aidlc-sync verify`, and absence of attribution patterns from `memory-bank/git.yaml` in lines
  added under `docs/` and both READMEs since the bolt base commit.
- [x] Sensitivity run: five single mutations (rename `### 3.12 pr merge` in the Russian CLI reference; drop raw `git push`
  from the English workflow guide; restore the old human-only sentence in `CLAUDE.md`; set the `autonomous` `push-mr`
  matrix cell to `human`; replace the below-`autonomous` branch in the construction agent definition) each turned one or
  more checks red (failures 1, 2, 2, 1, 3); after restoring the files the suite returned 122/122.
- [x] `git diff --check` - no whitespace errors in the changed files.

### Acceptance Criteria Validation

- ✅ **construction-autonomous-delivery AC-1**: the construction agent definition (patch `autonomous-delivery` in
  `UPSTREAM.yaml`, drift `0`) states after the last bolt and `aidlc-git intent finish` at level `autonomous` run
  `aidlc-git publish --intent <intent-id> --confirm`, then `aidlc-git pr merge --intent <intent-id> --confirm`; any
  failure stops and passes the report to the developer without retry, force-push, rebase, close or edit, and the MR/PR
  stays open (`construction-agent.md has the Intent delivery section with both branches and stop rules`,
  `coordinator loop and single-bolt note invoke Intent delivery after the last bolt`, `bolt-start.md has the qualified
  rule and refers to Intent delivery`).
- ✅ **construction-autonomous-delivery AC-2**: below `autonomous` (`supervised` or `assisted`) the definition prints both
  commands for the developer and runs neither (same checks).
- ✅ **construction-autonomous-delivery AC-3**: `docs/{en,ru}/execution/guide.md` section 4.4 describes both branches
  (`execution guide section 4.4 describes both delivery branches and the example refers to it`); the parity checks
  confirm identical structure and code tokens in both languages (`execution/guide` checks).
- ✅ **autonomous-publish-docs AC-1**: `CLAUDE.md` section 3 matches FR-8, including release, hotfix and targets in `main`
  as human-only (`CLAUDE.md section 3 matches FR-8`).
- ✅ **autonomous-publish-docs AC-2**: `memory-bank/autonomy.yaml` English and Russian comments list push, MR/PR creation
  and merge of an intent as delegated at `autonomous` and release/hotfix as human-only; schema and level stay unchanged
  (`memory-bank/autonomy.yaml comments list delegated delivery and stay schema-valid`).
- ✅ **autonomous-publish-docs AC-3**: all seven `docs/{en,ru}` pairs (`git/workflow`, `git/cli`, `git/hooks`,
  `git/configuration`, `execution/human-interface`, `execution/guide`, `guards`) describe the new command, keys
  `require_ci` and `ci_wait_ms`, rule `human-only`, decision kind `push-mr`, worker-role refusal and delivery branches
  with identical structure, code tokens and links (content checks and `en/ru parity: identical structure and content`).
- ✅ **autonomous-publish-docs AC-4**: no document states that push and MR/PR are human-only at every level
  (`no old unconditional human-only statements`); every local Markdown link resolves (`local links and language
  boundaries`); `README.md` and `README.ru.md` are updated together and pass the `readme` parity checks.
- ✅ **Validation**: diff check clean; mirror, link, required-content and forbidden-wording checks pass; `aidlc-sync
  verify` drift `0`; no forbidden attribution pattern in added visible documentation lines (`visible artifacts: no
  attribution wording in added lines`).

### Issues Found

- No documentation or instruction contradiction remained after the Stage 2 review.
- During check authoring, expected phrases were aligned with line wrapping and translated table labels (publish/merge
  lifecycle rows in Russian, CI state wording, suite result path inside the longer `<git-common-dir>` code span), and
  multi-line inline code spans are normalized before comparison. Two pre-existing translated inline code tokens in the
  mirrors are allowlisted in the parity check (`worktree` in the Russian execution guide, `bolt/<directory name>` versus
  `bolt/<имя каталога>` in the CLI reference).
- The attribution check uses lines added since the base commit of the bolt because `README.md` contains an older
  allowed product mention outside this diff.

### Notes

- Run the checks from the repository root with `node --test memory-bank/bolts/delivery-docs-guide-3bf017c1/checks/`;
  `node_modules` and the built `integrations/specsmd/dist` are required for the `yaml` import and `aidlc-sync verify`.
- `memory-bank/git.yaml` is owned by the sibling `publish-merge-command-3bf017c1` bolt; this bolt documents the keys with
  their loader defaults and does not change that file.
