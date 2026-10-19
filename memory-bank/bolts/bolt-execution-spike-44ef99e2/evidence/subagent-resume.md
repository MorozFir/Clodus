# Evidence: subagent-resume

- **Question**: Can a background subagent that has returned be continued with `SendMessage` to its agent id with its
  context kept; does this work after a second and a third return; does it work after the coordinator session is
  restarted with `--resume`?
- **Answer**: **yes** (all three parts), for Claude Code 2.1.303.
  - Limits: the subagent must have *finished* its turn; a background subagent that was still running when the
    coordinator process ended is not resumed (it is killed, see `subagent-lifetime.md`, and the docs state it shows
    up as a "didn't finish" note, C2.7). Built-in Explore and Plan agents return no agent id and cannot be resumed
    (C2.6). Model and effort passed at spawn stay in effect on resume (C8.5, C8.11).
- **Client version**: `claude --version` -> `2.1.303 (Claude Code)`
- **Mode**: background subagents (interactive coordinator session in an Orca terminal for E1; headless `claude -p`
  coordinator for E2).

## Experiment E1 — three returns in one coordinator session (interactive, 2026-10-19 18:33Z)

Coordinator: this session (`492725a8-…`), permission mode `bypassPermissions`.

1. `Agent(subagent_type="general-purpose", model="haiku", run_in_background=true, description="S1 resume probe token",
   prompt="Capability probe. Remember this secret token: ZEBRA-7731-QUARTZ. Do not use any tools. Reply with exactly one
   line: \"probe-1 done; token received\" and do NOT include the token in this reply. Later messages may ask you for
   the token.")`
   -> `Async agent launched successfully … agentId: a5c0e3020aa4e6457 … You will be notified automatically when it completes.`
   -> notification: `<task-notification><task-id>a5c0e3020aa4e6457</task-id>…<status>completed</status><summary>Agent "S1 resume probe token" finished</summary><note>A task-notification fires each time this agent stops with no live background children of its own. The user can send it another message and resume it, so the same task-id may notify more than once.</note><result>probe-1 done; token received</result><usage><subagent_tokens>36737</subagent_tokens><tool_uses>0</tool_uses><duration_ms>1835</duration_ms></usage></task-notification>`
2. `SendMessage(to="a5c0e3020aa4e6457", message="Resume probe 2: reply with exactly one line \"probe-2 token=<the secret token from your first prompt>\". Do not use tools.")`
   -> `{"success":true,"message":"Resuming agent a5c0e30","resumedAgentId":"a5c0e3020aa4e6457","pin":{"id":"a5c0e3020aa4e6457","name":"a5c0e3020aa4e6457","ref":"a30dd2"}}`
   -> notification `<result>probe-2 token=ZEBRA-7731-QUARTZ</result>` (`duration_ms` 12206)
3. `SendMessage(to="a5c0e3020aa4e6457", message="Resume probe 3: run the Bash command \`echo probe3-$(date -u +%H%M%S)\` once, then reply with exactly one line \"probe-3 token=<the secret token> bash=<the command output>\".")`
   -> `{"success":true,"message":"Resuming agent a5c0e30",…}`
   -> notification `<result>probe-3 token=ZEBRA-7731-QUARTZ bash=probe3-183329</result>` (`tool_uses` 1, `duration_ms` 26311)

The token appeared only in the first prompt, so returns 2 and 3 prove that the conversation context is kept; return 3
also shows that tools still work after a resume. Transcript: `~/.claude/projects/<project>/492725a8-…/subagents/agent-a5c0e3020aa4e6457.jsonl`
(6 assistant messages, all `claude-haiku-5-5`), meta `{"agentType":"general-purpose","spawnDepth":1,"requestShape":"background","requestNonInteractive":true,"model":"haiku","finished":true}`.

## Experiment E2 — resume after a coordinator restart (`claude -p --resume`, 2026-10-19 18:44Z)

Launcher: `experiments/run-headless.sh` (scratch git repository, dump hooks, Orca hook variables removed).

1. `run-headless.sh <scratch> dumps-r1 r1.out -p --session-id 7d002e6b-7b98-4d56-b2ed-cfccaf421b92 --model haiku --dangerously-skip-permissions --output-format json "Resume probe. Call the Agent tool once with subagent_type general-purpose, model haiku, run_in_background true, description resume-probe, prompt: 'Remember the secret token OTTER-4402-MAPLE. Do not use tools. Reply exactly: stored.' Wait for its result, then reply with exactly one line: 'agent_id=<the agentId from the Agent tool result> result=<its result>'."`
   -> `result`: `agent_id=a20d3911ca4afb00a result=stored.` (process exited; `experiments/raw/r1.out.json`)
2. New process: `run-headless.sh <scratch> dumps-r2 r2.out -p --resume 7d002e6b-7b98-4d56-b2ed-cfccaf421b92 --model haiku --dangerously-skip-permissions --output-format json "This session was restarted. Use the SendMessage tool … with to = a20d3911ca4afb00a and message 'Reply with exactly: token=<the secret token from your first prompt>. Do not use tools.' …"`
   -> `result`: `sendmessage_result={"success":true,"message":"Resuming agent a20d391","resumedAgentId":"a20d3911ca4afb00a","pin":{…}} agent_reply=token=OTTER-4402-MAPLE`
   (`experiments/raw/r2.out.json`; both runs share session id `7d002e6b-…`).

## Documentation

`evidence/docs-claude-code.md` Q2: C2.1 ("Claude uses the `SendMessage` tool with the agent's ID or name as the `to`
field to resume it."), C2.3 ("Resumed subagents retain their full conversation history, including all previous tool
calls, results, and reasoning."), C2.5 ("You can resume a subagent after restarting Claude Code by resuming the same
session."), C2.7 (background work that ended with the previous process shows up as "didn't finish"), C2.9 (the Agent
tool no longer accepts `resume`; use `SendMessage({to: agentId})`).

Documentation and experiment agree. The documentation does not name `--resume` explicitly; E2 confirms it for `-p`.

## Consequence for the runner

A subagent backend can ask mid-bolt: the bolt subagent ends its turn with a `needs-decision` result, the coordinator
asks the human, then continues the same agent id with `SendMessage` carrying the answer. The agent id must be stored
in the run record (`run-state.json`) so a restarted coordinator (`--resume`) can continue it. Requirement assumption 1
is **confirmed**.
