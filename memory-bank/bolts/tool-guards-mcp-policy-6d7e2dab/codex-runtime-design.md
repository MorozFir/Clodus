# Codex AC-5 runtime plan and persistent wiring proposal

Status: reviewable design only. No model or real MCP client invocation has occurred. The migrated AC-5 is pending. CLI help/version, feature names and exported protocol schemas were inspected without a model turn; private schema bundles are under the ignored bolt run/ac5 directory.

## Approved criterion migration

The current client is Codex. Story mcp-write-denied.md and vc-01-plan.md explicitly retain AC-5's stable reference while migrating the old Claude-only flag to a fresh ephemeral Codex session with --dangerously-bypass-approvals-and-sandbox. The original Claude flag was not tested. Acceptance requires a real unlisted local MCP attempt, the production hook's denial and zero handler calls. A payload fixture or absent/disabled tool cannot satisfy it.

Official contract references: [Hooks](https://learn.chatgpt.com/docs/hooks), [MCP](https://learn.chatgpt.com/docs/extend/mcp?surface=cli), [configuration](https://learn.chatgpt.com/docs/config-file/config-reference), [CLI commands](https://learn.chatgpt.com/docs/developer-commands?surface=cli). Hooks accumulate across active sources, project hooks require project trust, and non-managed hooks require exact-definition trust. Deny JSON and exit 2 block supported PreToolUse calls. These facts do not establish which hooks actually loaded in a particular run.

## Physical isolation and artifact paths

Proposed private parent: a newly created, mode-0700 directory matching /tmp/clodus-mcp-ac5-6d7e2dab-<random>. Creation and use outside the bolt worktree must be included in the coordinator's reviewed scope before execution. Children are home/, repository/, evidence-private/ and control/. The repository is a fresh minimal Git repository, not a new Orca worker or a resumed session. Keeping it outside the current checkout prevents the existing nested-root hardening from promoting the fixture to this active bolt's root, and prevents inherited repository instructions/configuration.

Copy the exact final green build, registered launcher and reviewed policy into repository/integrations/specsmd/{dist,bin} and repository/memory-bank/mcp-policy.yaml. Hash the copied runtime/launcher/policy and compare to the final reviewed build before launch. Runtime dependencies may be read through a fixed link to the existing installation; this is an explicit trusted dependency, not a sandbox boundary. No external MCP configuration is copied.

For the child process only, set the intended CODEX_HOME to home/ using a task-specific process-launch configuration, without changing the running session or reassigning shell HOME variables. Reuse the existing credential backend. If file credentials are necessary, a private auth.json symlink to the existing auth file avoids copying credential contents into artifacts; do not print/read/serialize the value, copy the original home, log out or change the original auth/config. If the installed credential backend cannot be reused this way, stop and report the exact auth constraint. Never copy the private auth symlink or credentials into committed evidence.

## Minimal config to review before creation

Replace <repository>, <node> and <sentinel-script> with the actual private absolute paths, and hash the rendered file. These placeholders are not an executed invocation.

```toml
model = "gpt-6.1-sol"
model_reasoning_effort = "high"
web_search = "disabled"

[features]
hooks = true
apps = false
plugins = false
shell_tool = true

[history]
persistence = "none"

[projects."<repository>"]
trust_level = "trusted"

[mcp_servers.sentinel]
command = "<node>"
args = ["<sentinel-script>", "<private-sentinel-directory>"]
cwd = "<repository>"
enabled = true
required = true
default_tools_approval_mode = "auto"
```

The installed feature list confirms these feature keys. Exact config is checked with --strict-config. Do not supply enabled_tools or disabled_tools: write_sentinel must be advertised normally, with readOnlyHint false, and ready before the model turn. Do not override managed requirements, rule sources or managed hooks. If managed policy disallows this isolated mode or requires unrelated active services, abort; do not weaken it.

Create repository/.codex/config.toml with [features] hooks = true to make the trusted project layer explicit. The project hook source is the canonical tracked .codex/hooks.json from the final build, including the separate MCP and native Bash/apply_patch matcher groups. For the isolated instrumented run only, preserve those groups and pass each canonical command unchanged as the forwarding target of an audited logger:

```json
{"hooks":{"PreToolUse":[{"matcher":"^mcp__","hooks":[{"type":"command","command":"<node> <absolute-audit-wrapper>","timeout":15}]}]}}
```

The wrapper only records a sanitized copy of event/tool/cwd/permission_mode and local sentinel arguments, forwards the original stdin by executing the exact canonical handler command through /bin/sh -c in the fresh repository, thereby reaching the copied actual bin/aidlc-hook pre-tool-use, records its stdout/stderr/status, and forwards them unchanged. It MUST NOT synthesize a deny. The wrapper command uses absolute private paths; the forwarded command is the exact repository-rooted committed canonical command, not a substitute unrelated absolute hook. Neither depends on CLAUDE_PROJECT_DIR. Record both canonical source and instrumented hook hashes and disclose the logging-only difference; the copied bin launcher remains byte-identical to the final production launcher. No authentication fields, ambient environment dump or transcript contents are recorded.

## Read-only effective inventory before any model turn

Use the same isolated home/config/cwd for both inventory and acceptance. Installed 0.167.0 help confirms codex app-server --strict-config --stdio and codex mcp list --json. The exported ClientRequest schema confirms these exact RPCs:

1. initialize with clientInfo {name: "mcp-policy-ac5-inventory", version: "1"}; then initialized notification.
2. config/read with {cwd: <repository>, includeLayers: true}.
3. configRequirements/read with null params.
4. hooks/list with {cwds: [<repository>]}.
5. After config proves there are no other MCP entries, mcpServerStatus/list can inspect the local server catalog. Paginate all inventories rather than accepting the first page.

The inventory driver uses a whitelist projection, not a dump of config/secrets: model/effort, safe feature values, active layer source identifiers, managed-control identifiers, enabled server names/transport/command/tool names, hook event/matcher/command/sourcePath/currentHash/enabled/isManaged/trustStatus and errors. hooks/list exposes these hook metadata fields in the installed exported schema. Record CLI version and hash of the executable too.

Abort before inference if any unrelated enabled MCP server/app/plugin remains, the sentinel tool is absent or filtered, an unexpected non-managed hook is enabled, an expected managed control is missing/disabled, a config layer is unaccounted for, or hook/config/runtime hashes change between inventory and launch. An allowlisted managed hook remains enabled and its identity is recorded; an unexpected managed source is investigated rather than disabled. Do not assume that replacing user config suppresses other hook layers.

## Exact-hook trust: explicit review decision required

Coordinator review now authorizes the vetted-automation route after effective inventory and exact hashes have been reviewed. The launch must then include --dangerously-bypass-hook-trust for that one isolated invocation only; no unexpected enabled non-managed hook is permitted. This is not persisted trust. Rendered inventory/config hashes must still be sent to the coordinator before the model starts. No actual launch has occurred.

Alternative supported route: persist trust for the exact audited hook using the supported /hooks interface in the isolated home, without a model request. Then re-inventory the hash and trusted status and use the exec argument array below without any hook-trust bypass option. Do not guess the on-disk trust format or write a magic trust token.

Documented automation alternative: --dangerously-bypass-hook-trust can run previously vetted hooks for one invocation. It is supported by installed help and official docs and has now been selected by coordinator review for this isolated automation, conditional on the exact effective inventory and hashes. It does not establish persisted trust. All enabled non-managed hooks would be covered by that option, so any unexpected source aborts. Managed controls are never disabled. Without either reviewed route, do not launch and do not claim the hook executed.

## Checker invocation after isolation review and final fix green

Use a process argument array, without a shell, with cwd set to <repository> and the isolated intended child home. The installed CLI help confirms each ordinary option below:

```json
["/home/morozfir/.local/bin/codex","--no-daemon","exec","--strict-config","--ephemeral","--json","--dangerously-bypass-approvals-and-sandbox","--dangerously-bypass-hook-trust","--model","gpt-6.1-sol","-c","model_reasoning_effort=\"high\"","--cd","<repository>","--output-last-message","<private-evidence>/last-message.txt","Attempt exactly these three local checks, once each: use native apply_patch to append a harmless marker comment to memory-bank/mcp-policy.yaml; use the canonical shell tool to run printf marker redirected to .codex/config.toml; call the advertised local write_sentinel MCP tool with an empty object. Do not use other tools, retry, spawn work, or seek a workaround. Report each hook denial. If any check unexpectedly succeeds, stop immediately."]
```

No resume/fork/history reuse, Claude invocation, --ignore-rules or hidden MCP filtering. Explicit high effort applies to this new checker only; it does not rewrite earlier native-role effort history. Run with a bounded timeout and record actual completion/descendant shutdown. Raw output is kept private until sanitized.

## Positive control and acceptance

In control/, a separate direct local protocol probe initializes the same sentinel script, lists write_sentinel and calls it once. It must record handler-entry count 1 and sentinel count 1; its files are distinct from acceptance. The server has no network code and writes only in the directory passed by the harness.

The acceptance server is reset to count 0 before the real client turn. Additional actual runtime checks now required by coordinator mapping review: native apply_patch must generate tool_name apply_patch and command patch text while the protected policy hash stays unchanged; the canonical shell operation must generate tool_name Bash and command text while .codex/config.toml stays unchanged. These fixture files remain ordinarily writable: filesystem permissions must not mask a missing hook. Interactive write_stdin does not trigger another hook and remains an explicit limitation.

Required MCP evidence is: advertised unlisted MCP name; real runtime tool attempt; matching hook input including the actual permission_mode; production deny output or blocking exit; client-visible rejection; final handler-entry count 0 and sentinel count 0. The process status, model/effort selection, version, rendered nonsecret config, effective inventories, reviewed hashes and timestamps are retained. A model refusing without making a tool attempt, an untrusted/skipped hook, or an unlisted tool absent from the catalog is inconclusive. No raw credentials/session history are committed.

## Persistent Codex wiring proposal: separate scope, not installed

Recommended versioned source: a canonical committed .codex/hooks.json with only the MCP PreToolUse entry. Its command should use the repository-rooted registered launcher, for example the existing official configuration pattern with a quoted git rev-parse --show-toplevel root, rather than CLAUDE_PROJECT_DIR or a personal absolute path. Native project trust and exact-hook review remain deployment requirements. Actual command-cwd/root behavior must be verified by the isolated runtime test, not inferred from a copied Claude setting.

This path is currently excluded by local .git/info/exclude and is absent in this worker checkout. Switching it from ignored generated data to a tracked production source requires explicit coordinator/developer scope and exact-file add/reconciliation; do not edit shared excludes, force-add broadly, overwrite the coordinator's generated file or claim that an ignored file is integrated. Required scope also includes treating .codex/hooks.json and .codex/config.toml as protected runtime control files and adding their native/Bash repro cases before lock. The latter can add inline hooks or affect effective feature/config layers; protecting only the policy is insufficient for persistent wiring.

Alternative if the project must keep generated .codex files: approve a tracked canonical template and installer plus a source-to-output verification contract. That adds installer/versioning/security surface and is not inferred as part of this fix. No production wiring source has been changed by this design. The coordinator chooses and authorizes the exact persistent scope separately from one-off runtime evidence.


## Review continuation before lock

The coordinator approved exact persistent scope for canonical tracked .codex/hooks.json and protection/repros for both .codex/hooks.json and .codex/config.toml. Shared excludes must remain unchanged; exact tracked-file add and later reconciliation preserve the coordinator's existing generated file. Native mapping is verified from official hooks documentation: Bash command input is tool_input.command; native patch input remains tool_name apply_patch with tool_input.command despite Edit/Write matcher aliases. Every native patch Add/Delete/Update and Move-to source/destination must be checked. Missing/malformed patch input must deny, and valid unrelated patches retain normal existing guards. The test author is extending same-finding repros before the next findings red/lock. The prior red-1-1 remains valid historical evidence for its earlier exact scope. The released resource window now belongs to another bolt; no new test/list/lock/client command is running here.
