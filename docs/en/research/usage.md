# Usage

[Русский](../../ru/research/usage.md)

## 1. Claude Code

After `clodus setup --clients claude` the project holds `.mcp.json` (server `clodus`) and
`.claude/agents/researcher.md`. Start Claude Code in the project and ask for the researcher:

```text
Use the researcher: what is the maximum size of a SQLite database file?
```

Non-interactive run, the way the end-to-end run used it:

```sh
claude -p --agent researcher --mcp-config .mcp.json --strict-mcp-config \
  "Which paper introduced the Transformer architecture, who is its first author and what is its arXiv identifier?"
```

The researcher searches the project first, then calls the search tool of the class that fits the question, opens the
pages it will cite with `research_fetch`, writes a report, validates it with `research_validate_report` and returns it.
Ask it to store the report to get `memory-bank/research/<slug>.md` through `research_save_report`.

## 2. Codex CLI

After `clodus setup --clients codex` the Codex configuration holds `[mcp_servers.clodus]` and the project holds
`.codex/researcher/SKILL.md`:

```sh
codex exec "Use the clodus researcher: In which file of the golang/go repository is sync.OnceValue defined?"
```

The end-to-end run on Codex CLI is pending (see [Operations](operations.md#5-known-limitations)). The procedure is
section 4 of `memory-bank/intents/researcher-agent/research/e2e/scenario.md`.

## 3. Questions and the tool that serves them

| Question | Tool | Notes |
|----------|------|-------|
| Facts from articles and web pages | `research_web_search` | SearXNG; open the page before citing |
| How a library works | `research_docs_search` with `library` (and `version`) | Name a repository as `owner/repo` for DeepWiki |
| Where something is defined in a repository | `research_code_search` with `library` | Name the repository as `owner/repo` for DeepWiki; GitHub search is the fallback |
| A scientific paper | `research_paper_search` | Query by title or identifier (arXiv id, DOI) |

## 4. Direct CLI use

The same service is available without a client:

```sh
clodus research web-search "sqlite maximum database size" --limit 5
clodus research docs-search "create a server" --library modelcontextprotocol/go-sdk
clodus research code-search "sync.OnceValue" --limit 5 --json
clodus research paper-search "Attention Is All You Need"
clodus research fetch https://www.sqlite.org/limits.html --json
```

## 5. Report workflow

A report is a JSON object that follows [the schema](tools.md#4-research_validate_report). Minimal example:

```json
{
  "question": "What is the maximum size of a SQLite database file?",
  "short_answer": "About 281 TB: 4294967294 pages of 65536 bytes.",
  "created": "2026-10-16T10:00:00Z",
  "findings": [
    {
      "claim": "The page count limit and the maximum page size give about 281 TB.",
      "confidence": "high",
      "citations": [
        {
          "url": "https://www.sqlite.org/limits.html",
          "retrieved_at": "2026-10-16T10:00:00Z",
          "quote": "<verbatim text from the fetched page>"
        }
      ]
    }
  ],
  "gaps": [],
  "contradictions": [],
  "providers": ["searxng"],
  "estimated_cost": {"amount": 0, "currency": "USD"}
}
```

Validate and save from the shell:

```sh
clodus research validate report.json                          # schema only
clodus research validate report.json --verify --session SESSION  # citations against the fetch log
clodus research validate report.json --fix --session SESSION     # drop failed citations, mark findings unverified
clodus research save report.json --slug sqlite-max-size
```

`validate` exits with code 1 when the report is invalid or a citation failed and was not fixed. With `--fix` the
repaired report is printed (or returned in `report` with `--json`).

## 6. Local-only operation

To keep every search on the machine, set `security.local_only: true` in `.clodus/config.yaml`. Then only providers that
count as local are called (SearXNG at its loopback address) and `research_fetch` is refused. The classes web, docs and
paper are then served by SearXNG alone; the code class has no local provider and its search fails.
