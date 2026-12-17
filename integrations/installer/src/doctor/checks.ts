// EN: The checks of `clodus doctor`: system scope (install record, tools, binary, MCP) and project scope (install
// EN: manifest, managed files, hooks, `.gitignore` block, settings). Every external probe goes through the Runner.
// RU: Проверки `clodus doctor`: системный уровень (запись установки, инструменты, бинарный файл, MCP) и проектный
// RU: (манифест установки, managed-файлы, hooks, блок `.gitignore`, настройки). Любая внешняя проверка идет через Runner.
import { createHash } from "node:crypto";
import {
  accessSync,
  constants,
  existsSync,
  lstatSync,
  readFileSync,
  readlinkSync,
} from "node:fs";
import { dirname, join, resolve } from "node:path";
import { parse } from "yaml";
import { loadManifest } from "../cli/manifest.js";
import {
  BLOCK_BEGIN,
  GitignoreBlockError,
  applyGitignoreBlock,
} from "../project/gitignore.js";
import {
  InstallManifestError,
  hashBytes,
  readInstallManifest,
  type InstallManifest,
  resolveTarget,
} from "../project/install-manifest.js";
import { readRecord } from "../system/record.js";
import { TOOL_NAMES } from "../system/commands.js";
import type { InstallRecord } from "../system/types.js";
import { SETTINGS_FILES } from "./settings-keys.js";
import type { CheckResult, DoctorContext, RepairKind } from "./types.js";

const REQUIRED_HOOKS: Readonly<Record<string, string>> = {
  PreToolUse: "aidlc-hook pre-tool-use",
  SubagentStop: "aidlc-hook subagent-stop",
  Stop: "aidlc-hook stop",
  SessionStart: "aidlc-hook session-start",
};

function pass(id: string, detail?: string): CheckResult {
  return detail === undefined ? { id, status: "pass" } : { id, status: "pass", detail };
}

function skip(id: string, detail: string): CheckResult {
  return { id, status: "skip", detail };
}

function fail(
  id: string,
  cause: string,
  repair: string,
  extra: { repairKind?: RepairKind; privileged?: boolean } = {},
): CheckResult {
  return {
    id,
    status: "fail",
    cause,
    repair,
    ...(extra.repairKind === undefined ? {} : { repairKind: extra.repairKind }),
    ...(extra.privileged === true ? { privileged: true } : {}),
  };
}

