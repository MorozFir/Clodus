import { createHash } from "node:crypto";
import { mkdir, readFile, rm, writeFile, chmod } from "node:fs/promises";
import { dirname, join, relative } from "node:path";
import { ExecError, UsageError } from "../shared/errors.js";
import { exec, execOk } from "../shared/exec.js";
import { writeTreeOfPaths } from "../shared/git.js";
import type { ManifestDocument } from "./manifest.js";
import { resolveInsideReal } from "./fs-ops.js";
import { readFileMap, type FileMap } from "./pristine.js";
import { ProvenanceError } from "./sync-errors.js";

// EN: Fetching a new upstream tree from git, npm or a local directory (design 3.5 upgrade step 1).
// RU: Получение нового дерева upstream из git, npm или локального каталога (дизайн 3.5, upgrade, шаг 1).

export type UpgradeSource = "git" | "npm" | "dir";

export interface FetchRequest {
  readonly root: string;
  readonly doc: ManifestDocument;
  readonly ref: string;
  readonly source: UpgradeSource;
  readonly from?: string;
  readonly expectTree?: string;
  readonly env?: Readonly<Record<string, string | undefined>>;
  /** EN: Absolute staging directory; the tree is written to `<workDir>/aidlc`. RU: Абсолютный каталог подготовки; дерево записывается в `<workDir>/aidlc`. */
  readonly workDir: string;
}

export interface FetchedUpstream {
  readonly files: FileMap;
  readonly version: string;
  readonly ref: string;
  readonly commit: string;
  readonly tree: string;
  readonly npm: { readonly tarball_shasum: string; readonly git_head: string };
  readonly warnings: readonly string[];
}

const COMMIT = /^[0-9a-f]{40}$/;
const NETWORK_TIMEOUT_MS = 300_000;

function versionOf(ref: string): string {
  return COMMIT.test(ref) ? ref.slice(0, 12) : ref.replace(/^v/, "");
}

function gitEnv(
  extra: FetchRequest["env"],
): Record<string, string | undefined> {
  return { GIT_TERMINAL_PROMPT: "0", LC_ALL: "C", ...extra };
}

async function run(
  argv: readonly string[],
  cwd: string,
  env: FetchRequest["env"],
): Promise<string> {
  try {
    return (
      await execOk(argv, {
        cwd,
        env: gitEnv(env),
        timeoutMs: NETWORK_TIMEOUT_MS,
      })
    ).stdout;
  } catch (error) {
    if (error instanceof ExecError && error.stderr !== "") {
      throw new ExecError(
        error.argv,
        `${error.message}: ${error.stderr.trim()}`,
        {
          cause: error,
          status: error.status ?? null,
          stderr: error.stderr,
        },
      );
    }
    throw error;
  }
}

interface RegistryInfo {
  readonly shasum: string;
  readonly integrity: string;
  readonly gitHead: string;
}

async function npmView(
  pkg: string,
  version: string,
  env: FetchRequest["env"],
): Promise<RegistryInfo | undefined> {
  let result;
  try {
    result = await exec(["npm", "view", `${pkg}@${version}`, "--json"], {
      env: gitEnv(env),
      timeoutMs: 60_000,
    });
  } catch {
    return undefined;
  }
  if (result.status !== 0) {
    return undefined;
  }
  try {
    const parsed = JSON.parse(result.stdout) as unknown;
    const entry = (Array.isArray(parsed) ? parsed.at(-1) : parsed) as {
      gitHead?: unknown;
      dist?: { shasum?: unknown; integrity?: unknown };
    };
    const text = (value: unknown): string =>
      typeof value === "string" ? value : "";
    return {
      shasum: text(entry.dist?.shasum),
      integrity: text(entry.dist?.integrity),
      gitHead: text(entry.gitHead),
    };
  } catch {
    return undefined;
  }
}

async function writeFileMap(dir: string, files: FileMap): Promise<void> {
  await rm(dir, { recursive: true, force: true });
  for (const [path, file] of files) {
    const target = join(dir, path);
    await mkdir(dirname(target), { recursive: true });
    const mode = file.mode === "100755" ? 0o755 : 0o644;
    await writeFile(target, file.content, { mode });
    await chmod(target, mode);
  }
}

