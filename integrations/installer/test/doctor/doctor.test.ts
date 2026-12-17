// EN: Tests of `clodus doctor` (stories doctor-checks, doctor-fix): every probe goes through a fake runner and every
// EN: file lives in a temporary directory.
// RU: Тесты `clodus doctor` (истории doctor-checks, doctor-fix): каждая проверка идет через поддельный исполнитель, а
// RU: каждый файл находится во временном каталоге.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { doctor, formatReport } from "../../src/doctor/commands.js";
import type { DoctorReport } from "../../src/doctor/commands.js";
import { projectInstall } from "../../src/project/commands.js";
import { writeRecord } from "../../src/system/record.js";
import { TOOL_NAMES } from "../../src/system/commands.js";
import type { InstallRecord, Runner, RunResult } from "../../src/system/types.js";
import { INSTALLER_DIR } from "../cli/paths.js";

const VERSION = "1.2.3";

let base = "";
beforeEach(() => {
  base = mkdtempSync(join(tmpdir(), "clodus-doctor-"));
});
afterEach(() => {
  rmSync(base, { recursive: true, force: true });
});

function sha(text: string): string {
  return createHash("sha256").update(text).digest("hex");
}

interface FakeRunner extends Runner {
  readonly calls: string[][];
}

function fakeRunner(
  options: { offPath?: readonly string[]; mcpStatus?: number; binaryVersion?: string } = {},
): FakeRunner {
  const calls: string[][] = [];
  return {
    calls,
    which(command) {
      return Promise.resolve(options.offPath?.includes(command) === true ? undefined : `/fake/${command}`);
    },
    run(command, args): Promise<RunResult> {
      calls.push([command, ...args]);
      if (args[0] === "version") {
        return Promise.resolve({ status: 0, stdout: `clodus ${options.binaryVersion ?? VERSION} (commit abc, go1.27.0)\n`, stderr: "" });
      }
      return Promise.resolve({ status: options.mcpStatus ?? 0, stdout: "", stderr: "" });
    },
    download() {
      return Promise.reject(new Error("the doctor never downloads"));
    },
  };
}

interface System {
  readonly binDir: string;
  readonly dataDir: string;
}

// EN: Builds a consistent system installation: tools, links, binary and the install record.
// RU: Создает согласованную системную установку: инструменты, ссылки, бинарный файл и запись установки.
function makeSystem(): System {
  const binDir = join(base, "bin");
  const dataDir = join(base, "data");
  mkdirSync(binDir, { recursive: true });
  const tools = TOOL_NAMES.map((name) => {
    const target = join(dataDir, "tools", "bin", `${name}.js`);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, `// ${name}\n`);
    const link = join(binDir, name);
    symlinkSync(target, link);
    return { name, link, target, sha256: sha(`// ${name}\n`) };
  });
  const binary = join(binDir, "clodus");
  writeFileSync(binary, "binary");
  const record: InstallRecord = {
    schema: "clodus-system-install/v1",
    version: VERSION,
    installedAt: "2026-12-16T00:00:00Z",
    binDir,
    dataDir,
    tools,
    binary: { path: binary, sha256: sha("binary"), origin: "release" },
    dataParts: [],
    mcp: [{ client: "claude", preExisting: false }],
    packages: [],
    keptPackages: [],
  };
  writeRecord(record);
  return { binDir, dataDir };
}

async function run(
  system: System,
  options: Parameters<typeof doctor>[0] = {},
): Promise<{ code: number; report: DoctorReport; lines: string[] }> {
  const lines: string[] = [];
  const code = await doctor({
    json: true,
    binDir: system.binDir,
    dataDir: system.dataDir,
    env: { HOME: base },
    runner: fakeRunner(),
    version: VERSION,
    cwd: join(base, "not-a-repo"),
    out: (line) => lines.push(line),
    err: (line) => lines.push(line),
    ...options,
  });
  const text = lines.join("\n");
  const report =
    options.json === false
      ? ({ ok: false, checks: [] } as DoctorReport)
      : (JSON.parse(text) as DoctorReport);
  return { code, report, lines };
}

function status(report: DoctorReport, id: string): string | undefined {
  return report.checks.find((check) => check.id === id)?.status;
}

