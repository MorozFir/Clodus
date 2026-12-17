import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { Document, parseDocument } from "yaml";
import { compileGlob } from "../shared/glob.js";
import {
  mapSources,
  validateRules,
  type MappingResult,
  type MappingRule,
} from "./mapping.js";
import { CollisionError, ProvenanceError } from "./sync-errors.js";

// EN: `third_party/specsmd/UPSTREAM.yaml` model, validation and comment-preserving rewrite (design 3.2).
// RU: Модель `third_party/specsmd/UPSTREAM.yaml`, проверка и перезапись с сохранением комментариев (дизайн 3.2).

export const MANIFEST_RELATIVE_PATH = "third_party/specsmd/UPSTREAM.yaml";
export const MANIFEST_SCHEMA = "specsmd-vendor/v1";

export interface FileEntry {
  readonly sha256: string;
  readonly mode: string;
}

export interface PatchEntry {
  readonly id: string;
  readonly file: string;
  readonly summary: string;
  readonly rationale: string;
  readonly targets: readonly string[];
  readonly base_sha256: Readonly<Record<string, string>>;
  readonly result_sha256: Readonly<Record<string, string>>;
  readonly upstreamable: boolean;
}

export interface UpstreamInfo {
  readonly repository: string;
  readonly package: string;
  readonly version: string;
  readonly ref: string;
  readonly commit: string;
  readonly subdir: string;
  readonly tree: string;
  readonly npm: { readonly tarball_shasum: string; readonly git_head: string };
  readonly fetched_at: string;
}

export interface Manifest {
  readonly schema: string;
  readonly upstream: UpstreamInfo;
  readonly pristine: {
    readonly path: string;
    readonly files: Readonly<Record<string, FileEntry>>;
  };
  readonly mapping: readonly MappingRule[];
  readonly patches: readonly PatchEntry[];
  readonly overlay: readonly string[];
  readonly installed_manifest: {
    readonly path: string;
    readonly tools: readonly string[];
  };
  readonly requirements: {
    readonly node: string;
    readonly script_dependencies: readonly string[];
  };
}

export interface Collision {
  readonly path: string;
  readonly glob: string;
}

const KEBAB = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const SHA256 = /^[0-9a-f]{64}$/;
const MODE = /^100(?:644|755)$/;

type Dict = Record<string, unknown>;

