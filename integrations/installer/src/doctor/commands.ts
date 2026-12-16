// EN: Handler of `clodus doctor [--json] [--fix]`: runs the checks, optionally repairs what needs no privilege and
// EN: re-runs the checks. Returns the exit code.
// RU: Обработчик `clodus doctor [--json] [--fix]`: выполняет проверки, при необходимости чинит то, что не требует
// RU: привилегий, и повторяет проверки. Возвращает код выхода.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { packageVersion } from "../cli/version.js";
import {
  installProject,
  upgradeProject,
} from "../project/engine.js";
import { applyGitignoreBlock } from "../project/gitignore.js";
import { readInstallManifest } from "../project/install-manifest.js";
import { systemUpgrade } from "../system/commands.js";
import { readRecord } from "../system/record.js";
import { createRealRunner } from "../system/runner.js";
import { checkProject, checkSystem } from "./checks.js";
import { repositoryRoot } from "./repo.js";
import {
  DOCTOR_EXIT,
  type CheckResult,
  type DoctorContext,
  type DoctorOptions,
  type RepairKind,
} from "./types.js";

/**
 * EN: One executed repair of `--fix`.
 * RU: Один выполненный ремонт `--fix`.
 */
export interface RepairOutcome {
  readonly kind: RepairKind;
  readonly ok: boolean;
  readonly detail: string;
}

/**
 * EN: Final report of the doctor; `ok` is true only when no check failed.
 * RU: Итоговый отчет doctor; `ok` истинно только когда ни одна проверка не провалена.
 */
export interface DoctorReport {
  readonly ok: boolean;
  readonly checks: readonly CheckResult[];
  readonly repairs?: readonly RepairOutcome[];
}

function resolveContext(opts: DoctorOptions): DoctorContext | undefined {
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
  if (binDir === undefined || dataDir === undefined) {
    return undefined;
  }
  return {
    runner: opts.runner ?? createRealRunner(env),
    env,
    binDir,
    dataDir,
    version: opts.version ?? packageVersion(),
    templatesRoot: opts.templatesRoot,
    sourceDir: opts.sourceDir,
    projectRoot: repositoryRoot(opts.cwd ?? process.cwd()),
  };
}

async function runChecks(ctx: DoctorContext): Promise<CheckResult[]> {
  return [...(await checkSystem(ctx)), ...checkProject(ctx)];
}

/**
 * EN: Plain-text lines of the checks: one line per check, failed checks carry the cause and the repair command.
 * RU: Текстовые строки проверок: одна строка на проверку, у проваленных указаны причина и команда ремонта.
 */
export function formatReport(report: DoctorReport): string[] {
  const lines: string[] = [];
  for (const check of report.checks) {
    if (check.status === "pass") {
      lines.push(`ok    ${check.id}${check.detail === undefined ? "" : `: ${check.detail}`}`);
    } else if (check.status === "skip") {
      lines.push(`skip  ${check.id}: ${check.detail ?? ""}`);
    } else {
      lines.push(`FAIL  ${check.id}: ${check.cause ?? ""}`);
      lines.push(
        `      repair: ${check.repair ?? ""}${check.privileged === true ? " (needs elevated privileges, not run by --fix)" : ""}`,
      );
    }
  }
  for (const repair of report.repairs ?? []) {
    lines.push(`fix   ${repair.kind}: ${repair.ok ? "done" : "failed"}${repair.detail === "" ? "" : ` (${repair.detail})`}`);
  }
  const failed = report.checks.filter((c) => c.status === "fail").length;
  lines.push(failed === 0 ? "all checks passed" : `${String(failed)} check(s) failed`);
  return lines;
}

async function repairSystem(
  ctx: DoctorContext,
  opts: DoctorOptions,
): Promise<RepairOutcome> {
  const log: string[] = [];
  const record = readRecord(ctx.dataDir);
  if (record === undefined) {
    return { kind: "system", ok: false, detail: "no install record" };
  }
  const run = opts.reinstallSystem ?? systemUpgrade;
  const code = await run({
    yes: true,
    dataDir: ctx.dataDir,
    binDir: ctx.binDir,
    env: ctx.env,
    runner: ctx.runner,
    version: ctx.version,
    clients: record.mcp.map((m) => m.client),
    gitleaks: false,
    fromSource: record.binary?.origin === "source",
    ...(opts.toolsDir === undefined ? {} : { toolsDir: opts.toolsDir }),
    ...(ctx.sourceDir === undefined ? {} : { sourceDir: ctx.sourceDir }),
    out: (line) => log.push(line),
    err: (line) => log.push(line),
  });
  return {
    kind: "system",
    ok: code === 0,
    detail: code === 0 ? "tools and binary reinstalled" : `exit ${String(code)}: ${log.join(" | ")}`,
  };
}

