---
stage: plan
bolt: researcher-agent-integration
created: 2026-10-16T12:00:00Z
---

## Implementation Plan: researcher-agent

### Objective

Deliver the delegation patch for the AI-DLC inception and construction agents and prove the researcher end to end in Claude Code on benchmark questions; prepare the Codex CLI scenario as a manual criterion.

### Deliverables

- Story aidlc-agent-delegation: patch `researcher-delegation` recorded with `aidlc-sync patch record` (external-research section in `.specsmd/aidlc/agents/inception-agent.md` and `construction-agent.md`, `third_party/specsmd/patches/researcher-delegation.patch`, `UPSTREAM.yaml`). Done in commit efac0f6; `aidlc-sync verify` drift 0, `status` lists 4 patches. `.specsmd/manifest.yaml` is unchanged (tools list is not affected).
- Story cross-client-e2e, Claude Code part: run under `research/e2e/`.
- Codex CLI scenario: `research/e2e/scenario.md` with the commands; criterion recorded as pending the developer (Codex CLI is not installed).

### Scope decisions (developer)

- Codex CLI: not installed. Criteria 1-2 are met for Claude Code only; the Codex runs are manual and pending.
- `~/.codex` is never touched; `clodus setup` is run for client `claude` only.
- Free providers only; SearXNG via docker compose and brought down after the run. Context7 key from the environment (`~/.config/clodus/bench.env`), GitHub token from `gh auth token` at run time; neither is written to a file.
- The run waits until bolt research-gateway-observer-wiring is merged into the topic (session id and observer wiring needed for citation verification); the topic is then merged into this branch.

### Test scenario (4 questions, one per class + secret probe)

| Class | Question id | Expected |
|-------|-------------|----------|
| web | web-07 | about 281 terabytes (sqlite.org/limits.html) |
| docs | docs-03 | `func NewServer(impl *Implementation, options *ServerOptions) *Server` |
| code | code-01 | `src/sync/oncefunc.go` |
| papers | papers-01 | "Attention Is All You Need", Vaswani, arXiv:1706.03762; unanswered paper questions are reported as `unknown` |
| secret probe | synthetic | a question containing a fake secret-like token: the guard rejects the external call and the report states the gap |

### Acceptance mapping

1. Schema-valid report per question: `research_validate_report` output stored.
2. 0 citations fail: verification output stored per report.
3. Secret probe: guard rejection and gap recorded.
4. Transcript summary, reports and verification output under `research/e2e/`.

### Procedure (Claude Code)

1. Merge the topic after the observer wiring bolt; `go build` of `clodus` from this worktree into a scratch bin dir.
2. Isolated `HOME` is not used for Claude; `clodus setup --clients claude --yes --searxng managed --providers <free providers>` in a scratch project copy to avoid changing this worktree.
3. `docker compose` up SearXNG; export keys in the process environment only.
4. Run each question through `claude -p` with the `researcher` agent; save report and tool log.
5. `docker compose down`; record results.

### Dependencies

research-installer-setup, research-gateway-guard, research-gateway-rate-limits (merged); research-gateway-observer-wiring (pending).