function isDict(value: unknown): value is Dict {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

class Reader {
  readonly issues: string[] = [];

  string(
    parent: unknown,
    key: string,
    path: string,
    fallback?: string,
  ): string {
    const value = isDict(parent) ? parent[key] : undefined;
    if (typeof value === "string") {
      return value;
    }
    if (value === undefined && fallback !== undefined) {
      return fallback;
    }
    this.issues.push(
      `${path}: ${value === undefined ? "missing" : "must be a string (quote versions and hashes)"}`,
    );
    return fallback ?? "";
  }

  strings(parent: unknown, key: string, path: string): string[] {
    const value = isDict(parent) ? parent[key] : undefined;
    if (
      Array.isArray(value) &&
      value.every((item) => typeof item === "string")
    ) {
      return value;
    }
    this.issues.push(
      `${path}: ${value === undefined ? "missing" : "must be a list of strings"}`,
    );
    return [];
  }

  dict(parent: unknown, key: string, path: string): Dict {
    const value = isDict(parent) ? parent[key] : undefined;
    if (isDict(value)) {
      return value;
    }
    this.issues.push(
      `${path}: ${value === undefined ? "missing" : "must be a mapping"}`,
    );
    return {};
  }

  stringMap(
    parent: unknown,
    key: string,
    path: string,
  ): Record<string, string> {
    const value = isDict(parent) ? parent[key] : undefined;
    const result: Record<string, string> = {};
    if (!isDict(value)) {
      this.issues.push(
        `${path}: ${value === undefined ? "missing" : "must be a mapping"}`,
      );
      return result;
    }
    for (const [name, item] of Object.entries(value)) {
      if (typeof item === "string") {
        result[name] = item;
      } else {
        this.issues.push(`${path}.${name}: must be a string`);
      }
    }
    return result;
  }
}

function readManifest(raw: unknown): { manifest: Manifest; issues: string[] } {
  const r = new Reader();
  const root = isDict(raw) ? raw : {};
  const schema = r.string(root, "schema", "schema");
  if (schema !== "" && schema !== MANIFEST_SCHEMA) {
    r.issues.push(
      `schema: unknown value "${schema}", expected ${MANIFEST_SCHEMA}`,
    );
  }
  const up = r.dict(root, "upstream", "upstream");
  const npm = r.dict(up, "npm", "upstream.npm");
  const upstream: UpstreamInfo = {
    repository: r.string(up, "repository", "upstream.repository"),
    package: r.string(up, "package", "upstream.package"),
    version: r.string(up, "version", "upstream.version"),
    ref: r.string(up, "ref", "upstream.ref"),
    commit: r.string(up, "commit", "upstream.commit"),
    subdir: r.string(up, "subdir", "upstream.subdir"),
    tree: r.string(up, "tree", "upstream.tree"),
    npm: {
      tarball_shasum: r.string(
        npm,
        "tarball_shasum",
        "upstream.npm.tarball_shasum",
      ),
      git_head: r.string(npm, "git_head", "upstream.npm.git_head"),
    },
    fetched_at: r.string(up, "fetched_at", "upstream.fetched_at"),
  };
  const pr = r.dict(root, "pristine", "pristine");
  const rawFiles = r.dict(pr, "files", "pristine.files");
  const files: Record<string, FileEntry> = {};
  for (const [name, entry] of Object.entries(rawFiles)) {
    const sha256 = isDict(entry) ? entry["sha256"] : undefined;
    const mode = isDict(entry) ? entry["mode"] : undefined;
    if (
      typeof sha256 !== "string" ||
      !SHA256.test(sha256) ||
      typeof mode !== "string" ||
      !MODE.test(mode)
    ) {
      r.issues.push(
        `pristine.files["${name}"]: needs a 64-hex sha256 and a mode of 100644 or 100755`,
      );
      continue;
    }
    files[name] = { sha256, mode };
  }
  const rawMapping = root["mapping"];
  const mapping: MappingRule[] = [];
  if (!Array.isArray(rawMapping)) {
    r.issues.push("mapping: must be a list");
  } else {
    rawMapping.forEach((item: unknown, index) => {
      const path = `mapping[${String(index)}]`;
      mapping.push({
        from: r.string(item, "from", `${path}.from`),
        to: r.strings(item, "to", `${path}.to`),
      });
    });
  }
  const rawPatches = root["patches"];
  const patches: PatchEntry[] = [];
  if (!Array.isArray(rawPatches)) {
    r.issues.push("patches: must be a list");
  } else {
    rawPatches.forEach((item: unknown, index) => {
      const path = `patches[${String(index)}]`;
      const upstreamable = isDict(item) ? item["upstreamable"] : undefined;
      patches.push({
        id: r.string(item, "id", `${path}.id`),
        file: r.string(item, "file", `${path}.file`),
        summary: r.string(item, "summary", `${path}.summary`, ""),
        rationale: r.string(item, "rationale", `${path}.rationale`, ""),
        targets: r.strings(item, "targets", `${path}.targets`),
        base_sha256: r.stringMap(item, "base_sha256", `${path}.base_sha256`),
        result_sha256: r.stringMap(
          item,
          "result_sha256",
          `${path}.result_sha256`,
        ),
        upstreamable: upstreamable === true,
      });
    });
  }
  const im = r.dict(root, "installed_manifest", "installed_manifest");
  const rq = r.dict(root, "requirements", "requirements");
  const manifest: Manifest = {
    schema,
    upstream,
    pristine: { path: r.string(pr, "path", "pristine.path"), files },
    mapping,
    patches,
    overlay: r.strings(root, "overlay", "overlay"),
    installed_manifest: {
      path: r.string(im, "path", "installed_manifest.path"),
      tools: r.strings(im, "tools", "installed_manifest.tools"),
    },
    requirements: {
      node: r.string(rq, "node", "requirements.node"),
      script_dependencies: r.strings(
        rq,
        "script_dependencies",
        "requirements.script_dependencies",
      ),
    },
  };
  return { manifest, issues: r.issues };
}

function quote(text: string): string {
  return JSON.stringify(text);
}

export class ManifestDocument {
  private cached: Manifest;
  private cachedMapping: MappingResult | undefined;

  private constructor(
    private readonly document: Document,
    manifest: Manifest,
    readonly file: string,
  ) {
    this.cached = manifest;
  }

  /**
   * EN: Parses manifest text; throws `ProvenanceError` (exit 5) for YAML errors and shape violations.
   * RU: Разбирает текст манифеста; `ProvenanceError` (код 5) при ошибках YAML и нарушении структуры.
   */
  static parse(
    text: string,
    file: string = MANIFEST_RELATIVE_PATH,
  ): ManifestDocument {
    const document = parseDocument(text);
    if (document.errors.length > 0) {
      throw new ProvenanceError(
        `${file}: invalid YAML: ${document.errors.map((error) => error.message.split("\n")[0]).join("; ")}`,
      );
    }
    const { manifest, issues } = readManifest(document.toJS());
    if (issues.length > 0) {
      throw new ProvenanceError(
        `${file}: invalid manifest:\n- ${issues.join("\n- ")}`,
      );
    }
    return new ManifestDocument(document, manifest, file);
  }

  get manifest(): Manifest {
    return this.cached;
  }

  private refresh(): void {
    const { manifest, issues } = readManifest(this.document.toJS());
    if (issues.length > 0) {
      throw new ProvenanceError(
        `${this.file}: invalid manifest after update:\n- ${issues.join("\n- ")}`,
      );
    }
    this.cached = manifest;
    this.cachedMapping = undefined;
  }

  /**
   * EN: Mapping of the pristine inventory (target -> source).
   * RU: Отображение инвентаря pristine (цель -> источник).
   */
  mapped(): MappingResult {
    this.cachedMapping ??= mapSources(
      this.cached.mapping,
      Object.keys(this.cached.pristine.files),
    );
    return this.cachedMapping;
  }

  /**
   * EN: Validation rules of design 3.2 that need no file access; empty when valid.
   * RU: Правила проверки из раздела 3.2 дизайна, не требующие доступа к файлам; пусто, если все верно.
   */
  problems(): string[] {
    const m = this.cached;
    const out: string[] = [...validateRules(m.mapping)];
    const mapped = this.mapped();
    for (const source of mapped.unmapped) {
      out.push(
        `pristine file "${source}" is not covered by the mapping (mapping must be total)`,
      );
    }
    for (const clash of mapped.collisions) {
      out.push(
        `target "${clash.target}" is produced by several sources: ${clash.sources.join(", ")} (mapping must be injective)`,
      );
    }
    const seen = new Set<string>();
    for (const patch of m.patches) {
      if (!KEBAB.test(patch.id)) {
        out.push(`patch id "${patch.id}" must be kebab-case`);
      }
      if (seen.has(patch.id)) {
        out.push(`duplicate patch id "${patch.id}"`);
      }
      seen.add(patch.id);
      if (patch.targets.length === 0) {
        out.push(`patch "${patch.id}" has no targets`);
      }
      for (const target of patch.targets) {
        if (!mapped.targets.has(target)) {
          out.push(
            `target "${target}" of patch "${patch.id}" is not a mapped path`,
          );
        }
      }
      for (const field of ["base_sha256", "result_sha256"] as const) {
        const keys = Object.keys(patch[field]).sort();
        if (
          JSON.stringify(keys) !== JSON.stringify([...patch.targets].sort())
        ) {
          out.push(
            `patch "${patch.id}": ${field} must have exactly the keys of targets`,
          );
        }
        for (const [key, value] of Object.entries(patch[field])) {
          if (!SHA256.test(value)) {
            out.push(`patch "${patch.id}": ${field}["${key}"] is not a sha256`);
          }
        }
      }
      if (
        patch.file === "" ||
        patch.file.startsWith("/") ||
        patch.file.split("/").includes("..")
      ) {
        out.push(`patch "${patch.id}": file must be a relative path`);
      }
    }
    for (const glob of m.overlay) {
      try {
        compileGlob(glob);
      } catch (error) {
        out.push((error as Error).message);
      }
    }
    return out;
  }

  /**
   * EN: Overlay globs that match mapped target paths.
   * RU: Glob-шаблоны overlay, совпадающие с отображенными целевыми путями.
   */
  collisions(): Collision[] {
    const found: Collision[] = [];
    for (const path of [...this.mapped().targets.keys()].sort()) {
      for (const glob of this.cached.overlay) {
        try {
          if (compileGlob(glob).test(path)) {
            found.push({ path, glob });
            break;
          }
        } catch {
          // EN: Invalid globs are reported by `problems`. RU: Некорректные glob сообщаются в `problems`.
        }
      }
    }
    return found;
  }

  requireValid(): void {
    const problems = this.problems();
    if (problems.length > 0) {
      throw new ProvenanceError(
        `${this.file}: invalid manifest:\n- ${problems.join("\n- ")}`,
      );
    }
  }

  requireNoCollisions(): void {
    const collisions = this.collisions();
    if (collisions.length > 0) {
      throw new CollisionError(
        `overlay collides with mapped upstream paths: ${collisions.map((item) => `${item.path} (${item.glob})`).join(", ")}`,
        collisions.map((item) => item.path),
      );
    }
  }

  setPatches(entries: readonly PatchEntry[]): void {
    const plain = entries.map((entry) => ({
      id: entry.id,
      file: entry.file,
      summary: entry.summary,
      rationale: entry.rationale,
      targets: [...entry.targets],
      base_sha256: { ...entry.base_sha256 },
      result_sha256: { ...entry.result_sha256 },
      upstreamable: entry.upstreamable,
    }));
    this.document.set("patches", this.document.createNode(plain));
    this.refresh();
  }

  setUpstream(upstream: UpstreamInfo): void {
    for (const [key, value] of Object.entries(upstream)) {
      if (key === "npm") {
        this.document.setIn(
          ["upstream", "npm", "tarball_shasum"],
          upstream.npm.tarball_shasum,
        );
        this.document.setIn(
          ["upstream", "npm", "git_head"],
          upstream.npm.git_head,
        );
      } else {
        this.document.setIn(["upstream", key], value);
      }
    }
    this.refresh();
  }

  setPristineFiles(files: Readonly<Record<string, FileEntry>>): void {
    const text = Object.keys(files)
      .sort()
      .map((name) => {
        const entry = files[name] as FileEntry;
        return `${quote(name)}: { sha256: ${quote(entry.sha256)}, mode: ${quote(entry.mode)} }`;
      })
      .join("\n");
    const node = parseDocument(text === "" ? "{}" : text).contents;
    this.document.setIn(["pristine", "files"], node);
    this.refresh();
  }

  toString(): string {
    return this.document.toString({ lineWidth: 0 });
  }
}

/**
 * EN: Reads `third_party/specsmd/UPSTREAM.yaml` below the repository root.
 * RU: Читает `third_party/specsmd/UPSTREAM.yaml` в корне репозитория.
 */
export async function loadManifest(root: string): Promise<ManifestDocument> {
  let text: string;
  try {
    text = await readFile(join(root, MANIFEST_RELATIVE_PATH), "utf8");
  } catch (error) {
    throw new ProvenanceError(`manifest not found: ${MANIFEST_RELATIVE_PATH}`, {
      cause: error,
    });
  }
  return ManifestDocument.parse(text);
}
