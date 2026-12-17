// EN: System scope commands: install, upgrade and uninstall of the aidlc-* tools, the clodus binary, the MCP
// EN: registrations and the external packages, driven by the system install record.
// EN: Handlers: systemInstall(opts), systemUpgrade(opts), systemUninstall(opts); each returns an exit code.
// RU: Команды системного уровня: установка, обновление и удаление инструментов aidlc-*, бинарного файла clodus,
// RU: регистраций MCP и внешних пакетов по записи системной установки.
// RU: Обработчики: systemInstall(opts), systemUpgrade(opts), systemUninstall(opts); каждый возвращает код выхода.
import { createHash } from "node:crypto";
import {
  chmodSync,
  copyFileSync,
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  readlinkSync,
  renameSync,
  rmSync,
  rmdirSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { createInterface } from "node:readline";
import { tmpdir } from "node:os";
import { delimiter, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { packageVersion } from "../cli/version.js";
import { repositoryRoot } from "../doctor/repo.js";
import { createRealRunner } from "./runner.js";
import { deleteRecord, readRecord, writeRecord } from "./record.js";
import {
  EXIT,
  type InstallRecord,
  type Runner,
  type SystemOptions,
} from "./types.js";

/**
 * EN: The tools put on PATH.
 * RU: Инструменты, помещаемые в PATH.
 */
export const TOOL_NAMES: readonly string[] = [
  "aidlc-git",
  "aidlc-gate",
  "aidlc-run",
  "aidlc-models",
  "aidlc-hook",
  "aidlc-metrics",
  "aidlc-sync",
];

const RELEASE_REPO_URL = "https://github.com/MorozFir/clodus/releases";
const GITLEAKS = "gitleaks";
/**
 * EN: npm packages the built tools import at run time; they are copied next to the tools.
 * RU: npm-пакеты, которые собранные инструменты импортируют при работе; копируются рядом с инструментами.
 */
const TOOL_RUNTIME_DEPENDENCIES = ["yaml"] as const;

// EN: Resolved options of one command run.
// RU: Разрешенные опции одного запуска команды.
interface Ctx {
  readonly opts: SystemOptions;
  readonly env: Readonly<Record<string, string | undefined>>;
  readonly runner: Runner;
  readonly binDir: string;
  readonly dataDir: string;
  readonly toolsSrc: string;
  readonly projectRoot: string | undefined;
  readonly version: string;
  readonly yes: boolean;
  readonly dryRun: boolean;
  out(line: string): void;
  err(line: string): void;
  confirm(question: string): Promise<boolean>;
}

class ExitError extends Error {
  constructor(readonly code: number) {
    super(`exit ${String(code)}`);
  }
}

function defaultConfirm(question: string): Promise<boolean> {
  if (!process.stdin.isTTY) {
    return Promise.resolve(false);
  }
  const rl = createInterface({ input: process.stdin, output: process.stderr });
  return new Promise((resolve) => {
    rl.question(`${question} [y/N] `, (answer) => {
      rl.close();
      resolve(/^y(es)?$/i.test(answer.trim()));
    });
  });
}

function resolveCtx(opts: SystemOptions): Ctx | undefined {
  const env = opts.env ?? process.env;
  const home = env["HOME"];
  const dataBase =
    env["XDG_DATA_HOME"] ?? (home === undefined ? undefined : join(home, ".local", "share"));
  const binDir =
    opts.binDir ??
    env["CLODUS_BIN_DIR"] ??
    (home === undefined ? undefined : join(home, ".local", "bin"));
  const dataDir =
    opts.dataDir ?? (dataBase === undefined ? undefined : join(dataBase, "clodus"));
  const out = opts.out ?? ((line) => void process.stdout.write(`${line}\n`));
  const err = opts.err ?? ((line) => void process.stderr.write(`${line}\n`));
  if (binDir === undefined || dataDir === undefined) {
    err("clodus: HOME is not set and no bin or data directory is given");
    return undefined;
  }
  const packageRoot = fileURLToPath(new URL("../../", import.meta.url));
  return {
    opts,
    env,
    runner: opts.runner ?? createRealRunner(env),
    binDir,
    dataDir,
    toolsSrc: opts.toolsDir ?? join(packageRoot, "dist", "tools"),
    projectRoot:
      opts.projectRoot === null ? undefined : (opts.projectRoot ?? repositoryRoot(process.cwd())),
    version: opts.version ?? packageVersion(),
    yes: opts.yes === true,
    dryRun: opts.dryRun === true,
    out,
    err,
    confirm: opts.confirm ?? defaultConfirm,
  };
}

/**
 * EN: GOTOOLCHAIN for building the checkout: the toolchain line of go.mod, else the go line with a patch component
 * EN: (`go 1.27` gives `go1.27.0`; older go commands would look for the missing `go1.27`), with `+auto` so a newer
 * EN: requirement still upgrades; `auto` when go.mod names no version.
 * RU: GOTOOLCHAIN для сборки исходников: строка toolchain из go.mod, иначе строка go с компонентом патча
 * RU: (`go 1.27` дает `go1.27.0`; старые команды go искали бы несуществующий `go1.27`), с `+auto`, чтобы более новое
 * RU: требование по-прежнему обновляло версию; `auto`, если go.mod не называет версию.
 */
export function goToolchainFor(goMod: string): string {
  const toolchain = /^toolchain\s+(go\S+)\s*$/m.exec(goMod);
  if (toolchain?.[1] !== undefined) {
    return `${toolchain[1]}+auto`;
  }
  const go = /^go\s+(\d+)\.(\d+)(?:\.(\d+))?\s*$/m.exec(goMod);
  if (go?.[1] !== undefined && go[2] !== undefined) {
    return `go${go[1]}.${go[2]}.${go[3] ?? "0"}+auto`;
  }
  return "auto";
}

/**
 * EN: SHA-256 over the relative paths and contents of every file under a directory, in sorted order.
 * RU: SHA-256 по относительным путям и содержимому всех файлов каталога в отсортированном порядке.
 */
export function treeFingerprint(root: string): string {
  const hash = createHash("sha256");
  const walk = (rel: string): void => {
    const entries = readdirSync(join(root, rel), { withFileTypes: true }).sort((a, b) =>
      a.name < b.name ? -1 : a.name > b.name ? 1 : 0,
    );
    for (const entry of entries) {
      const child = rel === "" ? entry.name : `${rel}/${entry.name}`;
      if (entry.isDirectory()) {
        walk(child);
      } else if (entry.isFile()) {
        hash.update(`${child}\0`);
        hash.update(readFileSync(join(root, child)));
        hash.update("\0");
      }
    }
  };
  walk("");
  return hash.digest("hex");
}

function sha256(path: string): string {
  return createHash("sha256").update(readFileSync(path)).digest("hex");
}

function isLink(path: string): boolean {
  try {
    return lstatSync(path).isSymbolicLink();
  } catch {
    return false;
  }
}

function exists(path: string): boolean {
  try {
    lstatSync(path);
    return true;
  } catch {
    return false;
  }
}

// EN: Node version check: true when `version` is at least 20.19.
// RU: Проверка версии Node: true, если `version` не ниже 20.19.
function nodeSufficient(version: string): boolean {
  const [major = 0, minor = 0] = version.split(".").map(Number);
  return major > 20 || (major === 20 && minor >= 19);
}

async function missingPrerequisites(ctx: Ctx): Promise<string[]> {
  const missing: string[] = [];
  const node = ctx.opts.nodeVersion ?? process.versions.node;
  if (!nodeSufficient(node)) {
    missing.push(
      `Node >= 20.19 (found ${node}): install it from https://nodejs.org or with your version manager`,
    );
  }
  if ((await ctx.runner.which("git")) === undefined) {
    missing.push("git: install it with your package manager, e.g. `apt install git` or `brew install git`");
  }
  if (ctx.opts.fromSource === true && (await ctx.runner.which("go")) === undefined) {
    missing.push("go (needed for --from-source): install it from https://go.dev/dl/");
  }
  if (ctx.opts.searxng === true && (await ctx.runner.which("docker")) === undefined) {
    missing.push("docker (needed for SearXNG): install it from https://docs.docker.com/engine/install/");
  }
  return missing;
}

function platformTarget(ctx: Ctx): { os: string; arch: string } | undefined {
  const platform = ctx.opts.platform ?? process.platform;
  const arch = ctx.opts.arch ?? process.arch;
  const os = platform === "linux" ? "linux" : platform === "darwin" ? "darwin" : undefined;
  const goArch = arch === "x64" ? "amd64" : arch === "arm64" ? "arm64" : undefined;
  return os === undefined || goArch === undefined ? undefined : { os, arch: goArch };
}

// EN: A downloaded and verified release: the unpacked directory inside the staging directory.
// RU: Скачанный и проверенный релиз: распакованный каталог внутри промежуточного каталога.
async function fetchRelease(ctx: Ctx, staging: string): Promise<string> {
  const target = platformTarget(ctx);
  if (target === undefined) {
    ctx.err("clodus install: unsupported platform");
    throw new ExitError(EXIT.unsupportedPlatform);
  }
  const archiveName = `clodus_${target.os}_${target.arch}.tar.gz`;
  const base =
    ctx.opts.releaseBaseUrl?.replace(/\/$/, "") ??
    (ctx.env["CLODUS_RELEASE_BASE_URL"]?.replace(/\/$/, "") ||
      `${RELEASE_REPO_URL}/latest/download`);
  ctx.out(`downloading ${archiveName} from ${base}`);
  let checksums: string;
  let archive: Buffer;
  try {
    checksums = (await ctx.runner.download(`${base}/checksums.txt`)).toString("utf8");
    archive = await ctx.runner.download(`${base}/${archiveName}`);
  } catch (error) {
    ctx.err(`clodus install: ${error instanceof Error ? error.message : String(error)}`);
    throw new ExitError(EXIT.error);
  }
  const line = checksums
    .split("\n")
    .map((l) => l.trim().split(/\s+/))
    .find((parts) => parts[1] === archiveName || parts[1] === `*${archiveName}`);
  const actual = createHash("sha256").update(archive).digest("hex");
  if (line?.[0] === undefined || line[0].toLowerCase() !== actual) {
    ctx.err(`clodus install: checksum verification failed for ${archiveName}`);
    throw new ExitError(EXIT.checksum);
  }
  const archivePath = join(staging, archiveName);
  const unpack = join(staging, "unpack");
  writeFileSync(archivePath, archive);
  const listing = await ctx.runner.run("tar", ["-tzf", archivePath]);
  if (
    listing.status !== 0 ||
    listing.stdout.split("\n").some((l) => /^\/|(^|\/)\.\.(\/|$)/.test(l))
  ) {
    ctx.err(`clodus install: ${archiveName} is not a safe archive`);
    throw new ExitError(EXIT.checksum);
  }
  mkdirSync(unpack, { recursive: true });
  const extract = await ctx.runner.run("tar", ["-xzf", archivePath, "-C", unpack]);
  if (extract.status !== 0) {
    ctx.err(`clodus install: cannot unpack ${archiveName}`);
    throw new ExitError(EXIT.error);
  }
  for (const part of ["clodus", "agents", "deploy"]) {
    if (!existsSync(join(unpack, part))) {
      ctx.err(`clodus install: ${archiveName} holds no ${part}`);
      throw new ExitError(EXIT.checksum);
    }
  }
  return unpack;
}

function newRecord(ctx: Ctx): InstallRecord {
  return {
    schema: "clodus-system-install/v1",
    version: ctx.version,
    installedAt: new Date().toISOString(),
    binDir: ctx.binDir,
    dataDir: ctx.dataDir,
    tools: [],
    dataParts: [],
    mcp: [],
    packages: [],
    keptPackages: [],
  };
}

type ToolState = "ok" | "missing" | "stale" | "conflict";

function toolState(ctx: Ctx, rec: InstallRecord | undefined, name: string): ToolState {
  const link = join(ctx.binDir, name);
  const target = join(ctx.dataDir, "tools", "bin", `${name}.js`);
  const recorded = rec?.tools.some((t) => t.name === name) === true;
  if (!exists(link)) {
    return "missing";
  }
  if (isLink(link) && readlinkSync(link) === target) {
    return recorded && existsSync(target) ? "ok" : "stale";
  }
  return recorded && isLink(link) ? "stale" : "conflict";
}

function packageManager(): { name: string; install: string[]; remove: string[]; privileged: boolean }[] {
  return [
    { name: "apt-get", install: ["install", "-y", GITLEAKS], remove: ["remove", "-y", GITLEAKS], privileged: true },
    { name: "dnf", install: ["install", "-y", GITLEAKS], remove: ["remove", "-y", GITLEAKS], privileged: true },
    { name: "brew", install: ["install", GITLEAKS], remove: ["uninstall", GITLEAKS], privileged: false },
  ];
}

// EN: Shows a privileged command, asks for confirmation (`--yes` confirms), runs it; returns false when declined.
// EN: A failing command ends the run with exit code 1.
// RU: Показывает привилегированную команду, спрашивает подтверждение (`--yes` подтверждает), запускает ее; false при отказе.
// RU: Упавшая команда завершает работу с кодом 1.
async function runConfirmed(
  ctx: Ctx,
  command: string,
  args: readonly string[],
  privileged: boolean,
): Promise<boolean> {
  const root = ctx.opts.isRoot ?? process.getuid?.() === 0;
  const useSudo = privileged && !root;
  const full = useSudo ? ["sudo", command, ...args] : [command, ...args];
  ctx.out(`${privileged ? "privileged command" : "command"}: ${full.join(" ")}`);
  if (!ctx.yes && !(await ctx.confirm(`Run \`${full.join(" ")}\`?`))) {
    return false;
  }
  const result = await ctx.runner.run(full[0] as string, full.slice(1));
  if (result.status !== 0) {
    ctx.err(`clodus: \`${full.join(" ")}\` failed: ${result.stderr.trim()}`);
    throw new ExitError(EXIT.error);
  }
  return true;
}

function setupArgs(
  ctx: Ctx,
  source: string,
  clients: readonly string[],
  searxng: boolean,
  root: string | undefined = ctx.projectRoot,
): string[] {
  return [
    "setup",
    ...(root === undefined ? [] : ["--root", root]),
    "--yes",
    "--source",
    source,
    "--clients",
    clients.join(","),
    "--searxng",
    searxng ? "managed" : "none",
    "--providers",
    ctx.opts.providers ?? "",
  ];
}

/**
 * EN: Installs the system scope; a repeated call changes nothing, a newer package version upgrades the tools, the
 * EN: binary and the record. Returns the exit code.
 * RU: Устанавливает системный уровень; повторный вызов ничего не меняет, более новая версия пакета обновляет
 * RU: инструменты, бинарный файл и запись. Возвращает код выхода.
 */
export async function systemInstall(opts: SystemOptions = {}): Promise<number> {
  return runInstall(opts, false);
}

/**
 * EN: Upgrades an existing system installation; exits with 6 when there is no record.
 * RU: Обновляет существующую системную установку; завершается кодом 6 при отсутствии записи.
 */
export async function systemUpgrade(opts: SystemOptions = {}): Promise<number> {
  return runInstall(opts, true);
}

async function runInstall(opts: SystemOptions, upgrade: boolean): Promise<number> {
  const ctx = resolveCtx(opts);
  if (ctx === undefined) {
    return EXIT.usage;
  }
  let staging: string | undefined;
  try {
    return await installSteps(ctx, upgrade, (dir) => (staging = dir));
  } catch (error) {
    if (error instanceof ExitError) {
      return error.code;
    }
    ctx.err(`clodus install: ${error instanceof Error ? error.message : String(error)}`);
    return EXIT.error;
  } finally {
    if (staging !== undefined) {
      rmSync(staging, { recursive: true, force: true });
    }
  }
}

async function installSteps(
  ctx: Ctx,
  upgrade: boolean,
  setStaging: (dir: string) => void,
): Promise<number> {
  const missing = await missingPrerequisites(ctx);
  if (missing.length > 0) {
    for (const line of missing) {
      ctx.err(`clodus install: missing prerequisite: ${line}`);
    }
    return EXIT.missingPrerequisite;
  }
  const existing = readRecord(ctx.dataDir);
  if (upgrade && existing === undefined) {
    ctx.err("clodus upgrade: no system install record; run `clodus install`");
    return EXIT.noRecord;
  }
  const rec: InstallRecord = existing ?? newRecord(ctx);
  const changedVersion = existing !== undefined && existing.version !== ctx.version;
  const clients = ctx.opts.clients ?? ["claude"];
  const binaryPath = join(ctx.binDir, "clodus");

  // EN: Needed steps, computed from the record and the real state.
  // RU: Нужные шаги, вычисляются из записи и реального состояния.
  const states = TOOL_NAMES.map((name) => ({ name, state: toolState(ctx, existing, name) }));
  for (const { name, state } of states) {
    if (state === "conflict") {
      ctx.out(`kept: ${join(ctx.binDir, name)} exists and is not owned by the installer`);
    }
  }
  // EN: The same version may carry changed tools (a rebuilt checkout) or lack run-time dependencies of an older
  // EN: installer; a source build is always rebuilt because the checkout may have changed.
  // RU: Та же версия может нести измененные инструменты (пересобранные исходники) или не иметь зависимостей
  // RU: времени выполнения от старого установщика; сборка из исходников выполняется всегда, исходники могли измениться.
  const toolsFingerprint = existsSync(ctx.toolsSrc) ? treeFingerprint(ctx.toolsSrc) : undefined;
  const toolsNeeded =
    changedVersion ||
    existing?.toolsDir === undefined ||
    existing.toolsDir.fingerprint !== toolsFingerprint ||
    TOOL_RUNTIME_DEPENDENCIES.some(
      (dep) => !existsSync(join(ctx.dataDir, "tools", "node_modules", dep, "package.json")),
    ) ||
    states.some(({ state }) => state === "missing" || state === "stale");
  const binaryNeeded =
    changedVersion ||
    existing?.binary === undefined ||
    !existsSync(binaryPath) ||
    ctx.opts.fromSource === true;
  // EN: The registration is written into a project (.mcp.json, .clodus/); outside a git repository it is skipped and
  // EN: done by the next install inside one.
  // RU: Регистрация пишется в проект (.mcp.json, .clodus/); вне git-репозитория она пропускается и выполняется
  // RU: следующей установкой внутри репозитория.
  const mcpNeeded =
    ctx.projectRoot !== undefined &&
    clients.length > 0 &&
    (changedVersion || clients.some((c) => !existing?.mcp.some((m) => m.client === c)));
  const gitleaksWanted = ctx.opts.gitleaks !== false;
  const gitleaksNeeded =
    gitleaksWanted &&
    !existing?.packages.some((p) => p.name === GITLEAKS) &&
    !existing?.keptPackages.includes(GITLEAKS);

  const plan: string[] = [];
  if (toolsNeeded) {
    plan.push(`install ${String(TOOL_NAMES.length)} aidlc-* tools into ${ctx.binDir} (data in ${join(ctx.dataDir, "tools")})`);
  }
  if (binaryNeeded) {
    plan.push(
      ctx.opts.fromSource === true
        ? `build clodus from source into ${binaryPath}`
        : `install clodus ${ctx.version} from the release archive into ${binaryPath} (checksum verified)`,
    );
  }
  if (mcpNeeded) {
    plan.push(`register MCP servers in: ${clients.join(", ")} through clodus setup`);
  } else if (ctx.projectRoot === undefined && clients.some((c) => !rec.mcp.some((m) => m.client === c))) {
    ctx.out("MCP registration skipped: not inside a git repository (run the install inside a project)");
  }
  if (gitleaksNeeded) {
    plan.push("install gitleaks through the OS package manager");
  }
  if (ctx.opts.searxng === true && mcpNeeded) {
    plan.push("set up managed SearXNG through clodus setup (docker)");
  }
  if (plan.length === 0) {
    ctx.out("nothing to do: the system installation is up to date");
    return EXIT.ok;
  }
  if (ctx.dryRun) {
    for (const line of plan) {
      ctx.out(`plan: ${line}`);
    }
    return EXIT.ok;
  }

  // EN: Everything that can fail on input is checked before the first write.
  // RU: Все, что может упасть из-за входных данных, проверяется до первой записи.
  if (toolsNeeded && !existsSync(join(ctx.toolsSrc, "bin"))) {
    ctx.err(`clodus install: built tools not found at ${ctx.toolsSrc}`);
    return EXIT.error;
  }
  let unpacked: string | undefined;
  if (binaryNeeded && ctx.opts.fromSource !== true) {
    const staging = mkdtempSync(join(tmpdir(), "clodus-install-"));
    setStaging(staging);
    unpacked = await fetchRelease(ctx, staging);
  }
  if (binaryNeeded && ctx.opts.fromSource === true) {
    const source = ctx.opts.sourceDir;
    if (source === undefined || !existsSync(join(source, "go.mod"))) {
      ctx.err("clodus install: --from-source needs a source checkout with go.mod");
      return EXIT.usage;
    }
  }
  if (rec.version !== ctx.version) {
    rec.version = ctx.version;
  }
  rec.installedAt = new Date().toISOString();

  if (toolsNeeded) {
    installTools(ctx, rec, existing, toolsFingerprint);
    writeRecord(rec);
    ctx.out(`tools installed into ${ctx.binDir}`);
    const onPath = (ctx.env["PATH"] ?? "").split(delimiter).includes(ctx.binDir);
    if (!onPath) {
      ctx.out(`hint: ${ctx.binDir} is not in PATH; add it, e.g. export PATH="${ctx.binDir}:$PATH"`);
    }
  }

  if (binaryNeeded) {
    mkdirSync(ctx.binDir, { recursive: true });
    if (unpacked !== undefined) {
      installReleaseBinary(ctx, rec, unpacked, binaryPath);
    } else {
      const source = ctx.opts.sourceDir as string;
      const build = await ctx.runner.run(
        "go",
        ["build", "-trimpath", "-o", binaryPath, "./cmd/clodus"],
        // EN: The build uses only go.mod of the checkout: the workspace file, GOFLAGS of the caller (for example
        // EN: -mod=mod, refused in workspace mode) and a pinned GOTOOLCHAIN older than the go line of go.mod do not
        // EN: apply; GOTOOLCHAIN from goToolchainFor downloads the toolchain go.mod requires.
        // RU: Сборка использует только go.mod исходников: файл workspace, GOFLAGS вызывающего (например -mod=mod,
        // RU: запрещенный в режиме workspace) и закрепленный GOTOOLCHAIN старше строки go из go.mod не применяются;
        // RU: GOTOOLCHAIN из goToolchainFor скачивает инструментарий, который требует go.mod.
        {
          cwd: source,
          env: {
            GOWORK: "off",
            GOFLAGS: "-mod=readonly",
            GOTOOLCHAIN: goToolchainFor(readFileSync(join(source, "go.mod"), "utf8")),
          },
        },
      );
      if (build.status !== 0) {
        ctx.err(`clodus install: go build failed: ${build.stderr.trim()}`);
        return EXIT.error;
      }
      rec.binary = { path: binaryPath, sha256: sha256(binaryPath), origin: "source" };
      copyDataParts(ctx, rec, source);
    }
    writeRecord(rec);
    ctx.out(`installed ${binaryPath}`);
  }

  if (mcpNeeded) {
    const source = ctx.dataDir;
    for (const client of clients) {
      if (!rec.mcp.some((m) => m.client === client)) {
        const probe = await ctx.runner.run(binaryPath, [
          "setup",
          "--check",
          "--source",
          source,
          "--clients",
          client,
          "--root",
          ctx.projectRoot,
        ]);
        rec.mcp.push({ client, preExisting: probe.status === 0, root: ctx.projectRoot });
      }
    }
    const result = await ctx.runner.run(
      binaryPath,
      setupArgs(ctx, source, clients, ctx.opts.searxng === true),
    );
    if (result.status !== 0) {
      ctx.err(`clodus install: clodus setup failed: ${result.stderr.trim()}`);
      return EXIT.error;
    }
    rec.searxng = ctx.opts.searxng === true || rec.searxng === true;
    writeRecord(rec);
    ctx.out(`MCP servers registered in: ${clients.join(", ")}`);
  }

  if (gitleaksNeeded) {
    const code = await installGitleaks(ctx, rec);
    if (code !== EXIT.ok) {
      return code;
    }
  }
  ctx.out(upgrade || changedVersion ? "system installation upgraded" : "system installation complete");
  return EXIT.ok;
}

function installTools(
  ctx: Ctx,
  rec: InstallRecord,
  existing: InstallRecord | undefined,
  fingerprint: string | undefined,
): void {
  const toolsDest = join(ctx.dataDir, "tools");
  const existedBefore = existing?.toolsDir?.existedBefore ?? exists(toolsDest);
  rmSync(toolsDest, { recursive: true, force: true });
  mkdirSync(ctx.dataDir, { recursive: true });
  cpSync(ctx.toolsSrc, toolsDest, { recursive: true });
  // EN: The tools run outside any npm project: their ESM marker and run-time dependencies are installed with them.
  // RU: Инструменты работают вне npm-проекта: маркер ESM и зависимости времени выполнения ставятся вместе с ними.
  writeFileSync(join(toolsDest, "package.json"), `${JSON.stringify({ private: true, type: "module" })}\n`);
  const resolve = createRequire(import.meta.url).resolve;
  for (const dep of TOOL_RUNTIME_DEPENDENCIES) {
    const depRoot = dirname(resolve(`${dep}/package.json`));
    cpSync(depRoot, join(toolsDest, "node_modules", dep), { recursive: true, dereference: true });
  }
  rec.toolsDir = {
    path: toolsDest,
    existedBefore,
    ...(fingerprint === undefined ? {} : { fingerprint }),
  };
  rec.tools = [];
  mkdirSync(ctx.binDir, { recursive: true });
  for (const name of TOOL_NAMES) {
    const target = join(toolsDest, "bin", `${name}.js`);
    if (!existsSync(target)) {
      ctx.err(`clodus install: ${name}.js is missing in the package tools`);
      continue;
    }
    chmodSync(target, 0o755);
    const link = join(ctx.binDir, name);
    const state = toolState(ctx, existing, name);
    if (state === "conflict") {
      continue;
    }
    if (exists(link)) {
      unlinkSync(link);
    }
    symlinkSync(target, link);
    rec.tools.push({ name, link, target, sha256: sha256(target) });
  }
}

/**
 * EN: Copies agents/ and deploy/ of a release archive or a source checkout into the data directory, the --source
 * EN: of every `clodus setup` call.
 * RU: Копирует agents/ и deploy/ архива релиза или исходников в каталог данных, --source каждого вызова `clodus setup`.
 */
function copyDataParts(ctx: Ctx, rec: InstallRecord, from: string): void {
  for (const part of ["agents", "deploy"]) {
    const dest = join(ctx.dataDir, part);
    const prior = rec.dataParts.find((p) => p.path === dest);
    const existedBefore = prior?.existedBefore ?? exists(dest);
    rmSync(dest, { recursive: true, force: true });
    cpSync(join(from, part), dest, { recursive: true });
    if (prior === undefined) {
      rec.dataParts.push({ path: dest, existedBefore });
    }
  }
}

function installReleaseBinary(
  ctx: Ctx,
  rec: InstallRecord,
  unpacked: string,
  binaryPath: string,
): void {
  let backup = rec.binary?.backup;
  if (rec.binary === undefined && exists(binaryPath)) {
    backup = join(ctx.dataDir, "backup", "clodus.prior");
    mkdirSync(dirname(backup), { recursive: true });
    renameSync(binaryPath, backup);
  }
  const tmp = join(ctx.binDir, `.clodus.new.${String(process.pid)}`);
  copyFileSync(join(unpacked, "clodus"), tmp);
  chmodSync(tmp, 0o755);
  renameSync(tmp, binaryPath);
  copyDataParts(ctx, rec, unpacked);
  rec.binary = {
    path: binaryPath,
    sha256: sha256(binaryPath),
    origin: "release",
    ...(backup === undefined ? {} : { backup }),
  };
}

async function installGitleaks(ctx: Ctx, rec: InstallRecord): Promise<number> {
  if ((await ctx.runner.which(GITLEAKS)) !== undefined) {
    rec.keptPackages.push(GITLEAKS);
    writeRecord(rec);
    ctx.out("kept: gitleaks is already installed");
    return EXIT.ok;
  }
  for (const manager of packageManager()) {
    if ((await ctx.runner.which(manager.name)) === undefined) {
      continue;
    }
    if (!(await runConfirmed(ctx, manager.name, manager.install, manager.privileged))) {
      ctx.err("clodus install: privileged command declined");
      return EXIT.declined;
    }
    rec.packages.push({ name: GITLEAKS, manager: manager.name });
    writeRecord(rec);
    ctx.out("gitleaks installed");
    return EXIT.ok;
  }
  ctx.err(
    "clodus install: missing prerequisite: gitleaks and no package manager (apt, dnf, brew); install gitleaks from https://github.com/gitleaks/gitleaks/releases",
  );
  return EXIT.missingPrerequisite;
}

/**
 * EN: Removes exactly what the system install record lists; keeps pre-existing or modified items and reports them.
 * EN: Exit codes: 0 done, 6 no record (nothing removed), 7 a privileged removal was declined.
 * RU: Удаляет ровно то, что перечислено в записи установки; сохраняет прежние и измененные объекты и сообщает о них.
 * RU: Коды выхода: 0 готово, 6 нет записи (ничего не удалено), 7 привилегированное удаление отклонено.
 */
export async function systemUninstall(opts: SystemOptions = {}): Promise<number> {
  const ctx = resolveCtx(opts);
  if (ctx === undefined) {
    return EXIT.usage;
  }
  try {
    return await uninstallSteps(ctx);
  } catch (error) {
    if (error instanceof ExitError) {
      return error.code;
    }
    ctx.err(`clodus uninstall: ${error instanceof Error ? error.message : String(error)}`);
    return EXIT.error;
  }
}

async function uninstallSteps(ctx: Ctx): Promise<number> {
  const rec = readRecord(ctx.dataDir);
  if (rec === undefined) {
    ctx.err("clodus uninstall: no system install record; nothing is removed");
    return EXIT.noRecord;
  }
  const foreignClients = rec.mcp.filter((m) => m.preExisting).map((m) => m.client);
  const ownClients = rec.mcp.filter((m) => !m.preExisting).map((m) => m.client);
  const mcpRemoval = ownClients.length > 0 || rec.searxng === true;

  if (ctx.dryRun) {
    if (mcpRemoval) {
      ctx.out(`plan: remove MCP registrations (${ownClients.join(", ") || "none"}) through clodus setup`);
    }
    for (const c of foreignClients) {
      ctx.out(`plan: keep MCP registration of ${c} (existed before the install)`);
    }
    for (const p of rec.packages) {
      ctx.out(`plan: remove package ${p.name} with ${p.manager} (privileged, confirmed)`);
    }
    for (const p of rec.keptPackages) {
      ctx.out(`plan: keep package ${p} (existed before the install)`);
    }
    if (rec.binary !== undefined) {
      ctx.out(`plan: remove ${rec.binary.path}`);
    }
    for (const t of rec.tools) {
      ctx.out(`plan: remove ${t.link}`);
    }
    if (rec.toolsDir !== undefined) {
      ctx.out(`plan: remove ${rec.toolsDir.path}`);
    }
    for (const part of rec.dataParts) {
      ctx.out(`plan: remove ${part.path}`);
    }
    ctx.out(`plan: delete the install record ${ctx.dataDir} last`);
    return EXIT.ok;
  }

  let declined = false;
  if (mcpRemoval) {
    const binary = rec.binary?.path;
    if (binary === undefined || !existsSync(binary)) {
      ctx.err("clodus uninstall: clodus binary is missing, MCP registrations cannot be removed");
    } else {
      // EN: Records of older installers registered a source build from the checkout, without data parts.
      // RU: Записи старых установщиков регистрировали сборку из исходников из каталога исходников, без данных.
      const source =
        rec.binary?.origin === "source" && !existsSync(join(ctx.dataDir, "agents"))
          ? (ctx.opts.sourceDir ?? ctx.dataDir)
          : ctx.dataDir;
      // EN: Each project a registration was written to is cleaned; records of older installers have no root.
      // RU: Очищается каждый проект, в который писалась регистрация; у записей старых установщиков нет root.
      const roots = [...new Set(rec.mcp.filter((m) => !m.preExisting).map((m) => m.root))];
      for (const root of roots.length > 0 ? roots : [undefined]) {
        const result = await ctx.runner.run(
          binary,
          setupArgs(ctx, source, foreignClients, false, root),
        );
        if (result.status !== 0) {
          ctx.err(`clodus uninstall: clodus setup failed: ${result.stderr.trim()}`);
          return EXIT.error;
        }
      }
      ctx.out(`removed MCP registrations: ${ownClients.join(", ") || "none"}`);
    }
  }
  for (const c of foreignClients) {
    ctx.out(`kept: MCP registration of ${c} existed before the install`);
  }
  for (const p of rec.packages) {
    const manager = packageManager().find((m) => m.name === p.manager);
    if (manager === undefined) {
      ctx.err(`clodus uninstall: unknown package manager ${p.manager}`);
      declined = true;
      continue;
    }
    if (!(await runConfirmed(ctx, manager.name, manager.remove, manager.privileged))) {
      ctx.out(`kept: package ${p.name} (removal declined)`);
      declined = true;
    } else {
      ctx.out(`removed package ${p.name}`);
    }
  }
  for (const p of rec.keptPackages) {
    ctx.out(`kept: package ${p} existed before the install`);
  }
  if (rec.binary !== undefined) {
    const { path, sha256: hash, backup } = rec.binary;
    if (!exists(path)) {
      ctx.out(`already absent: ${path}`);
    } else if (sha256(path) !== hash) {
      ctx.out(`kept: ${path} was changed after the install`);
    } else {
      rmSync(path);
      ctx.out(`removed ${path}`);
      if (backup !== undefined && existsSync(backup)) {
        renameSync(backup, path);
        ctx.out(`restored prior ${path}`);
      }
    }
  }
  let toolKept = false;
  for (const t of rec.tools) {
    if (!exists(t.link)) {
      continue;
    }
    if (!isLink(t.link) || readlinkSync(t.link) !== t.target) {
      ctx.out(`kept: ${t.link} was changed after the install`);
      toolKept = true;
    } else if (existsSync(t.target) && sha256(t.target) !== t.sha256) {
      ctx.out(`kept: ${t.target} was changed after the install`);
      toolKept = true;
    } else {
      unlinkSync(t.link);
      ctx.out(`removed ${t.link}`);
    }
  }
  if (rec.toolsDir !== undefined) {
    if (toolKept || rec.toolsDir.existedBefore) {
      ctx.out(`kept: ${rec.toolsDir.path}`);
    } else {
      rmSync(rec.toolsDir.path, { recursive: true, force: true });
      ctx.out(`removed ${rec.toolsDir.path}`);
    }
  }
  for (const part of rec.dataParts) {
    if (part.existedBefore) {
      ctx.out(`kept: ${part.path} existed before the install`);
    } else {
      rmSync(part.path, { recursive: true, force: true });
      ctx.out(`removed ${part.path}`);
    }
  }
  if (declined) {
    ctx.err("clodus uninstall: some removals were declined; the install record is kept");
    return EXIT.declined;
  }
  rmSync(join(ctx.dataDir, "backup"), { recursive: true, force: true });
  deleteRecord(ctx.dataDir);
  try {
    if (readdirSync(ctx.dataDir).length === 0) {
      rmdirSync(ctx.dataDir);
    }
  } catch {
    // EN: The directory is gone or still holds foreign files; both are fine.
    // RU: Каталога нет или в нем чужие файлы; оба случая допустимы.
  }
  ctx.out("system installation removed");
  return EXIT.ok;
}
