# Configuration

[Русский](../../ru/git/configuration.md)

## 1. Purpose

This reference lists every key of `memory-bank/git.yaml` with its type, default and effect, the validation rules, the
`commit:` section that drives the commit and MR/PR text rules, and the `config init` command that writes the file. The
commands that read the file are listed in [Command reference](cli.md), the lifecycle in [Git workflow](workflow.md).

## 2. File

| File | Owner | Content |
|------|-------|---------|
| `memory-bank/git.yaml` | project | Git workflow configuration, schema `aidlc-git/v1` |
| `integrations/specsmd/src/git/config/config.ts` | project | Loader, validator and defaults |

The file is optional: when it is absent, every key takes its default. Every key is optional; an absent key takes its
default. The file is validated whenever a command, the Bash guard or a repository git hook reads it. An invalid file makes
`aidlc-git` exit with code `7`, naming the JSON path of every error (for example `commit.scope: must be one of required,
optional`); the Bash guard and the hooks refuse the command they check in that case. Unknown keys are errors.

The file is written once by `aidlc-git config init` (section 5) and then edited by hand. Changing a key takes effect at the
next command, guard check or hook run, without code changes.

## 3. Keys

### 3.1 Top-level keys

| Key | Type | Default | Effect |
|-----|------|---------|--------|
| `schema` | string | none | If present, must be `aidlc-git/v1` |
| `target_branch` | string | `dev` | Target branch: the branch an intent is delivered to (the target of the topic MR/PR and of `sync`) and the base of release branches. Recorded per intent by `intent start`, where `--target` overrides it and `main` is used for a `hotfix` topic. `intent start` refuses a target equal to the topic branch. `base_branch` is read as an alias; if both keys are set they must be equal |
| `protected_branches` | list of strings | `[main, dev]` | Branches that accept changes only through an MR/PR; the guard and the hooks refuse commits, merges (except `--ff-only` from the remote), rebases, resets and pushes on them |
| `remote` | string | `origin` | Remote used by `fetch`, `publish` and the base references `<remote>/<branch>` |
| `worktree_provider` | `orca` or `git` | `orca` | Worktree provider; `orca` falls back to `git` when the runtime is unreachable (see [Git workflow](workflow.md), section 4) |
| `worktree_root` | string or `null` | `null` | Directory of the worktrees of the git provider; `null` is the parent directory of the current work tree; a relative value is resolved against the repository root and must stay inside the parent directory of the repository |
| `bolt_branches` | `when-isolated` or `always` | `when-isolated` | `when-isolated`: a bolt gets the branch `bolt/<bolt-id>` and a worktree only with `bolt start --isolated`, otherwise it is a session bolt on the topic branch; `always`: every bolt is isolated |
| `bolt_integration` | `local-merge` or `pr` | `local-merge` | How a finished isolated bolt reaches the topic branch: a local `--no-ff` merge or an MR/PR text printed by `integrate` |
| `merge_strategy` | `no-ff` | `no-ff` | Merge strategy; only `no-ff` is supported |
| `pr_tool` | string | `gh` | Command that opens and merges an MR/PR in `publish --confirm` and `pr merge --confirm`: a bare command name or an absolute path; the open call is `pr create --base --head --title --body`, the merge call is `pr merge <number> --merge --match-head-commit <sha>`, and `glab` receives `mr create --target-branch --source-branch --title --description` and `mr merge <iid> --sha <sha> --yes` |
| `name_max_length` | positive integer | `120` | Maximum length of branch names; longer names are refused with the id to shorten, never truncated |
| `commit` | mapping | see 3.2 | Commit and MR/PR text rules |
| `merge_request` | mapping | see 3.4 | Size limits of the generated MR/PR body and the CI gate of `pr merge` |
| `suite` | mapping | see below | Project suite of `aidlc-git integrate` and `intent finish` |

Branch names (`target_branch`, `base_branch`, `protected_branches`, `remote`) must match `^[A-Za-z0-9][A-Za-z0-9._/-]*$`.

`suite` keys:

| Key | Type | Default | Effect |
|-----|------|---------|--------|
| `suite.commands` | list of argument arrays | `[[make, check], [npm, run, check]]` | Commands run in order, without a shell, in the topic worktree after each `integrate` merge and before `intent finish`; the run stops at the first failure. `make check` also tests the separate module `bench/search`. Each command runs under the shared test-run lock with `timeouts.command_ms` of `memory-bank/verification.yaml` (`AIDLC_GATE_COMMAND_TIMEOUT_MS` overrides it) |
| `suite.trusted_ignored_paths` | list of paths | none | Ignored untracked paths (for example `node_modules/`) that do not make the topic worktree count as changed; tracked modifications are never trusted |

`make audit` is not part of the suite, because it needs network access ([Harness guards](../guards.md), section 3).

### 3.2 commit

