# Verification: methodology-docs-rules-44ef99e2

Ground truth: `integrations/specsmd/bin/aidlc-git` (`--help` of `intent start`, `bolt start`, `commit`, `integrate`,
`sync`, `status`, `release start`, `id check`) and `src/autonomy/commands.ts`. FR-15 (CP3 change): no `aidlc-git migrate`
command; an old `git:` block is refused with `convert its git block to schema aidlc-git-state/v2` and converted once
outside the skills.

## inception-operations-git-skills

| Criterion | Result | Evidence |
|-----------|--------|----------|
| Autonomy question and `aidlc-run autonomy set` in `intent-create.md` | met | step 0a; command forms match `src/autonomy/commands.ts` (`get --project`, `set --intent --level --set-by`) |
| `intent-create.md` step 0: `aidlc-git intent start`, `--type/--name` only on a protected branch, `--target` only to override, current checkout, no `topic start` | met | step 0 |
| Commit steps on the topic branch; no `integrate --stage inception` in `review.md`; no separate `memory-bank/bolts` commit in `bolt-plan.md` | met | `aidlc-git commit --stage inception` covers `bolt.md` of the intent's bolts (`commit-paths.ts`) |
| `bolt-plan.md`: `owned_paths`, `aidlc-run plan --intent`, stop on cycle/overlap | met | steps 5b, 7, 9; `bolt-template.md` gains `owned_paths` |
| `operations/build.md`: topic branch, no `stage start`, no operations worktree | met | step 0 |
| `master/analyze-context.md`, `master/route-request.md`: topic, target, `bolt/<bolt-id>`, worktrees, integration state; route to coordinator terminal | met | sections 5a, 1a, output templates |
| Legacy sentences replaced; `aidlc-git migrate` not mentioned (FR-15 change) | met | one instruction: `aidlc-git intent start`, or conversion of an old block outside the skill |
| Grep `topic start\|stage start\|--inception--\|--operations--\|inception branch\|operations branch\|inception worktree\|operations worktree\|stage branch` over `.specsmd/aidlc .claude`, plus `aidlc-git migrate` | met | prints nothing |
| Every written `aidlc-git` command exists in `--help` | met | `intent start`, `commit`, `id new/check`, `status`, `release start/finish` |
| Every written `aidlc-run` command exists in `--help` | open | no `aidlc-run` launcher on the topic yet (runner/scheduler bolts); forms follow `src/autonomy/commands.ts` and story bolt-dag-plan |

## project-rules-update

| Criterion | Result | Evidence |
|-----------|--------|----------|
| Section 3: topic branch of the coordinator terminal, `<type>/<name>` on a protected branch, no stage segment, no `--` rule | met | CLAUDE.md section 3 |
| Bolt branch `bolt/<bolt-id>`, `when-isolated` / `always`, session bolt on topic | met | section 3 |
| Flow, one `--no-ff` merge with `Bolt:` trailer, target from `git.yaml` or intent override, sync rule, `main`/`dev`/`release/*`/`hotfix/*`, human-only push | met | section 3 |
| Section 4: hash only in `bolt/<bolt-id>`; id rules and `id check` calls unchanged | met | section 4 |
| `git.yaml`: `target_branch: dev`, `bolt_branches: when-isolated`, EN/RU comments, status exit 0 | met | `aidlc-git status` exits 0 |
| Branch forms accepted by git and by the creating commands | met | `bolt/<bolt-id>`, `<type>/<name>` pass `git check-ref-format`; `release/*`, `hotfix/*` unchanged |
| Sections 1, 2, 5-7 unchanged | met | `git diff CLAUDE.md` touches only sections 3-4 |

## Vendored patch stack

`aidlc-sync patch record topic-branch-git-model` for the 10 edited vendored files; `aidlc-sync verify`: drift 0.

## Tests updated (owned_paths extended, CP-C approved)

`test/vendored-git-wiring-{inception,ops-master,fix-round-1b,carry-over}.test.ts`, `test/vendored-ids-docs.test.ts`,
`src/git/config/project-config.test.ts` now assert the topic-branch text and the `git.yaml` key set; all pass. Three
tests of `vendored-git-wiring-carry-over.test.ts` (artifact-validator / bolt-complete scripts) fail because `fs-extra` is
not resolvable at the repository root; they do not touch the edited files.

## Residual

The criterion "every `aidlc-run` command exists in `--help`" is unchecked: no `aidlc-run` launcher exists on the topic
yet. To be verified in methodology-docs-skills-44ef99e2 after the runner integrates.
