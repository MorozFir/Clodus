// EN: Fixture builders for the vendoring tests; excluded from the build and from coverage.
// RU: Построители фикстур для тестов вендоринга; исключены из сборки и покрытия.
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  chmodSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, posix } from "node:path";
import {
  gitSync,
  makeRepo,
  makeTempDir,
  PACKAGE_ROOT,
  writeFiles,
} from "../shared/test-helpers.js";
import {
  applyFilePatch,
  diffFile,
  formatPatch,
  type FilePatch,
} from "./patch.js";

export type Files = Record<string, string>;

export const FIXTURE_ROOT = join(
  PACKAGE_ROOT,
  "testdata",
  "specsmd-vendoring-sync-cli",
);

export function sha(content: string | Uint8Array): string {
  return createHash("sha256").update(content).digest("hex");
}

/**
 * EN: All files below a directory (relative POSIX path -> text).
 * RU: Все файлы каталога (относительный POSIX-путь -> текст).
 */
export function readTree(
  dir: string,
  skip: readonly string[] = [".git"],
): Files {
  const out: Files = {};
  const walk = (relative: string): void => {
    for (const name of readdirSync(join(dir, relative)).sort()) {
      const path = posix.join(relative, name);
      if (skip.includes(name)) {
        continue;
      }
      if (statSync(join(dir, path)).isDirectory()) {
        walk(path);
      } else {
        out[path] = readFileSync(join(dir, path), "utf8");
      }
    }
  };
  walk("");
  return out;
}

/**
 * EN: Hash snapshot of a work tree, ignoring `.git`; used to prove that a command wrote nothing.
 * RU: Снимок хешей рабочего дерева без `.git`; доказывает, что команда ничего не записала.
 */
export function snapshot(dir: string): Record<string, string> {
  return Object.fromEntries(
    Object.entries(readTree(dir)).map(([path, content]) => [
      path,
      sha(content),
    ]),
  );
}

export function fixtureTree(name = "upstream-v1"): Files {
  return readTree(join(FIXTURE_ROOT, name));
}

export const MAPPING_YAML = `mapping:
  - from: "commands/{name}.md"
    to:
      - ".claude/commands/specsmd-{name}.md"
      - ".claude/agents/specsmd-{name}.md"
  - from: "{path}"
    to:
      - ".specsmd/aidlc/{path}"`;

export const OVERLAY_GLOBS = [
  ".specsmd/aidlc/templates/own/**",
  ".specsmd/aidlc/templates/own.md",
];

/**
 * EN: Maps pristine files to target paths exactly like the upstream installer (the fixture mapping).
 * RU: Отображает файлы pristine в целевые пути так же, как установщик upstream (маппинг фикстуры).
 */
export function mapFixture(pristine: Files): Files {
  const out: Files = {};
  for (const [path, content] of Object.entries(pristine)) {
    const match = /^commands\/([^/]+)\.md$/.exec(path);
    if (match !== null) {
      out[`.claude/commands/specsmd-${match[1] ?? ""}.md`] = content;
      out[`.claude/agents/specsmd-${match[1] ?? ""}.md`] = content;
    } else {
      out[`.specsmd/aidlc/${path}`] = content;
    }
  }
  return out;
}

export interface PatchSpec {
  readonly id: string;
  readonly summary: string;
  readonly rationale: string;
  readonly edits: Readonly<Record<string, (content: string) => string>>;
}

export const SYMBOLIC_IDS: PatchSpec = {
  id: "symbolic-ids",
  summary: "Replace ordinal ids with symbolic slugs",
  rationale: "Project rule on identifiers",
  edits: {
    ".specsmd/aidlc/skills/intro.md": (text) =>
      text
        .replace("{NNN}-{intent-name}", "{intent-slug}")
        .replace("{BBB}-{unit-name}", "{unit-slug}-{bolt-slug}"),
    ".specsmd/aidlc/memory-bank.yaml": (text) =>
      text.replace("{NNN}-{intent-name}", "{intent-slug}"),
  },
};

export const STALE_PATHS: PatchSpec = {
  id: "stale-paths",
  summary: "Fix stale paths",
  rationale: "Installed layout differs from the source layout",
  edits: {
    ".claude/commands/specsmd-alpha-role.md": (text) =>
      text.replace("src/flows/aidlc/agents/", ".specsmd/aidlc/agents/"),
    ".claude/agents/specsmd-alpha-role.md": (text) =>
      text.replace("src/flows/aidlc/agents/", ".specsmd/aidlc/agents/"),
  },
};

