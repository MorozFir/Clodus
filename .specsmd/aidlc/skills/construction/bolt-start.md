# Skill: Start/Continue Bolt

---

## Bolt Type Execution

Stages, activities, outputs, and checkpoints come from the bolt type definition:
`.specsmd/aidlc/templates/construction/bolt-types/{bolt_type}.md`

**ALWAYS read bolt type first. Never assume stages or checkpoints.**

---

## Goal

Execute a bolt instance through its defined stages, producing artifacts with human validation at checkpoints defined by the bolt type.

---

## Input

- **Required**: `--bolt-id` - The bolt instance ID
- **Required**: `.specsmd/aidlc/memory-bank.yaml` - artifact schema
- **Optional**: `--stage` - Specific stage to execute (for resuming)

---

## Process

### 1. Load Bolt Context

Read bolt file from path defined by `schema.bolts`:

- Verify bolt exists and is not completed
- Extract: bolt_type, unit, intent, stories, current_stage

### 2. Load Bolt Type Definition (CRITICAL)

**Using the bolt_type extracted in Step 1**, load the bolt type definition:

**Location**: `.specsmd/aidlc/templates/construction/bolt-types/{bolt_type}.md`

**This step is NON-NEGOTIABLE. You MUST:**

1. Read the bolt type file COMPLETELY before any stage execution
2. Extract and understand:
   - **Stages**: Names, sequence, count
   - **Activities**: What to do in each stage
   - **Outputs**: Artifacts to produce
   - **Constraints**: Forbidden actions per stage
   - **Completion Criteria**: How to know a stage is done
   - **Checkpoints**: Where to pause for human validation

**The bolt type IS the execution plan. Follow it exactly.**

```text
┌────────────────────────────────────────────────────────────┐
│  bolt instance defines bolt_type                           │
│  bolt_type definition dictates stages and execution        │
│  bolt-start does NOT define stages or checkpoints          │
└────────────────────────────────────────────────────────────┘
```

### 3. Load Unit Context (CRITICAL)

**After extracting the unit from the bolt file, load its brief for context.**

Load `{intent}/units/{unit}/unit-brief.md` which contains:

- **Purpose and scope**: What the unit is responsible for
- **Key entities**: Domain concepts to work with
- **Technical constraints**: Specific limitations
- **Dependencies**: Other units this depends on
- **Unit type and bolt type**: Frontend vs backend, DDD vs simple

This context is essential for understanding what you're building.

### 4. Load Agent Context

Load context as defined in `.specsmd/aidlc/context-config.yaml` for the `construction` agent:

```yaml
agents:
  construction:
    required_context:
      - path: standards/tech-stack.md
      - path: standards/coding-standards.md
    optional_context:
      - path: standards/system-architecture.md
      - path: standards/api-conventions.md
```

1. Load all `required_context` files (warn if missing with `critical: true`)
2. Load `optional_context` files if they exist

**Note**: This is agent-level context. Bolt-type-specific context loading may be added later.

### 5. Determine Current Stage

Based on bolt state:

- **planned** → Start with first stage, update bolt file immediately (see Step 6)
- **in-progress** → Continue from `current_stage`
- **completed** → Inform user bolt is done
- **blocked** → Show blocker, ask how to resolve

### 6. Update Bolt File on Start (CRITICAL - DO FIRST)

**⚠️ BEFORE any stage work begins, update the bolt file IMMEDIATELY.**

First create the branch and worktree of the bolt (planned bolts only; skip when `bolt.md` already has a `git:` block with `branch`):

- **Model selection set up** (`memory-bank/model-selection.yaml` exists): start the planned bolt with
  `aidlc-run start <bolt-id>` as described in step 7, item 2, before anything else of this step. The runner accepts only
  a `planned` bolt and creates the branch and the worktree itself, so do not run `aidlc-git bolt start` and do not
  change the status before it. The status change, the construction log and the freeze below are then done by the
  session that executes the bolt (the worker, or this session for backend `session`) in the worktree of the result.
  A bolt started by the coordinator (`aidlc-run start`, or `aidlc-git bolt start --isolated` before the worker launch)
  is still `planned` when the worker begins: the worker sets `status: in-progress` and `started` in `bolt.md` as the
  first change, because `bolt-complete.cjs` refuses a bolt whose status is `planned`.
- **Model selection not set up**: create them directly:

