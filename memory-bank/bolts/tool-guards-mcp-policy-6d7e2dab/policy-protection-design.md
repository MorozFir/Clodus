# Proposed MCP control protection

Status: design only, pending the human CP-C contract and fix-pass authorization. No source changes, runtime launch or new test run is authorized by this document.

## Recommendation

Reuse the existing protected-path and parsed-write approach, extended as an unconditional control rule before active-bolt shortcuts. All tool-originated changes to the MCP policy and hook wiring are denied, including main/coordinator calls; owned_paths, autonomy level, permission_mode, a local approval file, an environment value or an approval-looking command argument cannot exempt the call. Maintenance is a developer action in an external editor or direct terminal, outside the tool API. A proposal/patch prepared in a separate non-authoritative bolt document can be reviewed and applied by the developer; preparing it never changes the active allowlist.

This is a bounded hook contract, not an operating-system sandbox. If CP-C requires protection against arbitrary same-UID shell execution or replacement of the runtime itself, this recommendation is insufficient: a trusted runtime/policy service or read-only mount outside the mutable checkout and an actual OS/credential boundary are required. Do not declare the stronger claim fixed through a shell denylist.

## Existing machinery and gaps

- `src/hook/types.ts:74` lists Edit, Write, MultiEdit and NotebookEdit. `pre-tool-use.ts` extracts file_path or notebook_path, discovers the worktree and canonicalizes through relativeToRoot.
- `src/hook/path-rules.ts` supplies checkWritePath/checkRemovalPath and ancestor protection for verification files. These currently require a GuardView and do not make the policy a protected path. Main-session writes outside locked tests/verification are normally allowed.
- `src/hook/bash-rules.ts` already uses parseCommandLine, writesOf, candidates, relativeToRoot, checkUnknownDirectory and directory tracking. It detects file redirections and known write-like commands. Its no-active-bolt early return currently skips parsed writes; control protection must precede that return.
- `src/hook/worktree.ts` supplies symlink-aware canonical resolution. Both lexical control names and resolved aliases must be considered, so a symlink cannot make a named control file disappear from protection. Removing/replacing an ancestor must count as touching its protected descendants.
- `src/hook/worker-profile.ts` enforces configured tool/command/path rules for marked workers and explicitly documents interpreter/environment limitations. It is not present for every main session and must not be the only policy protection.
- `src/autonomy/trusted-root.ts` is a useful precedent for rejecting bolt-controlled authority: it anchors topic metadata to a gate base commit. It does not establish an immutable human-only store for the main checkout, whose refs/files remain writable by the same UID.
- `src/gate/loop/worker-role.ts` rejects human-decision commands under worker markers. A role marker is not proof that an unmarked main tool call came from a human. Reusing AIDLC_ROLE=coordinator as an MCP maintenance exemption would recreate self-authorization.

No existing general immutable protected-control store was found in this worktree baseline. Do not infer one from path naming or human-only CLI conventions.

## Control and trust inventory

1. Runtime authority, protected from ordinary tool writes: `memory-bank/mcp-policy.yaml` and `.claude/settings.json`, their resolved targets and containing-directory replacement/removal. The former authorizes names; the latter registers enforcement. Protecting the policy while allowing removal of its matcher is insufficient.
2. Enforcement implementation trusted by this hook contract: `integrations/specsmd/bin/aidlc-hook`, `src/hook/pre-tool-use.ts`, `src/hook/mcp-policy.ts`, the proposed shared control rule, `src/hook/bash-rules.ts`, path/worktree/shell helpers and `src/schema/mcp-policy.schema.json`; the compiled dist and installed dependencies execute these rules. This is a transitive runtime dependency closure, not just two magic filenames.
3. Build/bootstrap trust: package scripts, compiler/runtime executable and dependency installation can replace that executable closure. A mutable build script or arbitrary same-UID process can bypass an in-process hook. A bounded two-control-file deny does not secure the entire closure; these are explicit trusted-code assumptions unless the developer approves external immutable deployment.
4. Git/topic metadata and permission profiles describe workflow authority but must not mint an exemption to edit controls through an ordinary tool call. A committed file or commit author alone is not human authentication.

## Exact proposed entry points

- Add a shared control-path predicate in owned `src/hook/mcp-controls.ts`. It evaluates lexical/canonical file targets and ancestors without requiring an active bolt or an ownership exemption.
- In `preToolUse`, check native write calls before the current no-active-bolt allow path; reject control changes for every caller/mode. Keep worker-profile rules as an additional restriction. Resolution errors for a potentially protected write deny instead of falling through. Unrelated files retain their current checks.
- In `checkBash`, reuse the existing parser/writesOf target enumeration and directory tracking for the same control predicate before the no-active-bolt return. Do not build a second shell parser. Recognized writes include redirects, tee, sed/perl in-place, cp/install/rsync destinations, mv/rm and containing directories, ln destinations, truncate, dd of=, patch, and supported git checkout/restore/reset/clean/stash forms. Existing tree-wide classifications must refuse when they can replace controls, even with zero active bolts. Unknown-directory target handling remains conservative and bounded.
- Do not add a CLI flag/token/ignored file that grants maintenance. `!` is a UI convention for a real developer terminal action, not a trusted string that Bash tool input may assert. No tool payload can authenticate the developer merely by naming that prefix.
- In the registered shell launcher, missing dist must deny MCP calls independently of an active bolt. A nonzero blocking exit is the safe fallback when a precise JSON reason cannot be emitted. The final implementation must also state behavior for runtime-start/import failure after an entry file exists; stderr-only success or ordinary non-blocking exit must never be claimed as fail-closed evidence.

