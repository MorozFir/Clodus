# Evidence: subagent-nested

- **Question**: Can a subagent spawned by the coordinator spawn a nested subagent (including an `aidlc-*` verification
  role); are the nested run's `model` and `effort` honoured; do `PreToolUse` and `SubagentStop` hooks fire for the
  nested run with its own `agent_id`?
- **Answer**: **yes** (all parts), for Claude Code 2.1.303.
  - Limits: default depth is 3 layers below the main conversation (`CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH`, `1`
    disables nesting, C3.1–C3.5); at most 20 concurrent subagents per session (`CLAUDE_CODE_MAX_CONCURRENT_SUBAGENTS`,
    C3.6). A nested Agent call from a subagent ran with `requestShape: "foreground"` in `-p` mode (E2/E3 meta), in line
    with CHANGELOG 2.1.302 (C1.14); in the interactive session it ran in the background (E1 meta). A nested spawn
    without `effort` inherits the parent subagent's effort (E2: `CLAUDE_EFFORT=low`, hook `effort.level` `low`).
  - A `PreToolUse` hook's `updatedInput` applies to a nested Agent call (E3), so the model forcing of
    `integrations/specsmd/src/hook/agent-rules.ts` works one level down.
- **Client version**: 2.1.303.

## Experiment E1 — interactive coordinator, nested general-purpose and nested `aidlc-finding-refuter` (18:33Z)

`Agent(subagent_type="general-purpose", model="haiku", run_in_background=true, description="S2 nested spawn probe",
prompt="… 2. If the Agent tool is available: call it once with subagent_type \"general-purpose\", model \"haiku\",
description \"nested probe\", prompt \"Nested probe: run the Bash command \`echo nested-$PPID; pwd\` …\" 3. … call it a
second time with subagent_type \"aidlc-finding-refuter\", model \"haiku\", description \"nested role probe\", prompt
\"Capability probe only: do not read or write any file; reply exactly 'role-probe-ok'.\" …")`

Result (notification of agent `a3930f755e7982c78`, verbatim excerpts):

```
- Agent: present. Task: not present. SendMessage: present, but deferred and needs ToolSearch before use.
**2. Nested probe (general-purpose, haiku)** - Result, verbatim:
  nested-139684
  /home/morozfir/orca/workspaces/Clodus/feature-parallelisation-construction-bolt-execution-spike-parallelisation-44ef99e2/integrations/specsmd/src/hook
**3. Nested role probe (aidlc-finding-refuter, haiku)** - Result, verbatim: `role-probe-ok` - No hook denial message appeared.
```

`nested-139684`: the nested Bash ran as a child of PID 139684, which is `CLAUDE_PID` of the coordinator — nested
subagents run inside the coordinator process. The project `PreToolUse` hook (`aidlc-hook pre-tool-use`, matcher
includes `Agent`) ran for both nested Agent calls and allowed them (no active gate loop, so `checkAgentCall` returns
`ALLOW`).

Subagent meta files (`~/.claude/projects/<project>/492725a8-…/subagents/*.meta.json`):

```
agent-a3930f755e7982c78 {"agentType":"general-purpose","spawnDepth":1,"requestShape":"background","model":"haiku",…}
agent-ac1e1479c623274bb {"agentType":"general-purpose","description":"nested probe","parentAgentId":"a3930f755e7982c78","spawnDepth":2,"requestShape":"background","model":"haiku","finished":true}
agent-af72f050f68edf1cd {"agentType":"aidlc-finding-refuter","description":"nested role probe","parentAgentId":"a3930f755e7982c78","spawnDepth":2,"requestShape":"background","model":"haiku","finished":true}
```

Transcript models: every assistant message of both nested runs is `claude-haiku-5-5` (the refuter definition's own
model is overridden by the per-invocation `model`, as documented in C8.2–C8.3).

## Experiment E2 — dump hooks, headless coordinator (18:35Z)

