# Cost and quality measurement

[Русский](../../ru/model-selection/measurement.md)

## 1. Purpose

This procedure checks the two business goals of model selection on a fixed reference bolt set: the shipped defaults
cost at least 25% less than running every stage at tier `deep`, and the quality of the work is not lower. Each reference
bolt is replayed twice from its base revision, once with the all-`deep` assignment and once with the defaults, and the
run records of both replays are compared with `aidlc-models report`. The procedure is executed in the Operations phase
of the intent; this page defines it. The commands and files it uses are described in [Model selection](guide.md) and
[Configuration reference](configuration.md).

## 2. Goals and thresholds

| Goal | Measure | Pass threshold |
|------|---------|----------------|
| Lower cost | `C_defaults` = sum of `totals.cost_usd` of the three `defaults` replays; `C_deep` = the same for the three `deep` replays | `C_defaults <= 0.75 * C_deep` (cost -25% or better) |
| Lower cost, repricing check | `aidlc-models report --bolt <id> --baseline deep` of each `defaults` replay: sum of `actual_usd` against sum of `baseline_usd` | difference at most `-25%`; recorded next to the measured result |
| No loss of quality: verifier recall | Seeded-defect recall of the roles `security`, `functional` and `edge-case` on the calibration corpus with the models that the defaults assign | not lower than the baseline report `memory-bank/verification-calibration/reports/2026-10-08-calibration.md`: security 0.83 (5/6), functional 1.00 (4/4), edge-case 1.00 (5/5) |
| No loss of quality: first round | Verification rounds of the high-complexity reference bolt | when the `deep` replay reaches decision `done` in round 1, the `defaults` replay does too |
| Complete data | `totals.price_unknown` and the `usage unknown` list of every replay report | `price unknown 0`; every `verify.*` record has usage; a stage with unknown usage is unknown in both replays of the bolt; otherwise the replay is repeated |

The measured comparison decides the cost goal. When it and the repricing check disagree on pass or fail, both values
and the reason (different token counts of the two assignments) are recorded.

Usage is recorded automatically for the runs of the `aidlc-*` roles (`aidlc-hook subagent-stop` reads their
transcripts); the other delegated stages (`construction.tdd.plan`, `construction.tdd.report`) carry usage only when
their executor reports it. Records without usage are excluded from the totals of both assignments in the same way and
are listed as not measured. The tokens of the orchestrating session itself are not recorded and are outside the
comparison.

## 3. Reference bolts

Three `tdd-verified-construction-bolt` bolts of intent `researcher-agent`, one per complexity level, so that every
verification role and every column of the stage mappings is exercised. Their product is Go code and scripts under
`cmd/`, `internal/`, `scripts/` and `deploy/`, outside the toolkit package `integrations/specsmd/`; a replay can
therefore use the commands and the AI-DLC flow of the measured revision without changing the product code of the
bolt.

| Bolt | Upstream scores | Level | Base revision | State |
|------|-----------------|-------|---------------|-------|
| `research-gateway-fetch-charset` | 2+1+1+2 = 6 | `low` | `9f5159a` | complete |
| `research-gateway-routing` | 3+2+2+2 = 9 | `medium` | `a68d99f` | complete |
| `research-installer-setup` | 3+2+3+3 = 11 | `high` | parent of its first `in-progress` commit | planned; measured after it completes in its intent |

The base revision of a bolt is the parent of the first commit that sets `status: in-progress` in its `bolt.md`:

```sh
start=$(git log --reverse --format=%H -S'status: in-progress' -- memory-bank/bolts/<bolt-id>/bolt.md | head -1)
git rev-parse --short "$start^"
```

The levels are those of the rubric without risk flags; a replay does not set flags.

## 4. Assignments

