# Tools and commands

[Русский](../../ru/research/tools.md)

## 1. MCP server

`clodus serve --mcp [--read-only]` serves the tools below over stdio. `--read-only` does not register write tools
(`research_save_report`). The tool schemas set `additionalProperties: false`: unknown arguments are rejected.

Tool results are structured JSON that conforms to the output schema; the CLI prints the same value with `--json`.

## 2. Search tools

`research_web_search`, `research_docs_search`, `research_code_search`, `research_paper_search`. All four have the same
output; the docs tool has two more arguments, the code tool has `library`.

Input:

| Argument | Type | Required | Meaning |
|----------|------|----------|---------|
| `query` | string, min length 1 | yes | Search query text |
| `limit` | integer 1 to 50 | no | Maximum number of results |
| `library` | string | docs and code only | Docs: library or product whose documentation is searched. Code: the repository. DeepWiki answers only for the `owner/repo` form and is skipped with a note otherwise |
| `version` | string | docs only | Library version; a provider without version support ignores it and a note `version-ignored:<provider>` says so |

Output:

| Field | Type | Meaning |
|-------|------|---------|
| `items[]` | array | `url`, `title`, `snippet`, `provider`, `retrieved_at` (date-time) |
| `served_by` | string | Id of the provider that answered |
| `failures[]` | array | `provider`, `reason` of every provider that was tried first and did not serve |
| `estimated_cost` | object | `amount` (number), `currency`; zero for the free providers |
| `notes` | array of strings | Remarks, for example `deepwiki skipped: no repository (owner/repo) given` or `context7 skipped: no library name given` |

Failure reasons:

| Reason | Source | Meaning |
|--------|--------|---------|
| `error`, `timeout`, `empty`, `cancelled` | router | Provider error, attempt timeout (`research.timeout_seconds`), no results, call cancelled |
| `rate-limited` | router | The provider answered with a rate limit; one retry was made |
| `rate-limit`, `quota` | rate limiter | Client-side window or daily quota would be exceeded |
| `secret-detected:<rule>` | guard | The query contains a secret; the value is never repeated |
| `code-fragment:<path>` | guard | The query contains a verbatim fragment of a tracked repository file |
| `local-only`, `not-allowed` | guard | Rejected by `security.local_only` or `security.provider_allowlist` |
| `guard-unavailable` | guard | The fragment index could not be built; the check stays closed |
| `rejected` | router | Any other decorator rejection |

When no provider serves the query, the tool returns an error such as
`all providers failed: searxng: secret-detected:github-token`. A class without enabled providers gives
`no provider for class <class>`.

## 3. `research_fetch`

Fetches an http or https page, returns its main text and records the fetch in the session fetch log.

| Argument | Type | Required | Meaning |
|----------|------|----------|---------|
| `url` | string, min length 1 | yes | Page address; only http and https |
| `session_id` | string | no | Fetch log session; default is the session of this connection |

Output: `url`, `final_url` (after redirects), `title`, `text`, `content_hash`, `content_type`, `status` (`ok` or
`unsupported-content`), `truncated` (the body exceeded `research.fetch.max_bytes`), `session_id`, `fetched_at`.

Behavior: HTML and XHTML go through the main-content extractor, plain text is returned as is, other types give
`unsupported-content`. Connections to loopback, private, link-local, reserved and other non-public addresses are refused,
including after a redirect. The guard checks the URL for secrets before the request (raw, percent-decoded, and both with
`+` read as a space) and refuses every fetch in local-only mode.

## 4. `research_validate_report`

Validates a report against `internal/research/schema/report.schema.json` and, on request, verifies its citations. It
changes nothing.

| Argument | Type | Required | Meaning |
|----------|------|----------|---------|
| `report` | object | yes | The report |
| `verify` | boolean | no | Check citations against the session fetch log and the working directory |
| `fix` | boolean | no | Remove failed citations and mark findings left without citations `unverified`; implies `verify` |
| `session_id` | string | no | Fetch log session; default is the session of this connection |

