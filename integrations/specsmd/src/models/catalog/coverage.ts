// EN: Coverage check that ties the catalogue to bolt types, skills and role definitions.
// RU: Проверка покрытия, связывающая каталог с типами болтов, навыками и определениями ролей.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, sep } from "node:path";
import { readCustomVerifiers } from "../../gate/verifiers/registry.js";
import { customVerifierStage } from "./catalogue.js";
import { ROLE_PREFIX, roleStageKey } from "./definition.js";
import type { Catalogue, CoverageResult } from "./types.js";

const BOLT_TYPES = ".specsmd/aidlc/templates/construction/bolt-types";
const SKILLS = ".specsmd/aidlc/skills";
const AGENTS = ".claude/agents";
const STAGE_HEADING = /^### Stage \d+: (.+?)\s*$/gm;

const bolt = (
  file: string,
  names: Record<string, string>,
): [string, string][] =>
  Object.entries(names).map(([name, key]) => [
    `${BOLT_TYPES}/${file}.md#${name}`,
    key,
  ]);

const skills = (names: Record<string, string>): [string, string][] =>
  Object.entries(names).map(([path, key]) => [`${SKILLS}/${path}.md`, key]);

const ROLES = [
  "test-author",
  "implementer",
  "security-verifier",
  "functional-verifier",
  "edge-case-auditor",
  "finding-refuter",
];

// EN: Fixed mapping table. Source id -> catalogue key. Source ids: `<path>#<stage name>` for a bolt type heading,
// EN: the repository-relative path for a skill file or a role definition.
// RU: Фиксированная таблица отображения. Идентификатор источника -> ключ каталога. Идентификаторы: `<path>#<имя стадии>`
// RU: для заголовка типа болта, путь от корня репозитория для файла навыка или определения роли.
export const STAGE_MAPPING: Readonly<Record<string, string>> =
  Object.fromEntries([
    ...bolt("simple-construction-bolt", {
      Plan: "construction.simple.plan",
      Implement: "construction.simple.implement",
      Test: "construction.simple.test",
    }),
    ...bolt("ddd-construction-bolt", {
      "Domain Model": "construction.ddd.domain-model",
      "Technical Design": "construction.ddd.technical-design",
      "ADR Analysis (Optional)": "construction.ddd.adr",
      Implement: "construction.ddd.implement",
      Test: "construction.ddd.test",
    }),
    ...bolt("spike-bolt", {
      explore: "construction.spike.explore",
      document: "construction.spike.document",
    }),
    ...bolt("tdd-verified-construction-bolt", {
      Plan: "construction.tdd.plan",
      Test: "verify.test-author",
      Implement: "verify.implementer",
      Verify: "verify.functional-verifier",
      Report: "construction.tdd.report",
    }),
    ...skills({
      "master/route-request": "master.route",
      "inception/requirements": "inception.requirements",
      "inception/context": "inception.context",
      "inception/units": "inception.units",
      "inception/story-create": "inception.stories",
      "inception/bolt-plan": "inception.bolt-plan",
      "inception/review": "inception.review",
      "operations/build": "operations.build",
      "operations/deploy": "operations.deploy",
      "operations/verify": "operations.verify",
      "operations/monitor": "operations.monitor",
    }),
    ...ROLES.map((role): [string, string] => [
      `${AGENTS}/${ROLE_PREFIX}${role}.md`,
      roleStageKey(`${ROLE_PREFIX}${role}`),
    ]),
    [`${AGENTS}/${ROLE_PREFIX}bolt-worker.md`, "construction.worker"],
  ]);

// EN: Skill files that carry no stage (menus, listings, setup).
// RU: Файлы навыков без стадии (меню, списки, настройка).
export const NON_STAGE_SKILLS: readonly string[] = [
  ...[
    "bolt-list",
    "bolt-replan",
    "bolt-start",
    "bolt-status",
    "navigator",
    "prototype-apply",
  ].map((name) => `${SKILLS}/construction/${name}.md`),
  ...["intent-create", "intent-list", "navigator", "vibe-to-spec"].map(
    (name) => `${SKILLS}/inception/${name}.md`,
  ),
  ...[
    "analyze-context",
    "answer-question",
    "explain-flow",
    "model-setup",
    "personal-setup",
    "project-init",
  ].map((name) => `${SKILLS}/master/${name}.md`),
  `${SKILLS}/operations/navigator.md`,
];

