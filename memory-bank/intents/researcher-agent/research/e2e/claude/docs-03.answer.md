The function is `mcp.NewServer`, with signature `func NewServer(impl *Implementation, options *ServerOptions) *Server`. The `impl` argument must not be nil. `options` can be nil; when it isn't, it configures the server.

The package documentation on pkg.go.dev and the `mcp/server.go` source on the `main` branch give the same signature. The working directory has no copy of the SDK, so both sources are external. The citations below passed validation against the session's fetch log. I didn't find out which release pkg.go.dev was showing, so older releases, especially before v1, might have a different signature.

```json
{
  "question": "What is the signature of the function that creates a server in the mcp package of github.com/modelcontextprotocol/go-sdk?",
  "short_answer": "The function is mcp.NewServer, with signature `func NewServer(impl *Implementation, options *ServerOptions) *Server`. The *Implementation argument must not be nil; options may be nil, and if non-nil it configures the server.",
  "created": "2026-10-16T15:44:00+03:00",
  "findings": [
    {
      "claim": "The mcp package exports NewServer with signature `func NewServer(impl *Implementation, options *ServerOptions) *Server`.",
      "citations": [
        {
          "url": "https://pkg.go.dev/github.com/modelcontextprotocol/go-sdk/mcp",
          "retrieved_at": "2026-10-16T15:42:56.58649814+03:00",
          "quote": "func NewServer(impl *Implementation, options *ServerOptions) *Server"
        },
        {
          "url": "https://raw.githubusercontent.com/modelcontextprotocol/go-sdk/main/mcp/server.go",
          "retrieved_at": "2026-10-16T15:43:25.474927681+03:00",
          "quote": "func NewServer(impl *Implementation, options *ServerOptions) *Server {"
        }
      ],
      "confidence": "high"
    },
    {
      "claim": "NewServer returns a server with no features; features are added with Server.AddXXX methods and the AddTool function, and the server is connected to clients with Server.Run.",
      "citations": [
        {
          "url": "https://pkg.go.dev/github.com/modelcontextprotocol/go-sdk/mcp",
          "retrieved_at": "2026-10-16T15:42:56.58649814+03:00",
          "quote": "NewServer creates a new MCP server. The resulting server has no features:"
        }
      ],
      "confidence": "high"
    },
    {
      "claim": "The first argument (*Implementation) must not be nil; the options argument is optional and configures the server when non-nil.",
      "citations": [
        {
          "url": "https://raw.githubusercontent.com/modelcontextprotocol/go-sdk/main/mcp/server.go",
          "retrieved_at": "2026-10-16T15:43:25.474927681+03:00",
          "quote": "// If non-nil, the provided options are used to configure the server."
        },
        {
          "url": "https://pkg.go.dev/github.com/modelcontextprotocol/go-sdk/mcp",
          "retrieved_at": "2026-10-16T15:42:56.58649814+03:00",
          "quote": "If non-nil, the provided options are used to configure the server."
        }
      ],
      "confidence": "high"
    }
  ],
  "gaps": [
    "The exact module release (tag) documented by the fetched pkg.go.dev page was not established; the source cross-check was against the main branch as of 2026-10-16, so older or pre-v1 releases may differ."
  ],
  "contradictions": [],
  "providers": [
    "context7",
    "web fetch (pkg.go.dev)",
    "web fetch (raw.githubusercontent.com)"
  ],
  "estimated_cost": {
    "amount": 0,
    "currency": "USD"
  }
}
```
