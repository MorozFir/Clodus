# Benchmark summary


## code

| candidate | queries | errors | accuracy (0-3) | citation | freshness (0-3) | cost/query USD | p95 ms |
|---|---|---|---|---|---|---|---|
| deepwiki | 9 | 0 | 1.67 | 0.00 | 1.78 | 0.00000 | 11614 |
| github-search | 9 | 0 | 0.11 | 0.21 | 0.22 | 0.00000 | 6385 |
| searxng | 9 | 0 | 0.00 | 0.00 | 0.00 | 0.00000 | 2475 |

## docs

| candidate | queries | errors | accuracy (0-3) | citation | freshness (0-3) | cost/query USD | p95 ms |
|---|---|---|---|---|---|---|---|
| context7 | 10 | 3 | 1.71 | 0.81 | 2.43 | 0.00000 | 5444 |
| crawl4ai | 10 | 0 | 1.30 | 0.46 | 2.10 | 0.00000 | 15902 |
| deepwiki | 8 | 0 | 2.75 | 0.00 | 3.00 | 0.00000 | 13236 |
| firecrawl | 10 | 0 | 1.00 | 0.51 | 1.60 | 0.00000 | 16700 |
| github-search | 10 | 1 | 0.89 | 0.64 | 1.11 | 0.00000 | 9901 |
| local-extract | 10 | 0 | 1.40 | 0.56 | 2.20 | 0.00000 | 13548 |
| searxng | 10 | 0 | 1.80 | 0.58 | 2.30 | 0.00000 | 1869 |

## papers

| candidate | queries | errors | accuracy (0-3) | citation | freshness (0-3) | cost/query USD | p95 ms |
|---|---|---|---|---|---|---|---|
| arxiv | 10 | 0 | 1.00 | 0.10 | 1.80 | 0.00000 | 1433 |
| crossref | 10 | 0 | 0.10 | 0.02 | 0.30 | 0.00000 | 2279 |
| openalex | 10 | 0 | 0.20 | 0.10 | 0.50 | 0.00100 | 1401 |
| searxng | 10 | 0 | 0.40 | 0.08 | 0.90 | 0.00000 | 5012 |

## web

| candidate | queries | errors | accuracy (0-3) | citation | freshness (0-3) | cost/query USD | p95 ms |
|---|---|---|---|---|---|---|---|
| crawl4ai | 10 | 0 | 1.90 | 0.46 | 2.10 | 0.00000 | 11557 |
| firecrawl | 10 | 0 | 2.20 | 0.46 | 2.40 | 0.00000 | 16397 |
| local-extract | 10 | 0 | 2.00 | 0.42 | 2.30 | 0.00000 | 10195 |
| searxng | 10 | 0 | 2.00 | 0.36 | 2.30 | 0.00000 | 1386 |

## Exclusions

