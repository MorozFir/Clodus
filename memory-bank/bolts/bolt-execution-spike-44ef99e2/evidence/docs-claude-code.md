# Documentation citations — Claude Code

- Retrieval date: 2026-10-19
- Scope: questions Q1–Q8 (background subagents, resume, nesting, worktrees, subagent permissions, hook input, lifetime, subagent model/effort)
- Changelog top entry at retrieval: 2.1.303

## Method and caveats

- WebFetch was run on every requested page. Its output is a small-model summary, and it was truncated on the long pages (sub-agents, hooks, settings, cli-reference, interactive-mode, CHANGELOG). It could not supply verbatim text, so it was not used for quotes.
- Quotes were taken from the raw Markdown of the same official pages (the page URL with `.md` appended, fetched with curl on 2026-10-19). Every quote below was checked by exact string match against that source. Quotes keep the source Markdown, so links appear as `[text](url)` and inline code keeps its backticks.
- The `/en/iam` URL now serves the Authentication page, which has no permission rules. Permission rules were taken from `/en/permissions`.
- The CHANGELOG blob URL returned only GitHub page chrome through WebFetch. CHANGELOG quotes come from the raw file `https://raw.githubusercontent.com/anthropics/claude-code/main/CHANGELOG.md`.
- Where a CHANGELOG entry conflicts with a docs page, both are reported (see Q1, conflict note).

## URLs fetched

- https://code.claude.com/docs/en/sub-agents
- https://code.claude.com/docs/en/hooks
- https://code.claude.com/docs/en/settings
- https://code.claude.com/docs/en/settings-reference
- https://code.claude.com/docs/en/iam (returned the Authentication page, not permissions)
- https://code.claude.com/docs/en/permissions (used in place of iam)
- https://code.claude.com/docs/en/permission-modes
- https://code.claude.com/docs/en/common-workflows
- https://code.claude.com/docs/en/worktrees
- https://code.claude.com/docs/en/cli-reference
- https://code.claude.com/docs/en/interactive-mode
- https://code.claude.com/docs/en/env-vars
- https://code.claude.com/docs/en/sessions
- https://code.claude.com/docs/en/agent-view
- https://code.claude.com/docs/en/tools-reference
- https://code.claude.com/docs/en/model-config
- https://github.com/anthropics/claude-code/blob/main/CHANGELOG.md (WebFetch: page chrome only)
- https://raw.githubusercontent.com/anthropics/claude-code/main/CHANGELOG.md (content source)

---

## Q1 Background subagents

**Answer: yes (documented).**

- Three ways a subagent runs in the background:
  - Frontmatter `background: true` keeps a subagent in the background even when Claude asks for the foreground.
  - Ctrl+B backgrounds a running task. The interactive-mode table says it "Backgrounds Bash commands and agents"; Tmux users press it twice.
  - The Agent tool's `run_in_background` parameter exists, but fork mode removes it.
- Defaults depend on fork mode. In interactive sessions fork mode is on, so spawned subagents run in the background and Claude cannot ask for the foreground. Where fork mode is off, Claude runs the subagent in the background by default and in the foreground when it needs the result. `CLAUDE_CODE_DISABLE_BACKGROUND_TASKS=1` forces the foreground in every session.
- Completion: the main session learns of it through a completion notification in a later turn. Claude waits for that notification before it reports the result. Hooks can observe it programmatically: `SubagentStop` fires when a subagent finishes, and the `Agent` tool's `tool_response.status` is `"async_launched"` for background launches.
- Conflict: CHANGELOG entry 2.1.302 says fork subagents are now on by default in `claude -p` and the Agent SDK, and that a subagent's own Agent calls in `claude -p` and the Agent SDK run in the foreground by default. The sub-agents page as fetched still says fork mode is off by default in `-p` and the SDK, so the page and the changelog disagree. The 2.1.303 section lists only bug fixes and reliability improvements. Verify on the build in use.

**Citations**

