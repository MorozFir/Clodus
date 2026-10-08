import { readFile, readdir } from "node:fs/promises";
import { join, posix } from "node:path";
import { AidlcError } from "../shared/errors.js";
import { FrontmatterDocument } from "../shared/frontmatter.js";
import { SYNC_EXIT } from "../shared/exit-codes.js";
import {
  MIN_GIT_VERSION,
  compareVersions,
  defaultResolveDependency,
  detectGitVersion,
  minimumOf,
} from "./environment.js";
import { loadManifest } from "./manifest.js";
import { findOverlayFiles } from "./targets.js";
import { LockError } from "../shared/errors.js";
import { worstExit } from "./sync-errors.js";
import { verify, type VerifyReport } from "./verify.js";

// EN: `aidlc-sync doctor` (design 3.5): verify plus Node and git versions, script dependencies, role file frontmatter, overlay names.
// RU: `aidlc-sync doctor` (дизайн 3.5): verify, версии Node и git, зависимости скриптов, frontmatter файлов ролей, имена overlay.

export interface DoctorProbe {
  /** EN: Node version (test seam). RU: Версия Node (точка подмены в тестах). */
  readonly nodeVersion?: string;
  readonly gitVersion?: () => Promise<string | undefined>;
  readonly resolveDependency?: (dependency: string, root: string) => boolean;
}

export interface DoctorProblem {
  readonly kind:
    "verify" | "node" | "git" | "dependency" | "frontmatter" | "overlay-name";
  readonly exit: number;
  readonly message: string;
  readonly path?: string;
}

export interface VersionCheck {
  readonly detected: string | null;
  readonly required: string;
  readonly ok: boolean;
}

export interface DoctorReport {
  readonly exit: number;
  readonly verify: VerifyReport | null;
  readonly node: VersionCheck;
  readonly git: VersionCheck;
  readonly dependencies: readonly {
    readonly name: string;
    readonly resolvable: boolean;
  }[];
  readonly problems: readonly DoctorProblem[];
}

const DEFAULT_NODE = ">=20.19";
const DEFAULT_DEPENDENCIES = ["fs-extra", "js-yaml"];

async function roleFileProblems(root: string): Promise<DoctorProblem[]> {
  const dir = ".claude/agents";
  let names: string[];
  try {
    names = (await readdir(join(root, dir)))
      .filter((name) => name.endsWith(".md"))
      .sort();
  } catch {
    return [];
  }
  const problems: DoctorProblem[] = [];
  for (const name of names) {
    const path = posix.join(dir, name);
    const fail = (message: string): void => {
      problems.push({
        kind: "frontmatter",
        exit: SYNC_EXIT.DRIFT,
        message: `${path}: ${message}`,
        path,
      });
    };
    try {
      const document = FrontmatterDocument.parse(
        await readFile(join(root, path)),
        {
          file: path,
          allowMissing: true,
        },
      );
      if (!document.hasFrontmatter) {
        fail('has no frontmatter; "name" and "description" are required');
        continue;
      }
      const missing = ["name", "description"].filter((key) => {
        const value = document.get(key);
        return typeof value !== "string" || value.trim() === "";
      });
      if (missing.length > 0) {
        fail(
          `frontmatter lacks ${missing.map((key) => `"${key}"`).join(" and ")}`,
        );
      }
    } catch (error) {
      fail(error instanceof Error ? error.message : String(error));
    }
  }
  return problems;
}

/**
 * EN: Diagnoses the workspace; exit codes: 5 (provenance or environment) over 6 (collision) over 4 (drift, role files).
 * RU: Диагностирует рабочее пространство; коды: 5 (provenance или окружение) важнее 6 (collision), важнее 4 (drift, файлы ролей).
 */
export async function doctor(options: {
  readonly root: string;
  readonly probe?: DoctorProbe;
  readonly lockTimeoutMs?: number;
}): Promise<DoctorReport> {
  const { root } = options;
  const probe = options.probe ?? {};
  const resolve = probe.resolveDependency ?? defaultResolveDependency;
  const problems: DoctorProblem[] = [];

  let report: VerifyReport | null = null;
  try {
    report = await verify({
      root,
      resolveDependency: resolve,
      ...(options.lockTimeoutMs === undefined
        ? {}
        : { lockTimeoutMs: options.lockTimeoutMs }),
    });
    if (report.exit !== SYNC_EXIT.OK) {
      problems.push({
        kind: "verify",
        exit: report.exit,
        message: `verify failed with exit code ${String(report.exit)} (${String(report.drift.length)} drifted, ${String(report.collisions.length)} colliding, ${String(report.pristine.mismatches.length)} pristine mismatches)`,
      });
    }
  } catch (error) {
    if (!(error instanceof AidlcError) || error instanceof LockError) {
      throw error;
    }
    problems.push({
      kind: "verify",
      exit: error.exitCode,
      message: error.message,
    });
  }

  let nodeRange = DEFAULT_NODE;
  let dependencies = DEFAULT_DEPENDENCIES;
  let doc;
  try {
    doc = await loadManifest(root);
    nodeRange = doc.manifest.requirements.node;
    dependencies = [...doc.manifest.requirements.script_dependencies];
  } catch {
    // EN: Already reported by verify; defaults are used. RU: Уже сообщено verify; используются значения по умолчанию.
  }

  const nodeRequired = minimumOf(nodeRange);
  const nodeDetected = probe.nodeVersion ?? process.versions.node;
  const node: VersionCheck = {
    detected: nodeDetected,
    required: nodeRequired,
    ok: compareVersions(nodeDetected, nodeRequired) >= 0,
  };
  if (!node.ok) {
    problems.push({
      kind: "node",
      exit: SYNC_EXIT.PROVENANCE,
      message: `Node ${nodeDetected} is installed, ${nodeRange} is required`,
    });
  }
  const gitDetected =
    (await (probe.gitVersion ?? (() => detectGitVersion()))()) ?? null;
  const git: VersionCheck = {
    detected: gitDetected,
    required: MIN_GIT_VERSION,
    ok:
      gitDetected !== null &&
      compareVersions(gitDetected, MIN_GIT_VERSION) >= 0,
  };
  if (!git.ok) {
    problems.push({
      kind: "git",
      exit: SYNC_EXIT.PROVENANCE,
      message:
        gitDetected === null
          ? `git was not found, git >= ${MIN_GIT_VERSION} is required`
          : `git ${gitDetected} is installed, git >= ${MIN_GIT_VERSION} is required`,
    });
  }
  const resolved = dependencies.map((name) => ({
    name,
    resolvable: resolve(name, root),
  }));
  for (const item of resolved.filter((entry) => !entry.resolvable)) {
    problems.push({
      kind: "dependency",
      exit: SYNC_EXIT.PROVENANCE,
      message: `${item.name} is not resolvable from .specsmd/aidlc/scripts/ (run "npm ci" at the repository root)`,
    });
  }
  problems.push(...(await roleFileProblems(root)));
  if (doc !== undefined) {
    for (const path of await findOverlayFiles(root, doc)) {
      if (posix.basename(path).startsWith("specsmd-")) {
        problems.push({
          kind: "overlay-name",
          exit: SYNC_EXIT.DRIFT,
          message: `${path}: overlay file named specsmd-* would be deleted by the upstream installer`,
          path,
        });
      }
    }
  }
  return {
    exit: worstExit(problems.map((problem) => problem.exit)),
    verify: report,
    node,
    git,
    dependencies: resolved,
    problems,
  };
}