function message(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function sha256(path: string): string {
  return createHash("sha256").update(readFileSync(path)).digest("hex");
}

/**
 * EN: True when the nearest existing ancestor of `path` is writable by the current user.
 * RU: Истина, если ближайший существующий предок `path` доступен текущему пользователю на запись.
 */
export function canWrite(path: string): boolean {
  let current = resolve(path);
  while (!existsSync(current)) {
    const parent = dirname(current);
    if (parent === current) {
      return false;
    }
    current = parent;
  }
  try {
    accessSync(current, constants.W_OK);
    return true;
  } catch {
    return false;
  }
}

function systemRepair(ctx: DoctorContext): {
  repairKind?: RepairKind;
  privileged?: boolean;
} {
  return canWrite(ctx.binDir) && canWrite(ctx.dataDir)
    ? { repairKind: "system" }
    : { privileged: true };
}

function binaryPath(ctx: DoctorContext, record: InstallRecord): string {
  return record.binary?.path ?? join(ctx.binDir, "clodus");
}

async function checkTools(
  ctx: DoctorContext,
  record: InstallRecord,
): Promise<CheckResult[]> {
  const results: CheckResult[] = [];
  const problems: string[] = [];
  for (const name of TOOL_NAMES) {
    const entry = record.tools.find((tool) => tool.name === name);
    if (entry === undefined) {
      problems.push(`${name}: not in the install record`);
      continue;
    }
    const stats = lstatSync(entry.link, { throwIfNoEntry: false });
    if (stats === undefined) {
      problems.push(`${name}: link ${entry.link} is missing`);
    } else if (!stats.isSymbolicLink()) {
      problems.push(`${name}: ${entry.link} is not a symbolic link`);
    } else if (
      resolve(dirname(entry.link), readlinkSync(entry.link)) !== resolve(entry.target)
    ) {
      problems.push(`${name}: link ${entry.link} points to another target`);
    }
    if (!existsSync(entry.target)) {
      problems.push(`${name}: target ${entry.target} is missing`);
    } else if (sha256(entry.target) !== entry.sha256) {
      problems.push(`${name}: target ${entry.target} differs from the record (sha256)`);
    }
  }
  results.push(
    problems.length === 0
      ? pass("system.tools", `${String(TOOL_NAMES.length)} tools match the record`)
      : fail(
          "system.tools",
          problems.join("; "),
          "clodus doctor --fix (or clodus upgrade)",
          systemRepair(ctx),
        ),
  );
  const missing: string[] = [];
  for (const name of TOOL_NAMES) {
    if ((await ctx.runner.which(name)) === undefined) {
      missing.push(name);
    }
  }
  results.push(
    missing.length === 0
      ? pass("system.path", "all tools are found on PATH")
      : fail(
          "system.path",
          `not found on PATH: ${missing.join(", ")}`,
          `export PATH="${ctx.binDir}:$PATH"`,
        ),
  );
  return results;
}

async function checkBinary(
  ctx: DoctorContext,
  record: InstallRecord,
): Promise<CheckResult[]> {
  const path = binaryPath(ctx, record);
  const repair = "clodus doctor --fix (or clodus upgrade)";
  let result: CheckResult;
  if (record.binary === undefined || !existsSync(path)) {
    result = fail("system.binary", `clodus binary ${path} is missing`, repair, systemRepair(ctx));
  } else if (sha256(path) !== record.binary.sha256) {
    result = fail(
      "system.binary",
      `clodus binary ${path} differs from the record (sha256)`,
      repair,
      systemRepair(ctx),
    );
  } else {
    // EN: The binary prints `clodus <version> (...)`; a source build reports `devel`, so only a release binary is
    // EN: compared with the record version.
    // RU: Бинарный файл печатает `clodus <версия> (...)`; сборка из исходников сообщает `devel`, поэтому с версией
    // RU: записи сравнивается только бинарный файл релиза.
    const probe = await ctx.runner.run(path, ["version"]);
    const reported = probe.stdout.trim();
    const words = reported.split(/\s+/);
    if (probe.status !== 0) {
      result = fail(
        "system.binary",
        `${path} version exited with ${String(probe.status)}`,
        repair,
        systemRepair(ctx),
      );
    } else if (
      record.binary.origin === "release" &&
      !words.includes(record.version) &&
      !words.includes(`v${record.version}`)
    ) {
      result = fail(
        "system.binary",
        `clodus binary reports version ${reported}, the record has ${record.version}`,
        repair,
        systemRepair(ctx),
      );
    } else {
      result = pass("system.binary", `${path} ${reported}`);
    }
  }
  return [result];
}

async function checkMcp(
  ctx: DoctorContext,
  record: InstallRecord,
  binaryOk: boolean,
): Promise<CheckResult> {
  if (record.mcp.length === 0) {
    return skip("system.mcp", "no MCP registration in the record");
  }
  if (!binaryOk) {
    return skip("system.mcp", "clodus binary check failed");
  }
  // EN: Records of older installers registered a source build from the checkout, without data parts.
  // RU: Записи старых установщиков регистрировали сборку из исходников из каталога исходников, без данных.
  const source =
    record.binary?.origin === "source" && !existsSync(join(record.dataDir, "agents"))
      ? (ctx.sourceDir ?? record.dataDir)
      : record.dataDir;
  const unregistered: string[] = [];
  for (const { client } of record.mcp) {
    const probe = await ctx.runner.run(binaryPath(ctx, record), [
      "setup",
      "--check",
      "--source",
      source,
      "--clients",
      client,
    ]);
    if (probe.status !== 0) {
      unregistered.push(client);
    }
  }
  return unregistered.length === 0
    ? pass("system.mcp", `registered in: ${record.mcp.map((m) => m.client).join(", ")}`)
    : fail(
        "system.mcp",
        `MCP servers are not registered in: ${unregistered.join(", ")}`,
        `clodus setup --yes --source ${source} --clients ${unregistered.join(",")}`,
      );
}

/**
 * EN: Checks of the system scope; without a valid install record the dependent checks are skipped.
 * RU: Проверки системного уровня; без корректной записи установки зависимые проверки пропускаются.
 */
export async function checkSystem(ctx: DoctorContext): Promise<CheckResult[]> {
  let record: InstallRecord | undefined;
  try {
    record = readRecord(ctx.dataDir);
  } catch (error) {
    return [
      fail("system.record", message(error), "clodus install --scope system"),
    ];
  }
  if (record === undefined) {
    return [
      fail(
        "system.record",
        `no system install record in ${ctx.dataDir}`,
        "clodus install --scope system",
      ),
    ];
  }
  const results: CheckResult[] = [pass("system.record", `version ${record.version}`)];
  results.push(
    record.version === ctx.version
      ? pass("system.version", ctx.version)
      : fail(
          "system.version",
          `record version ${record.version}, package version ${ctx.version}`,
          "clodus upgrade",
          systemRepair(ctx),
        ),
  );
  results.push(...(await checkTools(ctx, record)));
  const binary = await checkBinary(ctx, record);
  results.push(...binary);
  results.push(await checkMcp(ctx, record, binary.every((r) => r.status === "pass")));
  return results;
}

function projectChecks(
  ctx: DoctorContext,
  root: string,
): CheckResult[] {
  const results: CheckResult[] = [];
  let manifest: InstallManifest | undefined;
  try {
    manifest = readInstallManifest(root);
  } catch (error) {
    results.push(
      fail("project.manifest", message(error), "clodus install --scope project --force"),
      skip("project.files", "install manifest is invalid"),
    );
    return [...results, ...restOfProject(root)];
  }
  if (manifest === undefined) {
    results.push(
      fail(
        "project.manifest",
        "no .clodus/install-manifest.json",
        "clodus install --scope project",
        { repairKind: "project-files" },
      ),
    );
    results.push(skip("project.files", "no install manifest"));
    return [...results, ...restOfProject(root)];
  }
  results.push(
    manifest.version === ctx.version
      ? pass("project.manifest", `version ${manifest.version}`)
      : fail(
          "project.manifest",
          `manifest version ${manifest.version}, package version ${ctx.version}`,
          "clodus upgrade",
          { repairKind: "project-files" },
        ),
  );
  results.push(checkFiles(ctx, root, manifest.files));
  return [...results, ...restOfProject(root)];
}

function seedTargets(ctx: DoctorContext): ReadonlySet<string> {
  if (ctx.templatesRoot === undefined) {
    return new Set();
  }
  try {
    const manifest = loadManifest(join(ctx.templatesRoot, "manifest.json"));
    return new Set(
      manifest.entries.filter((e) => e.kind === "seed").map((e) => e.target),
    );
  } catch {
    // EN: Without readable templates every file is treated as managed.
    // RU: Без читаемых шаблонов каждый файл считается managed.
    return new Set();
  }
}

function checkFiles(
  ctx: DoctorContext,
  root: string,
  files: Readonly<Record<string, { readonly hash: string }>>,
): CheckResult {
  const seeds = seedTargets(ctx);
  const missing: string[] = [];
  const modified: string[] = [];
  for (const [target, { hash }] of Object.entries(files)) {
    const path = resolveTarget(root, target);
    const stats = lstatSync(path, { throwIfNoEntry: false });
    if (stats === undefined) {
      missing.push(target);
    } else if (!stats.isFile() || hashBytes(readFileSync(path)) !== hash) {
      if (!seeds.has(target)) {
        modified.push(target);
      }
    }
  }
  if (missing.length === 0 && modified.length === 0) {
    return pass("project.files", `${String(Object.keys(files).length)} files checked`);
  }
  const parts = [
    ...(missing.length > 0 ? [`missing: ${missing.join(", ")}`] : []),
    ...(modified.length > 0 ? [`modified locally: ${modified.join(", ")}`] : []),
  ];
  return fail(
    "project.files",
    parts.join("; "),
    modified.length > 0
      ? `review the local changes (git diff -- ${modified.join(" ")}), then clodus install --scope project --force`
      : "clodus doctor --fix (or clodus upgrade)",
    // EN: Modified files are only reported; the automatic repair covers missing files.
    // RU: Измененные файлы только сообщаются; автоматический ремонт покрывает отсутствующие файлы.
    missing.length > 0 ? { repairKind: "project-files" } : {},
  );
}

function restOfProject(root: string): CheckResult[] {
  return [
    checkHooks(root),
    checkGitignore(root),
    checkProjectSettings(root),
    checkPersonalSettings(root),
  ];
}

function checkHooks(root: string): CheckResult {
  const id = "project.hooks";
  const path = join(root, ".claude", "settings.json");
  if (!existsSync(path)) {
    return fail(id, ".claude/settings.json is missing", "clodus install --scope project", {
      repairKind: "project-files",
    });
  }
  let data: unknown;
  try {
    data = JSON.parse(readFileSync(path, "utf8"));
  } catch (error) {
    return fail(id, `.claude/settings.json is not valid JSON: ${message(error)}`, "fix the JSON syntax of .claude/settings.json");
  }
  const hooks =
    typeof data === "object" && data !== null && "hooks" in data
      ? data.hooks
      : undefined;
  const absent: string[] = [];
  for (const [event, command] of Object.entries(REQUIRED_HOOKS)) {
    const groups =
      typeof hooks === "object" && hooks !== null
        ? (hooks as Record<string, unknown>)[event]
        : undefined;
    if (!JSON.stringify(groups ?? null).includes(`"${command}"`)) {
      absent.push(`${event} (${command})`);
    }
  }
  return absent.length === 0
    ? pass(id, "all hooks registered")
    : fail(
        id,
        `hooks missing in .claude/settings.json: ${absent.join(", ")}`,
        "add the hooks of the template .claude/settings.json (clodus install --scope project writes it only when absent)",
      );
}

function checkGitignore(root: string): CheckResult {
  const id = "project.gitignore";
  const path = join(root, ".gitignore");
  const repair = "clodus doctor --fix";
  const current = existsSync(path) ? readFileSync(path, "utf8") : "";
  if (!current.includes(BLOCK_BEGIN)) {
    return fail(id, ".gitignore has no clodus managed block", repair, {
      repairKind: "gitignore",
    });
  }
  try {
    return applyGitignoreBlock(current) === current
      ? pass(id)
      : fail(id, ".gitignore managed block is out of date", repair, {
          repairKind: "gitignore",
        });
  } catch (error) {
    return fail(
      id,
      error instanceof GitignoreBlockError ? error.message : message(error),
      "repair the clodus block markers of .gitignore by hand",
    );
  }
}

function loadYaml(path: string): { document: Record<string, unknown> } | { error: string } {
  let parsed: unknown;
  try {
    parsed = parse(readFileSync(path, "utf8"));
  } catch (error) {
    return { error: `invalid YAML: ${message(error)}` };
  }
  const document = parsed ?? {};
  if (typeof document !== "object" || Array.isArray(document)) {
    return { error: "must be a mapping" };
  }
  return { document: document as Record<string, unknown> };
}

function checkProjectSettings(root: string): CheckResult {
  const id = "project.settings";
  const problems: string[] = [];
  let seen = 0;
  for (const name of Object.keys(SETTINGS_FILES)) {
    const file = `memory-bank/${name}.yaml`;
    const path = join(root, file);
    if (!existsSync(path)) {
      continue;
    }
    seen += 1;
    const loaded = loadYaml(path);
    if ("error" in loaded) {
      problems.push(`${file}: ${loaded.error}`);
    }
  }
  return problems.length === 0
    ? pass(id, `${String(seen)} files checked`)
    : fail(id, problems.join("; "), "fix the listed files; the templates are in the package (clodus install)");
}

function checkPersonalSettings(root: string): CheckResult {
  const id = "project.personal-settings";
  const problems: string[] = [];
  let seen = 0;
  for (const [name, classes] of Object.entries(SETTINGS_FILES)) {
    const file = `memory-bank/${name}.local.yaml`;
    const path = join(root, file);
    if (!existsSync(path)) {
      continue;
    }
    seen += 1;
    const loaded = loadYaml(path);
    if ("error" in loaded) {
      problems.push(`${file}: ${loaded.error}`);
      continue;
    }
    for (const key of Object.keys(loaded.document)) {
      const keyClass = Object.hasOwn(classes, key) ? classes[key] : undefined;
      if (keyClass === undefined) {
        problems.push(`${file}: unknown key ${key}`);
      } else if (keyClass === "project") {
        problems.push(`${file}: ${key} is a project key, allowed only in memory-bank/${name}.yaml`);
      }
    }
  }
  return problems.length === 0
    ? pass(id, `${String(seen)} files checked`)
    : fail(
        id,
        problems.join("; "),
        "remove the listed keys from the personal files (they belong to the project files)",
      );
}

/**
 * EN: Checks of the project scope; outside a git repository one skipped check is returned.
 * RU: Проверки проектного уровня; вне git-репозитория возвращается одна пропущенная проверка.
 */
export function checkProject(ctx: DoctorContext): CheckResult[] {
  if (ctx.projectRoot === undefined) {
    return [skip("project.repository", "not inside a git repository")];
  }
  try {
    return projectChecks(ctx, ctx.projectRoot);
  } catch (error) {
    return [
      fail(
        "project.manifest",
        error instanceof InstallManifestError ? error.message : message(error),
        "clodus install --scope project --force",
      ),
    ];
  }
}
