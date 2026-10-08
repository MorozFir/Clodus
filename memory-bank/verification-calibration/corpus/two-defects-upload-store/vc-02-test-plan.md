# Test plan: attachment-upload

```yaml aidlc-traceability
schema: aidlc-traceability/v1
criteria:
  "page-attachments#AC-1": { tests: ["src/api/attachments.test.ts::storeAttachment > stores the file under the page directory and returns its relative path"] }
  "page-attachments#AC-2": { tests: ["src/api/attachments.test.ts::storeAttachment > rejects file types that are not allowed"] }
  "page-attachments#AC-3": { tests: ["src/api/attachments.test.ts::storeAttachment > rejects files of 5 MiB or more"] }
```