export const FRONTMATTER_NAME: PatchSpec = {
  id: "agent-frontmatter",
  summary: "Add the name field",
  rationale: "Required by the loader of role definition files",
  edits: {
    ".claude/agents/specsmd-alpha-role.md": (text) =>
      text.replace(
        "---\ndescription:",
        "---\nname: specsmd-alpha-role\ndescription:",
      ),
  },
};

export const ALL_PATCHES: readonly PatchSpec[] = [
  SYMBOLIC_IDS,
  STALE_PATHS,
  FRONTMATTER_NAME,
];

export interface BuiltPatch {
  readonly spec: PatchSpec;
  readonly text: string;
  readonly files: readonly FilePatch[];
  readonly base: Record<string, string>;
  readonly result: Record<string, string>;
}

/**
 * EN: Builds patch files and the expected target contents for a list of patch specifications.
 * RU: Строит файлы патчей и ожидаемое содержимое целей для списка спецификаций патчей.
 */
export function buildPatches(
  pristine: Files,
  specs: readonly PatchSpec[],
): { patches: BuiltPatch[]; targets: Files } {
  const state = mapFixture(pristine);
  const patches: BuiltPatch[] = [];
  for (const spec of specs) {
    const files: FilePatch[] = [];
    const base: Record<string, string> = {};
    const result: Record<string, string> = {};
    for (const [target, edit] of Object.entries(spec.edits)) {
      const before = state[target];
      if (before === undefined) {
        throw new Error(`fixture patch ${spec.id}: unknown target ${target}`);
      }
      const after = edit(before);
      const patch = diffFile(target, Buffer.from(before), Buffer.from(after));
      if (patch === undefined) {
        throw new Error(`fixture patch ${spec.id}: no change for ${target}`);
      }
      files.push(patch);
      base[target] = sha(before);
      result[target] = sha(after);
      state[target] = after;
    }
    patches.push({ spec, text: formatPatch(files), files, base, result });
  }
  return { patches, targets: state };
}

export interface ManifestOptions {
  readonly repository?: string;
  readonly commit?: string;
  readonly tree: string;
  readonly version?: string;
  readonly ref?: string;
  readonly patches?: readonly BuiltPatch[];
  readonly overlay?: readonly string[];
}

/**
 * EN: Text of `UPSTREAM.yaml` for a pristine tree and built patches.
 * RU: Текст `UPSTREAM.yaml` для дерева pristine и построенных патчей.
 */
export function manifestFor(pristine: Files, options: ManifestOptions): string {
  const files = Object.keys(pristine)
    .sort()
    .map(
      (path) =>
        `    "${path}": { sha256: "${sha(pristine[path] ?? "")}", mode: "100644" }`,
    )
    .join("\n");
  const patches =
    (options.patches ?? []).length === 0
      ? "patches: []"
      : `patches:\n${(options.patches ?? [])
          .map((patch) => {
            const targets = Object.keys(patch.base);
            return [
              `  - id: ${patch.spec.id}`,
              `    file: third_party/specsmd/patches/${patch.spec.id}.patch`,
              `    summary: ${JSON.stringify(patch.spec.summary)}`,
              `    rationale: ${JSON.stringify(patch.spec.rationale)}`,
              `    targets:`,
              ...targets.map((target) => `      - ${target}`),
              `    base_sha256:`,
              ...targets.map(
                (target) => `      ${target}: ${patch.base[target] ?? ""}`,
              ),
              `    result_sha256:`,
              ...targets.map(
                (target) => `      ${target}: ${patch.result[target] ?? ""}`,
              ),
              `    upstreamable: false`,
            ].join("\n");
          })
          .join("\n")}`;
  const commit = options.commit ?? "1".repeat(40);
  return `# EN: Fixture manifest.
# RU: Манифест фикстуры.
schema: specsmd-vendor/v1
upstream:
  repository: ${options.repository ?? "https://example.invalid/upstream.git"}
  package: specsmd
  version: "${options.version ?? "1"}"
  ref: "${options.ref ?? "v1"}"
  commit: "${commit}"
  subdir: src/flows/aidlc
  tree: "${options.tree}"
  npm:
    tarball_shasum: "${"2".repeat(40)}"
    git_head: "${commit}"
  fetched_at: 2026-10-05T14:15:14Z
pristine:
  path: third_party/specsmd/aidlc
  files:
${files}
${MAPPING_YAML}
${patches}
overlay:
${(options.overlay ?? OVERLAY_GLOBS).map((glob) => `  - "${glob}"`).join("\n")}
installed_manifest:
  path: .specsmd/manifest.yaml
  tools:
    - claude
requirements:
  node: ">=20.19"
  script_dependencies:
    - fs-extra
    - js-yaml
`;
}

