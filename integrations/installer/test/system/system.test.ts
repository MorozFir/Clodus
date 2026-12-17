// EN: Tests of the system scope: install, upgrade and uninstall over a fake runner and temp directories.
// RU: Тесты системного уровня: установка, обновление и удаление поверх поддельного исполнителя и временных каталогов.
import { createHash } from "node:crypto";
import {
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { readRecord } from "../../src/system/record.js";
import { createRealRunner } from "../../src/system/runner.js";
import {
  TOOL_NAMES,
  goToolchainFor,
  systemInstall,
  systemUninstall,
  systemUpgrade,
} from "../../src/system/commands.js";
import {
  EXIT,
  type RunResult,
  type Runner,
  type SystemOptions,
} from "../../src/system/types.js";

interface Call {
  readonly command: string;
  readonly args: readonly string[];
  readonly env?: Readonly<Record<string, string | undefined>>;
}

interface Fake {
  readonly runner: Runner;
  readonly calls: Call[];
  readonly present: Set<string>;
  probeStatus: number;
}

const BASE = "https://example.test/rel";
const ARCHIVE = "clodus_linux_amd64.tar.gz";

let root: string;
let tools: string;
let binDir: string;
let dataDir: string;
let archive: Buffer;
let lines: string[];
let errors: string[];

function sha(buffer: Buffer): string {
  return createHash("sha256").update(buffer).digest("hex");
}

function makeFake(downloads: Record<string, Buffer>): Fake {
  const real = createRealRunner();
  const calls: Call[] = [];
  const present = new Set(["git", "apt-get"]);
  const fake: Fake = {
    calls,
    present,
    probeStatus: 1,
    runner: {
      which: (command) =>
        Promise.resolve(present.has(command) ? `/usr/bin/${command}` : undefined),
      async run(command, args, options): Promise<RunResult> {
        if (command === "tar") {
          return real.run(command, args, options);
        }
        calls.push({ command, args, ...(options?.env ? { env: options.env } : {}) });
        if (command === "go") {
          const out = args[args.indexOf("-o") + 1] as string;
          writeFileSync(out, "built-binary");
          return { status: 0, stdout: "", stderr: "" };
        }
        if (args[0] === "setup" && args.includes("--check")) {
          return { status: fake.probeStatus, stdout: "", stderr: "" };
        }
        return { status: 0, stdout: "", stderr: "" };
      },
      download(url) {
        const data = downloads[url];
        return data === undefined
          ? Promise.reject(new Error(`no such url ${url}`))
          : Promise.resolve(data);
      },
    },
  };
  return fake;
}

async function buildArchive(dir: string): Promise<Buffer> {
  const src = join(dir, "archive-src");
  mkdirSync(join(src, "agents"), { recursive: true });
  mkdirSync(join(src, "deploy"), { recursive: true });
  writeFileSync(join(src, "clodus"), "release-binary");
  writeFileSync(join(src, "agents", "a.md"), "agent");
  writeFileSync(join(src, "deploy", "d.yml"), "deploy");
  const out = join(dir, ARCHIVE);
  const result = await createRealRunner().run("tar", [
    "-czf",
    out,
    "-C",
    src,
    ".",
  ]);
  expect(result.status).toBe(0);
  return readFileSync(out);
}

function releaseDownloads(archiveData: Buffer): Record<string, Buffer> {
  return {
    [`${BASE}/checksums.txt`]: Buffer.from(`${sha(archiveData)}  ${ARCHIVE}\n`),
    [`${BASE}/${ARCHIVE}`]: archiveData,
  };
}

function options(fake: Fake, extra: SystemOptions = {}): SystemOptions {
  return {
    yes: true,
    binDir,
    dataDir,
    toolsDir: tools,
    env: { HOME: root, PATH: "/usr/bin" },
    runner: fake.runner,
    releaseBaseUrl: BASE,
    platform: "linux",
    arch: "x64",
    version: "1.0.0",
    nodeVersion: "20.19.0",
    isRoot: false,
    clients: ["claude"],
    projectRoot: join(root, "project"),
    out: (l) => lines.push(l),
    err: (l) => errors.push(l),
    ...extra,
  };
}

beforeEach(async () => {
  root = mkdtempSync(join(tmpdir(), "clodus-system-"));
  tools = join(root, "pkg-tools");
  mkdirSync(join(tools, "bin"), { recursive: true });
  for (const name of TOOL_NAMES) {
    writeFileSync(join(tools, "bin", `${name}.js`), `// ${name}\n`);
  }
  binDir = join(root, "bin");
  dataDir = join(root, "data", "clodus");
  archive = await buildArchive(root);
  lines = [];
  errors = [];
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

describe("system install", () => {
  it("AC-1..3: installs tools, binary, registrations and gitleaks and records them", async () => {
    const fake = makeFake(releaseDownloads(archive));
    const code = await systemInstall(options(fake));
    expect(code).toBe(EXIT.ok);
    for (const name of TOOL_NAMES) {
      expect(lstatSync(join(binDir, name)).isSymbolicLink()).toBe(true);
    }
    expect(readFileSync(join(binDir, "clodus"), "utf8")).toBe("release-binary");
    expect(existsSync(join(dataDir, "agents", "a.md"))).toBe(true);
    expect(existsSync(join(dataDir, "tools", "node_modules", "yaml", "package.json"))).toBe(true);
    expect(JSON.parse(readFileSync(join(dataDir, "tools", "package.json"), "utf8"))).toMatchObject({ type: "module" });
    expect(lines.join("\n")).toContain(`tools installed into ${binDir}`);
    expect(lines.join("\n")).toContain("hint:");
    const setup = fake.calls.find((c) => c.args[0] === "setup" && !c.args.includes("--check"));
    expect(setup?.args).toContain("claude");
    const install = fake.calls.find((c) => c.command === "sudo");
    expect(install?.args).toEqual(["apt-get", "install", "-y", "gitleaks"]);
    const record = readRecord(dataDir);
    expect(record?.tools).toHaveLength(TOOL_NAMES.length);
    expect(record?.binary?.origin).toBe("release");
    expect(record?.mcp).toEqual([{ client: "claude", preExisting: false, root: join(root, "project") }]);
    expect(record?.packages).toEqual([{ name: "gitleaks", manager: "apt-get" }]);
  });

  it("AC-5: a repeated install changes nothing and runs nothing", async () => {
    const fake = makeFake(releaseDownloads(archive));
    await systemInstall(options(fake));
    const before = fake.calls.length;
    const recordBefore = readFileSync(join(dataDir, "install-record.json"), "utf8");
    lines.length = 0;
    expect(await systemInstall(options(fake))).toBe(EXIT.ok);
    expect(fake.calls.length).toBe(before);
    expect(lines.join("\n")).toContain("nothing to do");
    expect(readFileSync(join(dataDir, "install-record.json"), "utf8")).toBe(recordBefore);
  });

  it("a repeated install of the same version reinstalls changed tools", async () => {
    const fake = makeFake(releaseDownloads(archive));
    await systemInstall(options(fake));
    writeFileSync(join(tools, "bin", "aidlc-git.js"), "// changed\n");
    lines.length = 0;
    expect(await systemInstall(options(fake))).toBe(EXIT.ok);
    expect(lines.join("\n")).toContain("tools installed");
    expect(readFileSync(join(dataDir, "tools", "bin", "aidlc-git.js"), "utf8")).toBe("// changed\n");
  });

  it("the MCP registration is written to the project root and skipped outside a repository", async () => {
    const fake = makeFake(releaseDownloads(archive));
    expect(await systemInstall(options(fake, { projectRoot: null }))).toBe(EXIT.ok);
    expect(fake.calls.some((c) => c.args[0] === "setup")).toBe(false);
    expect(lines.join("\n")).toContain("MCP registration skipped");
    expect(readRecord(dataDir)?.mcp).toEqual([]);
    lines.length = 0;
    expect(await systemInstall(options(fake))).toBe(EXIT.ok);
    const setup = fake.calls.find((c) => c.args[0] === "setup" && !c.args.includes("--check"));
    expect(setup?.args[setup.args.indexOf("--root") + 1]).toBe(join(root, "project"));
    expect(readRecord(dataDir)?.mcp[0]?.root).toBe(join(root, "project"));
  });

  it("AC-5: --dry-run prints the plan and writes nothing", async () => {
    const fake = makeFake(releaseDownloads(archive));
    const code = await systemInstall(options(fake, { dryRun: true }));
    expect(code).toBe(EXIT.ok);
    expect(lines.filter((l) => l.startsWith("plan:")).length).toBeGreaterThanOrEqual(4);
    expect(existsSync(binDir)).toBe(false);
    expect(existsSync(dataDir)).toBe(false);
    expect(fake.calls).toHaveLength(0);
  });

  it("AC-2: a checksum mismatch exits with 5 and installs nothing", async () => {
    const downloads = releaseDownloads(archive);
    downloads[`${BASE}/checksums.txt`] = Buffer.from(`${"0".repeat(64)}  ${ARCHIVE}\n`);
    const fake = makeFake(downloads);
    expect(await systemInstall(options(fake))).toBe(EXIT.checksum);
    expect(existsSync(binDir)).toBe(false);
    expect(existsSync(dataDir)).toBe(false);
    expect(fake.calls).toHaveLength(0);
  });

  it("AC-2: --from-source builds with go and records the origin", async () => {
    const fake = makeFake({});
    fake.present.add("go");
    const sourceDir = join(root, "src");
    mkdirSync(join(sourceDir, "agents"), { recursive: true });
    mkdirSync(join(sourceDir, "deploy"), { recursive: true });
    writeFileSync(join(sourceDir, "agents", "a.md"), "agent\n");
    writeFileSync(join(sourceDir, "go.mod"), "module x\n");
    const code = await systemInstall(options(fake, { fromSource: true, sourceDir, gitleaks: false }));
    expect(code).toBe(EXIT.ok);
    const goCall = fake.calls.find((c) => c.command === "go");
    expect(goCall?.args).toContain("./cmd/clodus");
    expect(goCall?.env).toMatchObject({ GOWORK: "off", GOFLAGS: "-mod=readonly", GOTOOLCHAIN: "auto" });
    expect(readRecord(dataDir)?.binary?.origin).toBe("source");
    expect(readFileSync(join(dataDir, "agents", "a.md"), "utf8")).toBe("agent\n");
    const setup = fake.calls.find((c) => c.args[0] === "setup" && !c.args.includes("--check"));
    expect(setup?.args[setup.args.indexOf("--source") + 1]).toBe(dataDir);
  });

  it("goToolchainFor gives an exact toolchain from go.mod", () => {
    expect(goToolchainFor("module x\n\ngo 1.27\n")).toBe("go1.27.0+auto");
    expect(goToolchainFor("module x\n\ngo 1.27.2\n")).toBe("go1.27.2+auto");
    expect(goToolchainFor("module x\n\ngo 1.27\n\ntoolchain go1.27.3\n")).toBe("go1.27.3+auto");
    expect(goToolchainFor("module x\n")).toBe("auto");
  });

  it("AC-4: missing prerequisites give exit 3 with instructions and install nothing", async () => {
    for (const [extra, remove, text] of [
      [{ fromSource: true }, "", "go"],
      [{ searxng: true }, "", "docker"],
      [{ nodeVersion: "18.0.0" }, "", "Node"],
      [{}, "git", "git"],
    ] as const) {
      const fake = makeFake(releaseDownloads(archive));
      if (remove !== "") {
        fake.present.delete(remove);
      }
      errors.length = 0;
      expect(await systemInstall(options(fake, extra))).toBe(EXIT.missingPrerequisite);
      expect(errors.join("\n")).toContain(text);
      expect(existsSync(binDir)).toBe(false);
      expect(fake.calls).toHaveLength(0);
    }
  });

  it("AC-3: a declined privileged command exits with 7; --yes does not ask", async () => {
    const fake = makeFake(releaseDownloads(archive));
    const asked: string[] = [];
    const code = await systemInstall(
      options(fake, {
        yes: false,
        confirm: (q) => {
          asked.push(q);
          return Promise.resolve(false);
        },
      }),
    );
    expect(code).toBe(EXIT.declined);
    expect(asked).toHaveLength(1);
    expect(fake.calls.some((c) => c.command === "sudo")).toBe(false);
  });

  it("AC-3: an existing gitleaks is kept and not recorded as installed", async () => {
    const fake = makeFake(releaseDownloads(archive));
    fake.present.add("gitleaks");
    await systemInstall(options(fake));
    expect(readRecord(dataDir)?.packages).toEqual([]);
    expect(readRecord(dataDir)?.keptPackages).toEqual(["gitleaks"]);
  });

  it("AC-5: a newer package version upgrades the tools and the record", async () => {
    const fake = makeFake(releaseDownloads(archive));
    await systemInstall(options(fake));
    writeFileSync(join(tools, "bin", "aidlc-git.js"), "// new\n");
    expect(await systemUpgrade(options(fake, { version: "1.1.0" }))).toBe(EXIT.ok);
    expect(readRecord(dataDir)?.version).toBe("1.1.0");
    expect(readFileSync(join(dataDir, "tools", "bin", "aidlc-git.js"), "utf8")).toBe("// new\n");
  });

  it("upgrade without a record exits with 6", async () => {
    const fake = makeFake({});
    expect(await systemUpgrade(options(fake))).toBe(EXIT.noRecord);
  });

  it("a foreign file at a tool path is kept and not recorded", async () => {
    const fake = makeFake(releaseDownloads(archive));
    mkdirSync(binDir, { recursive: true });
    writeFileSync(join(binDir, "aidlc-git"), "foreign");
    await systemInstall(options(fake));
    expect(readFileSync(join(binDir, "aidlc-git"), "utf8")).toBe("foreign");
    expect(readRecord(dataDir)?.tools.some((t) => t.name === "aidlc-git")).toBe(false);
  });
});

describe("system uninstall", () => {
  it("AC-1: without a record exits with 6 and removes nothing", async () => {
    const fake = makeFake({});
    mkdirSync(binDir, { recursive: true });
    writeFileSync(join(binDir, "aidlc-git"), "mine");
    expect(await systemUninstall(options(fake))).toBe(EXIT.noRecord);
    expect(existsSync(join(binDir, "aidlc-git"))).toBe(true);
    expect(fake.calls).toHaveLength(0);
  });

  it("AC-2/4: removes everything the install put in and deletes the record last", async () => {
    const fake = makeFake(releaseDownloads(archive));
    await systemInstall(options(fake));
    fake.calls.length = 0;
    const code = await systemUninstall(options(fake));
    expect(code).toBe(EXIT.ok);
    expect(readdirSync(binDir)).toEqual([]);
    expect(existsSync(dataDir)).toBe(false);
    const remove = fake.calls.find((c) => c.command === "sudo");
    expect(remove?.args).toEqual(["apt-get", "remove", "-y", "gitleaks"]);
    const setup = fake.calls.find((c) => c.args[0] === "setup");
    expect(setup?.args).toContain("--clients");
    expect(lines[lines.length - 1]).toBe("system installation removed");
    expect(lines.findIndex((l) => l.startsWith("removed package"))).toBeLessThan(
      lines.length - 1,
    );
  });

  it("AC-3: pre-existing package, foreign MCP entry and a changed file are kept", async () => {
    const fake = makeFake(releaseDownloads(archive));
    fake.present.add("gitleaks");
    fake.probeStatus = 0;
    await systemInstall(options(fake));
    writeFileSync(join(binDir, "clodus"), "edited by the user");
    fake.calls.length = 0;
    lines.length = 0;
    expect(await systemUninstall(options(fake))).toBe(EXIT.ok);
    const text = lines.join("\n");
    expect(text).toContain("kept: package gitleaks");
    expect(text).toContain("kept: MCP registration of claude");
    expect(text).toContain("was changed after the install");
    expect(readFileSync(join(binDir, "clodus"), "utf8")).toBe("edited by the user");
    expect(fake.calls.some((c) => c.command === "sudo")).toBe(false);
  });

  it("AC-4: --dry-run prints the removal plan and changes nothing", async () => {
    const fake = makeFake(releaseDownloads(archive));
    await systemInstall(options(fake));
    fake.calls.length = 0;
    lines.length = 0;
    expect(await systemUninstall(options(fake, { dryRun: true }))).toBe(EXIT.ok);
    expect(lines.filter((l) => l.startsWith("plan:")).length).toBeGreaterThan(5);
    expect(fake.calls).toHaveLength(0);
    expect(existsSync(join(dataDir, "install-record.json"))).toBe(true);
    expect(existsSync(join(binDir, "clodus"))).toBe(true);
  });

  it("AC-4: a declined privileged removal keeps the package and the record", async () => {
    const fake = makeFake(releaseDownloads(archive));
    await systemInstall(options(fake));
    const code = await systemUninstall(
      options(fake, { yes: false, confirm: () => Promise.resolve(false) }),
    );
    expect(code).toBe(EXIT.declined);
    expect(existsSync(join(dataDir, "install-record.json"))).toBe(true);
  });

  it("AC-4: project files are not touched", async () => {
    const fake = makeFake(releaseDownloads(archive));
    const project = join(root, "project");
    mkdirSync(join(project, ".specsmd"), { recursive: true });
    writeFileSync(join(project, "CLAUDE.md"), "project");
    await systemInstall(options(fake));
    await systemUninstall(options(fake));
    expect(readFileSync(join(project, "CLAUDE.md"), "utf8")).toBe("project");
    expect(existsSync(join(project, ".specsmd"))).toBe(true);
  });
});
