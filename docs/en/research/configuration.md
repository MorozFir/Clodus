# Configuration

[Русский](../../ru/research/configuration.md)

## 1. File

The configuration is `.clodus/config.yaml` in the working directory of the `clodus` process. A missing file gives the
defaults below; with the defaults no provider is enabled, because `research.providers` is empty. `clodus setup` writes
the `research` section. Unknown keys are rejected at startup, and a section that fails validation stops the process with
an error that names the key.

The state directory `.clodus/` also holds `state.db` (fetch log, usage counters) and `audit.log`; both are git-ignored.

Example written by `clodus setup` with all providers and managed SearXNG:

```yaml
research:
  providers: [arxiv, deepwiki, context7, github-search, searxng]
  order:
    web: [searxng]
    docs: [deepwiki, context7, searxng]
    code: [deepwiki, github-search]
    paper: [arxiv, searxng]
  limits:
    arxiv: {rate: 1, interval_seconds: 3, max_wait_seconds: 10, quota: 0}
    context7: {rate: 60, interval_seconds: 60, max_wait_seconds: 10, quota: 32}
    deepwiki: {rate: 60, interval_seconds: 60, max_wait_seconds: 10, quota: 0}
    github-search: {rate: 10, interval_seconds: 60, max_wait_seconds: 10, quota: 0}
  searxng:
    base_url: http://127.0.0.1:18080
    allow_public: false
```

## 2. Section `research`

| Key | Type | Default | Meaning |
|-----|------|---------|---------|
| `providers` | list of ids | empty | Enabled providers: `arxiv`, `deepwiki`, `context7`, `github-search`, `searxng`. A provider outside the list is disabled as `not-selected`; a provider with a required key and no key is disabled as `no-credential` |
| `order.<class>` | list of ids | order of `providers` | Provider order for the class; the classes are `web`, `docs`, `code`, `paper` (another class name is an error). Ids that are disabled or do not serve the class are skipped |
| `timeout_seconds` | integer | 20 | Timeout of one provider attempt; DeepWiki attempts last at least 45 seconds because its answers are generated |
| `fetch.max_bytes` | integer | 2097152 | Size limit of a fetched page body; a longer body is truncated and `truncated` is set |
| `fetch.timeout_seconds` | integer | 15 | Timeout of one fetch |
| `fetch.max_redirects` | integer | 5 | Redirect limit of one fetch |
| `guard.max_code_fragment` | integer 20 to 200 | 80 | Length of the shortest verbatim repository fragment that the guard rejects in a query |
| `guard.secret_allowlist` | list of regular expressions | empty | Secret values that the guard ignores. An entry that does not compile, matches the empty string or matches a built-in sample secret is rejected |
| `limits.<id>.rate` | integer 1 to 1000000 | per provider, below | Requests allowed per interval |
| `limits.<id>.interval_seconds` | integer 1 to 86400 | per provider | Length of the sliding window |
| `limits.<id>.max_wait_seconds` | integer 0 to 86400 | 10 | Longest wait for a free slot; 0 selects 10, a longer wait is rejected as `rate-limit` |
| `limits.<id>.quota` | integer, at least 0 | per provider | Requests per UTC day; 0 means no daily quota |
| `searxng.base_url` | URL | `http://127.0.0.1:18080` | Address of the SearXNG instance; http or https, no credentials |
| `searxng.allow_public` | boolean | false | Allow a base URL whose host is not loopback or private |
| `searxng.timeout_seconds` | integer | 0 | Timeout of a SearXNG call; 0 selects the provider default |

Default limits (`limits` entries you set replace the whole entry of that provider; an entry needs `rate` and
`interval_seconds`):

| Provider | Rate | Interval | Daily quota | Source |
|----------|------|----------|-------------|--------|
| `arxiv` | 1 | 3 s | none | arXiv API terms: one request every three seconds |
| `context7` | 60 | 60 s | 32 | Free plan, 1000 calls per month; the per-minute rate is a conservative default |
| `deepwiki` | 60 | 60 s | none | Unpublished limit; conservative default |
| `github-search` | 10 | 60 s | none | Unauthenticated search limit |

`searxng` has no default limit.

## 3. Section `security`

| Key | Type | Default | Meaning |
|-----|------|---------|---------|
| `local_only` | boolean | false | Only providers that run on this machine or in a private network are called, and `research_fetch` is refused |
| `provider_allowlist` | list of ids | empty | When not empty, only these providers are called |
| `local_providers` | list of ids | absent | Providers that count as local in local-only mode. When the key is present (even empty) it decides alone; when absent a provider is local if its base URL resolves to loopback, private or link-local addresses only |

With the default providers only `searxng` at the default address is local. A setting that weakens or changes the guard
(`research.guard.secret_allowlist`, a non-default `max_code_fragment`, `security.local_only`, an allow-list, local
providers) is announced at startup by one warning in the log and one audit entry.

## 4. Credentials

Credentials are not configuration keys. They come from `CLODUS_<NAME>` environment variables or the keychain; see
[Installation](installation.md#5-credentials). A literal secret in a credential field of the configuration file is
rejected; the file accepts only `cred:<name>` references.

## 5. Environment variables

| Variable | Meaning |
|----------|---------|
| `CLODUS_CONTEXT7_API_KEY` | Free Context7 key |
| `CLODUS_GITHUB_TOKEN` | Optional GitHub token for code search |
| `CODEX_HOME` | Directory of the Codex configuration read by `clodus setup` |
| `XDG_DATA_HOME` | Data directory of a release install (`agents/`, `deploy/`) |
| `CLODUS_BIN_DIR`, `CLODUS_RELEASE_BASE_URL` | Options of `scripts/install.sh` |