describe("doctor-checks system scope", () => {
  test("AC-1 a consistent installation passes every system check and exits 0", async () => {
    mkdirSync(join(base, "not-a-repo"));
    const system = makeSystem();

    const { code, report } = await run(system);

    expect(code).toBe(0);
    expect(report.ok).toBe(true);
    for (const id of ["system.record", "system.version", "system.tools", "system.path", "system.binary", "system.mcp"]) {
      expect(status(report, id), id).toBe("pass");
    }
    expect(status(report, "project.repository")).toBe("skip");
  });

  test("AC-2 a missing record fails with id, cause and repair command", async () => {
    mkdirSync(join(base, "not-a-repo"));
    const system = { binDir: join(base, "bin"), dataDir: join(base, "data") };

    const { code, report } = await run(system);

    expect(code).toBe(1);
    const check = report.checks.find((c) => c.id === "system.record");
    expect(check?.status).toBe("fail");
    expect(check?.cause).toContain("no system install record");
    expect(check?.repair).toBe("clodus install --scope system");
  });

  test("AC-1 a modified tool, a missing link and an off-PATH tool are each reported", async () => {
    mkdirSync(join(base, "not-a-repo"));
    const system = makeSystem();
    writeFileSync(join(system.dataDir, "tools", "bin", "aidlc-git.js"), "tampered");
    unlinkSync(join(system.binDir, "aidlc-gate"));

    const { code, report } = await run(system, { runner: fakeRunner({ offPath: ["aidlc-run"] }) });

    expect(code).toBe(1);
    const tools = report.checks.find((c) => c.id === "system.tools");
    expect(tools?.cause).toContain("aidlc-git: target");
    expect(tools?.cause).toContain("aidlc-gate: link");
    expect(tools?.repairKind).toBe("system");
    const path = report.checks.find((c) => c.id === "system.path");
    expect(path?.status).toBe("fail");
    expect(path?.cause).toContain("aidlc-run");
  });

  test("AC-1 binary version and MCP registration are probed through the runner", async () => {
    mkdirSync(join(base, "not-a-repo"));
    const system = makeSystem();

    const wrongVersion = await run(system, { runner: fakeRunner({ binaryVersion: "9.9.9" }) });
    const notRegistered = await run(system, { runner: fakeRunner({ mcpStatus: 1 }) });

    expect(status(wrongVersion.report, "system.binary")).toBe("fail");
    expect(status(wrongVersion.report, "system.mcp")).toBe("skip");
    const mcp = notRegistered.report.checks.find((c) => c.id === "system.mcp");
    expect(mcp?.status).toBe("fail");
    expect(mcp?.repair).toContain("clodus setup");
  });

  test("AC-1 a version different from the record fails system.version", async () => {
    mkdirSync(join(base, "not-a-repo"));
    const system = makeSystem();

    const { report } = await run(system, { version: "2.0.0" });

    expect(report.checks.find((c) => c.id === "system.version")?.repair).toBe("clodus upgrade");
  });

  test("AC-2 text output prints id, cause and repair of each failed check", async () => {
    mkdirSync(join(base, "not-a-repo"));
    const system = { binDir: join(base, "bin"), dataDir: join(base, "data") };

    const { lines } = await run(system, { json: false });

    expect(lines.some((l) => l.startsWith("FAIL  system.record: "))).toBe(true);
    expect(lines.some((l) => l.includes("repair: clodus install --scope system"))).toBe(true);
  });

  test("AC-2 --json prints a single object with the same checks", async () => {
    mkdirSync(join(base, "not-a-repo"));
    const system = makeSystem();

    const { lines, report } = await run(system);

    expect(lines).toHaveLength(1);
    expect(formatReport(report).at(-1)).toBe("all checks passed");
  });
});