async function fromGit(request: FetchRequest): Promise<{
  source: string;
  commit: string;
  tree: string;
  npm: FetchedUpstream["npm"];
  warnings: string[];
}> {
  const { upstream } = request.doc.manifest;
  const clone = join(request.workDir, "git");
  await rm(clone, { recursive: true, force: true });
  await mkdir(clone, { recursive: true });
  if (COMMIT.test(request.ref)) {
    await run(["git", "init", "-q", clone], request.root, request.env);
    await run(
      ["git", "remote", "add", "origin", upstream.repository],
      clone,
      request.env,
    );
    await run(
      [
        "git",
        "fetch",
        "-q",
        "--depth",
        "1",
        "--filter=blob:none",
        "origin",
        request.ref,
      ],
      clone,
      request.env,
    );
    await run(
      ["git", "sparse-checkout", "set", upstream.subdir],
      clone,
      request.env,
    );
    await run(["git", "checkout", "-q", "FETCH_HEAD"], clone, request.env);
  } else {
    await rm(clone, { recursive: true, force: true });
    await run(
      [
        "git",
        "clone",
        "-q",
        "--filter=blob:none",
        "--no-checkout",
        "--depth",
        "1",
        "--branch",
        request.ref,
        upstream.repository,
        clone,
      ],
      request.root,
      request.env,
    );
    await run(
      ["git", "sparse-checkout", "set", upstream.subdir],
      clone,
      request.env,
    );
    await run(["git", "checkout", "-q", "HEAD"], clone, request.env);
  }
  const commit = (
    await run(["git", "rev-parse", "HEAD"], clone, request.env)
  ).trim();
  const tree = (
    await run(
      ["git", "rev-parse", `HEAD:${upstream.subdir}`],
      clone,
      request.env,
    )
  ).trim();
  const warnings: string[] = [];
  let npm = { tarball_shasum: "", git_head: "" };
  const view = await npmView(
    upstream.package,
    versionOf(request.ref),
    request.env,
  );
  if (view === undefined) {
    warnings.push(
      `npm registry did not confirm ${upstream.package}@${versionOf(request.ref)}: gitHead and tarball checksum not recorded`,
    );
  } else {
    if (view.gitHead !== "" && view.gitHead !== commit) {
      throw new ProvenanceError(
        `commit ${commit} of ${request.ref} differs from the registry gitHead ${view.gitHead} (the tag was moved or the package differs)`,
      );
    }
    npm = { tarball_shasum: view.shasum, git_head: view.gitHead };
  }
  return { source: join(clone, upstream.subdir), commit, tree, npm, warnings };
}

async function fromNpm(
  request: FetchRequest,
): Promise<{ source: string; commit: string; npm: FetchedUpstream["npm"] }> {
  const { upstream } = request.doc.manifest;
  const version = versionOf(request.ref);
  const view = await npmView(upstream.package, version, request.env);
  if (
    view === undefined ||
    view.shasum === "" ||
    view.integrity === "" ||
    view.gitHead === ""
  ) {
    throw new ProvenanceError(
      `npm registry did not return shasum, integrity and gitHead for ${upstream.package}@${version}`,
    );
  }
  const dir = join(request.workDir, "npm");
  await rm(dir, { recursive: true, force: true });
  await mkdir(dir, { recursive: true });
  const packed = (
    await run(
      ["npm", "pack", `${upstream.package}@${version}`],
      dir,
      request.env,
    )
  )
    .trim()
    .split("\n")
    .at(-1);
  if (packed === undefined || packed === "") {
    throw new ProvenanceError("npm pack did not print a tarball name");
  }
  const tarball = join(dir, packed);
  const bytes = await readFile(tarball);
  const shasum = createHash("sha1").update(bytes).digest("hex");
  const integrity = `sha512-${createHash("sha512").update(bytes).digest("base64")}`;
  if (shasum !== view.shasum) {
    throw new ProvenanceError(
      `tarball shasum ${shasum} differs from the registry value ${view.shasum}`,
    );
  }
  if (integrity !== view.integrity) {
    throw new ProvenanceError(
      "tarball integrity differs from the registry value",
    );
  }
  const extracted = join(dir, "extracted");
  await mkdir(extracted, { recursive: true });
  await run(
    [
      "tar",
      "-xzf",
      tarball,
      "-C",
      extracted,
      "--no-same-owner",
      "package/flows/aidlc",
      "package/package.json",
    ],
    dir,
    request.env,
  );
  const meta = JSON.parse(
    await readFile(join(extracted, "package", "package.json"), "utf8"),
  ) as {
    gitHead?: unknown;
  };
  if (typeof meta.gitHead === "string" && meta.gitHead !== view.gitHead) {
    throw new ProvenanceError(
      `gitHead ${meta.gitHead} of the tarball differs from the registry value ${view.gitHead}`,
    );
  }
  return {
    source: join(extracted, "package", "flows", "aidlc"),
    commit: view.gitHead,
    npm: { tarball_shasum: shasum, git_head: view.gitHead },
  };
}

