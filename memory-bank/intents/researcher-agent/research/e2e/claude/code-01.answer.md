`sync.OnceValue` is defined in **`src/sync/oncefunc.go`** in the golang/go repository. `OnceFunc` and `OnceValues` are defined in the same file.

The working directory has no Go source, so I looked it up online. I fetched the file from the `master` branch and quoted the definition from it. A code search also pointed to the same file at a pinned commit, and the docs page at pkg.go.dev has the same description text as the file. All citations passed the validator's checks. I only checked `master`, not older release branches.

```json
{
  "question": "In which file of the golang/go repository is sync.OnceValue defined?",
  "short_answer": "sync.OnceValue is defined in src/sync/oncefunc.go in the golang/go repository, alongside OnceFunc and OnceValues.",
  "created": "2026-10-16T15:45:00+03:00",
  "findings": [
    {
      "claim": "The generic function OnceValue is defined in src/sync/oncefunc.go (package sync) on the master branch of golang/go.",
      "citations": [
        {
          "url": "https://raw.githubusercontent.com/golang/go/master/src/sync/oncefunc.go",
          "retrieved_at": "2026-10-16T15:44:21.357879213+03:00",
          "quote": "func OnceValue[T any](f func() T) func() T {"
        }
      ],
      "confidence": "high"
    },
    {
      "claim": "The same file, src/sync/oncefunc.go, also defines the related functions OnceFunc and OnceValues.",
      "citations": [
        {
          "url": "https://raw.githubusercontent.com/golang/go/master/src/sync/oncefunc.go",
          "retrieved_at": "2026-10-16T15:44:21.357879213+03:00",
          "quote": "func OnceFunc(f func()) func() {"
        },
        {
          "url": "https://raw.githubusercontent.com/golang/go/master/src/sync/oncefunc.go",
          "retrieved_at": "2026-10-16T15:44:21.357879213+03:00",
          "quote": "func OnceValues[T1, T2 any](f func() (T1, T2)) func() (T1, T2) {"
        }
      ],
      "confidence": "high"
    },
    {
      "claim": "The official sync package documentation for OnceValue has the same doc comment as the definition in src/sync/oncefunc.go, which shows they describe the same function.",
      "citations": [
        {
          "url": "https://pkg.go.dev/sync#OnceValue",
          "retrieved_at": "2026-10-16T15:44:24.740157972+03:00",
          "quote": "OnceValue returns a function that invokes f only once and returns the value\nreturned by f. The returned function may be called concurrently."
        }
      ],
      "confidence": "high"
    }
  ],
  "gaps": [
    "The file was checked only on the master branch (fetched 2026-10-16). Its location in earlier release branches was not checked separately."
  ],
  "contradictions": [],
  "providers": ["github-search", "raw.githubusercontent.com", "pkg.go.dev"],
  "estimated_cost": { "amount": 0, "currency": "USD" }
}
```