describe("doctor-fix system scope", () => {
  test("AC-1 --fix reinstalls the tools and re-runs the checks", async () => {
    mkdirSync(join(base, "not-a-repo"));
    const system = makeSystem();
    unlinkSync(join(system.binDir, "aidlc-gate"));
    let called = 0;

    const { code, report } = await run(system, {
      fix: true,
      reinstallSystem: (opts) => {
        called += 1;
        expect(opts.yes).toBe(true);
        expect(opts.clients).toEqual(["claude"]);
        symlinkSync(join(system.dataDir, "tools", "bin", "aidlc-gate.js"), join(system.binDir, "aidlc-gate"));
        return Promise.resolve(0);
      },
    });

    expect(called).toBe(1);
    expect(code).toBe(0);
    expect(report.repairs).toEqual([
      { kind: "system", ok: true, detail: "tools and binary reinstalled" },
    ]);
    expect(status(report, "system.tools")).toBe("pass");
  });

  test.skipIf(process.getuid?.() === 0)(
    "AC-2 a repair that needs privileges is only reported",
    async () => {
      mkdirSync(join(base, "not-a-repo"));
      const system = makeSystem();
      unlinkSync(join(system.binDir, "aidlc-gate"));
      chmodSync(system.binDir, 0o500);
      let called = 0;

      try {
        const { code, report } = await run(system, {
          fix: true,
          reinstallSystem: () => {
            called += 1;
            return Promise.resolve(0);
          },
        });

        expect(called).toBe(0);
        expect(code).toBe(1);
        expect(report.checks.find((c) => c.id === "system.tools")?.privileged).toBe(true);
      } finally {
        chmodSync(system.binDir, 0o700);
      }
    },
  );
});

// EN: Project fixtures: a git repository, templates with one managed and the real seed settings file.
// RU: Фикстуры проекта: git-репозиторий, шаблоны с одним managed-файлом и настоящим seed-файлом настроек.
interface Project {
  readonly root: string;
  readonly templates: string;
  readonly system: System;
}

async function makeProject(): Promise<Project> {
  const root = join(base, "repo");
  mkdirSync(root);
  execFileSync("git", ["init", "-q"], { cwd: root });
  const templates = join(base, "templates");
  mkdirSync(join(templates, ".claude"), { recursive: true });
  mkdirSync(join(templates, "docs"), { recursive: true });
  writeFileSync(
    join(templates, ".claude", "settings.json"),
    readFileSync(join(INSTALLER_DIR, "src", "templates", "files", "claude-settings.json")),
  );
  writeFileSync(join(templates, "docs", "managed.md"), "managed v1\n");
  writeFileSync(
    join(templates, "manifest.json"),
    JSON.stringify({
      entries: [
        { source: "s/settings.json", target: ".claude/settings.json", kind: "seed" },
        { source: "s/managed.md", target: "docs/managed.md", kind: "managed" },
      ],
    }),
  );
  const lines: string[] = [];
  const code = await projectInstall({
    projectRoot: root,
    force: false,
    dryRun: false,
    clients: ["claude"],
    packageVersion: VERSION,
    templatesRoot: templates,
    out: (line) => lines.push(line),
  });
  expect(code, lines.join("\n")).toBe(0);
  return { root, templates, system: { binDir: join(base, "nobin"), dataDir: join(base, "nodata") } };
}

async function runProject(project: Project, options: Parameters<typeof doctor>[0] = {}) {
  return run(project.system, { cwd: project.root, templatesRoot: project.templates, ...options });
}

function projectStatuses(report: DoctorReport): Record<string, string> {
  return Object.fromEntries(
    report.checks.filter((c) => c.id.startsWith("project.")).map((c) => [c.id, c.status]),
  );
}

