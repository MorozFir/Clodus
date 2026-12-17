// EN: Shared helpers of the catalogue tests: repository root, expected key list, fixture paths.
// RU: Общие помощники тестов каталога: корень репозитория, ожидаемый список ключей, пути фикстур.
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect } from "vitest";
import { ModelConfigError } from "../config/errors.js";

// EN: Walks up from this file to the directory that holds `third_party/specsmd/UPSTREAM.yaml`.
// RU: Поднимается от этого файла до каталога с `third_party/specsmd/UPSTREAM.yaml`.
export function repoRoot(): string {
  let dir = dirname(fileURLToPath(import.meta.url));
  for (;;) {
    if (existsSync(join(dir, "third_party", "specsmd", "UPSTREAM.yaml"))) {
      return dir;
    }
    const parent = dirname(dir);
    if (parent === dir) {
      throw new Error("repository root not found");
    }
    dir = parent;
  }
}

export const ROOT = repoRoot();
export const SPECSMD = join(ROOT, "integrations", "specsmd");
export const FIXTURES = join(SPECSMD, "testdata", "models", "catalog");
export const AGENTS_DIR = join(ROOT, ".claude", "agents");
export const CATALOGUE_FILE = join(
  ROOT,
  ".specsmd",
  "aidlc",
  "model-catalog.yaml",
);

// EN: The 30 stage keys: the 29 of design section 3 and `construction.worker` (whole-bolt worker).
// RU: 30 ключей стадий: 29 из раздела 3 дизайна и `construction.worker` (рабочий всего болта).
export const ALL_KEYS: readonly string[] = [
  "master.route",
  "inception.requirements",
  "inception.context",
  "inception.units",
  "inception.stories",
  "inception.bolt-plan",
  "inception.review",
  "construction.simple.plan",
  "construction.simple.implement",
  "construction.simple.test",
  "construction.ddd.domain-model",
  "construction.ddd.technical-design",
  "construction.ddd.adr",
  "construction.ddd.implement",
  "construction.ddd.test",
  "construction.spike.explore",
  "construction.spike.document",
  "construction.tdd.plan",
  "construction.tdd.report",
  "construction.worker",
  "verify.test-author",
  "verify.implementer",
  "verify.security-verifier",
  "verify.functional-verifier",
  "verify.edge-case-auditor",
  "verify.finding-refuter",
  "operations.build",
  "operations.deploy",
  "operations.verify",
  "operations.monitor",
];

// EN: Role definition names with the model of their frontmatter.
// RU: Имена определений ролей и модель из их frontmatter.
export const ROLE_MODELS: Readonly<Record<string, string>> = {
  "aidlc-test-author": "opus",
  "aidlc-implementer": "sonnet",
  "aidlc-security-verifier": "opus",
  "aidlc-functional-verifier": "opus",
  "aidlc-edge-case-auditor": "opus",
  "aidlc-finding-refuter": "opus",
};

// EN: Returns what `fn` throws; fails the test when nothing is thrown.
// RU: Возвращает то, что выбросила `fn`; тест падает, если ничего не выброшено.
export function thrown(fn: () => unknown): unknown {
  try {
    fn();
  } catch (error) {
    return error;
  }
  throw new Error("expected the call to throw");
}

// EN: Asserts a `ModelConfigError` and returns it.
// RU: Проверяет, что выброшена `ModelConfigError`, и возвращает ее.
export function configError(fn: () => unknown): ModelConfigError {
  const error = thrown(fn);
  expect(error).toBeInstanceOf(ModelConfigError);
  return error as ModelConfigError;
}
