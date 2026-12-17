# Remaining-work review policy

Decision date: 2026-11-16.
Authority: explicit user instruction to complete the remaining tasks without the edge-case search worker.

Do not launch a separate edge-case auditor for any remaining bolt of this intent, including the active coverage-extension bolt. Keep the existing functional and security verifiers on Sol 6.1 and the sequential/resource policies. Planning and implementation assignments otherwise remain unchanged.

This is an orchestration assignment change, not permission to reduce functional test coverage, disable stability or coverage gates, edit frozen snapshots, reset budgets, invent passing reports or remove findings. Keep honest execution/model metadata.

Where the current gate still requires an edge-case report, the coordinator may complete a genuine scoped review directly and record its own observations, without a separately dispatched search worker. Such a report must identify its actual author/context and limitations; it cannot claim independent execution that did not occur. Do not create an empty passing placeholder or silently modify verification state to satisfy the gate.

Apply this policy in the full handoff for every remaining task and preserve the later human contract-digest and CP-C decisions.

## Worker and subagent language

The user explicitly requested English for workers and subagents on 2026-11-17. All their task prompts, coordination messages, questions, progress updates and reports use English, including nested workers and resumed tasks. This supersedes inherited Russian interaction settings for those roles. The coordinator continues replying to the developer in Russian. Existing bilingual project documentation and code-comment requirements remain unchanged. Apply the language policy immediately to live workers and every later handoff, without restarting active implementation or rewriting historical messages.

## Development validation cadence

The user explicitly required permanent batch-based development validation on 2026-11-26. Follow the project-wide policy at `memory-bank/policies/test-execution.md`: finish coherent change batches, select relevant checks, reuse valid unchanged-input evidence, and run required full verification at the designated final boundary. Each handoff includes the validation plan and reusable evidence. Session restarts, receipt edits and individual small changes do not by themselves justify another full run, install or build.

Apply this instruction to current and later work without restarting active roles or silently mirroring changed policy bytes into a frozen worktree. Preserve original policy hashes in historical receipts and review the explicit delta before the next affected execution. Required red, green, stability, coverage, lock integrity, human decisions and attempt budgets remain unchanged.
