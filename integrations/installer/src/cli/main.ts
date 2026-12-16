#!/usr/bin/env node
// EN: Front end of the `clodus` package: `--help`, `--version` and the subcommands install, upgrade, doctor, uninstall.
// RU: Входная точка пакета `clodus`: `--help`, `--version` и подкоманды install, upgrade, doctor, uninstall.
import { existsSync, realpathSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { doctor, repositoryRoot } from "../doctor/index.js";
import type { DoctorOptions } from "../doctor/index.js";
import { PROJECT_EXIT, projectInstall, projectUpgrade } from "../project/index.js";
import type { ProjectCommandOptions } from "../project/index.js";
import { EXIT, systemInstall, systemUninstall, systemUpgrade } from "../system/index.js";
import type { SystemOptions } from "../system/index.js";
import { packageVersion } from "./version.js";

const SUBCOMMANDS: readonly string[] = [
  "install",
  "upgrade",
  "doctor",
  "uninstall",
];

const USAGE = `Usage: clodus <command> [options]

Commands:
  install    Install the toolkit (system scope, then the current git repository)
  upgrade    Upgrade an installation (system scope, then the current git repository)
  doctor     Check an installation
  uninstall  Remove the system installation (project files are never removed)

Options:
  --help     Print this help
  --version  Print the package version

install and upgrade options:
  --scope <system|project|all>  Scope to act on (default all)
  --yes, -y                     Do not ask for confirmation
  --dry-run                     Print the plan, change nothing
  --force                       Overwrite locally modified managed files
  --from-source                 Build the clodus binary from the source checkout
  --client <claude|codex>       Client to set up; repeatable or comma separated (default claude)
  --bin-dir <dir>               Directory for the tool links and the binary
  --data-dir <dir>              Directory for the system data and the install record
  --searxng                     Install the managed SearXNG (needs docker)
  --no-gitleaks                 Do not install gitleaks
  --providers <list>            Search providers passed to the setup

uninstall options:
  --yes, -y  --dry-run  --bin-dir <dir>  --data-dir <dir>

doctor options:
  --json                        Print the result as one JSON object
  --fix                         Repair what needs no privilege, then re-check
  --bin-dir <dir>  --data-dir <dir>
`;

type Flag =
  | "scope"
  | "yes"
  | "dry-run"
  | "force"
  | "from-source"
  | "client"
  | "bin-dir"
  | "data-dir"
  | "searxng"
  | "no-gitleaks"
  | "providers"
  | "json"
  | "fix";

const VALUE_FLAGS: ReadonlySet<string> = new Set([
  "scope",
  "client",
  "bin-dir",
  "data-dir",
  "providers",
]);

const SHARED: readonly Flag[] = ["scope", "yes", "dry-run", "force", "from-source", "client", "bin-dir", "data-dir", "searxng", "no-gitleaks", "providers"];

const ALLOWED: Readonly<Record<string, readonly Flag[]>> = {
  install: SHARED,
  upgrade: SHARED,
  uninstall: ["yes", "dry-run", "bin-dir", "data-dir"],
  doctor: ["json", "fix", "bin-dir", "data-dir"],
};

interface Parsed {
  readonly flags: ReadonlyMap<Flag, string | true>;
  readonly clients: readonly string[];
}

class UsageError extends Error {}

function parseArgs(command: string, args: readonly string[]): Parsed {
  const allowed = ALLOWED[command] ?? [];
  const flags = new Map<Flag, string | true>();
  const clients: string[] = [];
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i] ?? "";
    const eq = arg.startsWith("--") ? arg.indexOf("=") : -1;
    const raw = eq === -1 ? arg : arg.slice(0, eq);
    const name = raw === "-y" ? "yes" : raw.startsWith("--") ? raw.slice(2) : undefined;
    if (name === undefined || !allowed.some((flag) => flag === name)) {
      throw new UsageError(`unknown argument ${arg}`);
    }
    const flag = name as Flag;
    if (!VALUE_FLAGS.has(flag)) {
      if (eq !== -1) {
        throw new UsageError(`${raw} takes no value`);
      }
      flags.set(flag, true);
      continue;
    }
    const value = eq === -1 ? args[(i += 1)] : arg.slice(eq + 1);
    if (value === undefined || value === "" || value.startsWith("--")) {
      throw new UsageError(`${raw} needs a value`);
    }
    if (flag === "client") {
      clients.push(...value.split(",").filter((part) => part !== ""));
    } else {
      flags.set(flag, value);
    }
  }
  const scope = flags.get("scope");
  if (scope !== undefined && scope !== "system" && scope !== "project" && scope !== "all") {
    throw new UsageError(`--scope must be system, project or all, got ${String(scope)}`);
  }
  for (const client of clients) {
    if (client !== "claude" && client !== "codex") {
      throw new UsageError(`--client must be claude or codex, got ${client}`);
    }
  }
  return { flags, clients };
}

