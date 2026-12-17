// EN: Project root, configuration layers and bolt files shared by the commands of `aidlc-models`.
// RU: Корень проекта, слои конфигурации и файлы болтов, общие для команд `aidlc-models`.
import { existsSync, lstatSync, statSync } from "node:fs";
import { dirname, join, relative, sep } from "node:path";
import {
  readFrontmatter,
  type FrontmatterDocument,
} from "../../shared/frontmatter.js";
import {
  CATALOGUE_PATH,
  catalogueStageKeys,
  loadBuiltinCatalogue,
} from "../catalog/catalogue.js";
import type { Catalogue } from "../catalog/types.js";
import { ModelConfigError } from "../config/errors.js";
import { loadPersonalSettings } from "../config/personal.js";
import { loadProjectRules } from "../config/project.js";
import { TIERS } from "../config/scales.js";
import type { PersonalSettings, ProjectRules } from "../config/types.js";
import { tierCandidates } from "../resolve/availability.js";
import { readBoltModels } from "../resolve/bolt.js";
import { readBoltPin } from "../resolve/pin.js";
import { chooseClient, effectiveProfile } from "../resolve/resolve.js";
import type { BoltModels, ResolveContext } from "../resolve/types.js";
import { ModelsInputError } from "./errors.js";

export const PROJECT_FILE = "memory-bank/model-selection.yaml";
export const PERSONAL_FILE = "memory-bank/model-selection.local.yaml";
export const AGENTS_DIR = ".claude/agents";
export const BOLTS_DIR = "memory-bank/bolts";

const BOLT_ID = /^[a-z0-9][a-z0-9-]*$/;

// EN: Layers of one root before a client or a bolt is chosen.
// RU: Слои одного корня до выбора клиента или болта.
export interface Layers {
  readonly root: string;
  readonly catalogue: Catalogue;
  readonly project: ProjectRules;
  readonly personal: PersonalSettings;
  readonly agentsDir: string;
}

// EN: A bolt of the root read from `bolt.md`.
// RU: Болт корня, прочитанный из `bolt.md`.
export interface LoadedBolt {
  readonly id: string;
  readonly dir: string;
  readonly file: string;
  readonly type: string;
  readonly models: BoltModels;
  readonly warnings: readonly string[];
}

/**
 * EN: The nearest ancestor of `cwd` (inclusive) that holds the built-in catalogue; none is a configuration error.
 * RU: Ближайший предок `cwd` (включая сам каталог), содержащий встроенный каталог; отсутствие - ошибка конфигурации.
 */
export function findRoot(cwd: string): string {
  let current = cwd;
  for (;;) {
    if (existsSync(join(current, CATALOGUE_PATH))) {
      return current;
    }
    const parent = dirname(current);
    if (parent === current) {
      throw new ModelConfigError(CATALOGUE_PATH, [
        {
          path: "",
          message: `catalogue file not found in ${cwd} or any parent directory`,
        },
      ]);
    }
    current = parent;
  }
}

/**
 * EN: Loads the catalogue, the project rules and the personal settings of the root of `cwd`.
 * RU: Загружает каталог, правила проекта и персональные настройки корня для `cwd`.
 */
export function loadLayers(cwd: string): Layers {
  const root = findRoot(cwd);
  const catalogue = loadBuiltinCatalogue(root);
  const options = { knownStages: catalogueStageKeys(catalogue) };
  return {
    root,
    catalogue,
    project: loadProjectRules(join(root, PROJECT_FILE), options),
    personal: loadPersonalSettings(join(root, PERSONAL_FILE), options),
    agentsDir: join(root, AGENTS_DIR),
  };
}

/**
 * EN: The context of the pipeline for a client; an unknown client is a `ModelConfigError`.
 * RU: Контекст конвейера для клиента; неизвестный клиент - это `ModelConfigError`.
 */
export function contextFor(layers: Layers, client?: string): ResolveContext {
  const context: ResolveContext = {
    catalogue: layers.catalogue,
    project: layers.project,
    personal: layers.personal,
    agentsDir: layers.agentsDir,
    ...(client === undefined ? {} : { client }),
  };
  chooseClient(context);
  return context;
}

/**
 * EN: Checks that a bolt id is a plain path segment (lower-case letters, digits and dashes).
 * RU: Проверяет, что идентификатор болта - простой сегмент пути (строчные буквы, цифры и дефисы).
 */
export function checkBoltId(id: string): string {
  if (!BOLT_ID.test(id)) {
    throw new ModelsInputError(
      `invalid bolt id ${JSON.stringify(id)}; expected lower-case letters, digits and dashes`,
    );
  }
  return id;
}

