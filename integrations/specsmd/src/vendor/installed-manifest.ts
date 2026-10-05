import { parse } from "yaml";

// EN: The upstream installer manifest `.specsmd/manifest.yaml` (`flow`, `version`, `installed_at`, `tools`).
// RU: Манифест установщика upstream `.specsmd/manifest.yaml` (`flow`, `version`, `installed_at`, `tools`).

export interface InstalledManifestData {
  readonly flow: string;
  readonly version: string;
  readonly tools: readonly string[];
}

function scalar(version: string): string {
  return /^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/.test(version)
    ? version
    : `'${version.replace(/'/g, "''")}'`;
}

/**
 * EN: Text in the upstream format; `installed_at` is a quoted string because upstream reads it with a YAML 1.1 parser.
 * RU: Текст в формате upstream; `installed_at` - строка в кавычках, так как upstream читает ее парсером YAML 1.1.
 */
export function renderInstalledManifest(
  data: InstalledManifestData,
  installedAt: Date,
): string {
  return [
    `flow: ${data.flow}`,
    `version: ${scalar(data.version)}`,
    `installed_at: '${installedAt.toISOString()}'`,
    "tools:",
    ...data.tools.map((tool) => `  - ${tool}`),
    "",
  ].join("\n");
}

/**
 * EN: True when existing text already describes the same flow, version and tools.
 * RU: True, если существующий текст уже описывает тот же поток, версию и инструменты.
 */
export function sameInstalledManifest(
  text: string,
  data: InstalledManifestData,
): boolean {
  let parsed: unknown;
  try {
    parsed = parse(text);
  } catch {
    return false;
  }
  if (typeof parsed !== "object" || parsed === null) {
    return false;
  }
  const record = parsed as Record<string, unknown>;
  return (
    record["flow"] === data.flow &&
    String(record["version"]) === data.version &&
    Array.isArray(record["tools"]) &&
    JSON.stringify(record["tools"]) === JSON.stringify(data.tools) &&
    record["installed_at"] !== undefined
  );
}
