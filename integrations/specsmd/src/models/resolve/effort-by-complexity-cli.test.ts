// EN: `aidlc-models resolve` and `aidlc-models doctor` on a root with the built-in catalogue: effort by bolt
// EN: complexity, the project map of the project file and the whole-bolt worker default.
// RU: `aidlc-models resolve` и `aidlc-models doctor` на корне со встроенным каталогом: усилие по сложности болта,
// RU: карта проекта из файла проекта и значение по умолчанию для исполнителя всего болта.
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import { CATALOGUE_FILE } from "../catalog/test-helpers.js";
import {
  CATALOGUE_REL,
  PROJECT_REL,
  cleanupTempDirs,
  makeTempDir,
  parseJson,
  runIn,
  writeIn,
} from "../cli/test-helpers.js";

afterEach(cleanupTempDirs);

const LEVELS = ["low", "medium", "high"] as const;
type Level = (typeof LEVELS)[number];

const BY_LEVEL: Readonly<Record<Level, string>> = {
  low: "medium",
  medium: "medium",
  high: "high",
};

const ORDINARY: readonly string[] = [
  "construction.tdd.plan",
  "verify.test-author",
  "verify.implementer",
  "verify.functional-verifier",
  "verify.edge-case-auditor",
];

const CLIENTS = [
  "clients:",
  "  claude-code:",
  "    discovered_at: 2026-10-15T21:28:29Z",
  "    tiers:",
  "      fast: { models: [haiku] }",
  "      standard: { models: [sonnet] }",
  "      deep: { models: [opus] }",
  "    effort: { low: low, medium: medium, high: high, max: max }",
];

// EN: Root with a copy of the built-in catalogue, the given project lines and one bolt per complexity level.
// RU: Корень с копией встроенного каталога, заданными строками проекта и одним болтом на каждый уровень сложности.
function makeBuiltinRoot(projectLines: readonly string[]): string {
  const root = makeTempDir("aidlc-models-effort-");
  writeIn(root, CATALOGUE_REL, readFileSync(CATALOGUE_FILE, "utf8"));
  writeIn(
    root,
    PROJECT_REL,
    [
      "schema: aidlc-models/v1",
      "default_client: claude-code",
      ...projectLines,
      "",
    ].join("\n"),
  );
  for (const level of LEVELS) {
    writeIn(
      root,
      `memory-bank/bolts/bolt-${level}/bolt.md`,
      [
        "---",
        `id: bolt-${level}`,
        "unit: demo-unit",
        "intent: demo-intent",
        "type: tdd-verified-construction-bolt",
        "status: planned",
        "stories:",
        "  - demo-story",
        "created: 2026-01-01T00:00:00Z",
        "models:",
        "  complexity:",
        `    level: ${level}`,
        "    source: override",
        "    score: 4",
        "    risk: []",
        "    rationale: test bolt",
        "    override_reason: test bolt",
        "  pin: null",
        "---",
        "",
        `## Bolt: bolt-${level}`,
        "",
      ].join("\n"),
    );
  }
  return root;
}

async function resolveJson(
  root: string,
  stage: string,
  level: Level,
): Promise<Record<string, unknown>> {
  const run = await runIn(root, [
    "resolve",
    "--stage",
    stage,
    "--bolt",
    `bolt-${level}`,
    "--json",
  ]);
  expect(run.code, `${stage}/${level}: ${run.stderr}`).toBe(0);
  return parseJson(run.stdout);
}

interface DoctorRow {
  readonly stage: string;
  readonly level: string;
  readonly effort: string;
  readonly layer: string;
}

async function doctorRows(root: string): Promise<DoctorRow[]> {
  const run = await runIn(root, ["doctor", "--json"]);
  expect(run.code, run.stderr).toBe(0);
  return parseJson(run.stdout)["rows"] as DoctorRow[];
}

// EN: The `effort:<source>` token of the deciding layer column.
// RU: Токен `effort:<источник>` колонки решающего слоя.
const effortLayer = (layer: string): string | undefined =>
  layer.split(" ").find((token) => token.startsWith("effort:"));

describe("resolve command with the built-in catalogue", () => {
  it("resolve json follows the bolt complexity for ordinary stages and keeps the worker on sonnet medium", async () => {
    const root = makeBuiltinRoot(CLIENTS);
    for (const level of LEVELS) {
      for (const stage of ORDINARY) {
        const parsed = await resolveJson(root, stage, level);
        expect(parsed["effort"], `${stage}/${level}`).toBe(BY_LEVEL[level]);
        expect(parsed["client_effort"], `${stage}/${level}`).toBe(
          BY_LEVEL[level],
        );
        expect(parsed["complexity"], `${stage}/${level}`).toEqual({
          level,
          source: "override",
        });
        expect(
          (parsed["provenance"] as Record<string, unknown>)["effort"],
          `${stage}/${level}`,
        ).toBe("catalogue");
      }
      const worker = await resolveJson(root, "construction.worker", level);
      expect(worker["tier"], level).toBe("standard");
      expect(worker["model"], level).toBe("sonnet");
      expect(worker["effort"], level).toBe("medium");
      expect(worker["client_effort"], level).toBe("medium");
    }
  });

  it("resolve json reports the project effort by complexity of the project file", async () => {
    const root = makeBuiltinRoot([
      "effort_by_complexity: { low: low, medium: medium, high: high }",
      "stages:",
      "  construction.worker: { tier: deep, effort: high }",
      ...CLIENTS,
    ]);
    const expected: Readonly<Record<Level, string>> = {
      low: "low",
      medium: "medium",
      high: "high",
    };
    for (const level of LEVELS) {
      const parsed = await resolveJson(root, "verify.implementer", level);
      expect(parsed["effort"], level).toBe(expected[level]);
      expect(
        (parsed["provenance"] as Record<string, unknown>)["effort"],
        level,
      ).toBe("project");
      const worker = await resolveJson(root, "construction.worker", level);
      expect(worker["tier"], level).toBe("deep");
      expect(worker["model"], level).toBe("opus");
      expect(worker["effort"], level).toBe("high");
      expect(worker["provenance"], level).toEqual({
        tier: "project",
        effort: "project",
        model: "profile",
      });
    }
  });
});

describe("doctor command with the built-in catalogue", () => {
  it("doctor reports the same effort as resolve with and without discovered models", async () => {
    const discovered = await doctorRows(makeBuiltinRoot(CLIENTS));
    const undiscovered = await doctorRows(makeBuiltinRoot([]));
    const resolvedRoot = makeBuiltinRoot(CLIENTS);
    for (const stage of [...ORDINARY, "construction.worker"]) {
      for (const level of LEVELS) {
        const label = `${stage}/${level}`;
        const withModels = discovered.find(
          (row) => row.stage === stage && row.level === level,
        );
        const withoutModels = undiscovered.find(
          (row) => row.stage === stage && row.level === level,
        );
        expect(withModels, label).toBeDefined();
        expect(withoutModels, label).toBeDefined();
        const resolved = await resolveJson(resolvedRoot, stage, level);
        expect(withModels?.effort, label).toBe(resolved["effort"]);
        expect(withoutModels?.effort, label).toBe(resolved["effort"]);
        expect(withModels?.effort, label).toBe(
          stage === "construction.worker" ? "medium" : BY_LEVEL[level],
        );
        expect(effortLayer(withoutModels?.layer ?? ""), label).toBe(
          effortLayer(withModels?.layer ?? ""),
        );
        expect(effortLayer(withModels?.layer ?? ""), label).toBe(
          "effort:catalogue",
        );
      }
    }
  });
});
