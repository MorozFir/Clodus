---
bolt: attachment-upload
stage: plan
---

# Plan: attachment-upload

## Criteria

- `page-attachments#AC-1`: storage path and returned relative path.
- `page-attachments#AC-2`: extension allowlist.
- `page-attachments#AC-3`: size limit of 5 MiB.

## Approach

`storeAttachment` in `src/api/attachments.ts`, called by the multipart handler with the client file name.

## Security surface

`fileName` and the bytes come from the multipart upload of an authenticated user.
