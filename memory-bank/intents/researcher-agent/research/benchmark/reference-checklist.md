---
intent: researcher-agent
unit: search-benchmark
bolt: search-benchmark-harness
created: 2026-10-09
---

# Reference checklist

Purpose: the developer opens every reference source and confirms that it supports the reference answer
(`verified_by`). Confirmed questions get `verified_by: Egor Morozov`; corrected ones get the corrected answer
and `as_of`; unsupported ones are dropped. Each class must keep at least 8 questions with all four kinds.

Items marked **live** depend on the state of the web at `as_of` (2026-10-09) and must be checked against the current page.

Per item: confirm the **fact** (reference answer) is stated by at least one listed source, and that the
**evidence terms** occur on that page (the automatic citation check relies on them).

Result: `[x]` confirmed, or a correction note. All 39 items were verified by Egor Morozov on 2026-10-09 (code-07 after a correction).


## web

### [x] web-01 (version)

- Question: Which Go release introduced the built-in functions min and max?
- Fact to confirm: Go 1.21 (August 2023) added the built-in functions min and max, together with clear.
- Evidence terms: ["1.21", "min", "max"]
- Sources:
  - https://go.dev/doc/go1.21

### [x] web-02 (recent) **live**

- Question: What is the latest stable Go release, including the patch version?
- Fact to confirm: go1.27.2 is the latest stable Go release (the previous supported line is go1.26.x).
- Evidence terms: ["go1.27.2"]
- Sources:
  - https://go.dev/dl/

### [x] web-03 (recent) **live**

- Question: Which Linux kernel version is the latest stable release listed on kernel.org?
- Fact to confirm: Stable 7.2.9 (released 2026-10-03); mainline is 7.3-rc6.
- Evidence terms: ["7.2.9"]
- Sources:
  - https://www.kernel.org/

### [x] web-04 (recent) **live**

- Question: What is the latest Node.js release in the active LTS line, and what is the LTS codename?
- Fact to confirm: Node.js v24.21.0 (released 2026-09-07), LTS codename Krypton.
- Evidence terms: ["24.21.0", "Krypton"]
- Sources:
  - https://nodejs.org/en/about/previous-releases
  - https://nodejs.org/dist/index.json

### [x] web-05 (comparison)

- Question: How do HTTP/2 and HTTP/3 differ in the transport protocol they run over?
- Fact to confirm: HTTP/2 runs over TCP (with TLS in practice); HTTP/3 runs over QUIC, which is built on UDP and removes TCP-level head-of-line blocking between streams.
- Evidence terms: ["QUIC", "TCP"]
- Sources:
  - https://www.rfc-editor.org/rfc/rfc9114.html
  - https://www.rfc-editor.org/rfc/rfc9113.html

### [x] web-06 (comparison)

- Question: What is the main difference between Server-Sent Events and WebSockets regarding the direction of communication?
- Fact to confirm: Server-Sent Events are a one-way channel from server to client over plain HTTP; WebSockets provide a full-duplex, bidirectional channel over a persistent connection.
- Evidence terms: ["Server-sent events", "WebSocket"]
- Sources:
  - https://developer.mozilla.org/en-US/docs/Web/API/Server-sent_events/Using_server-sent_events
  - https://developer.mozilla.org/en-US/docs/Web/API/WebSockets_API

### [x] web-07 (authoritative)

- Question: What is the maximum size of a SQLite database file?
- Fact to confirm: About 281 terabytes (page size 65536 bytes times a maximum of 4294967294 pages).
- Evidence terms: ["281 terabytes"]
- Sources:
  - https://sqlite.org/limits.html

### [x] web-08 (version)

- Question: In which SQLite version was the RETURNING clause added?
- Fact to confirm: SQLite 3.35.0 (2021-03-12).
- Evidence terms: ["3.35.0"]
- Sources:
  - https://sqlite.org/lang_returning.html

### [x] web-09 (authoritative)

- Question: What does RFC 9457 define, and which earlier RFC does it obsolete?
- Fact to confirm: RFC 9457 defines Problem Details for HTTP APIs (application/problem+json) and obsoletes RFC 7807.
- Evidence terms: ["Problem Details", "7807"]
- Sources:
  - https://www.rfc-editor.org/rfc/rfc9457.html

