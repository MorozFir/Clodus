---
name: aidlc-configure
description: Configures the AI-DLC methodology and the toolkit of the project through questions - language and personal settings, project standards, git and delivery rules, parallel execution, verification and test policy, models, the autonomy level, every other settings key, project rules in CLAUDE.md and AGENTS.md, research providers and MCP registration, Claude Code permissions, context loading and the installed components. Shows the current values, asks one section at a time, writes each answer to the project file or to the personal `*.local.yaml` file by the key class, validates the result and offers a commit of the project files. Use for the first configuration and for any later change of the settings.
---

# Configure the methodology

The settings of the methodology live in `memory-bank/`. Each file has two layers: the committed project file
`memory-bank/<name>.yaml` (shared by the team) and the git-ignored personal file `memory-bank/<name>.local.yaml` (one
developer). A personal value overrides the project value of the same key. Documentation in the toolkit repository:
`docs/en/install/settings.md`.

The skill is a conversation: show, ask, confirm, write. Never change a value the developer did not choose.

## Rules (CRITICAL)

1. **Key classes.** For `memory-bank/{git,execution,autonomy,verification,model-selection}.yaml` the class of every
   top-level key is in the table "Key classes" at the end of this file. A
   `project` key is written only to the project file, a `personal` key only to the personal file. For a `both` key ask
   one question: "for the whole team (project file) or only for you (personal file)?". A key of these files that is
   not in the table is not written. The other files of sections 9-13 name their own project and personal file.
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
| 8. Any other key | every other key of the five files |
| 9. Research and MCP | providers {..}; SearXNG {..}; clients {..} (`clodus setup --check`) |
| 10. Project rules | rules present in `CLAUDE.md` {list}; `AGENTS.md` {present/absent}; personal instructions {yes/no} |
| 11. Claude Code permissions | project allow/ask/deny {counts}; personal {counts}; toolkit hooks {ok/missing} |
| 12. Context loading | required and optional standards per agent |
| 13. Installed components | clients, SearXNG, gitleaks from `clodus-installer doctor` |
```

Then ask which sections to configure: all in order, a list of numbers, or a free request ("change the CI wait time",
"reset the coverage thresholds to the defaults"), which goes to the section that owns the key. On a project without `memory-bank/project.yaml`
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

### 8. Any other key

Every top-level key of `memory-bank/{git,execution,autonomy,verification,model-selection}.yaml` that the sections
above do not ask (for example `merge_request`, `suite`, `merge_strategy`, `name_max_length`, `worktree_root`, `cost`,
`tests`, `max_parallel_refuters`, `subagent_resume`, `accept_coordinator_prompts`, `orca_required`, `loop`,
`blocking`, `checkpoints`, `timeouts`, `mutation`, `exclusions`, `constraints`, `prices`, `discovery`,
`effort_by_complexity`, `free_routing`) is changed on request:

1. List the keys of the chosen file with their current value and the one-line meaning from the comment above the key
   in the project file (the files carry an EN comment for every key).
2. For the chosen key show the allowed values from that comment, the current project value and the personal value,
   then ask the new value and the file by rule 1.
3. A nested key (for example `merge_request.require_ci`) is changed alone; its siblings keep their values.
4. "Reset to the default" removes the key from the personal file, or restores the value of the shipped seed file
   `<name>.yaml` of the toolkit (`$HOME/.local/share/clodus/src/integrations/installer/src/templates/files/` after a
   bootstrap installation) when that file has it; otherwise ask the value.

The autonomy keys `default_level` and `history` stay under rule 2.

### 9. Research and MCP (`.clodus/config.yaml`, `.mcp.json`, client registrations)

Run `clodus setup --check` and show the report. Ask:

1. Providers: `arxiv`, `deepwiki`, `context7`, `github-search`, `searxng` (multi-select).
2. SearXNG: `none`, `managed` (local container, needs docker), or the URL of an existing instance.
3. Clients to register: `claude`, `codex`.
4. Keys: Context7 from `env` (`CONTEXT7_API_KEY`) or `prompt`; GitHub from `env` (`GITHUB_TOKEN`) or `gh`
   (`gh auth token`). A secret never passes through this conversation: for `prompt` print `clodus setup` for the
   developer to run with the `!` prefix.

Apply with `clodus setup --yes --root <project root> --providers <list> --searxng <value> --clients <list>` (add
`--purge-credentials` when a provider with a stored key is removed), then `clodus setup --check`. Other keys of the
`research` section (`order`, `timeout_seconds`, `fetch`, `guard`, `limits`, `searxng.allow_public`) are edited in
`.clodus/config.yaml` like section 8; unknown keys are rejected by `clodus`, so change only the keys of the
toolkit page `docs/en/research/configuration.md` (`$HOME/.local/share/clodus/src/docs/en/research/configuration.md` after a
bootstrap installation).

### 10. Project rules (`CLAUDE.md`, `AGENTS.md`) and personal instructions (`CLAUDE.local.md`)

`CLAUDE.md` holds the rules every session of the project follows; `AGENTS.md` is the same text for Codex and is kept
identical when it exists. Show the rules present, then offer this catalogue; each rule is on or off, and an enabled rule
is a short section of `CLAUDE.md`:

| Rule | Question |
|------|----------|
| Assistant mentions | Forbid mentions of assistants and attribution trailers (`Co-Authored-By`, "Generated with") in code, docs, commits, MR/PR and issues? |
| Commit and MR/PR text | Style (dry and technical / free), language (`en`/`ru`), MR/PR description sections |
| Git workflow | Gitflow (`main` + `dev`, topic branches) or trunk (`main` only); who pushes and merges |
| Documentation languages | One language, or two mirrored trees (`docs/en`, `docs/ru`, `README.md` + `README.ru.md`) |
| Code comment language | English, Russian, or bilingual (English first) |
| Documentation per intent | Is an intent complete only with its documentation updated? |
| Bolt type selection | Code units use `tdd-verified-construction-bolt`, documentation and spikes the simple types? |
| Identifiers | Kebab-case slugs with the intent hash, never ordinal numbers (keep on) |
| Validation cadence | Follow `memory-bank/policies/test-execution.md` (keep on) |

Write the chosen rules in English, show the diff of `CLAUDE.md` before writing, change only the sections of the chosen
rules and keep other text. Free-text rules of the team are added on request. Personal instructions of the developer
(for example "answer briefly") go to `CLAUDE.local.md` below `agent_language`.

### 11. Claude Code permissions (`.claude/settings.json`, `.claude/settings.local.json`)

The `hooks` of `.claude/settings.json` belong to the toolkit (guards, session start): never remove or change them;
`clodus-installer doctor` checks them (`project.hooks`). Permission rules (`permissions.allow`, `permissions.ask`,
`permissions.deny`, for example `Bash(npm test:*)`) are asked per rule: for the team in `.claude/settings.json`, for
the developer only in `.claude/settings.local.json` (git-ignored like the other personal files, rule 4). Show the JSON
change before writing and keep the file valid JSON.

### 12. Context loading (`.specsmd/aidlc/context-config.yaml`)

Shows which standards each agent loads (`required_context`, `optional_context`) and what happens when a critical one
is missing (`on_missing_critical.action`, for example `warn` or `continue`). The file is a toolkit file: a local change is kept by
`clodus-installer upgrade` and reported as locally modified, and `--force` would overwrite it; say so before editing.

### 13. Installed components (system scope)

Show the `system.*` checks of `clodus-installer doctor`. Changes are installer commands for the developer to run with
the `!` prefix, because they install packages or change other projects:

- add or remove a client: `clodus-installer install --client claude,codex`;
- managed SearXNG: `clodus-installer install --searxng` (needs docker);
- skip gitleaks: `clodus-installer install --no-gitleaks`;
- repair: `clodus-installer doctor --fix`; update: rerun the bootstrap command; remove: `clodus-installer uninstall`.

## Step 3: validate

Run `clodus-installer doctor` when it is available (checks `project.settings`, `project.personal-settings`,
`project.hooks` and the system), else `npx clodus doctor`; after section 9 also `clodus setup --check`, after section 5
`aidlc-gate verifier check`, after section 6 `aidlc-models doctor`. Fix every reported settings error before the summary. Show what changed, per file, as
`key: old -> new`.

## Step 4: commit the project files

List the changed project files. Commit them only after the developer confirms, and only on a topic branch: on `main`,
`dev` or another protected branch, print the commands for the developer instead. Message:
`chore(config): <what changed>` with a body listing each file and key. Never stage a personal file.

## Key classes

Same table as `integrations/specsmd/src/shared/settings-overlay.ts` of the toolkit; nested keys take the class of their
top-level key.

| File | Class | Keys |
|------|-------|------|
| `git` | project | `target_branch`, `base_branch`, `protected_branches`, `remote`, `bolt_branches`, `bolt_integration`, `merge_strategy`, `pr_tool`, `name_max_length`, `commit`, `merge_request`, `suite` |
| `git` | both | `schema`, `worktree_provider`, `worktree_root` |
| `execution` | project | `orca_required`, `accept_coordinator_prompts`, `audit_log`, `subagent_resume` |
| `execution` | both | `schema`, `backend`, `cost`, `max_parallel_bolts`, `verifiers_per_bolt`, `max_parallel_refuters`, `min_free_memory_mb`, `tests` |
| `autonomy` | project | `default_level`, `history` |
| `autonomy` | both | `schema`, `notify` |
| `model-selection` | project | `constraints`, `prices`, `on_unavailable`, `default_client`, `discovery`, `effort_by_complexity`, `free_routing` |
| `model-selection` | personal | `client`, `executor`, `available_models`, `unavailable_models` |
| `model-selection` | both | `schema`, `clients`, `stages`, `tiers` |
| `verification` | project | every key (no personal overlay) |
