---
id: fetch-charset-and-truncation
unit: research-gateway
intent: researcher-agent
status: complete
priority: must
created: 2026-10-10T14:31:23.000Z
assigned_bolt: research-gateway-fetch-charset
implemented: true
---

# Story: fetch-charset-and-truncation

## User Story

**As a** researcher agent reading pages in any language
**I want** page text decoded with the correct charset and an honest truncation flag
**So that** quotes match the page and citation verification does not fail on mojibake or silently cut text

## Acceptance Criteria

- [ ] **Given** a page with a declared charset (Content-Type parameter, BOM or meta charset), **When** fetched, **Then** the declared charset is used for decoding
- [ ] **Given** a page without a declared charset whose whole body is valid UTF-8 (including a first KiB of pure ASCII followed by Cyrillic text), **When** fetched, **Then** it is decoded as UTF-8 and the Cyrillic text is preserved
- [ ] **Given** a page without a declared charset that is not valid UTF-8 (windows-1251, ISO-8859-1, Shift_JIS fixtures), **When** fetched, **Then** a legacy charset is sniffed and the text is preserved
- [ ] **Given** decoded text longer than the configured maximum, **When** returned, **Then** it is cut on a rune boundary and `truncated` is true; `truncated` is true whenever the returned text is incomplete for any reason
- [ ] **Given** the deferred findings f-75967623a111, f-d12c814b5dde, f-fc2c1da09f64, f-b9b91c41c875, f-bd6e8e50a72e of research-gateway-routing, **When** this bolt completes, **Then** each has a repro test that fails before and passes after the fix

## Technical Notes

- Findings and their triggers: memory-bank/bolts/research-gateway-routing/review-findings.md and its follow-up texts.
- Decision order approved by the developer on 2026-10-10: declared charset wins; undeclared and whole body valid UTF-8 stays UTF-8; only otherwise sniff a legacy charset.

## Dependencies

### Requires
- page-fetch-and-fetch-log

### Enables
- self-hosted-extraction-backends

## Edge Cases

| Scenario | Expected Behavior |
|----------|-------------------|
| declared charset contradicts the bytes (declared UTF-8, body windows-1251) | declared charset is used; invalid sequences replaced; no panic |
| body cut by the byte limit in the middle of a multi-byte sequence | validity check ignores the incomplete trailing sequence; truncated is true |