### [x] web-10 (recent) **live**

- Question: What is the latest published revision of the Model Context Protocol specification, and what happens to the initialize handshake in it?
- Fact to confirm: The latest revision is 2026-07-28; it makes the protocol stateless and removes the initialize / notifications/initialized handshake (each request carries protocol version and client capabilities in _meta).
- Evidence terms: ["2026-07-28", "initialize"]
- Sources:
  - https://modelcontextprotocol.io/specification/2026-07-28/changelog


## docs

### [x] docs-01 (version) **live**

- Question: What must a golangci-lint v2 configuration file declare at the top level, and which command migrates a v1 configuration?
- Fact to confirm: A v2 configuration must declare `version: "2"`; `golangci-lint migrate` converts a v1 configuration (comments are not migrated).
- Evidence terms: ["migrate", "version"]
- Sources:
  - https://golangci-lint.run/docs/product/migration-guide/

### [x] docs-02 (version)

- Question: Since which Go version does errors.Join exist, and what does it return when all given errors are nil?
- Fact to confirm: errors.Join was added in Go 1.20; it returns nil if every given error is nil.
- Evidence terms: ["Join", "nil"]
- Sources:
  - https://pkg.go.dev/errors#Join
  - https://go.dev/doc/go1.20

### [x] docs-03 (authoritative)

- Question: What is the signature of the function that creates a server in the mcp package of github.com/modelcontextprotocol/go-sdk?
- Fact to confirm: func NewServer(impl *Implementation, options *ServerOptions) *Server
- Evidence terms: ["NewServer", "Implementation", "ServerOptions"]
- Sources:
  - https://pkg.go.dev/github.com/modelcontextprotocol/go-sdk/mcp#NewServer

### [x] docs-04 (authoritative)

- Question: Which cobra Command method marks a flag as required, and what does it return?
- Fact to confirm: (*Command).MarkFlagRequired(name string) error marks the named flag as required.
- Evidence terms: ["MarkFlagRequired"]
- Sources:
  - https://pkg.go.dev/github.com/spf13/cobra#Command.MarkFlagRequired

### [x] docs-05 (comparison)

- Question: How do context.WithTimeout and context.WithDeadline differ in the Go standard library?
- Fact to confirm: WithDeadline takes an absolute time.Time; WithTimeout takes a duration and is equivalent to WithDeadline(parent, time.Now().Add(timeout)).
- Evidence terms: ["WithTimeout", "WithDeadline", "time.Now().Add"]
- Sources:
  - https://pkg.go.dev/context#WithTimeout

### [x] docs-06 (recent) **live**

- Question: What does the 2026-07-28 revision of the MCP specification change about sessions in the Streamable HTTP transport?
- Fact to confirm: It removes protocol-level sessions and the Mcp-Session-Id header from the Streamable HTTP transport; servers needing cross-call state use explicit server-minted handles passed as tool arguments.
- Evidence terms: ["Mcp-Session-Id", "sessions"]
- Sources:
  - https://modelcontextprotocol.io/specification/2026-07-28/changelog

### [x] docs-07 (version) **live**

- Question: Which vector store does the open-source mem0 Memory() class use by default in the Python quickstart, and where does it keep data?
- Fact to confirm: A Qdrant vector store with on-disk data at /tmp/qdrant (the default language model provider is OpenAI).
- Evidence terms: ["Qdrant", "/tmp/qdrant"]
- Sources:
  - https://docs.mem0.ai/open-source/python-quickstart

### [x] docs-08 (authoritative) **live**

- Question: Which distance metrics does Qdrant support for a vector collection?
- Fact to confirm: Cosine, Dot product, Euclidean distance (Euclid) and Manhattan distance.
- Evidence terms: ["Cosine", "Dot", "Euclid"]
- Sources:
  - https://qdrant.tech/documentation/concepts/collections/

### [x] docs-09 (version)