describe("doctor-checks project scope", () => {
  test("AC-1 a fresh project install passes every project check", async () => {
    const project = await makeProject();

    const { report } = await runProject(project);

    expect(projectStatuses(report)).toEqual({
      "project.manifest": "pass",
      "project.files": "pass",
      "project.hooks": "pass",
      "project.gitignore": "pass",
      "project.settings": "pass",
      "project.personal-settings": "pass",
    });
  });

  test("AC-1 a project without a manifest fails project.manifest and skips the files check", async () => {
    const project = await makeProject();
    rmSync(join(project.root, ".clodus", "install-manifest.json"));

    const { report } = await runProject(project);

    expect(projectStatuses(report)["project.manifest"]).toBe("fail");
    expect(projectStatuses(report)["project.files"]).toBe("skip");
  });

  test("AC-1 a manifest of another version fails with the upgrade repair", async () => {
    const project = await makeProject();

    const { report } = await runProject(project, { version: "3.0.0" });

    const check = report.checks.find((c) => c.id === "project.manifest");
    expect(check?.status).toBe("fail");
    expect(check?.repair).toBe("clodus upgrade");
  });

  test("AC-1 hooks missing from .claude/settings.json are reported", async () => {
    const project = await makeProject();
    writeFileSync(join(project.root, ".claude", "settings.json"), JSON.stringify({ hooks: {} }));

    const { report } = await runProject(project);

    const check = report.checks.find((c) => c.id === "project.hooks");
    expect(check?.status).toBe("fail");
    expect(check?.cause).toContain("SessionStart");
  });

  test("AC-1 invalid project YAML and personal settings with a project key are reported", async () => {
    const project = await makeProject();
    mkdirSync(join(project.root, "memory-bank"), { recursive: true });
    writeFileSync(join(project.root, "memory-bank", "git.yaml"), "a: [unclosed\n");
    writeFileSync(join(project.root, "memory-bank", "autonomy.local.yaml"), "default_level: autonomous\nnotify: true\nfoo: 1\n");

    const { report } = await runProject(project);

    expect(report.checks.find((c) => c.id === "project.settings")?.cause).toContain("memory-bank/git.yaml: invalid YAML");
    const personal = report.checks.find((c) => c.id === "project.personal-settings");
    expect(personal?.cause).toContain("default_level is a project key");
    expect(personal?.cause).toContain("unknown key foo");
    expect(personal?.cause).not.toContain("notify");
  });

  test("AC-1 a modified managed file fails and a modified seed file passes", async () => {
    const project = await makeProject();
    writeFileSync(join(project.root, "docs", "managed.md"), "local edit\n");
    const settings = join(project.root, ".claude", "settings.json");
    writeFileSync(settings, `${readFileSync(settings, "utf8")}\n`);

    const { report } = await runProject(project);

    const check = report.checks.find((c) => c.id === "project.files");
    expect(check?.status).toBe("fail");
    expect(check?.cause).toBe("modified locally: docs/managed.md");
  });
});

describe("doctor-fix project scope", () => {
  test("AC-1 --fix rewrites a missing managed file and the gitignore block, then passes", async () => {
    const project = await makeProject();
    unlinkSync(join(project.root, "docs", "managed.md"));
    writeFileSync(join(project.root, ".gitignore"), "node_modules\n");

    const { report } = await runProject(project, { fix: true });

    expect(readFileSync(join(project.root, "docs", "managed.md"), "utf8")).toBe("managed v1\n");
    expect(readFileSync(join(project.root, ".gitignore"), "utf8")).toContain("# >>> clodus managed block >>>");
    expect(readFileSync(join(project.root, ".gitignore"), "utf8")).toContain("node_modules");
    expect(projectStatuses(report)["project.files"]).toBe("pass");
    expect(projectStatuses(report)["project.gitignore"]).toBe("pass");
    expect((report.repairs ?? []).every((r) => r.ok)).toBe(true);
  });

  test("AC-2 --fix keeps a locally modified managed file and still reports it", async () => {
    const project = await makeProject();
    writeFileSync(join(project.root, "docs", "managed.md"), "local edit\n");

    const { code, report } = await runProject(project, { fix: true });

    expect(readFileSync(join(project.root, "docs", "managed.md"), "utf8")).toBe("local edit\n");
    expect(report.repairs).toEqual([]);
    expect(projectStatuses(report)["project.files"]).toBe("fail");
    expect(code).toBe(1);
  });

  test("AC-2 a broken gitignore block is reported, not rewritten", async () => {
    const project = await makeProject();
    const path = join(project.root, ".gitignore");
    writeFileSync(path, "# >>> clodus managed block >>>\nx\n");

    const { report } = await runProject(project, { fix: true });

    expect(readFileSync(path, "utf8")).toBe("# >>> clodus managed block >>>\nx\n");
    expect(projectStatuses(report)["project.gitignore"]).toBe("fail");
    expect(existsSync(path)).toBe(true);
  });
});