```text
aidlc-git bolt start <bolt-id>
```

The command prints the bolt branch and its worktree and records them in the `git:` block of `bolt.md`. Continue all further work of this bolt (bolt file updates, stage artifacts, code) in the worktree that the command prints.

When transitioning from `planned` to `in-progress`:

```yaml
---
status: in-progress          # was: planned
started: {ISO-8601-timestamp} # was: null
current_stage: {first-stage}  # was: null (e.g., "domain-model")
---
```

**This is NON-NEGOTIABLE.** The bolt file must reflect that work has begun before any stage activities start. This ensures:

1. Progress is tracked even if execution is interrupted
2. Other tools/agents see accurate status
3. Resumption works correctly

**Also update construction log** (see "Update Construction Log" section below).

**Freeze the model assignment** before stage 1 work begins. Model selection is set up when
`memory-bank/model-selection.yaml` exists; then run:

```text
aidlc-models freeze --bolt <bolt-id>
```

The command resolves every stage of the bolt type (plus the `verify.*` roles of a tdd-verified bolt) and writes
`memory-bank/bolts/<bolt-id>/models/assignment.json`, so later edits of the model settings do not change this bolt.
A resumed bolt that already has the file keeps it (do not pass `--force` unless the human asks to re-freeze). A
non-zero exit (3: no possible tier or no discovered models, 5: configuration error) stops the bolt: show the message
and wait for the human; do not continue on another model. Without `memory-bank/model-selection.yaml`, skip the freeze
and the delegation of step 7, run every stage in this session as before, and show one line: "Model selection is not
set up; run the `model-setup` skill of the master agent to enable it."

### 7. Execute Stage

For the current stage, follow the bolt type definition:

1. **Present Stage Context**:

   ```markdown
   ## Stage: {stage-name}

   ### Objective
   {From bolt type definition}

   ### Activities
   {From bolt type definition}

   ### Expected Output
   {From bolt type definition}

   ### Stories in Scope
   {From bolt instance}
   ```

2. **Choose the Executor** (once per bolt, before its first stage; skip this item when this session already runs
   the bolt as its worker, that is when it was started with the run brief of the bolt):

   One execution model applies: the bolt is the unit given to a worker, and every stage of the bolt runs in the
   session that executes the bolt. No stage is handed to another executor; the roles of a bolt type (test author,
   implementer, verifiers, refuter) run as subagents of the session that executes the bolt.

   Ask the runner for the backend first, then start the bolt:

   ```text
   aidlc-run start <bolt-id> --dry-run --json
   aidlc-run start <bolt-id> --json [--backend orca|subagent|session] [--coordinator-mode <permission-mode>]
   ```

   The backend comes from `--backend`, the intent setting `execution.backend`, the personal `executor` of
   `memory-bank/model-selection.local.yaml`, `memory-bank/execution.yaml` and the decision table, in this order;
   `result.rule` names the row that decided. Pass `--coordinator-mode` with the permission mode of this session when it
   is known. The start creates the bolt worktree, writes the brief `memory-bank/bolts/<bolt-id>/run/brief.md` and the
   permission profile `run/permissions.json`. The `result` names the `backend`:

   - `session`: run the stages in this session, in the worktree of the result, as described below.
   - `subagent`: the coordinator performs the spawn from the printed spawn spec: one background subagent with the
     `spawn` of the result: agent type `spawn.agent_type`, `model` = `spawn.model`, `effort` = `spawn.effort` when not
     null, run in background, and a prompt that names the brief `spawn.prompt_file`. A `needs-decision` result of the
     worker is a question: route it as described under "Questions and decisions", then continue the same agent with
     the answer. A subagent bolt worker cannot spawn nested subagents: the coordinator spawns the roles of the bolt
     type (test author, implementer, verifiers, refuters) at the stage boundaries, in the bolt worktree, and passes
     the outputs on. A bolt that needs the full worker profile (roles spawned by the worker itself, a visible
     terminal, surviving a coordinator restart) runs on `orca`.
   - `orca`: when the result contains `launch.prepare` and `launch.wait`, run
     `aidlc-run launch <bolt-id> --json` with a command timeout of 600000 ms. The command reuses the prepared
     run, creates its terminal, executes `launch.wait` with a command timeout of 600000 ms, and sends the task
     only after `terminal wait --for tui-idle --json` reports readiness. It records the returned dispatch id;
     note `result.terminal` and `result.dispatch`. When readiness fails or times out, it exits 3 naming the terminal
     without sending the task: stop, report the failure and wait for the human. Do not execute the launch arrays manually.
     For a single-step client whose result has only `launch.argv`, run that argv as given and note its dispatch id.
     Wait for the completion message (`worker_done`) through Orca orchestration.

   The backend and the rule that selected it are read from the output of `aidlc-run start` and are never chosen by
   hand. The decision table is in `docs/en/execution/guide.md`.

   **Questions and decisions** (coordinator side): a question, checkpoint or escalation of a running bolt is shown by
   `aidlc-run inbox --intent <intent-id>` and answered with `aidlc-run answer <id> ...`. Workers never open a local
   prompt; the coordinator does not use `orca terminal send`, `orca terminal read`, `orchestration check --all` or a
   hand-written watcher script to reach a worker. Before each checkpoint, finding disposition, procedural approval,
   push/MR, spec-wrong, abort or scope decision run `aidlc-run decide-allowed --kind <kind> --intent <intent-id>`
   (autonomy level per intent): on `ask-human` ask the developer, on `allow` decide by the recommendation and record
   the decision with `decided-by: coordinator`, the level and the rule. Push, MR/PR creation and merge stay with the
   developer at every level except the delivery of an intent at level `autonomous`: there only `aidlc-git publish --intent
   <id> --confirm` and `aidlc-git pr merge --intent <id> --confirm` from the main session for an allowed target are
   delegated (see "Intent delivery" of `.specsmd/aidlc/agents/construction-agent.md`).
   Workers launched by `aidlc-run` cannot record human or coordinator decisions (`--approved-by`, human-only
   `aidlc-gate` commands): the coordinator runs the decision command in the bolt worktree.

   **Restart of the coordinator**: run `aidlc-run state --intent <intent-id>` and `aidlc-run inbox --intent
   <intent-id>` before any `start`, show the pending questions again and continue the loop from the recorded state.

   A non-zero exit (3: the bolt cannot start or its backend is unavailable, 5: configuration error) of
   `aidlc-run start` stops the bolt: show the message and wait for the human. Never start the bolt on another backend
   or model without the human.

