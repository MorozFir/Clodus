// EN: Tests of the `aidlc-gate` command specification (design 7.1, 7.3).
// RU: Тесты описания команд `aidlc-gate` (дизайн 7.1, 7.3).
import { afterEach, describe, expect, it } from "vitest";
import { renderHelp } from "../../shared/cli.js";
import { cleanupTempDirs } from "../../shared/test-helpers.js";
import { createGateCli } from "./gate-cli.js";
import { BOLT, Project } from "./test-helpers.js";

afterEach(cleanupTempDirs);

const COMMANDS = [
  "init",
  "status",
  "phase",
  "checkpoint",
  "red",
  "lock",
  "green",
  "conflict",
  "expect",
  "ingest",
  "triage-plan",
  "tally",
  "budget",
  // EN: The single fix pass of a CP-C `fix` decision (single review round).
  // RU: Единственный проход исправлений по решению `fix` на CP-C (единственный раунд проверки).
  "fix-pass",
  // EN: Amends `config.stub_files` of the snapshot before red (story stub-files-amend).
  // RU: Изменяет `config.stub_files` снимка до red (история stub-files-amend).
  "stub-files",
  "decide",
  "escalate",
  "resume",
  "finding",
  "render",
  "report",
  "complete-check",
  "abort",
  // EN: Registry of verifier roles; takes no bolt.
  // RU: Реестр ролей верификаторов; не принимает болт.
  "verifier",
];

describe("createGateCli", () => {
  it("declares every command of design 7.1 and the result schema", () => {
    const spec = createGateCli();
    expect(spec.name).toBe("aidlc-gate");
    expect(spec.resultSchema).toBe("aidlc-gate-result/v1");
    expect(spec.commands.map((command) => command.name).sort()).toEqual(
      [...COMMANDS].sort(),
    );
    const conflict = spec.commands.find(
      (command) => command.name === "conflict",
    );
    expect(conflict?.subcommands?.map((command) => command.name)).toEqual([
      "resolve",
    ]);
    const finding = spec.commands.find((command) => command.name === "finding");
    expect(finding?.subcommands?.map((command) => command.name)).toEqual([
      "accept",
    ]);
  });

  it("requires --bolt on every command that runs", () => {
    const spec = createGateCli();
    const runnable = (
      command: (typeof spec.commands)[number],
    ): (typeof spec.commands)[number][] => [
      ...(command.run === undefined ? [] : [command]),
      ...(command.subcommands ?? []).flatMap(runnable),
    ];
    for (const command of spec.commands.flatMap(runnable)) {
      // EN: `verifier check` reads the project registry and takes no bolt.
      // RU: `verifier check` читает реестр проекта и не принимает болт.
      if (command.name === "check") {
        expect(command.options?.["bolt"]).toBeUndefined();
        continue;
      }
      expect(command.options?.["bolt"]?.required, command.name).toBe(true);
    }
  });

  it("help lists the commands", () => {
    const help = renderHelp(createGateCli());
    for (const name of COMMANDS) {
      expect(help).toContain(name);
    }
  });
});

describe("command line errors", () => {
  it("exit 2 without --bolt, for an unknown command and for an unsafe bolt id", async () => {
    const project = new Project();
    expect((await project.run("status")).code).toBe(2);
    expect((await project.run("frobnicate", "--bolt", BOLT)).code).toBe(2);
    expect((await project.run("status", "--bolt", "../x")).code).toBe(2);
    expect(
      (await project.run("ingest", "--bolt", BOLT, "--round", "one")).code,
    ).toBe(2);
    expect(
      (await project.run("ingest", "--bolt", BOLT, "--round", "0")).code,
    ).toBe(2);
  });

  it("plain mode prints the result text and the next command; errors go to stderr", async () => {
    const project = new Project();
    const ok = await project.runPlain("init", "--bolt", BOLT);
    expect(ok.code).toBe(0);
    expect(ok.stdout).toContain("next:");
    expect(ok.stderr).toBe("");
    const bad = await project.runPlain("status", "--bolt", "../x");
    expect(bad.code).toBe(2);
    expect(bad.stdout).toBe("");
    expect(bad.stderr).toContain("error:");
  });

  it("runs from a sub-directory of the work tree", async () => {
    const project = new Project();
    const sub = `${project.root}/src`;
    const { runCli } = await import("../../shared/cli.js");
    let out = "";
    const code = await runCli(
      createGateCli({ now: project.clock }),
      ["init", "--bolt", BOLT, "--json"],
      {
        stdout: (text) => {
          out += text;
        },
        stderr: () => undefined,
        env: {},
        cwd: sub,
      },
    );
    expect(code).toBe(0);
    expect(out).toContain('"phase":"planning"');
    expect(
      project.exists(`memory-bank/bolts/${BOLT}/verification/state.json`),
    ).toBe(true);
  });

  it("exits 5 outside a git work tree", async () => {
    const { runCli } = await import("../../shared/cli.js");
    const { makeTempDir } = await import("../../shared/test-helpers.js");
    const code = await runCli(createGateCli(), ["status", "--bolt", BOLT], {
      stdout: () => undefined,
      stderr: () => undefined,
      env: {},
      cwd: makeTempDir(),
    });
    expect(code).toBe(5);
  });
});
