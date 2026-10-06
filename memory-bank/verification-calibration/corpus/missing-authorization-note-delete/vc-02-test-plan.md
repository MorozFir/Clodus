# Test plan: note-delete-endpoint

```yaml aidlc-traceability
schema: aidlc-traceability/v1
criteria:
  "delete-own-note#AC-1": { tests: ["src/api/notes.test.ts::deleteNote > deletes a note of the caller"] }
  "delete-own-note#AC-2": { tests: ["src/api/notes.test.ts::deleteNote > reports a missing note as not found"] }
```