| Assignment | `models` block of the replayed `bolt.md` | Effect |
|------------|------------------------------------------|--------|
| `deep` | level from `aidlc-models complexity`, `pin: { tier: deep }` | Every stage resolves to tier `deep`; the pin without `stages` applies to every stage |
| `defaults` | level from `aidlc-models complexity`, `pin: null` | Catalogue and project rules of the measured revision |

Both assignments use the same measured revision, client, executor setting, discovered profile and price table. The
two completed bolts carry the legacy field `executor: sonnet`; it is removed in both replays, so that it is neither
read as a pin nor compared with `models.pin`. The personal settings of the operator set only `client` and `executor`:
no `stages`, `tiers`, `clients`, `available_models` or `unavailable_models`, because they would change the assignment.
The project rules must not set `max_tier` below `deep` for a stage of the reference bolts; a `clamped:` note in a
`deep` record makes the replay invalid.

## 5. Worktree setup

Prerequisites: the measured revision `<rev>` (the `dev` revision that contains model selection), a discovered profile
of the client with a candidate for every tier, a price for every discovered model, the client logged in, Node.js and
npm, Go and `golangci-lint` for the product of the reference bolts, and a scratch directory `<scratch>` outside the
repository.

One detached worktree per assignment and bolt (six in total); nothing is committed, merged or pushed from them:

```sh
for bolt in research-gateway-fetch-charset research-gateway-routing research-installer-setup; do
  base=<base revision of the bolt>
  for assignment in deep defaults; do
    wt=<scratch>/$assignment--$bolt
    git worktree add --detach "$wt" "$base"
    git -C "$wt" checkout <rev> -- .specsmd .claude integrations/specsmd package.json package-lock.json \
      vitest.config.ts memory-bank/model-selection.yaml
    (cd "$wt" && npm ci)
  done
done
```

The `checkout` lays the toolkit, the AI-DLC flow, the role definitions, the hook wiring and the project rules of the
measured revision over the base revision. The product code, its tests, `go.mod`, `memory-bank/verification.yaml` (the
`go` profile of the product) and the planning files of the bolt stay at the base revision.

In each worktree, prepare `bolt.md` and the personal settings:

```sh
cd <scratch>/<assignment>--<bolt>
sed -i '/^executor: /d' memory-bank/bolts/<bolt>/bolt.md
integrations/specsmd/bin/aidlc-models complexity --bolt <bolt>
printf 'schema: aidlc-models-local/v1\nclient: claude-code\nexecutor: auto\n' > memory-bank/model-selection.local.yaml
```

For the `deep` assignment, replace `pin: null` by `pin: { tier: deep }` in the `models` block of `bolt.md`. Then check
the assignment before the replay starts; every non-interactive stage must show the expected tier:

```sh
integrations/specsmd/bin/aidlc-models doctor
integrations/specsmd/bin/aidlc-models resolve --stage verify.implementer --bolt <bolt>
```

## 6. Run

1. In each worktree, start the bolt from its planned state with the construction flow of the measured revision:
   `/specsmd-construction-agent --unit=<unit> --bolt-id=<bolt>`. Bolt start freezes the assignment
   (`models/assignment.json`); every delegated stage and every role run appends a record to
   `memory-bank/bolts/<bolt>/model-runs.jsonl`. The replay runs the bolt on the same backend in both assignments
   (`aidlc-run start --backend <backend>`), so that no stage runs in the session in one assignment and on another
   executor in the other.
2. Skip the git steps of the bolt skills (`aidlc-git bolt start`, stage commits, `integrate`): the replay stays in its
   detached worktree.
3. Approve every checkpoint by the recommended option, in the same way in both assignments; do not edit the rules,
   the personal settings or the frozen assignment during a replay.
4. A replay that stops for a reason outside the delegated work (missing tool, network failure, usage limit) is
   discarded and run again from a fresh worktree; a replay that ends in an escalation of the loop is kept and counted.
5. After the bolt is complete, save the report and the raw files:

```sh
mkdir -p <scratch>/results
integrations/specsmd/bin/aidlc-models report --bolt <bolt> --baseline deep --json \
  > <scratch>/results/<assignment>--<bolt>.json
integrations/specsmd/bin/aidlc-models report --bolt <bolt> --baseline deep \
  > <scratch>/results/<assignment>--<bolt>.txt
cp memory-bank/bolts/<bolt>/model-runs.jsonl <scratch>/results/<assignment>--<bolt>.model-runs.jsonl
cp -r memory-bank/bolts/<bolt>/verification <scratch>/results/<assignment>--<bolt>.verification
```

## 7. Report and cost evaluation

The text report has this shape (placeholders in angle brackets, cost tables shortened):

```text
totals: runs <n> | input <tokens> | output <tokens> | cost <usd> | price unknown <n>

by stage
  <stage> | runs <n> | input <tokens> | cache write <tokens> | cache read <tokens> | output <tokens> | cost <usd>

by tier
  ...

by model
  ...

baseline: tier deep, model <model>
  baseline cost <usd>
  actual cost <usd>
  difference <usd> (<percent>%)

quality
  <bolt>: gates green <n> passed <n> failed, red <n> passed <n> failed; rounds <n>; escalations <n>; confirmed findings <n>; findings <status> <n>, ...
```

Evaluation:

1. Check every report against the complete-data row of section 2; otherwise repeat the replay.
2. `C_deep` and `C_defaults` are the sums of `report.totals.cost_usd` of the JSON reports of each assignment.
3. Cost reduction = `1 - C_defaults / C_deep`; the goal passes at `0.25` or more.
4. Repricing check: the sums of `report.baseline.actual_usd` and `report.baseline.baseline_usd` over the three
   `defaults` reports; difference in percent = `(actual - baseline) / baseline * 100`.
5. When the cost reduction lies within 5 points of the threshold, run both assignments of every bolt once more and use
   the mean of the two runs.

## 8. Quality evaluation

1. Verifier recall. Take the models of `verify.security-verifier`, `verify.functional-verifier` and
   `verify.edge-case-auditor` from `models/assignment.json` of the three `defaults` replays. For every role whose
   assigned model differs from the `model:` value of its role definition (the model of the baseline calibration), run
   the calibration of that role with that model in a scratch worktree of the measured revision: set `model:` of
   `.claude/agents/aidlc-<role>.md` to the assigned model, then run the harness with a date of its own:

```sh
node memory-bank/verification-calibration/tools/calibrate.mjs run --date <YYYY-MM-DD> --scratch <scratch>/calibration \
  --roles <role> --runs 1,2,3 --parallel 2
node memory-bank/verification-calibration/tools/calibrate.mjs score --date <YYYY-MM-DD>
node memory-bank/verification-calibration/tools/calibrate.mjs report --date <YYYY-MM-DD>
```

   The recall of each role must not be lower than in the 2026-10-08 report. A role whose assigned model equals its
   definition model keeps the baseline result.
2. First round. In the reports of the `research-installer-setup` replays, compare the `rounds` value and the final
   decision in `verification/state.json`: when the `deep` replay is `done` in round 1, the `defaults` replay must be
   `done` in round 1.
3. Record the other quality signals of all replays (gate results, escalations, confirmed findings) side by side; they
   do not decide the goal but explain a failure.

## 9. Result

Operations writes a dated report under `memory-bank/operations/` with: the measured revision, the client and its
discovered profile, the price table, the base revision of every bolt, the six report files, `C_deep`, `C_defaults`, the
cost reduction, the repricing check, the recall table per role with the calibration dates, the first-round result, the
discarded replays with their reasons, and the verdict per goal. The replay worktrees are removed afterwards with
`git worktree remove`; their files are not committed.

## 10. Related documents

- [Model selection](guide.md)
- [Configuration reference](configuration.md)
- [Verifier and worker roles, calibration](../verification/roles.md#7-calibration)
- [Verified construction loop](../verification/loop.md)