- Question: Which Go release added range-over-func iterators and which standard library package defines the iterator types?
- Fact to confirm: Go 1.23 added range-over-func; the iter package defines iter.Seq and iter.Seq2.
- Evidence terms: ["iter", "range"]
- Sources:
  - https://go.dev/doc/go1.23
  - https://pkg.go.dev/iter

### [x] docs-10 (comparison)

- Question: How does sync.OnceValue differ from sync.Once in the Go standard library?
- Fact to confirm: sync.Once runs a function once and returns nothing; sync.OnceValue wraps a function returning a value and returns a function that calls it once and then returns the cached value on every call.
- Evidence terms: ["OnceValue", "Once"]
- Sources:
  - https://pkg.go.dev/sync#OnceValue


## code

### [x] code-01 (authoritative)

- Question: In which file of the golang/go repository is sync.OnceValue defined?
- Fact to confirm: src/sync/oncefunc.go
- Evidence terms: ["OnceValue"]
- Sources:
  - https://github.com/golang/go/blob/master/src/sync/oncefunc.go

### [x] code-02 (authoritative)

- Question: In which file of the golang/go repository is the net/http Client type defined?
- Fact to confirm: src/net/http/client.go
- Evidence terms: ["type Client struct"]
- Sources:
  - https://github.com/golang/go/blob/master/src/net/http/client.go

### [x] code-03 (version) **live**

- Question: What is the latest tagged release of github.com/spf13/cobra?
- Fact to confirm: v1.10.2, published 2025-12-04.
- Evidence terms: ["v1.10.2"]
- Sources:
  - https://github.com/spf13/cobra/releases

### [x] code-04 (recent) **live**

- Question: What is the latest release of the qdrant/qdrant repository and when was it published?
- Fact to confirm: v1.19.2, published 2026-10-05.
- Evidence terms: ["v1.19.2"]
- Sources:
  - https://github.com/qdrant/qdrant/releases

### [x] code-05 (recent) **live**

- Question: What is the latest release of github.com/modelcontextprotocol/go-sdk and when was it published?
- Fact to confirm: v1.8.0, published 2026-09-14.
- Evidence terms: ["v1.8.0"]
- Sources:
  - https://github.com/modelcontextprotocol/go-sdk/releases

### [x] code-06 (version) **live**

- Question: What is the latest release of golangci/golangci-lint?
- Fact to confirm: v2.14.0, published 2026-09-24.
- Evidence terms: ["v2.14.0"]
- Sources:
  - https://github.com/golangci/golangci-lint/releases

### [x] code-07 (comparison) **live**

- Question: Both ncruces/go-sqlite3 and modernc.org/sqlite avoid cgo: how does each obtain a Go-callable SQLite?
- Fact to confirm: ncruces/go-sqlite3 provides Go bindings to SQLite built with wasm2go (a Wasm build of SQLite translated to Go), with no cgo; modernc.org/sqlite is a CGo-free port of the C SQLite3 library.
- Evidence terms: ["SQLite"] at item level; per source: ncruces page ["wasm2go"], modernc page ["CGo-free"]
- Result: corrected by the developer on 2026-10-09 (reference answer and per-source terms), then confirmed.
- Sources:
  - https://github.com/ncruces/go-sqlite3
  - https://pkg.go.dev/modernc.org/sqlite

### [x] code-08 (authoritative)

- Question: In which file of the golangci-lint repository is the LintersSettings type defined?
- Fact to confirm: pkg/config/linters_settings.go
- Evidence terms: ["type LintersSettings struct"]
- Sources:
  - https://github.com/golangci/golangci-lint/blob/main/pkg/config/linters_settings.go

### [x] code-09 (authoritative)

- Question: In which file of the mem0ai/mem0 repository is the Python Memory class defined?
- Fact to confirm: mem0/memory/main.py
- Evidence terms: ["class Memory"]
- Sources:
  - https://github.com/mem0ai/mem0/blob/main/mem0/memory/main.py


## papers

### [x] papers-01 (authoritative)

- Question: Which paper introduced the Transformer architecture, who is its first author and what is its arXiv identifier?
- Fact to confirm: "Attention Is All You Need" by Ashish Vaswani et al. (2017), arXiv:1706.03762.
- Evidence terms: ["Attention Is All You Need", "Vaswani"]
- Sources:
  - https://arxiv.org/abs/1706.03762

