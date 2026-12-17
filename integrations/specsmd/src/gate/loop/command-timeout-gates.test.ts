// EN: Gate-level tests of the configurable command timeout (configurable-gate-command-timeout AC-1..AC-6).
// RU: Тесты таймаута команд на уровне ворот (configurable-gate-command-timeout AC-1..AC-6).
import { afterEach, describe, expect, it } from "vitest";
import { parse, stringify } from "yaml";
import { runCli } from "../../shared/cli.js";
import { cleanupTempDirs } from "../../shared/test-helpers.js";
import { COMMAND_TIMEOUT_ENV } from "../tests/command-timeout.js";
import { createGateCli } from "./gate-cli.js";
import { BOLT, FAKE_TEST_TOOL, passing, Project } from "./test-helpers.js";

afterEach(cleanupTempDirs);

const CONFIG = "memory-bank/verification.yaml";
const BOLT_FILE = `memory-bank/bolts/${BOLT}/bolt.md`;

// EN: The fake test command of the fixture, delayed by one second before it reports.
// RU: Поддельная команда тестов фикстуры с задержкой в одну секунду перед отчетом.
const SLOW_TEST_TOOL = `await new Promise((done) => setTimeout(done, 1000));\n${FAKE_TEST_TOOL}`;

function setTimeoutKey(project: Project, value: number | undefined): void {
  const config = parse(project.read(CONFIG)) as Record<string, unknown>;
  if (value === undefined) {
    delete config["timeouts"];
  } else {
    config["timeouts"] = { command_ms: value };
  }
  project.write({ [CONFIG]: stringify(config) });
}

function setBoltTimeout(project: Project, value: number): void {
  const text = project.read(BOLT_FILE);
  project.write({
    [BOLT_FILE]: text.replace(
      /^verification:\n/m,
      `verification:\n  timeouts:\n    command_ms: ${String(value)}\n`,
    ),
  });
}

async function implementingWithSlowTests(project: Project): Promise<void> {
  project.write({ "tools/fake-test.mjs": SLOW_TEST_TOOL });
  project.commitAll("slow test tool");
  await project.toLocked();
  await project.must(
    "checkpoint",
    "--bolt",
    BOLT,
    "--name",
    "tests",
    "--approved-by",
    "hana",
  );
  project.setTests([passing("splits by heading"), passing("joins parts")], 0);
}

async function greenWithEnv(
  project: Project,
  env: Record<string, string>,
): Promise<{ code: number; json: Record<string, unknown> }> {
  let stdout = "";
  const code = await runCli(
    createGateCli({ now: project.clock }),
    ["green", "--bolt", BOLT, "--json"],
    {
      stdout: (text) => {
        stdout += text;
      },
      stderr: () => undefined,
      env: { AIDLC_GATE_LOCK_TIMEOUT_MS: "400", ...env },
      cwd: project.root,
    },
  );
  const last = stdout.trim().split("\n").at(-1) ?? "{}";
  return { code, json: JSON.parse(last) as Record<string, unknown> };
}

function problems(json: Record<string, unknown>): string[] {
  return (json["problems"] as string[] | undefined) ?? [];
}

describe("gate command timeout", () => {
  it("configurable-gate-command-timeout AC-1 fails a step slower than timeouts.command_ms and passes it within the limit", async () => {
    const project = new Project();
    await implementingWithSlowTests(project);
    setTimeoutKey(project, 200);
    const slow = await project.run("green", "--bolt", BOLT);
    expect(slow.code).toBe(3);
    expect(problems(slow.json)).toContain("test command timed out");

    setTimeoutKey(project, 5000);
    const fast = await project.run("green", "--bolt", BOLT);
    expect(fast.code).toBe(0);
    expect(project.state().phase).toBe("verifying");
  });

  it("configurable-gate-command-timeout AC-1 applies to the red gate too", async () => {
    const project = new Project();
    project.write({ "tools/fake-test.mjs": SLOW_TEST_TOOL });
    project.commitAll("slow test tool");
    setTimeoutKey(project, 200);
    project.commitAll("timeout");
    await project.must("init", "--bolt", BOLT);
    await project.must(
      "checkpoint",
      "--bolt",
      BOLT,
      "--name",
      "plan",
      "--approved-by",
      "hana",
    );
    await project.must("phase", "--bolt", BOLT, "--set", "test-authoring");
    project.writeTests(["splits by heading"]);
    project.writePlan(
      `criteria:\n  "s#AC-1": { tests: ["src/x.test.ts::splits by heading"] }`,
    );
    project.commitAll("tests");
    const red = await project.run("red", "--bolt", BOLT);
    expect(red.code).not.toBe(0);
    const report = project.readJson(
      `memory-bank/bolts/${BOLT}/verification/gates/red-0-1.json`,
    );
    const classes = (report["classifications"] as { class: string }[]).map(
      (item) => item.class,
    );
    expect(classes).toEqual(["timeout"]);
  });

  it("configurable-gate-command-timeout AC-2 lets AIDLC_GATE_COMMAND_TIMEOUT_MS win over the project file", async () => {
    const project = new Project();
    await implementingWithSlowTests(project);
    setTimeoutKey(project, 5000);
    const result = await greenWithEnv(project, {
      [COMMAND_TIMEOUT_ENV]: "200",
    });
    expect(result.code).toBe(3);
    expect(problems(result.json)).toContain("test command timed out");
  });

  it("configurable-gate-command-timeout AC-3 lets the bolt override win over the project file", async () => {
    const project = new Project();
    await implementingWithSlowTests(project);
    setTimeoutKey(project, 5000);
    setBoltTimeout(project, 200);
    const result = await project.run("green", "--bolt", BOLT);
    expect(result.code).toBe(3);
    expect(problems(result.json)).toContain("test command timed out");
  });

  it("configurable-gate-command-timeout AC-4 applies a key added after init and keeps it out of the snapshot", async () => {
    const project = new Project();
    await implementingWithSlowTests(project);
    expect(JSON.stringify(project.state().config)).not.toContain("timeouts");
    setTimeoutKey(project, 200);
    const result = await project.run("green", "--bolt", BOLT);
    expect(result.code).toBe(3);
    expect(problems(result.json)).toContain("test command timed out");
    expect(JSON.stringify(project.state().config)).not.toContain("timeouts");
  });

  it("configurable-gate-command-timeout AC-5 exits 5 for an invalid value and runs no step", async () => {
    const project = new Project();
    await implementingWithSlowTests(project);
    setTimeoutKey(project, 0);
    const result = await project.run("green", "--bolt", BOLT);
    expect(result.code).toBe(5);
    expect(JSON.stringify(result.json)).toMatch(/timeouts\.command_ms/);
    expect(
      project.exists(
        `memory-bank/bolts/${BOLT}/verification/gates/green-0-1.json`,
      ),
    ).toBe(false);
    expect(project.state().phase).toBe("implementing");
  });

  it("configurable-gate-command-timeout AC-6 keeps the default for a step within 120 s", async () => {
    const project = new Project();
    await implementingWithSlowTests(project);
    setTimeoutKey(project, undefined);
    const result = await project.run("green", "--bolt", BOLT);
    expect(result.code).toBe(0);
  });
});
