---
stage: implement
bolt: specsmd-vendoring-pristine-import
created: 2026-10-05T14:15:39Z
---

## Implementation Walkthrough: specsmd-vendoring

### Summary

The upstream AI-DLC flow at `v0.1.74` was copied unchanged into `vendor/specsmd/aidlc/`, protected from byte
normalization by `.gitattributes`, and described by a provenance manifest generated from the committed copy. The
acceptance check was written and observed failing (12 of 12 failed before the import) before any content was added.

### Structure Overview

`vendor/specsmd/` holds the pristine tree (`aidlc/`, 66 files) next to `UPSTREAM.yaml`. The manifest carries upstream
pin data, the per-file inventory, mapping rules, an empty patch list, overlay globs, installed-manifest data and
runtime requirements, exactly as specified in design 3.2.

### Completed Work

- [x] `vendor/specsmd/aidlc/**` - pristine copy of upstream `src/flows/aidlc`, 66 files, tree id `f668567c50ee8a072de711bc4b239e97fcb359df`
- [x] `.gitattributes` - `vendor/specsmd/** -text`, bytes and line endings preserved
- [x] `vendor/specsmd/UPSTREAM.yaml` - provenance manifest, `specsmd-vendor/v1`
- [x] `memory-bank/bolts/specsmd-vendoring-pristine-import/verify-pristine-import.sh` - acceptance check for both stories (bolt-local; the bolt owns no `src/`)

### Reproducible Commands

- Sources: `git clone --depth 1 --branch v0.1.74 https://github.com/fabriqaai/specs.md.git` and `npm pack specsmd@0.1.74`.
- Source verification: `git rev-parse HEAD` is `3a96c74...`, `git rev-parse HEAD:src/flows/aidlc` is `f668567...`,
  `sha1sum specsmd-0.1.74.tgz` equals `eae47a4c...`, `npm view specsmd@0.1.74 gitHead` equals the commit,
  `diff -r package/flows/aidlc src/flows/aidlc` reports no differences.
- Import: `cp -a <clone>/src/flows/aidlc vendor/specsmd/aidlc` (modes preserved; all 66 files are mode 100644).
- Manifest hashes: iterate `git ls-files -s -- vendor/specsmd/aidlc`, take the mode from the index entry and
  `sha256sum <file>`, output sorted with `LC_ALL=C sort`. Tree id: `git rev-parse HEAD:vendor/specsmd/aidlc`.
- Check: `NODE_PATH=<dir with js-yaml> bash memory-bank/bolts/specsmd-vendoring-pristine-import/verify-pristine-import.sh`.

### Key Decisions

- **Check script inside the bolt folder**: the bolt owns only vendor paths and `.gitattributes`; a shell script keeps the
  check outside shared toolchain paths and needs no new dependency besides an existing `js-yaml` for YAML parsing.
- **Manifest values written literally from design 3.2**: mapping and overlay are data copied verbatim; only
  `fetched_at` and the file inventory are generated.
- **Quoted file keys** in `pristine.files`, so future names with unusual characters stay valid YAML.

### Deviations from Plan

None.

### Dependencies Added

None in the repository. The check uses `js-yaml` resolved from an external `NODE_PATH`.

### Developer Notes

No upstream file has the executable bit. The `fetched_at` value is the generation time of the manifest, not the
upstream commit time.