// EN: Catalogue keys without a definition source that the orphan check accepts (none: every key is mapped).
// RU: Ключи каталога без источника-определения, которые проверка лишних ключей допускает (нет: все ключи сопоставлены).
export const ORPHAN_EXEMPT_KEYS: readonly string[] = [];

// EN: Repository-relative paths (forward slashes) of the Markdown files under `dir`, recursively.
// RU: Пути Markdown-файлов под `dir` относительно корня (прямые слеши), рекурсивно.
function markdownFiles(root: string, dir: string): string[] {
  if (!existsSync(join(root, dir))) {
    return [];
  }
  return readdirSync(join(root, dir), { recursive: true, encoding: "utf8" })
    .filter((name) => name.endsWith(".md"))
    .map((name) => `${dir}/${name.split(sep).join("/")}`);
}

// EN: Source ids found under `root`: bolt type headings, skill files and role definitions.
// RU: Идентификаторы источников под `root`: заголовки типов болтов, файлы навыков и определения ролей.
function sourceIds(root: string): string[] {
  const ids: string[] = [];
  for (const file of markdownFiles(root, BOLT_TYPES)) {
    if (file.slice(BOLT_TYPES.length + 1).includes("/")) {
      continue;
    }
    const text = readFileSync(join(root, file), "utf8");
    for (const match of text.matchAll(STAGE_HEADING)) {
      ids.push(`${file}#${match[1] ?? ""}`);
    }
  }
  for (const file of markdownFiles(root, SKILLS)) {
    if (!NON_STAGE_SKILLS.includes(file)) {
      ids.push(file);
    }
  }
  for (const file of markdownFiles(root, AGENTS)) {
    if (file.slice(AGENTS.length + 1).startsWith(ROLE_PREFIX)) {
      ids.push(file);
    }
  }
  return ids;
}

/**
 * EN: Maps every bolt type stage, skill and role definition under `root` to a catalogue key and reports keys missing
 * EN: from the catalogue, catalogue keys no source maps to (except the `exempt` keys), sources without a mapping entry,
 * EN: and exempt keys that are stale (absent from the catalogue or mapped by a source).
 * RU: Отображает каждую стадию типа болта, навык и определение роли под `root` на ключ каталога и сообщает о ключах,
 * RU: отсутствующих в каталоге, ключах каталога без источника (кроме ключей `exempt`), источниках без записи в таблице
 * RU: и устаревших исключениях (отсутствующих в каталоге или отображенных источником).
 */
export function checkCoverage(options: {
  readonly root: string;
  readonly catalogue: Catalogue;
  readonly exempt?: readonly string[];
}): CoverageResult {
  const exempt = options.exempt ?? ORPHAN_EXEMPT_KEYS;
  const mapped = new Set<string>();
  const unmapped: string[] = [];
  // EN: Definitions and stages of the custom verifiers of the project registry.
  // RU: Определения и стадии пользовательских верификаторов реестра проекта.
  const custom = new Map<string, string>(
    readCustomVerifiers(options.root).map((entry) => [
      `${AGENTS}/${entry.agent}.md`,
      customVerifierStage(entry.id),
    ]),
  );
  for (const id of sourceIds(options.root)) {
    const key = Object.hasOwn(STAGE_MAPPING, id)
      ? STAGE_MAPPING[id]
      : custom.get(id);
    if (key === undefined) {
      unmapped.push(id);
    } else {
      mapped.add(key);
    }
  }
  for (const stage of custom.values()) {
    mapped.add(stage);
  }
  const known = new Set(Object.keys(options.catalogue.stages));
  return {
    missing: [...mapped].filter((key) => !known.has(key)).sort(),
    orphans: [...known]
      .filter((key) => !mapped.has(key) && !exempt.includes(key))
      .sort(),
    unmapped: unmapped.sort(),
    staleExemptions: [...new Set(exempt)]
      .filter((key) => !known.has(key) || mapped.has(key))
      .sort(),
  };
}

/**
 * EN: Report that names every missing, orphan, unmapped and stale exempt entry; empty when the coverage is complete.
 * RU: Отчет с именем каждой отсутствующей, лишней, неотображенной и устаревшей исключенной записи; пуст при полном покрытии.
 */
export function formatCoverage(result: CoverageResult): string {
  return [
    ...result.missing.map((key) => `missing catalogue key: ${key}`),
    ...result.orphans.map((key) => `orphan catalogue key: ${key}`),
    ...result.unmapped.map((id) => `unmapped definition: ${id}`),
    ...result.staleExemptions.map((key) => `stale orphan exemption: ${key}`),
  ].join("\n");
}