Output: `valid`, `violations[]` (`path`, `message`), `failures[]` (`finding`, `citation`, `reason`) and, with `fix`, the
repaired `report`.

Report structure:

| Field | Meaning |
|-------|---------|
| `question`, `short_answer` | Non-empty strings |
| `created` | RFC 3339 date-time |
| `findings[]` | `claim`, `citations[]`, `confidence` (`low`, `medium`, `high`), optional `unverified` |
| `gaps[]`, `contradictions[]` | Lists of non-empty strings |
| `providers[]` | Providers used |
| `estimated_cost` | `amount` (at least 0), `currency` |

A finding needs at least one citation unless it is marked `unverified`. A citation is external (`url`, `retrieved_at`,
`quote`) or internal (`location` as `path:line`, line 1-based, and `quote`).

Verification failure reasons:

| Reason | Meaning |
|--------|---------|
| `not-fetched` | The URL is not in the fetch log of the session |
| `quote-not-found` | The quote is not in the fetched text (comparison ignores case and whitespace) |
| `quote-not-found-truncated` | Same, but the fetched text was truncated, so the quote may lie beyond the limit |
| `file-not-found` | The internal path does not exist or is not a regular file |
| `invalid-location` | The location is not a valid `path:line` inside the working directory |

An internal quote must appear within three lines of the cited line.

## 5. `research_save_report`

Validates a report and saves it as Markdown under `memory-bank/research/` of the working directory. This is a write tool.

| Argument | Type | Required | Meaning |
|----------|------|----------|---------|
| `report` | object | yes | The report; validated before saving |
| `slug` | string, `^[a-z0-9][a-z0-9-]*$`, at most 100 | no | File name without extension; derived from the question when omitted (at most 60 characters) |
| `overwrite` | boolean | no | Replace an existing file instead of adding a numeric suffix (`-2`, `-3`, ...) |

Output: `path` (relative to the working directory), `slug`. The file has a frontmatter block (question, created,
providers, cost) and a Markdown body; it is written with mode 0600.

## 6. CLI group `clodus research`

All commands print a readable listing; `--json` prints the tool result as one JSON line. Control characters of remote
text are replaced with U+FFFD in readable output.

| Command | Tool or function | Flags |
|---------|------------------|-------|
| `research web-search <query>` | `research_web_search` | `--limit N`, `--json` |
| `research docs-search <query>` | `research_docs_search` | `--limit N`, `--library NAME`, `--version V`, `--json` |
| `research code-search <query>` | `research_code_search` | `--limit N`, `--library OWNER/REPO`, `--json` |
| `research paper-search <query>` | `research_paper_search` | `--limit N`, `--json` |
| `research fetch <url>` | `research_fetch` | `--session S`, `--json` |
| `research validate <file\|->` | `research_validate_report` | `--verify`, `--fix`, `--session S`, `--json`; exits with code 1 when the report is invalid |
| `research save <file\|->` | `research_save_report` | `--slug S`, `--overwrite`, `--json` |
| `research usage` | usage report, see [Operations](operations.md#1-rate-limits-and-usage) | `--session ID`, `--json` |

`-` reads the report from standard input; a report file is at most 8 MiB. A CLI process has its own session, so
`research validate --verify` needs `--session` with the session id of the fetch results it should read.

Other commands: `clodus serve --mcp [--read-only]`, `clodus config --check [--json]` (keychain status).

## 7. `clodus setup`

See [Installation](installation.md#3-clodus-setup) for the flags, the answers file and `--check`.

## 8. `clodus agent`

| Command | Meaning |
|---------|---------|
| `clodus agent render <name> [--root DIR] [--json]` | Writes the client forms of `agents/<name>/` under the root: `.claude/agents/<name>.md` and `.codex/<name>/SKILL.md` |
| `clodus agent check [name] [--root DIR] [--json]` | Fails when a rendered file is missing or differs from the canonical definition; without a name it checks every directory under `agents/` |

The definition is linted before it is rendered: the tool list must name registered `research_*` tools, and the prompt may
use only the placeholders `{{tool:<name>}}` and `{{cap:<capability>}}`.