// EN: A symbolic link at the path is refused: nothing is read or written through it.
// RU: Символическая ссылка по пути отвергается: через нее ничего не читается и не пишется.
function refuseLink(path: string): void {
  let linked: boolean;
  try {
    linked = lstatSync(path).isSymbolicLink();
  } catch {
    return;
  }
  if (linked) {
    throw new ModelConfigError(path, [
      { path: "", message: "must not be a symbolic link" },
    ]);
  }
}

/**
 * EN: Directory and `bolt.md` of a bolt; a missing directory or file is a `ModelConfigError` naming the path.
 * RU: Каталог и `bolt.md` болта; отсутствие каталога или файла - `ModelConfigError` с путем.
 */
export function boltPaths(
  root: string,
  id: string,
): { dir: string; file: string } {
  const dir = join(root, BOLTS_DIR, checkBoltId(id));
  const file = join(dir, "bolt.md");
  for (const path of [dir, file]) {
    refuseLink(path);
  }
  if (!existsSync(file) || !statSync(file).isFile()) {
    throw new ModelConfigError(file, [
      { path: "", message: `bolt file not found for bolt ${id}` },
    ]);
  }
  return { dir, file };
}

/**
 * EN: Parsed frontmatter document of a bolt file; read errors become a `ModelConfigError` naming the file.
 * RU: Разобранный документ frontmatter файла болта; ошибки чтения превращаются в `ModelConfigError` с именем файла.
 */
export async function readBoltDocument(
  file: string,
): Promise<FrontmatterDocument> {
  try {
    return await readFrontmatter(file);
  } catch (error) {
    throw new ModelConfigError(
      file,
      [
        {
          path: "",
          message: `cannot read the frontmatter: ${error instanceof Error ? error.message : String(error)}`,
        },
      ],
      { cause: error },
    );
  }
}

// EN: Re-raises an error of the core bolt reader (which names the constant `bolt.md`) with the real file path.
// RU: Повторно бросает ошибку чтения болта из ядра (оно называет константу `bolt.md`) с настоящим путем файла.
export function withBoltFile<T>(file: string, read: () => T): T {
  try {
    return read();
  } catch (error) {
    throw rewrapBoltError(file, error);
  }
}

/**
 * EN: The same re-raise for asynchronous work.
 * RU: Тот же повторный выброс для асинхронной работы.
 */
export async function withBoltFileAsync<T>(
  file: string,
  work: () => Promise<T>,
): Promise<T> {
  try {
    return await work();
  } catch (error) {
    throw rewrapBoltError(file, error);
  }
}

function rewrapBoltError(file: string, error: unknown): unknown {
  return error instanceof ModelConfigError && error.file === "bolt.md"
    ? new ModelConfigError(file, error.issues, { cause: error })
    : error;
}

/**
 * EN: Models of all tiers of the effective profile of the chosen client.
 * RU: Модели всех уровней эффективного профиля выбранного клиента.
 */
export function clientModels(context: ResolveContext): {
  client: string;
  models: Set<string>;
} {
  const client = chooseClient(context);
  const profile = effectiveProfile(context, client);
  return {
    client,
    models: new Set(TIERS.flatMap((tier) => tierCandidates(profile, tier))),
  };
}

/**
 * EN: Reads a bolt: complexity, pin (including the legacy `executor`) and type.
 * RU: Читает болт: сложность, пин (включая устаревший `executor`) и тип.
 */
export async function loadBolt(
  layers: Layers,
  context: ResolveContext,
  id: string,
): Promise<LoadedBolt> {
  const { dir, file } = boltPaths(layers.root, id);
  const data = (await readBoltDocument(file)).data;
  const knownStages = catalogueStageKeys(layers.catalogue);
  const { client, models: knownModels } = clientModels(context);
  const read = withBoltFile(file, () => ({
    models: readBoltModels(data, { knownStages }),
    pin: readBoltPin(data, { knownStages, knownModels, client }),
  }));
  const type = data["type"];
  if (typeof type !== "string" || type === "") {
    throw new ModelConfigError(file, [
      { path: "type", message: "must be a non-empty string" },
    ]);
  }
  return {
    id,
    dir,
    file,
    type,
    models: {
      complexity: read.models.complexity,
      pin: read.pin.pin,
      type,
      legacyPin: read.pin.legacy,
      notes: read.pin.notes,
    },
    warnings: read.pin.warnings,
  };
}

/**
 * EN: Path relative to the root with `/` separators.
 * RU: Путь относительно корня с разделителями `/`.
 */
export function relativeTo(root: string, path: string): string {
  return relative(root, path).split(sep).join("/");
}
