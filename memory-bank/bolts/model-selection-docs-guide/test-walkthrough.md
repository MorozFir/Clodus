---
stage: test
bolt: model-selection-docs-guide
created: 2026-10-16T00:54:10Z
---

## Test Report: model-selection-docs

### Summary

- **Tests**: 8/8 passed (`docs-examples.test.ts`); mirror and vocabulary check 0 failures; example scenario output
  identical to the documented output after both merges
- **Coverage**: not applicable (documentation bolt; the new file is a test)

### Test Files

- [x] `integrations/specsmd/src/models/config/docs-examples.test.ts` - the YAML examples of
  `docs/{en,ru}/model-selection/*.md` are the same in both languages and each validates with its loader (project
  rules, personal settings, candidate file, `bolt.md` models block, catalogue client descriptors); run under the gate
  flock with `--maxWorkers=2`. A mutation (tier `huge` in an English example) failed the example test and the
  language comparison, then the file was restored.
- [x] Scratch check `check-mirror.py` - same file names, headings and numbers, table rows and cells, list items,
  byte-identical code blocks, resolvable links and anchors in both languages; no forbidden word of design section 1 in
  the prose of the pages and of the README sections; README sections link `docs/en` and `docs/ru`.
- [x] Scratch check `check-examples.mjs` - the same validation through the built `dist` loaders (14 blocks).
- [x] Scratch scenario `setup-demo.sh` / `run-example.sh` - builds a demo root from the documented YAML and runs
  `discover`, `complexity`, `freeze`, `resolve`, `delegate` (with and without Orca), `record`, `summary` and
  `report`; the documented outputs are copied from these runs and were unchanged after the merges `38dcd01` and
  `7e9d3f7`.
- [x] `aidlc-models doctor` on the repository rules - exit 0; the six roles resolve at `medium` to the models of
  their definition frontmatter, as stated in the guide.

### Acceptance Criteria Validation

- ✅ **model-selection-guide AC-1**: `guide.md` in both languages has purpose, concepts, layers and precedence,
  complexity rubric, delegation with and without Orca, run records and troubleshooting (sections 1, 3, 4, 5, 7, 8, 10)
- ✅ **model-selection-guide AC-2**: no LLM/AI/agent/assistant wording in the prose (mirror check)
- ✅ **model-configuration-reference AC-1**: every key of the catalogue, project and personal schemas with defaults,
  the candidate file, bolt files, run records and every `aidlc-models` command with options and exit codes
  (`configuration.md` sections 4-13)
- ✅ **model-configuration-reference AC-2**: each YAML example validates with its schema loader in the docs example
  test
- ✅ **readme-model-selection**: `README.md` and `README.ru.md` have the same new section with links to
  `docs/en/model-selection` and `docs/ru/model-selection`
- ✅ **measurement-procedure**: `measurement.md` names the reference bolts, the all-`deep` and default assignments,
  the worktree setup, `report --baseline deep` and the thresholds (cost -25%, recall not lower) in both languages

### Issues Found

- The first version of section 8 attributed the model summary to `bolt-complete.cjs`; after the wiring merge it states
  that `bolt-start` step 10 runs `aidlc-models summary` before the script.
- `orca orchestration worker-show` of the installed Orca reports no usage; the measurement treats records without
  usage symmetrically and requires usage for every `verify.*` record.

### Notes

- The measurement is executed in Operations; `research-installer-setup` (high) is measured after it completes in its
  intent.
