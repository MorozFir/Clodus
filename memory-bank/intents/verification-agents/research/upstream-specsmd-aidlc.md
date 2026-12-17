# R1 — Upstream specs.md and AI-DLC: deep study

Research report for intent `verification-agents`. Read-only study, no repository files changed except this report.

## 0. Baseline and key findings

### Pinned references

| Item | Value | Source |
|---|---|---|
| Upstream repo | `https://github.com/fabriqaai/specs.md` (npm `repository.url` of package `specsmd`) | `npm view specsmd repository`; https://www.npmjs.com/package/specsmd |
| npm `latest` | `0.1.74`, published 2026-06-07T19:29:54Z; npm `dev` tag `0.0.0-dev.90` | `npm view specsmd dist-tags time` |
| npm `gitHead` of 0.1.74 | `3a96c7402e3e53803f6e9548fd6cc6f6c41bfdc6` = tag `v0.1.74` ("chore(npm): bump version to 0.1.74 [skip ci]") | `npm view specsmd@0.1.74 gitHead`; https://github.com/fabriqaai/specs.md/tree/v0.1.74 |
| npm tarball 0.1.74 | shasum `eae47a4c616d25b360dce8915521148a67ff5925`, 209 entries, 66 under `flows/aidlc/` | `npm pack specsmd@0.1.74` |
| Upstream `main` HEAD at study time | `c9c2ba8e80b809787d80a202ee394e1c5847dddf` (2026-07-27, "Merge pull request #84 …"), 13 commits after v0.1.74, docs/vscode only | https://github.com/fabriqaai/specs.md/commits/main |
| Upstream `main-v2` HEAD | `3c08290b5ba37f45801a9a3511a648404f1280f8` (2026-09-09), 53 commits ahead of `main`, unreleased rewrite | https://github.com/fabriqaai/specs.md/tree/main-v2 |
| AI-DLC flow tree `src/flows/aidlc` | git tree `f668567c50ee8a072de711bc4b239e97fcb359df` — identical at `v0.1.74`, `main` HEAD and `main-v2` HEAD | `git rev-parse <ref>:src/flows/aidlc` |
| Last commit touching `src/flows/aidlc` | `d234d62` 2026-01-24 "fix: rename AI-DLC scripts to .cjs for ES module compatibility"; first released in tag `v0.1.15` | `git log -- src/flows/aidlc` |
| `git subtree split --prefix=src/flows/aidlc v0.1.74` | `965ec2abef236293075cb948949a63cb204dc1c6` (git 2.47.3, deterministic) | local run |
| Clone location used | `/tmp/claude-1000/-home-morozfir-orca-workspaces-Clodus-feature-add-verefication-agents/c16ebf63-f4d2-436d-aad3-9e679d57eefa/scratchpad/specsmd` (session scratchpad; the path named in the brief belongs to another session) | — |

### Key findings (impacting design of the verification loop)