- **C1.1** Source: https://code.claude.com/docs/en/sub-agents — section: `Run subagents in foreground or background`
> When a background subagent reaches a tool call that needs permission, Claude Code surfaces the prompt in your main session and names the subagent that is asking.
- **C1.2** Source: https://code.claude.com/docs/en/sub-agents — section: `Run subagents in foreground or background`
> A background subagent's results reach Claude as a completion notification in a later turn. Claude waits for that notification before reporting the subagent's results, and if you ask about progress first, it reports that the subagent is still running.
- **C1.3** Source: https://code.claude.com/docs/en/sub-agents — section: `Run subagents in foreground or background`
> Press **Ctrl+B** to background a running task
- **C1.4** Source: https://code.claude.com/docs/en/sub-agents — section: `Run subagents in foreground or background`
> Where fork mode is off, Claude runs the subagent in the background by default and in the foreground when it needs the result before continuing.
- **C1.5** Source: https://code.claude.com/docs/en/sub-agents — section: `Run subagents in foreground or background`
> If you set [`CLAUDE_CODE_DISABLE_BACKGROUND_TASKS`](/docs/en/env-vars) to `1`, Claude Code runs the subagent in the foreground, in every kind of session and whether or not fork mode is on.
- **C1.6** Source: https://code.claude.com/docs/en/sub-agents — section: `Frontmatter reference` (table row `background`)
> Set to `true` to keep this subagent in the background even when Claude asks to run it in the foreground.
- **C1.7** Source: https://code.claude.com/docs/en/sub-agents — section: `Turn fork mode on or off`
> Claude Code turns fork mode on by default in interactive sessions and leaves it off by default in [non-interactive mode](/docs/en/headless) with `-p` and in the Agent SDK.
- **C1.8** Source: https://code.claude.com/docs/en/sub-agents — section: `Turn fork mode on or off`
> Claude Code also removes the Agent tool's `run_in_background` parameter, so Claude can't ask for the foreground.
- **C1.9** Source: https://code.claude.com/docs/en/interactive-mode — section: `Keyboard shortcuts` > `General controls` (table row `Ctrl+B`)
> Backgrounds Bash commands and agents. Tmux users press twice
- **C1.10** Source: https://code.claude.com/docs/en/hooks — section: `PreToolUse` > `Agent` (tool_response fields)
> `"async_launched"` for background subagents.
- **C1.11** Source: https://code.claude.com/docs/en/hooks — section: `SubagentStop`
> Runs when a Claude Code subagent has finished responding.
- **C1.12** Source: https://raw.githubusercontent.com/anthropics/claude-code/main/CHANGELOG.md — section: `2.1.49`
> Agent definitions support `background: true` to always run as a background task
- **C1.13** Source: https://raw.githubusercontent.com/anthropics/claude-code/main/CHANGELOG.md — section: `2.1.302` (conflict with C1.7)
> Changed fork subagents (`subagent_type: "fork"`) to be on by default in `claude -p`, the Agent SDK, the desktop app and VS Code, as they already are in the terminal
- **C1.14** Source: https://raw.githubusercontent.com/anthropics/claude-code/main/CHANGELOG.md — section: `2.1.302` (conflict with C1.4)
> a subagent's own Agent calls in `claude -p`, the Agent SDK, the desktop app and VS Code now run in the foreground by default

---

## Q2 Resume

**Answer: yes for continuing a subagent by agent ID and for transcript files. Partial for survival across the parent's `--resume` / `--continue`.**

- Continue a finished subagent with `SendMessage`, using the agent ID or name as `to`. Claude receives the agent ID when the subagent completes. The resumed subagent keeps its full history.
- The Agent tool no longer accepts a `resume` parameter (CHANGELOG 2.1.77). The built-in Explore and Plan agents return no agent ID and cannot be resumed.
- Transcripts are stored at `~/.claude/projects/{project}/{sessionId}/subagents/agent-{agentId}.jsonl`.
- Survival across the parent session: the docs say subagent transcripts persist within their session and can be resumed "after restarting Claude Code by resuming the same session". They do not name `--continue` or `--resume` for subagents specifically. A background subagent that was still running when the process ended is not resumed; it appears in the resumed transcript as a note that it did not finish, and Claude does not start a turn from that note.

**Citations**

