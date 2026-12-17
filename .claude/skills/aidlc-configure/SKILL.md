---
name: aidlc-configure
description: Configures the AI-DLC methodology of the project through questions - language and personal settings, project standards, git and delivery rules, parallel execution, verification and test policy, models and the autonomy level. Shows the current values, asks one section at a time, writes each answer to the project file or to the personal `*.local.yaml` file by the key class, validates the result and offers a commit of the project files. Use for the first configuration and for any later change of the settings.
---

# Configure the methodology

The settings of the methodology live in `memory-bank/`. Each file has two layers: the committed project file
`memory-bank/<name>.yaml` (shared by the team) and the git-ignored personal file `memory-bank/<name>.local.yaml` (one
developer). A personal value overrides the project value of the same key. Documentation: `docs/en/install/settings.md`.

The skill is a conversation: show, ask, confirm, write. Never change a value the developer did not choose.

## Rules (CRITICAL)

1. **Key classes.** The class of every top-level key is defined in
   `integrations/specsmd/src/shared/settings-overlay.ts` when the file exists, else in the table of
   `docs/en/install/settings.md`, section 2. A `project` key is written only to the project file, a `personal` key only
   to the personal file. For a `both` key ask one question: "for the whole team (project file) or only for you
   (personal file)?".
2. **Autonomy level.** `default_level` and `history` of `memory-bank/autonomy.yaml` are never written by this skill.
   Explain the levels and print the command for the developer to run in the terminal with the `!` prefix:
   `aidlc-run autonomy set --project --level <supervised|assisted|autonomous> --set-by <name>`.
3. **Edits.** Change only the answered keys, with the Edit tool, keeping the comments and the order of the file. A
   missing personal file is created with only the answered keys. Never add a key that is not in the class table.
4. **Personal files.** Never stage or commit `CLAUDE.local.md` or `memory-bank/*.local.yaml`. When `git status` shows
   one as untracked, report that `.gitignore` lacks the entry (`clodus-installer install --scope project` restores the
   managed block) and stop writing personal files.
5. **Question format.** One section at a time. Each question shows the current value as option 1 "keep current" and
   numbered alternatives with a one-line explanation; an empty answer keeps the current value. Use the
   AskUserQuestion tool when it is available.
6. **Language.** Ask and explain in `agent_language` of `CLAUDE.local.md`; the files stay in English.

## Step 1: show the current state

Read `memory-bank/{git,execution,autonomy,verification,model-selection}.yaml`, their `*.local.yaml` overlays,
`CLAUDE.local.md`, `memory-bank/project.yaml` and the file list of `memory-bank/standards/`. Run `aidlc-run autonomy get`
when it is available. Show one block:

```markdown
## Methodology settings

| Section | Current values |
|---------|----------------|
| 1. Personal | language {ru/en/not set}; clients {..}; worktree provider {..} |
| 2. Project standards | project type {..}; standards {list or none} |
| 3. Git and delivery | target {..}; protected {..}; bolt integration {..}; PR tool {..}; commit scope {..} |
| 4. Execution | backend {..}; parallel bolts {..}; verifiers per bolt {..}; free memory {..} MB |
| 5. Verification and tests | roles {..}; required {..}; coverage thresholds {..} |
| 6. Models | default client {..}; tiers configured {yes/no} |
| 7. Autonomy | level {..} |
```

Then ask which sections to configure: all in order, or a list of numbers. On a project without `memory-bank/project.yaml`
or without standards, recommend "all".

## Step 2: configure the chosen sections

### 1. Personal

Run the procedure of `.specsmd/aidlc/skills/master/personal-setup.md`: language, clients and available models,
personal keys of `execution`, `autonomy` (`notify`) and `model-selection`, `worktree_provider`. It writes only
`CLAUDE.local.md` and `memory-bank/*.local.yaml`.

### 2. Project standards

