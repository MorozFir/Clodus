---
stage: test
bolt: supply-chain-audit-6d7e2dab
created: 2026-12-11T10:43:13Z
---

## Test Report: supply-chain

### Summary
- **Tests**: `go test ./internal/setup/` passed (existing compose and setup tests). No tests added: configuration and instruction changes, checked directly.
- **Coverage**: not measured; no source code changed.

### Test Files
- [x] `internal/setup/deploy_test.go` - existing compose assertions

### Acceptance Criteria Validation
- ✅ **Audit covers both Go modules and the workspace**: `make audit` ran govulncheck v1.11.0 in `.` and `bench/search`, then `npm audit`.
- ✅ **Non-zero exit with advisory ids**: `make audit` exit 2; GO- and GHSA ids printed.
- ✅ **Not part of the suite**: `make -n check` and both `package.json` files contain no audit step.
- ✅ **Static classification**: the skill rules applied by reading only: `.mcp.json` `clodus` (local binary) REVIEW; `deploy/compose.yaml` searxng SAFE; `bench/search/deploy/compose.yaml` four tag images HIGH, three Git build contexts REVIEW. This check was done by the author of the skill.
- ✅ **Notices header**: present after the frontmatter; inventory row added.
- ✅ **Digest pin**: `docker compose ... config -q` valid; `docker buildx imagetools inspect` of tag `2026.10.15-b00212a83` returns `sha256:ad273460b12390ab1ad9c6ea630dafed39045ab0b9096a85ca31f5246517c670`.

### Issues Found
`make audit` exits non-zero until the following are resolved (follow-up, outside this bolt).

npm, 17 advisory entries (3 critical, 1 high, 13 moderate):
- critical: `cross-spawn` (GHSA-ghv9-86vm-4v8m, GHSA-m6qr-m48x-3xhh, GHSA-w3gc-668g-rf8f), `tinypool` (GHSA-5gmw-xhrv-c9v3, GHSA-85c8-ppgw-ccpr), `vitest` (GHSA-82fw-gwwq-j7x9, via tinypool and @vitest/mocker)
- high: `vite` (GHSA-698v-4r3x-3vcv, GHSA-r825-w8mm-5pxw, GHSA-587h-7wmj-h5pm, GHSA-9jrq-w75r-8gcw, GHSA-rq7h-c2jc-7f22)
- moderate: `@vitest/mocker` (GHSA-82fw-gwwq-j7x9, GHSA-qxg6-89mg-rqv8), `glob` (GHSA-3g3m-2fjr-6pw4, GHSA-c6wh-w8c3-cv3g), `minimatch` (GHSA-g3hv-75wg-m249, GHSA-c859-jr93-m5j4), and through them `@eslint/config-array`, `eslint`, `test-exclude`, `@vitest/coverage-v8`, `typescript-eslint`, `@typescript-eslint/{eslint-plugin,parser,type-utils,typescript-estree,utils}`

Go (called code):
- root module, 8: GO-2026-7052, 7051, 7049, 7038, 6866, 6860, 6859, 6809
- `bench/search`, 6: GO-2026-7052, 7051, 7049, 7038, 6859, 6809
- fixes: Go 1.27.5 for the standard library, `golang.org/x/net` v0.64.0

### Notes
`docs/{en,ru}/research/installation.md` still describe a tag-only pin and `make audit` is not documented yet; both belong to `guards-docs-sync`.