`run-headless.sh <scratch> dumps-h1 h1.out -p --model haiku --dangerously-skip-permissions --output-format json "…
Step 3: call the Agent tool with subagent_type general-purpose, model haiku, effort low, description sub-probe, prompt:
'Run the Bash command: echo sub-probe. Then call the Agent tool with subagent_type general-purpose, model haiku,
description nested-probe, prompt: Run the Bash command: echo nested-probe …'"`

Hook events (from `experiments/raw/dumps-h1`, `summarize-dumps.js`):

```
PreToolUse    tool=Agent agent_id=-                 tool_input={subagent_type:general-purpose, model:haiku, effort:low}
SubagentStart agent_id=a66fe48af719a3719 agent_type=general-purpose
PreToolUse    tool=Bash  agent_id=a66fe48af719a3719 command="echo sub-probe"       effort.level=low
PreToolUse    tool=Agent agent_id=a66fe48af719a3719 tool_input={model:haiku, description:nested-probe}
SubagentStart agent_id=a8bbf70addc349e5b agent_type=general-purpose
PreToolUse    tool=Bash  agent_id=a8bbf70addc349e5b command="echo nested-probe"    effort.level=low
SubagentStop  agent_id=a8bbf70addc349e5b agent_transcript_path=…/subagents/agent-a8bbf70addc349e5b.jsonl
SubagentStop  agent_id=a66fe48af719a3719 agent_transcript_path=…/subagents/agent-a66fe48af719a3719.jsonl
```

`subagent_stats` of the run: `{"spawned":2,"max_depth":2,"spawned_by_subagents":1,"completed":2,"refused":{"depth_limit":0,…}}`.
Meta: level 1 `{"model":"haiku","effort":"low","requestShape":"background"}`, level 2
`{"parentAgentId":"a66fe48af719a3719","spawnDepth":2,"requestShape":"foreground","model":"haiku"}`.

## Experiment E3 — `updatedInput` from a PreToolUse hook on a nested Agent call (18:58Z)

Hook `experiments/hooks/force-model-hook.js` (settings `force-model-settings.json`): for `tool_name == "Agent"` with
`agent_id` present it returns `{"hookSpecificOutput":{"hookEventName":"PreToolUse","permissionDecision":"allow","updatedInput":{…tool_input,"model":"haiku","effort":"low"}}}`.

Prompt: level 1 `model sonnet`, level 2 requested `model sonnet, effort high`. Observed:

```
PreToolUse coord                       tool_input {"model":"sonnet","d":"level-1"}
PreToolUse agent a6797250cc298fdf7     tool_input {"model":"sonnet","effort":"high","d":"level-2"}
meta level-1 {"spawnDepth":1,"model":"sonnet"}                transcript: claude-sonnet-5-5 x2
meta level-2 {"spawnDepth":2,"model":"haiku","effort":"low"}  transcript: claude-haiku-5-5 x2
```

The hook rewrote the nested spawn (requested sonnet/high, ran haiku/low); the coordinator-level spawn (no
`agent_id`, hook passes it through) kept sonnet. Raw: `experiments/raw/dumps-fm`, `fm.out.json`.

## Documentation

`docs-claude-code.md` Q3: C3.1 ("By default, a subagent can spawn subagents of its own, up to three layers below the
main conversation."), C3.4 (at the limit the Agent tool is withheld), C3.8 (CHANGELOG 2.1.219: depth 3 by default, was
1). Q6: C6.19 (settings hooks "also fire inside subagents"). Q8: C8.2–C8.12 (model/effort precedence).

## Consequence for the runner

A bolt running as a subagent can itself spawn the verification roles (`aidlc-test-author`, `aidlc-implementer`,
verifiers, refuter): nesting is available (depth 2 needed: coordinator -> bolt subagent -> role), hooks fire with the
role's own `agent_id`, and the model/effort forcing of the project hook applies. Requirement assumption 2 ("a Claude
Code subagent cannot spawn nested subagents") is **refuted**.
