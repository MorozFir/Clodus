// EN: Shared helpers of the discovery tests: fixture roots with a fake client, probe log and candidate files.
// RU: Общие помощники тестов обнаружения моделей: корни-фикстуры с фиктивным клиентом, журнал проверок и файлы кандидатов.
import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { SPECSMD } from "../catalog/test-helpers.js";
import { makeTempDir } from "../../shared/test-helpers.js";

export { cleanupTempDirs, makeTempDir } from "../../shared/test-helpers.js";

export const DISCOVER_FIXTURES = join(
  SPECSMD,
  "testdata",
  "models",
  "discover",
);
export const DISCOVER_BASE = join(DISCOVER_FIXTURES, "base");
export const SCRIPTS_DIR = join(DISCOVER_FIXTURES, "scripts");
export const FAKE_CLIENT = join(SCRIPTS_DIR, "fake-client.mjs");
export const FAKE_LIST = join(SCRIPTS_DIR, "fake-list.mjs");
export const CANDIDATE_DIR = join(DISCOVER_FIXTURES, "candidates");

export const CATALOGUE_REL = ".specsmd/aidlc/model-catalog.yaml";
export const PROJECT_REL = "memory-bank/model-selection.yaml";
export const PERSONAL_REL = "memory-bank/model-selection.local.yaml";

// EN: Text the fake client prints; no stored file or output of the tool may contain it.
// RU: Текст, который печатает фиктивный клиент; ни один записанный файл и ни один вывод утилиты не должен его содержать.
export const PROBE_MARKER = "PROBE-OUTPUT-MARKER-7f3a91";

// EN: Copy of the base fixture root in a temporary directory with the script directory put into the catalogue.
// RU: Копия базового корня-фикстуры во временном каталоге с каталогом скриптов в каталоге клиентов.
export function makeRoot(): string {
  const root = makeTempDir("aidlc-models-discover-");
  cpSync(DISCOVER_BASE, root, { recursive: true });
  const catalogue = join(root, CATALOGUE_REL);
  writeFileSync(
    catalogue,
    readFileSync(catalogue, "utf8").replaceAll("@SCRIPTS@", SCRIPTS_DIR),
  );
  return root;
}

export const readIn = (root: string, relative: string): string =>
  readFileSync(join(root, relative), "utf8");

export function writeIn(root: string, relative: string, text: string): string {
  const file = join(root, relative);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
  return file;
}

export const existsIn = (root: string, relative: string): boolean =>
  existsSync(join(root, relative));

// EN: Log file of the fake client (in a fresh temporary directory) and the lines it recorded.
// RU: Файл журнала фиктивного клиента (во временном каталоге) и записанные им строки.
export function makeLog(name = "client.log"): string {
  return join(makeTempDir("aidlc-models-log-"), name);
}

export function readLog(file: string): unknown[] {
  if (!existsSync(file)) {
    return [];
  }
  return readFileSync(file, "utf8")
    .split("\n")
    .filter((line) => line !== "")
    .map((line) => JSON.parse(line) as unknown);
}

// EN: Candidate file in a temporary directory with the given text; returns its path.
// RU: Файл кандидатов во временном каталоге с заданным текстом; возвращает его путь.
export function candidateFile(text: string, name = "candidates.yaml"): string {
  const file = join(makeTempDir("aidlc-models-cand-"), name);
  writeFileSync(file, text);
  return file;
}

// EN: Project file text with one client holding a `discovered_at` and optional `discovery` block.
// RU: Текст файла проекта с одним клиентом, у которого есть `discovered_at`, и необязательным блоком `discovery`.
export function projectText(options: {
  discoveredAt?: string;
  maxAgeDays?: number;
}): string {
  return [
    "schema: aidlc-models/v1",
    "default_client: client-a",
    ...(options.maxAgeDays === undefined
      ? []
      : ["discovery:", `  max_age_days: ${String(options.maxAgeDays)}`]),
    "clients:",
    "  client-a:",
    ...(options.discoveredAt === undefined
      ? []
      : [`    discovered_at: ${options.discoveredAt}`]),
    "    tiers:",
    "      fast: { models: [model-a] }",
    "      standard: { models: [model-b] }",
    "      deep: { models: [model-c] }",
    "",
  ].join("\n");
}

// EN: Timestamp `YYYY-MM-DDTHH:MM:SSZ` of `days` days before `now`.
// RU: Метка времени `YYYY-MM-DDTHH:MM:SSZ` за `days` суток до `now`.
export function daysBefore(now: number, days: number): string {
  return new Date(now - days * 86_400_000)
    .toISOString()
    .replace(/\.\d{3}Z$/, "Z");
}