1. **Local install == upstream v0.1.74 byte-for-byte**, except `.specsmd/aidlc/memory-bank.yaml` (symbolic-id edit). The npm tarball `flows/aidlc/` is byte-identical to git `v0.1.74:src/flows/aidlc/`. Upstream v1 AI-DLC content is **frozen since 2026-01-24**; all later upstream activity is in installer/dashboard/vscode/docs (`main`) and in an unreleased skills/plugin rewrite (`main-v2`).
2. **Upstream `main-v2` already contains a near-equivalent of the requested mechanism** in the *new unified* `specsmd` plugin (not in the AI-DLC plugin): recipe `autonomous` with a `review` stage carrying `loop: {max_rounds: 2, reviewers: 1, fresh_context: true, terminates_on: gates}`, a read-only `bolt-review` skill, a forward-only findings ledger `review-findings.md` (`OPEN → FIXED | REFUTED | ACCEPTED`), test-first + coverage floor in `bolt-execute`. Paths in §5.6. Strong prior art to borrow, but it targets `docs/specsmd/`, not `memory-bank/`.
3. **Today AI-DLC writes tests after code**: DDD bolt stage 5 `Test` follows stage 4 `Implement`; simple bolt stage 3 `Test` follows stage 2 `Implement`. No verifier/reviewer stage exists; the only quality gate is a human checkpoint after each stage.
4. **The bolt-type mechanism is the clean extension point**: `bolt-start` reads stages, activities, constraints and checkpoints from `.specsmd/aidlc/templates/construction/bolt-types/{type}.md` selected by bolt frontmatter `type`. A new file there (e.g. `tdd-verified-construction-bolt.md`) adds a bolt type without editing upstream files; re-install keeps it (fs-extra `copy` does not delete extra files), uninstall deletes it (`fs.remove('.specsmd')`).
5. **The local symbolic-id change is incomplete**: 24 other installed files still instruct `{NNN}/{UUU}/{SSS}/{BBB}` numbering (74 occurrences); `scripts/artifact-validator.cjs` hard-fails every non-`^\d{3}-` folder; upstream dashboard (`src/lib/dashboard/aidlc/parser.js`) and VS Code extension (`vs-code-extension/src/parser/artifactParser.ts`) skip intent folders not matching `^(\d{3})-(.+)$`. `bolt-complete.cjs` works with symbolic ids (exact dir name when id contains `-`).
6. **Installed scripts do not run in this repo**: they `require('fs-extra')` and `require('js-yaml')`; with no `package.json`/`node_modules` here, `node .specsmd/aidlc/scripts/artifact-validator.cjs` fails with `Error: Cannot find module 'fs-extra'` (reproduced on a scratch copy). `bolt-start` Step 10 makes `bolt-complete.cjs` a hard gate, so bolt completion currently cannot succeed as written.
7. **Installed Claude command/agent files have stale paths**: `.claude/commands/specsmd-{construction,inception,operations}-agent.md` point to `src/flows/aidlc/agents/*.md` (upstream repo path, absent here), to `.specsmd/skills/...` (missing `aidlc/`), and to `.specsmd/bolt-types/{type}.md` (wrong). `.claude/agents/specsmd-*.md` are copies of the command files and lack the `name` frontmatter field that Claude Code requires for subagents (https://code.claude.com/docs/en/sub-agents, "Frontmatter reference": `name` Required). The `.specsmd/aidlc/agents/*.md` files themselves use correct paths.

---

## 1. Upstream repository layout

Repository root at `v0.1.74` (`3a96c74`), https://github.com/fabriqaai/specs.md/tree/v0.1.74:

| Path | Role | AI-DLC-exclusive? |
|---|---|---|
| `src/flows/aidlc/` | **AI-DLC flow payload** (66 files) | **yes — the only AI-DLC-exclusive directory** |
| `src/flows/fire/`, `src/flows/simple/`, `src/flows/ideation/` | other flows | no |
| `src/bin/cli.js` | CLI (`install`, `uninstall`, `dashboard`, `dashboard-cli`) | no (shared) |
| `src/lib/installer.js`, `src/lib/InstallerFactory.js`, `src/lib/installers/*.js`, `src/lib/constants.js` | installer + 11 per-tool adapters | no (shared) |
| `src/lib/dashboard/{aidlc,fire,simple}/`, `tui/`, `web/` | terminal/web dashboard; `dashboard/aidlc/parser.js` is AI-DLC-specific reader | reader only |
| `src/lib/analytics/` | Mixpanel telemetry (opt-out `SPECSMD_TELEMETRY_DISABLED=1`, `DO_NOT_TRACK=1`, auto-off in CI) | no |
| `src/lib/markdown-validator.ts`, `yaml-validator.ts`, `src/__tests__/` | upstream test/validation of flow files | no |
| `src/package.json` | npm package `specsmd` (`files: bin/ flows/ lib/ scripts/ README.md`, deps `fs-extra`, `js-yaml`, …, `node >=20`) | no |
| `vs-code-extension/` | VS Code extension (v0.0.58); `src/parser/boltTypeParser.ts`, `artifactParser.ts` read AI-DLC memory-bank | reader only |
| `docs.specs.md/` | Mintlify docs site; AI-DLC pages: `aidlc/overview.mdx`, `agents/*.mdx`, `core-concepts/{bolts,intents,units,memory-bank,standards}.mdx`, `methodology/` | docs |
| `memory-bank/`, `.specsmd/`, `.claude/` | upstream dogfooding of its own flow | no |
| `.github/workflows/` | CI / npm publish | no |

`src/flows/aidlc/` contents (exact, 66 files):

```text
README.md  quick-start.md  memory-bank.yaml  context-config.yaml
agents/{master,inception,construction,operations}-agent.md          # personas (installed to .specsmd/aidlc/agents)
commands/{master,inception,construction,operations}-agent.md        # slash-command wrappers (installed to tool dirs)
scripts/{artifact-validator,bolt-complete,status-integrity}.cjs
skills/master/{analyze-context,answer-question,explain-flow,project-init,route-request}.md
skills/inception/{bolt-plan,context,intent-create,intent-list,navigator,requirements,review,story-create,units,vibe-to-spec}.md
skills/construction/{bolt-list,bolt-replan,bolt-start,bolt-status,navigator,prototype-apply}.md
skills/operations/{build,deploy,monitor,navigator,verify}.md
templates/construction/{bolt-template,construction-log-template}.md
templates/construction/bolt-types/{ddd-construction-bolt,simple-construction-bolt,spike-bolt}.md
templates/construction/bolt-types/ddd-construction-bolt/{adr-template,ddd-01-domain-model-template,ddd-02-technical-design-template,ddd-03-test-report-template}.md
templates/construction/standards/{coding-standards,system-architecture,tech-stack}.md
templates/inception/{inception-log,requirements,stories,story,system-context,unit-brief,units}-template.md
templates/inception/project/README.md
templates/standards/{catalog.yaml,coding-standards.guide.md,data-stack.guide.md,decision-index-template.md,tech-stack.guide.md}
```

Upstream branches of note (https://github.com/fabriqaai/specs.md/branches): `main` (v1, default), `dev` (== `main` for flows), `main-v2` (unified rewrite, skills/plugins; adds `plugins/specsmd-aidlc/` = AI-DLC repackaged as Agent Skills with the same content, plus the new `plugins/specsmd/` unified flow), `execute-plan/2040fa95-pr-*` (stacked PRs that built `main-v2`, incl. `pr-1-evals-and-verifiers`), `wip/evals-rewrite`, `specsmd-skills`. `main-v2/plugins/README.md` states: "The npm installer is the v1 channel. It is unchanged and does not install the unified flow." and "The unified flow is marketplace-only. There is no v2 npm CLI."

---

## 2. Installer: how upstream sources map into `.specsmd/` and `.claude/`

Entry: `npx specsmd install` → `src/bin/cli.js` → `src/lib/installer.js:install()` (interactive `prompts`: tool multiselect, flow select; **no non-interactive flags**). Flow key → dir via `src/lib/constants.js:FLOWS` (`aidlc → flows/aidlc`).

`installFlow(flowKey, toolKeys)` (`src/lib/installer.js:204-294`):

1. For each selected tool: `InstallerFactory.getInstaller(key).installCommands(flowPath, {})`.
2. `fs.copy` of `agents/`, `skills/`, `templates/`, `scripts/` (and legacy `agent-capabilities/`, `bolt-types/`, `shared/` if present), plus `memory-bank.yaml`, `context-config.yaml`, `quick-start.md`, `README.md`, `constitution.md` (if present) → `.specsmd/aidlc/…`. **`commands/` is not copied** into `.specsmd/`.
3. Writes `.specsmd/manifest.yaml` = `{flow, version (from package.json), installed_at, tools}`. Local: `flow: aidlc, version: 0.1.74, installed_at: '2026-10-05T11:43:53.632Z', tools: [claude]`.
4. Does **not** create `memory-bank/` (created by `project-init` skill; init detected via `memory-bank/standards/`).

Copy semantics: fs-extra `copy` default `overwrite: true` (https://github.com/jprichardson/node-fs-extra/blob/master/docs/copy.md — "overwrite existing file or directory, default is true") and it only adds/overwrites; files absent in source stay. No backup, no merge, no checksum/manifest of installed files.

Uninstall/rollback (`installer.js:296-400`): removes `specsmd-*` files from each tool's `commandsDir` only (not `.claude/agents/`), then `fs.remove('.specsmd')` (deletes any local additions inside `.specsmd/`), optionally `memory-bank/`.

Per-tool adapters (`src/lib/installers/*.js`; base `ToolInstaller.installCommands` copies `flows/<flow>/commands/*.md` → `<commandsDir>/specsmd-<file>.md`, optional `transformContent`):

| Tool key | Target | Transformation |
|---|---|---|
| `claude` | `.claude/commands/specsmd-*.md` **and** `.claude/agents/specsmd-*.md` (same source: `commands/`) | none |
| `cursor` | `.cursor/commands/specsmd-*.md` | none |
| `copilot` | `.github/prompts/specsmd-*.prompt.md` + `.github/agents/specsmd-*.agent.md` | rename |
| `antigravity` | `.agent/workflows/` | none |
| `windsurf` | `.windsurf/workflows/` | none |
| `cline` | `.clinerules/` | none |
| `roo` | `.roo/commands/` | none |
| `kiro` | `.kiro/steering/` + symlink `.kiro/specs → ../<specsPath>` | none |
| `gemini` | `.gemini/commands/specsmd-*.toml` | wraps body into TOML `prompt` |
| `codex` | `.codex/skills/specsmd-*/SKILL.md` | adds Codex skill frontmatter |
| `opencode` | `.opencode/command/` | injects `agent: build` into frontmatter |

Local mapping verified: `.claude/commands/specsmd-X.md` == `.claude/agents/specsmd-X.md` == upstream `src/flows/aidlc/commands/X.md` for all four agents; `.specsmd/aidlc/**` == upstream `src/flows/aidlc/**` minus `commands/`.

---

## 3. Diff: upstream 0.1.74 / latest vs local install

| Comparison | Result |
|---|---|
| upstream `v0.1.74:src/flows/aidlc` vs `main` HEAD vs `main-v2` HEAD | identical tree `f668567c…` — **0.1.74 is "latest" for AI-DLC v1** |
| npm tarball `specsmd-0.1.74.tgz:package/flows/aidlc` vs git `v0.1.74` | identical (`diff -rq` clean) |
| local `.specsmd/aidlc/` vs upstream `src/flows/aidlc/` | only differences: upstream has `commands/` (expected, installed elsewhere); `memory-bank.yaml` differs |
| local `.claude/{commands,agents}/specsmd-*.md` vs upstream `commands/*.md` | identical |

Local modification, `.specsmd/aidlc/memory-bank.yaml` `naming:` block (upstream → local):

```text
intents.format   "{NNN}-{intent-name}"   → "{intent-slug}"            (example rag-indexing)
units.format     "{UUU}-{unit-name}"     → "{unit-slug}"              (example indexer-core)
stories.format   "{SSS}-{title-slug}.md" → "{story-slug}.md"          (example chunk-markdown-files.md)
bolts.format     "{BBB}-{unit-name}/"    → "{unit-slug}-{bolt-slug}/" (example indexer-core-chunking/)
+ comment "# Symbolic ids only (no ordinal prefixes); see CLAUDE.md section 4"
```

Unmodified files that still contradict the local naming (numeric `{NNN}/{UUU}/{SSS}/{BBB}` or "3-digit"), 74 occurrences in 24 files: `quick-start.md`, `scripts/artifact-validator.cjs` (regex `^\d{3}-.+$` for intent/unit/story/bolt, severity `error`), `scripts/bolt-complete.cjs` (comments only), `skills/construction/{bolt-replan,bolt-start,bolt-status}.md`, `skills/inception/{bolt-plan,intent-create,review,story-create,units}.md` (`bolt-plan.md:199-208` mandates a GLOBAL `{BBB}` 3-digit prefix), `skills/operations/monitor.md`, `templates/construction/{bolt-template,construction-log-template}.md`, the three `ddd-0*-template.md`, all `templates/inception/*-template.md`. Additional upstream inconsistencies independent of the local change: `agents/inception-agent.md` lists bolt path `memory-bank/bolts/bolt-{unit}-{N}/bolt.md`; `bolt-template.md` frontmatter shows `id: bolt-{unit}-{sequence}` while its validation table says `{BBB}-{unit-name}`; `agents/operations-agent.md` references non-existent `skills/operations/menu.md` and `rollback.md`; `bolt-complete.cjs:593` reads `process.argv['--last-stage']` (array indexed by string → always `null`, so `--last-stage` is ignored); `updateUnitStatus` matches bolts by `frontmatter.unit` only (not intent) — collisions if two intents reuse a unit slug, which the local "unique within intent" rule allows.

Readers that break on symbolic ids (upstream code, not installed here but relevant if the dashboard/extension is used): `src/lib/dashboard/aidlc/parser.js:136` (`parseIntentFolderName`, intent skipped with warning "does not match expected format NNN-name"), `vs-code-extension/src/parser/artifactParser.ts:101-119` (intent/story parse returns `null`).

---

## 4. How AI-DLC works (v1, as installed)

### 4.1 Phases and agents

| Phase | Agent (persona file) | Command | Skills | Checkpoints |
|---|---|---|---|---|
| — (orchestration) | Master `.specsmd/aidlc/agents/master-agent.md` | `/specsmd-master-agent` | `project-init`, `analyze-context`, `route-request`, `explain-flow`, `answer-question` | init conversation |
| Inception | `agents/inception-agent.md` | `/specsmd-inception-agent` | `navigator`(menu), `intent-create`, `intent-list`, `requirements`, `context`, `units`, `story-create`, `bolt-plan`, `review`, `vibe-to-spec` | 4 (below) |
| Construction | `agents/construction-agent.md` | `/specsmd-construction-agent --unit=… [--bolt-id=…]` | `bolt-list`, `bolt-start`, `bolt-status`, `bolt-replan`, `navigator`, `prototype-apply` | defined per bolt type |
| Operations | `agents/operations-agent.md` | `/specsmd-operations-agent --unit=…` | `build`, `deploy`, `verify`, `monitor`, `navigator` | 4: build approval, staging deploy, production deploy, monitoring setup |

Mechanics: every component is Markdown instructions; there is no runtime. The command file tells the model to "read and adopt the persona" from the agent file; the agent maps sub-commands to skill files; skills reference templates and schema paths. Master: if `memory-bank/standards/` missing → `explain-flow` then `project-init` (guided creation of `standards/*.md` from `templates/standards/catalog.yaml` + `*.guide.md`, writes `memory-bank/project.yaml`); else `analyze-context` (infers state from memory-bank artifacts) → `route-request`.

### 4.2 Memory-bank schema (`.specsmd/aidlc/memory-bank.yaml`)

```text
memory-bank/
  project.yaml                                 # project_type, initialized_at (project-init)
  standards/{tech-stack,coding-standards,system-architecture,data-stack,...}.md, decision-index.md
  story-index.md                               # mode: single-file
  intents/{intent}/
    requirements.md   system-context.md   units.md   inception-log.md
    units/{unit}/unit-brief.md   construction-log.md   stories/{story}.md
  bolts/{bolt-id}/bolt.md + stage artifacts
  operations/
```

`schema.ownership`: inception → intents, units, stories, story-index, bolts; construction → units, bolts, decision-index; operations → operations. `conventions.timestamps`: `YYYY-MM-DDTHH:MM:SSZ`. `context-config.yaml` defines per-agent context: construction requires `standards/tech-stack.md`, `standards/coding-standards.md` (critical, warn if missing), optional `system-architecture.md`, `api-conventions.md`, `ux-guide.md`; inception optionally `project.yaml`, `tech-stack.md`; operations optional `system-architecture.md`, `operations/deployment-config.md`.

### 4.3 Artifacts: intent → unit → story → bolt

- **Intent**: feature/capability; folder with `requirements.md` (frontmatter `intent, phase, status: draft|in-progress|complete`), FR/NFR.
- **Unit**: independently deployable slice (`units.md` + `units/{unit}/unit-brief.md`, frontmatter `unit, intent, phase, status`, optional `unit_type`, `default_bolt_type`). Unit types per `catalog.yaml:project_types.{type}.unit_structure` (backend → `ddd-construction-bolt`, frontend/cli → `simple-construction-bolt`).
- **Story**: `stories/{story}.md` (frontmatter `status: draft|ready|…|complete`, `implemented`), sections User Story, **Acceptance Criteria**, Technical Notes, Dependencies, **Edge Cases**, Out of Scope — the natural input for test-first and for verifiers.
- **Bolt**: execution session over ≤5-6 stories of one unit, `memory-bank/bolts/{bolt-id}/bolt.md`. Required frontmatter: `id, unit, intent, type, status (planned|in-progress|complete|blocked), stories[], created, requires_bolts[], enables_bolts[], complexity{avg_complexity, avg_uncertainty, max_dependencies, testing_scope}`; runtime: `started, completed, current_stage, stages_completed[{name, completed, artifact}]`, `requires_units`, `blocks`. Ordering is expressed by `requires_bolts/enables_bolts` (`bolt-plan` §5, `bolt-replan` append/split/reorder).

### 4.4 Inception flow and human validation points

`agents/inception-agent.md` "Inception Workflow (4 Checkpoints)": CP1 clarifying questions (`requirements`) → CP2 requirements approval (`requirements`) → auto-continue `context → units → stories → bolt-plan → review` without prompts → CP3 artifacts review (`review`) → CP4 ready for construction (`review`). `bolt-plan` assigns bolt type: unit-brief `default_bolt_type`, else `frontend|cli → simple`, `backend|unspecified → ddd`; story with Uncertainty=3 → spike bolt first.

### 4.5 Bolt types, stages, checkpoints

| Type (file) | Stages (heading `### Stage N: …`) | Artifacts | Constraints | Checkpoint |
|---|---|---|---|---|
| `ddd-construction-bolt` v2.0.0 (`templates/construction/bolt-types/ddd-construction-bolt.md`) | 1 Domain Model → 2 Technical Design → 3 ADR Analysis (Optional) → 4 Implement → 5 Test | `ddd-01-domain-model.md`, `ddd-02-technical-design.md`, `adr-{n}-{slug}.md` (+ `standards/decision-index.md`), source code, tests + `ddd-03-test-report.md` | stages 1-2: "FORBIDDEN: Reading, analyzing, or modifying ANY source code files"; stage 5 targets coverage > 80%, unit/integration/security/performance tests | ⛔ HUMAN after every stage; "NEVER auto-advance" |
| `simple-construction-bolt` v1.0.0 | 1 Plan → 2 Implement → 3 Test | `implementation-plan.md`, code + `implementation-walkthrough.md` (no code inside), tests + `test-walkthrough.md` | — | ⛔ HUMAN after every stage |
| `spike-bolt` | 1 explore → 2 document | `spike-exploration.md`, `spike-report.md` | time-boxed, no production code | ⛔ HUMAN after each stage |

DDD extra: "Prior Decision Lookup" — before any stage scan `memory-bank/standards/decision-index.md` "Read when" fields and load matching ADRs; stages 4-5 load every file in the bolt folder.

### 4.6 How a bolt stage advances (`skills/construction/bolt-start.md`)

1. Load `bolt.md` (path from `schema.bolts`), verify not complete.
2. **Load bolt type definition** `.specsmd/aidlc/templates/construction/bolt-types/{type}.md` completely ("The bolt type IS the execution plan").
3. Load `unit-brief.md`; load construction context from `context-config.yaml`.
4. State: `planned` → start first stage; `in-progress` → resume `current_stage`; `blocked` → ask.
5. On start, **before any work**: frontmatter `status: in-progress`, `started`, `current_stage: <first>`; append to `{unit}/construction-log.md`.
6. Execute stage activities, produce outputs per type template.
7. Checkpoint per type: present summary, "1 - Approve and continue / 2 - Need changes", wait.
8. After each stage: append `stages_completed[{name, completed, artifact}]`, set `current_stage` to next; log `stage-complete`.
9. Final stage (8b re-read guard) → **Step 10 HARD GATE**: run `node .specsmd/aidlc/scripts/bolt-complete.cjs {bolt-id}` and show output.

There is no stage engine: advancement is the model editing frontmatter after human approval.

### 4.7 Scripts

| Script | Invoked by | Behavior |
|---|---|---|
| `bolt-complete.cjs <bolt-id> [--last-stage s]` | `bolt-start` Step 10 (mandatory) | bolt → `complete`, `completed`, `current_stage: null`; every story in `stories[]` → `status: complete, implemented: true` (finds story by direct path, `*-{unit}` dir, prefix fuzzy match); unit-brief → `complete` if all bolts with same `unit` complete; intent (`requirements.md`) → `complete` if all units complete. Exit 1 on error. |
| `artifact-validator.cjs [--json] [--fix]` | no skill references it (manual) | naming regex (`^\d{3}-.+$`), id-filename consistency, cross-references, timestamp format; exit 1 on errors |
| `status-integrity.cjs [--fix]` | no skill references it (manual) | detects bolt/story/unit/intent status drift; `--fix` repairs and appends to a maintenance log; exit 1 if inconsistencies and no `--fix` |

All three need `fs-extra` + `js-yaml` resolvable from the consumer project (see finding 6).

### 4.8 Where tests are written today

- DDD: **stage 5 Test, after stage 4 Implement**; output `tests/{unit,integration,security,performance}/` + `ddd-03-test-report.md` (acceptance-criteria matrix ✅/❌, issues, recommendations). Security appears only as "Write security tests" and a design-section "Security Design".
- Simple: **stage 3 Test, after Implement**; output `test-walkthrough.md`.
- Spike: none. Operations `verify` skill = post-deploy health/acceptance checks, not code verification.
- Bolt frontmatter `complexity.testing_scope` (1 unit / 2 integration / 3 E2E) is planning metadata only.
- No test-first rule, no failing-first evidence, no independent reviewer, no iteration loop, no bounded retry; acceptance is a human approval of the test report.

---

## 5. Extension points without patching upstream files

### 5.1 New bolt type (primary extension point)

- Add `.specsmd/aidlc/templates/construction/bolt-types/<new-type>.md` (+ optional `<new-type>/` template folder). `bolt-start` loads whatever `type` the bolt names; stages, constraints, artifacts, checkpoints and "automatic validation criteria" ("If the bolt type specifies automatic validation criteria, follow those rules", `bolt-start.md` §8) are all defined by that file. Stage loops (verify → fix → re-verify, max N rounds) can be specified entirely in it.
- Selection without editing upstream skills: set `default_bolt_type: <new-type>` in a unit's `unit-brief.md` (honored by `bolt-plan.md` §2.1), or set `type:` in `bolt.md`. Limitation: `bolt-plan.md` "Available bolt types" and `construction-agent.md` "Current types" list only built-ins, and `catalog.yaml` defaults map to ddd/simple — the model may not propose the new type unprompted.
- Use heading form `### Stage N: Name` so the VS Code extension's dynamic parser (`vs-code-extension/src/parser/boltTypeParser.ts`, regex `###\s+Stage\s+(\d+):`) shows the stages; the CLI dashboard uses a hard-coded map and falls back to simple-bolt stages for unknown types (`src/lib/dashboard/aidlc/parser.js:5-9,300`).
- Final stage must still trigger `bolt-complete.cjs` (it is in `bolt-start`, independent of type).

### 5.2 New agents (verifiers)

- Claude Code project subagents: `.claude/agents/<name>.md` with required `name`, `description`, optional `tools`, `disallowedTools`, `model`, `permissionMode`, `maxTurns`, `skills`, `hooks`, `isolation: worktree`, etc.; loaded recursively from `.claude/agents/` (https://code.claude.com/docs/en/sub-agents). Subagents can spawn subagents up to three layers by default (`CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH`) (same page). Read-only verifiers: restrict via `tools`/`disallowedTools`.
- Name them without the `specsmd-` prefix (e.g. `aidlc-security-verifier.md`): the installer writes only `specsmd-*` and uninstall removes only `specsmd-*` from `.claude/commands/` and never touches `.claude/agents/` (`installer.js:365-378`). Upstream re-install overwrites `.claude/agents/specsmd-*.md`.
- Tool-neutral persona copies may live in a project overlay directory (see §6) and be referenced from the bolt type file.

### 5.3 New skills / commands

- Claude Code skills: `.claude/skills/<name>/SKILL.md` (frontmatter `name`, `description`, `disable-model-invocation`, `context: fork`, `agent`, `allowed-tools`, `hooks`, …); `.claude/commands/x.md` and `.claude/skills/x/SKILL.md` both create `/x` (https://code.claude.com/docs/en/skills). Skills with `context: fork` + `agent: <verifier>` run a verifier in a forked subagent.
- AI-DLC-native skill files can be added under a non-upstream path (e.g. `.specsmd/aidlc/skills/construction/<new>.md` survives re-install but not uninstall) and referenced from the new bolt type file.

### 5.4 Deterministic gates outside the prompt

- Claude Code hooks in `.claude/settings.json` (committed): `SubagentStop`/`Stop` can block stopping with exit code 2 or `{"decision":"block"}`; also `PreToolUse`, `PostToolUse`, `SubagentStart`, `TaskCompleted` (https://code.claude.com/docs/en/hooks). Usable to refuse completion while a findings ledger has open blocking items, or to block running `bolt-complete.cjs` early (PreToolUse matcher on Bash).
- Own scripts next to upstream ones (new filenames, e.g. `.specsmd/aidlc/scripts/verify-gate.cjs`) or outside `.specsmd/`.

### 5.5 Context injection

- `CLAUDE.md` (always loaded) can state the project rule "construction bolts use `<new-type>`" — no upstream edit.
- `context-config.yaml` optional entries `standards/api-conventions.md`, `standards/ux-guide.md` are loaded if present (data files, no upstream edit), but adding new context paths requires editing `context-config.yaml` (upstream file).
- `memory-bank/standards/decision-index.md` "Read when" entries are scanned by DDD bolts at every stage — can carry a verification-policy ADR, DDD only.

### 5.6 Upstream prior art (`main-v2`, unified `specsmd` plugin, unreleased)

| Path on `main-v2` | Content |
|---|---|
| `plugins/specsmd/skills/flow-runtime/references/recipes/autonomous.yaml` | stages `plan → implement → test → review`; review `loop: {max_rounds: 2, reviewers: 1, fresh_context: true, terminates_on: gates}`; `completion_requires: [walkthrough.md, review-findings.md]` |
| `plugins/specsmd/skills/flow-runtime/references/transitions.md` §"Review loop" | bolt fields `review_rounds_completed`, `last_round_verdict`; dispositions forward-only; loop closes on executable gates, never on an empty round; budget expiry with load-bearing `OPEN` blocks completion |
| `plugins/specsmd/skills/bolt-review/SKILL.md` (+ `references/brief.md`, `references/review-findings.md`) | read-only reviewer; every finding `file:line` + verifying check; severity load-bearing vs advisory; report Severity/Where/Defect/Failure scenario/Evidence/Fix direction |
| `plugins/specsmd/skills/bolt-execute/references/implementing.md` §4 "Test first, cover always", §6 "Review loop" | failing check first for each new/changed criterion; coverage floor; regression gate per round; fresh-context reviewer (subagent) |
| `docs.specs.md/v2/recipes.mdx` | project-local recipes `docs/specsmd/recipes/{id}.yaml` shadow shipped ones at bolt creation; bolt stores immutable `recipe_snapshot` |
| `evals/holdout/scenarios/*.yaml` | e.g. `complete-refuses-open-load-bearing-finding.yaml`, `review-budget-expiry-keeps-findings.yaml` — gate test scenarios |

`plugins/specsmd-aidlc/` on `main-v2` is the v1 AI-DLC repackaged (bolt types under `skills/bolt-start/references/bolt-types/`, scripts under `skills/bolt-start/scripts/`) with no review loop; `src/flows/aidlc` is unchanged there. Source: https://github.com/fabriqaai/specs.md/tree/main-v2/plugins.

### 5.7 What an upstream update does to local changes

| Local change | `npx specsmd install` (re-run) | `npx specsmd uninstall` | Pinned-copy sync with 3-way merge |
|---|---|---|---|
| edited upstream file (e.g. `memory-bank.yaml`) | **silently overwritten** | deleted | merged; conflicts surfaced |
| new file inside `.specsmd/aidlc/` | preserved | deleted | preserved |
| new file in `.claude/agents/` (non-`specsmd-` name) | preserved | preserved | preserved |
| new file in `.claude/commands/` (non-`specsmd-`) | preserved | preserved | preserved |
| `.specsmd/manifest.yaml` | rewritten (new `installed_at`, `version`) | deleted | owned by sync script |
| `memory-bank/**` | untouched | optional delete | untouched |

Practical rule: never edit upstream-named files in place; put every modification in new files, or keep modifications as patches re-applied by the sync script.

---

## 6. Vendoring + update strategy options

Scope to vendor: only `src/flows/aidlc/` (66 files). Installed layout needs a mapping step anyway (`commands/` → `.claude/commands/` + `.claude/agents/`, rest → `.specsmd/aidlc/`), so pure "drop-in" vendoring is impossible with any option.

### Option A — git subtree of a split AI-DLC history

`git subtree split --prefix=src/flows/aidlc <tag>` in an upstream clone (v0.1.74 → `965ec2ab…`), then `git subtree add --prefix=vendor/specsmd-aidlc <split-commit> --squash`, updates via `git subtree pull --squash` from a new split (https://github.com/git/git/blob/master/contrib/subtree/git-subtree.adoc: `--prefix`, `--squash`; no direct sub-directory import — split first).

- Pros: native git 3-way merge for local edits inside the vendored tree; history of upstream changes; no extra tooling.
- Cons: split must be run in a separate clone each update (≈11 s for 756 commits); subtree merge commits pollute history and conflict with Conventional-Commit rules; still needs a materialize step to `.specsmd/aidlc` and `.claude/`; subtree directly at `.specsmd/aidlc` would also bring `commands/`; brittle with squash + rebases on topic branches (Gitflow here).

### Option B — pinned pristine copy + sync script with 3-way merge (recommended)

Layout example:

```text
vendor/specsmd/aidlc/            # pristine upstream src/flows/aidlc at pinned ref (never edited)
vendor/specsmd/UPSTREAM.yaml     # repo, tag, commit 3a96c74…, tree f668567…, npm shasum, per-file sha256
.specsmd/aidlc/ , .claude/{commands,agents}/specsmd-*.md   # materialized, may carry local edits
scripts/specsmd-sync.(cjs|sh)    # fetch new ref → for each file: git merge-file <installed> <old-pristine> <new-pristine>
```

Update: fetch tag (git clone `--depth 1 --branch vX` or `npm pack specsmd@X`), verify npm `gitHead`/shasum, run `git merge-file` per file (https://git-scm.com/docs/git-merge-file) with old pristine as base; report conflicts; replace pristine; rewrite `UPSTREAM.yaml` and `.specsmd/manifest.yaml`; map `commands/` → `.claude/commands/` + `.claude/agents/` (optionally fix stale paths / add `name:` frontmatter as a recorded local patch); run a check that pristine == upstream tree hash.

- Pros: exact provenance (commit + tree hash + checksums); deterministic, offline-reviewable; per-file 3-way merge preserves local edits (e.g. symbolic-id `memory-bank.yaml`) and surfaces conflicts; independent of the interactive installer and its telemetry; one normal commit per update.
- Cons: own script to maintain (≈100–200 LOC); duplicate tree in repo (~66 small files); merge conflicts in Markdown prompts still need human resolution.

### Option C — overlay directory (no edits to upstream files)

Upstream installed unchanged (by installer or by Option B without patches); all local behavior in new files: new bolt type(s) under `.specsmd/aidlc/templates/construction/bolt-types/`, verifier subagents in `.claude/agents/aidlc-*.md`, skills in `.claude/skills/`, gates in `.claude/settings.json` hooks + own scripts, policy in `CLAUDE.md`, data-level selection via `unit-brief.md` `default_bolt_type`. Optionally keep overlay sources in `overlay/aidlc/` and materialize them by script.

- Pros: upstream updates are trivial (overwrite); zero merge conflicts; clean separation for review.
- Cons: some needs cannot be met without touching upstream files: the symbolic-id rules (24 files + validator regex), stale command paths, bolt-type discovery lists in `bolt-plan.md`/`construction-agent.md`, missing `fs-extra`/`js-yaml` for scripts (needs a `package.json` or vendored deps — not an upstream file edit, but a repo-level change). Overlay files in `.specsmd/` die on `specsmd uninstall`.

### Option D — follow upstream `main-v2` / plugins (watch item)

Install `specsmd-aidlc` (or unified `specsmd`) as a Claude Code plugin from the repo marketplace (`/plugin marketplace add`, `/plugin install specsmd-aidlc@specsmd`, `main-v2/plugins/README.md`). Unreleased (not on `main`, no tag), different memory-bank root for the unified flow (`docs/specsmd/`), plugin-scoped names. Not suitable as a base now; its recipe/review-loop design is the reference to align with so a later migration is cheap.

### Comparison

| Criterion | A subtree | B pinned + 3-way | C overlay | D plugins |
|---|---|---|---|---|
| Only AI-DLC vendored | yes (after split) | yes | n/a (uses install) | yes (`specsmd-aidlc`) |
| Preserves local edits to upstream files | yes (git merge) | yes (merge-file) | no edits allowed | no |
| Provenance pin (commit/tree/checksum) | split SHA only | full | via manifest only | plugin version |
| Update effort | medium | low | lowest | low, but unreleased |
| Fits Gitflow + Conventional Commits | poor (subtree merges) | good | good | good |
| Covers needed fixes (ids, paths, deps) | yes | yes | partial | no |

**Recommendation**: B + C combined — pristine pinned copy of `src/flows/aidlc` at `v0.1.74` (`3a96c74`, tree `f668567`) with a sync script doing per-file 3-way merge; keep the verification mechanism as overlay files (new bolt type, `.claude/agents/aidlc-*` verifiers, hooks, own gate script) so it never conflicts with upstream; restrict in-place upstream patches to the unavoidable set (symbolic ids, stale paths, `name:` frontmatter, script deps), each recorded in `UPSTREAM.yaml` as a named local patch. Align artifact names/semantics of the loop with `main-v2` (`review-findings.md` ledger, forward-only dispositions, `max_rounds`, fresh-context reviewers, gate-based termination).

---

## Appendix — reproduction commands

```sh
npm view specsmd repository dist-tags gitHead time --json
git clone https://github.com/fabriqaai/specs.md.git specsmd && cd specsmd
git rev-parse 'v0.1.74^{commit}' v0.1.74:src/flows/aidlc HEAD:src/flows/aidlc origin/main-v2:src/flows/aidlc
git log --format='%h %ad %s' --date=short -- src/flows/aidlc | head
git subtree split --prefix=src/flows/aidlc v0.1.74
npm pack specsmd@0.1.74 && tar -xzf specsmd-0.1.74.tgz && diff -rq package/flows/aidlc src/flows/aidlc
diff -rq src/flows/aidlc <clodus>/.specsmd/aidlc
for f in <clodus>/.claude/agents/*.md; do diff -q "$f" "src/flows/aidlc/commands/$(basename "$f" | sed s/specsmd-//)"; done
grep -rcE '\{NNN\}|\{UUU\}|\{SSS\}|\{BBB\}|3-digit' <clodus>/.specsmd/aidlc
```