/**
 * EN: Handlers and environment of the command line; tests replace them, the defaults are the real ones.
 * RU: Обработчики и окружение командной строки; тесты подменяют их, по умолчанию используются настоящие.
 */
export interface CliDeps {
  readonly systemInstall?: (opts: SystemOptions) => Promise<number>;
  readonly systemUpgrade?: (opts: SystemOptions) => Promise<number>;
  readonly systemUninstall?: (opts: SystemOptions) => Promise<number>;
  readonly projectInstall?: (opts: ProjectCommandOptions) => Promise<number>;
  readonly projectUpgrade?: (opts: ProjectCommandOptions) => Promise<number>;
  readonly doctor?: (opts: DoctorOptions) => Promise<number>;
  readonly cwd?: string;
  /** EN: Root of the package: holds `dist/templates`. RU: Корень пакета: содержит `dist/templates`. */
  readonly packageRoot?: string;
  readonly out?: (line: string) => void;
  readonly err?: (line: string) => void;
}

function defaultPackageRoot(): string {
  // EN: Two levels above both `src/cli/` and `dist/cli/`.
  // RU: Двумя уровнями выше как `src/cli/`, так и `dist/cli/`.
  return fileURLToPath(new URL("../../", import.meta.url));
}

function str(flags: ReadonlyMap<Flag, string | true>, name: Flag): string | undefined {
  const value = flags.get(name);
  return typeof value === "string" ? value : undefined;
}

async function runInstallOrUpgrade(
  command: "install" | "upgrade",
  parsed: Parsed,
  deps: CliDeps,
  io: { out(line: string): void },
): Promise<number> {
  const { flags, clients } = parsed;
  const cwd = deps.cwd ?? process.cwd();
  const packageRoot = deps.packageRoot ?? defaultPackageRoot();
  const scope = str(flags, "scope") ?? "all";
  const fromSource = flags.has("from-source");
  const binDir = str(flags, "bin-dir");
  const dataDir = str(flags, "data-dir");
  const providers = str(flags, "providers");
  const repoRoot = join(packageRoot, "..", "..");
  const system: SystemOptions = {
    yes: flags.has("yes"),
    dryRun: flags.has("dry-run"),
    fromSource,
    ...(clients.length > 0 ? { clients } : {}),
    searxng: flags.has("searxng"),
    gitleaks: !flags.has("no-gitleaks"),
    ...(providers === undefined ? {} : { providers }),
    ...(binDir === undefined ? {} : { binDir }),
    ...(dataDir === undefined ? {} : { dataDir }),
    ...(fromSource && existsSync(join(repoRoot, "package.json")) ? { sourceDir: repoRoot } : {}),
  };
  if (scope !== "project") {
    const code = await (command === "install"
      ? (deps.systemInstall ?? systemInstall)
      : (deps.systemUpgrade ?? systemUpgrade))(system);
    if (code !== EXIT.ok) {
      return code;
    }
  }
  if (scope === "system") {
    return EXIT.ok;
  }
  const root = repositoryRoot(cwd);
  if (root === undefined && scope === "all") {
    io.out("project scope skipped: not inside a git repository");
    return EXIT.ok;
  }
  const project: ProjectCommandOptions = {
    // EN: Outside a repository the handler itself reports exit code 20.
    // RU: Вне репозитория сам обработчик сообщает код выхода 20.
    projectRoot: root ?? cwd,
    force: flags.has("force"),
    dryRun: flags.has("dry-run"),
    clients: clients.length > 0 ? clients : ["claude"],
    packageVersion: packageVersion(),
    templatesRoot: join(packageRoot, "dist", "templates"),
    out: (line: string) => {
      io.out(line);
    },
  };
  const code = await (command === "install"
    ? (deps.projectInstall ?? projectInstall)
    : (deps.projectUpgrade ?? projectUpgrade))(project);
  if (code === PROJECT_EXIT.notInstalled && scope === "all") {
    io.out("project scope skipped: not installed here, run `clodus install --scope project`");
    return EXIT.ok;
  }
  return code;
}

