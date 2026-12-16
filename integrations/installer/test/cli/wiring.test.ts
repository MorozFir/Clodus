// EN: Tests of the command wiring of `clodus`: install, upgrade, uninstall and doctor dispatch to the handlers with the
// EN: right scope, options and exit codes. The handlers are fakes; nothing touches the real system.
// RU: Тесты подключения команд `clodus`: install, upgrade, uninstall и doctor вызывают обработчики с нужным уровнем,
// RU: опциями и кодами выхода. Обработчики поддельные; реальная система не затрагивается.
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { main, type CliDeps } from "../../src/cli/main.js";
import type { DoctorOptions } from "../../src/doctor/index.js";
import type { ProjectCommandOptions } from "../../src/project/commands.js";
import type { SystemOptions } from "../../src/system/types.js";

let base = "";
let repo = "";
let outside = "";

beforeEach(() => {
  base = realpathSync(mkdtempSync(join(tmpdir(), "clodus-cli-")));
  repo = join(base, "repo");
  outside = join(base, "outside");
  mkdirSync(join(repo, "sub"), { recursive: true });
  mkdirSync(outside);
  execFileSync("git", ["init", "-q"], { cwd: repo });
});
afterEach(() => {
  rmSync(base, { recursive: true, force: true });
});

interface Spy {
  readonly calls: string[];
  readonly system: SystemOptions[];
  readonly project: ProjectCommandOptions[];
  readonly doctor: DoctorOptions[];
  readonly deps: CliDeps;
}

function spy(codes: { system?: number; project?: number; doctor?: number } = {}, cwd = repo): Spy {
  const calls: string[] = [];
  const system: SystemOptions[] = [];
  const project: ProjectCommandOptions[] = [];
  const doctor: DoctorOptions[] = [];
  const sys = (name: string) => (opts: SystemOptions) => {
    calls.push(name);
    system.push(opts);
    return Promise.resolve(codes.system ?? 0);
  };
  const proj = (name: string) => (opts: ProjectCommandOptions) => {
    calls.push(name);
    project.push(opts);
    return Promise.resolve(codes.project ?? 0);
  };
  return {
    calls,
    system,
    project,
    doctor,
    deps: {
      cwd,
      packageRoot: join(base, "pkg", "integrations", "installer"),
      out: () => undefined,
      err: () => undefined,
      systemInstall: sys("system-install"),
      systemUpgrade: sys("system-upgrade"),
      systemUninstall: sys("system-uninstall"),
      projectInstall: proj("project-install"),
      projectUpgrade: proj("project-upgrade"),
      doctor: (opts) => {
        calls.push("doctor");
        doctor.push(opts);
        return Promise.resolve(codes.doctor ?? 0);
      },
    },
  };
}

describe("install", () => {
  test("default scope runs system then project with the repository root", async () => {
    const s = spy();

    const code = await main(["install", "--yes", "--client", "claude", "--client=codex"], { ...s.deps, cwd: join(repo, "sub") });

    expect(code).toBe(0);
    expect(s.calls).toEqual(["system-install", "project-install"]);
    expect(s.system[0]).toMatchObject({ yes: true, clients: ["claude", "codex"], fromSource: false, gitleaks: true });
    expect(s.project[0]?.projectRoot).toBe(repo);
    expect(s.project[0]?.clients).toEqual(["claude", "codex"]);
    expect(s.project[0]?.templatesRoot).toBe(join(base, "pkg", "integrations", "installer", "dist", "templates"));
  });

  test("a failing system step stops before the project step and returns its code", async () => {
    const s = spy({ system: 3 });

    expect(await main(["install"], s.deps)).toBe(3);
    expect(s.calls).toEqual(["system-install"]);
  });

  test("scope all outside a git repository skips the project step with exit 0", async () => {
    const s = spy({}, outside);

    expect(await main(["install"], s.deps)).toBe(0);
    expect(s.calls).toEqual(["system-install"]);
  });

  test("scope project outside a git repository returns the project exit code 20", async () => {
    const s = spy({ project: 20 }, outside);

    expect(await main(["install", "--scope", "project"], s.deps)).toBe(20);
    expect(s.calls).toEqual(["project-install"]);
  });

  test("scope system never runs the project step; flags reach the system options", async () => {
    const s = spy();

    const code = await main(
      ["install", "--scope=system", "--dry-run", "--force", "--bin-dir", "/b", "--data-dir", "/d", "--no-gitleaks", "--searxng"],
      s.deps,
    );

    expect(code).toBe(0);
    expect(s.calls).toEqual(["system-install"]);
    expect(s.system[0]).toMatchObject({ dryRun: true, binDir: "/b", dataDir: "/d", gitleaks: false, searxng: true });
  });

  test("--from-source passes the repository root as the source directory when it is a checkout", async () => {
    const s = spy();
    mkdirSync(join(base, "pkg", "integrations", "installer"), { recursive: true });
    writeFileSync(join(base, "pkg", "package.json"), "{}");

    await main(["install", "--scope", "system", "--from-source"], s.deps);

    expect(s.system[0]?.fromSource).toBe(true);
    expect(s.system[0]?.sourceDir).toBe(join(base, "pkg"));
  });
});

describe("upgrade and uninstall", () => {
  test("upgrade runs system then project upgrade", async () => {
    const s = spy();

    expect(await main(["upgrade"], s.deps)).toBe(0);
    expect(s.calls).toEqual(["system-upgrade", "project-upgrade"]);
  });

  test("upgrade of a project without a manifest is skipped under scope all and reported under scope project", async () => {
    const all = spy({ project: 21 });
    const only = spy({ project: 21 });

    expect(await main(["upgrade"], all.deps)).toBe(0);
    expect(await main(["upgrade", "--scope", "project"], only.deps)).toBe(21);
  });

  test("uninstall runs only the system uninstall", async () => {
    const s = spy({ system: 6 });

    expect(await main(["uninstall", "--yes"], s.deps)).toBe(6);
    expect(s.calls).toEqual(["system-uninstall"]);
    expect(s.system[0]?.yes).toBe(true);
  });
});

describe("doctor and argument errors", () => {
  test("doctor passes --json and --fix and returns the handler code", async () => {
    const s = spy({ doctor: 1 });

    expect(await main(["doctor", "--json", "--fix"], s.deps)).toBe(1);
    expect(s.doctor[0]).toMatchObject({ json: true, fix: true });
    expect(s.doctor[0]?.templatesRoot).toContain(join("dist", "templates"));
  });

  test.each([
    [["install", "--bogus"]],
    [["install", "--scope", "everything"]],
    [["install", "--client", "vim"]],
    [["install", "--scope"]],
    [["uninstall", "--force"]],
    [["doctor", "--yes"]],
    [["install", "positional"]],
  ])("%j is a usage error with exit code 2 and no handler call", async (argv) => {
    const s = spy();

    expect(await main(argv, s.deps)).toBe(2);
    expect(s.calls).toEqual([]);
  });
});