| candidate | class | question | reason |
|---|---|---|---|
| tavily | code |  | out-of-scope-paid |
| exa | code |  | out-of-scope-paid |
| brave | code |  | out-of-scope-paid |
| perplexity-sonar | code |  | out-of-scope-paid |
| serper | code |  | out-of-scope-paid |
| jina-reader | code |  | not applicable to class code |
| firecrawl | code |  | not applicable to class code |
| context7 | code |  | not applicable to class code |
| tavily | web |  | out-of-scope-paid |
| exa | web |  | out-of-scope-paid |
| brave | web |  | out-of-scope-paid |
| perplexity-sonar | web |  | out-of-scope-paid |
| serper | web |  | out-of-scope-paid |
| jina-reader | web |  | out-of-scope-paid |
| tavily | docs |  | out-of-scope-paid |
| exa | docs |  | out-of-scope-paid |
| brave | docs |  | out-of-scope-paid |
| perplexity-sonar | docs |  | out-of-scope-paid |
| serper | docs |  | out-of-scope-paid |
| jina-reader | docs |  | out-of-scope-paid |
| tavily | papers |  | out-of-scope-paid |
| exa | papers |  | out-of-scope-paid |
| brave | papers |  | out-of-scope-paid |
| perplexity-sonar | papers |  | out-of-scope-paid |
| serper | papers |  | out-of-scope-paid |
| jina-reader | papers |  | not applicable to class papers |
| firecrawl | papers |  | not applicable to class papers |
| context7 | papers |  | not applicable to class papers |
| deepwiki | papers |  | not applicable to class papers |
| github-search | papers |  | not applicable to class papers |
| semantic-scholar | papers |  | excluded-by-developer |
| crawl4ai | papers |  | not applicable to class papers |
| local-extract | papers |  | not applicable to class papers |
| builtin-websearch | papers | papers-01 | no capture directory provided |
| builtin-websearch | papers | papers-02 | no capture directory provided |
| builtin-websearch | papers | papers-03 | no capture directory provided |
| builtin-websearch | papers | papers-04 | no capture directory provided |
| builtin-websearch | papers | papers-05 | no capture directory provided |
| builtin-websearch | papers | papers-06 | no capture directory provided |
| builtin-websearch | papers | papers-07 | no capture directory provided |
| builtin-websearch | papers | papers-08 | no capture directory provided |
| builtin-websearch | papers | papers-09 | no capture directory provided |
| builtin-websearch | papers | papers-10 | no capture directory provided |
| builtin-webfetch | papers | papers-01 | no capture directory provided |
| builtin-webfetch | papers | papers-02 | no capture directory provided |
| builtin-webfetch | papers | papers-03 | no capture directory provided |
| builtin-webfetch | papers | papers-04 | no capture directory provided |
| builtin-webfetch | papers | papers-05 | no capture directory provided |
| builtin-webfetch | papers | papers-06 | no capture directory provided |
| builtin-webfetch | papers | papers-07 | no capture directory provided |
| builtin-webfetch | papers | papers-08 | no capture directory provided |
| builtin-webfetch | papers | papers-09 | no capture directory provided |
| builtin-webfetch | papers | papers-10 | no capture directory provided |
| context7 | web |  | not applicable to class web |
| deepwiki | web |  | not applicable to class web |
| github-search | web |  | not applicable to class web |
| arxiv | web |  | not applicable to class web |
| openalex | web |  | not applicable to class web |
| crossref | web |  | not applicable to class web |
| semantic-scholar | web |  | not applicable to class web |
| arxiv | code |  | not applicable to class code |
| openalex | code |  | not applicable to class code |
| crossref | code |  | not applicable to class code |
| semantic-scholar | code |  | not applicable to class code |
| crawl4ai | code |  | not applicable to class code |
| local-extract | code |  | not applicable to class code |
| builtin-websearch | code | code-01 | no capture directory provided |
| builtin-websearch | code | code-02 | no capture directory provided |
| builtin-websearch | code | code-03 | no capture directory provided |
| builtin-websearch | code | code-04 | no capture directory provided |
| builtin-websearch | code | code-05 | no capture directory provided |
| builtin-websearch | code | code-06 | no capture directory provided |
| builtin-websearch | code | code-07 | no capture directory provided |
| builtin-websearch | code | code-08 | no capture directory provided |
| builtin-websearch | code | code-09 | no capture directory provided |
| builtin-webfetch | code | code-01 | no capture directory provided |
| builtin-webfetch | code | code-02 | no capture directory provided |
| builtin-webfetch | code | code-03 | no capture directory provided |
| builtin-webfetch | code | code-04 | no capture directory provided |
| builtin-webfetch | code | code-05 | no capture directory provided |
| builtin-webfetch | code | code-06 | no capture directory provided |
| builtin-webfetch | code | code-07 | no capture directory provided |
| builtin-webfetch | code | code-08 | no capture directory provided |
| builtin-webfetch | code | code-09 | no capture directory provided |
| deepwiki | docs | docs-06 | question has no repository scope |
| deepwiki | docs | docs-09 | question has no repository scope |
| builtin-websearch | web | web-01 | no capture directory provided |
| builtin-websearch | web | web-02 | no capture directory provided |
| builtin-websearch | web | web-03 | no capture directory provided |
| builtin-websearch | web | web-04 | no capture directory provided |
| builtin-websearch | web | web-05 | no capture directory provided |
| builtin-websearch | web | web-06 | no capture directory provided |
| builtin-websearch | web | web-07 | no capture directory provided |
| builtin-websearch | web | web-08 | no capture directory provided |
| builtin-websearch | web | web-09 | no capture directory provided |
| builtin-websearch | web | web-10 | no capture directory provided |
| builtin-webfetch | web | web-01 | no capture directory provided |
| builtin-webfetch | web | web-02 | no capture directory provided |
| builtin-webfetch | web | web-03 | no capture directory provided |
| builtin-webfetch | web | web-04 | no capture directory provided |
| builtin-webfetch | web | web-05 | no capture directory provided |
| builtin-webfetch | web | web-06 | no capture directory provided |
| builtin-webfetch | web | web-07 | no capture directory provided |
| builtin-webfetch | web | web-08 | no capture directory provided |
| builtin-webfetch | web | web-09 | no capture directory provided |
| builtin-webfetch | web | web-10 | no capture directory provided |
| arxiv | docs |  | not applicable to class docs |
| openalex | docs |  | not applicable to class docs |
| crossref | docs |  | not applicable to class docs |
| semantic-scholar | docs |  | not applicable to class docs |
| builtin-websearch | docs | docs-01 | no capture directory provided |
| builtin-websearch | docs | docs-02 | no capture directory provided |
| builtin-websearch | docs | docs-03 | no capture directory provided |
| builtin-websearch | docs | docs-04 | no capture directory provided |
| builtin-websearch | docs | docs-05 | no capture directory provided |
| builtin-websearch | docs | docs-06 | no capture directory provided |
| builtin-websearch | docs | docs-07 | no capture directory provided |
| builtin-websearch | docs | docs-08 | no capture directory provided |
| builtin-websearch | docs | docs-09 | no capture directory provided |
| builtin-websearch | docs | docs-10 | no capture directory provided |
| builtin-webfetch | docs | docs-01 | no capture directory provided |
| builtin-webfetch | docs | docs-02 | no capture directory provided |
| builtin-webfetch | docs | docs-03 | no capture directory provided |
| builtin-webfetch | docs | docs-04 | no capture directory provided |
| builtin-webfetch | docs | docs-05 | no capture directory provided |
| builtin-webfetch | docs | docs-06 | no capture directory provided |
| builtin-webfetch | docs | docs-07 | no capture directory provided |
| builtin-webfetch | docs | docs-08 | no capture directory provided |
| builtin-webfetch | docs | docs-09 | no capture directory provided |
| builtin-webfetch | docs | docs-10 | no capture directory provided |
