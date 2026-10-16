// EN: Shared helpers of the aidlc-models command tests: fixture roots, a capturing runner and probes.
// RU: Общие помощники тестов команд aidlc-models: корни-фикстуры, запуск с перехватом вывода и проверки.
import {
  cpSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { expect } from "vitest";
import { FrontmatterDocument } from "../../shared/frontmatter.js";
import { makeTempDir } from "../../shared/test-helpers.js";
import { SPECSMD } from "../catalog/test-helpers.js";
import { runModelsCli } from "./main.js";

export { cleanupTempDirs, makeTempDir } from "../../shared/test-helpers.js";
export { SPECSMD } from "../catalog/test-helpers.js";

export const CLI_FIXTURES = join(SPECSMD, "testdata", "models", "cli");
export const BASE_ROOT = join(CLI_FIXTURES, "base");

// EN: Stage keys of the fixture catalogue.
// RU: Ключи стадий каталога-фикстуры.
export const STAGES: readonly string[] = [
  "construction.ddd.implement",
  "construction.ddd.test",
  "construction.tdd.plan",
  "construction.tdd.report",
  "master.route",
  "verify.edge-case-auditor",
  "verify.finding-refuter",
  "verify.functional-verifier",
  "verify.implementer",
  "verify.security-verifier",
  "verify.test-author",
];
export const LEVELS = ["low", "medium", "high"] as const;

// EN: Stage keys of the `tdd-verified-construction-bolt` type.
// RU: Ключи стадий типа болта `tdd-verified-construction-bolt`.
export const TDD_STAGES: readonly string[] = [
  "construction.tdd.plan",
  "construction.tdd.report",
  "verify.edge-case-auditor",
  "verify.finding-refuter",
  "verify.functional-verifier",
  "verify.implementer",
  "verify.security-verifier",
  "verify.test-author",
];

export const CATALOGUE_REL = ".specsmd/aidlc/model-catalog.yaml";
export const PROJECT_REL = "memory-bank/model-selection.yaml";
export const PERSONAL_REL = "memory-bank/model-selection.local.yaml";

export interface CliRun {
  readonly code: number;
  readonly stdout: string;
  readonly stderr: string;
}

// EN: Copy of the base fixture root in a temporary directory.
// RU: Копия базового корня-фикстуры во временном каталоге.
export function makeRoot(): string {
  const root = makeTempDir("aidlc-models-cli-");
  cpSync(BASE_ROOT, root, { recursive: true });
  return root;
}

// EN: Runs one command line with the root as working directory and captures both streams.
// RU: Запускает одну командную строку с корнем в качестве рабочего каталога и перехватывает оба потока.
export async function runIn(
  cwd: string,
  argv: readonly string[],
  env: Readonly<Record<string, string | undefined>> = {},
): Promise<CliRun> {
  let stdout = "";
  let stderr = "";
  const code = await runModelsCli(argv, {
    stdout: (text) => {
      stdout += text;
    },
    stderr: (text) => {
      stderr += text;
    },
    env,
    cwd,
  });
  return { code, stdout, stderr };
}

export const pathIn = (root: string, relative: string): string =>
  join(root, relative);

export const boltFile = (root: string, id: string): string =>
  join(root, "memory-bank", "bolts", id, "bolt.md");

export const assignmentFile = (root: string, id: string): string =>
  join(root, "memory-bank", "bolts", id, "models", "assignment.json");

export function readIn(root: string, relative: string): string {
  return readFileSync(join(root, relative), "utf8");
}

export function writeIn(root: string, relative: string, text: string): void {
  const file = join(root, relative);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
}

export function removeIn(root: string, relative: string): void {
  rmSync(join(root, relative), { force: true });
}

// EN: Replaces `from` by `to` in a file of the root; the text must be present.
// RU: Заменяет `from` на `to` в файле корня; текст должен присутствовать.
export function patchIn(
  root: string,
  relative: string,
  from: string,
  to: string,
): void {
  const text = readIn(root, relative);
  expect(text, relative).toContain(from);
  writeIn(root, relative, text.replace(from, to));
}

export function parseJson(text: string): Record<string, unknown> {
  return JSON.parse(text) as Record<string, unknown>;
}

// EN: Frontmatter data of a bolt file.
// RU: Данные frontmatter файла болта.
export function boltData(root: string, id: string): Record<string, unknown> {
  return FrontmatterDocument.parse(readFileSync(boltFile(root, id))).data;
}

// EN: Whether object keys are sorted at every level.
// RU: Отсортированы ли ключи объектов на каждом уровне.
export function keysSortedDeep(value: unknown): boolean {
  if (Array.isArray(value)) {
    return value.every(keysSortedDeep);
  }
  if (typeof value === "object" && value !== null) {
    const keys = Object.keys(value);
    const sorted = [...keys].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
    return (
      keys.every((key, index) => key === sorted[index]) &&
      Object.values(value).every(keysSortedDeep)
    );
  }
  return true;
}

// EN: Returns what `fn` throws; the test fails with an assertion when nothing is thrown.
// RU: Возвращает то, что выбросила `fn`; без исключения тест падает на утверждении.
export function raised(fn: () => unknown): unknown {
  try {
    fn();
  } catch (error) {
    return error;
  }
  return expect.fail("expected the call to throw");
}

export async function rejected(fn: () => Promise<unknown>): Promise<unknown> {
  try {
    await fn();
  } catch (error) {
    return error;
  }
  return expect.fail("expected the call to reject");
}

// EN: Text of a bolt file before the `models:` key and from the closing delimiter of the frontmatter.
// RU: Текст файла болта до ключа `models:` и начиная с закрывающего разделителя frontmatter.
export function outsideModels(text: string): { head: string; tail: string } {
  const models = text.indexOf("\nmodels:");
  const close = text.indexOf("\n---\n", 4);
  return {
    head: text.slice(0, models === -1 ? close : models),
    tail: text.slice(close),
  };
}