- **C2.1** Source: https://code.claude.com/docs/en/sub-agents — section: `Resume subagents`
> Claude uses the `SendMessage` tool with the agent's ID or name as the `to` field to resume it.
- **C2.2** Source: https://code.claude.com/docs/en/sub-agents — section: `Resume subagents`
> When a subagent completes, Claude receives its agent ID.
- **C2.3** Source: https://code.claude.com/docs/en/sub-agents — section: `Resume subagents`
> Resumed subagents retain their full conversation history, including all previous tool calls, results, and reasoning.
- **C2.4** Source: https://code.claude.com/docs/en/sub-agents — section: `Resume subagents`
> You can also ask Claude for the agent ID if you want to reference it explicitly, or find IDs in the transcript files at `~/.claude/projects/{project}/{sessionId}/subagents/`. Each transcript is stored as `agent-{agentId}.jsonl`.
- **C2.5** Source: https://code.claude.com/docs/en/sub-agents — section: `Resume subagents` (bullet `Session persistence`)
> subagent transcripts persist within their session. You can [resume a subagent](#resume-subagents) after restarting Claude Code by resuming the same session.
- **C2.6** Source: https://code.claude.com/docs/en/sub-agents — section: `Resume subagents`
> The built-in Explore and Plan agents are one-shot and return no agent ID, so Claude can't resume them.
- **C2.7** Source: https://code.claude.com/docs/en/sessions — section: `What a resumed session restores`
> Background work: a [background subagent](/docs/en/sub-agents#run-subagents-in-foreground-or-background), background Bash command, or [workflow](/docs/en/workflows) that ended with the previous process shows up in the resumed transcript as a note that it didn't finish.
- **C2.8** Source: https://code.claude.com/docs/en/sessions — section: `What a resumed session restores`
> Claude Code doesn't start a turn from those notes; Claude reads them with your next prompt.
- **C2.9** Source: https://raw.githubusercontent.com/anthropics/claude-code/main/CHANGELOG.md — section: `2.1.77`
> The Agent tool no longer accepts a `resume` parameter — use `SendMessage({to: agentId})` to continue a previously spawned agent

---

## Q3 Nested subagents

**Answer: yes.** A subagent can spawn subagents. The default depth is three layers below the main conversation. `CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH` sets the layer count, and `1` turns nesting off. At the limit, the Agent tool is withheld from subagents, except forks, which get an error instead. A separate cap, `CLAUDE_CODE_MAX_CONCURRENT_SUBAGENTS`, limits concurrently running subagents (default 20).

**Citations**

- **C3.1** Source: https://code.claude.com/docs/en/sub-agents — section: `Let subagents spawn their own subagents`
> By default, a subagent can spawn subagents of its own, up to three layers below the main conversation.
- **C3.2** Source: https://code.claude.com/docs/en/sub-agents — section: `Let subagents spawn their own subagents`
> To change the limit, set [`CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH`](/docs/en/env-vars) to the number of subagent layers you want below your main conversation.
- **C3.3** Source: https://code.claude.com/docs/en/sub-agents — section: `Let subagents spawn their own subagents`
> Set `1` to turn nesting off.
- **C3.4** Source: https://code.claude.com/docs/en/sub-agents — section: `Let subagents spawn their own subagents`
> At the depth limit, Claude Code withholds the `Agent` tool from every subagent except a [fork](#fork-the-current-conversation), so a subagent at the limit does its delegated work itself and returns one summary.
- **C3.5** Source: https://code.claude.com/docs/en/env-vars — section: `Variables` (table row `CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH`)
> Number of [subagent layers](/docs/en/sub-agents#let-subagents-spawn-their-own-subagents) allowed below the main conversation (default: 3).
- **C3.6** Source: https://code.claude.com/docs/en/sub-agents — section: `Concurrent subagent limit`
> By default, when 20 subagents are running in a session, spawning another with the Agent tool fails with `Concurrent subagent limit reached`, and the error tells Claude not to retry.
- **C3.7** Source: https://code.claude.com/docs/en/env-vars — section: `Variables` (table row `CLAUDE_CODE_MAX_CONCURRENT_SUBAGENTS`)
> can be running in one session before the Agent tool refuses to spawn another (default: 20).
- **C3.8** Source: https://raw.githubusercontent.com/anthropics/claude-code/main/CHANGELOG.md — section: `2.1.219`
> Subagents can now spawn nested subagents up to depth 3 by default (was 1); set CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH=1 to disable nesting

- **C3.9** Source: https://code.claude.com/docs/en/sub-agents — section: `Let subagents spawn their own subagents`
> A fork at the limit keeps `Agent` in its inherited tool list, but the tool returns an error instead of spawning.


---

## Q4 Worktree isolation

**Answer: yes, documented, with one gap.**

- Location and branch: `--worktree <name>` creates `<repo>/.claude/worktrees/<name>/` on a new branch named `worktree-<name>`. A PR or MR reference creates `.claude/worktrees/pr-<number>`.
- Base commit: new worktrees branch from the repository's default branch on the remote (`worktree.baseRef: "fresh"`, the default), or from local `HEAD` (`"head"`). Subagent worktrees use the same base. Frontmatter `isolation: worktree` is documented as branching from the default branch "rather than the parent session's `HEAD`".
- Caller control: the flag sets the worktree name. `worktree.baseRef` accepts only `fresh` or `head`, not a branch name. To start from a specific existing branch, use `git worktree add` directly. A branch name for the `--worktree` flag is not documented (gap).
- Cleanup, interactive: a clean unnamed session removes its worktree and branch on exit. A worktree with changes prompts keep or remove. Subagent worktrees with no changes are removed automatically; those with changes stay until the periodic sweep, which follows `cleanupPeriodDays`. `-p` runs get no exit cleanup.
- `.worktreeinclude` copies gitignored files (such as `.env`) into worktrees created with git. It is not processed when a `WorktreeCreate` hook replaces the git logic.
- Hooks: `WorktreeCreate` replaces the default `git worktree` creation and must print the worktree path. `WorktreeRemove` runs when a hook-created worktree is removed. Claude Code never deletes the branch of a hook-created worktree.

**Citations**

- **C4.1** Source: https://code.claude.com/docs/en/worktrees — section: `Start Claude in a worktree`
> By default, the worktree is created under `.claude/worktrees/<name>/` at your repository root, on a new branch named `worktree-<name>`:
- **C4.2** Source: https://code.claude.com/docs/en/cli-reference — section: `CLI flags` (table row `--worktree`, `-w`)
> Start Claude in an isolated [git worktree](/docs/en/worktrees) at `<repo>/.claude/worktrees/<name>`. If you don't give a name, Claude Code generates one.
- **C4.3** Source: https://code.claude.com/docs/en/common-workflows — section: `Run parallel sessions with worktrees`
> Each [git worktree](https://git-scm.com/docs/git-worktree) is a separate checkout on its own branch, created from an existing commit, so the repository needs at least one commit first.
- **C4.4** Source: https://code.claude.com/docs/en/worktrees — section: `Choose the base branch`
> New worktrees branch from the repository's default branch, so most sessions don't need this setting.
- **C4.5** Source: https://code.claude.com/docs/en/settings-reference — section: `worktree.baseRef`
> `"fresh"`: new worktrees branch from `origin/<default-branch>`
- **C4.6** Source: https://code.claude.com/docs/en/worktrees — section: `Choose the base branch`
> You can't set `worktree.baseRef` to a branch name. To start a worktree from a specific existing branch, [create it with git directly](#manage-worktrees-manually).
- **C4.7** Source: https://code.claude.com/docs/en/worktrees — section: `Branch from a pull request`
> Claude Code fetches that change's head commit from `origin` and creates the worktree at `.claude/worktrees/pr-<number>`.
- **C4.8** Source: https://code.claude.com/docs/en/sub-agents — section: `Frontmatter reference` (table row `isolation`)
> giving it an isolated copy of the repository branched by default from your [default branch](/docs/en/worktrees#choose-the-base-branch) rather than the parent session's `HEAD`.
- **C4.9** Source: https://code.claude.com/docs/en/sub-agents — section: `Frontmatter reference` (table row `isolation`)
> The worktree is automatically cleaned up if the subagent makes no changes
- **C4.10** Source: https://code.claude.com/docs/en/worktrees — section: `Isolate subagents with worktrees`
> Each subagent gets a temporary worktree that Claude Code removes automatically when the subagent finishes without changes; a worktree with changes stays on disk until the [periodic sweep below](#clean-up-subagent-and-background-session-worktrees) can remove it without losing work.
- **C4.11** Source: https://code.claude.com/docs/en/worktrees — section: `Clean up worktrees`
> for an unnamed session, Claude removes the worktree and its branch automatically.
- **C4.12** Source: https://code.claude.com/docs/en/worktrees — section: `Clean up worktrees`
> Claude prompts you to keep or remove the worktree.
- **C4.13** Source: https://code.claude.com/docs/en/worktrees — section: `Clean up worktrees`
> Non-interactive runs with `-p` have no exit prompt, so Claude doesn't clean up their worktrees
- **C4.14** Source: https://code.claude.com/docs/en/worktrees — section: `Copy gitignored files into worktrees`
> The file uses `.gitignore` syntax. Only files that match a pattern and are also gitignored are copied, so tracked files are never duplicated.
- **C4.15** Source: https://code.claude.com/docs/en/worktrees — section: `Copy gitignored files into worktrees`
> This applies to every worktree Claude Code creates with git:
- **C4.16** Source: https://code.claude.com/docs/en/hooks — section: `WorktreeCreate`
> By default Claude Code creates the isolated working copy with `git worktree`. Configuring a WorktreeCreate hook replaces that default git behavior, letting you use a different version control system like SVN, Perforce, or Mercurial.
- **C4.17** Source: https://code.claude.com/docs/en/hooks — section: `WorktreeCreate`
> Because the hook replaces the default behavior entirely, [`.worktreeinclude`](/docs/en/worktrees#copy-gitignored-files-into-worktrees) is not processed.
- **C4.18** Source: https://code.claude.com/docs/en/hooks — section: `WorktreeRemove`
> the removal fails if the directory at `worktree_path` still exists afterward, and the worktree stays on disk with no git fallback.
- **C4.19** Source: https://code.claude.com/docs/en/hooks — section: `WorktreeRemove`
> Claude Code never deletes a branch belonging to a hook-created worktree, because it only knows the path your WorktreeCreate hook returned.
- **C4.20** Source: https://raw.githubusercontent.com/anthropics/claude-code/main/CHANGELOG.md — section: `2.1.133`
> Added `worktree.baseRef` setting (`fresh` | `head`) to choose whether `--worktree`, `EnterWorktree`, and agent-isolation worktrees branch from `origin/<default>` or local `HEAD`.
- **C4.21** Source: https://raw.githubusercontent.com/anthropics/claude-code/main/CHANGELOG.md — section: `2.1.50`
> Added support for `isolation: worktree` in agent definitions, allowing agents to declaratively run in isolated git worktrees.
- **C4.22** Source: https://raw.githubusercontent.com/anthropics/claude-code/main/CHANGELOG.md — section: `2.1.49`
> Added `--worktree` (`-w`) flag to start Claude in an isolated git worktree

- **C4.23** Source: https://code.claude.com/docs/en/worktrees — section: `Clean up subagent and background-session worktrees`
> removes worktrees that Claude created for subagents and [background sessions](/docs/en/agent-view#how-file-edits-are-isolated) once they are older than your [`cleanupPeriodDays`](/docs/en/settings-reference#cleanupperioddays) setting
- **C4.24** Source: https://code.claude.com/docs/en/hooks — section: `WorktreeRemove`
> Runs when Claude Code cleans up a worktree that your [`WorktreeCreate`](#worktreecreate) hook created.


---

## Q5 Subagent permissions

**Answer: yes for most parts. "Not documented" for automatic denial of background-subagent prompts.**

- `permissionMode` values: `default`, `acceptEdits`, `auto`, `dontAsk`, `bypassPermissions`, `plan`, and `manual` (an alias for `default`). The field is ignored for plugin subagents.
- Parent override: if the main conversation is in `bypassPermissions`, `acceptEdits`, or auto mode, the subagent runs in that mode and its `permissionMode` is ignored. If the main conversation is in `default`, `dontAsk` or `plan`, the subagent's mode applies, except that a subagent's `bypassPermissions` is ignored unless the parent is in it.
- `tools` is an allowlist and `disallowedTools` a denylist. Both are documented. `Agent(<name>)` deny rules restrict which subagents can be spawned.
- Background subagents: their permission prompts surface in the main session. Approve to continue, or press Esc to deny that one call. A grant that lasts beyond one call applies to the whole session. Pre-approval works through `permissions.allow`. Automatic denial of background prompts is not documented as a default. The documented auto-deny paths are `dontAsk` mode (which also denies unanswered prompts) and `--permission-prompts none` in print mode.
- Precedence: rules are evaluated deny, then ask, then allow, and the first match decides. A deny in any settings scope blocks an allow in another scope. Managed settings are highest, and no command-line argument can override a managed permission rule. `--settings` overrides the same keys in `settings.json` for that session.
- Flags: `--permission-mode`, `--settings`, `--allowedTools` (alias `--allowed-tools`), `--disallowedTools` (alias `--disallowed-tools`), and `--permission-prompts`.

**Citations**

- **C5.1** Source: https://code.claude.com/docs/en/sub-agents — section: `Frontmatter reference` (table row `permissionMode`)
> `default`, `acceptEdits`, `auto`, `dontAsk`, `bypassPermissions`, `plan`, or `manual` as an alias for `default`
- **C5.2** Source: https://code.claude.com/docs/en/sub-agents — section: `Frontmatter reference` (table row `tools`)
> the subagent can use, as a comma-separated string such as `Read, Grep, Bash` or a YAML list.
- **C5.3** Source: https://code.claude.com/docs/en/sub-agents — section: `Frontmatter reference` (table row `disallowedTools`)
> Tools to deny, removed from inherited or specified list.
- **C5.4** Source: https://code.claude.com/docs/en/sub-agents — section: `Permission modes`
> When the main conversation is in `bypassPermissions`, `acceptEdits`, or [auto mode](/docs/en/permission-modes#eliminate-prompts-with-auto-mode), the subagent runs in that same mode and Claude Code ignores the `permissionMode` you set.
- **C5.5** Source: https://code.claude.com/docs/en/sub-agents — section: `Permission modes`
> It keeps the main conversation's permission mode instead in these cases:
- **C5.6** Source: https://code.claude.com/docs/en/sub-agents — section: `Permission modes` (table row `dontAsk`)
> Auto-deny permission prompts. Explicitly allowed tools still work
- **C5.7** Source: https://code.claude.com/docs/en/permissions — section: `Permission modes` (table row `dontAsk`)
> Auto-denies every call that would otherwise prompt
- **C5.8** Source: https://code.claude.com/docs/en/sub-agents — section: `Run subagents in foreground or background`
> Background subagents surface every permission prompt in your main session.
- **C5.9** Source: https://code.claude.com/docs/en/sub-agents — section: `Run subagents in foreground or background`
> When you answer one of those prompts with a choice that lasts beyond that one tool call, such as a grant that lasts for the rest of the session, Claude Code applies your answer to the whole session, including your main conversation.
- **C5.10** Source: https://code.claude.com/docs/en/cli-reference — section: `CLI flags` (table row `--permission-prompts`)
> Pass `none` when nobody can answer, and Claude Code denies them instead.
- **C5.11** Source: https://code.claude.com/docs/en/permissions — section: `Manage permissions`
> Rules are evaluated in order: deny, then ask, then allow. The first match in that order determines the outcome, and rule specificity doesn't change the order.
- **C5.12** Source: https://code.claude.com/docs/en/permissions — section: `Settings precedence`
> The same holds across settings scopes: if user settings allow a permission and project settings deny it, the deny rule blocks it.
- **C5.13** Source: https://code.claude.com/docs/en/permissions — section: `Settings precedence`
> Permission rules follow the same [settings precedence](/docs/en/settings#settings-precedence) as all other Claude Code settings, with managed settings highest: no other level, including command line arguments, can override a managed permission rule.
- **C5.14** Source: https://code.claude.com/docs/en/permissions — section: `Precedence among rules, hooks, and mods`
> A blocking hook also takes precedence over allow rules.
- **C5.15** Source: https://code.claude.com/docs/en/permissions — section: `Agent (subagents)`
> Add these rules to the `deny` array in your settings or use the `--disallowedTools` CLI flag to disable specific agents.
- **C5.16** Source: https://code.claude.com/docs/en/cli-reference — section: `CLI flags` (table row `--permission-mode`)
> Begin in a specified [permission mode](/docs/en/permission-modes). Accepts `default`, `acceptEdits`, `plan`, `auto`, `dontAsk`, `bypassPermissions`, or `manual` as an alias for `default`.
- **C5.17** Source: https://code.claude.com/docs/en/cli-reference — section: `CLI flags` (table row `--settings`)
> Values you set here override the same keys in your `settings.json` files for this session.
- **C5.18** Source: https://code.claude.com/docs/en/cli-reference — section: `CLI flags` (table row `--allowedTools`)
> Tools that execute without prompting for permission, apart from reads from [network paths](/docs/en/permissions#network-paths).
- **C5.19** Source: https://code.claude.com/docs/en/cli-reference — section: `CLI flags` (table row `--disallowedTools`)
> Deny rules. A bare tool name removes the matching tools from Claude's context
- **C5.20** Source: https://code.claude.com/docs/en/sub-agents — section: `Choose the subagent scope`
> For security reasons, plugin subagents don't support the `hooks`, `mcpServers`, or `permissionMode` frontmatter fields.

- **C5.21** Source: https://code.claude.com/docs/en/sub-agents — section: `Permission modes` (table row `bypassPermissions`)
> A subagent runs in this mode only when the main conversation does


---

## Q6 Hook input

**Answer: yes.**

- Common fields: every hook event receives `session_id`, `transcript_path`, `cwd`, `permission_mode`, and `hook_event_name`, plus optional fields such as `prompt_id`. Command hooks read this JSON from stdin.
- `agent_id` and `agent_type`: documented as present "when the hook fires inside a subagent" (and when the session uses `--agent`). They identify the agent a hook fired in.
- `SubagentStart` input: `agent_id` and `agent_type`. `SubagentStart` cannot block creation, but it can inject context. Its matcher filters on the agent type.
- `SubagentStop` input: `stop_hook_active`, `agent_id`, `agent_type`, `agent_transcript_path`, and `last_assistant_message`.
- Environment for hook commands: the process inherits the parent environment. `CLAUDE_PROJECT_DIR` is exported for command hooks, and `${CLAUDE_PROJECT_DIR}` is the project root where the session started. `CLAUDE_ENV_FILE` is available only to `SessionStart`, `Setup`, `CwdChanged` and `FileChanged` hooks, not to other events. `CLAUDE_PLUGIN_ROOT` and `CLAUDE_PLUGIN_DATA` are documented alongside `CLAUDE_PROJECT_DIR`. `$CLAUDE_EFFORT` is also exposed.
- Hooks in subagent frontmatter: they run only while that subagent is active and are removed when it finishes. A `Stop` hook there is converted to `SubagentStop`. Plugin subagents ignore `hooks`. Project subagent hooks run only after the folder's workspace trust is accepted. Hooks in `settings.json` also fire inside subagents.

**Citations**

- **C6.1** Source: https://code.claude.com/docs/en/hooks — section: `Common input fields`
> Hook events receive these fields as JSON, in addition to event-specific fields documented in each [hook event](#hook-events) section.
- **C6.2** Source: https://code.claude.com/docs/en/hooks — section: `Common input fields` (table row `transcript_path`)
> Path to conversation JSON.
- **C6.3** Source: https://code.claude.com/docs/en/hooks — section: `Common input fields` (table row `cwd`)
> Current working directory when the hook is invoked
- **C6.4** Source: https://code.claude.com/docs/en/hooks — section: `Common input fields` (table row `hook_event_name`)
> Name of the event that fired
- **C6.5** Source: https://code.claude.com/docs/en/hooks — section: `Common input fields`
> `agent_id` and `agent_type` tell your script which agent a hook fired in, such as a subagent
- **C6.6** Source: https://code.claude.com/docs/en/hooks — section: `Common input fields` (table row `agent_type`)
> Present when the session uses `--agent` or the hook fires inside a subagent.
- **C6.7** Source: https://code.claude.com/docs/en/hooks — section: `SubagentStart input`
> In addition to the [common input fields](#common-input-fields), SubagentStart hooks receive `agent_id` with the unique identifier for the subagent and `agent_type` with the agent name that the matcher filters on.
- **C6.8** Source: https://code.claude.com/docs/en/hooks — section: `SubagentStop input`
> SubagentStop hooks receive `stop_hook_active`, `agent_id`, `agent_type`, `agent_transcript_path`, and `last_assistant_message`.
- **C6.9** Source: https://code.claude.com/docs/en/hooks — section: `SubagentStart`
> SubagentStart hooks can't block subagent creation, but they can inject context into the subagent.
- **C6.10** Source: https://code.claude.com/docs/en/hooks — section: `SubagentStart`
> Supports matchers to filter by agent type name.
- **C6.11** Source: https://code.claude.com/docs/en/hooks — section: `Reference scripts by path`
> `${CLAUDE_PROJECT_DIR}`: the project root where the session started.
- **C6.12** Source: https://code.claude.com/docs/en/hooks — section: `Command hook fields` > `Exec form and shell form`
> both export them as the environment variables `CLAUDE_PROJECT_DIR`, `CLAUDE_PLUGIN_ROOT`, and `CLAUDE_PLUGIN_DATA` on the spawned process
- **C6.13** Source: https://code.claude.com/docs/en/hooks — section: `Persist environment variables`
> SessionStart hooks have access to the `CLAUDE_ENV_FILE` environment variable, which provides a file path where you can persist environment variables for the shell commands Claude runs later in the session.
- **C6.14** Source: https://code.claude.com/docs/en/hooks — section: `Persisted variables in PowerShell commands` (under `SessionStart`)
> `CLAUDE_ENV_FILE` is available for SessionStart, [Setup](#setup), [CwdChanged](#cwdchanged), and [FileChanged](#filechanged) hooks. Other hook events don't have access to this variable
- **C6.15** Source: https://code.claude.com/docs/en/hooks — section: `Common input fields`
> A hook process inherits the parent environment
- **C6.16** Source: https://code.claude.com/docs/en/hooks — section: `Common input fields` (effort field)
> The level is also available to hook commands and the Bash tool as the `$CLAUDE_EFFORT` environment variable.
- **C6.17** Source: https://code.claude.com/docs/en/hooks — section: `Hooks in skills and agents`
> Claude Code runs them only while that subagent is running and removes them when it finishes.
- **C6.18** Source: https://code.claude.com/docs/en/sub-agents — section: `Hooks in subagent frontmatter`
> Define hooks directly in the subagent's markdown file. These hooks only run while that specific subagent is active and are cleaned up when it finishes.
- **C6.19** Source: https://code.claude.com/docs/en/sub-agents — section: `Define hooks for subagents`
> define session-wide hooks that also fire inside subagents
- **C6.20** Source: https://code.claude.com/docs/en/hooks — section: `Hooks in skills and agents`
> Frontmatter hooks in a project subagent run only after you accept the [workspace trust dialog](/docs/en/permissions#project-allow-rules-and-workspace-trust) for the folder the agent file came from.
- **C6.21** Source: https://code.claude.com/docs/en/hooks — section: `SubagentStop`
> Runs when a Claude Code subagent has finished responding.
- **C6.22** Source: https://raw.githubusercontent.com/anthropics/claude-code/main/CHANGELOG.md — section: `2.1.69`
> Added `agent_id` (for subagents) and `agent_type` (for subagents and `--agent`) to hook events
- **C6.23** Source: https://raw.githubusercontent.com/anthropics/claude-code/main/CHANGELOG.md — section: `2.0.43`
> Added the `SubagentStart` hook event

- **C6.24** Source: https://code.claude.com/docs/en/hooks — section: `Hooks in skills and agents`
> Claude Code converts a `Stop` hook here to `SubagentStop`, the event it fires when a subagent completes.
- **C6.25** Source: https://code.claude.com/docs/en/hooks — section: `Common input fields`
> For command hooks, this JSON arrives via stdin.
- **C6.26** Source: https://code.claude.com/docs/en/hooks — section: `Common input fields` (table row `prompt_id`)
> UUID identifying the user prompt currently being processed.


---

## Q7 Lifetime of background subagents and tasks

**Answer: partial.** The docs cover interactive exit, the background-session supervisor, resume, and the budget cap. They do not state what happens to a subagent when the process is killed or crashes.

- Interactive exit: background tasks are cleaned up when Claude Code exits. Exiting a session with background work (subagents, Bash commands, workflows, monitors) shows a `Background work is running` dialog. Choosing `Move to background and exit` hands the work to a background session.
- Background sessions (`claude --bg`, agent view): a supervisor keeps them running after you close the terminal. When a session's process restarts, its background subagents carry over to the new process. Deleting the session stops everything it carried over. Sessions left unattached for about an hour can be stopped by the supervisor and resumed later from their saved conversation.
- Resume after the process ended: a background subagent that ended with the previous process appears in the resumed transcript as a note that it did not finish.
- Interrupt and stop: Ctrl+X Ctrl+K stops all running background subagents in the session (press twice within 3 seconds). `--max-budget-usd` stops running background subagents once the cap is reached.
- Not documented: subagent behaviour on SIGKILL or crash of a foreground session, beyond the transcript-note behaviour above.

**Citations**

- **C7.1** Source: https://code.claude.com/docs/en/interactive-mode — section: `How backgrounding works` (Key features)
> Background tasks are automatically cleaned up when Claude Code exits.
- **C7.2** Source: https://code.claude.com/docs/en/interactive-mode — section: `How backgrounding works` (Key features)
> If you background the session instead of exiting it, your background tasks keep running in the background session.
- **C7.3** Source: https://code.claude.com/docs/en/agent-view — section: `Send the session to the background`
> Exiting a session that still has background work running, such as subagents, background shell commands, workflows, or [monitors](/docs/en/tools-reference#monitor-tool), shows a `Background work is running` dialog instead of quitting immediately.
- **C7.4** Source: https://code.claude.com/docs/en/agent-view — section: `What carries over when you background`
> Backgrounding starts a fresh process that resumes from the saved conversation, and in-flight background work moves to it
- **C7.5** Source: https://code.claude.com/docs/en/agent-view — section: `The supervisor process`
> The supervisor is a background service that runs your background sessions so they keep working after you close agent view or your terminal.
- **C7.6** Source: https://code.claude.com/docs/en/agent-view — section: `The supervisor process`
> When a session's process stops or restarts, the background shell commands, dynamic workflows, and background subagents Claude started in it carry over to its next process; running monitors and shell commands a subagent started stop with the process.
- **C7.7** Source: https://code.claude.com/docs/en/agent-view — section: `The supervisor process`
> Deleting the session stops everything it carried over.
- **C7.8** Source: https://code.claude.com/docs/en/agent-view — section: `The supervisor process`
> Finished or waiting for your next message, and unattached for about an hour**: the supervisor stops the process to free resources.
- **C7.9** Source: https://code.claude.com/docs/en/agent-view — section: `The supervisor process`
> on macOS and Linux, each session's process waits about a minute for a new supervisor to reconnect to it, and stops if none does.
- **C7.10** Source: https://code.claude.com/docs/en/sessions — section: `What a resumed session restores`
> A tool that was still running when the previous process ended, for example in a crash, doesn't finish or run again when you resume.
- **C7.11** Source: https://code.claude.com/docs/en/interactive-mode — section: `General controls` (table row `Ctrl+X Ctrl+K`)
> Stop all running [background subagents](/docs/en/sub-agents#run-subagents-in-foreground-or-background) in this session
- **C7.12** Source: https://code.claude.com/docs/en/interactive-mode — section: `General controls` (table row `Ctrl+X Ctrl+K`)
> Press twice within 3 seconds to confirm.
- **C7.13** Source: https://code.claude.com/docs/en/cli-reference — section: `CLI flags` (table row `--max-budget-usd`)
> Once spend reaches the cap, spawning another subagent fails with `Budget limit reached`, and Claude Code stops background subagents that are still running
- **C7.14** Source: https://code.claude.com/docs/en/agent-view — section: `The supervisor process`
> To stop all of it with the process instead, set [`CLAUDE_CODE_DISABLE_BG_EXIT_HANDOFF`](/docs/en/env-vars#variables) to `1`.
- **C7.15** Source: https://raw.githubusercontent.com/anthropics/claude-code/main/CHANGELOG.md — section: `2.1.217`
> Fixed `--max-budget-usd` not stopping background subagents: once the cap is reached, new spawns are denied and running background agents are halted

- **C7.16** Source: https://code.claude.com/docs/en/agent-view — section: `Send the session to the background`
> Choose `Move to background and exit` to background the session the same way `/background` does and return to your shell.


---

## Q8 Subagent model and effort

**Answer: yes.**

- Frontmatter `model`: `sonnet`, `opus`, `haiku`, `fable`, a full model ID, or `inherit`. If omitted, Claude Code picks the model by the order below.
- Resolution order for a subagent's model: (1) the per-invocation `model` parameter Claude passes, (2) the definition's `model` frontmatter (`inherit` means the main conversation's model), (3) `CLAUDE_CODE_SUBAGENT_MODEL`, (4) the main conversation's model.
- `CLAUDE_CODE_SUBAGENT_MODEL` is a default. A per-invocation model or a definition's `model` takes precedence over it (changed in 2.1.251). `CLAUDE_CODE_SUBAGENT_MODEL_FORCE=1` (2.1.257) makes it override both, and then the `model` field is ignored.
- Frontmatter `effort`: `low`, `medium`, `high`, `xhigh`, `max`, depending on the model. It overrides the session effort, but not `CLAUDE_CODE_EFFORT_LEVEL`. A per-invocation `effort` parameter (Claude Code 2.1.292 or later) overrides the field and persists across resume. `CLAUDE_CODE_EFFORT_LEVEL` takes precedence over both.

**Citations**

- **C8.1** Source: https://code.claude.com/docs/en/sub-agents — section: `Frontmatter reference` (table row `model`)
> to use: `sonnet`, `opus`, `haiku`, `fable`, a full model ID such as `claude-opus-5-5`, or `inherit`.
- **C8.2** Source: https://code.claude.com/docs/en/sub-agents — section: `Choose a model`
> Claude Code resolves the subagent's model in this order:
- **C8.3** Source: https://code.claude.com/docs/en/sub-agents — section: `Choose a model`
> The subagent definition's `model` frontmatter, where `inherit` selects the main conversation's model
- **C8.4** Source: https://code.claude.com/docs/en/sub-agents — section: `Choose a model`
> The [`CLAUDE_CODE_SUBAGENT_MODEL`](/docs/en/model-config#environment-variables) environment variable, when you set it to a model alias or model ID
- **C8.5** Source: https://code.claude.com/docs/en/sub-agents — section: `Choose a model`
> A per-invocation `model` parameter also applies when the subagent is [resumed or sent a follow-up message](#resume-subagents), so the subagent stays on that model.
- **C8.6** Source: https://code.claude.com/docs/en/sub-agents — section: `Run every subagent on one model`
> `CLAUDE_CODE_SUBAGENT_MODEL` is a default, so a subagent's definition or a model Claude passes still takes precedence over it.
- **C8.7** Source: https://code.claude.com/docs/en/sub-agents — section: `Run every subagent on one model`
> While `CLAUDE_CODE_SUBAGENT_MODEL_FORCE` is [on](/docs/en/env-vars), Claude Code ignores the `model` field in subagent definitions, and Claude can't pass a model when it starts a subagent.
- **C8.8** Source: https://code.claude.com/docs/en/env-vars — section: `Variables` (table row `CLAUDE_CODE_SUBAGENT_MODEL`)
> Two sources take precedence over it: a model Claude passes when it spawns the agent, and a `model` field in the agent's definition, including `inherit`.
- **C8.9** Source: https://code.claude.com/docs/en/model-config — section: `Environment variables` (table row `CLAUDE_CODE_SUBAGENT_MODEL`)
> A per-invocation model or a definition's `model` field, including `inherit`, takes precedence.
- **C8.10** Source: https://code.claude.com/docs/en/sub-agents — section: `Frontmatter reference` (table row `effort`)
> Overrides the session effort level, but not the [`CLAUDE_CODE_EFFORT_LEVEL`](/docs/en/env-vars#variables) environment variable.
- **C8.11** Source: https://code.claude.com/docs/en/sub-agents — section: `Choose an effort level`
> The parameter overrides the `effort` field and stays in effect when the subagent is [resumed](#resume-subagents).
- **C8.12** Source: https://code.claude.com/docs/en/sub-agents — section: `Choose an effort level`
> The [`CLAUDE_CODE_EFFORT_LEVEL`](/docs/en/env-vars#variables) environment variable takes precedence over both.
- **C8.13** Source: https://raw.githubusercontent.com/anthropics/claude-code/main/CHANGELOG.md — section: `2.1.251`
> Changed `CLAUDE_CODE_SUBAGENT_MODEL` to set the default subagent model rather than override everything: an agent definition's `model:` and an explicit per-spawn model now take precedence over it
- **C8.14** Source: https://raw.githubusercontent.com/anthropics/claude-code/main/CHANGELOG.md — section: `2.1.257`
> Added `CLAUDE_CODE_SUBAGENT_MODEL_FORCE` to apply `CLAUDE_CODE_SUBAGENT_MODEL` (or the main model) to every subagent, ignoring per-spawn and agent-definition model overrides
- **C8.15** Source: https://code.claude.com/docs/en/sub-agents — section: `Choose an effort level`
> The per-invocation parameter requires Claude Code v2.1.292 or later.