Run steps 2-6 of `.specsmd/aidlc/skills/master/project-init.md`: project type, then each standard of the catalog with
its facilitation guide (tech stack, coding standards, system architecture, UX, API conventions). An existing standard
is shown and changed only on request.

### 3. Git and delivery (`memory-bank/git.yaml`, project keys)

Ask in this order:

| Key | Question | Options |
|-----|----------|---------|
| `target_branch` | Where are finished intents delivered? | `dev` (Gitflow), `main` (trunk), other |
| `protected_branches` | Branches nobody commits to directly | `[main, dev]`, `[main]`, other |
| `remote`, `pr_tool` | Remote and MR/PR tool | `origin` + `gh` (GitHub), `origin` + `glab` (GitLab), other |
| `bolt_branches` | When does a bolt get its own branch and worktree? | `when-isolated` (parallel bolts only), `always` |
| `bolt_integration` | How does a finished bolt reach the topic branch? | `local-merge`, `pr` |
| `commit` | Commit rules | types, scope `required`/`optional`, body required, language `en`/`ru`/`any`, forbidden patterns |

Without `memory-bank/git.yaml` create it with
`aidlc-git config init [--commit-type <type>]... [--scope required|optional] [--body-required] [--forbidden-pattern <regex>]... [--language en|ru|any] [--style "<text>"]`
(see `project-init.md`, step 7), then edit the other keys. With the file present, edit the keys.

### 4. Execution (`memory-bank/execution.yaml`)

| Key | Class | Question | Options |
|-----|-------|----------|---------|
| `backend` | both | Where do bolts run? | `auto`, `orca` (Orca worker terminals), `subagent` (subagents of the session), `session` (one by one in this session) |
| `max_parallel_bolts` | both | How many bolts at once? | 1, 2, 4 (default), other |
| `verifiers_per_bolt` | both | How many verifiers per bolt in parallel? | 1, 2, 3 (default) |
| `min_free_memory_mb` | both | Free memory needed to start one more bolt | 2048, 4096 (default), other |
| `audit_log` | project | Write the per-action audit log? | `on` (default), `off` |

### 5. Verification and tests (`memory-bank/verification.yaml`, `memory-bank/policies/test-execution.md`)

1. Test command and profile (`default_profile`, `profiles`): show the detected profile and its commands; change on
   request.
2. Coverage thresholds of changed lines and branches (`thresholds`).
3. Review roles: `default_roles` (default `security`, `functional`, `edge-case`) and `required_roles`. To add a role
   with its own focus run the skill `aidlc-verifier-create`.
4. Validation cadence: whether the full suite runs only at the integration boundary; record the answer in
   `memory-bank/policies/test-execution.md`.

Afterwards run `aidlc-gate verifier check`.

### 6. Models (`memory-bank/model-selection.yaml`)

Run `.specsmd/aidlc/skills/master/model-setup.md`: project mode for the clients and tiers of the team, personal mode
for the models of this developer. Afterwards run `aidlc-models doctor`.

### 7. Autonomy

Show the current level and this table, then print the command of rule 2 with the chosen level. Do not run it.

| Level | Decisions delegated to the coordinator |
|-------|----------------------------------------|
| `supervised` | none; every decision goes to the developer |
| `assisted` | procedural decisions |
| `autonomous` | checkpoints, finding dispositions, procedural decisions, push/MR/merge of an intent into an allowed target |

Release, hotfix, targets in `main`, spec conflicts, abort and scope changes stay with the developer at every level.

## Step 3: validate

Run `clodus-installer doctor` when it is available (checks `project.settings` and `project.personal-settings`), else
`npx clodus doctor`. Fix every reported settings error before the summary. Show what changed, per file, as
`key: old -> new`.

## Step 4: commit the project files

List the changed project files. Commit them only after the developer confirms, and only on a topic branch: on `main`,
`dev` or another protected branch, print the commands for the developer instead. Message:
`chore(config): <what changed>` with a body listing each file and key. Never stage a personal file.