function repairProjectFiles(
  ctx: DoctorContext,
  root: string,
): RepairOutcome {
  if (ctx.templatesRoot === undefined) {
    return { kind: "project-files", ok: false, detail: "package templates not found" };
  }
  try {
    const manifest = readInstallManifest(root);
    const common = {
      projectRoot: root,
      force: false,
      dryRun: false,
      packageVersion: ctx.version,
      templatesRoot: ctx.templatesRoot,
    };
    if (manifest === undefined) {
      installProject({ ...common, clients: ["claude"] });
    } else {
      upgradeProject({ ...common, clients: manifest.clients });
    }
    return { kind: "project-files", ok: true, detail: "managed files rewritten, modified files kept" };
  } catch (error) {
    return {
      kind: "project-files",
      ok: false,
      detail: error instanceof Error ? error.message : String(error),
    };
  }
}

function repairGitignore(root: string): RepairOutcome {
  try {
    const path = join(root, ".gitignore");
    let current = "";
    try {
      current = readFileSync(path, "utf8");
    } catch {
      // EN: No .gitignore yet: the block is created in an empty file.
      // RU: .gitignore еще нет: блок создается в пустом файле.
    }
    writeFileSync(path, applyGitignoreBlock(current), "utf8");
    return { kind: "gitignore", ok: true, detail: "managed block rewritten" };
  } catch (error) {
    return {
      kind: "gitignore",
      ok: false,
      detail: error instanceof Error ? error.message : String(error),
    };
  }
}

async function applyRepairs(
  ctx: DoctorContext,
  opts: DoctorOptions,
  checks: readonly CheckResult[],
): Promise<RepairOutcome[]> {
  const kinds = new Set<RepairKind>();
  for (const check of checks) {
    if (check.status === "fail" && check.privileged !== true && check.repairKind !== undefined) {
      kinds.add(check.repairKind);
    }
  }
  const outcomes: RepairOutcome[] = [];
  if (kinds.has("system")) {
    outcomes.push(await repairSystem(ctx, opts));
  }
  if (ctx.projectRoot !== undefined) {
    if (kinds.has("project-files")) {
      outcomes.push(repairProjectFiles(ctx, ctx.projectRoot));
    }
    if (kinds.has("gitignore")) {
      outcomes.push(repairGitignore(ctx.projectRoot));
    }
  }
  return outcomes;
}

/**
 * EN: Runs the doctor: exit code 0 when every check passes (after `--fix` the checks are re-run), 1 otherwise.
 * EN: `--json` prints the report as one JSON object.
 * RU: Запускает doctor: код выхода 0, когда все проверки пройдены (после `--fix` проверки повторяются), иначе 1.
 * RU: `--json` печатает отчет одним объектом JSON.
 */
export async function doctor(opts: DoctorOptions = {}): Promise<number> {
  const out = opts.out ?? ((line: string) => void process.stdout.write(`${line}\n`));
  const err = opts.err ?? ((line: string) => void process.stderr.write(`${line}\n`));
  const ctx = resolveContext(opts);
  if (ctx === undefined) {
    err("clodus doctor: HOME is not set and no bin or data directory is given");
    return DOCTOR_EXIT.failed;
  }
  let checks = await runChecks(ctx);
  let repairs: RepairOutcome[] | undefined;
  if (opts.fix === true) {
    repairs = await applyRepairs(ctx, opts, checks);
    checks = await runChecks(ctx);
  }
  const report: DoctorReport = {
    ok: checks.every((c) => c.status !== "fail"),
    checks,
    ...(repairs === undefined ? {} : { repairs }),
  };
  if (opts.json === true) {
    out(JSON.stringify(report, null, 2));
  } else {
    for (const line of formatReport(report)) {
      out(line);
    }
  }
  return report.ok ? DOCTOR_EXIT.ok : DOCTOR_EXIT.failed;
}