export interface WorkspaceOptions {
  readonly pristine?: Files;
  readonly patches?: readonly PatchSpec[];
  /** EN: Write the materialized targets (default true). RU: Записать материализованные цели (по умолчанию true). */
  readonly materialized?: boolean;
  readonly repository?: string;
  readonly commit?: string;
  readonly version?: string;
  readonly ref?: string;
  readonly overlay?: readonly string[];
}

export interface Workspace {
  readonly root: string;
  readonly pristine: Files;
  /** EN: Expected content of every target (pristine + mapping + patches). RU: Ожидаемое содержимое каждой цели (pristine + маппинг + патчи). */
  readonly targets: Files;
  readonly patches: readonly BuiltPatch[];
  read(path: string): string;
  write(path: string, content: string): void;
}

export const INSTALLED_MANIFEST = `flow: aidlc
version: 1
installed_at: '2026-10-05T11:43:53.632Z'
tools:
  - claude
`;

/**
 * EN: Creates a repository with a pristine copy, manifest, patches and (optionally) materialized targets, all committed.
 * RU: Создает репозиторий с копией pristine, манифестом, патчами и (при необходимости) материализованными целями; все закоммичено.
 */
export function createWorkspace(options: WorkspaceOptions = {}): Workspace {
  const pristine = options.pristine ?? fixtureTree();
  const root = makeRepo({
    ".gitattributes": "third_party/specsmd/** -text\n",
    ".gitignore": ".aidlc-sync/\nnode_modules/\n",
  });
  writeFiles(
    root,
    Object.fromEntries(
      Object.entries(pristine).map(([path, content]) => [
        `third_party/specsmd/aidlc/${path}`,
        content,
      ]),
    ),
  );
  gitSync(root, "add", "-A");
  gitSync(root, "commit", "-q", "-m", "pristine");
  const tree = gitSync(root, "rev-parse", "HEAD:third_party/specsmd/aidlc");
  const { patches, targets } = buildPatches(pristine, options.patches ?? []);
  writeFiles(root, {
    "third_party/specsmd/UPSTREAM.yaml": manifestFor(pristine, {
      tree,
      patches,
      ...(options.repository === undefined
        ? {}
        : { repository: options.repository }),
      ...(options.commit === undefined ? {} : { commit: options.commit }),
      ...(options.version === undefined ? {} : { version: options.version }),
      ...(options.ref === undefined ? {} : { ref: options.ref }),
      ...(options.overlay === undefined ? {} : { overlay: options.overlay }),
    }),
    ...Object.fromEntries(
      patches.map((patch) => [
        `third_party/specsmd/patches/${patch.spec.id}.patch`,
        patch.text,
      ]),
    ),
  });
  if (options.materialized !== false) {
    writeFiles(root, targets);
    writeFiles(root, { ".specsmd/manifest.yaml": INSTALLED_MANIFEST });
  }
  gitSync(root, "add", "-A");
  gitSync(root, "commit", "-q", "-m", "workspace");
  return {
    root,
    pristine,
    targets,
    patches,
    read: (path) => readFileSync(join(root, path), "utf8"),
    write: (path, content) => {
      mkdirSync(dirname(join(root, path)), { recursive: true });
      writeFileSync(join(root, path), content);
    },
  };
}

/**
 * EN: Applies a built patch to text (used to cross-check the expected target content).
 * RU: Применяет построенный патч к тексту (для перекрестной проверки ожидаемого содержимого цели).
 */
export function applyBuilt(
  patch: BuiltPatch,
  target: string,
  content: string,
): string {
  const file = patch.files.find((item) => item.path === target);
  if (file === undefined) {
    throw new Error(`patch ${patch.spec.id} does not touch ${target}`);
  }
  return applyFilePatch(Buffer.from(content), file).toString("utf8");
}

/**
 * EN: A bare repository with one commit and one tag per version; each version is a full tree of `src/flows/aidlc`.
 * RU: Bare-репозиторий с одним коммитом и одним тегом на версию; каждая версия - полное дерево `src/flows/aidlc`.
 */
