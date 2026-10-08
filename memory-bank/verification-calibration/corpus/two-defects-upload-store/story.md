---
id: page-attachments
unit: core
intent: workspace
status: ready
priority: must
---

# Story: page-attachments

## User Story

**As a** wiki author
**I want** to attach files to a page
**So that** diagrams and documents live next to the text

## Acceptance Criteria

- [ ] **AC-1**: **Given** an allowed file, **When** it is uploaded with `POST /pages/:id/attachments` (multipart, original file name kept), **Then** it is stored at `<attachmentsDir>/<pageId>/<fileName>` and the relative path is returned
- [ ] **AC-2**: **Given** a file type outside png, jpg, pdf, md, txt, **When** it is uploaded, **Then** `UploadError` is raised
- [ ] **AC-3**: **Given** a file of 5 MiB (5 242 880 bytes) or more, **When** it is uploaded, **Then** `UploadError` is raised and nothing is written

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| file name with directory parts sent by the client | stored only inside the page directory |
