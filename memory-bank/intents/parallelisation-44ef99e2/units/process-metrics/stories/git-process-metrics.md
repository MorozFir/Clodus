---
id: git-process-metrics
unit: process-metrics
intent: parallelisation-44ef99e2
status: complete
priority: must
created: 2026-10-19T18:15:00.000Z
assigned_bolt: process-metrics-baseline-44ef99e2
implemented: true
---

# Story: git-process-metrics

## User Story

**As a** developer measuring the AI-DLC process
**I want** `aidlc-metrics intent <id>` and `aidlc-metrics range <from>..<to>` to compute the git metrics of an intent
(branches, merge commits by kind, record commits, branch name length, worktrees) from history and memory-bank
**So that** the cost of the current git model is known from facts and can be compared after the simplification

## Acceptance Criteria

- [ ] **Given** the repository after `npm run build` in `integrations/specsmd`, **When**
  `integrations/specsmd/bin/aidlc-metrics --help` runs, **Then** it exits 0 and lists the commands `intent`, `range`,
  `report` and the global option `--json`; `integrations/specsmd/package.json` has the bin entry
  `"aidlc-metrics": "dist/bin/aidlc-metrics.js"`, and the launcher exits 5 with `run "npm ci" at the repository root`
  on stderr when `dist/bin/aidlc-metrics.js` is missing (same contract as `bin/aidlc-models`)
- [ ] **Given** a fixture repository with intent `fx-intent-0000aaaa` whose `requirements.md` has a `git:` block, two
  bolts (`memory-bank/bolts/<id>/bolt.md` with `intent: fx-intent-0000aaaa` and `git.branch`/`git.worktree`), and the
  history `merge(fx-intent-0000aaaa): integrate stage inception`, two `merge(fx-intent-0000aaaa): integrate bolt <id>`,
  two `merge(fx-intent-0000aaaa): merge dev into <topic>`, one `Merge pull request #1 from <owner>/<topic>`, and three
  `docs(<scope>): record integration of <bolt|stage> <id>` commits, **When** `aidlc-metrics intent fx-intent-0000aaaa
  --json` runs, **Then** it exits 0 and stdout is one JSON object with `schema: "aidlc-metrics/v1"`,
  `intent: "fx-intent-0000aaaa"`, `range: null`, `generated_at` (ISO 8601 UTC) and `metrics[]` containing
  `git.merge_commits` = 6, `git.merge_commits.integrate` = 3, `git.merge_commits.sync` = 2, `git.merge_commits.pr` = 1,
  `git.record_commits` = 3, `git.record_commits_per_integration` = 1, `git.merge_commits_per_bolt` = 3, each with
  `status: "ok"` and `reason: null`
- [ ] **Given** the same fixture, **When** `aidlc-metrics intent fx-intent-0000aaaa --json` runs, **Then**
  `git.branches` equals the number of distinct branch names found in the intent `git:` block (`topic_branch`,
  `inception_branch`, `operations_branch` when non-null), the bolt `git.branch` / `work_branch` fields, the
  `branch-created` rows of the git events tables and the PR merge subject, `git.branch_name_max_length` equals the
  character length of the longest of them, and `git.worktrees` equals the number of distinct worktree paths in the
  `git:` blocks and the git events tables
- [ ] **Given** a legacy intent without any `git:` block and without git events tables (shape of `model-selection`),
  whose merges are `merge(<intent>): integrate bolt <id>`, `merge(<intent>): integrate <topic> with bolt <id>`,
  `merge(<intent>): integrate dev with ...` and `Merge branch '<topic>' into <bolt-work-branch>`, **When**
  `aidlc-metrics intent <intent> --json` runs, **Then** the merge and record commit metrics are `ok` (the
  `integrate <topic> with`, `integrate dev`, `integrate topic into bolt` and `Merge branch '<known branch>' into <known
  branch>` subjects count as `sync`), branches come from `work_branch` fields and merge subjects, and `git.worktrees`
  has `status: "unavailable"` with a non-empty `reason` naming the missing source