export function createUpstream(versions: Readonly<Record<string, Files>>): {
  url: string;
  commits: Record<string, string>;
  trees: Record<string, string>;
} {
  const work = makeRepo({});
  const commits: Record<string, string> = {};
  const trees: Record<string, string> = {};
  for (const [tag, files] of Object.entries(versions)) {
    gitSync(work, "rm", "-r", "-q", "--ignore-unmatch", "src");
    writeFiles(work, { "root-file.txt": `outside the sub-tree (${tag})\n` });
    writeFiles(
      work,
      Object.fromEntries(
        Object.entries(files).map(([path, content]) => [
          `src/flows/aidlc/${path}`,
          content,
        ]),
      ),
    );
    gitSync(work, "add", "-A");
    gitSync(work, "commit", "-q", "--allow-empty", "-m", `release ${tag}`);
    gitSync(work, "tag", tag);
    commits[tag] = gitSync(work, "rev-parse", "HEAD");
    trees[tag] = gitSync(work, "rev-parse", "HEAD:src/flows/aidlc");
  }
  const bare = join(makeTempDir("aidlc-upstream-"), "upstream.git");
  gitSync(work, "clone", "-q", "--bare", work, bare);
  return { url: `file://${bare}`, commits, trees };
}

/**
 * EN: Directory with an `npm` stub for the `PATH`; `tarballs` maps a version to the tree packed under `package/flows/aidlc`.
 * RU: Каталог с заглушкой `npm` для `PATH`; `tarballs` сопоставляет версию дереву, упакованному в `package/flows/aidlc`.
 */
export function createNpmStub(
  tarballs: Readonly<
    Record<
      string,
      {
        files: Files;
        gitHead: string;
        tamper?: "shasum" | "integrity" | "gitHead";
      }
    >
  >,
): string {
  const dir = makeTempDir("aidlc-npm-");
  const meta: Record<string, unknown> = {};
  for (const [version, entry] of Object.entries(tarballs)) {
    const stage = join(dir, `stage-${version}`, "package");
    writeFiles(
      join(dir, `stage-${version}`),
      Object.fromEntries(
        Object.entries(entry.files).map(([path, content]) => [
          `package/flows/aidlc/${path}`,
          content,
        ]),
      ),
    );
    writeFileSync(
      join(stage, "package.json"),
      `${JSON.stringify({ name: "specsmd", version, gitHead: entry.gitHead })}\n`,
    );
    const tgz = join(dir, `specsmd-${version}.tgz`);
    const bytes = readFileSync(packTar(join(dir, `stage-${version}`), tgz));
    const shasum = createHash("sha1").update(bytes).digest("hex");
    const integrity = `sha512-${createHash("sha512").update(bytes).digest("base64")}`;
    meta[version] = {
      name: "specsmd",
      version,
      gitHead: entry.tamper === "gitHead" ? "f".repeat(40) : entry.gitHead,
      dist: {
        shasum: entry.tamper === "shasum" ? "0".repeat(40) : shasum,
        integrity: entry.tamper === "integrity" ? "sha512-AAAA" : integrity,
      },
    };
  }
  writeFileSync(join(dir, "meta.json"), `${JSON.stringify(meta)}\n`);
  const script = `#!/bin/sh
here="$(cd "$(dirname "$0")" && pwd)"
case "$1" in
  view)
    version="\${2#specsmd@}"
    node -e '
      const meta = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8"));
      const entry = meta[process.argv[2]];
      if (!entry) { console.error("npm error code E404"); process.exit(1); }
      process.stdout.write(JSON.stringify(entry) + "\\n");
    ' "$here/meta.json" "$version"
    ;;
  pack)
    version="\${2#specsmd@}"
    cp "$here/specsmd-$version.tgz" "$PWD/specsmd-$version.tgz" || exit 1
    echo "specsmd-$version.tgz"
    ;;
  *) echo "unsupported: $*" >&2; exit 1 ;;
esac
`;
  const path = join(dir, "npm");
  writeFileSync(path, script);
  chmodSync(path, 0o755);
  return dir;
}

function packTar(cwd: string, output: string): string {
  const result = spawnSync("tar", ["-czf", output, "package"], { cwd });
  if (result.status !== 0) {
    throw new Error(`tar failed: ${String(result.stderr)}`);
  }
  return output;
}
