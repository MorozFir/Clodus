# Operations

[Русский](../../ru/research/operations.md)

## 1. Rate limits and usage

Every provider attempt passes the rate limiter before the request is sent.

- **Window.** A sliding window per provider, kept in memory of the process: at most `rate` requests per
  `interval_seconds`. When the window is full the attempt waits for the oldest slot to expire if that takes at most
  `max_wait_seconds` (default 10); otherwise it is skipped with the reason `rate-limit` and the router tries the next
  provider.
- **Daily quota.** `quota` requests per UTC day, counted in `.clodus/state.db` and shared by all processes of the
  project. An exhausted quota skips the attempt with the reason `quota`. A skipped attempt consumes nothing.
- **Provider answer.** When a provider answers with a rate limit, the router waits (at most 5 s) and retries once, then
  skips the provider with `rate-limited`.
- Defaults and keys: [Configuration](configuration.md#2-section-research). A provider without a limit, such as
  `searxng`, is only counted.

Report the usage:

```sh
clodus research usage            # table, session of this process
clodus research usage --json     # one JSON line
clodus research usage --session ID
```

The table shows the UTC day and the session, then per provider: requests today, requests in the session, the configured
rate (`requests/interval`), the daily quota and the last failure with its time. The JSON fields are `day`, `session` and
`providers[]` (`provider`, `requests_today`, `requests_session`, `rate`, `quota`, `last_failure`). A CLI process has a
session of its own, so its session counters start at zero; `requests_today` covers all processes.

Set the limits of a keyed provider to your own plan in `research.limits.<id>`; the defaults are the free-tier values.

## 2. Guard

The guard sits between the router and the providers and in front of `research_fetch`. It rejects an outgoing request
instead of sending it, and the rejection appears as a failure reason without the matched text.

| Check | Applies to | Result |
|-------|-----------|--------|
| Secret scan | query, library, version, fetch URL | `secret-detected:<rule>` |
| Repository fragment scan | query, library, version | `code-fragment:<path>` |
| Local-only mode | every provider attempt and every fetch | `local-only` |
| Provider allow-list | every provider attempt | `not-allowed` |

- **Secret scan.** Rules in the style of gitleaks: AWS keys, GitHub, GitLab, Slack, Google and Stripe keys, JWT, private
  key headers, bearer tokens, credentials in URLs, and generic `key = value` assignments for names such as `api_key`,
  `secret`, `token`, `password`. The text is checked in four spellings (raw, percent-decoded, and both with `+` read as a
  space), so encoded secrets are found. The rule id is reported, never the value.
- **Fragment scan.** The tracked files of the git repository of the working directory are indexed (text files up to
  1 MiB, up to 64 MiB in total). A query that contains a verbatim run of at least `guard.max_code_fragment` characters
  (default 80) from one of them is rejected with the file path. Without a git repository the scan is inactive and the
  log says so once. If the index cannot be built, the query is rejected with `guard-unavailable` (the check stays closed).
- **Tuning.** `guard.secret_allowlist` lists regular expressions for values that must pass; a pattern broad enough to
  match the empty string or a built-in sample secret is refused at startup. Any non-default guard setting is announced
  at startup in the log and in the audit log.
- **Fetch.** Besides the URL scan, the fetcher connects to public addresses only (loopback, private, link-local,
  reserved and other non-public ranges are refused, also after redirects) and accepts http and https only.
- **Local providers.** The guard treats a provider as local when its base URL resolves to loopback, private or
  link-local addresses only. SearXNG is local at the default address.

If a query is rejected, the tool says why. The researcher does not retry with a rephrased secret; it reports the refusal
as a gap.

## 3. Report validation and verification

1. **Schema.** `research_validate_report` checks the structure and returns `violations` with the path of each problem.
2. **Verification** (`verify`). Every external citation must name a URL that was fetched with `research_fetch` in the
   session, and its quote must appear in the fetched text. Every internal citation must name an existing file inside the
   working directory, and the quote must appear within three lines of the cited line. Case and whitespace are ignored.
3. **Repair** (`fix`). Failed citations are removed, and a finding left without citations gets `unverified: true`.

A citation is checked against what was actually read, so a quote copied from a search snippet fails with `not-fetched`
until the page is fetched. The session of the fetch log is the one of the MCP connection, which is why the researcher
validates in the same server process that fetched the pages.

Exit codes of the CLI: `research validate` returns 1 for an invalid report; a report that is valid after `--fix` returns
0 and prints the repaired report.

## 4. Audit and state

- `.clodus/audit.log`: one event per tool call with a hash of the arguments, never the query text, and one event for
  non-default guard settings.
- `.clodus/state.db`: the fetch log (pages and content hashes per session) and the usage counters.

## 5. Known limitations

- **Papers gap.** The best free paper search reaches 33.3 pp accuracy on the benchmark. The researcher searches papers by
  title or identifier and answers `unknown` (as a gap) when it cannot establish a paper question. Details in
  [Architecture](architecture.md#papers-gap).
- **DeepWiki citations are often unverifiable.** DeepWiki returns generated summaries with URLs that are not pages
  holding the quoted text, so `research_validate_report` rejects such quotes. Use DeepWiki to locate the documentation
  page or the source file and cite that page. In the benchmark the DeepWiki citation score of 0.00 means "not
  verifiable", not "wrong".
- **Web has a single backend.** SearXNG has no independent free fallback; when it is down, web search fails. Its engines
  can rate-limit bursts; the instance in `deploy/` enables Bing and Yahoo only.
- **Context7 answers only for indexed libraries.** An unknown library gives an empty result, and the router moves to the
  next provider (3 of 10 documentation questions in the benchmark).
- **GitHub search** answered once with HTTP 503 ("too many shards failed") in the benchmark; it is the fallback for code
  only.
- **Pages.** Only http and https, HTML and plain text; no PDF, no script-rendered pages (extraction is local).
- **Benchmark size.** 9 or 10 questions per class: differences under about 10 pp are not significant.
- **Fetch log session.** The session id belongs to one MCP server process. A verification from the CLI needs the id of
  that session, and the CLI cannot list sessions; a stable cross-process session id is an open item.
- **Keychain.** A keychain lookup that times out is logged as `provider disabled: credential lookup failed` for a CLI run
  when `CLODUS_CONTEXT7_API_KEY` is not set; set the variable in the environment of the process.
- **Managed SearXNG start** can take about 40 s when external DNS lookups of the image time out; run `clodus setup` again
  if the first health probe fails.
- **Codex CLI.** The end-to-end run on Codex CLI (four benchmark questions, the secret probe, verification of the
  reports) is pending; the Claude Code run passed on all four questions with no failed citations. Registration and the
  rendered Codex form are produced and checked by `clodus setup`.

## 6. Troubleshooting

| Symptom | Cause and action |
|---------|------------------|
| `all providers failed: searxng: ...` | SearXNG is down or `base_url` is wrong: `clodus setup --check`, then `docker compose -f deploy/compose.yaml --profile searxng up -d --wait searxng` |
| `no provider for class docs` | No docs provider is enabled: add one to `research.providers`; Context7 also needs its key |
| Context7 never serves | The provider is disabled as `no-credential` (a disabled provider is not listed in `failures`): set `CLODUS_CONTEXT7_API_KEY` |
| DeepWiki never serves | It answers for a named repository only: pass `library` as `owner/repo` |
| `rate-limit` / `quota` in `failures` | See `clodus research usage`; raise `max_wait_seconds` or wait for the window or the UTC day |
| `secret-detected:<rule>` | The query holds something that looks like a secret; remove it. If it is a false positive, add a narrow pattern to `guard.secret_allowlist` |
| `clodus agent check` reports drift | Run `clodus agent render researcher` |
| `searxng does not return json` | Add `json` to `search.formats` in the instance's `settings.yml` and restart it |