- [ ] **Given** the fixture, **When** `aidlc-metrics range <first-commit>..<last-commit> --json` runs, **Then** the
  result has `intent: null`, `range: "<first-commit>..<last-commit>"` and the merge and record commit counts of only
  the commits in that range, attributed per intent under `by_intent` (`{"fx-intent-0000aaaa": {...}}`)
- [ ] **Given** an intent id without the directory `memory-bank/intents/<id>/`, or a range whose revision does not
  resolve, **When** the command runs, **Then** it exits 3 with the id or revision named on stderr and prints nothing on
  stdout; **Given** a missing argument, an unknown option or a range without `..`, **Then** it exits 2 with a usage
  message
- [ ] **Given** any `intent` or `range` run, **When** it finishes, **Then** `git status --porcelain`, the output of
  `git for-each-ref` and `git worktree list` are identical to their state before the run (read-only)
- [ ] **Given** the run without `--json`, **When** it finishes, **Then** stdout is a human-readable table with one row
  per metric (name, value, unit, status, reason) and the same values as the JSON output

## Technical Notes

- Code under `integrations/specsmd/src/metrics/` (new), entry `integrations/specsmd/src/bin/aidlc-metrics.ts`, launcher
  `integrations/specsmd/bin/aidlc-metrics` copied from `integrations/specsmd/bin/aidlc-models`. Exit codes from
  `integrations/specsmd/src/shared/exit-codes.ts` (0 ok, 1 internal error, 2 usage); 3 for an unknown intent or
  revision, as in `aidlc-git` refusals.
- Shared files: this bolt owns the first CLI addition to `integrations/specsmd/package.json` and
  `integrations/specsmd/bin/` in this intent (see `units.md` Notes); `bolt-execution-runner` integrates after it.
- Merge subjects: `merge(<intent>): integrate <kind> <id>` from `integrations/specsmd/src/git/messages/templates.ts:94`;
  record subjects `docs(<scope>): record integration of <kind> <id>` from `templates.ts:147-156`; record commits come
  from `integrations/specsmd/src/git/commands/integrate.ts:413-649`. Scope of a record commit is the unit slug or the
  intent id; attribution goes through the bolt id (bolt `intent:` field) or the intent id.
- PR merge attribution: `Merge pull request #N from <owner>/<branch>` belongs to the intent whose scope is on the
  subject of the second parent (tip of the merged branch); fallback is `<branch>` equal to the `topic_branch` of a
  `git:` block. Legacy `Merge branch 'X' into Y` belongs to the intent whose known branches contain X and Y. Branch
  names are matched against known names, never parsed into ids.
- Git events table: `integrations/specsmd/src/git/state/git-events.ts:9-21` (`| Timestamp | Event | Branch |
  Worktree | Commit |`) in `inception-log.md` and `units/*/construction-log.md`.
- History is read from `HEAD` by default; `--ref <rev>` changes the starting revision. Use `git log --format` with
  explicit parent lists (`%P`) to classify merges.
- Metric record: `{name, value, unit, source, status: "ok"|"unavailable", reason: string|null}`; `source` names the
  input (`git-log`, `bolt-frontmatter`, `git-events`, `git-block`).
- Bilingual comments (CLAUDE.md section 5).

## Dependencies

### Requires
- None

### Enables
- execution-question-metrics
- baseline-report
- comparison-report

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| Intent with zero bolts | `git.merge_commits_per_bolt` `unavailable`, reason `no bolts` |
| Intent with zero integrate merges | `git.record_commits_per_integration` `unavailable`, reason `no integrations` |
| Merge scoped to the intent with an unknown verb (`integrate plan of bolt <id>`) | counted in `git.merge_commits.other`, included in `git.merge_commits` |
| Bolt branch already deleted | still counted from `work_branch` / `git.branch` / git events |
| Same branch named in several sources | counted once |
| `git:` block with `operations_branch: null` | null ignored, not counted |
| Shallow clone missing part of the range | exit 3, revision named on stderr |

## Out of Scope

- Execution and question metrics (story `execution-question-metrics`)
- Report files (stories `baseline-report`, `comparison-report`)
- Remote data (GitHub API, CI)