/**
 * EN: Runs the command line and returns the exit code: 0 success, 1 error, 2 usage error; the install, upgrade,
 * EN: uninstall and doctor handlers return their own codes (system 3-7, project 20-21).
 * RU: Выполняет командную строку и возвращает код выхода: 0 успех, 1 ошибка, 2 ошибка использования; обработчики
 * RU: install, upgrade, uninstall и doctor возвращают свои коды (системные 3-7, проектные 20-21).
 */
export async function main(
  argv: readonly string[],
  deps: CliDeps = {},
): Promise<number> {
  const out = deps.out ?? ((line: string) => void process.stdout.write(`${line}\n`));
  const [first, ...rest] = argv;
  if (first === undefined) {
    process.stderr.write(USAGE);
    return 2;
  }
  if (first === "--help" && rest.length === 0) {
    process.stdout.write(USAGE);
    return 0;
  }
  if (first === "--version" && rest.length === 0) {
    process.stdout.write(`${packageVersion()}\n`);
    return 0;
  }
  if (SUBCOMMANDS.includes(first)) {
    if (rest.includes("--help")) {
      process.stdout.write(USAGE);
      return 0;
    }
    let parsed: Parsed;
    try {
      parsed = parseArgs(first, rest);
    } catch (error) {
      if (error instanceof UsageError) {
        process.stderr.write(`clodus: ${error.message}\n${USAGE}`);
        return 2;
      }
      throw error;
    }
    const { flags } = parsed;
    const binDir = str(flags, "bin-dir");
    const dataDir = str(flags, "data-dir");
    if (first === "doctor") {
      const options: DoctorOptions = {
        json: flags.has("json"),
        fix: flags.has("fix"),
        ...(deps.cwd === undefined ? {} : { cwd: deps.cwd }),
        ...(binDir === undefined ? {} : { binDir }),
        ...(dataDir === undefined ? {} : { dataDir }),
        templatesRoot: join(deps.packageRoot ?? defaultPackageRoot(), "dist", "templates"),
        ...(deps.out === undefined ? {} : { out: deps.out }),
        ...(deps.err === undefined ? {} : { err: deps.err }),
      };
      return (deps.doctor ?? doctor)(options);
    }
    if (first === "uninstall") {
      return (deps.systemUninstall ?? systemUninstall)({
        yes: flags.has("yes"),
        dryRun: flags.has("dry-run"),
        ...(binDir === undefined ? {} : { binDir }),
        ...(dataDir === undefined ? {} : { dataDir }),
      });
    }
    return runInstallOrUpgrade(first as "install" | "upgrade", parsed, deps, { out });
  }
  const word = first === "--help" || first === "--version" ? rest[0] : first;
  process.stderr.write(`clodus: unknown argument ${word ?? first}\n${USAGE}`);
  return 2;
}

function isEntryPoint(): boolean {
  const script = process.argv[1];
  return (
    script !== undefined &&
    import.meta.url === pathToFileURL(realpathSync(script)).href
  );
}

if (isEntryPoint()) {
  try {
    process.exitCode = await main(process.argv.slice(2));
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    process.stderr.write(`clodus: ${message}\n`);
    process.exitCode = 1;
  }
}