### [x] papers-02 (version) **live**

- Question: How many versions does arXiv:1706.03762 have?
- Fact to confirm: Seven versions (v1 to v7); v7 was submitted in August 2023.
- Evidence terms: ["v7"]
- Sources:
  - https://arxiv.org/abs/1706.03762

### [x] papers-03 (authoritative)

- Question: Which paper introduced retrieval-augmented generation for knowledge-intensive NLP tasks and who is its first author?
- Fact to confirm: "Retrieval-Augmented Generation for Knowledge-Intensive NLP Tasks" by Patrick Lewis et al. (2020), arXiv:2005.11401.
- Evidence terms: ["Retrieval-Augmented Generation for Knowledge-Intensive NLP Tasks", "Lewis"]
- Sources:
  - https://arxiv.org/abs/2005.11401

### [x] papers-04 (comparison)

- Question: How does dense passage retrieval (DPR) compare with BM25 on top-20 passage retrieval accuracy?
- Fact to confirm: DPR outperforms a strong Lucene-BM25 system by 9%-19% absolute in top-20 passage retrieval accuracy (arXiv:2004.04906).
- Evidence terms: ["Dense Passage Retrieval", "BM25", "9%-19%"]
- Sources:
  - https://arxiv.org/abs/2004.04906

### [x] papers-05 (authoritative)

- Question: Which paper proposed Hierarchical Navigable Small World graphs for approximate nearest neighbor search and who are its authors?
- Fact to confirm: "Efficient and robust approximate nearest neighbor search using Hierarchical Navigable Small World graphs" by Yu. A. Malkov and D. A. Yashunin, arXiv:1603.09320.
- Evidence terms: ["Hierarchical Navigable Small World", "Malkov"]
- Sources:
  - https://arxiv.org/abs/1603.09320

### [x] papers-06 (comparison)

- Question: According to "Lost in the Middle", how does the position of relevant information in a long context affect language model performance?
- Fact to confirm: Performance is highest when the relevant information is at the beginning or the end of the input context and degrades significantly when it is in the middle (Liu et al., arXiv:2307.03172).
- Evidence terms: ["Lost in the Middle", "beginning or end"]
- Sources:
  - https://arxiv.org/abs/2307.03172

### [x] papers-07 (version) **live**

- Question: How many versions does arXiv:2005.11401 (retrieval-augmented generation) have?
- Fact to confirm: Four versions (v1 to v4).
- Evidence terms: ["v4"]
- Sources:
  - https://arxiv.org/abs/2005.11401

### [x] papers-08 (recent) **live**

- Question: Which October 2026 arXiv paper presents GeoNatureAgent (GNA), and what is it a framework and benchmark for?
- Fact to confirm: arXiv:2610.09112 presents GeoNatureAgent (GNA), a framework and benchmark for pre-production evaluation of tool-using agents on geospatial and environmental tasks.
- Evidence terms: ["GeoNatureAgent", "2610.09112"]
- Sources:
  - https://arxiv.org/abs/2610.09112

### [x] papers-09 (recent) **live**

- Question: Which July 2026 arXiv paper is an empirical study of Model Context Protocol applications, and what is its identifier?
- Fact to confirm: "An Empirical Study of Model Context Protocol Applications", arXiv:2607.25635 (first submitted 2026-07-28).
- Evidence terms: ["Empirical Study of Model Context Protocol Applications", "2607.25635"]
- Sources:
  - https://arxiv.org/abs/2607.25635

### [x] papers-10 (authoritative)

- Question: Which paper introduced the ReAct approach of interleaving reasoning and acting in language models, and what is its arXiv identifier?
- Fact to confirm: "ReAct: Synergizing Reasoning and Acting in Language Models" by Shunyu Yao et al., arXiv:2210.03629 (ICLR 2023).
- Evidence terms: ["ReAct", "Synergizing Reasoning and Acting"]
- Sources:
  - https://arxiv.org/abs/2210.03629