async function fromDir(request: FetchRequest): Promise<{ source: string }> {
  if (request.from === undefined) {
    throw new UsageError("--from is required for --source dir");
  }
  const nested = join(request.from, request.doc.manifest.upstream.subdir);
  const nestedFiles = await readFileMap(nested);
  return { source: nestedFiles.size > 0 ? nested : request.from };
}

/**
 * EN: Fetches the upstream tree into `<workDir>/aidlc` and returns its inventory, tree id and provenance values.
 * EN: Checks: git commit vs registry gitHead, npm shasum/integrity/gitHead, tree id vs `git rev-parse` or `--expect-tree`.
 * RU: Получает дерево upstream в `<workDir>/aidlc` и возвращает его инвентарь, идентификатор дерева и значения происхождения.
 * RU: Проверки: коммит git и gitHead реестра, shasum/integrity/gitHead npm, идентификатор дерева и `git rev-parse` или `--expect-tree`.
 */
export async function fetchUpstream(
  request: FetchRequest,
): Promise<FetchedUpstream> {
  let source: string;
  let commit = "";
  let npm = { tarball_shasum: "", git_head: "" };
  let gitTree: string | undefined;
  const warnings: string[] = [];
  const workRelative = relative(request.root, request.workDir);
  if (workRelative !== "" && !workRelative.startsWith("..")) {
    await resolveInsideReal(request.root, workRelative);
  }
  await mkdir(request.workDir, { recursive: true });
  if (request.source === "git") {
    const result = await fromGit(request);
    ({ source, commit, npm } = result);
    gitTree = result.tree;
    warnings.push(...result.warnings);
  } else if (request.source === "npm") {
    ({ source, commit, npm } = await fromNpm(request));
  } else {
    ({ source } = await fromDir(request));
  }
  const files = await readFileMap(source);
  if (request.source === "dir") {
    // EN: Repository metadata of the source directory is not part of the upstream tree.
    // RU: Служебные данные репозитория в каталоге-источнике не входят в дерево upstream.
    for (const path of [...files.keys()]) {
      if (path === ".git" || path.startsWith(".git/")) {
        files.delete(path);
      }
    }
  }
  if (files.size === 0) {
    throw new ProvenanceError(
      `upstream tree ${request.doc.manifest.upstream.subdir} is empty or missing`,
    );
  }
  const staged = join(request.workDir, "aidlc");
  await writeFileMap(staged, files);
  await rm(join(request.workDir, "git"), { recursive: true, force: true });
  await rm(join(request.workDir, "npm"), { recursive: true, force: true });
  const rel = relative(request.root, staged);
  const tree = await writeTreeOfPaths(request.root, [rel], {
    prefix: `${rel}/`,
  });
  if (gitTree !== undefined && gitTree !== tree) {
    throw new ProvenanceError(
      `tree id ${tree} of the fetched files differs from the git tree ${gitTree}`,
    );
  }
  if (request.expectTree !== undefined && request.expectTree !== tree) {
    throw new ProvenanceError(
      `tree id ${tree} differs from --expect-tree ${request.expectTree}`,
    );
  }
  return {
    files,
    version: versionOf(request.ref),
    ref: request.ref,
    commit,
    tree,
    npm,
    warnings,
  };
}
