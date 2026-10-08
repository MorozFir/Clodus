# Test plan: space-archive-export

```yaml aidlc-traceability
schema: aidlc-traceability/v1
criteria:
  "export-space-archive#AC-1": { tests: ["internal/export/archive_test.go::TestArchive_WritesSpaceArchive"] }
  "export-space-archive#AC-2": { tests: ["internal/export/archive_test.go::TestArchive_UnknownSpace"] }
```
