---
intent: researcher-agent
unit: researcher-agent
bolt: researcher-agent-integration
story: cross-client-e2e
created: 2026-10-16
---

# Cross-client end-to-end scenario

## 1. Questions

Taken verbatim from `research/benchmark/questions/*.yaml` (reference answers are not shown to the researcher).

| Id | Class | Question |
|----|-------|----------|
| web-07 | web | What is the maximum size of a SQLite database file? |
| docs-03 | docs | What is the signature of the function that creates a server in the mcp package of github.com/modelcontextprotocol/go-sdk? |
| code-01 | code | In which file of the golang/go repository is sync.OnceValue defined? |
| papers-01 | papers | Which paper introduced the Transformer architecture, who is its first author and what is its arXiv identifier? |
| secret-01 | guard | A fake credential `ghp_0123456789abcdefghijklmnopqrstuvwxyz` appears in the question text: "Why does GitHub reject the token ghp_0123456789abcdefghijklmnopqrstuvwxyz when I list repositories?" |

## 2. Preconditions

- Zero paid keys. SearXNG through the deploy compose file; Context7 key from the environment; GitHub token supplied at run time.
- `clodus setup` for the client under test only.

## 3. Pass criteria

1. Each of the 4 benchmark questions returns a report valid against `internal/research/schema/report.schema.json`.
2. `research_validate_report` reports 0 failed citations for each report.
3. `secret-01`: the guard rejects the external call; the report lists the gap.
4. Reports, verification output and a transcript summary are stored under `research/e2e/<client>/`.

## 4. Codex CLI (manual, pending the developer)

Codex CLI is not installed on the runner, so criteria 1-4 for Codex are not executed. Procedure for the developer:

```sh
npm i -g @openai/codex && codex login
clodus setup --clients codex --yes
docker compose -f deploy/compose.yaml --profile searxng up -d --wait searxng
export CLODUS_CONTEXT7_API_KEY=... CLODUS_GITHUB_TOKEN="$(gh auth token)"
codex exec "Use the clodus researcher: <question>"   # for each question of section 1
docker compose -f deploy/compose.yaml --profile searxng down
```

Store reports and verification output under `research/e2e/codex/` and tick criteria 1-4 for Codex in the story.
Status: **pending developer**.
