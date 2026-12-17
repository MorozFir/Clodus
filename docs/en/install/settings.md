# Settings and first run

[Русский](../../ru/install/settings.md)

## 1. Project and personal settings

The settings files of `memory-bank/` have two layers:

- Project files `memory-bank/<name>.yaml` are committed and shared by the team: `git.yaml`, `execution.yaml`,
  `autonomy.yaml`, `model-selection.yaml`.
- Personal files `memory-bank/<name>.local.yaml` and `CLAUDE.local.md` belong to one developer. They are git-ignored by
  the managed `.gitignore` block and are never committed.

A personal file overrides the project file of the same name: mappings are merged per key, scalars and lists are
replaced, and without a personal file the project file applies unchanged. Nested keys take the class of their
top-level key.

## 2. Key classification

Each top-level key has a class. `project` keys are valid only in the committed file, `personal` keys only in the
personal file, `both` keys in either of them. A `project` key in a personal file is refused by the settings loader and
reported by `clodus doctor` (`project.personal-settings`), as is an unknown key.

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

The autonomy level keys (`default_level` and `history` of `memory-bank/autonomy.yaml`) are project-only. The level is
never written to a personal file and is changed only by the developer from the terminal with `aidlc-run autonomy set`.

The table is defined in `integrations/specsmd/src/shared/settings-overlay.ts`; the doctor repeats it in
`integrations/installer/src/doctor/settings-keys.ts`.

## 3. First run of the master command

After the install the first activation of the `/specsmd-master-agent` command runs `clodus-installer doctor --json`
(when `clodus-installer` is on `PATH`, else `npx --no-install clodus doctor --json`) and detects two kinds of missing setup separately. A gap of one kind never triggers the
questions of the other.

| Missing | Condition | Skill that runs |
|---------|-----------|-----------------|
| Project setup | no file in `memory-bank/standards/`, or no `memory-bank/project.yaml` | `project-init` |
| Personal setup | no `agent_language:` line in `CLAUDE.local.md`, or no `memory-bank/model-selection.local.yaml` | `personal-setup` |

**project-init** (a new project) introduces the methodology and asks the project questions: project type and standards,
commit rules (`aidlc-git config init`), the models available to the team (`aidlc-models discover`), the target branch,
the test and coverage policy and the verifiers. It writes only committed files: `memory-bank/*.yaml`,
`memory-bank/standards/`, `memory-bank/policies/`. The autonomy level is not asked.

**personal-setup** stores the preferences of one developer: language (`agent_language` in `CLAUDE.local.md`), clients
and available models (`memory-bank/model-selection.local.yaml`), personal keys of `execution`, `autonomy` and
`model-selection`, and `worktree_provider` in `memory-bank/git.local.yaml`. It writes only `CLAUDE.local.md` and
`memory-bank/*.local.yaml`, only the keys the developer answered and never a `project` key, and it never stages or
commits a personal file. When a personal file is not ignored by git, it reports the missing `.gitignore` entry and
stops writing.

A new project runs `project-init` and then `personal-setup`. A clone of an initialized project gets only
`personal-setup`: the committed project files are already there and no project question is asked. When neither is
missing, the command analyzes the project state and routes the request.

### 3.1 Changing the settings: `/aidlc-configure`

The skill `/aidlc-configure` (`.claude/skills/aidlc-configure/SKILL.md`) configures the methodology through questions at
any time; the master command also routes "configure" and "settings" requests to it. It shows the current values of
thirteen sections and asks only the chosen ones; a secret is never entered in the conversation:

| Section | Files |
|---------|-------|
| 1. Personal: language, clients and models, worktree provider | `CLAUDE.local.md`, `memory-bank/*.local.yaml` |
| 2. Project standards: project type, tech stack, coding standards, architecture | `memory-bank/project.yaml`, `memory-bank/standards/` |
| 3. Git and delivery: target branch, protected branches, MR/PR tool, bolt branches and integration, commit rules | `memory-bank/git.yaml` |
| 4. Execution: backend, parallel bolts, verifiers per bolt, free memory, audit log | `memory-bank/execution.yaml` or its personal file |
| 5. Verification and tests: test profile, coverage thresholds, review roles, validation cadence | `memory-bank/verification.yaml`, `memory-bank/policies/test-execution.md` |
| 6. Models: clients and tiers of the team, models of the developer | `memory-bank/model-selection.yaml`, `memory-bank/model-selection.local.yaml` |
| 7. Autonomy level | not written: the skill prints `aidlc-run autonomy set ...` for the developer |
| 8. Any other key, also nested; free requests and reset to the default | the five files above or their personal files |
| 9. Research and MCP: providers, SearXNG, clients, key sources | `.clodus/config.yaml`, `.mcp.json` through `clodus setup` |
| 10. Project rules (assistant mentions, commit and MR/PR text, git workflow, documentation and comment languages, documentation per intent, bolt types) and personal instructions | `CLAUDE.md`, `AGENTS.md`, `CLAUDE.local.md` |
| 11. Client permission rules; the toolkit hooks are kept | `.claude/settings.json`, `.claude/settings.local.json` |
| 12. Context loading of the agents | `.specsmd/aidlc/context-config.yaml` |
| 13. Installed components: clients, SearXNG, gitleaks | installer commands printed for the developer |

Each answer goes to the project or the personal file by the key class of section 2; for a `both` key the skill asks
whether the value is for the team or only for the developer. Afterwards it runs `clodus-installer doctor`, shows the
changes as `key: old -> new` and offers a commit of the project files on a topic branch; personal files are never
staged.

## 4. Examples

A personal override of the parallelism of one developer, `memory-bank/execution.local.yaml`:

```yaml
max_parallel_bolts: 2
min_free_memory_mb: 2048
```

The same file with a project key is rejected:

```yaml
audit_log: false   # project key: allowed only in memory-bank/execution.yaml
```

Raising the autonomy level, run by the developer in the terminal:

```sh
aidlc-run autonomy set --project --level <level> --set-by <name>
```