3. **Perform Activities** (in the session that executes the bolt):
   - Follow bolt type's activity instructions exactly
   - Create artifacts as specified
   - Respect constraints (e.g., "no code in this stage")

4. **Generate Outputs**:
   - Create specified output artifacts
   - Use templates if specified by bolt type
   - Place in correct paths per schema
   - When a worker ran the bolt, read its artifacts and check them against the completion criteria of each stage
     before the checkpoint

5. **Record the Run** (only when step 2 started the bolt): after the worker reported the end of the bolt (completed with
   `bolt-complete.cjs` in its worktree), end the run and integrate it with one command:

   ```text
   aidlc-run finish <bolt-id> --outcome <completed|failed> [--orca-dispatch <dispatch-id>] [--observed-model <model>]
   ```

   Pass `--orca-dispatch` for an Orca worker (usage is read from the worker record) and `--observed-model` when the
   worker reported the model it ran on. The record carries the backend as `executor` and the note
   `backend-rule:<rule>`. For an isolated bolt, `finish` also integrates the bolt branch (see step 10). A failed
   `finish` is shown as a warning; the bolt result stands.

### 8. Handle Checkpoints (As Defined by Bolt Type)

The bolt type definition specifies:

- **Which stages have checkpoints**
- **What to present at each checkpoint**
- **What approval means**

Checkpoints of a bolt executed in this session run here. For a stage that ran on a subagent or an Orca worker, the
worker raises the checkpoint as a question (`aidlc-run ask`); the coordinator receives it with `aidlc-run inbox`,
applies `aidlc-run decide-allowed`, and presents the summary to the human only when the result is `ask-human`.

If the current stage has a checkpoint:

```text
## Stage Complete: {stage-name}

{Present summary as specified by bolt type}

Ready to proceed?
1 - Approve and continue
2 - Need changes (specify)
```

**Wait for user response before proceeding.**

If the bolt type specifies automatic validation criteria, follow those rules.

### 8b. Final Stage Checkpoint (CRITICAL RE-READ)

**⚠️ If this is the FINAL stage of the bolt**, before presenting completion:

1. **STOP** and re-read **Step 10** from this skill
2. This step is often skipped due to context distance - re-reading prevents this
3. Do NOT report bolt as complete until you have executed Step 10

```text
┌─────────────────────────────────────────────────────────────┐
│  FINAL STAGE DETECTED                                       │
│  → Re-read Step 10 NOW                                     │
│  → You MUST run: node .specsmd/aidlc/scripts/bolt-complete.cjs │
│  → Do NOT manually edit story files                        │
└─────────────────────────────────────────────────────────────┘
```

### 9. Update Bolt File on Stage Completion

**Trigger**: After EACH stage completion (not just final stage).

After each stage completion:

- Add stage to `stages_completed` with timestamp
- Update `current_stage` to next stage

**⚠️ TIMESTAMP FORMAT**: See `memory-bank.yaml` → `conventions.timestamps`

```yaml
---
status: in-progress
current_stage: {next-stage-from-bolt-type}
stages_completed:
  - name: {stage-name}
    completed: {timestamp}
    artifact: {artifact-filename}
---
```

**Commit the stage**: stage the artifacts of the stage with `git add <paths of the stage artifacts and the changed files>`, read `git diff --cached`, write the summary from the diff following `commit.style` and `commit.language` of `memory-bank/git.yaml`, then call:

```text
aidlc-git commit --intent <intent-id> --bolt <bolt-id> --stage <stage-name> --summary "<summary>"
```

For a bolt without a `git:` block in `bolt.md` (no bolt branch), skip `aidlc-git commit` and tell the user that the stage is not committed.

**If this is the FINAL stage**, proceed to **Step 10** (bolt completion).

**If this is NOT the final stage**, update bolt file and proceed to next stage. Stop here.

---

### 10. Mark Bolt Complete (HARD GATE - MANDATORY ON FINAL STAGE)

**Trigger**: ONLY when this is the FINAL stage.

```text
⛔ HARD GATE - SCRIPT EXECUTION REQUIRED
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
You CANNOT report bolt completion without:
1. Running the bolt-complete.cjs script
2. Showing the script output to the user

If you skip this, the memory-bank becomes inconsistent.
Do NOT manually edit story files - the script handles everything.
```

**First render the model summary** when model selection is set up (`memory-bank/model-selection.yaml` exists):

```bash
aidlc-models summary --bolt {bolt-id}
```

It writes the table stage | executor | tier | model | effort | runs | tokens | cost of the run records between fixed
markers in `bolt.md` (a second run replaces the table), so the completion commit includes it. A failure is shown as a
warning and does not stop the completion.

**Run this command:**

```bash
node .specsmd/aidlc/scripts/bolt-complete.cjs {bolt-id}
```

Optionally pass the summary text of the git commit: `node .specsmd/aidlc/scripts/bolt-complete.cjs {bolt-id} --summary "<summary>"`. Without it the script uses a technical default that names the bolt id.

**What this command does (deterministically):**

1. Updates bolt file to `status: complete`
2. Updates ALL stories in bolt's `stories` array to `status: complete, implemented: true`
3. Updates unit status if all bolts for unit are complete
4. Updates intent status if all units for intent are complete
5. For a bolt whose `bolt.md` has a `git:` block with `branch`, runs `aidlc-git commit --intent <intent-id> --bolt <bolt-id> --stage complete --summary "<summary>"` in the bolt worktree and prints `aidlc-git commit exit <n>`. A non-zero exit code makes the script exit 1 after the status updates; show it to the user and do not repeat the status updates by hand. A bolt without a `git:` block skips the call. The script does not integrate the bolt branch and does not run the git step when story updates had errors.

**Integration** is a separate step of the coordinator: `aidlc-run finish <bolt-id> --outcome completed` integrates an isolated bolt (`bolt/<bolt-id>`) into the topic branch from the topic worktree, in dependency order, with one `--no-ff` merge commit carrying the trailer `Bolt: <bolt-id>`, marks the run integrated and commits `events.jsonl`. A session bolt that ran on the topic branch (`bolt_branches: when-isolated`) needs no integration. A worker that is not the coordinator does not run `aidlc-run finish`; it reports `ready for bolt-complete` and the arguments of the script, and the coordinator completes and integrates.

**If the git step failed**, the bolt is already `complete` and a rerun of the script is refused. Run the retry command the script prints: the failed commit call, from the bolt worktree.