The Bash extension needs explicit owned-path approval for `integrations/specsmd/src/hook/bash-rules.ts`. The launcher needs explicit approval for `integrations/specsmd/bin/aidlc-hook`. If shared path machinery itself changes, approve those exact files separately rather than broadening all hooks by implication. Existing owned test paths can contain native tests; e2e settings tests already have a precise scope extension. Test-first fix-pass work must link all three selected finding IDs to its actual repro tests before lock.

## Trusted maintenance sequence

1. The tool prepares a proposed policy/settings patch in a non-authoritative review document and shows the exact intended diff. The current policy remains in force.
2. The developer reviews the exact diff and applies it through their actual external editor/direct terminal, outside PreToolUse tool calls. No supported tool-call exemption is added.
3. Schema validation and a review of the actual policy/settings diff run before committing the approved control change. A human approval does not make arbitrary workspace files into authority; subsequent tool writes remain denied.
4. The normal versioned Gitflow carries the reviewed file. Publishing/integration remain coordinator/developer operations under existing rules. No maintenance command, token issuance or grant command is introduced by this fix pass; the dependent one-shot grant bolt remains separate.

This route cannot distinguish a malicious same-UID process from the developer at the filesystem layer. The distinction exists only at the hook-origin boundary. If that distinction is inadequate for the intended claim, stop and approve an external trust boundary instead of adding a writable marker.

## Required repro and regression expectations

- Initial failing repro: an ordinary main Write adds an unlisted write tool to the working policy, then the MCP call becomes allowed. After the fix the first operation is denied; policy bytes are unchanged and the MCP write remains denied. Repeat relevant cases for Edit/MultiEdit/NotebookEdit, subcalls/workers, default/bypassPermissions/dontAsk, and with/without active bolts. No external system is called.
- Parsed Bash writes to policy/settings are denied before execution: direct/append redirect, tee, sed -i, cp/mv/rm/ln, parent-directory removal/replacement and supported git tree replacement. Include literal relative/absolute paths, cwd changes and symlink aliases; unrelated read commands and ordinary unrelated source writes retain their defined behavior. Dynamic/unsupported forms must be labelled by actual support, never silently counted as covered.
- A fake local approval YAML, AIDLC_ROLE=coordinator, an owned_paths entry, an approval-looking argument or a prefix in a Bash command must not permit protected native/recognized Bash writes.
- A developer-applied valid policy fixture still allows its listed tools; the same schema and unknown-key checks run. This tests policy consumption, not authentication of a filesystem writer.
- Actual launcher missing-dist repro, no active bolt and active-bolt variants: every MCP write receives a blocking deny before a local sentinel handler can execute. Existing native-write fallback behavior is preserved. Test a present-but-unloadable runtime too if the human approves that fail-closed contract.
- Preserve all initial counterexamples, every gate attempt and exact lock epochs. Run the supported red/lock/green fix-pass sequence in a separately granted resource window. Manual AC-5 remains pending its separately authorized actual-client check.

## Explicit limitations

Unknown executables, arbitrary Python/Node programs, encoded/evaluated commands, mutable invoked scripts or package tasks, hard-link writes, rename races, filesystem races, direct Git metadata manipulation, killing/replacing the hook, and other same-UID processes are not generally contained by a lexical Bash guard. The current parser's documented limitations cannot be described as a general sandbox. Even a read-only-looking command may invoke mutable code. Protecting these cases requires separating the trusted policy/runtime from the writable checkout and mediating filesystem/process/credential access outside the tool's own mutable process.

CP-C must explicitly choose the bounded hook-origin contract and accepted limits, or require that stronger external boundary. Neither choice is inferred or recorded as approved by this worker.


## Approved current-client extension

Coordinator continuation on 2026-11-08 approves canonical tracked .codex/hooks.json and protection of .codex/hooks.json and .codex/config.toml, in addition to the two original control paths. Native patch events use tool_name apply_patch with patch text in tool_input.command; matcher aliases do not convert that packet to Write/Edit. The separate adapter must enumerate every Add/Delete/Update and Move-to source/destination, deny missing/malformed input and preserve existing guards for unrelated valid patches. Canonical shell events use Bash with tool_input.command. Interactive write_stdin is not re-hooked and remains an explicit limitation. Persistent wiring must register both the separate MCP matcher and the native mutation/shell guard group. No source implementation is authorized before the extended red and epoch-4 lock. The original red-1-1 is preserved for its earlier scope; the new native/client-control cases require their actual red run.