| Key | Type | Default | Effect |
|-----|------|---------|--------|
| `convention` | `conventional-commits` | `conventional-commits` | Subject form `<type>(<scope>): <summary>` |
| `types` | non-empty list of words | `feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test`, `build`, `ci`, `chore`, `revert`, `merge` | Allowed commit types; a word of letters, digits and `-` that starts with a letter |
| `scope` | `required` or `optional` | `required` | Whether the subject needs a scope |
| `body_required` | boolean | `false` | Whether a commit needs a body |
| `forbidden_patterns` | list of regular expressions | `Co-[Aa]uthored-[Bb]y:`, `[Gg]enerated (with\|by)` | JavaScript regular expressions matched case-sensitively and per line against the whole message; also scanned in the added lines of the diff by `intent finish` |
| `language` | `en`, `ru` or `any` | `en` | Language of commit and MR/PR texts; guides the authors and is not validated |
| `style` | string | a dry, technical style text (commit and MR/PR rules of the project) | Free text that describes the writing style; guides the authors and is not validated |

There is no length rule for a commit text; the length of the generated MR/PR body is limited by `merge_request` (3.4). The two default patterns reject attribution signatures; a project adds its
own patterns to the list (setting the key replaces the whole list, so keep the defaults you need). A subject that is a
default git merge message is rejected; use `merge(<scope>): <summary>`.

The same `commit:` rules are applied in four places: the templates of `aidlc-git` (a refused generated text stops the
command), the Bash guard (inline `-m` and `-F` messages of `git commit`), the `commit-msg` repository hook and the
`intent finish` scan of the diff.

### 3.3 Example

The file written by `config init` without options has this shape (shortened):

```yaml
schema: aidlc-git/v1
target_branch: dev
protected_branches: [main, dev]
remote: origin
worktree_provider: orca
worktree_root: null
bolt_branches: when-isolated
bolt_integration: local-merge
merge_strategy: no-ff
pr_tool: gh
name_max_length: 120
commit:
  convention: conventional-commits
  types: [feat, fix, docs, style, refactor, perf, test, build, ci, chore, revert, merge]
  scope: required
  body_required: false
  forbidden_patterns:
    - 'Co-[Aa]uthored-[Bb]y:'
    - '[Gg]enerated (with|by)'
  language: en
  style: |
    Text is dry, strict and purely technical. ...
```

### 3.4 merge_request

| Key | Type | Default | Effect |
|-----|------|---------|--------|
| `body_max_length` | positive integer | `65536` | Largest length in characters of the generated MR/PR body; the limit of a GitHub pull request body is 65536 |
| `module_files_threshold` | positive integer | `20` | A module with more changed files than this is listed as counts when the body is condensed |
| `require_ci` | boolean | `true` | Whether `pr merge` requires passing CI checks: with `true` no checks stops the merge and names this key; with `false` no checks satisfy the gate and the local suite result is sufficient |
| `ci_wait_ms` | positive integer | `1800000` | How long `pr merge` waits for pending checks, polling at intervals of at least 10 s; elapsed time stops the merge and names the pending checks |

Unknown keys and values of the wrong type are refused with their JSON path (positive integers for the size limits and
`ci_wait_ms`, boolean for `require_ci`). The section is declared in the JSON schema of the configuration and is set in the
project `memory-bank/git.yaml`. How the body is condensed is described in [Command reference](cli.md), section 3.9; the
CI gate of `pr merge` is described in [Command reference](cli.md), section 3.12.

## 4. Validation

- The document must be a mapping; unknown keys at the top level and in `commit:` are errors.
- Enumerated keys accept only the listed values; `name_max_length` and `merge_request.ci_wait_ms` positive integers;
  `body_required` and `merge_request.require_ci` booleans.
- Every `forbidden_patterns` entry must compile as a JavaScript regular expression; `types` entries must be words.
- A `worktree_root` that resolves outside the parent directory of the repository (after resolving symbolic links) is an
  error.
- All errors are reported at once, each with its path.

## 5. config init

```sh
aidlc-git config init
aidlc-git config init --commit-type feat --commit-type fix --commit-type docs --commit-type chore --commit-type merge \
  --scope optional --body-required --forbidden-pattern '\bTODO\b' --language en
```

| Option | Repeatable | Default | Key |
|--------|------------|---------|-----|
| `--commit-type <type>` | yes | the default `types` | `commit.types` |
| `--scope required\|optional` | no | `required` | `commit.scope` |
| `--body-required` | no | off | `commit.body_required` |
| `--forbidden-pattern <regex>` | yes | the two default patterns | `commit.forbidden_patterns` |
| `--language en\|ru\|any` | no | `en` | `commit.language` |
| `--style <text>` | no | the default style text | `commit.style` |

`config init` writes the complete file with the defaults of every other key, with an English and a Russian comment line above
each section. It validates the text before publishing it and never replaces an existing file: it exits with code `3`
without changes when `memory-bank/git.yaml` exists. The AI-DLC skill `master/project-init` asks for these rules with the
defaults shown and calls `config init`.

## 6. Related files

- `memory-bank/verification.yaml`: configuration of the verified construction loop, see
  [Verification configuration](../verification/configuration.md).
- `integrations/specsmd/githooks/`: repository hooks that read `commit:` and `protected_branches`, see
  [Guard rules and repository hooks](hooks.md).