If `aidlc-run finish` reports an integration conflict, the run stays finished-not-integrated; follow the continue procedure it prints.

**Example output:**

```text
════════════════════════════════════════
Bolt Completion: analytics-tracker-events
════════════════════════════════════════

Bolt: analytics-tracker-events
Intent: installer-analytics
Unit: analytics-tracker
Stories: 12

✓ Bolt status: in-progress → complete

Updating stories:
  ✓ initialize-mixpanel - draft → complete
  ✓ generate-machine-hash - draft → complete
  ...

Stories: 12 updated, 0 skipped, 0 errors

✓ Unit status: in-progress → complete
✓ Intent status: construction → complete

════════════════════════════════════════
✓ Bolt Complete: analytics-tracker-events
════════════════════════════════════════
```

**Do NOT manually edit story files.** The command handles everything deterministically.

**Verify the script completed successfully:**

After running the command, verify the changes were applied correctly:

- [ ] **Bolt file updated**:
  - [ ] `status: complete`
  - [ ] `current_stage: null`
  - [ ] `completed: {timestamp}` set

- [ ] **Stories updated** (sample 2-3 from the bolt's stories array):
  - [ ] `status: complete`
  - [ ] `implemented: true`

- [ ] **Unit status updated** (if all bolts for this unit are complete):
  - [ ] Check `{intent}/units/{unit}/unit-brief.md` → `status: complete`

- [ ] **Intent status updated** (if all units for this intent are complete):
  - [ ] Check `{intent}/intent.md` → `status: complete`

**If any verification fails**, the script may have encountered an error. Check the console output for error messages.

---

## Update Construction Log

**IMPORTANT**: Update the construction log at key execution points.

### Location

`{unit-path}/construction-log.md`

### On First Bolt Start

If construction log doesn't exist, create it using template:
`.specsmd/aidlc/templates/construction/construction-log-template.md`

### On Bolt Start

```markdown
- **{ISO-8601-timestamp}**: {bolt-id} started - Stage 1: {stage-name}
```

### On Stage Completion

```markdown
- **{ISO-8601-timestamp}**: {bolt-id} stage-complete - {stage-name} → {next-stage}
```

### On Bolt Completion

```markdown
- **{ISO-8601-timestamp}**: {bolt-id} completed - All {n} stages done
```

---

## Output (Stage Execution)

```markdown
## Executing Bolt: {bolt-id}

### Current Stage: {stage-name}
**Type**: {bolt-type}
**Progress**: Stage {n} of {total}

### Activities Performed
1. ✅ {activity 1}
2. ✅ {activity 2}
3. ⏳ {activity 3 - in progress}

### Artifacts Created
- `{path/to/artifact}` - {description}

### Stories Addressed
- ✅ **{story-slug}**: {criteria} - Complete
- ⏳ **{story-slug}**: {criteria} - In Progress

---

### Checkpoint (if defined by bolt type)
> "{checkpoint prompt from bolt type definition}"
```

---

## Output (Bolt Completed)

```markdown
## Bolt Complete: {bolt-id}

### Summary
- **Type**: {bolt-type}
- **Duration**: {time elapsed}
- **Stages Completed**: {all stages from bolt type}

### Artifacts Produced
{List artifacts as defined by bolt type}

### Stories Delivered
- ✅ **{story-slug}**: Complete
- ✅ **{story-slug}**: Complete

### Actions

1 - **next**: Start next bolt
2 - **list**: Review all bolts for this unit
3 - **operations**: Proceed to Operations (if all complete)

**Type a number or press Enter for suggested action.**
```

---

## Bolt Completion Checklist

**Use this checklist to verify all completion tasks are done:**

```text
□ Bolt file updated:
  □ status: complete
  □ completed: {timestamp}
  □ current_stage: null

□ Stories updated (Step 10):
  □ Each story in bolt's stories array:
    □ status: complete
    □ implemented: true

□ Status cascade checked (Step 11):
  □ Unit status updated if all bolts complete
  □ Intent status updated if all units complete

□ Construction log updated:
  □ "{bolt-id} completed" entry added
```

---

## Transition

After bolt completion:

- → **Next Bolt** - if more bolts in unit
- → **Operations Agent** - if all unit bolts complete

---

## Test Contract

```yaml
input: bolt-id, bolt type definition
output: Artifacts as defined by bolt type
checkpoints: As defined by bolt type (0 to N)
```
