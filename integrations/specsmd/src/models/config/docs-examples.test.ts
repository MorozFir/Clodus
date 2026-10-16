// EN: The YAML examples of the model selection pages validate with the loader of their schema, in both languages.
// RU: Примеры YAML страниц выбора моделей проходят проверку загрузчиком своей схемы на обоих языках.
import {
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { parse } from "yaml";
import { REPOSITORY_ROOT } from "../../shared/test-helpers.js";
import {
  catalogueStageKeys,
  loadBuiltinCatalogue,
} from "../catalog/catalogue.js";
import { parseCandidateFile } from "../discover/candidates.js";
import { readBoltModels } from "../resolve/bolt.js";
import { validatePersonalSettings } from "./personal.js";
import { validateProjectRules } from "./project.js";

interface Example {
  readonly file: string;
  readonly text: string;
}

const FENCE = /^```yaml\n([\s\S]*?)\n```$/gm;
const catalogue = loadBuiltinCatalogue(REPOSITORY_ROOT);
const options = { knownStages: catalogueStageKeys(catalogue) };
const temp = mkdtempSync(join(tmpdir(), "docs-examples-"));

afterAll(() => {
  rmSync(temp, { recursive: true, force: true });
});

// EN: Fenced YAML blocks of every page of one language, in file and text order.
// RU: Блоки YAML каждой страницы одного языка в порядке файлов и текста.
function examples(language: string): Example[] {
  const dir = join(REPOSITORY_ROOT, "docs", language, "model-selection");
  return readdirSync(dir)
    .filter((name) => name.endsWith(".md"))
    .sort()
    .flatMap((name) =>
      [...readFileSync(join(dir, name), "utf8").matchAll(FENCE)].map(
        (match) => ({ file: `${language}/${name}`, text: match[1] ?? "" }),
      ),
    );
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

// EN: Validates one example by its `schema` key; a `models` fragment is a bolt block, a `clients` fragment is the catalogue.
// RU: Проверяет пример по ключу `schema`; фрагмент `models` - блок bolt, фрагмент `clients` - каталог.
function validate(example: Example): string {
  const value: unknown = parse(example.text);
  if (!isRecord(value)) {
    throw new Error(`${example.file}: the example is not a mapping`);
  }
  switch (value["schema"]) {
    case "aidlc-models/v1":
      validateProjectRules(value, example.file, options);
      return "project";
    case "aidlc-models-local/v1":
      validatePersonalSettings(value, example.file, options);
      return "personal";
    case "aidlc-models-candidates/v1": {
      const file = join(temp, "candidates.yaml");
      writeFileSync(file, example.text);
      parseCandidateFile(file, String(value["client"]));
      return "candidates";
    }
    default:
      break;
  }
  if (Object.keys(value).join() === "models") {
    readBoltModels(value, options);
    return "bolt";
  }
  if (Object.keys(value).join() === "clients") {
    expect(value["clients"]).toEqual(catalogue.clients);
    return "catalogue";
  }
  throw new Error(`${example.file}: no schema for the example`);
}

const english = examples("en");
const russian = examples("ru");

describe("model selection docs examples", () => {
  it("the Russian pages hold the same YAML examples as the English pages", () => {
    expect(english.length).toBeGreaterThanOrEqual(7);
    expect(russian.map((example) => example.text)).toEqual(
      english.map((example) => example.text),
    );
  });

  it.each(
    english.map((example, index) => ({
      ...example,
      label: `${example.file}#${String(index + 1)}`,
    })),
  )("example $label validates with its loader", (example) => {
    expect([
      "project",
      "personal",
      "candidates",
      "bolt",
      "catalogue",
    ]).toContain(validate(example));
  });
});
