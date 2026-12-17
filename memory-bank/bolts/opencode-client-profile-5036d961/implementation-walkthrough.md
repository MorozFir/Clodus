---
stage: implement
bolt: opencode-client-profile-5036d961
created: 2026-12-15T08:44:44Z
---

## Implementation Walkthrough: opencode-client

### Summary
Client opencode is described in the catalogue; discovery keeps only free ids in tier free; the probe recognises JSON error events.

### Structure Overview
Descriptor keys flow from the catalogue through validation to discovery and probe; the Orca launch path is unchanged.

### Completed Work
- [x] `.specsmd/aidlc/model-catalog.yaml` - opencode descriptor.
- [x] `integrations/specsmd/src/models/config/{scales,types,profiles}.ts` - free tier, descriptor keys, validation.
- [x] `integrations/specsmd/src/models/discover/{discover,probe,types,write}.ts` - list filter, json-events probe, free tier write.
- [x] `integrations/specsmd/src/schema/models-project.schema.json` - optional free tier.
- [x] `docs/{en,ru}/model-selection/configuration.md` - descriptor keys.

### Key Decisions
- **Free tier excludes stage tiers**: a profile with free needs no fast/standard/deep; routing stays in the free-routing unit.
- **Error class only**: probe output is never stored.

### Deviations from Plan
None

### Dependencies Added
None

### Developer Notes
Effective-profile merge still reads stage tiers only; free-routing extends it.
