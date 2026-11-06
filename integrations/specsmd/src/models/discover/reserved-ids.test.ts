// EN: Read-back of the stored client catalogue leaves object prototypes unchanged (discover-reserved-ids#AC-3).
// RU: Чтение сохраненного каталога клиента не меняет прототипы объектов (discover-reserved-ids#AC-3).
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { runIn } from "../cli/test-helpers.js";
import {
  CATALOGUE_PATH,
  catalogueStageKeys,
  loadCatalogue,
} from "../catalog/catalogue.js";
import { loadProjectRules } from "../config/project.js";
import {
  PROJECT_REL,
  candidateFile,
  cleanupTempDirs,
  makeRoot,
  writeIn,
} from "./test-helpers.js";

afterEach(() => {
  cleanupTempDirs();
});

// EN: Stage keys of the catalogue copied into the test project, as the command itself uses them.
// RU: Ключи стадий каталога, скопированного в тестовый проект, как их использует сама команда.
const optionsOf = (root: string): { knownStages: ReadonlySet<string> } => ({
  knownStages: catalogueStageKeys(loadCatalogue(join(root, CATALOGUE_PATH))),
});

// EN: Own property names of `Object.prototype`, to detect any added or removed property.
// RU: Собственные свойства `Object.prototype` для обнаружения любого добавленного или удаленного свойства.
const prototypeState = (): string =>
  JSON.stringify(Object.getOwnPropertyNames(Object.prototype).sort());

const plainObject = (): Record<string, unknown> => ({});

describe("catalogue read-back keeps prototypes unchanged", () => {
  it("an id written by discover is read back without touching Object.prototype", async () => {
    const root = makeRoot();
    const stateBefore = prototypeState();
    const run = await runIn(root, [
      "discover",
      "--client",
      "client-a",
      "--candidates",
      candidateFile(
        JSON.stringify({
          schema: "aidlc-models-candidates/v1",
          models: [{ id: "model-a", tier: "fast" }],
        }),
        "c.json",
      ),
    ]);
    expect(run.code).toBe(0);
    const rules = loadProjectRules(join(root, PROJECT_REL), optionsOf(root));
    const profile = rules.clients["client-a"];
    expect(profile?.tiers.fast).toEqual({ models: ["model-a"] });
    expect(Object.keys(profile?.models ?? {})).toEqual(["model-a"]);
    expect(prototypeState()).toBe(stateBefore);
    expect(plainObject()["source"]).toBeUndefined();
    expect(plainObject()["models"]).toBeUndefined();
  });

  it.each(["__proto__", "constructor", "prototype"])(
    "a stored %s key in an existing client file never changes a prototype when read",
    (id) => {
      const root = makeRoot();
      const stateBefore = prototypeState();
      const file = writeIn(
        root,
        PROJECT_REL,
        [
          "schema: aidlc-models/v1",
          "default_client: client-a",
          "clients:",
          "  client-a:",
          "    discovered_at: 2026-10-14T12:00:00Z",
          "    tiers:",
          "      fast: { models: [model-a] }",
          "      standard: { unsupported: true }",
          "      deep: { unsupported: true }",
          "    models:",
          "      model-a: { source: list, probe: skipped }",
          `      ${id}: { source: list, probe: skipped, polluted: true }`,
          "",
        ].join("\n"),
      );
      // EN: Reading the file either fails with a config error or yields plain data; in both cases nothing is polluted.
      // RU: Чтение файла либо завершается ошибкой конфигурации, либо дает обычные данные; в обоих случаях загрязнения нет.
      try {
        loadProjectRules(file, optionsOf(root));
      } catch (error) {
        expect((error as Error).name).toBe("ModelConfigError");
      }
      expect(prototypeState()).toBe(stateBefore);
      expect(plainObject()["polluted"]).toBeUndefined();
      expect(plainObject()["source"]).toBeUndefined();
    },
  );
});
