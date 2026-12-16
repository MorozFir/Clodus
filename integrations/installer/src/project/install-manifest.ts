// EN: Project install manifest `.clodus/install-manifest.json`: package version, selected clients, target hashes.
// RU: Манифест установки проекта `.clodus/install-manifest.json`: версия пакета, выбранные клиенты, хэши целей.

import { createHash } from "node:crypto";
import { readFileSync, statSync } from "node:fs";
import { isAbsolute, join, posix, relative, resolve } from "node:path";

/**
 * EN: Path of the install manifest relative to the project root.
 * RU: Путь манифеста установки относительно корня проекта.
 */
export const INSTALL_MANIFEST_PATH = ".clodus/install-manifest.json";

/**
 * EN: Schema tag of the install manifest.
 * RU: Тег схемы манифеста установки.
 */
export const INSTALL_MANIFEST_SCHEMA = "clodus-install-manifest/v1";

/**
 * EN: One installed file: hash of the template content that was written.
 * RU: Один установленный файл: хэш записанного содержимого шаблона.
 */
export interface InstalledFile {
  readonly hash: string;
}

/**
 * EN: Content of the install manifest; `files` is keyed by the target path.
 * RU: Содержимое манифеста установки; `files` индексируется путем цели.
 */
export interface InstallManifest {
  readonly schema: typeof INSTALL_MANIFEST_SCHEMA;
  readonly version: string;
  readonly clients: readonly string[];
  readonly files: Readonly<Record<string, InstalledFile>>;
}

/**
 * EN: Raised when the install manifest or a target path is malformed or unsafe.
 * RU: Выбрасывается, когда манифест установки или путь цели некорректны или небезопасны.
 */
export class InstallManifestError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = "InstallManifestError";
  }
}

/**
 * EN: SHA-256 of the bytes, lowercase hex.
 * RU: SHA-256 от байтов, шестнадцатеричная строка в нижнем регистре.
 */
export function hashBytes(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}

/**
 * EN: Resolves a relative POSIX target against the project root; refuses paths that leave the root.
 * RU: Разрешает относительную цель в стиле POSIX от корня проекта; отвергает пути за пределами корня.
 */
export function resolveTarget(projectRoot: string, target: string): string {
  const root = resolve(projectRoot);
  const full = resolve(root, ...target.split("/"));
  const rel = relative(root, full);
  const unsafe =
    target === "" ||
    isAbsolute(target) ||
    target.includes("\\") ||
    posix.normalize(target).startsWith("..") ||
    rel === "" ||
    rel.startsWith("..") ||
    isAbsolute(rel);
  if (unsafe) {
    throw new InstallManifestError(`unsafe target path ${JSON.stringify(target)}`);
  }
  return join(root, rel);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * EN: Parses and validates the install manifest text.
 * RU: Разбирает и проверяет текст манифеста установки.
 */
export function parseInstallManifest(text: string): InstallManifest {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch (cause) {
    throw new InstallManifestError("install manifest is not valid JSON", {
      cause,
    });
  }
  if (!isRecord(data) || data["schema"] !== INSTALL_MANIFEST_SCHEMA) {
    throw new InstallManifestError("install manifest has an unknown schema");
  }
  const { version, clients, files } = data;
  if (
    typeof version !== "string" ||
    !Array.isArray(clients) ||
    !clients.every((client) => typeof client === "string") ||
    !isRecord(files)
  ) {
    throw new InstallManifestError("install manifest is malformed");
  }
  const parsed: Record<string, InstalledFile> = {};
  for (const [target, entry] of Object.entries(files)) {
    if (
      !isRecord(entry) ||
      typeof entry["hash"] !== "string" ||
      !/^[0-9a-f]{64}$/.test(entry["hash"])
    ) {
      throw new InstallManifestError(`malformed entry for ${target}`);
    }
    // EN: Validates the path only; the result is discarded.
    // RU: Проверяется только путь; результат отбрасывается.
    resolveTarget("/", target);
    parsed[target] = { hash: entry["hash"] };
  }
  return {
    schema: INSTALL_MANIFEST_SCHEMA,
    version,
    clients,
    files: parsed,
  };
}

/**
 * EN: Reads the install manifest of the project; undefined when it does not exist.
 * RU: Читает манифест установки проекта; undefined, если его нет.
 */
export function readInstallManifest(
  projectRoot: string,
): InstallManifest | undefined {
  const path = resolveTarget(projectRoot, INSTALL_MANIFEST_PATH);
  if (statSync(path, { throwIfNoEntry: false }) === undefined) {
    return undefined;
  }
  return parseInstallManifest(readFileSync(path, "utf8"));
}

/**
 * EN: Deterministic serialization: targets sorted, two-space indent, trailing newline.
 * RU: Детерминированная сериализация: цели отсортированы, отступ в два пробела, перевод строки в конце.
 */
export function serializeInstallManifest(manifest: InstallManifest): string {
  const files: Record<string, InstalledFile> = {};
  for (const target of Object.keys(manifest.files).sort()) {
    files[target] = { hash: manifest.files[target]?.hash ?? "" };
  }
  return `${JSON.stringify(
    {
      schema: manifest.schema,
      version: manifest.version,
      clients: [...manifest.clients].sort(),
      files,
    },
    null,
    2,
  )}\n`;
}
