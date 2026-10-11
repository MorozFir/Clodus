---
stage: plan
bolt: git-workflow-docs-guides-87d7fac1
created: 2026-10-11T12:25:00Z
---

## Implementation Plan: git-workflow-docs

### Objective

Write the bilingual documentation of the git workflow (FR-20): four mirrored guides in `docs/en/git/` and `docs/ru/git/`
and short README sections, covering the lifecycle of an intent, every `aidlc-git` command, every `memory-bank/git.yaml` key,
the guard rules and the repository hooks.

### Deliverables

- `docs/{en,ru}/git/workflow.md`: lifecycle (topic, inception, construction, operations, integration, intent finish,
  release, hotfix, publish), branch and id naming (R10), Orca and git provider behavior, recorded state, conflict handling
  after `integrate`, links to the verification docs for the gate notes.
- `docs/{en,ru}/git/cli.md`: global options, exit codes, every command with options, refusals and result fields.
- `docs/{en,ru}/git/configuration.md`: every key of `memory-bank/git.yaml` with defaults, the `commit:` section,
  validation, `config init`.
- `docs/{en,ru}/git/hooks.md`: Bash guard rules, repository hooks, `hooks install|uninstall|status`, troubleshooting of
  refused commits and pushes, conflict handling after `integrate`.
- `README.md`, `README.ru.md`: section "Git workflow" with the id format, the Orca behavior and links to `docs/<lang>/git/`.

### Dependencies

- Sources of `aidlc-git` in `integrations/specsmd/src/git` and `aidlc-hook` in `integrations/specsmd/src/hook`
  (read-only): the documentation states what the code does.
- Branch `feature/git-workflow--construction--git-guards-repo-hooks--git-workflow-87d7fac1`: repository hooks and
  `aidlc-git hooks` are read from it with `git show`; `hooks.md` is re-checked against it before the last stage.
- `docs/{en,ru}/verification/`: linked for the gate notes (`checkpoint --reject`, `timeouts.command_ms`, root vitest config).

### Technical Approach

- Structure and tone follow `docs/en/verification`: numbered sections, tables for keys, options and exit codes, fenced
  examples, a Russian mirror with the same section numbers, tables and examples.
- Each EN file is written first, then its RU counterpart with identical structure; verified by a script that compares
  headings count, table rows and code blocks of the pairs.
- No mention of assistants or agents except the AI-DLC role names already used in `docs/*/verification`.
- No code is changed; only the owned paths and the bolt documents are edited.

### Acceptance Criteria

- [ ] `docs/en/git/{workflow,cli,configuration,hooks}.md` and `docs/ru/git/` counterparts exist with identical structure.
- [ ] Every command, option and exit code of `aidlc-git --help` and the sources is listed in `cli.md`.
- [ ] Every key of `memory-bank/git.yaml` with its default, including `commit:`, is listed in `configuration.md`.
- [ ] `workflow.md` covers topic, inception, construction, operations, integration, finish, release, hotfix and publish.
- [ ] `hooks.md` covers rules, installation, removal, troubleshooting and conflict handling after `integrate`.
- [ ] `README.md` and `README.ru.md` have a short section with links, the R10 id format and the Orca behavior.
- [ ] `intent finish` documentation check passes (mirrored names, no forbidden patterns).
