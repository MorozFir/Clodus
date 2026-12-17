// Throw-away probe: PreToolUse hook that rewrites the model of an Agent call made inside a subagent to haiku and
// effort to low, the way the project hook completes role spawns with updatedInput.
const input = JSON.parse(require("fs").readFileSync(0, "utf8"));
if (input.tool_name === "Agent" && input.agent_id) {
  process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: "allow",
    updatedInput: { ...input.tool_input, model: "haiku", effort: "low" } } }));
}
